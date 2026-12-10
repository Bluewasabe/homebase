"""Build launcher.json for the home page (c5-home): every project, hosted site, repo
and claude.ai artifact it can open.

Sources (both in the private brain repo, never in this public one):
  <brain>/tools/homebase/projects.yaml  projects (spaces), their hosted links and repos
  <brain>/agents/pepper/ARTIFACTS.md    Pepper's artifact map (kept current by Pepper's sweeps)

Run:   python ops/sync-artifacts.py ../brain            writes state/launcher.json (gitignored)
       python ops/sync-artifacts.py ../brain --push     also copies it to hub's feed dir,
                                                         served at /feed/launcher.json
Rule:  domains in SKIP never reach the page (career, health).
"""
import json, pathlib, re, subprocess, sys
import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
args = [a for a in sys.argv[1:] if not a.startswith("--")]
brain = pathlib.Path(args[0] if args else ROOT.parent / "brain")
HUB = "root@192.168.1.141:/opt/homebase/feed/launcher.json"
SKIP = {"career", "health"}

projects = yaml.safe_load((brain / "tools/homebase/projects.yaml").read_text(encoding="utf-8"))
by_key = {p["key"]: p for p in projects}
for p in projects:
    p.setdefault("links", [])
    p["artifacts"] = []

row = re.compile(r"^\|\s*\[(?P<title>[^\]]+)\]\((?P<url>https://claude\.ai/artifact/[^)]+)\)\s*\|\s*(?P<domain>[^|]*)\|\s*(?P<date>[^|]*)\|\s*(?P<notes>[^|]*)\|")
seen, skipped = set(), 0
text = (brain / "agents/pepper/ARTIFACTS.md").read_text(encoding="utf-8")
for line in text.splitlines():
    m = row.match(line)
    if not m or m["url"] in seen:
        continue
    seen.add(m["url"])
    dom = m["domain"].lower()
    words = set(re.findall(r"[a-z&]+|kd-6|br-\d+|bz-\d+", dom))
    if words & SKIP:
        skipped += 1
        continue
    # first project whose match words appear in the domain cell; else "other"
    # the space whose match word appears earliest in the Domain cell (Pepper lists the main domain first)
    hits = [(min(dom.find(w) for w in p.get("match", []) if w in dom), p["key"]) for p in projects if any(w in dom for w in p.get("match", []))]
    key = min(hits)[1] if hits else "other"
    notes = m["notes"].strip()
    retired = "retired" in notes.lower() or "frozen copy" in notes.lower()
    by_key[key]["artifacts"].append({
        "title": m["title"].strip(), "url": m["url"], "updated": m["date"].strip(),
        "note": re.sub(r"\*\*", "", notes)[:140], "retired": retired,
    })

out = [{k: v for k, v in p.items() if k != "match"} for p in projects]
dest = ROOT / "state/launcher.json"
dest.parent.mkdir(exist_ok=True)
dest.write_text(json.dumps({"projects": out}, ensure_ascii=False), encoding="utf-8")
n = sum(len(p["artifacts"]) for p in out)
print(f"{dest} {len(out)} projects, {n} artifacts ({skipped} skipped by rule)")
if "--push" in sys.argv:
    subprocess.run(["scp", "-q", "-o", "BatchMode=yes", str(dest), HUB], check=True)
    print("pushed to", HUB)

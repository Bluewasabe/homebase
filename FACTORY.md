# FACTORY.md: Homebase

*The project card. The builder follows it and the verifier checks against it. This repo is public: private links, artifact lists and brain content stay in the brain.*

- **Project:** BR-19 Homebase · vision `brain/ideas/BR-19-VISION.md` · plan `brain/ideas/BR-19-BUILD.md` · how the line works: `brain/factory/README.md`
- **Repo:** Bluewasabe/homebase (**public**)
- **Runs on:** hub, LXC 110 on pve, 192.168.1.141. The front door is `custom/c5-home` on :3305; the other stacks are listed in `CLAUDE.md`.
- **Builder works from:** BlueRig, which needs the home network to deploy and to check live data

## Checks the builder runs before opening a PR
| Check | Command | Passes when |
|---|---|---|
| Inventory | `python ops/check-inventory.py` | every variant links every live service |
| Generated list current | `python ops/gen-services-js.py && git diff --exit-code custom/shared/services.js` | no diff |
| Scripts parse | `node --check custom/c5-home/live.js` and the inline script of `custom/c5-home/index.html` | no errors |
| nginx config | render the templates in `compose/custom/nginx` and run `nginx -t` | syntax ok |
| Nothing private | `git diff main --stat` plus a read of every changed file | no `.env`, no tokens, no claude.ai artifact links, no `launcher.json` |

## How the verifier looks at it
- **Run it:**
  - Live: `http://192.168.1.141:3305/`, after deploy or a test deploy.
  - Without the home network: serve `custom/` with mock data sources (`/feed/`, `/kuma/`, `/pve/`, `/plex/`, `/mc/`, `/gh/`).
  - `?demo` runs on sample events only.
- **Screenshots:** 1440×900 and 390×844 (`node ops/shoot.mjs docs/screenshots/<phase>`). For c5-home, capture these states:
  1. first load, brain in front
  2. after scrolling into the map
  3. a machine clicked
  4. a Space opened
  5. search open with a query
  6. lab data offline (feed unreachable)

  Open every screenshot before scoring.
- **Read:** the PR diff, this card, the vision, and the phase's "done when" list. Nothing else from the builder.

## Deploy and live check
- **Deploy:** `bash ops/deploy.sh custom`, then `python ops/sync-artifacts.py ../brain --push`, then the Kuma sync (`CLAUDE.md`, daily commands)
- **Live check:** open `http://192.168.1.141:3305/`. The HUD shows "LAB DATA · <n>s AGO" with n under 60. The brain line shows the last brain commit. Spaces are listed. `curl -s http://192.168.1.141:3009/launcher.json | head -c 80` returns JSON.
- **Roll back:** `ops/deploy.sh` rolls back on its own if the health gate fails. To do it by hand, restore `/opt/homebase.prev` and run compose up.

## Reports
`docs/verify/<phase>-<date>.md`, one row per report in `docs/verify/scores.csv`, and the verdict posted as a comment on the PR.

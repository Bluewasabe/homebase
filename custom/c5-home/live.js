// Live data for the Brain over Map home page.
// Lab state comes from /shared/data.js (HB.load: healthwatch feed, Uptime Kuma,
// Proxmox, Plex, Minecraft handshakes, all through the same-origin nginx proxy).
// Brain activity comes from the brain repo's commits through /gh/ (read-only token
// injected by nginx). Changes between polls become events on the page.
// Add ?demo to the address to run on sample events with no data sources.
(function () {
  const H = window.HOME;
  if (!H) return;
  const { DEV, D } = H;
  const DEMO = /[?&]demo\b/.test(location.search);
  const LAB_EVERY = 30e3, BRAIN_EVERY = 60e3;

  // healthwatch / inventory host -> map card
  const CARD = { 'BlueRig': 'bluerig', 'PlexBoy': 'plexboy', 'Server-Rig': 'serverrig', 'pve': 'pve', 'hub': 'pve', 'nginx-vm': 'pve', 'fibi': 'pve' };
  const MAIN = { bluerig: 'BlueRig', plexboy: 'PlexBoy', serverrig: 'Server-Rig', pve: 'pve' };
  const KUMA2S = { up: 'ok', down: 'bad', pending: 'warn', maint: 'na', paused: 'na', none: 'na', retired: 'na' };
  const SECT = ['HOMELAB', 'KIDS', 'HOUSEHOLD', 'V&V', 'STR', 'IDEAS', 'DECISIONS', 'PEPPER'];

  const S = window.HOME_STATE = { labAt: null, labOk: null, brainAt: null, brainOk: null, lastCommit: null, events: 0 };

  // ---------------------------------------------------------------- event queue
  const Q = [];
  const SAMPLE = [['PEPPER', 'sec:7', 'Re-entry brief written to NOW.md'], ['HEALTHWATCH', 'plexboy', 'S: drive read errors flagged'], ['CLAUDE CODE', 'serverrig', 'Memory leak check on WSL'], ['KUMA', 'pve', 'hub · Pulse is back up'], ['CHAT', 'sec:5', 'BR-19 build plan written']];
  let si = 0;
  function push(a, x, target) { Q.push({ a: String(a).toUpperCase(), x, target }); S.events++; if (Q.length > 40) Q.shift(); }
  window.HBEV = {
    next() {
      if (Q.length) return Q.shift();
      if (DEMO) { const f = SAMPLE[si++ % SAMPLE.length]; return { a: f[0], x: f[2] + ' (sample)', target: f[1] }; }
      return null;
    },
  };

  // ---------------------------------------------------------------- lab
  const SVC = (window.HB_SERVICES || []).filter(s => s.status !== 'retired' && s.link !== false || (s.kind || '').startsWith('game') && s.status !== 'retired');
  const prev = { svc: {}, reach: {}, restarts: {}, feedAt: null };
  const sizeT = gb => gb == null ? '' : gb >= 1000 ? (gb / 1000).toFixed(gb >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'T' : Math.round(gb) + 'G';
  const sev = s => ({ bad: 3, warn: 2, ok: 1, na: 0 })[s] ?? 0;

  function applyLab(last) {
    for (const [id, hostName] of Object.entries(MAIN)) {
      const d = D[id]; if (!d) continue;
      const hosts = Object.keys(CARD).filter(k => CARD[k] === id);
      const h = HB.host(hostName);
      const problems = [];
      if (h) {
        if (h.cpuPct != null) d.cpuP = Math.round(h.cpuPct);
        if (h.memUsedPct != null) d.memP = Math.round(h.memUsedPct);
        if (Array.isArray(h.disks) && h.disks.length) {
          d.drives = h.disks.slice(0, 6).map(k => {
            const label = String(k.name ?? k.drive ?? k.letter ?? k.mount ?? '?').replace(/\\$/, '').slice(0, 6);
            const free = k.freePct;
            const s = free == null ? 'na' : free < 5 ? 'bad' : free < 15 ? 'warn' : 'ok';
            if (s === 'bad' || s === 'warn') problems.push(`${label} ${Math.round(free)}% free`);
            return [label, sizeT(k.totalGB ?? k.sizeGB), s];
          });
        }
        if (Array.isArray(h.gpus) && h.gpus.length) {
          d.gpus = h.gpus.map(g => {
            const txt = String(g.status ?? g.state ?? '');
            const s = g.ok === true || /^(ok|good|healthy)$/i.test(txt) ? 'ok' : g.ok === false || /error|code|fail|lost/i.test(txt) ? 'bad' : 'na';
            if (s === 'bad') problems.push(`${g.name}: ${txt || 'error'}`);
            return [g.name || 'GPU', s];
          });
        } else if (d.gpus && !d._gpuLive) {
          d.gpus = d.gpus.map(g => [g[0], 'na']);  // names from notes, no live state yet
        }
        d._gpuLive = Array.isArray(h.gpus) && h.gpus.length > 0;
        // container restarts -> events
        for (const c of h.containers || []) {
          const key = hostName + '/' + c.name, r = c.restarts ?? c.restartCount;
          if (r != null && prev.restarts[key] != null && r > prev.restarts[key]) push('HEALTHWATCH', `restarted ${c.name} on ${hostName}`, id);
          if (r != null) prev.restarts[key] = r;
        }
        if (prev.reach[hostName] != null && prev.reach[hostName] !== h.reachable) push('HEALTHWATCH', `${hostName} ${h.reachable ? 'is reachable again' : 'stopped answering'}`, id);
        prev.reach[hostName] = h.reachable;
        for (const a of h.alerts || []) problems.push(typeof a === 'string' ? a : a.message || a.text || '');
      }
      // services and game servers on this card's hosts
      const items = SVC.filter(s => hosts.includes(s.host)).map(s => {
        const st = KUMA2S[HB.serviceStatus(s)] || 'na';
        const key = s.host + '/' + s.name;
        if (prev.svc[key] && prev.svc[key] !== st && st !== 'na') push('KUMA', `${s.label} ${st === 'bad' ? 'went down' : st === 'ok' ? 'is back up' : 'needs a look'}`, id);
        prev.svc[key] = st;
        if (st === 'bad') problems.push(`${s.label} down`);
        return { n: s.label, k: (s.kind || '').startsWith('game') ? 'game' : 'svc', s: st, w: s.note || '', url: s.url || '' };
      });
      if (items.length) d.items = items;
      // Proxmox guests
      if (id === 'pve' && last.pve) {
        d.cpuP = last.pve.cpu; d.memP = last.pve.memPct;
        d.guests = last.pve.guests.slice().sort((a, b) => a.vmid - b.vmid).map(g => [g.name, String(g.vmid), g.status === 'running' ? 'ok' : 'na']);
      }
      // card status: unreachable = down; anything bad or amber = needs a look
      const parts = [...d.items.map(i => i.s), ...(d.drives || []).map(x => x[2]), ...(d.gpus || []).map(x => x[1])];
      const worst = parts.reduce((a, b) => sev(b) > sev(a) ? b : a, 'ok');
      d.s = h && h.reachable === false ? 'bad' : worst === 'bad' || worst === 'warn' ? 'warn' : h || items.length ? 'ok' : 'na';
      d.why = h && h.reachable === false ? `${hostName} is not answering healthwatch.` : problems.filter(Boolean).length ? problems.filter(Boolean).slice(0, 4).join(' · ') : 'All checks passing.';
    }
    // healthwatch sweep heartbeat
    const at = last.feed?.generatedAt || last.feed?.generatedAtLocal;
    if (at && prev.feedAt && at !== prev.feedAt) push('HEALTHWATCH', `sweep done · ${String(last.feed.overall || 'ok').toLowerCase()}`, 'bluerig');
    if (at) prev.feedAt = at;
    S.feedAt = at || null;
  }

  async function lab() {
    if (!window.HB) return;
    try {
      const last = await HB.load();
      const got = !!(last.feed || last.kuma.groups.length || last.pve);
      if (got) { applyLab(last); S.labAt = Date.now(); }
      if (S.labOk === null && got) push('HOMEBASE', 'connected to the lab', 'pve');
      S.labOk = got;
    } catch (e) { S.labOk = false; }
    window.HOME_REFRESH && window.HOME_REFRESH();
  }

  // ---------------------------------------------------------------- brain (v0: commit feed)
  const REPO = '/gh/repos/Bluewasabe/brain';
  const seen = new Set();
  function secOf(files) {
    const n = new Array(8).fill(0);
    for (const f of files) {
      const p = f.filename || '';
      const i = /domains\/homelab/.test(p) ? 0 : /domains\/kids/.test(p) ? 1 : /domains\/household/.test(p) ? 2 : /domains\/vv/.test(p) ? 3 : /domains\/str/.test(p) ? 4
        : /IDEA_BACKLOG|^ideas\//.test(p) ? 5 : /^decisions\//.test(p) ? 6 : /agents\/pepper|NOW\.md/.test(p) ? 7 : -1;
      if (i >= 0) n[i]++;
    }
    const m = Math.max(...n);
    return m ? n.indexOf(m) : 7;
  }
  function agentOf(c) {
    const msg = c.commit?.message || '';
    const m = msg.match(/\b(Pepper|Claude Code|Jarvis|healthwatch|Steward|Coach)\b/i);
    return m ? m[1] : (c.author?.login || c.commit?.author?.name || 'commit');
  }
  async function getJ(u) { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return r.json(); }
  async function brain() {
    try {
      const list = await getJ(`${REPO}/commits?per_page=10`);
      const fresh = list.filter(c => !seen.has(c.sha)).reverse();
      const first = seen.size === 0;
      for (const c of (first ? fresh.slice(-3) : fresh.slice(-5))) {
        let sec = 7;
        try { sec = secOf((await getJ(`${REPO}/commits/${c.sha}`)).files || []); } catch (e) { /* keep default */ }
        push(agentOf(c), (c.commit.message.split('\n')[0] || '').slice(0, 64), 'sec:' + sec);
      }
      list.forEach(c => seen.add(c.sha));
      const top = list[0];
      if (top) {
        S.lastCommit = { at: top.commit.author?.date, msg: top.commit.message.split('\n')[0], who: agentOf(top) };
        const b = D.brain;
        b.s = 'ok';
        b.why = `Last change ${HB.fmtAgo(S.lastCommit.at)} by ${S.lastCommit.who}: ${S.lastCommit.msg}`;
        b.items = list.slice(0, 4).map(c => ({ n: c.commit.message.split('\n')[0].slice(0, 40), k: 'svc', s: 'ok', w: `${agentOf(c)} · ${HB.fmtAgo(c.commit.author?.date)}` }));
      }
      S.brainOk = true; S.brainAt = Date.now();
      if (D.internet) D.internet.s = 'ok';
    } catch (e) {
      S.brainOk = false;
      if (D.brain) { D.brain.s = 'na'; D.brain.why = 'Brain feed not reachable (check GITHUB_BRAIN_TOKEN on hub).'; }
    }
  }

  // ---------------------------------------------------------------- launcher (projects, links, artifacts)
  async function launcher() {
    try { const j = await getJ('/feed/launcher.json'); window.HB_PROJECTS = j.projects || []; window.HOME_REFRESH && window.HOME_REFRESH(); } catch (e) { /* page works without it */ }
  }
  launcher(); setInterval(launcher, 10 * 60e3);

  if (D.udm) { D.udm.s = 'na'; D.udm.why = 'No live feed from the UDM yet (needs a UniFi read-only user).'; }
  if (DEMO) return;  // sample mode: keep the prototype's notes and sample events
  lab(); brain();
  setInterval(lab, LAB_EVERY);
  setInterval(brain, BRAIN_EVERY);
})();

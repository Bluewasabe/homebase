// JARVIS · World — the homelab as a 3D scene. Same data as c1-jarvis (HB.load via the
// same-origin nginx proxy), drawn with Three.js. Click anything for its live stats.
//   towers   = hosts (lit floors = CPU, inner core = memory, base rim = worst disk)
//   blocks   = containers around each tower, guests around pve
//   crystals = game servers on the outer ring, linked to their host
//   ring     = one bar per Uptime Kuma monitor
//   ?demo    = fixture data, for screenshots and offline work
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const STILL = params.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const C = { cyan: 0x35D6FF, cyan2: 0x8FE9FF, ice: 0xE8F6FF, green: 0x4CF0B0, gold: 0xF5B841, red: 0xFF5A4E, off: 0x23404d, deep: 0x0e2a3b };
const ST = { up: C.green, down: C.red, pending: C.gold, maint: C.cyan, paused: C.off, retired: C.off, none: C.cyan };
const HOSTS = ['Server-Rig', 'PlexBoy', 'BlueRig', 'pve'];         // same order as the 2D reactor, clockwise from top
const PVE_GUESTS = new Set(['hub', 'nginx-vm', 'fibi', 'plausible', 'rustdesk', 'scrypted']);
const FLOORS = 12, TOWER_H = 4.6, HOST_R = 6.2, MON_R = 9.6, GAME_R = 13;

// ---------------------------------------------------------------- renderer + scene
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
stage.appendChild(renderer.domElement);

const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
labels.domElement.style.pointerEvents = 'none';
$('#labels').appendChild(labels.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03060A);
scene.fog = new THREE.FogExp2(0x03060A, 0.022);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.38; controls.minDistance = 4; controls.maxDistance = 140;
controls.autoRotate = !STILL; controls.autoRotateSpeed = 0.35;
controls.addEventListener('start', () => { controls.autoRotate = false; tween = null; });

const HOME_TARGET = new THREE.Vector3(0, 1.4, 0);
function homeCam() {
  // fit the outer ring across the narrow side of the screen
  const a = innerWidth / innerHeight, vf = THREE.MathUtils.degToRad(camera.fov);
  const hf = 2 * Math.atan(Math.tan(vf / 2) * a);
  const need = (GAME_R + 2.2) / Math.tan(Math.min(vf, hf) / 2);
  const dist = Math.max(20, need * (a < 1 ? 0.84 : 0.84));
  const dir = new THREE.Vector3(0, a < 1 ? 1.05 : 0.78, 1).normalize();
  return { pos: dir.multiplyScalar(dist).add(HOME_TARGET), target: HOME_TARGET.clone() };
}
{ const h = homeCam(); camera.position.copy(h.pos); controls.target.copy(h.target); }

scene.add(new THREE.AmbientLight(0x6fa3b8, 0.35));
scene.add(new THREE.HemisphereLight(0x8fe9ff, 0x03060a, 0.5));
const coreLight = new THREE.PointLight(C.cyan, 18, 30, 1.6); coreLight.position.set(0, 3, 0); scene.add(coreLight);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), innerWidth < 760 ? 0.45 : 0.6, 0.45, 0.32);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- shared materials / geometry
const matCache = new Map();
function glow(color, intensity = 1, opacity = 1) {
  const k = `g${color}-${intensity}-${opacity}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: color, emissiveIntensity: intensity,
    roughness: .4, metalness: .2, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  return matCache.get(k);
}
function flat(color, opacity = 1, additive = false) {
  const k = `f${color}-${opacity}-${additive}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || additive, opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !additive && opacity >= 1, side: THREE.DoubleSide }));
  return matCache.get(k);
}
const GEO = {
  floor: new THREE.CylinderGeometry(0.9, 0.9, 0.3, 6),
  floorEdge: new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.93, 0.93, 0.3, 6)),
  base: new THREE.CylinderGeometry(1.7, 1.85, 0.22, 6),
  baseRim: new THREE.TorusGeometry(1.8, 0.035, 6, 6),
  block: new THREE.BoxGeometry(0.24, 1, 0.24),
  guest: new THREE.BoxGeometry(0.42, 1, 0.42),
  crystal: new THREE.OctahedronGeometry(0.38, 0),
  crystalHit: new THREE.SphereGeometry(0.95, 8, 6),
  monBar: new THREE.BoxGeometry(0.09, 1, 0.2),
  hit: new THREE.CylinderGeometry(1.1, 1.1, 1, 6),
};

// ---------------------------------------------------------------- picking + labels
const pickables = [];
function pickable(obj, info) { obj.userData.pick = info; pickables.push(obj); return obj; }
function unpick(obj) { obj.traverse(o => { const i = pickables.indexOf(o); if (i >= 0) pickables.splice(i, 1); }); }
function label(html, cls, info) {
  const el = document.createElement('div');
  el.className = 'lbl ' + (cls || ''); el.innerHTML = html;
  if (info) el.addEventListener('click', e => { e.stopPropagation(); select(info); });
  return new CSS2DObject(el);
}

// ---------------------------------------------------------------- floor
{
  const g = new THREE.PolarGridHelper(GAME_R + 3, 24, 8, 96, C.cyan, C.cyan);
  g.material.transparent = true; g.material.opacity = 0.09; g.material.depthWrite = false; scene.add(g);
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const x = cv.getContext('2d'); const gr = x.createRadialGradient(256, 256, 0, 256, 256, 256);
  gr.addColorStop(0, 'rgba(53,214,255,.22)'); gr.addColorStop(.45, 'rgba(53,214,255,.05)'); gr.addColorStop(1, 'rgba(53,214,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 512, 512);
  const disk = new THREE.Mesh(new THREE.CircleGeometry(GAME_R + 4, 64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
  disk.rotation.x = -Math.PI / 2; disk.position.y = -0.01; scene.add(disk);
  for (const [r, o] of [[MON_R - 0.5, .25], [GAME_R, .18], [HOST_R, .08]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.02, r + 0.02, 160), flat(C.cyan, o));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; scene.add(ring);
  }
}

// ---------------------------------------------------------------- core (fleet state)
const core = new THREE.Group(); scene.add(core);
const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 3), glow(C.green, 2.2));
coreOrb.position.y = 1.5; core.add(pickable(coreOrb, { kind: 'core' }));
const coreRings = [1.35, 1.75].map((r, i) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 8, 96), glow(C.cyan, .9));
  m.position.y = 1.5; m.rotation.x = Math.PI / 2 + (i ? .5 : -.35); core.add(m); return m;
});
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 9, 24, 1, true), flat(C.cyan, 0.12, true));
beam.position.y = 4.5; core.add(beam);
const corePad = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.18, 32), glow(C.deep, 1)); corePad.position.y = 0.09; core.add(corePad);
const coreLbl = label('<div class="n">—</div><div class="s"></div>', 'core', { kind: 'core' });
coreLbl.position.set(0, -0.15, 1.6); core.add(coreLbl);

// ---------------------------------------------------------------- host towers
const towers = {};
HOSTS.forEach((name, i) => {
  const a = Math.PI / 4 + i * Math.PI / 2;                // NE, SE, SW, NW as in the 2D reactor
  const g = new THREE.Group(); g.position.set(HOST_R * Math.sin(a), 0, -HOST_R * Math.cos(a)); g.userData.angle = a;
  scene.add(g);
  const info = { kind: name === 'pve' ? 'pve' : 'host', id: name };
  const base = new THREE.Mesh(GEO.base, glow(C.deep, 0.6)); base.position.y = 0.11; g.add(base);
  const rim = new THREE.Mesh(GEO.baseRim, glow(C.cyan, 1.4)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.23; g.add(rim);
  const floors = [];
  for (let f = 0; f < FLOORS; f++) {
    const m = new THREE.Mesh(GEO.floor, glow(C.deep, .5, .55)); m.position.y = 0.45 + f * (TOWER_H / FLOORS);
    const e = new THREE.LineSegments(GEO.floorEdge, new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: .18 }));
    m.add(e); g.add(m); floors.push(m);
  }
  const memCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1, 16), glow(C.cyan2, 1.5)); g.add(memCore);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.55, 6), glow(C.cyan, 1.2)); cap.position.y = 0.45 + TOWER_H + 0.15; g.add(cap);
  const hit = new THREE.Mesh(GEO.hit, new THREE.MeshBasicMaterial({ visible: false }));
  hit.scale.y = TOWER_H + 1; hit.position.y = (TOWER_H + 1) / 2; g.add(pickable(hit, info));
  const lbl = label(`<div class="n">${name.toUpperCase()}</div><div class="s"></div>`, '', info);
  lbl.position.set(0, TOWER_H + 1.45, 0); g.add(lbl);
  const blocks = new THREE.Group(); g.add(blocks);
  towers[name] = { g, rim, floors, memCore, cap, lbl, blocks, info, top: new THREE.Vector3(0, TOWER_H + 0.6, 0) };
});

// Plex screen floats beside PlexBoy
const plexScreen = (() => {
  const t = towers.PlexBoy; const g = new THREE.Group();
  const out = new THREE.Vector3(Math.sin(t.g.userData.angle), 0, -Math.cos(t.g.userData.angle));
  g.position.copy(t.g.position).addScaledVector(out, 1.6).add(new THREE.Vector3(0, TOWER_H - 0.4, 0));
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .74), glow(C.gold, 0.25, .9));
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.35, .79)), new THREE.LineBasicMaterial({ color: C.gold }));
  g.add(pickable(frame, { kind: 'plex' })); g.add(edge); scene.add(g);
  const lbl = label('<div class="n">PLEX</div><div class="s"></div>', 'small', { kind: 'plex' }); lbl.position.set(0, -0.62, 0); g.add(lbl);
  return { g, frame, edge, lbl };
})();

// ---------------------------------------------------------------- dynamic groups
const monRing = new THREE.Group(); scene.add(monRing);
const gameRing = new THREE.Group(); scene.add(gameRing);
const links = new THREE.Group(); scene.add(links);
function clear(group) { unpick(group); for (const c of [...group.children]) { group.remove(c); c.traverse(o => { if (o.isCSS2DObject) o.element.remove(); }); } }

// ---------------------------------------------------------------- data helpers (work for live and demo data)
let D = null;
const feedHost = n => D?.feed?.hosts?.find(h => h.name === n) || null;
const worstDisk = h => h?.disks?.length ? h.disks.reduce((a, b) => (b.freePct < a.freePct ? b : a)) : null;
function svcStatus(s) {
  if (s.status === 'paused' || s.status === 'retired') return s.status;
  const g = D?.mc?.find(x => x.name === s.name); if (g) return g.online ? 'up' : 'down';
  if (s.kind === 'game-udp') { const c = feedHost(s.host)?.docker?.containers?.find(c => c.name === s.name); return c ? (c.state === 'running' ? 'up' : 'down') : 'none'; }
  return D?.kuma?.byName?.[`${s.host} · ${s.label}`]?.status || 'none';
}
function fmtAgo(iso) {
  if (!iso) return ''; const s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
  return s < 90 ? `${Math.round(s)}s ago` : s < 5400 ? `${Math.round(s / 60)}m ago` : `${(s / 3600).toFixed(1)}h ago`;
}
const pctCol = (v, warn, crit) => v == null ? C.off : v >= crit ? C.red : v >= warn ? C.gold : C.cyan;
function fleetState() {
  const f = D.feed; if (!f) return 'NO FEED';
  return f.critCount || f.hosts.some(h => !h.reachable) ? 'CRIT' : f.warnCount ? 'WARN' : 'OK';
}
function games() {
  const mc = (D.mc || []).map(g => ({ ...g, online: !!g.online, players: g.players || 0 }));
  const udp = HB.services.filter(s => s.kind === 'game-udp' && !s.name.startsWith('bedrock')).map(s => {
    const c = feedHost(s.host)?.docker?.containers?.find(c => c.name === s.name);
    return { ...s, online: c?.state === 'running', players: 0, max: 0, version: c?.status || s.status, udp: true, retiredish: s.status !== 'live' };
  });
  return [...mc, ...udp];
}

// ---------------------------------------------------------------- apply data to the world
function apply(d) {
  D = d;
  const all = Object.values(d.kuma?.byName || {}); const up = all.filter(m => m.status === 'up').length;
  const state = fleetState(); const sc = state === 'OK' ? C.green : state === 'WARN' ? C.gold : C.red;
  coreOrb.material = glow(sc, 1.1); coreLight.color.setHex(sc);
  beam.material = flat(sc, .05, true);
  const scss = '#' + sc.toString(16).padStart(6, '0');
  coreLbl.element.innerHTML = `<div class="n" style="color:${scss};text-shadow:0 0 14px ${scss}">${state}</div><div class="s">${up}/${all.length} UP · ${esc(fmtAgo(d.feed?.generatedAt)).toUpperCase()}</div>`;

  // towers
  for (const name of HOSTS) {
    const t = towers[name]; let cpu, mem, ok, disk;
    if (name === 'pve') { cpu = d.pve?.cpu; mem = d.pve?.memPct; ok = !!d.pve; disk = d.pve ? 100 - d.pve.rootPct : null; }
    else { const h = feedHost(name); cpu = h?.cpuPct; mem = h?.memUsedPct; ok = !!h?.reachable; disk = worstDisk(h)?.freePct; }
    const lit = cpu == null ? 0 : Math.max(1, Math.round(cpu / 100 * FLOORS));
    const fc = ok ? pctCol(cpu, 70, 90) : C.red;
    t.floors.forEach((m, i) => { m.material = i < lit ? glow(fc, .75, .9) : glow(ok ? C.deep : 0x2a0d0b, .35, .35); m.children[0].material.color.setHex(ok ? C.cyan : C.red); });
    const mh = Math.max(.05, (mem ?? 0) / 100 * TOWER_H);
    t.memCore.scale.y = mh; t.memCore.position.y = 0.3 + mh / 2; t.memCore.material = glow(ok ? pctCol(mem, 80, 90) === C.cyan ? C.cyan2 : pctCol(mem, 80, 90) : C.off, .8);
    t.rim.material = glow(disk == null ? C.off : disk < 10 ? C.red : disk < 20 ? C.gold : C.cyan, 1);
    t.cap.material = glow(ok ? C.cyan : C.red, ok ? .8 : 1.6);
    t.lbl.element.classList.toggle('down', !ok);
    t.lbl.element.querySelector('.s').textContent = cpu != null ? `CPU ${cpu}% · MEM ${mem}%` : ok ? 'PORTS ONLY' : 'NOT RESPONDING';
    t.ok = ok;

    // blocks: containers (or pve guests) arranged in rings around the base
    clear(t.blocks);
    const items = name === 'pve'
      ? (d.pve?.guests || []).map(g => ({ id: g.name, kind: 'guest', on: g.status === 'running', col: g.status === 'running' ? C.cyan : C.off, h: g.status === 'running' ? .55 + Math.min(.6, (g.mem || 0) / 2 ** 34) : .12 }))
      : (feedHost(name)?.docker?.containers || []).slice().sort((a, b) => (b.state === 'running') - (a.state === 'running')).map(c => ({
          id: c.name, kind: 'container', on: c.state === 'running',
          col: c.state !== 'running' ? C.off : c.health === 'unhealthy' ? C.gold : C.green, h: c.state === 'running' ? .32 : .08 }));
    let idx = 0;
    for (const [r, cap] of [[2.25, 18], [2.75, 24], [3.25, 30]]) {
      const n = Math.min(cap, items.length - idx); if (n <= 0) break;
      for (let k = 0; k < n; k++, idx++) {
        const it = items[idx]; const a = (k / n) * Math.PI * 2 + (r * 1.7);
        const m = new THREE.Mesh(it.kind === 'guest' ? GEO.guest : GEO.block, glow(it.col, it.on ? .6 : .3, it.on ? 1 : .6));
        m.scale.y = it.h; m.position.set(r * Math.cos(a), it.h / 2 + .02, r * Math.sin(a));
        t.blocks.add(pickable(m, { kind: it.kind, id: it.id, host: name }));
      }
    }
  }

  // plex
  const streams = d.plex?.streams || 0;
  plexScreen.frame.material = glow(d.plex ? C.gold : C.off, streams ? 1.6 : .22, .9);
  plexScreen.edge.material.color.setHex(d.plex ? C.gold : C.red);
  plexScreen.lbl.element.classList.toggle('hot', streams > 0);
  plexScreen.lbl.element.querySelector('.s').textContent = d.plex ? (streams ? `${streams} streaming` : 'idle') : 'no data';

  // monitor ring
  clear(monRing);
  const mons = (d.kuma?.groups || []).flatMap(g => g.monitors);
  mons.forEach((m, i) => {
    const a = (i / Math.max(1, mons.length)) * Math.PI * 2; const h = m.status === 'down' ? 1.1 : m.status === 'up' ? .45 : .3;
    const bar = new THREE.Mesh(GEO.monBar, glow(ST[m.status] || C.cyan, m.status === 'down' ? 1.4 : .6));
    bar.scale.y = h; bar.position.set(MON_R * Math.cos(a), h / 2, MON_R * Math.sin(a)); bar.rotation.y = -a;
    monRing.add(pickable(bar, { kind: 'monitor', id: m.name }));
  });

  // game crystals + links to their host
  clear(gameRing); clear(links);
  const gs = games();
  gs.forEach((g, i) => {
    const a = -Math.PI / 2 + ((i + .5) / gs.length) * Math.PI * 2;
    const col = g.retiredish ? C.off : !g.online ? C.red : g.players ? C.gold : C.green;
    const grp = new THREE.Group(); grp.position.set(GAME_R * Math.cos(a), 1.25, GAME_R * Math.sin(a)); grp.userData.phase = i * 0.9;
    const s = 1 + Math.min(1.2, g.players * 0.15);
    const cr = new THREE.Mesh(GEO.crystal, glow(col, g.online ? 1.1 : .7, g.retiredish ? .45 : 1)); cr.scale.setScalar(g.retiredish ? .7 : s);
    grp.add(cr);
    const hit = new THREE.Mesh(GEO.crystalHit, new THREE.MeshBasicMaterial({ visible: false })); grp.add(pickable(hit, { kind: 'game', id: g.name }));
    const pad = new THREE.Mesh(new THREE.RingGeometry(.45, .52, 24), flat(col, .5)); pad.rotation.x = -Math.PI / 2; pad.position.y = -1.22; grp.add(pad);
    const lbl = label(`<div class="n">${esc(g.label)}${g.players ? ` · ${g.players}` : ''}</div>`, `small ${g.players ? 'hot' : ''} ${!g.online && !g.retiredish ? 'down' : ''} ${g.retiredish ? 'dim' : ''}`, { kind: 'game', id: g.name });
    lbl.position.set(0, -.75, 0); grp.add(lbl);
    gameRing.add(grp);
    const host = towers[g.host]; if (host && !g.retiredish) {
      const p0 = host.g.position.clone().add(host.top), p1 = grp.position.clone();
      const mid = p0.clone().lerp(p1, .5); mid.y += 2.2;
      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40));
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: col, dashSize: .25, gapSize: .35, transparent: true, opacity: g.online ? .55 : .3 }));
      line.computeLineDistances(); links.add(line);
    }
  });

  $('#briefing').innerHTML = briefing();
  if (selected) select(selected, true);
}

function briefing() {
  const h = new Date().getHours(); const parts = [`${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, sir.`];
  const f = D.feed; const all = Object.values(D.kuma?.byName || {}); const up = all.filter(m => m.status === 'up').length;
  if (!f) parts.push('<span class="crit">I have no fleet snapshot.</span>');
  else {
    const dn = f.hosts.filter(x => !x.reachable).map(x => x.name);
    parts.push(dn.length ? `<span class="crit">${esc(dn.join(' and '))} ${dn.length > 1 ? 'are' : 'is'} not responding.</span>` : `All ${f.hosts.length} machines are responding.`);
    parts.push(`<b>${up} of ${all.length}</b> monitors are green.`);
    if (f.alerts?.length) parts.push(`<span class="warn">${f.alerts.length} alert${f.alerts.length > 1 ? 's' : ''}</span> — touch the core for details.`);
  }
  const gs = games().filter(g => !g.retiredish); const pl = gs.reduce((a, g) => a + g.players, 0); const off = gs.filter(g => !g.online).length;
  parts.push(off ? `<span class="warn">${off} of ${gs.length}</span> game servers are dark.` : `All ${gs.length} game servers answer.`);
  parts.push(pl ? `<b>${pl}</b> player${pl > 1 ? 's' : ''} online.` : 'No players online.');
  return parts.join(' ');
}

// ---------------------------------------------------------------- detail panel
let selected = null;
const bar = (lbl, v, col, txt) => `<div class="bar"><span>${lbl}</span><span class="t"><i style="width:${Math.max(0, Math.min(100, v ?? 0))}%;background:${col}"></i></span><b>${txt ?? (v == null ? '—' : Math.round(v) + '%')}</b></div>`;
const hex = c => '#' + c.toString(16).padStart(6, '0');
function svcRows(list) {
  if (!list.length) return '<li><span class="dot"></span><span style="color:var(--dim)">none</span><span></span></li>';
  return list.map(s => { const st = svcStatus(s); const name = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label);
    return `<li><span class="dot ${st}"></span><span>${name}</span><span class="r">${esc(st === 'none' ? (s.url ? 'link' : '—') : st)}${s.host !== selected?.id ? ' · ' + esc(s.host) : ''}</span></li>`; }).join('');
}
function panelHtml(info) {
  const k = info.kind;
  if (k === 'core') {
    const f = D.feed; const st = fleetState();
    const down = Object.values(D.kuma?.byName || {}).filter(m => m.status !== 'up');
    const net = HB.services.filter(s => ['cloud', 'udm'].includes(s.host) && s.status === 'live');
    return `<h2>FLEET · ${st}<small>feed ${esc(fmtAgo(f?.generatedAt) || 'missing')}</small></h2>
      <p class="note" style="font-size:13px;color:var(--ice);font-family:'Exo 2'">${briefing()}</p>
      <h3>Alerts <span>${f?.alerts?.length || 0}</span></h3><ul class="rows">${(f?.alerts || []).map(a => `<li><span class="dot warn"></span><span>${esc(a.msg)}</span><span class="r">${esc(a.host)}</span></li>`).join('') || '<li><span class="dot up"></span><span>none</span><span></span></li>'}</ul>
      <h3>Monitors not green <span>${down.length}</span></h3><ul class="rows">${down.map(m => `<li><span class="dot ${m.status}"></span><span>${esc(m.name)}</span><span class="r">${m.status}</span></li>`).join('') || '<li><span class="dot up"></span><span>all green</span><span></span></li>'}</ul>
      <h3>Network &amp; cloud <span>${net.length}</span></h3><ul class="rows">${svcRows(net)}</ul>`;
  }
  if (k === 'host') {
    const h = feedHost(info.id); const ip = HB.hostIp[info.id]; const w = worstDisk(h);
    const cont = h?.docker?.containers || []; const run = cont.filter(c => c.state === 'running');
    const sv = HB.services.filter(s => s.host === info.id && s.status === 'live');
    const contRows = cont.slice().sort((a, b) => (a.health === 'unhealthy' ? -1 : 0) - (b.health === 'unhealthy' ? -1 : 0) || (b.state === 'running') - (a.state === 'running') || a.name.localeCompare(b.name))
      .map(c => `<li><span class="dot ${c.state !== 'running' ? '' : c.health === 'unhealthy' ? 'warn' : 'up'}"></span><span>${esc(c.name)}</span><span class="r">${esc(c.health === 'unhealthy' ? 'unhealthy' : c.status || c.state)}</span></li>`).join('');
    return `<h2>${esc(info.id.toUpperCase())}<small>${esc(ip || '')} · ${h ? (h.reachable ? 'online' : '<span class="crit">NOT RESPONDING</span>') : 'no data'}${h?.uptimeHours != null ? ' · up ' + h.uptimeHours.toFixed(0) + 'h' : ''}</small></h2>
      <div class="bars">${bar('CPU', h?.cpuPct, hex(pctCol(h?.cpuPct, 70, 90)))}${bar('MEM', h?.memUsedPct, hex(pctCol(h?.memUsedPct, 80, 90)), h?.memUsedPct != null ? `${h.memUsedPct}%` : '—')}
      ${(h?.disks || []).map(dk => bar(esc(dk.drive) + ' free', dk.freePct, hex(dk.freePct < 10 ? C.red : dk.freePct < 20 ? C.gold : C.cyan), `${dk.freeGB.toFixed(0)}G`)).join('')}</div>
      ${h?.memFreeGB != null ? `<div class="note">free memory ${h.memFreeGB.toFixed(0)} GB${w ? ` · tightest disk ${esc(w.drive)} ${w.freePct}%` : ''}</div>` : ''}
      ${info.id === 'PlexBoy' ? `<h3>Plex <span>${D.plex ? D.plex.streams + ' streaming' : 'no data'}</span></h3><ul class="rows">${(D.plex?.sessions || []).map(s => `<li><span class="dot up"></span><span>${esc(s.user)} · ${esc(s.title)}</span><span class="r">${esc(s.state)}</span></li>`).join('') || '<li><span class="dot"></span><span style="color:var(--dim)">nobody watching</span><span></span></li>'}</ul>` : ''}
      <h3>Services <span>${sv.filter(s => svcStatus(s) === 'up').length}/${sv.length} up</span></h3><ul class="rows">${svcRows(sv)}</ul>
      ${cont.length ? `<h3>Containers <span>${run.length}/${cont.length} running</span></h3><ul class="rows">${contRows}</ul>` : ''}`;
  }
  if (k === 'pve') {
    const p = D.pve; const sv = HB.services.filter(s => (PVE_GUESTS.has(s.host) || s.host === 'pve') && s.status === 'live');
    return `<h2>PVE<small>192.168.1.6 · ${p ? 'online · up ' + p.uptimeDays + 'd' : '<span class="crit">no data</span>'}</small></h2>
      <div class="bars">${bar('CPU', p?.cpu, hex(pctCol(p?.cpu, 70, 90)))}${bar('MEM', p?.memPct, hex(pctCol(p?.memPct, 80, 90)), p ? `${p.memUsedGB}/${p.memTotalGB}G` : '—')}${bar('ROOT', p?.rootPct, hex(pctCol(p?.rootPct, 75, 90)))}</div>
      <h3>Guests <span>${(p?.guests || []).filter(g => g.status === 'running').length}/${p?.guests?.length || 0} running</span></h3>
      <ul class="rows">${(p?.guests || []).slice().sort((a, b) => a.vmid - b.vmid).map(g => `<li><span class="dot ${g.status === 'running' ? 'up' : ''}"></span><span>${esc(g.name)}</span><span class="r">${g.type} ${g.vmid} · ${esc(g.status)}</span></li>`).join('')}</ul>
      <h3>Services on guests <span>${sv.length}</span></h3><ul class="rows">${svcRows(sv)}</ul>`;
  }
  if (k === 'guest') {
    const g = D.pve?.guests?.find(x => x.name === info.id); const sv = HB.services.filter(s => s.host === info.id && s.status === 'live');
    return `<h2>${esc(info.id)}<small>${g ? `${g.type} ${g.vmid} on pve · ${esc(g.status)}` : 'guest'}</small></h2>
      ${g?.mem ? `<div class="note">${(g.mem / 2 ** 30).toFixed(1)} GB allotted${g.cpu != null ? ` · CPU ${(g.cpu * 100).toFixed(0)}%` : ''}</div>` : ''}
      <h3>Services <span>${sv.length}</span></h3><ul class="rows">${svcRows(sv)}</ul>`;
  }
  if (k === 'container') {
    const c = feedHost(info.host)?.docker?.containers?.find(x => x.name === info.id); const sv = HB.services.find(s => s.name === info.id);
    return `<h2>${esc(info.id)}<small>container on ${esc(info.host)}</small></h2>
      <div class="big">${esc(c?.state || '—')}<small>${esc(c?.health || '')}</small></div><div class="note">${esc(c?.status || '')}</div>
      ${sv ? `<h3>Service</h3><ul class="rows">${svcRows([sv])}</ul>${sv.note ? `<div class="note">${esc(sv.note)}</div>` : ''}` : ''}`;
  }
  if (k === 'game') {
    const g = games().find(x => x.name === info.id); if (!g) return '';
    const mon = D.kuma?.byName?.[`${g.host} · ${g.label}`];
    return `<h2>${esc(g.label)}<small>${esc(g.host)}${g.port ? ' · port ' + g.port : ''} · ${esc(g.udp ? 'UDP game' : g.kind === 'game-mc' ? 'Minecraft Java' : 'Bedrock')}</small></h2>
      <div class="big" style="color:${g.online ? (g.players ? 'var(--gold)' : 'var(--green)') : 'var(--red)'}">${g.online ? (g.udp ? 'up' : `${g.players}/${g.max}`) : g.retiredish ? esc(g.status) : 'offline'}<small>${g.online && !g.udp ? 'players' : ''}</small></div>
      <div class="note">${esc(g.version || '')}${mon?.up24 != null ? ` · 24h uptime ${(mon.up24 * 100).toFixed(1)}%` : ''}</div>${g.note ? `<div class="note">${esc(g.note)}</div>` : ''}`;
  }
  if (k === 'monitor') {
    const m = D.kuma?.byName?.[info.id]; if (!m) return '';
    return `<h2>${esc(m.name)}<small>Uptime Kuma monitor</small></h2>
      <div class="big" style="color:${hex(ST[m.status] || C.cyan)}">${m.status}</div>
      <div class="note">${m.up24 != null ? `24h uptime ${(m.up24 * 100).toFixed(1)}%` : ''}${m.ping != null ? ` · ${m.ping} ms` : ''}</div>`;
  }
  if (k === 'plex') {
    return `<h2>PLEX<small>PlexBoy · ${D.plex ? D.plex.streams + ' streaming' : 'not answering'}</small></h2>
      <ul class="rows">${(D.plex?.sessions || []).map(s => `<li><span class="dot up"></span><span>${esc(s.user)} · ${esc(s.title)}</span><span class="r">${esc(s.state)}</span></li>`).join('') || '<li><span class="dot"></span><span style="color:var(--dim)">nobody watching</span><span></span></li>'}</ul>`;
  }
  return '';
}

function worldPos(info) {
  if (info.kind === 'core') return new THREE.Vector3(0, 1.5, 0);
  if (info.kind === 'host' || info.kind === 'pve') return towers[info.id].g.position.clone().add(new THREE.Vector3(0, 2.6, 0));
  if (info.kind === 'plex') return plexScreen.g.position.clone();
  const o = pickables.find(p => p.userData.pick.kind === info.kind && p.userData.pick.id === info.id);
  return o ? o.getWorldPosition(new THREE.Vector3()) : null;
}
let tween = null;
function flyTo(target, dist) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < .35) { dir.y = .35; dir.normalize(); }
  tween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: target.clone().addScaledVector(dir, dist), t1: target.clone() };
  if (STILL) tween.t = 1;
}
// keep the focused object centred in the space left of the open panel (desktop only)
function panelOffset(on) {
  if (on && innerWidth >= 760) camera.setViewOffset(innerWidth + 360, innerHeight, 360, 0, innerWidth, innerHeight);
  else camera.clearViewOffset();
}
function select(info, quiet) {
  selected = info; controls.autoRotate = false; panelOffset(true);
  $('#pbody').innerHTML = panelHtml(info); $('#panel').classList.add('open');
  if (!quiet) {
    const p = worldPos(info); const narrow = innerWidth < 760;
    if (p) { const d = { core: 17, host: 17, pve: 17, plex: 9 }[info.kind] || 9; flyTo(narrow ? p.clone().add(new THREE.Vector3(0, -2.2, 0)) : p, narrow ? d * 1.5 : d); }
  }
  for (const t of Object.values(towers)) t.lbl.element.classList.toggle('dim', !!(info.kind === 'host' || info.kind === 'pve') && t.info.id !== info.id);
}
function deselect() {
  selected = null; $('#panel').classList.remove('open'); panelOffset(false);
  for (const t of Object.values(towers)) t.lbl.element.classList.remove('dim');
}
function resetView() { deselect(); const h = homeCam(); tween = { t: STILL ? 1 : 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: h.pos, t1: h.target }; }
$('#close').addEventListener('click', deselect);
$('#reset').addEventListener('click', resetView);
addEventListener('keydown', e => { if (e.key === 'Escape') deselect(); });

// ---------------------------------------------------------------- pointer: hover tooltip + click
const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2(); let hovered = null; let downAt = null;
const tip = document.createElement('div');
Object.assign(tip.style, { position: 'fixed', pointerEvents: 'none', padding: '4px 8px', font: '12px "Share Tech Mono", monospace', color: '#E8F6FF',
  background: 'rgba(3,6,10,.85)', border: '1px solid rgba(53,214,255,.35)', display: 'none', zIndex: 5, whiteSpace: 'nowrap' });
document.body.appendChild(tip);
function tipText(i) {
  if (i.kind === 'monitor') { const m = D.kuma.byName[i.id]; return `${i.id} · ${m?.status}`; }
  if (i.kind === 'container') { const c = feedHost(i.host)?.docker?.containers?.find(x => x.name === i.id); return `${i.id} · ${c?.health === 'unhealthy' ? 'unhealthy' : c?.state}`; }
  if (i.kind === 'guest') { const g = D.pve?.guests?.find(x => x.name === i.id); return `${i.id} · ${g?.status}`; }
  if (i.kind === 'game') { const g = games().find(x => x.name === i.id); return `${g?.label} · ${g?.online ? (g.udp ? 'up' : g.players + '/' + g.max) : 'offline'}`; }
  if (i.kind === 'core') return 'fleet status';
  if (i.kind === 'plex') return `Plex · ${D.plex?.streams ?? 0} streaming`;
  return i.id;
}
function pick(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  return ray.intersectObjects(pickables, false)[0]?.object || null;
}
renderer.domElement.addEventListener('pointermove', e => {
  if (!D) return; const o = pick(e); hovered = o;
  renderer.domElement.style.cursor = o ? 'pointer' : '';
  if (o && e.pointerType === 'mouse') { tip.textContent = tipText(o.userData.pick); tip.style.display = 'block'; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 12 + 'px'; }
  else tip.style.display = 'none';
});
renderer.domElement.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!D || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const o = pick(e); if (o) select(o.userData.pick); else deselect();
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), .1), t = clock.elapsedTime;
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / .9); const k = 1 - Math.pow(1 - tween.t, 3);
    camera.position.lerpVectors(tween.p0, tween.p1, k); controls.target.lerpVectors(tween.t0, tween.t1, k);
    if (tween.t >= 1) tween = null;
  }
  if (!STILL) {
    coreRings[0].rotation.z += dt * .6; coreRings[1].rotation.z -= dt * .4; coreOrb.rotation.y += dt * .3;
    coreOrb.scale.setScalar(1 + Math.sin(t * 2) * .04);
    monRing.rotation.y -= dt * .025;
    gameRing.children.forEach(g => { g.children[0].rotation.y += dt * .8; g.children[0].position.y = Math.sin(t * 1.2 + g.userData.phase) * .18; });
    links.children.forEach(l => { l.material.dashOffset -= dt * .8; });
    for (const tw of Object.values(towers)) if (!tw.ok) tw.cap.visible = Math.sin(t * 6) > -.2;
  }
  controls.update();
  scene.fog.density = 0.55 / Math.max(8, camera.position.distanceTo(controls.target));   // fog scales with zoom
  plexScreen.g.quaternion.copy(camera.quaternion);
  composer.render(); labels.render(scene, camera);
  requestAnimationFrame(frame);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); panelOffset(!!selected);
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); labels.setSize(innerWidth, innerHeight);
});
setInterval(() => { const n = new Date(); $('#clock').textContent = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#date').textContent = n.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase(); }, 1000);
if (DEMO) $('#flat').href = '../c1-jarvis/';

// ---------------------------------------------------------------- data
async function load() { return DEMO ? (await import('./demo.js')).default() : HB.load(); }
async function refresh() {
  try { apply(await load()); $('#err').style.display = 'none'; }
  catch (e) { console.error(e); $('#briefing').innerHTML = `<span class="crit">I've lost the data link, sir. ${esc(e.message)}</span>`; }
}
await refresh();
setInterval(refresh, 60000);
frame();
const pre = params.get('select');   // ?select=host:PlexBoy for deep links (Stream Deck keys)
if (pre) {
  const [kind, ...rest] = pre.split(':'); const id = rest.join(':') || undefined;
  if (kind === 'host' && id === 'pve') select({ kind: 'pve', id }); else if (kind === 'core' || id) select({ kind, id });
}

// Fixture for ?demo: the same shape HB.load() returns, modelled on the hub's state of
// 2026-12-04 (48/58 monitors up, five Minecraft servers dark, File Browser / Media Manager /
// Mission Control down). Used for screenshots and for working on the scene away from the LAN.
export default function demo() {
  const S = window.HB_SERVICES || [];
  const DOWN = new Set(['file-browser', 'media-manager', 'mission-control', 'allthemons-mc', 'atm10-mc',
    'bedrock-survival', 'bedrock-creative']);
  const mon = [], byName = {};
  const add = (name, status, group) => { const m = { id: mon.length + 1, name, status, up24: status === 'up' ? .998 : .62, ping: status === 'up' ? 3 + mon.length % 9 : null, beats: [] }; mon.push({ m, group }); byName[name] = m; };
  for (const h of ['Server-Rig', 'PlexBoy', 'BlueRig', 'pve', 'hub', 'nginx-vm', 'fibi', 'plausible', 'udm']) add(`${h} · host`, 'up', 'hosts');
  for (const s of S) if (s.status === 'live' && s.kuma && s.kuma !== 'none') add(`${s.host} · ${s.label}`, DOWN.has(s.name) ? 'down' : 'up', s.fn);
  for (const s of S) if (s.status === 'paused' && s.kuma && s.kuma !== 'none') add(`${s.host} · ${s.label}`, 'paused', s.fn);
  // pad to the live count (gamedig ports with two probes, etc.)
  let i = 0; while (mon.length < 58) add(`Server-Rig · port ${25565 + i++}`, i < 2 ? 'down' : 'up', 'games');
  const groups = Object.entries(mon.reduce((a, { m, group }) => ((a[group] ||= []).push(m), a), {})).map(([name, monitors]) => ({ name, monitors }));

  const PLAYERS = { 'vanilla-mc': 0, 'cobblemon-mc': 0, 'create-mc': 0, 'dragons-mc': 0, 'atm11-mc': 0 };
  const VER = { 'vanilla-mc': '26.3', 'atm11-mc': '26.1.2', 'cobblemon-mc': '1.21.1', 'create-mc': '1.20.1', 'dragons-mc': '1.20.1' };
  const mc = S.filter(s => (s.kind === 'game-mc' || s.name.startsWith('bedrock')) && s.status === 'live').map(s => {
    const on = !DOWN.has(s.name) && s.name !== 'bettermc-mc';
    return { ...s, online: on, players: on ? PLAYERS[s.name] ?? 0 : 0, max: on ? 20 : 0, version: on ? VER[s.name] || '' : '' };
  });

  const containers = (host, fillers, stopped) => {
    const list = S.filter(s => s.host === host && s.kind !== 'link' && s.name !== 'plex').map(s => ({
      name: s.name, state: s.status === 'live' && !DOWN.has(s.name) ? 'running' : 'exited',
      status: s.status === 'live' && !DOWN.has(s.name) ? 'Up 5 days' : 'Exited (137) 3 months ago',
      health: s.name === 'media-manager-backend' ? 'unhealthy' : s.status === 'live' ? 'healthy' : null }));
    for (let k = 0; k < fillers; k++) list.push({ name: `${host.toLowerCase()}-svc-${k + 1}`, state: k < stopped ? 'exited' : 'running', status: k < stopped ? 'Exited (0) 2 weeks ago' : 'Up 18 hours', health: null });
    return list;
  };
  const feed = {
    generatedAt: new Date(Date.now() - 87e3).toISOString(), overall: 'WARN', critCount: 0, warnCount: 2,
    alerts: [{ key: 'disk:Server-Rig:C', host: 'Server-Rig', msg: 'C: 11% free (52 GB)' },
             { key: 'unhealthy:PlexBoy:media-manager-backend', host: 'PlexBoy', msg: 'container media-manager-backend reports unhealthy' }],
    hosts: [
      { name: 'Server-Rig', reachable: true, cpuPct: 31, memUsedPct: 66, memFreeGB: 44, uptimeHours: 430, disks: [{ drive: 'C:', freePct: 11, freeGB: 52 }, { drive: 'D:', freePct: 48, freeGB: 890 }], docker: { containers: containers('Server-Rig', 5, 0) } },
      { name: 'PlexBoy', reachable: true, cpuPct: 6, memUsedPct: 27, memFreeGB: 93, uptimeHours: 11, disks: [{ drive: 'C:', freePct: 41, freeGB: 380 }, { drive: 'M:', freePct: 17, freeGB: 937 }], docker: { containers: containers('PlexBoy', 8, 2) } },
      { name: 'BlueRig', reachable: true, cpuPct: 19, memUsedPct: 58, memFreeGB: 13, uptimeHours: 21, disks: [{ drive: 'C:', freePct: 34, freeGB: 310 }, { drive: 'H:', freePct: 26, freeGB: 489 }] },
      ...['hub', 'nginx-vm', 'fibi', 'plausible', 'udm'].map(name => ({ name, reachable: true })),
    ],
  };
  const g = (vmid, name, type, status, gb) => ({ vmid, name, type, status, mem: gb * 2 ** 30, cpu: status === 'running' ? .04 : 0 });
  const pve = { cpu: 6, memPct: 77, memUsedGB: 48.9, memTotalGB: 62.7, rootPct: 16, uptimeDays: 261,
    guests: [g(100, 'fibi', 'lxc', 'running', 4), g(101, 'plausible', 'lxc', 'running', 4), g(102, 'rustdeskserver', 'lxc', 'running', 1),
      g(110, 'hub', 'lxc', 'running', 4), g(1001, 'nginx-vm', 'qemu', 'running', 8), g(1002, 'Ubuntu-Server-mini', 'qemu', 'stopped', 4),
      g(1004, 'homarr-vm', 'qemu', 'stopped', 2), g(1005, 'homepage-vm', 'qemu', 'running', 2), g(1006, 'homeassistant', 'qemu', 'running', 6),
      g(1007, 'rise', 'qemu', 'running', 8)] };
  return { feed, kuma: { groups, byName }, mc, plex: { streams: 0, sessions: [] }, pve, at: new Date() };
}

# Changelog

Versioning follows `VERSIONING.md` in the brain repo: SemVer, `+YYYYMMDD.hash` build stamp, newest first.

## Unreleased
- C4 World on :3304: the JARVIS data as a Three.js scene. Hosts are towers (lit floors = CPU, core = memory, rim = tightest disk), containers and pve guests are blocks, game servers are crystals linked to their host, the Uptime Kuma monitors form a ring, Plex is a screen by PlexBoy. Click anything for its live panel; `?select=host:PlexBoy` deep-links (used by the Stream Deck World keys in deckops); `?demo` renders fixture data. Three.js r187 vendored under `custom/shared/vendor/three` so the page needs nothing from a CDN.

## 0.3.0+20261028.929be28 (2026-10-28)
**baseline**: versioning started. Homelab front door on pve LXC 110: Uptime Kuma plus the dashboard bake-off. Still a bake-off until Chris picks a winner. Note: live hub not yet redeployed with the 10/14 BetterMC/Scrypted edits (run ops/deploy.sh + kuma-sync).
- PR #1: Phase 0+1, hub LXC, Uptime Kuma, six-variant bake-off

# Changelog

Versioning follows `VERSIONING.md` in the brain repo: SemVer, `+YYYYMMDD.hash` build stamp, newest first.

## Unreleased (0.4.0)
**minor**: new front door `c5-home` on :3305, "Brain over Map" (BR-19): live homelab map behind a see-through 3D brain, live events, brain commit feed, Spaces launcher and search-everything. Three.js r128 vendored. `ops/sync-artifacts.py` builds the launcher list from the private brain repo.

## 0.3.0+20261028.929be28 (2026-10-28)
**baseline**: versioning started. Homelab front door on pve LXC 110: Uptime Kuma plus the dashboard bake-off. Still a bake-off until Chris picks a winner. Note: live hub not yet redeployed with the 10/14 BetterMC/Scrypted edits (run ops/deploy.sh + kuma-sync).
- PR #1: Phase 0+1, hub LXC, Uptime Kuma, six-variant bake-off

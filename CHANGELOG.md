# Changelog

All notable changes to Tanlabs Live Fish Game are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.2.0] — 2026-07-31

### Added

- Compact board score formatter (`formatBoardScore`) with K/M/B units and vi-style comma decimals (e.g. `1299` → `1,2 K`)
- Synced leaderboard layout and UI visibility (`uiLayout`) across clients via the game room
- Phaser FPS target raised to 120 (min 30) for high-refresh desktop / OBS overlays
- Fish AI: wall-slide when pressed into bounds, keep-swimming floor so fish do not park at zero velocity
- Facing dwell with immediate flip when swimming backwards (no reverse-facing drift)
- Leaderboard name truncation (max 20 characters + ellipsis)

### Changed

- Top leaderboard row order: rank → name → score; narrower panel with a wider score column
- Live board scores read from `fishes` (live EXP) instead of a stale periodic `leaderboard` snapshot
- Engine leaderboard rebuild interval ~125ms (HUD no longer depends on every sim tick)
- Nameplates bake to images, counter-scale by zoom, and cache `invZoom` to cut per-frame cost
- Fish swim box uses the full world width (removed artificial 1920-centered clamp vs food spawn)
- Avoid/Chase use soft-steer with max turn rate; larger fish only flee clearly bigger threats
- Wander near-stop turns stay in the forward hemisphere (±90°)

### Fixed

- Fish stuck / jittering on left and right edges (bounce + AI re-aim into walls)
- Fish left/right sprite flip-flop from hard velocity sets and weak facing hysteresis
- Score display showing values like `12,166 K` instead of compact K form
- Leaderboard drag/position sync and desktop visibility toggles

### Performance

- Nameplate zoom scale updates only when camera zoom changes
- Top leaderboard rebuild gated by a fishes score signature; HUD throttle remains 200ms

## [0.1.0] — 2026-07-28

### Added

- Initial TikTok Live Fish Game monorepo (React, Phaser, Cloudflare Workers, Durable Objects, D1)

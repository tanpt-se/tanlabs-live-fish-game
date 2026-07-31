# Phase 2 — Definition of Done

## Checklist

- [x] `/admin` dashboard (overview, players, event log, controls)
- [x] Pause / Resume / Spawn Boss / Food Rain / Blood Moon / Reset
- [x] `MockLiveSocket` emits live events every 2–5s (≥10 event kinds)
- [x] Game responds in realtime via shared `LiveSessionProvider` (no page reload)
- [x] Event log + leaderboard update from engine state
- [x] Live FX overlay (Rose, Heart, Food Rain, Boss, Evolution, Level Up, Kill, …)
- [x] Game Engine stays free of Phaser/React; UI/admin only dispatch `GameEvent`

## Manual

1. `pnpm dev`
2. Open `/` — watch FX + leaderboard as mock live events arrive
3. Open `/admin` in same tab via link — controls affect the same session
4. Toggle Mock Live on/off; pause/resume; spawn boss; blood moon

## Commands

```bash
pnpm test
pnpm verify:push
```

# Phase 1 — Definition of Done

## Checklist

- [x] React + Phaser run via `pnpm dev`
- [x] ≥ 100 fish seeded (`world.fishCount: 100`)
- [x] FPS overlay in Phaser (target > 55 on desktop)
- [x] Fish AI: Idle / FindFood / Eat / RandomMove / AvoidBigger / ChaseSmaller
- [x] Food auto-spawn
- [x] Level up + evolution stages (0–4)
- [x] Leaderboard updates from engine subscriptions
- [x] Death + respawn
- [x] Offline / mock-only data (`packages/mock` + `/mock/*`)
- [x] Game engine free of Phaser/React/Hono imports
- [x] Teardown on unmount (`provider.destroy`, `game.destroy`, unsubscribe)

## Manual soak (30 min)

1. `pnpm dev`
2. Leave `/` open for 30 minutes
3. Confirm FPS stays healthy and heap does not climb unbounded (Chrome Performance monitor)
4. Navigate away / remount — canvas and listeners must clear

## Commands

```bash
pnpm test
pnpm check
pnpm verify:push
```

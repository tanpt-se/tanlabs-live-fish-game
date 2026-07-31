# Frontend / monorepo architecture

## Event flow

```text
TikTok approved provider / SimulatedLive
            │
            ▼
 Ingestion Gateway
 (auth / validate / dedupe)
            │
            ▼
     GameEngine (inside GameRoom DO)
            │
            ▼
 Sequenced snapshot + delta WebSocket
            │
     ┌──────┴──────┐
     ▼             ▼
  Phaser        React HUD / Admin
```

Game Engine only consumes `GameEvent`. It never imports Phaser, React, or Hono.

## Workspace layout

```text
apps/
  game/          # React + Vite + Phaser view (cloud client)
  worker/        # Hono API + GameRoom Durable Object
packages/
  types/         # shared GameEvent + entity types
  game-engine/   # pure simulation (runs in Durable Object)
  mock/          # seed JSON (+ Phase 1/2 helpers)
  cloud/         # Worker/WS client for the React app
  ui/            # shared UI helpers
```

## apps/game layering

```text
app → scenes → content
 |       |          |
 |       v          v
 +----→ game ----→ shared
```

- `app`: bootstrap, router, config
- `scenes`: `/` GamePage, `/admin` AdminPage
- `game/systems/session`: cloud `LiveSessionProvider`
- `game/phaser`: Phaser view sync only
- `game/ui`: live FX overlay

## Phase boundaries

| Phase | Source of events                       | Storage      |
| ----- | -------------------------------------- | ------------ |
| 1     | mock API + local engine                | in-memory    |
| 2     | MockLiveSocket + admin (client engine) | in-memory    |
| 3     | Gateway + DO + sequenced WS            | DO + D1 + R2 |

`GameRoom` checkpoints authoritative state in Durable Object storage. D1 stores
room-scoped analytics and leaderboards. TikTok adapters submit normalized,
idempotent envelopes to `/api/ingest/tiktok`; they never import `game-engine`.

## Verify

Run `pnpm verify:push` before pushing (`format` + `lint` + `test` + `check`).

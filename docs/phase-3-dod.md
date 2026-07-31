# Phase 3 — Definition of Done

## Checklist

- [x] Worker API: `/api/game`, `/api/event`, `/api/leaderboard`, `/api/players`, `/api/admin`, `/api/assets`
- [x] Durable Object `GameRoom` owns authoritative `GameEngine`
- [x] WebSocket `/api/ws/:roomId` broadcasts sequenced snapshot + delta state
- [x] DO storage restores authoritative state after restart / hibernation
- [x] D1 persists room-scoped sessions / players / leaderboard / statistics
- [x] R2 asset catalog (+ object GET; fallback catalog when bucket empty)
- [x] Client uses `@tanlabs/cloud` (no runtime mock / local engine)
- [x] Live connector is swappable (`SimulatedLiveConnector` → `TikTokLiveConnector` stub)
- [x] Admin controls require a server-side secret and go through the API
- [x] TikTok ingestion boundary validates and deduplicates normalized events

## Local

```bash
pnpm install
cp apps/game/.dev.vars.example apps/game/.dev.vars
pnpm --filter @tanlabs/game db:migrate:local
pnpm dev
```

## Deploy

Create real D1 + R2 resources, put IDs in `apps/game/wrangler.json`, then:

```bash
pnpm --filter @tanlabs/game exec wrangler d1 migrations apply tanlabs-fish-db --remote
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_USERNAME
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_PASSWORD
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_TOKEN
pnpm --filter @tanlabs/game exec wrangler secret put INGEST_TOKEN
pnpm deploy
```

## TikTok

Use an approved TikTok LIVE provider to translate source events into the
versioned envelope documented in `docs/tiktok-live-production.md`.

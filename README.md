# Tanlabs Live Fish Game

Phase 3 — Cloudflare Workers + Durable Objects + D1 + R2.

## Develop

```bash
pnpm install
cp apps/game/.dev.vars.example apps/game/.dev.vars
pnpm --filter @tanlabs/game db:migrate:local
pnpm dev
```

Open **http://127.0.0.1:5180/** (not another app on `:5173`).

- `/` — Phaser viewer with reconnecting cloud session
- `/admin` — authenticated operator controls

Set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and long, different values for
`ADMIN_TOKEN` and `INGEST_TOKEN` in `apps/game/.dev.vars`. Sign in on `/admin`
with the configured username/password; the browser receives only an HttpOnly
signed session cookie. `ADMIN_TOKEN` remains available for Bearer authentication
by trusted operational tools.

Spine fish assets and export requirements are documented in
[`docs/spine-fish-pipeline.md`](docs/spine-fish-pipeline.md).

## TikTok LIVE

```bash
cp apps/tiktok-gateway/.env.example apps/tiktok-gateway/.env
pnpm dev:live
```

Set `TIKTOK_USERNAME` in the gateway `.env` and use the same `INGEST_TOKEN` as
`apps/game/.dev.vars`. Events from the LIVE room are normalized and sent to the
game through `/api/ingest/tiktok`.

## Verify

```bash
pnpm verify:push
```

## Docs

- [docs/source-architecture.md](docs/source-architecture.md)
- [docs/phase-1-dod.md](docs/phase-1-dod.md)
- [docs/phase-2-dod.md](docs/phase-2-dod.md)
- [docs/phase-3-dod.md](docs/phase-3-dod.md)
- [docs/tiktok-live-production.md](docs/tiktok-live-production.md)

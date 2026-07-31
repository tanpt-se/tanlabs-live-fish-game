# TikTok LIVE production integration

## Access gate

TikTok's public webhook event catalog does not list LIVE comments, Gifts,
joins, likes, follows, or shares. Login Kit supplies OAuth identity, not a LIVE
interaction stream. Production integration therefore requires a TikTok-approved
LIVE capability or approved partner that explicitly permits these events.

- https://developers.tiktok.com/doc/webhooks-events
- https://developers.tiktok.com/doc/login-kit-overview
- https://www.tiktok.com/live/studio/help/article/Get-started-with-your-first-LIVE/Learn-the-basics-of-LIVE

Do not place an unofficial reverse-engineered protocol inside `GameRoom`.

## Community connector gateway

The repository includes a separate Node.js gateway in `apps/tiktok-gateway`
using `tiktok-live-connector@2.4.3`. The package is unofficial, reverse
engineered, AGPL-3.0-only, and its maintainers explicitly state that it is not
production-ready. Keep it outside Cloudflare Workers and review the package's
license and operational risk before deploying it.

Configure it locally:

```bash
cp apps/tiktok-gateway/.env.example apps/tiktok-gateway/.env
```

Required values:

- `TIKTOK_USERNAME`: unique TikTok username without `@`.
- `GAME_INGEST_URL`: local or deployed `/api/ingest/tiktok` URL.
- `GAME_ROOM_ID`: target game room, normally `main`.
- `INGEST_TOKEN`: exactly the same secret configured on the game Worker.

Optional values:

- `TIKTOK_ROOM_ID`: skips username-to-room resolution when already known.
- `TIKTOK_SIGN_API_KEY`: Euler Stream signing key.
- `TIKTOK_SESSION_ID` and `TIKTOK_TARGET_IDC`: authenticated session pair.

Run the game and gateway together:

```bash
pnpm dev:live
```

The gateway handles members, comments, completed Gift streaks, likes, follows,
and shares. It reconnects with exponential backoff and retries ingestion while
preserving event IDs for Durable Object deduplication.

- https://github.com/zerodytrash/TikTok-Live-Connector
- https://www.npmjs.com/package/tiktok-live-connector

## Trust boundaries

- Provider credentials and refresh tokens remain server-side.
- Provider payloads terminate at a connector gateway.
- The gateway verifies the provider, maps stable TikTok user IDs, and sends a
  normalized envelope to `/api/ingest/tiktok`.
- The endpoint requires `Authorization: Bearer <INGEST_TOKEN>`.
- `GameRoom` deduplicates `eventId` before dispatching the event.
- `/api/admin` accepts a signed admin session created from
  `ADMIN_USERNAME`/`ADMIN_PASSWORD`, or `ADMIN_TOKEN` Bearer authentication.

Configure production secrets:

```bash
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_USERNAME
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_PASSWORD
pnpm --filter @tanlabs/game exec wrangler secret put ADMIN_TOKEN
pnpm --filter @tanlabs/game exec wrangler secret put INGEST_TOKEN
```

## Normalized envelope

```json
{
	"eventId": "provider-event-id",
	"source": "tiktok",
	"liveId": "stable-live-session-id",
	"roomId": "creator-or-session-room",
	"userId": "stable-tiktok-user-id",
	"occurredAt": 1785463200000,
	"receivedAt": 1785463200120,
	"event": {
		"type": "comment",
		"playerId": "stable-tiktok-user-id",
		"username": "display name",
		"text": "hello"
	}
}
```

Supported normalized event types are `join`, `comment`, `gift`, `like`,
`follow`, `share`, and `spawnFood`. Provider events must never submit `tick`,
`seed`, or `admin`.

## Mapping rules

- Use stable provider user IDs for `playerId`; usernames are display-only.
- Aggregate like bursts before ingestion.
- Emit one Gift event per completed Gift combo when the provider exposes combo
  lifecycle information.
- Keep Gift-to-effect mapping server-side and bounded.
- Never convert Gifts or in-game results into cash, tradable items, or
  third-party goods.
- Apply text moderation before displaying comments.

TikTok Gifts remain governed by its Virtual Items Policy:
https://t.tiktok.com/legal/page/row/virtual-items/vi

## Launch gates

- Approved source of LIVE events and documented permission to use each field.
- Two-hour private LIVE soak test without duplicate effects.
- Durable Object restart restores the same revision and entity state.
- Reconnect receives a full snapshot and then ordered deltas.
- Invalid, duplicate, oversized, and rate-limited events have tests.
- `pnpm verify:push` passes.
- Operator can disable ingestion and gameplay effects without restarting the
  stream.

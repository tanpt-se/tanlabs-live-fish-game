import type { AssetCatalog } from "@tanlabs/cloud";
import { Hono } from "hono";
import { getAssetCatalog } from "./assets/catalog";
import { readLeaderboardFromD1, readPlayersFromD1 } from "./db/persist";
import { GameRoom } from "./game-room";
import {
	adminSessionCookie,
	allowRequest,
	createAdminSessionToken,
	hasAdminAccess,
	hasAdminCredentials,
	hasBearerToken,
} from "./security";
import {
	parseAdminBody,
	parseAdminLogin,
	parseGameEvent,
	parseLiveEventEnvelope,
} from "./validation";

export { GameRoom };

type WorkerEnv = Env & {
	ADMIN_USERNAME?: string;
	ADMIN_PASSWORD?: string;
	ADMIN_TOKEN?: string;
	INGEST_TOKEN?: string;
};

const app = new Hono<{ Bindings: WorkerEnv }>();

function parseRoomId(value: string | undefined): string | null {
	const roomId = value ?? "main";
	return /^[\w.-]{1,100}$/u.test(roomId) ? roomId : null;
}

function internalRoomRequest(
	path: string,
	roomId: string,
	init?: RequestInit,
): Request {
	const url = new URL(`https://room/${path}`);
	url.searchParams.set("roomId", roomId);
	return new Request(url, init);
}

function rateLimitKey(request: Request, scope: string): string {
	return `${scope}:${request.headers.get("cf-connecting-ip") ?? "local"}`;
}

function roomStub(env: Env, roomId = "main") {
	const id = env.GAME_ROOM.idFromName(roomId);
	return env.GAME_ROOM.get(id);
}

app.get("/api/", (c) =>
	c.json({
		name: "Tanlabs Live Fish Game",
		phase: 3,
		realtime: "durable-object",
	}),
);

app.get("/api/game", async (c) => {
	const roomId = parseRoomId(c.req.query("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	const stub = roomStub(c.env, roomId);
	const res = await stub.fetch(internalRoomRequest("state", roomId));
	const body = (await res.json()) as {
		state: unknown;
		revision: number;
		serverTime: number;
		connectorEnabled: boolean;
		connector: string;
	};
	const origin = new URL(c.req.url).origin;
	let assets: AssetCatalog;
	try {
		assets = await getAssetCatalog(c.env.ASSETS, origin);
	} catch {
		assets = { baseUrl: `${origin}/api/assets/object`, items: [] };
	}
	return c.json({
		phase: 3,
		roomId,
		state: body.state,
		revision: body.revision,
		serverTime: body.serverTime,
		connectorEnabled: body.connectorEnabled,
		connector: body.connector,
		assets,
		wsPath: `/api/ws/${roomId}`,
	});
});

app.post("/api/event", async (c) => {
	if (!(await hasAdminAccess(c.req.raw, c.env.ADMIN_TOKEN))) {
		return c.json({ ok: false, error: "unauthorized" }, 401);
	}
	const roomId = parseRoomId(c.req.query("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	if (!allowRequest(rateLimitKey(c.req.raw, "event"), 120, 10_000)) {
		return c.json({ ok: false, error: "rate limit exceeded" }, 429);
	}
	const event = parseGameEvent(await c.req.json());
	if (!event) return c.json({ ok: false, error: "invalid event" }, 400);
	const stub = roomStub(c.env, roomId);
	const res = await stub.fetch(
		internalRoomRequest("event", roomId, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(event),
		}),
	);
	return c.json(await res.json());
});

app.post("/api/ingest/tiktok", async (c) => {
	if (!hasBearerToken(c.req.raw, c.env.INGEST_TOKEN)) {
		return c.json({ ok: false, error: "unauthorized" }, 401);
	}
	const envelope = parseLiveEventEnvelope(await c.req.json());
	if (!envelope) return c.json({ ok: false, error: "invalid envelope" }, 400);
	const stub = roomStub(c.env, envelope.roomId);
	const res = await stub.fetch(
		internalRoomRequest("ingest", envelope.roomId, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(envelope),
		}),
	);
	return new Response(res.body, res);
});

app.get("/api/leaderboard", async (c) => {
	const roomId = parseRoomId(c.req.query("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	try {
		const fromDb = await readLeaderboardFromD1(c.env.DB, roomId);
		if (fromDb.length > 0) {
			return c.json({ source: "d1", leaderboard: fromDb });
		}
	} catch {
		// fall through to DO
	}
	const stub = roomStub(c.env, roomId);
	const res = await stub.fetch(internalRoomRequest("state", roomId));
	const body = (await res.json()) as {
		state: { leaderboard: unknown };
	};
	return c.json({
		source: "durable-object",
		leaderboard: body.state.leaderboard,
	});
});

app.get("/api/players", async (c) => {
	const roomId = parseRoomId(c.req.query("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	try {
		const fromDb = await readPlayersFromD1(c.env.DB, roomId);
		if (fromDb.length > 0) {
			const players = Object.fromEntries(
				fromDb.map((p) => [p.id, { ...p, fishId: null as string | null }]),
			);
			return c.json({ source: "d1", players });
		}
	} catch {
		// fall through
	}
	const stub = roomStub(c.env, roomId);
	const res = await stub.fetch(internalRoomRequest("state", roomId));
	const body = (await res.json()) as { state: { players: unknown } };
	return c.json({ source: "durable-object", players: body.state.players });
});

app.post("/api/admin/login", async (c) => {
	if (!allowRequest(rateLimitKey(c.req.raw, "admin-login"), 10, 60_000)) {
		return c.json({ ok: false, error: "rate limit exceeded" }, 429);
	}
	const body = parseAdminLogin(await c.req.json().catch(() => null));
	if (
		!body ||
		!hasAdminCredentials(
			body.username,
			body.password,
			c.env.ADMIN_USERNAME,
			c.env.ADMIN_PASSWORD,
		) ||
		!c.env.ADMIN_TOKEN
	) {
		return c.json({ ok: false, error: "invalid credentials" }, 401);
	}
	const session = await createAdminSessionToken(c.env.ADMIN_TOKEN);
	c.header("set-cookie", adminSessionCookie(session, c.req.url));
	return c.json({ ok: true });
});

app.post("/api/admin/logout", (c) => {
	c.header("set-cookie", adminSessionCookie("", c.req.url, 0));
	return c.json({ ok: true });
});

app.get("/api/admin/session", async (c) =>
	c.json({
		authenticated: await hasAdminAccess(c.req.raw, c.env.ADMIN_TOKEN),
	}),
);

app.post("/api/admin", async (c) => {
	if (!(await hasAdminAccess(c.req.raw, c.env.ADMIN_TOKEN))) {
		return c.json({ ok: false, error: "unauthorized" }, 401);
	}
	const roomId = parseRoomId(c.req.query("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	if (!allowRequest(rateLimitKey(c.req.raw, "admin"), 60, 10_000)) {
		return c.json({ ok: false, error: "rate limit exceeded" }, 429);
	}
	const body = parseAdminBody(await c.req.json());
	if (!body) return c.json({ ok: false, error: "invalid admin body" }, 400);
	const stub = roomStub(c.env, roomId);

	if (typeof body.connectorEnabled === "boolean") {
		await stub.fetch(
			internalRoomRequest("connector", roomId, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ enabled: body.connectorEnabled }),
			}),
		);
	}

	if (body.command) {
		const res = await stub.fetch(
			internalRoomRequest("admin", roomId, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					command: body.command,
					payload: body.payload,
				}),
			}),
		);
		return c.json(await res.json());
	}

	return c.json({ ok: true });
});

app.get("/api/assets", async (c) => {
	const origin = new URL(c.req.url).origin;
	try {
		return c.json(await getAssetCatalog(c.env.ASSETS, origin));
	} catch {
		return c.json({ baseUrl: `${origin}/api/assets/object`, items: [] });
	}
});

app.get("/api/assets/object/*", async (c) => {
	const encodedKey = c.req.path.replace(/^\/api\/assets\/object\//, "");
	let key: string;
	try {
		key = decodeURIComponent(encodedKey);
	} catch {
		return c.json({ ok: false, message: "Invalid asset key" }, 400);
	}
	try {
		const object = await c.env.ASSETS.get(key);
		if (!object) {
			return c.json(
				{
					ok: false,
					key,
					message: "Object not in R2 — upload assets to tanlabs-fish-assets",
				},
				404,
			);
		}
		const headers = new Headers();
		object.writeHttpMetadata(headers);
		headers.set("etag", object.httpEtag);
		if (!headers.has("cache-control")) {
			headers.set("cache-control", "public, max-age=3600");
		}
		return new Response(object.body, { headers });
	} catch {
		return c.json({ ok: false, message: "R2 unavailable" }, 503);
	}
});

app.get("/api/ws/:roomId", (c) => {
	const roomId = parseRoomId(c.req.param("roomId"));
	if (!roomId) return c.json({ ok: false, error: "invalid roomId" }, 400);
	if (c.req.header("Upgrade") !== "websocket") {
		return c.text("Expected WebSocket", 426);
	}
	const stub = roomStub(c.env, roomId);
	const url = new URL(c.req.url);
	url.searchParams.set("roomId", roomId);
	return stub.fetch(
		new Request(url.toString(), {
			headers: c.req.raw.headers,
		}),
	);
});

export default app;

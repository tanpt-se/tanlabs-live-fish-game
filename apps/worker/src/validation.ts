import type {
	AdminCommand,
	GameEvent,
	LiveEventEnvelope,
} from "@tanlabs/types";

const ADMIN_COMMANDS = new Set<AdminCommand>([
	"pause",
	"resume",
	"spawnTurtle",
	"foodRain",
	"spawnFood",
	"bloodMoon",
	"reset",
	"addPlayer",
	"addPlayers",
	"spawnPlayer",
	"banPlayer",
	"dropHook",
	"zoomFish",
]);

function record(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function text(value: unknown, max: number): string | null {
	if (typeof value !== "string") return null;
	const cleaned = value.trim().replace(/\s+/g, " ").slice(0, max);
	return cleaned || null;
}

function identifier(value: unknown, max = 128): string | null {
	const valueText = text(value, max);
	if (!valueText || !/^[\w.:@-]+$/u.test(valueText)) return null;
	if (
		valueText === "__proto__" ||
		valueText === "prototype" ||
		valueText === "constructor"
	) {
		return null;
	}
	return valueText;
}

function integer(value: unknown, min: number, max: number): number | null {
	if (typeof value !== "number" || !Number.isFinite(value)) return null;
	return Math.max(min, Math.min(max, Math.floor(value)));
}

function unit(value: unknown): number | null {
	if (typeof value !== "number" || !Number.isFinite(value)) return null;
	return Math.max(0, Math.min(1, value));
}

function identity(body: Record<string, unknown>) {
	const playerId = identifier(body.playerId);
	const username = text(body.username, 48);
	return playerId && username ? { playerId, username } : null;
}

export function parseGameEvent(
	value: unknown,
	options: { allowTick?: boolean; allowAdmin?: boolean } = {},
): GameEvent | null {
	const body = record(value);
	if (!body || typeof body.type !== "string") return null;

	switch (body.type) {
		case "seed": {
			if (!options.allowAdmin) return null;
			const fishCount =
				body.fishCount == null ? undefined : integer(body.fishCount, 1, 300);
			if (body.fishCount != null && fishCount == null) return null;
			return fishCount == null ? { type: "seed" } : { type: "seed", fishCount };
		}
		case "join": {
			const user = identity(body);
			return user ? { type: "join", ...user } : null;
		}
		case "spawnFood": {
			const count = body.count == null ? undefined : integer(body.count, 1, 40);
			if (body.count != null && count == null) return null;
			return count == null
				? { type: "spawnFood" }
				: { type: "spawnFood", count };
		}
		case "gift": {
			const user = identity(body);
			const giftId = identifier(body.giftId);
			const giftName = text(body.giftName, 80);
			const exp = integer(body.exp, 0, 10_000);
			return user && giftId && giftName && exp != null
				? { type: "gift", ...user, giftId, giftName, exp }
				: null;
		}
		case "like": {
			const user = identity(body);
			const count = integer(body.count, 1, 10_000);
			return user && count != null ? { type: "like", ...user, count } : null;
		}
		case "follow":
		case "share": {
			const user = identity(body);
			return user ? { type: body.type, ...user } : null;
		}
		case "comment": {
			const user = identity(body);
			const comment = text(body.text, 160);
			return user && comment
				? { type: "comment", ...user, text: comment }
				: null;
		}
		case "tick": {
			if (!options.allowTick) return null;
			const dtMs = integer(body.dtMs, 1, 250);
			return dtMs == null ? null : { type: "tick", dtMs };
		}
		case "setLeaderboardLayout": {
			const nx = unit(body.nx);
			const ny = unit(body.ny);
			return nx != null && ny != null
				? { type: "setLeaderboardLayout", nx, ny }
				: null;
		}
		case "setUiVisibility": {
			const leaderboardVisible =
				typeof body.leaderboardVisible === "boolean"
					? body.leaderboardVisible
					: undefined;
			const toastsVisible =
				typeof body.toastsVisible === "boolean"
					? body.toastsVisible
					: undefined;
			if (leaderboardVisible == null && toastsVisible == null) return null;
			return {
				type: "setUiVisibility",
				...(leaderboardVisible == null ? {} : { leaderboardVisible }),
				...(toastsVisible == null ? {} : { toastsVisible }),
			};
		}
		case "admin": {
			if (!options.allowAdmin) return null;
			const command = parseAdminCommand(body.command);
			return command ? { type: "admin", command, payload: body.payload } : null;
		}
		default:
			return null;
	}
}

export function parseAdminCommand(value: unknown): AdminCommand | null {
	return typeof value === "string" && ADMIN_COMMANDS.has(value as AdminCommand)
		? (value as AdminCommand)
		: null;
}

export function parseAdminBody(value: unknown): {
	command?: AdminCommand;
	payload?: unknown;
	connectorEnabled?: boolean;
} | null {
	const body = record(value);
	if (!body) return null;
	const command =
		body.command == null ? undefined : parseAdminCommand(body.command);
	if (body.command != null && !command) return null;
	let payload = body.payload;
	if (command === "spawnPlayer") {
		const data = record(payload);
		const playerId = data ? identifier(data.playerId) : null;
		if (!playerId) return null;
		payload = { playerId };
	}
	if (command === "banPlayer") {
		const data = record(payload);
		const playerId = data ? identifier(data.playerId) : null;
		const durationMinutes = data ? integer(data.durationMinutes, 1, 15) : null;
		if (
			!playerId ||
			durationMinutes == null ||
			![3, 5, 15].includes(durationMinutes)
		) {
			return null;
		}
		payload = { playerId, durationMinutes };
	}
	const connectorEnabled =
		typeof body.connectorEnabled === "boolean"
			? body.connectorEnabled
			: undefined;
	if (!command && connectorEnabled == null) return null;
	return {
		...(command ? { command } : {}),
		payload,
		...(connectorEnabled == null ? {} : { connectorEnabled }),
	};
}

export function parseAdminLogin(value: unknown): {
	username: string;
	password: string;
} | null {
	const body = record(value);
	if (!body) return null;
	const username = text(body.username, 128);
	const password = text(body.password, 256);
	return username && password ? { username, password } : null;
}

export function parseLiveEventEnvelope(
	value: unknown,
): LiveEventEnvelope | null {
	const body = record(value);
	if (!body) return null;
	const eventId = identifier(body.eventId, 180);
	const liveId = identifier(body.liveId, 180);
	const roomId = identifier(body.roomId, 100);
	const userId = identifier(body.userId, 180);
	const occurredAt = integer(body.occurredAt, 0, Number.MAX_SAFE_INTEGER);
	const receivedAt = integer(body.receivedAt, 0, Number.MAX_SAFE_INTEGER);
	const event = parseGameEvent(body.event);
	if (
		!eventId ||
		!liveId ||
		!roomId ||
		!userId ||
		occurredAt == null ||
		receivedAt == null ||
		body.source !== "tiktok" ||
		!event
	) {
		return null;
	}
	return {
		eventId,
		source: "tiktok",
		liveId,
		roomId,
		userId,
		occurredAt,
		receivedAt,
		event,
	};
}

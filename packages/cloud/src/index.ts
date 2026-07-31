import type { AdminCommand, GameEvent, GameState } from "@tanlabs/types";

type StateRecords = "players" | "fishes" | "foods" | "hooks";

export interface RecordDelta<T> {
	upsert: Record<string, T>;
	remove: string[];
}

export interface GameStateDelta {
	base: Omit<GameState, StateRecords>;
	players: RecordDelta<GameState["players"][string]>;
	fishes: RecordDelta<GameState["fishes"][string]>;
	foods: RecordDelta<GameState["foods"][string]>;
	hooks: RecordDelta<GameState["hooks"][string]>;
}

export type ClientToServerMessage =
	| { type: "ping" }
	| { type: "setLeaderboardLayout"; nx: number; ny: number }
	| {
			type: "setUiVisibility";
			leaderboardVisible?: boolean;
			toastsVisible?: boolean;
	  };

export type ServerToClientMessage =
	| { type: "hello"; phase: number; roomId: string }
	| {
			type: "state";
			state: GameState;
			revision: number;
			serverTime: number;
	  }
	| {
			type: "delta";
			delta: GameStateDelta;
			revision: number;
			serverTime: number;
	  }
	| { type: "pong" }
	| { type: "error"; message: string };

export interface GameSnapshotResponse {
	phase: number;
	roomId: string;
	state: GameState;
	connectorEnabled: boolean;
	assets: AssetCatalog;
	revision: number;
	serverTime: number;
}

export interface AssetCatalogItem {
	id: string;
	kind: "fish" | "sprite" | "map" | "audio" | "particle";
	path: string;
	url: string;
}

export interface AssetCatalog {
	baseUrl: string;
	items: AssetCatalogItem[];
}

function shallowEqual<T>(previous: T, next: T): boolean {
	if (previous === next) return true;
	if (
		previous == null ||
		next == null ||
		typeof previous !== "object" ||
		typeof next !== "object"
	) {
		return false;
	}
	let previousCount = 0;
	let nextCount = 0;
	for (const key in previous) {
		if (!Object.prototype.hasOwnProperty.call(previous, key)) continue;
		previousCount += 1;
		if (
			(previous as Record<string, unknown>)[key] !==
			(next as Record<string, unknown>)[key]
		) {
			return false;
		}
	}
	for (const key in next) {
		if (Object.prototype.hasOwnProperty.call(next, key)) nextCount += 1;
	}
	return previousCount === nextCount;
}

function diffRecord<T>(
	previous: Record<string, T>,
	next: Record<string, T>,
): RecordDelta<T> {
	const upsert: Record<string, T> = {};
	const remove: string[] = [];
	for (const [id, value] of Object.entries(next)) {
		if (!(id in previous) || !shallowEqual(previous[id], value)) {
			upsert[id] = value;
		}
	}
	for (const id of Object.keys(previous)) {
		if (!(id in next)) remove.push(id);
	}
	return { upsert, remove };
}

function applyRecordDelta<T>(
	current: Record<string, T>,
	delta: RecordDelta<T>,
): Record<string, T> {
	if (delta.remove.length === 0 && Object.keys(delta.upsert).length === 0) {
		return current;
	}
	const next = { ...current, ...delta.upsert };
	for (const id of delta.remove) delete next[id];
	return next;
}

function cloneRecord<T extends object>(
	record: Record<string, T>,
): Record<string, T> {
	const clone: Record<string, T> = {};
	for (const [id, value] of Object.entries(record)) {
		clone[id] = { ...value };
	}
	return clone;
}

export function cloneGameStateForDelta(state: GameState): GameState {
	const uiLayout = state.uiLayout ?? {
		leaderboard: { nx: 0, ny: 0, visible: true },
		toastsVisible: true,
	};
	return {
		...state,
		players: cloneRecord(state.players),
		fishes: cloneRecord(state.fishes),
		foods: cloneRecord(state.foods),
		hooks: cloneRecord(state.hooks),
		leaderboard: state.leaderboard.map((entry) => ({ ...entry })),
		eventLog: state.eventLog.map((entry) => ({ ...entry })),
		uiLayout: {
			leaderboard: { ...uiLayout.leaderboard },
			toastsVisible: uiLayout.toastsVisible,
		},
	};
}

export function createGameStateDelta(
	previous: GameState,
	next: GameState,
): GameStateDelta {
	const {
		players: previousPlayers,
		fishes: previousFishes,
		foods: previousFoods,
		hooks: previousHooks,
		...previousBase
	} = previous;
	const {
		players: nextPlayers,
		fishes: nextFishes,
		foods: nextFoods,
		hooks: nextHooks,
		...nextBase
	} = next;
	void previousBase;
	return {
		base: nextBase,
		players: diffRecord(previousPlayers, nextPlayers),
		fishes: diffRecord(previousFishes, nextFishes),
		foods: diffRecord(previousFoods, nextFoods),
		hooks: diffRecord(previousHooks, nextHooks),
	};
}

export function applyGameStateDelta(
	current: GameState,
	delta: GameStateDelta,
): GameState {
	return {
		...delta.base,
		players: applyRecordDelta(current.players, delta.players),
		fishes: applyRecordDelta(current.fishes, delta.fishes),
		foods: applyRecordDelta(current.foods, delta.foods),
		hooks: applyRecordDelta(current.hooks, delta.hooks),
	};
}

export interface GameApiClient {
	getGame(): Promise<GameSnapshotResponse>;
	getAdminSession(): Promise<{ authenticated: boolean }>;
	loginAdmin(username: string, password: string): Promise<{ ok: boolean }>;
	logoutAdmin(): Promise<{ ok: boolean }>;
	postEvent(event: GameEvent): Promise<{ ok: boolean }>;
	getLeaderboard(): Promise<{ leaderboard: GameState["leaderboard"] }>;
	getPlayers(): Promise<{ players: GameState["players"] }>;
	postAdmin(command: AdminCommand, payload?: unknown): Promise<{ ok: boolean }>;
	setConnector(enabled: boolean): Promise<{ ok: boolean }>;
	getAssets(): Promise<AssetCatalog>;
}

export function createGameApiClient(
	baseUrl = "",
	getAdminToken?: () => string,
): GameApiClient {
	const root = baseUrl.replace(/\/$/, "");

	async function json<T>(path: string, init?: RequestInit): Promise<T> {
		const res = await fetch(`${root}${path}`, {
			...init,
			credentials: "include",
			headers: {
				"content-type": "application/json",
				...(init?.headers ?? {}),
			},
		});
		if (!res.ok) {
			const body = (await res.json().catch(() => null)) as {
				error?: string;
			} | null;
			throw new Error(body?.error ?? `${path} failed: ${res.status}`);
		}
		return (await res.json()) as T;
	}

	function adminHeaders(): Record<string, string> {
		const token = getAdminToken?.();
		return token ? { authorization: `Bearer ${token}` } : {};
	}

	return {
		getGame: () => json("/api/game"),
		getAdminSession: () => json("/api/admin/session"),
		loginAdmin: (username, password) =>
			json("/api/admin/login", {
				method: "POST",
				body: JSON.stringify({ username, password }),
			}),
		logoutAdmin: () =>
			json("/api/admin/logout", {
				method: "POST",
			}),
		postEvent: (event) =>
			json("/api/event", {
				method: "POST",
				body: JSON.stringify(event),
				headers: adminHeaders(),
			}),
		getLeaderboard: () => json("/api/leaderboard"),
		getPlayers: () => json("/api/players"),
		postAdmin: (command, payload) =>
			json("/api/admin", {
				method: "POST",
				body: JSON.stringify({ command, payload }),
				headers: adminHeaders(),
			}),
		setConnector: (enabled) =>
			json("/api/admin", {
				method: "POST",
				body: JSON.stringify({ connectorEnabled: enabled }),
				headers: adminHeaders(),
			}),
		getAssets: () => json("/api/assets"),
	};
}

export function gameRoomWebSocketUrl(
	roomId = "main",
	baseOrigin = typeof location !== "undefined" ? location.origin : "",
): string {
	const url = new URL(`/api/ws/${encodeURIComponent(roomId)}`, baseOrigin);
	url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
	return url.toString();
}

export interface GameRoomSocket {
	send(message: ClientToServerMessage): void;
	close(): void;
	readonly readyState: number;
}

export function connectGameRoom(
	url: string,
	handlers: {
		onMessage: (message: ServerToClientMessage) => void;
		onOpen?: () => void;
		onClose?: () => void;
		onError?: (error: Event) => void;
	},
): GameRoomSocket {
	const ws = new WebSocket(url);

	ws.addEventListener("open", () => handlers.onOpen?.());
	ws.addEventListener("close", () => handlers.onClose?.());
	ws.addEventListener("error", (event) => handlers.onError?.(event));
	ws.addEventListener("message", (event) => {
		try {
			const data = JSON.parse(String(event.data)) as ServerToClientMessage;
			handlers.onMessage(data);
		} catch {
			handlers.onMessage({ type: "error", message: "invalid message" });
		}
	});

	return {
		send(message) {
			if (ws.readyState === WebSocket.OPEN) {
				ws.send(JSON.stringify(message));
			}
		},
		close() {
			ws.close();
		},
		get readyState() {
			return ws.readyState;
		},
	};
}

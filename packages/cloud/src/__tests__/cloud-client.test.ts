import type { GameState } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import {
	applyGameStateDelta,
	cloneGameStateForDelta,
	createGameApiClient,
	createGameStateDelta,
	gameRoomWebSocketUrl,
} from "../index";

describe("cloud clients", () => {
	it("builds websocket urls", () => {
		const url = gameRoomWebSocketUrl("main", "http://localhost:5173");
		expect(url).toBe("ws://localhost:5173/api/ws/main");
	});

	it("exposes api client methods", () => {
		const api = createGameApiClient("https://example.com");
		expect(typeof api.getGame).toBe("function");
		expect(typeof api.getAdminSession).toBe("function");
		expect(typeof api.loginAdmin).toBe("function");
		expect(typeof api.logoutAdmin).toBe("function");
		expect(typeof api.postEvent).toBe("function");
		expect(typeof api.getLeaderboard).toBe("function");
		expect(typeof api.getPlayers).toBe("function");
		expect(typeof api.postAdmin).toBe("function");
		expect(typeof api.getAssets).toBe("function");
	});

	it("round-trips entity deltas", () => {
		const previous = {
			nextEntityId: 2,
			timeMs: 0,
			config: {
				width: 100,
				height: 100,
				fishCount: 0,
				maxFood: 10,
				foodSpawnIntervalMs: 1000,
				foodSpawnBatch: 1,
				tickHz: 30,
				respawnDelayMs: 1000,
				bloodMoonDurationMs: 1000,
				eventLogLimit: 10,
			},
			players: {},
			fishes: {},
			foods: {},
			boss: null,
			turtle: null,
			turtleNextSpawnAtMs: 0,
			hooks: {},
			leaderboard: [],
			foodSpawnAccumulatorMs: 0,
			fishAlive: 0,
			foodAlive: 0,
			paused: false,
			bloodMoonUntilMs: 0,
			cameraFocus: null,
			uiLayout: {
				leaderboard: { nx: 0, ny: 0, visible: true },
				toastsVisible: true,
			},
			currentEvent: null,
			eventLog: [],
		} satisfies GameState;
		const next = structuredClone(previous);
		next.timeMs = 33;
		next.players.viewer = {
			id: "viewer",
			username: "Viewer",
			level: 1,
			exp: 0,
			kills: 0,
			deaths: 0,
			fishId: null,
		};
		const delta = createGameStateDelta(previous, next);
		expect(applyGameStateDelta(previous, delta)).toEqual(next);
	});

	it("keeps unchanged records stable and detaches delta baselines", () => {
		const engineState = {
			nextEntityId: 1,
			timeMs: 0,
			config: {
				width: 100,
				height: 100,
				fishCount: 0,
				maxFood: 10,
				foodSpawnIntervalMs: 1000,
				foodSpawnBatch: 1,
				tickHz: 30,
				respawnDelayMs: 1000,
				bloodMoonDurationMs: 1000,
				eventLogLimit: 10,
			},
			players: {
				viewer: {
					id: "viewer",
					username: "Viewer",
					level: 1,
					exp: 0,
					kills: 0,
					deaths: 0,
					fishId: null,
				},
			},
			fishes: {},
			foods: {},
			boss: null,
			turtle: null,
			turtleNextSpawnAtMs: 0,
			hooks: {},
			leaderboard: [],
			foodSpawnAccumulatorMs: 0,
			fishAlive: 0,
			foodAlive: 0,
			paused: false,
			bloodMoonUntilMs: 0,
			cameraFocus: null,
			uiLayout: {
				leaderboard: { nx: 0, ny: 0, visible: true },
				toastsVisible: true,
			},
			currentEvent: null,
			eventLog: [],
		} satisfies GameState;
		const baseline = cloneGameStateForDelta(engineState);
		engineState.players.viewer.exp = 10;
		const delta = createGameStateDelta(baseline, engineState);
		expect(delta.players.upsert.viewer?.exp).toBe(10);

		const unchanged = structuredClone(engineState);
		unchanged.timeMs = 33;
		const unchangedDelta = createGameStateDelta(engineState, unchanged);
		const applied = applyGameStateDelta(engineState, unchangedDelta);
		expect(applied.players).toBe(engineState.players);
		expect(applied.fishes).toBe(engineState.fishes);
	});
});

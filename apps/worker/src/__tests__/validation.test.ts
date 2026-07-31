import { describe, expect, it } from "vitest";
import {
	parseAdminBody,
	parseAdminLogin,
	parseGameEvent,
	parseLiveEventEnvelope,
} from "../validation";

describe("worker input validation", () => {
	it("rejects privileged and invalid public events", () => {
		expect(parseGameEvent({ type: "tick", dtMs: 999_999 })).toBeNull();
		expect(parseGameEvent({ type: "admin", command: "reset" })).toBeNull();
		expect(
			parseGameEvent({
				type: "comment",
				playerId: "__proto__",
				username: "unsafe",
				text: "hello",
			}),
		).toBeNull();
	});

	it("normalizes bounded public events", () => {
		expect(
			parseGameEvent({
				type: "like",
				playerId: "user-1",
				username: " Viewer ",
				count: 50_000,
			}),
		).toEqual({
			type: "like",
			playerId: "user-1",
			username: "Viewer",
			count: 10_000,
		});
	});

	it("requires a complete TikTok envelope", () => {
		expect(
			parseLiveEventEnvelope({
				eventId: "evt-1",
				source: "tiktok",
				liveId: "live-1",
				roomId: "main",
				userId: "user-1",
				occurredAt: 100,
				receivedAt: 110,
				event: {
					type: "comment",
					playerId: "user-1",
					username: "Viewer",
					text: "hello",
				},
			}),
		).not.toBeNull();
		expect(parseLiveEventEnvelope({ eventId: "evt-1" })).toBeNull();
	});

	it("accepts only known admin commands", () => {
		expect(parseAdminBody({ command: "spawnTurtle" })).toEqual({
			command: "spawnTurtle",
			payload: undefined,
		});
		expect(parseAdminBody({ command: "destroyAll" })).toBeNull();
		expect(
			parseAdminBody({
				command: "spawnPlayer",
				payload: { playerId: "player-1", ignored: true },
			}),
		).toEqual({
			command: "spawnPlayer",
			payload: { playerId: "player-1" },
		});
		expect(
			parseAdminBody({
				command: "banPlayer",
				payload: { playerId: "player-1", durationMinutes: 5 },
			}),
		).toEqual({
			command: "banPlayer",
			payload: { playerId: "player-1", durationMinutes: 5 },
		});
		expect(
			parseAdminBody({
				command: "banPlayer",
				payload: { playerId: "player-1", durationMinutes: 10 },
			}),
		).toBeNull();
	});

	it("validates admin login input", () => {
		expect(
			parseAdminLogin({ username: "admin", password: "strong-password" }),
		).toEqual({ username: "admin", password: "strong-password" });
		expect(parseAdminLogin({ username: "admin" })).toBeNull();
	});
});

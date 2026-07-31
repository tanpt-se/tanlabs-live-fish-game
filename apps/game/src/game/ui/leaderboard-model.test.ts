import type { Fish, LeaderboardEntry } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import {
	fishesBoardSignature,
	topLeaderboardEntries,
	topLeaderboardFromFishes,
} from "./leaderboard-model";

function entry(playerId: string, exp: number, kills = 0): LeaderboardEntry {
	return {
		playerId,
		username: playerId,
		level: 1,
		exp,
		kills,
		deaths: 0,
		evolutionStage: 0,
	};
}

function fish(id: string, playerId: string, exp: number, kills = 0): Fish {
	return {
		id,
		playerId,
		username: playerId,
		x: 0,
		y: 0,
		vx: 0,
		vy: 0,
		level: 1,
		exp,
		evolutionStage: 0,
		radius: 10,
		aiState: "Idle",
		kills,
		deaths: 0,
		alive: true,
		respawnAt: null,
		targetFoodId: null,
		targetFishId: null,
		idleUntil: 0,
		spawnTargetY: null,
		shieldUntilMs: 0,
		commentText: null,
		commentUntilMs: 0,
	};
}

describe("viewer leaderboard", () => {
	it("sorts by points, resolves ties and caps the result", () => {
		const ranked = topLeaderboardEntries(
			[entry("third", 100), entry("first", 300), entry("second", 100, 2)],
			2,
		);

		expect(ranked.map(({ playerId, rank }) => [playerId, rank])).toEqual([
			["first", 1],
			["second", 2],
		]);
	});

	it("reads live exp from fishes so HUD can tick between board rebuilds", () => {
		const ranked = topLeaderboardFromFishes(
			{
				a: fish("a", "p1", 10),
				b: fish("b", "p2", 50),
				c: fish("c", "p1", 40),
			},
			5,
		);
		expect(
			ranked.map(({ playerId, exp, rank }) => [playerId, exp, rank]),
		).toEqual([
			["p2", 50, 1],
			["p1", 40, 2],
		]);
	});

	it("board signature ignores position churn and tracks exp", () => {
		const a = fish("a", "p1", 10);
		const b = fish("b", "p2", 50);
		const before = fishesBoardSignature({ a, b });
		a.x = 999;
		a.vx = 12;
		expect(fishesBoardSignature({ a, b })).toBe(before);
		b.exp = 51;
		expect(fishesBoardSignature({ a, b })).not.toBe(before);
	});
});

import type { LeaderboardEntry } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import { topLeaderboardEntries } from "./leaderboard-model";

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
});

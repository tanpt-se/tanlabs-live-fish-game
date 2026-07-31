import type { LeaderboardEntry } from "@tanlabs/types";

export interface RankedLeaderboardEntry extends LeaderboardEntry {
	rank: number;
}

export function topLeaderboardEntries(
	entries: readonly LeaderboardEntry[],
	limit = 10,
): RankedLeaderboardEntry[] {
	return [...entries]
		.sort(
			(a, b) =>
				b.exp - a.exp ||
				b.kills - a.kills ||
				a.username.localeCompare(b.username) ||
				a.playerId.localeCompare(b.playerId),
		)
		.slice(0, Math.max(0, limit))
		.map((entry, index) => ({ ...entry, rank: index + 1 }));
}

import type { LeaderboardEntry } from "@tanlabs/types";

export interface LeaderboardPanelProps {
	entries: LeaderboardEntry[];
	fishAlive: number;
	foodAlive: number;
	fps: number;
}

/** Shared leaderboard shell — apps can style further. */
export function formatLeaderboardRows(entries: LeaderboardEntry[]): string[] {
	return entries.map(
		(e, i) => `${i + 1}. ${e.username}  Lv${e.level}  ${e.kills}K/${e.deaths}D`,
	);
}

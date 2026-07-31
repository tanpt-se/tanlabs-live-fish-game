import type { Fish, LeaderboardEntry } from "@tanlabs/types";

export interface RankedLeaderboardEntry extends LeaderboardEntry {
	rank: number;
}

/** Prefer one row per playerId (highest exp fish wins). */
function entriesFromFishes(
	fishes: Readonly<Record<string, Fish>>,
): LeaderboardEntry[] {
	const byPlayer = new Map<string, LeaderboardEntry>();
	for (const fish of Object.values(fishes)) {
		const prev = byPlayer.get(fish.playerId);
		if (
			!prev ||
			fish.exp > prev.exp ||
			(fish.exp === prev.exp && fish.kills > prev.kills)
		) {
			byPlayer.set(fish.playerId, {
				playerId: fish.playerId,
				username: fish.username,
				level: fish.level,
				exp: fish.exp,
				kills: fish.kills,
				deaths: fish.deaths,
				evolutionStage: fish.evolutionStage,
			});
		}
	}
	return [...byPlayer.values()];
}

/**
 * Live viewer board: build from fishes so EXP ticks with entity deltas
 * (server `state.leaderboard` is only rebuilt periodically and can lag).
 */
export function topLeaderboardFromFishes(
	fishes: Readonly<Record<string, Fish>>,
	limit = 5,
): RankedLeaderboardEntry[] {
	return topLeaderboardEntries(entriesFromFishes(fishes), limit);
}

/**
 * Score-relevant fingerprint so HUD can skip board rebuilds when only
 * positions/velocities churn (HUD_MIN_MS still gates React state).
 * ponytail: O(n) string; fine while fishCount stays small.
 */
export function fishesBoardSignature(
	fishes: Readonly<Record<string, Fish>>,
): string {
	let sig = "";
	for (const id in fishes) {
		const fish = fishes[id];
		if (!fish) continue;
		sig += `${fish.playerId}\0${fish.exp}\0${fish.kills}\0${fish.deaths}\0${fish.username}\0${fish.level}\0${fish.evolutionStage}\0${fish.alive ? 1 : 0}\n`;
	}
	return sig;
}

export function topLeaderboardEntries(
	entries: readonly LeaderboardEntry[],
	limit = 5,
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

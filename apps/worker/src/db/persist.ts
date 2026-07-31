import type { GameState } from "@tanlabs/types";

const D1_BATCH_SIZE = 80;

export interface GamePersistenceCursor {
	players: Record<string, string>;
	leaderboard: string;
}

function playerSignature(player: GameState["players"][string]): string {
	return [
		player.username,
		player.level,
		player.exp,
		player.kills,
		player.deaths,
	].join("\u0000");
}

function createPersistenceCursor(
	state: Readonly<GameState>,
): GamePersistenceCursor {
	return {
		players: Object.fromEntries(
			Object.values(state.players).map((player) => [
				player.id,
				playerSignature(player),
			]),
		),
		leaderboard: JSON.stringify(state.leaderboard),
	};
}

export async function persistGameSnapshot(
	db: D1Database,
	roomId: string,
	state: Readonly<GameState>,
	previous?: GamePersistenceCursor | null,
): Promise<GamePersistenceCursor> {
	const now = Date.now();
	const next = createPersistenceCursor(state);
	const changedPlayers = Object.values(state.players).filter(
		(player) => previous?.players[player.id] !== next.players[player.id],
	);
	const removedPlayerIds = previous
		? Object.keys(previous.players).filter((id) => !(id in next.players))
		: [];
	const leaderboardChanged =
		previous == null || previous.leaderboard !== next.leaderboard;
	const statements: D1PreparedStatement[] = [
		db
			.prepare(
				`INSERT INTO sessions (id, room_id, updated_at, fish_alive, food_alive, paused)
				 VALUES (?, ?, ?, ?, ?, ?)
				 ON CONFLICT(id) DO UPDATE SET
				   updated_at=excluded.updated_at,
				   fish_alive=excluded.fish_alive,
				   food_alive=excluded.food_alive,
				   paused=excluded.paused`,
			)
			.bind(
				roomId,
				roomId,
				now,
				state.fishAlive,
				state.foodAlive,
				state.paused ? 1 : 0,
			),
		...changedPlayers.map((player) =>
			db
				.prepare(
					`INSERT INTO players
					   (room_id, id, username, level, exp, kills, deaths, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?)
					 ON CONFLICT(room_id, id) DO UPDATE SET
					   username=excluded.username,
					   level=excluded.level,
					   exp=excluded.exp,
					   kills=excluded.kills,
					   deaths=excluded.deaths,
					   updated_at=excluded.updated_at`,
				)
				.bind(
					roomId,
					player.id,
					player.username,
					player.level,
					player.exp,
					player.kills,
					player.deaths,
					now,
				),
		),
		...removedPlayerIds.map((playerId) =>
			db
				.prepare("DELETE FROM players WHERE room_id = ? AND id = ?")
				.bind(roomId, playerId),
		),
		...(leaderboardChanged
			? [
					db.prepare("DELETE FROM leaderboard WHERE room_id = ?").bind(roomId),
					...state.leaderboard.map((entry, index) =>
						db
							.prepare(
								`INSERT INTO leaderboard
								   (room_id, player_id, username, level, exp, kills, deaths, evolution_stage, rank)
								 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							)
							.bind(
								roomId,
								entry.playerId,
								entry.username,
								entry.level,
								entry.exp,
								entry.kills,
								entry.deaths,
								entry.evolutionStage,
								index + 1,
							),
					),
				]
			: []),
		db
			.prepare(
				`INSERT INTO statistics (room_id, key, value, updated_at)
				 VALUES (?, 'snapshot', ?, ?)
				 ON CONFLICT(room_id, key) DO UPDATE SET
				   value=excluded.value,
				   updated_at=excluded.updated_at`,
			)
			.bind(
				roomId,
				JSON.stringify({
					fishAlive: state.fishAlive,
					foodAlive: state.foodAlive,
					currentEvent: state.currentEvent,
					boss: state.boss,
				}),
				now,
			),
	];

	for (let index = 0; index < statements.length; index += D1_BATCH_SIZE) {
		await db.batch(statements.slice(index, index + D1_BATCH_SIZE));
	}
	return next;
}

export async function readLeaderboardFromD1(db: D1Database, roomId: string) {
	const { results } = await db
		.prepare(
			`SELECT player_id as playerId, username, level, exp, kills, deaths,
			        evolution_stage as evolutionStage
			 FROM leaderboard
			 WHERE room_id = ?
			 ORDER BY rank ASC
			 LIMIT 50`,
		)
		.bind(roomId)
		.all<{
			playerId: string;
			username: string;
			level: number;
			exp: number;
			kills: number;
			deaths: number;
			evolutionStage: number;
		}>();
	return results ?? [];
}

export async function readPlayersFromD1(db: D1Database, roomId: string) {
	const { results } = await db
		.prepare(
			`SELECT id, username, level, exp, kills, deaths
			 FROM players
			 WHERE room_id = ?
			 ORDER BY exp DESC
			 LIMIT 100`,
		)
		.bind(roomId)
		.all<{
			id: string;
			username: string;
			level: number;
			exp: number;
			kills: number;
			deaths: number;
		}>();
	return results ?? [];
}

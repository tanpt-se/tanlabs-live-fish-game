ALTER TABLE players RENAME TO players_legacy;

CREATE TABLE players (
	room_id TEXT NOT NULL,
	id TEXT NOT NULL,
	username TEXT NOT NULL,
	level INTEGER NOT NULL DEFAULT 1,
	exp INTEGER NOT NULL DEFAULT 0,
	kills INTEGER NOT NULL DEFAULT 0,
	deaths INTEGER NOT NULL DEFAULT 0,
	updated_at INTEGER NOT NULL,
	PRIMARY KEY (room_id, id)
);

INSERT INTO players
	(room_id, id, username, level, exp, kills, deaths, updated_at)
SELECT
	'main', id, username, level, exp, kills, deaths, updated_at
FROM players_legacy;

DROP TABLE players_legacy;

ALTER TABLE leaderboard RENAME TO leaderboard_legacy;

CREATE TABLE leaderboard (
	room_id TEXT NOT NULL,
	player_id TEXT NOT NULL,
	username TEXT NOT NULL,
	level INTEGER NOT NULL,
	exp INTEGER NOT NULL,
	kills INTEGER NOT NULL,
	deaths INTEGER NOT NULL,
	evolution_stage INTEGER NOT NULL,
	rank INTEGER NOT NULL,
	PRIMARY KEY (room_id, player_id)
);

INSERT INTO leaderboard
	(room_id, player_id, username, level, exp, kills, deaths, evolution_stage, rank)
SELECT
	'main', player_id, username, level, exp, kills, deaths, evolution_stage, rank
FROM leaderboard_legacy;

DROP TABLE leaderboard_legacy;

ALTER TABLE statistics RENAME TO statistics_legacy;

CREATE TABLE statistics (
	room_id TEXT NOT NULL,
	key TEXT NOT NULL,
	value TEXT NOT NULL,
	updated_at INTEGER NOT NULL,
	PRIMARY KEY (room_id, key)
);

INSERT INTO statistics (room_id, key, value, updated_at)
SELECT 'main', key, value, updated_at
FROM statistics_legacy;

DROP TABLE statistics_legacy;

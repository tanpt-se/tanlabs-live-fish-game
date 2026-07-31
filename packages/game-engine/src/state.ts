import type {
	EvolutionStage,
	Fish,
	Food,
	FoodEffectKind,
	GameState,
	LeaderboardEntry,
	Player,
	UiLayout,
	WorldConfig,
} from "@tanlabs/types";
import {
	DEFAULT_WORLD,
	evolutionFromLevel,
	FOOD_SHIELD_DURATION_MS,
	levelFromExp,
	radiusFromLevel,
	TURTLE_FIRST_SPAWN_DELAY_MS,
} from "./constants";
import { createRng, randRange } from "./math";

export function allocId(state: GameState, prefix: string): string {
	return `${prefix}-${state.nextEntityId++}`;
}

export function defaultUiLayout(): UiLayout {
	return {
		leaderboard: { nx: 0, ny: 0, visible: true },
		toastsVisible: true,
	};
}

export function createEmptyState(world?: Partial<WorldConfig>): GameState {
	const config: WorldConfig = { ...DEFAULT_WORLD, ...world };
	return {
		nextEntityId: 1,
		timeMs: 0,
		config,
		players: Object.create(null) as GameState["players"],
		fishes: Object.create(null) as GameState["fishes"],
		foods: Object.create(null) as GameState["foods"],
		boss: null,
		turtle: null,
		turtleNextSpawnAtMs: TURTLE_FIRST_SPAWN_DELAY_MS,
		hooks: Object.create(null) as GameState["hooks"],
		leaderboard: [],
		foodSpawnAccumulatorMs: 0,
		fishAlive: 0,
		foodAlive: 0,
		paused: false,
		bloodMoonUntilMs: 0,
		cameraFocus: null,
		uiLayout: defaultUiLayout(),
		currentEvent: null,
		eventLog: [],
	};
}

export const CAMERA_FOCUS_MS = 5_000;

/** Spotlight a player's fish — zoom only, single intensity. */
export function focusCameraOnPlayerFish(
	state: GameState,
	playerId: string,
	durationMs = CAMERA_FOCUS_MS,
): void {
	const apply = (fishId: string) => {
		state.cameraFocus = {
			fishId,
			untilMs: state.timeMs + durationMs,
		};
	};
	const linked = state.players[playerId]?.fishId;
	const linkedFish = linked ? state.fishes[linked] : undefined;
	if (linkedFish?.alive) {
		apply(linkedFish.id);
		return;
	}
	for (const fish of Object.values(state.fishes)) {
		if (fish.playerId === playerId && fish.alive) {
			apply(fish.id);
			return;
		}
	}
}

export function createPlayer(id: string, username: string): Player {
	return {
		id,
		username,
		level: 1,
		exp: 0,
		kills: 0,
		deaths: 0,
		fishId: null,
		bannedUntilMs: 0,
	};
}

export function createFish(
	state: GameState,
	player: Player,
	x: number,
	y: number,
	level = 1,
	exp = 0,
): Fish {
	const evolutionStage = evolutionFromLevel(level);
	return {
		id: allocId(state, "fish"),
		playerId: player.id,
		username: player.username,
		x,
		y,
		vx: 0,
		vy: 0,
		level,
		exp,
		evolutionStage,
		radius: radiusFromLevel(level),
		aiState: "Idle",
		kills: player.kills,
		deaths: player.deaths,
		alive: true,
		respawnAt: null,
		spawnTargetY: null,
		targetFoodId: null,
		targetFishId: null,
		idleUntil: 0,
		commentText: null,
		commentUntilMs: 0,
		shieldUntilMs: 0,
	};
}

export function isFishShielded(state: GameState, fish: Fish): boolean {
	return (fish.shieldUntilMs ?? 0) > state.timeMs;
}

export function grantFishShield(
	state: GameState,
	fish: Fish,
	durationMs = FOOD_SHIELD_DURATION_MS,
): void {
	fish.shieldUntilMs = Math.max(
		fish.shieldUntilMs ?? 0,
		state.timeMs + durationMs,
	);
}

export function scheduleFishRespawn(state: GameState, fish: Fish): void {
	fish.respawnAt = state.timeMs + state.config.respawnDelayMs;
}

export const COMMENT_TOOLTIP_MS = 6_000;

/** Attach a short-lived comment bubble to the player's fish. */
export function setFishComment(
	state: GameState,
	playerId: string,
	text: string,
	durationMs = COMMENT_TOOLTIP_MS,
): void {
	const cleaned = text.trim().replace(/\s+/g, " ").slice(0, 72);
	if (!cleaned) return;

	const linked = state.players[playerId]?.fishId;
	let fish = linked ? state.fishes[linked] : undefined;
	if (!fish) {
		fish = Object.values(state.fishes).find((f) => f.playerId === playerId);
	}
	if (!fish) return;

	fish.commentText = cleaned;
	fish.commentUntilMs = state.timeMs + durationMs;
}

export function clearExpiredFishComments(state: GameState): void {
	for (const fish of Object.values(state.fishes)) {
		if (fish.commentText && state.timeMs >= fish.commentUntilMs) {
			fish.commentText = null;
			fish.commentUntilMs = 0;
		}
	}
}

export function createFood(
	state: GameState,
	x: number,
	y: number,
	kind: string,
	exp: number,
	radius: number,
	motion?: { vx: number; vy: number; phase: number },
	traits?: {
		driftSpeed: number;
		sinkSpeed: number;
		wobble: number;
		effectKind: FoodEffectKind;
		effectDurationMs: number;
	},
): Food {
	return {
		id: allocId(state, "food"),
		x,
		y,
		vx: motion?.vx ?? 0,
		vy: motion?.vy ?? 12,
		phase: motion?.phase ?? 0,
		radius,
		exp,
		kind,
		driftSpeed: traits?.driftSpeed ?? Math.abs(motion?.vx ?? 0),
		sinkSpeed: traits?.sinkSpeed ?? Math.abs(motion?.vy ?? 12),
		wobble: traits?.wobble ?? 10,
		effectKind: traits?.effectKind ?? "none",
		effectDurationMs: traits?.effectDurationMs ?? 0,
		alive: true,
	};
}

export function applyProgression(
	fish: Fish,
	gainedExp: number,
): { leveled: boolean; evolved: boolean } {
	const prevLevel = fish.level;
	const prevStage = fish.evolutionStage;
	fish.exp += gainedExp;
	fish.level = levelFromExp(fish.exp);
	const stage = evolutionFromLevel(fish.level) as EvolutionStage;
	fish.evolutionStage = stage;
	fish.radius = radiusFromLevel(fish.level);
	const evolved = stage > prevStage;
	if (evolved) {
		fish.vx = 0;
		fish.vy = 0;
		fish.aiState = "Idle";
		fish.targetFoodId = null;
		fish.targetFishId = null;
		fish.idleUntil = 0;
	}
	return {
		leveled: fish.level > prevLevel,
		evolved,
	};
}

export function syncPlayerFromFish(state: GameState, fish: Fish): void {
	const player = state.players[fish.playerId];
	if (!player) return;
	player.level = fish.level;
	player.exp = fish.exp;
	player.kills = fish.kills;
	player.deaths = fish.deaths;
	player.fishId = fish.alive ? fish.id : player.fishId;
}

export function rebuildLeaderboard(state: GameState): void {
	const entries: LeaderboardEntry[] = Object.values(state.fishes).map(
		(fish) => ({
			playerId: fish.playerId,
			username: fish.username,
			level: fish.level,
			exp: fish.exp,
			kills: fish.kills,
			deaths: fish.deaths,
			evolutionStage: fish.evolutionStage,
		}),
	);
	entries.sort((a, b) => b.exp - a.exp || b.kills - a.kills);
	state.leaderboard = entries.slice(0, 20);
}

export function recount(state: GameState): void {
	state.fishAlive = 0;
	state.foodAlive = 0;
	for (const fish of Object.values(state.fishes)) {
		if (fish.alive) state.fishAlive++;
	}
	for (const food of Object.values(state.foods)) {
		if (food.alive) state.foodAlive++;
	}
}

export function randomWorldPoint(
	config: WorldConfig,
	rng: () => number,
	margin = 40,
): { x: number; y: number } {
	return {
		x: randRange(rng, margin, config.width - margin),
		y: randRange(rng, margin, config.height - margin),
	};
}

export function pushLog(
	state: GameState,
	kind: string,
	message: string,
	username?: string,
): void {
	state.eventLog.unshift({
		id: allocId(state, "log"),
		timeMs: state.timeMs,
		kind,
		message,
		username,
	});
	if (state.eventLog.length > state.config.eventLogLimit) {
		state.eventLog.length = state.config.eventLogLimit;
	}
	// High-frequency AI noise should not thrash the HUD banner.
	if (!HUD_NOISE_KINDS.has(kind)) {
		state.currentEvent = message;
	}
}

const HUD_NOISE_KINDS = new Set(["kill", "levelUp", "join", "like", "comment"]);

export { createRng, randRange };

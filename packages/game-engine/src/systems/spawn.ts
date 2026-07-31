import type { GameState } from "@tanlabs/types";
import {
	evolutionFromLevel,
	fishHorizontalBounds,
	radiusFromLevel,
	RESPAWN_SHIELD_DURATION_MS,
} from "../constants";
import {
	createFish,
	createFood,
	createPlayer,
	grantFishShield,
	randomWorldPoint,
	recount,
	syncPlayerFromFish,
} from "../state";
import {
	crabEdgeSpawn,
	crabGroundY,
	foodMotionFromTemplate,
	pickFoodTemplate,
	SHIELD_FOOD_KIND,
	type FoodTemplate,
} from "./food-catalog";

export const MAX_PLAYERS = 500;
export const MAX_FISHES = 300;

export {
	dampenFoodExp,
	FOOD_CATALOG,
	foodMotionFromTemplate,
	pickFoodTemplate,
} from "./food-catalog";
export type { FoodTemplate } from "./food-catalog";

export interface PlayerTemplate {
	id: string;
	username: string;
}

export function startFishTopEntry(
	state: GameState,
	fish: GameState["fishes"][string],
	rng: () => number,
): void {
	const inset = Math.max(20, fish.radius);
	const bounds = fishHorizontalBounds(state.config.width, inset);
	fish.x = bounds.minX + rng() * Math.max(1, bounds.maxX - bounds.minX);
	fish.y = -fish.radius * 2;
	fish.vx = (rng() * 2 - 1) * 18;
	fish.vy = 145 + rng() * 45;
	fish.spawnTargetY = Math.min(
		state.config.height - inset,
		Math.max(inset, state.config.height * (0.18 + rng() * 0.28)),
	);
	fish.aiState = "Idle";
	fish.targetFoodId = null;
	fish.targetFishId = null;
}

export function seedWorld(
	state: GameState,
	players: PlayerTemplate[],
	fishCount: number,
	rng: () => number,
): void {
	const templates =
		players.length > 0
			? players
			: Array.from({ length: fishCount }, (_, i) => ({
					id: `ai-${i + 1}`,
					username: `Fish${i + 1}`,
				}));

	for (let i = 0; i < fishCount; i++) {
		const template = templates[i % templates.length]!;
		const playerId =
			i < templates.length ? template.id : `${template.id}-clone-${i}`;
		const username =
			i < templates.length ? template.username : `${template.username}_${i}`;
		const player = createPlayer(playerId, username);
		const fish = createFish(state, player, 0, 0, 1, 0);
		startFishTopEntry(state, fish, rng);
		player.level = 1;
		player.exp = 0;
		player.fishId = fish.id;
		state.players[player.id] = player;
		state.fishes[fish.id] = fish;
	}
	recount(state);
}

export function spawnFoodBatch(
	state: GameState,
	templates: readonly FoodTemplate[],
	count: number,
	rng: () => number,
): number {
	let spawned = 0;
	const alive = state.foodAlive;
	const room = Math.max(0, state.config.maxFood - alive);
	const n = Math.min(count, room);
	for (let i = 0; i < n; i++) {
		const template = pickFoodTemplate(templates, rng);
		const point = randomWorldPoint(state.config, rng, 20);
		const motion = foodMotionFromTemplate(template, rng);
		if (template.kind === "crab") {
			const edge = crabEdgeSpawn(
				state.config.width,
				template.radius,
				template.motion.drift,
				rng,
			);
			point.x = edge.x;
			point.y = crabGroundY(state.config.height, template.radius);
			motion.vx = edge.vx;
		} else if (template.kind === SHIELD_FOOD_KIND) {
			point.y = state.config.height + template.radius * 2;
		} else {
			point.y = -template.radius * 2 - rng() * 40;
		}
		const food = createFood(
			state,
			point.x,
			point.y,
			template.kind,
			template.exp,
			template.radius,
			motion,
			{
				driftSpeed: template.motion.drift,
				sinkSpeed: template.motion.sink,
				wobble: template.motion.wobble,
				effectKind: template.effect.kind,
				effectDurationMs: template.effect.durationMs,
			},
		);
		state.foods[food.id] = food;
		spawned++;
	}
	if (spawned > 0) recount(state);
	return spawned;
}

export function targetFoodCount(state: GameState): number {
	return Math.min(state.config.maxFood, Math.max(0, state.fishAlive));
}

export function maintainFoodPopulation(
	state: GameState,
	templates: readonly FoodTemplate[],
	rng: () => number,
): number {
	const need = targetFoodCount(state) - state.foodAlive;
	if (need <= 0) return 0;
	return spawnFoodBatch(state, templates, need, rng);
}

export function joinPlayer(
	state: GameState,
	playerId: string,
	username: string,
): void {
	if (state.players[playerId]) return;
	if (Object.keys(state.players).length >= MAX_PLAYERS) return;
	// Room presence only — fish spawns on first comment.
	const player = createPlayer(playerId, username);
	state.players[player.id] = player;
}

/** Spawn a fry for a room player who has no fish yet. */
export function spawnPlayerFish(
	state: GameState,
	playerId: string,
	rng: () => number,
): boolean {
	const player = state.players[playerId];
	if (!player) return false;
	if (player.fishId && state.fishes[player.fishId]) return false;
	if (Object.keys(state.fishes).length >= MAX_FISHES) return false;

	const fish = createFish(state, player, 0, 0, 1, 0);
	startFishTopEntry(state, fish, rng);
	player.level = 1;
	player.exp = Math.max(0, player.exp);
	player.fishId = fish.id;
	state.fishes[fish.id] = fish;
	state.config.fishCount = Math.max(
		state.config.fishCount,
		Object.keys(state.fishes).length,
	);
	recount(state);
	return true;
}

/**
 * Comment interaction: spawn if missing, respawn if dead.
 * Returns what happened to the fish.
 */
export function spawnOrRespawnOnComment(
	state: GameState,
	playerId: string,
	username: string,
	rng: () => number,
): "spawned" | "respawned" | "alive" {
	if (!state.players[playerId]) {
		joinPlayer(state, playerId, username);
	} else if (username) {
		state.players[playerId]!.username = username;
	}

	if (spawnPlayerFish(state, playerId, rng)) return "spawned";
	if (respawnPlayerFish(state, playerId, rng)) return "respawned";
	return "alive";
}

export function respawnPlayerFish(
	state: GameState,
	playerId: string,
	rng: () => number,
): boolean {
	const player = state.players[playerId];
	if (!player?.fishId) return false;
	const fish = state.fishes[player.fishId];
	if (!fish || fish.alive) return false;

	fish.alive = true;
	fish.level = 1;
	fish.exp = 0;
	fish.evolutionStage = evolutionFromLevel(1);
	fish.radius = radiusFromLevel(1);
	fish.respawnAt = null;
	fish.aiState = "Idle";
	fish.targetFoodId = null;
	fish.targetFishId = null;
	fish.idleUntil = state.timeMs + 300;
	fish.commentText = null;
	fish.commentUntilMs = 0;
	fish.shieldUntilMs = 0;
	startFishTopEntry(state, fish, rng);
	grantFishShield(state, fish, RESPAWN_SHIELD_DURATION_MS);
	syncPlayerFromFish(state, fish);
	recount(state);
	return true;
}

export function pruneDeadFood(state: GameState): void {
	for (const [id, food] of Object.entries(state.foods)) {
		if (!food.alive) delete state.foods[id];
	}
}

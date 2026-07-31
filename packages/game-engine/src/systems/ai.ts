import type { Fish, Food, GameState } from "@tanlabs/types";
import {
	FISH_EDGE_INSET,
	fishHorizontalBounds,
	speedFromRadius,
} from "../constants";
import { clamp, distanceSq } from "../math";
import { SpatialHash } from "../spatial/spatial-hash";
import {
	applyProgression,
	grantFishShield,
	isFishShielded,
	pushLog,
	scheduleFishRespawn,
	syncPlayerFromFish,
} from "../state";
import { dampenFoodExp } from "./food-catalog";

const VISION = 180;
const AVOID_VISION = 140;
const CHASE_VISION = 160;
const FOOD_TARGET_RETENTION = VISION * 1.2;
const FOOD_TARGET_SWITCH_RATIO = 1.35;
const FOOD_STEER_RESPONSE = 7;
const WANDER_TURN_CHANCE = 0.006;
const WANDER_MAX_TURN = 0.65;

function setVelocityToward(
	fish: Fish,
	tx: number,
	ty: number,
	speed: number,
): void {
	const dx = tx - fish.x;
	const dy = ty - fish.y;
	const len = Math.hypot(dx, dy) || 1;
	fish.vx = (dx / len) * speed;
	fish.vy = (dy / len) * speed;
}

function setVelocityAway(
	fish: Fish,
	ox: number,
	oy: number,
	speed: number,
): void {
	setVelocityToward(
		fish,
		fish.x - (ox - fish.x),
		fish.y - (oy - fish.y),
		speed,
	);
}

function steerVelocityToward(
	fish: Fish,
	tx: number,
	ty: number,
	speed: number,
	dtSec: number,
): void {
	const dx = tx - fish.x;
	const dy = ty - fish.y;
	const len = Math.hypot(dx, dy) || 1;
	const desiredVx = (dx / len) * speed;
	const desiredVy = (dy / len) * speed;
	const blend = 1 - Math.exp(-FOOD_STEER_RESPONSE * dtSec);
	fish.vx += (desiredVx - fish.vx) * blend;
	fish.vy += (desiredVy - fish.vy) * blend;
}

function foodScore(fish: Fish, food: Food): number {
	const distance = Math.sqrt(distanceSq(fish.x, fish.y, food.x, food.y));
	return food.exp / (distance + 48);
}

function selectFood(
	fish: Fish,
	state: GameState,
	foodHash: SpatialHash,
): Food | null {
	const current = fish.targetFoodId
		? state.foods[fish.targetFoodId]
		: undefined;
	const currentDistanceSq = current?.alive
		? distanceSq(fish.x, fish.y, current.x, current.y)
		: Number.POSITIVE_INFINITY;
	const retained =
		current?.alive &&
		currentDistanceSq <= FOOD_TARGET_RETENTION * FOOD_TARGET_RETENTION
			? current
			: null;
	const ids = foodHash.query(fish.x, fish.y, VISION);
	let best: Food | null = null;
	let bestScore = -Infinity;
	for (const id of ids) {
		const food = state.foods[id];
		if (!food?.alive) continue;
		const d = distanceSq(fish.x, fish.y, food.x, food.y);
		if (d > VISION * VISION) continue;
		const score = foodScore(fish, food);
		if (score > bestScore) {
			bestScore = score;
			best = food;
		}
	}
	if (
		retained &&
		(!best ||
			best.id === retained.id ||
			bestScore <= foodScore(fish, retained) * FOOD_TARGET_SWITCH_RATIO)
	) {
		return retained;
	}
	return best;
}

function findThreat(
	fish: Fish,
	state: GameState,
	fishHash: SpatialHash,
): Fish | null {
	const ids = fishHash.query(fish.x, fish.y, AVOID_VISION);
	let threat: Fish | null = null;
	let bestDist = AVOID_VISION * AVOID_VISION;
	for (const id of ids) {
		if (id === fish.id) continue;
		const other = state.fishes[id];
		if (!other?.alive) continue;
		if (other.radius <= fish.radius + 2) continue;
		const d = distanceSq(fish.x, fish.y, other.x, other.y);
		if (d < bestDist) {
			bestDist = d;
			threat = other;
		}
	}
	return threat;
}

function findPrey(
	fish: Fish,
	state: GameState,
	fishHash: SpatialHash,
): Fish | null {
	const ids = fishHash.query(fish.x, fish.y, CHASE_VISION);
	let prey: Fish | null = null;
	let bestDist = CHASE_VISION * CHASE_VISION;
	for (const id of ids) {
		if (id === fish.id) continue;
		const other = state.fishes[id];
		if (!other?.alive) continue;
		if (isFishShielded(state, other)) continue;
		if (other.radius >= fish.radius - 2) continue;
		const d = distanceSq(fish.x, fish.y, other.x, other.y);
		if (d < bestDist) {
			bestDist = d;
			prey = other;
		}
	}
	return prey;
}

export function updateFishAi(
	state: GameState,
	fish: Fish,
	dtSec: number,
	fishHash: SpatialHash,
	foodHash: SpatialHash,
	rng: () => number,
): void {
	if (!fish.alive) return;

	const frightened = state.bloodMoonUntilMs > state.timeMs;
	const speed = speedFromRadius(fish.radius) * (frightened ? 0.5 : 1);
	if (fish.spawnTargetY != null) {
		const entrySpeed = Math.max(145, Math.min(220, speed * 1.5));
		const blend = 1 - Math.exp(-5 * dtSec);
		const bounds = fishHorizontalBounds(state.config.width, fish.radius);
		fish.aiState = "Idle";
		fish.vx *= Math.exp(-1.8 * dtSec);
		fish.vy += (entrySpeed - fish.vy) * blend;
		fish.x = clamp(fish.x + fish.vx * dtSec, bounds.minX, bounds.maxX);
		fish.y += fish.vy * dtSec;
		if (fish.y >= fish.spawnTargetY) {
			fish.y = fish.spawnTargetY;
			fish.spawnTargetY = null;
			fish.vx = (rng() * 2 - 1) * speed * 0.55;
			fish.vy = speed * 0.28;
			fish.aiState = "RandomMove";
		}
		return;
	}
	const currentSpeed = Math.hypot(fish.vx, fish.vy);
	if (currentSpeed > speed) {
		const ratio = speed / currentSpeed;
		fish.vx *= ratio;
		fish.vy *= ratio;
	}
	const threat = findThreat(fish, state, fishHash);
	if (threat) {
		fish.aiState = "AvoidBigger";
		fish.targetFishId = threat.id;
		fish.targetFoodId = null;
		setVelocityAway(fish, threat.x, threat.y, speed * 1.25);
		integrate(fish, state, dtSec);
		return;
	}

	const food = selectFood(fish, state, foodHash);
	const hasLockedFood = food != null && fish.targetFoodId === food.id;
	if (!hasLockedFood) {
		const prey = findPrey(fish, state, fishHash);
		if (prey && rng() < 0.55) {
			fish.aiState = "ChaseSmaller";
			fish.targetFishId = prey.id;
			fish.targetFoodId = null;
			setVelocityToward(fish, prey.x, prey.y, speed * 1.15);
			integrate(fish, state, dtSec);
			tryEatFish(state, fish, prey);
			return;
		}
	}

	if (food) {
		const reach = fish.radius + food.radius;
		const d = distanceSq(fish.x, fish.y, food.x, food.y);
		if (d <= reach * reach) {
			fish.aiState = "Eat";
			food.alive = false;
			const progress = applyProgression(
				fish,
				dampenFoodExp(food.exp, fish.level),
			);
			if (food.effectKind === "shield") {
				grantFishShield(state, fish, food.effectDurationMs);
			}
			syncPlayerFromFish(state, fish);
			logProgress(state, fish, progress);
			fish.targetFoodId = null;
			// Short rest only — do not reuse this for wander timing.
			fish.idleUntil = state.timeMs + 80 + rng() * 120;
			fish.vx *= 0.35;
			fish.vy *= 0.35;
		} else {
			fish.aiState = "FindFood";
			fish.targetFoodId = food.id;
			steerVelocityToward(fish, food.x, food.y, speed, dtSec);
		}
		integrate(fish, state, dtSec);
		return;
	}

	// Rest only after eating — RandomMove must keep swimming.
	if (state.timeMs < fish.idleUntil) {
		fish.aiState = "Idle";
		integrate(fish, state, dtSec);
		return;
	}

	fish.aiState = "RandomMove";
	const drifting = Math.hypot(fish.vx, fish.vy) < speed * 0.15;
	if (drifting) {
		const angle = rng() * Math.PI * 2;
		const wanderSpeed = speed * (0.7 + rng() * 0.25);
		fish.vx = Math.cos(angle) * wanderSpeed;
		fish.vy = Math.sin(angle) * wanderSpeed;
	} else if (rng() < WANDER_TURN_CHANCE) {
		const currentAngle = Math.atan2(fish.vy, fish.vx);
		const turn = (rng() * 2 - 1) * WANDER_MAX_TURN;
		const wanderSpeed = speed * (0.75 + rng() * 0.2);
		fish.vx = Math.cos(currentAngle + turn) * wanderSpeed;
		fish.vy = Math.sin(currentAngle + turn) * wanderSpeed;
	}
	integrate(fish, state, dtSec);
}

function integrate(fish: Fish, state: GameState, dtSec: number): void {
	const inset = Math.max(FISH_EDGE_INSET, fish.radius);
	const bounds = fishHorizontalBounds(state.config.width, inset);
	fish.x = clamp(fish.x + fish.vx * dtSec, bounds.minX, bounds.maxX);
	fish.y = clamp(fish.y + fish.vy * dtSec, inset, state.config.height - inset);
	if (fish.x <= bounds.minX || fish.x >= bounds.maxX) fish.vx *= -1;
	if (fish.y <= inset || fish.y >= state.config.height - inset) fish.vy *= -1;
}

function tryEatFish(state: GameState, predator: Fish, prey: Fish): void {
	if (isFishShielded(state, prey)) return;
	const reach = predator.radius + prey.radius * 0.6;
	if (distanceSq(predator.x, predator.y, prey.x, prey.y) > reach * reach)
		return;
	prey.alive = false;
	scheduleFishRespawn(state, prey);
	prey.deaths += 1;
	prey.shieldUntilMs = 0;
	predator.kills += 1;
	const progress = applyProgression(predator, Math.max(20, prey.level * 8));
	syncPlayerFromFish(state, predator);
	syncPlayerFromFish(state, prey);
	// Skip per-kill logs — they flood WS snapshots and the admin feed.
	if (progress.evolved) {
		pushLog(
			state,
			"evolution",
			`${predator.username} evolved to stage ${predator.evolutionStage}`,
			predator.username,
		);
	}
}

function logProgress(
	state: GameState,
	fish: Fish,
	progress: { leveled: boolean; evolved: boolean },
): void {
	if (progress.evolved) {
		pushLog(
			state,
			"evolution",
			`${fish.username} evolved to stage ${fish.evolutionStage}`,
			fish.username,
		);
	}
}

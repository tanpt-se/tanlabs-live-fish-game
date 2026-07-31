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
/** Absolute floor so fry still flee slightly bigger fish. */
const THREAT_MARGIN_MIN = 2;
/**
 * Extra size needed to count as a threat, scaled by self radius.
 * Large fish ignore near-peers / slightly larger fish → less AvoidBigger churn.
 */
const THREAT_MARGIN_FRAC = 0.35;
const FOOD_TARGET_RETENTION = VISION * 1.2;
const FOOD_TARGET_SWITCH_RATIO = 1.35;
const STEER_RESPONSE = 7;
/** Cap heading change so Avoid/Chase can't reverse L/R every tick. */
const MAX_TURN_RATE = 2.5;
const WANDER_TURN_CHANCE = 0.006;
const WANDER_MAX_TURN = 0.65;
/** Floor after wall/steer — below this fish look parked. */
const MIN_SPEED_FRAC = 0.35;

function threatMargin(radius: number): number {
	return Math.max(THREAT_MARGIN_MIN, radius * THREAT_MARGIN_FRAC);
}

function isBiggerThreat(fish: Fish, other: Fish): boolean {
	return other.radius > fish.radius + threatMargin(fish.radius);
}

function shortestAngleDelta(from: number, to: number): number {
	let delta = to - from;
	while (delta > Math.PI) delta -= Math.PI * 2;
	while (delta < -Math.PI) delta += Math.PI * 2;
	return delta;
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
	const desiredAngle = Math.atan2(dy, dx);
	const speedNow = Math.hypot(fish.vx, fish.vy);
	const currentAngle =
		speedNow > 1e-3 ? Math.atan2(fish.vy, fish.vx) : desiredAngle;
	const maxStep = MAX_TURN_RATE * Math.max(0, dtSec);
	const delta = shortestAngleDelta(currentAngle, desiredAngle);
	const stepped =
		Math.abs(delta) <= maxStep
			? desiredAngle
			: currentAngle + Math.sign(delta) * maxStep;
	const desiredVx = Math.cos(stepped) * speed;
	const desiredVy = Math.sin(stepped) * speed;
	const blend = 1 - Math.exp(-STEER_RESPONSE * dtSec);
	fish.vx += (desiredVx - fish.vx) * blend;
	fish.vy += (desiredVy - fish.vy) * blend;
	// Keep cruise speed — blend alone shrinks magnitude while turning.
	const mag = Math.hypot(fish.vx, fish.vy);
	if (mag > 1e-6) {
		fish.vx = (fish.vx / mag) * speed;
		fish.vy = (fish.vy / mag) * speed;
	}
}

function steerVelocityAway(
	fish: Fish,
	ox: number,
	oy: number,
	speed: number,
	dtSec: number,
): void {
	steerVelocityToward(
		fish,
		fish.x - (ox - fish.x),
		fish.y - (oy - fish.y),
		speed,
		dtSec,
	);
}

/** Keep existing along-wall sign when inventing slide speed. */
function slideAxis(current: number, intoWallSpeed: number): number {
	if (Math.abs(current) >= 1e-6) return Math.sign(current) * intoWallSpeed;
	return intoWallSpeed;
}

/**
 * When pressed into a wall, dump into-wall speed into the along-wall axis.
 * Always keep a meaningful along-wall component so soft-steer can't park the fish.
 */
function applyWallSlide(
	intoWall: number,
	along: { get: () => number; set: (v: number) => void },
): void {
	const into = Math.abs(intoWall);
	const current = along.get();
	if (Math.abs(current) < into * 0.25) {
		along.set(slideAxis(current, into));
	}
}

/** Never leave a living fish at ~0 velocity after integrate. */
function ensureAliveMotion(fish: Fish, state: GameState): void {
	const cruise = speedFromRadius(fish.radius);
	const minSpeed = cruise * MIN_SPEED_FRAC;
	const speed = Math.hypot(fish.vx, fish.vy);
	if (speed >= minSpeed) return;
	if (speed > 1e-3) {
		const scale = minSpeed / speed;
		fish.vx *= scale;
		fish.vy *= scale;
		return;
	}
	const inset = Math.max(FISH_EDGE_INSET, fish.radius);
	const bounds = fishHorizontalBounds(state.config.width, inset);
	const cx = (bounds.minX + bounds.maxX) * 0.5;
	const cy = state.config.height * 0.5;
	const dx = cx - fish.x;
	const dy = cy - fish.y;
	const len = Math.hypot(dx, dy) || 1;
	fish.vx = (dx / len) * minSpeed;
	fish.vy = (dy / len) * minSpeed;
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
		if (!isBiggerThreat(fish, other)) continue;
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
		steerVelocityAway(fish, threat.x, threat.y, speed * 1.25, dtSec);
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
			steerVelocityToward(fish, prey.x, prey.y, speed * 1.15, dtSec);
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
		const speedNow = Math.hypot(fish.vx, fish.vy);
		const wanderSpeed = speed * (0.7 + rng() * 0.25);
		if (speedNow > 1e-3) {
			// Keep forward hemisphere — full random reverse looks like swimming backwards.
			const currentAngle = Math.atan2(fish.vy, fish.vx);
			const turn = (rng() * 2 - 1) * (Math.PI * 0.5);
			fish.vx = Math.cos(currentAngle + turn) * wanderSpeed;
			fish.vy = Math.sin(currentAngle + turn) * wanderSpeed;
		} else {
			const angle = rng() * Math.PI * 2;
			fish.vx = Math.cos(angle) * wanderSpeed;
			fish.vy = Math.sin(angle) * wanderSpeed;
		}
	} else if (rng() < WANDER_TURN_CHANCE) {
		const currentAngle = Math.atan2(fish.vy, fish.vx);
		const turn = (rng() * 2 - 1) * WANDER_MAX_TURN;
		const wanderSpeed = speed * (0.75 + rng() * 0.2);
		fish.vx = Math.cos(currentAngle + turn) * wanderSpeed;
		fish.vy = Math.sin(currentAngle + turn) * wanderSpeed;
	}
	integrate(fish, state, dtSec);
}

function redirectIntoWallVelocity(
	fish: Fish,
	minX: number,
	maxX: number,
	minY: number,
	maxY: number,
): void {
	// Convert into-wall speed into along-wall motion before integrating.
	if (fish.x <= minX && fish.vx < 0) {
		applyWallSlide(fish.vx, {
			get: () => fish.vy,
			set: (v) => {
				fish.vy = v;
			},
		});
		fish.vx = 0;
	} else if (fish.x >= maxX && fish.vx > 0) {
		applyWallSlide(fish.vx, {
			get: () => fish.vy,
			set: (v) => {
				fish.vy = v;
			},
		});
		fish.vx = 0;
	}

	if (fish.y <= minY && fish.vy < 0) {
		applyWallSlide(fish.vy, {
			get: () => fish.vx,
			set: (v) => {
				fish.vx = v;
			},
		});
		fish.vy = 0;
	} else if (fish.y >= maxY && fish.vy > 0) {
		applyWallSlide(fish.vy, {
			get: () => fish.vx,
			set: (v) => {
				fish.vx = v;
			},
		});
		fish.vy = 0;
	}
}

function integrate(fish: Fish, state: GameState, dtSec: number): void {
	const inset = Math.max(FISH_EDGE_INSET, fish.radius);
	const bounds = fishHorizontalBounds(state.config.width, inset);
	const minY = inset;
	const maxY = state.config.height - inset;
	redirectIntoWallVelocity(fish, bounds.minX, bounds.maxX, minY, maxY);
	fish.x = clamp(fish.x + fish.vx * dtSec, bounds.minX, bounds.maxX);
	fish.y = clamp(fish.y + fish.vy * dtSec, minY, maxY);
	// Stable reflect (abs) — `*= -1` flip-flops when AI keeps pressing the edge.
	if (fish.x <= bounds.minX) fish.vx = Math.abs(fish.vx);
	else if (fish.x >= bounds.maxX) fish.vx = -Math.abs(fish.vx);
	if (fish.y <= minY) fish.vy = Math.abs(fish.vy);
	else if (fish.y >= maxY) fish.vy = -Math.abs(fish.vy);
	ensureAliveMotion(fish, state);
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

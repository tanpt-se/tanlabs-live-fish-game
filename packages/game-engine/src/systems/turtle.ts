import type { Fish, GameState, Turtle } from "@tanlabs/types";
import {
	TURTLE_SPAWN_INTERVAL_MAX_MS,
	TURTLE_SPAWN_INTERVAL_MIN_MS,
} from "../constants";
import { clamp, distanceSq } from "../math";
import {
	allocId,
	createFood,
	isFishShielded,
	pushLog,
	scheduleFishRespawn,
	syncPlayerFromFish,
} from "../state";
import {
	crabEdgeSpawn,
	crabGroundY,
	foodMotionFromTemplate,
	foodTemplateFromLevel,
} from "./food-catalog";

export const TURTLE_RADIUS = 220; // ~5× previous (44)
export const TURTLE_SPEED = 280; // was 90 — crosses the reef much faster
export const TURTLE_EAT_MIN_RADIUS = 8;
export const TURTLE_MOUTH_OFFSET = 1.05;
export const TURTLE_MOUTH_RADIUS = 0.28;
export const TURTLE_SUCTION_LENGTH = 1.65;
export const TURTLE_SUCTION_HALF_WIDTH = 0.85;
export const TURTLE_MAX_EATEN = 3;

export function scheduleTurtleSpawn(
	state: GameState,
	rng: () => number,
	delayMs?: number,
): void {
	if (delayMs != null) {
		state.turtleNextSpawnAtMs = state.timeMs + delayMs;
		return;
	}
	state.turtleNextSpawnAtMs =
		state.timeMs +
		TURTLE_SPAWN_INTERVAL_MIN_MS +
		rng() * (TURTLE_SPAWN_INTERVAL_MAX_MS - TURTLE_SPAWN_INTERVAL_MIN_MS);
}

export function spawnTurtle(state: GameState, rng: () => number): Turtle {
	const fromLeft = rng() < 0.5;
	const margin = TURTLE_RADIUS + 8;
	const y = margin + rng() * Math.max(40, state.config.height - margin * 2);
	const x = fromLeft ? -TURTLE_RADIUS : state.config.width + TURTLE_RADIUS;
	const vx = fromLeft ? TURTLE_SPEED : -TURTLE_SPEED;
	const turtle: Turtle = {
		id: allocId(state, "turtle"),
		x,
		y,
		vx,
		vy: (rng() - 0.5) * 18,
		radius: TURTLE_RADIUS,
		alive: true,
		eatMinRadius: TURTLE_EAT_MIN_RADIUS,
		eaten: 0,
	};
	state.turtle = turtle;
	pushLog(
		state,
		"turtle",
		"A hungry sea turtle is crossing the reef",
		undefined,
	);
	return turtle;
}

function spitFood(
	state: GameState,
	turtle: Turtle,
	fish: Fish,
	rng: () => number,
): void {
	const template = foodTemplateFromLevel(fish.level);
	const direction = turtle.vx >= 0 ? 1 : -1;
	const mouthX = turtle.x + direction * turtle.radius * TURTLE_MOUTH_OFFSET;
	let x = clamp(
		mouthX + direction * template.radius,
		template.radius,
		state.config.width - template.radius,
	);
	let y = clamp(
		turtle.y + (rng() - 0.5) * turtle.radius * 0.12,
		template.radius,
		state.config.height - template.radius,
	);
	const motion = foodMotionFromTemplate(template, rng);
	if (template.kind === "crab") {
		const edge = crabEdgeSpawn(
			state.config.width,
			template.radius,
			template.motion.drift,
			rng,
		);
		x = edge.x;
		y = crabGroundY(state.config.height, template.radius);
		motion.vx = edge.vx;
		motion.vy = 0;
	} else {
		y = -template.radius * 2 - rng() * 30;
	}
	const food = createFood(
		state,
		x,
		y,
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
}

function eatFish(
	state: GameState,
	turtle: Turtle,
	fish: Fish,
	rng: () => number,
): void {
	if (isFishShielded(state, fish)) return;
	spitFood(state, turtle, fish, rng);
	fish.alive = false;
	scheduleFishRespawn(state, fish);
	fish.deaths += 1;
	fish.shieldUntilMs = 0;
	fish.vx = 0;
	fish.vy = 0;
	turtle.eaten += 1;
	syncPlayerFromFish(state, fish);
}

function applyMouthSuction(
	state: GameState,
	turtle: Turtle,
	fish: Fish,
	dtSec: number,
	rng: () => number,
): void {
	const direction = turtle.vx >= 0 ? 1 : -1;
	const mouthX = turtle.x + direction * turtle.radius * TURTLE_MOUTH_OFFSET;
	const mouthY = turtle.y;
	const dx = fish.x - mouthX;
	const dy = fish.y - mouthY;
	const distance = Math.hypot(dx, dy);
	const eatRadius = turtle.radius * TURTLE_MOUTH_RADIUS + fish.radius * 0.65;

	if (distance <= eatRadius) {
		eatFish(state, turtle, fish, rng);
		return;
	}

	const forward = dx * direction;
	const coneLength = turtle.radius * TURTLE_SUCTION_LENGTH;
	if (forward < 0 || forward > coneLength) return;

	const progress = forward / coneLength;
	const halfWidth =
		turtle.radius *
			(TURTLE_MOUTH_RADIUS +
				progress * (TURTLE_SUCTION_HALF_WIDTH - TURTLE_MOUTH_RADIUS)) +
		fish.radius;
	if (Math.abs(dy) > halfWidth) return;

	const nearness = 1 - progress;
	const centerWeight = 1 - Math.min(1, Math.abs(dy) / halfWidth);
	const pullSpeed =
		(320 + 1000 * nearness * nearness) * (0.6 + centerWeight * 0.4);
	const step = Math.min(distance - eatRadius, pullSpeed * dtSec);
	const nx = -dx / distance;
	const ny = -dy / distance;
	fish.x = clamp(
		fish.x + nx * step,
		fish.radius,
		state.config.width - fish.radius,
	);
	fish.y = clamp(
		fish.y + ny * step,
		fish.radius,
		state.config.height - fish.radius,
	);
	fish.vx = fish.vx * 0.35 + nx * pullSpeed * 0.65;
	fish.vy = fish.vy * 0.35 + ny * pullSpeed * 0.65;
	fish.aiState = "AvoidBigger";
	fish.targetFoodId = null;
	fish.targetFishId = null;

	if (distanceSq(fish.x, fish.y, mouthX, mouthY) <= eatRadius * eatRadius) {
		eatFish(state, turtle, fish, rng);
	}
}

function mouthConeDistance(turtle: Turtle, fish: Fish): number | null {
	const direction = turtle.vx >= 0 ? 1 : -1;
	const mouthX = turtle.x + direction * turtle.radius * TURTLE_MOUTH_OFFSET;
	const mouthY = turtle.y;
	const dx = fish.x - mouthX;
	const dy = fish.y - mouthY;
	const distance = Math.hypot(dx, dy);
	const eatRadius = turtle.radius * TURTLE_MOUTH_RADIUS + fish.radius * 0.65;
	if (distance <= eatRadius) return distance;

	const forward = dx * direction;
	const coneLength = turtle.radius * TURTLE_SUCTION_LENGTH;
	if (forward < 0 || forward > coneLength) return null;

	const progress = forward / coneLength;
	const halfWidth =
		turtle.radius *
			(TURTLE_MOUTH_RADIUS +
				progress * (TURTLE_SUCTION_HALF_WIDTH - TURTLE_MOUTH_RADIUS)) +
		fish.radius;
	return Math.abs(dy) <= halfWidth ? distance : null;
}

export function updateTurtle(
	state: GameState,
	dtSec: number,
	rng: () => number,
): void {
	if (!state.turtle?.alive) {
		if (state.timeMs >= state.turtleNextSpawnAtMs) {
			spawnTurtle(state, rng);
		}
		return;
	}

	const turtle = state.turtle;
	turtle.x += turtle.vx * dtSec;
	turtle.y += turtle.vy * dtSec;

	// Soft vertical bounce inside the tank.
	const yMin = turtle.radius;
	const yMax = state.config.height - turtle.radius;
	if (turtle.y < yMin) {
		turtle.y = yMin;
		turtle.vy = Math.abs(turtle.vy);
	} else if (turtle.y > yMax) {
		turtle.y = yMax;
		turtle.vy = -Math.abs(turtle.vy);
	}

	if (turtle.eaten < TURTLE_MAX_EATEN) {
		let target: Fish | null = null;
		let targetDistance = Number.POSITIVE_INFINITY;
		for (const fish of Object.values(state.fishes)) {
			if (!fish.alive || fish.radius < turtle.eatMinRadius) continue;
			if (isFishShielded(state, fish)) continue;
			const distance = mouthConeDistance(turtle, fish);
			if (distance == null || distance >= targetDistance) continue;
			target = fish;
			targetDistance = distance;
		}
		if (target) applyMouthSuction(state, turtle, target, dtSec, rng);
	}

	const goneLeft = turtle.vx < 0 && turtle.x < -turtle.radius * 2;
	const goneRight =
		turtle.vx > 0 && turtle.x > state.config.width + turtle.radius * 2;
	if (goneLeft || goneRight) {
		const eaten = turtle.eaten;
		state.turtle = null;
		if (eaten > 0) {
			pushLog(
				state,
				"turtle",
				`Sea turtle left after gulping ${eaten} oversized fish`,
				undefined,
			);
		}
		scheduleTurtleSpawn(state, rng);
	}
}

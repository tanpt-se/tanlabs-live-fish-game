import type { Boss, Fish, GameState } from "@tanlabs/types";
import { TURTLE_FIRST_SPAWN_DELAY_MS } from "../constants";
import {
	allocId,
	isFishShielded,
	pushLog,
	scheduleFishRespawn,
	syncPlayerFromFish,
} from "../state";

export const BLOOD_MOON_BOSS_RADIUS = 160;
export const BLOOD_MOON_BOSS_SPEED = 1_100;
export const BLOOD_MOON_BOSS_SWEEPS = 2;

function laneY(state: GameState, radius: number, rng: () => number): number {
	const room = Math.max(0, state.config.height - radius * 2);
	return radius + rng() * room;
}

export function spawnBloodMoonBoss(state: GameState, rng: () => number): Boss {
	const radius = Math.min(
		BLOOD_MOON_BOSS_RADIUS,
		Math.max(60, state.config.height * 0.24),
	);
	const boss: Boss = {
		id: allocId(state, "boss"),
		name: "Abyssal Blood Shark",
		x: -radius,
		y: laneY(state, radius, rng),
		vx: BLOOD_MOON_BOSS_SPEED,
		radius,
		sweepsCompleted: 0,
		hp: BLOOD_MOON_BOSS_SWEEPS,
		maxHp: BLOOD_MOON_BOSS_SWEEPS,
		alive: true,
	};
	state.boss = boss;
	pushLog(state, "boss", "Abyssal Blood Shark begins its sweep", undefined);
	return boss;
}

function crossedByBoss(
	boss: Boss,
	previousX: number,
	x: number,
	y: number,
	radius: number,
): boolean {
	const reach = boss.radius + radius;
	if (Math.abs(y - boss.y) > reach) return false;
	const minX = Math.min(previousX, boss.x) - reach;
	const maxX = Math.max(previousX, boss.x) + reach;
	return x >= minX && x <= maxX;
}

function clearFish(state: GameState, fish: Fish): void {
	fish.alive = false;
	scheduleFishRespawn(state, fish);
	fish.deaths += 1;
	fish.shieldUntilMs = 0;
	fish.vx = 0;
	fish.vy = 0;
	fish.targetFoodId = null;
	fish.targetFishId = null;
	syncPlayerFromFish(state, fish);
	for (const hook of Object.values(state.hooks)) {
		if (hook.caughtFishId === fish.id) hook.caughtFishId = null;
	}
}

export function updateBloodMoonBoss(
	state: GameState,
	dtSec: number,
	rng: () => number,
): void {
	const boss = state.boss;
	if (!boss?.alive) return;

	const previousX = boss.x;
	boss.x += boss.vx * dtSec;

	for (const fish of Object.values(state.fishes)) {
		if (
			fish.alive &&
			!isFishShielded(state, fish) &&
			crossedByBoss(boss, previousX, fish.x, fish.y, fish.radius)
		) {
			clearFish(state, fish);
		}
	}

	const turtle = state.turtle;
	if (
		turtle?.alive &&
		crossedByBoss(boss, previousX, turtle.x, turtle.y, turtle.radius)
	) {
		state.turtle = null;
		state.turtleNextSpawnAtMs = Math.max(
			state.turtleNextSpawnAtMs,
			state.timeMs + TURTLE_FIRST_SPAWN_DELAY_MS,
		);
	}

	const exitedRight = boss.vx > 0 && boss.x >= state.config.width + boss.radius;
	const exitedLeft = boss.vx < 0 && boss.x <= -boss.radius;
	if (!exitedRight && !exitedLeft) return;

	boss.sweepsCompleted += 1;
	boss.hp = Math.max(0, boss.maxHp - boss.sweepsCompleted);
	if (boss.sweepsCompleted >= BLOOD_MOON_BOSS_SWEEPS) {
		state.boss = null;
		state.bloodMoonUntilMs = 0;
		pushLog(
			state,
			"boss",
			"Abyssal Blood Shark finished two sweeps",
			undefined,
		);
		return;
	}

	boss.x = exitedRight ? state.config.width + boss.radius : -boss.radius;
	boss.y = laneY(state, boss.radius, rng);
	boss.vx *= -1;
}

import type { WorldConfig } from "@tanlabs/types";

export const DEFAULT_WORLD: WorldConfig = {
	width: 2520,
	height: 1080,
	fishCount: 10,
	maxFood: 80,
	foodSpawnIntervalMs: 800,
	foodSpawnBatch: 4,
	tickHz: 30,
	respawnDelayMs: 3_000,
	bloodMoonDurationMs: 20_000,
	eventLogLimit: 80,
};

export const FISH_EDGE_INSET = 40;
export const BASE_CAMERA_WIDTH = 1920;
export const TURTLE_FIRST_SPAWN_DELAY_MS = 300_000;
export const TURTLE_SPAWN_INTERVAL_MIN_MS = 270_000;
export const TURTLE_SPAWN_INTERVAL_MAX_MS = 330_000;
export const FOOD_SHIELD_DURATION_MS = 5_000;
export const GIFT_SHIELD_DURATION_MS = 10_000;
export const RESPAWN_SHIELD_DURATION_MS = 5_000;

export const EXP_PER_LEVEL = 80;
export const MAX_LEVEL = 50;

export function fishHorizontalBounds(
	worldWidth: number,
	inset: number,
): { minX: number; maxX: number } {
	const visibleWidth = Math.min(worldWidth, BASE_CAMERA_WIDTH);
	const edge = (worldWidth - visibleWidth) * 0.5;
	return {
		minX: edge + inset,
		maxX: edge + visibleWidth - inset,
	};
}

export function levelFromExp(exp: number): number {
	return Math.min(MAX_LEVEL, Math.floor(exp / EXP_PER_LEVEL) + 1);
}

export function evolutionFromLevel(level: number): 0 | 1 | 2 | 3 | 4 {
	if (level >= 40) return 4;
	if (level >= 25) return 3;
	if (level >= 15) return 2;
	if (level >= 8) return 1;
	return 0;
}

/** Collision / visual size — must read clearly under full-world camera zoom. */
export function radiusFromLevel(level: number): number {
	const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
	const stage = evolutionFromLevel(lv);
	// Lv1≈12, Lv8≈30, Lv15≈48, Lv25≈70, Lv40≈100, Lv50≈114
	return Math.min(120, 10 + lv * 1.6 + stage * 6);
}

export function radiusFromStage(stage: 0 | 1 | 2 | 3 | 4): number {
	const midLevel = [4, 11, 20, 32, 45][stage] ?? 4;
	return radiusFromLevel(midLevel);
}

/** Bigger fish swim slower — keeps chases readable and protects fry. */
export function speedFromLevel(level: number): number {
	const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
	// Lv1≈166, Lv8≈150, Lv15≈133, Lv25≈110, Lv40≈76, Lv50≈53
	return Math.max(50, 168 - lv * 2.3);
}

export function speedFromStage(stage: 0 | 1 | 2 | 3 | 4): number {
	const midLevel = [4, 11, 20, 32, 45][stage] ?? 4;
	return speedFromLevel(midLevel);
}

/** Prefer radius when available so size and speed stay linked. */
export function speedFromRadius(radius: number): number {
	// r12≈160, r30≈136, r48≈113, r70≈85, r114≈50
	return Math.max(50, 175 - radius * 1.1);
}

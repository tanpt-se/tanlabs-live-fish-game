/**
 * Food tiers: higher exp + larger radius = faster size gain.
 * `weight` is relative spawn chance (common crumbs vs rare feasts).
 * Single source of truth — mock/worker/client should import this catalog.
 */
import type { FoodEffectKind } from "@tanlabs/types";
import { FOOD_SHIELD_DURATION_MS } from "../constants";

export interface FoodMotion {
	drift: number;
	sink: number;
	wobble: number;
}

export interface FoodEffect {
	kind: FoodEffectKind;
	durationMs: number;
}

export interface FoodTemplate {
	kind: string;
	exp: number;
	radius: number;
	/** Relative spawn weight; higher = more common. */
	weight: number;
	motion: FoodMotion;
	effect: FoodEffect;
}

export const SHIELD_FOOD_KIND = "shield";
export const SHIELD_FOOD_DROP_RATE = 0.03;

export const FOOD_CATALOG: readonly FoodTemplate[] = [
	{
		kind: "crumb",
		exp: 12,
		radius: 3.5,
		weight: 36,
		motion: { drift: 22, sink: 22, wobble: 13 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "plankton",
		exp: 24,
		radius: 4.5,
		weight: 26,
		motion: { drift: 20, sink: 19, wobble: 12 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "krill",
		exp: 42,
		radius: 6,
		weight: 16,
		motion: { drift: 18, sink: 17, wobble: 11 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "shrimp",
		exp: 70,
		radius: 8,
		weight: 10,
		motion: { drift: 15, sink: 14, wobble: 9 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "crab",
		exp: 110,
		radius: 11,
		weight: 6,
		motion: { drift: 12, sink: 1, wobble: 1 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "steak",
		exp: 180,
		radius: 14,
		weight: 3,
		motion: { drift: 9, sink: 8, wobble: 5 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: "squid",
		exp: 280,
		radius: 18,
		weight: 1,
		motion: { drift: 6, sink: 6, wobble: 4 },
		effect: { kind: "none", durationMs: 0 },
	},
	{
		kind: SHIELD_FOOD_KIND,
		exp: 20,
		radius: 12,
		weight: 0,
		motion: { drift: 14, sink: 28, wobble: 8 },
		effect: { kind: "shield", durationMs: FOOD_SHIELD_DURATION_MS },
	},
];

export function foodTemplateFromLevel(
	level: number,
	templates: readonly FoodTemplate[] = FOOD_CATALOG,
): FoodTemplate {
	const source = templates.length > 0 ? templates : FOOD_CATALOG;
	const list = source.filter((template) => template.kind !== SHIELD_FOOD_KIND);
	const index = Math.min(list.length - 1, Math.max(0, Math.floor(level) - 1));
	return list[index] ?? FOOD_CATALOG[0]!;
}

export function pickFoodTemplate(
	templates: readonly FoodTemplate[],
	rng: () => number,
): FoodTemplate {
	const list = templates.length > 0 ? templates : FOOD_CATALOG;
	const shield = list.find((template) => template.kind === SHIELD_FOOD_KIND);
	if (shield && rng() < SHIELD_FOOD_DROP_RATE) return shield;
	const weighted = list.filter(
		(template) => template.kind !== SHIELD_FOOD_KIND,
	);
	let total = 0;
	for (const t of weighted) total += Math.max(0, t.weight);
	if (total <= 0) return weighted[0] ?? FOOD_CATALOG[0]!;

	let roll = rng() * total;
	for (const t of weighted) {
		roll -= Math.max(0, t.weight);
		if (roll <= 0) return t;
	}
	return weighted[weighted.length - 1] ?? FOOD_CATALOG[0]!;
}

/** Drift/sink tuned by pellet size — used at spawn and on tank-floor resurface. */
export function foodMotionFromTemplate(
	template: FoodTemplate,
	rng: () => number,
): { vx: number; vy: number; phase: number } {
	if (template.kind === "crab") {
		return {
			vx: (rng() < 0.5 ? -1 : 1) * template.motion.drift,
			vy: 0,
			phase: rng() * Math.PI * 2,
		};
	}
	if (template.kind === SHIELD_FOOD_KIND) {
		return {
			vx: (rng() * 2 - 1) * template.motion.drift * 0.4,
			vy: -template.motion.sink * (0.85 + rng() * 0.3),
			phase: rng() * Math.PI * 2,
		};
	}
	return {
		vx: (rng() * 2 - 1) * template.motion.drift,
		vy: template.motion.sink * (0.8 + rng() * 0.4),
		phase: rng() * Math.PI * 2,
	};
}

export function crabEdgeSpawn(
	worldWidth: number,
	radius: number,
	speed: number,
	rng: () => number,
): { x: number; vx: number } {
	const fromLeft = rng() < 0.5;
	return {
		x: fromLeft ? radius : worldWidth - radius,
		vx: (fromLeft ? 1 : -1) * Math.max(1, speed),
	};
}

export function crabGroundY(worldHeight: number, radius: number): number {
	return worldHeight - Math.max(90, radius + 54);
}

/**
 * Soften food EXP as fish level up so late-game doesn't explode.
 * Lv1 ≈ 100%, Lv11 ≈ 71%, Lv26 ≈ 50% of base exp.
 */
export function dampenFoodExp(baseExp: number, fishLevel: number): number {
	const level = Math.max(1, fishLevel);
	return Math.max(1, Math.round(baseExp / (1 + (level - 1) * 0.04)));
}

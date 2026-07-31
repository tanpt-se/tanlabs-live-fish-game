import { describe, expect, it } from "vitest";
import { createEmptyState, createFood } from "../state";
import { updateFoods } from "../systems/food";
import { crabGroundY, FOOD_CATALOG } from "../systems/food-catalog";
import { spawnFoodBatch } from "../systems/spawn";

const crabTemplate = FOOD_CATALOG.find((food) => food.kind === "crab")!;

describe("crab food", () => {
	it("spawns on the tank floor and crawls horizontally", () => {
		const state = createEmptyState({ width: 800, height: 500 });
		spawnFoodBatch(state, [crabTemplate], 1, () => 0.25);
		const crab = Object.values(state.foods)[0]!;

		expect(crab.y).toBe(crabGroundY(500, crab.radius));
		expect(crab.vy).toBe(0);
		expect([crab.radius, 800 - crab.radius]).toContain(crab.x);
		expect(crab.x === crab.radius ? crab.vx : -crab.vx).toBeGreaterThan(0);
		const startX = crab.x;
		updateFoods(state, 1, () => 0.5);
		expect(crab.x).not.toBe(startX);
		expect(Math.abs(crab.x - startX)).toBeLessThanOrEqual(
			crabTemplate.motion.drift,
		);
		expect(crab.y).toBe(crabGroundY(500, crab.radius));
	});

	it("re-enters from a random edge after crossing the canvas", () => {
		const state = createEmptyState({ width: 800, height: 500 });
		const crab = createFood(
			state,
			crabTemplate.radius,
			100,
			"crab",
			crabTemplate.exp,
			crabTemplate.radius,
			{ vx: -12, vy: 0, phase: 0 },
			{
				driftSpeed: 12,
				sinkSpeed: 1,
				wobble: 1,
				effectKind: "none",
				effectDurationMs: 0,
			},
		);
		state.foods[crab.id] = crab;

		updateFoods(state, 1, () => 0.5);
		expect(crab.x).toBe(800 - crab.radius);
		expect(crab.vx).toBeLessThan(0);
		expect(crab.y).toBe(crabGroundY(500, crab.radius));
	});
});

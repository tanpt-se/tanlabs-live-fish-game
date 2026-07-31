import { describe, expect, it } from "vitest";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";
import { updateFoods } from "../systems/food";
import {
	crabGroundY,
	FOOD_CATALOG,
	SHIELD_FOOD_KIND,
} from "../systems/food-catalog";
import { seedWorld, spawnFoodBatch, spawnPlayerFish } from "../systems/spawn";

function template(kind: string) {
	return FOOD_CATALOG.find((food) => food.kind === kind)!;
}

describe("edge entry", () => {
	it("drops seeded and joined fish from above the tank", () => {
		const state = createEmptyState({ width: 800, height: 500 });
		seedWorld(state, [{ id: "seed", username: "Seed" }], 1, () => 0.5);
		const seeded = Object.values(state.fishes)[0]!;
		expect(seeded.y).toBeLessThan(0);
		expect(seeded.vy).toBeGreaterThan(0);
		expect(seeded.spawnTargetY).toBeGreaterThan(0);

		const player = createPlayer("joined", "Joined");
		state.players[player.id] = player;
		expect(spawnPlayerFish(state, player.id, () => 0.25)).toBe(true);
		const joined = state.fishes[player.fishId!]!;
		expect(joined.y).toBeLessThan(0);
		expect(joined.spawnTargetY).toBeGreaterThan(0);

		const fishHash = new SpatialHash(64);
		const foodHash = new SpatialHash(64);
		const before = joined.y;
		updateFishAi(state, joined, 0.1, fishHash, foodHash, () => 0.5);
		expect(joined.y).toBeGreaterThan(before);
	});

	it("spawns normal food above, shield below and crab on raised ground", () => {
		const state = createEmptyState({
			width: 800,
			height: 500,
			maxFood: 10,
		});
		spawnFoodBatch(state, [template("shrimp")], 1, () => 0.5);
		const shrimp = Object.values(state.foods)[0]!;
		expect(shrimp.y).toBeLessThan(0);
		expect(shrimp.vy).toBeGreaterThan(0);

		state.foodAlive = 1;
		spawnFoodBatch(state, [template(SHIELD_FOOD_KIND)], 1, () => 0);
		const shield = Object.values(state.foods).find(
			(food) => food.kind === SHIELD_FOOD_KIND,
		)!;
		expect(shield.y).toBeGreaterThan(500);
		expect(shield.vy).toBeLessThan(0);
		const shieldY = shield.y;
		updateFoods(state, 0.1, () => 0.5);
		expect(shield.y).toBeLessThan(shieldY);

		state.foodAlive = 2;
		spawnFoodBatch(state, [template("crab")], 1, () => 0.25);
		const crab = Object.values(state.foods).find(
			(food) => food.kind === "crab",
		)!;
		expect(crab.y).toBe(crabGroundY(500, crab.radius));
		expect(crab.y).toBeLessThan(500 - crab.radius);
	});
});

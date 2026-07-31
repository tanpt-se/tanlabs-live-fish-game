import { describe, expect, it } from "vitest";
import { SpatialHash } from "../spatial/spatial-hash";
import {
	createEmptyState,
	createFish,
	createFood,
	createPlayer,
} from "../state";
import { updateFishAi } from "../systems/ai";

function setup() {
	const state = createEmptyState({ width: 800, height: 600 });
	const player = createPlayer("player", "Player");
	const fish = createFish(state, player, 300, 300);
	const current = createFood(state, 400, 300, "cookie", 10, 12);
	const candidate = createFood(state, 210, 300, "cookie", 10, 12);
	state.players[player.id] = player;
	state.fishes[fish.id] = fish;
	state.foods[current.id] = current;
	state.foods[candidate.id] = candidate;
	fish.targetFoodId = current.id;

	const fishHash = new SpatialHash(100);
	fishHash.insert(fish.id, fish.x, fish.y);
	const foodHash = new SpatialHash(100);
	foodHash.insert(current.id, current.x, current.y);
	foodHash.insert(candidate.id, candidate.x, candidate.y);
	return { state, fish, current, candidate, fishHash, foodHash };
}

describe("fish food steering", () => {
	it("retains a similar food target instead of switching every tick", () => {
		const { state, fish, current, fishHash, foodHash } = setup();
		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 1);
		expect(fish.targetFoodId).toBe(current.id);
	});

	it("switches target only when the alternative is clearly better", () => {
		const { state, fish, candidate, fishHash, foodHash } = setup();
		candidate.exp = 30;
		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 1);
		expect(fish.targetFoodId).toBe(candidate.id);
	});

	it("steers through a turn without snapping velocity", () => {
		const { state, fish, candidate, fishHash, foodHash } = setup();
		fish.targetFoodId = candidate.id;
		fish.vx = 100;
		fish.vy = 0;
		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 1);
		const angle = Math.atan2(fish.vy, fish.vx);
		// Turn-rate capped: heading rotates toward left food, not a hard reverse.
		expect(Math.abs(angle)).toBeGreaterThan(0.02);
		expect(Math.abs(angle)).toBeLessThan(Math.PI / 2);
		expect(fish.vx).toBeGreaterThan(0);
	});

	it("does not interrupt a locked food target to chase prey", () => {
		const { state, fish, current, fishHash, foodHash } = setup();
		const preyPlayer = createPlayer("prey-player", "Prey");
		const prey = createFish(state, preyPlayer, 330, 300);
		prey.radius = 5;
		state.players[preyPlayer.id] = preyPlayer;
		state.fishes[prey.id] = prey;
		fishHash.insert(prey.id, prey.x, prey.y);

		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 0);
		expect(fish.aiState).toBe("FindFood");
		expect(fish.targetFoodId).toBe(current.id);
	});
});

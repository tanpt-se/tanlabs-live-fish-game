import { describe, expect, it } from "vitest";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createFish, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";

function setup() {
	const state = createEmptyState({ width: 800, height: 600 });
	const player = createPlayer("player", "Player");
	const fish = createFish(state, player, 300, 300);
	fish.vx = 100;
	state.players[player.id] = player;
	state.fishes[fish.id] = fish;
	const fishHash = new SpatialHash(100);
	fishHash.insert(fish.id, fish.x, fish.y);
	return { state, fish, fishHash, foodHash: new SpatialHash(100) };
}

describe("fish wander", () => {
	it("keeps its heading during normal wander ticks", () => {
		const { state, fish, fishHash, foodHash } = setup();
		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 0.5);
		expect(fish.vx).toBe(100);
		expect(fish.vy).toBe(0);
	});

	it("uses a bounded turn instead of choosing an unrelated direction", () => {
		const { state, fish, fishHash, foodHash } = setup();
		const values = [0, 1, 1];
		updateFishAi(
			state,
			fish,
			1 / 30,
			fishHash,
			foodHash,
			() => values.shift() ?? 1,
		);
		const angle = Math.atan2(fish.vy, fish.vx);
		expect(angle).toBeGreaterThan(0);
		expect(angle).toBeLessThan(0.7);
	});
});

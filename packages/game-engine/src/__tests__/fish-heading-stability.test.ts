import { describe, expect, it } from "vitest";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createFish, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";

describe("avoid heading stability", () => {
	it("does not flip vx sign every tick when threat is nearly vertical", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const player = createPlayer("fry", "Fry");
		const fish = createFish(state, player, 400, 300);
		fish.spawnTargetY = null;
		fish.radius = 12;
		fish.vx = 80;
		fish.vy = 10;

		const threatPlayer = createPlayer("threat", "Threat");
		// Nearly above the fish — tiny x wobble would hard-flip flee heading.
		const threat = createFish(state, threatPlayer, 400.5, 250);
		threat.spawnTargetY = null;
		threat.radius = 40;

		state.players[player.id] = player;
		state.players[threatPlayer.id] = threatPlayer;
		state.fishes[fish.id] = fish;
		state.fishes[threat.id] = threat;

		const foodHash = new SpatialHash(100);
		const dtSec = 1 / 30;
		let flips = 0;
		let prevSign = Math.sign(fish.vx) || 1;

		for (let i = 0; i < 20; i++) {
			threat.x = 400 + (i % 2 === 0 ? 1.5 : -1.5);
			threat.y = fish.y - 50;
			const fishHash = new SpatialHash(100);
			fishHash.insert(fish.id, fish.x, fish.y);
			fishHash.insert(threat.id, threat.x, threat.y);
			updateFishAi(state, fish, dtSec, fishHash, foodHash, () => 0.5);
			expect(fish.aiState).toBe("AvoidBigger");
			const sign = Math.sign(fish.vx) || prevSign;
			if (sign !== prevSign) flips += 1;
			prevSign = sign;
		}

		expect(flips).toBeLessThanOrEqual(1);
	});
});

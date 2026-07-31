import { describe, expect, it } from "vitest";
import { FISH_EDGE_INSET, fishHorizontalBounds } from "../constants";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createFish, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";

describe("fish wall slide", () => {
	it("slides along the wall instead of bouncing when fleeing into it", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const inset = Math.max(FISH_EDGE_INSET, 12);
		const bounds = fishHorizontalBounds(state.config.width, inset);
		const midY = state.config.height * 0.5;

		const player = createPlayer("player", "Player");
		const fish = createFish(state, player, bounds.minX, midY);
		fish.spawnTargetY = null;
		fish.radius = 12;
		fish.vx = -120;
		fish.vy = 0;

		const threatPlayer = createPlayer("threat-player", "Threat");
		const threat = createFish(state, threatPlayer, bounds.minX + 60, midY);
		threat.spawnTargetY = null;
		threat.radius = 40;

		state.players[player.id] = player;
		state.players[threatPlayer.id] = threatPlayer;
		state.fishes[fish.id] = fish;
		state.fishes[threat.id] = threat;

		const foodHash = new SpatialHash(100);
		const dtSec = 1 / 30;
		const startY = fish.y;

		for (let i = 0; i < 30; i++) {
			// Keep the threat beside the fish so flee stays pressed into the wall.
			threat.y = fish.y;
			const fishHash = new SpatialHash(100);
			fishHash.insert(fish.id, fish.x, fish.y);
			fishHash.insert(threat.id, threat.x, threat.y);
			updateFishAi(state, fish, dtSec, fishHash, foodHash, () => 0.5);
			expect(fish.aiState).toBe("AvoidBigger");
			expect(fish.x).toBe(bounds.minX);
		}

		expect(fish.y - startY).toBeGreaterThan(40);
	});
});

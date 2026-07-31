import { describe, expect, it } from "vitest";
import {
	FISH_EDGE_INSET,
	fishHorizontalBounds,
	speedFromRadius,
} from "../constants";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createFish, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";

describe("fish keep swimming", () => {
	it("does not stay parked at zero velocity on the wall while fleeing", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const inset = Math.max(FISH_EDGE_INSET, 12);
		const bounds = fishHorizontalBounds(state.config.width, inset);
		const midY = state.config.height * 0.5;

		const player = createPlayer("player", "Player");
		const fish = createFish(state, player, bounds.minX, midY);
		fish.spawnTargetY = null;
		fish.radius = 12;
		fish.vx = 0;
		fish.vy = 0;

		const threatPlayer = createPlayer("threat-player", "Threat");
		const threat = createFish(state, threatPlayer, bounds.minX + 50, midY);
		threat.spawnTargetY = null;
		threat.radius = 40;

		state.players[player.id] = player;
		state.players[threatPlayer.id] = threatPlayer;
		state.fishes[fish.id] = fish;
		state.fishes[threat.id] = threat;

		const foodHash = new SpatialHash(100);
		const dtSec = 1 / 30;
		const minSpeed = speedFromRadius(fish.radius) * 0.35;

		for (let i = 0; i < 45; i++) {
			threat.y = fish.y;
			threat.x = bounds.minX + 50;
			const fishHash = new SpatialHash(100);
			fishHash.insert(fish.id, fish.x, fish.y);
			fishHash.insert(threat.id, threat.x, threat.y);
			updateFishAi(state, fish, dtSec, fishHash, foodHash, () => 0.5);
			expect(Math.hypot(fish.vx, fish.vy)).toBeGreaterThanOrEqual(
				minSpeed - 1e-6,
			);
		}
	});

	it("nudges a mid-tank fish that somehow stopped", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const player = createPlayer("player", "Player");
		const fish = createFish(state, player, 400, 300);
		fish.spawnTargetY = null;
		fish.idleUntil = 0;
		fish.vx = 0;
		fish.vy = 0;

		state.players[player.id] = player;
		state.fishes[fish.id] = fish;

		const empty = new SpatialHash(100);
		empty.insert(fish.id, fish.x, fish.y);
		updateFishAi(state, fish, 1 / 30, empty, new SpatialHash(100), () => 0.5);

		expect(Math.hypot(fish.vx, fish.vy)).toBeGreaterThan(1);
	});
});

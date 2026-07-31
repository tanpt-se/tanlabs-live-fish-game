import { describe, expect, it } from "vitest";
import { SpatialHash } from "../spatial/spatial-hash";
import { createEmptyState, createFish, createPlayer } from "../state";
import { updateFishAi } from "../systems/ai";

describe("large fish avoid threshold", () => {
	it("does not flee a near-peer when self is large", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const player = createPlayer("big", "Big");
		const fish = createFish(state, player, 400, 300);
		fish.spawnTargetY = null;
		fish.radius = 60;
		fish.vx = 40;
		fish.vy = 0;

		const otherPlayer = createPlayer("peer", "Peer");
		const peer = createFish(state, otherPlayer, 450, 300);
		peer.spawnTargetY = null;
		peer.radius = 70; // only +10; margin for r60 is 21

		state.players[player.id] = player;
		state.players[otherPlayer.id] = otherPlayer;
		state.fishes[fish.id] = fish;
		state.fishes[peer.id] = peer;

		const fishHash = new SpatialHash(100);
		fishHash.insert(fish.id, fish.x, fish.y);
		fishHash.insert(peer.id, peer.x, peer.y);

		updateFishAi(
			state,
			fish,
			1 / 30,
			fishHash,
			new SpatialHash(100),
			() => 0.5,
		);
		expect(fish.aiState).not.toBe("AvoidBigger");
	});

	it("still flees a clearly bigger fish", () => {
		const state = createEmptyState({ width: 800, height: 600 });
		const player = createPlayer("mid", "Mid");
		const fish = createFish(state, player, 400, 300);
		fish.spawnTargetY = null;
		fish.radius = 60;
		fish.vx = 40;
		fish.vy = 0;

		const otherPlayer = createPlayer("apex", "Apex");
		const apex = createFish(state, otherPlayer, 450, 300);
		apex.spawnTargetY = null;
		apex.radius = 95;

		state.players[player.id] = player;
		state.players[otherPlayer.id] = otherPlayer;
		state.fishes[fish.id] = fish;
		state.fishes[apex.id] = apex;

		const fishHash = new SpatialHash(100);
		fishHash.insert(fish.id, fish.x, fish.y);
		fishHash.insert(apex.id, apex.x, apex.y);

		updateFishAi(
			state,
			fish,
			1 / 30,
			fishHash,
			new SpatialHash(100),
			() => 0.5,
		);
		expect(fish.aiState).toBe("AvoidBigger");
	});
});

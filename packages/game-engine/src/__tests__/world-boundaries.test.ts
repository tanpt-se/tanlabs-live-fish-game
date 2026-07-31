import type { GameState } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import {
	FISH_EDGE_INSET,
	fishHorizontalBounds,
	TURTLE_FIRST_SPAWN_DELAY_MS,
	TURTLE_SPAWN_INTERVAL_MAX_MS,
	TURTLE_SPAWN_INTERVAL_MIN_MS,
} from "../constants";
import { createEngine } from "../engine";
import { scheduleTurtleSpawn } from "../systems/turtle";

describe("world boundaries", () => {
	it("keeps swimming fish inside the visible safe area", () => {
		const engine = createEngine({
			world: { fishCount: 4, width: 600, height: 500 },
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		const state = engine.getState() as GameState;
		const fish = Object.values(state.fishes);
		const positions = [
			[1, 1],
			[599, 1],
			[1, 499],
			[599, 499],
		];

		for (let index = 0; index < fish.length; index++) {
			fish[index]!.x = positions[index]![0]!;
			fish[index]!.y = positions[index]![1]!;
			fish[index]!.spawnTargetY = null;
		}

		engine.dispatch({ type: "tick", dtMs: 33 });

		for (const current of Object.values(state.fishes)) {
			expect(current.x).toBeGreaterThanOrEqual(FISH_EDGE_INSET);
			expect(current.x).toBeLessThanOrEqual(
				state.config.width - FISH_EDGE_INSET,
			);
			expect(current.y).toBeGreaterThanOrEqual(FISH_EDGE_INSET);
			expect(current.y).toBeLessThanOrEqual(
				state.config.height - FISH_EDGE_INSET,
			);
		}
		engine.destroy();
	});

	it("keeps fish inside the full world width", () => {
		const engine = createEngine({ world: { fishCount: 2 } });
		engine.dispatch({ type: "seed", fishCount: 2 });
		const state = engine.getState() as GameState;
		const fish = Object.values(state.fishes);
		const bounds = fishHorizontalBounds(state.config.width, FISH_EDGE_INSET);
		expect(bounds.minX).toBe(FISH_EDGE_INSET);
		expect(bounds.maxX).toBe(state.config.width - FISH_EDGE_INSET);
		fish[0]!.x = 1;
		fish[1]!.x = state.config.width - 1;
		for (const current of fish) {
			current.y = state.config.height * 0.5;
			current.spawnTargetY = null;
		}

		engine.dispatch({ type: "tick", dtMs: 33 });

		for (const current of fish) {
			expect(current.x).toBeGreaterThanOrEqual(bounds.minX);
			expect(current.x).toBeLessThanOrEqual(bounds.maxX);
		}
		engine.destroy();
	});
});

describe("turtle schedule", () => {
	it("waits about five minutes before spawning", () => {
		const engine = createEngine();
		const state = engine.getState() as GameState;
		expect(state.turtleNextSpawnAtMs).toBe(TURTLE_FIRST_SPAWN_DELAY_MS);
		engine.dispatch({ type: "seed", fishCount: 4 });
		expect(state.turtleNextSpawnAtMs).toBe(TURTLE_FIRST_SPAWN_DELAY_MS);

		state.timeMs = 12_345;
		scheduleTurtleSpawn(state, () => 0);
		expect(state.turtleNextSpawnAtMs).toBe(
			state.timeMs + TURTLE_SPAWN_INTERVAL_MIN_MS,
		);

		scheduleTurtleSpawn(state, () => 1);
		expect(state.turtleNextSpawnAtMs).toBe(
			state.timeMs + TURTLE_SPAWN_INTERVAL_MAX_MS,
		);
		engine.destroy();
	});
});

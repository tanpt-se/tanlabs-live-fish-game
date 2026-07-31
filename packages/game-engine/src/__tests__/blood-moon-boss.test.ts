import type { GameState } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import { speedFromRadius } from "../constants";
import { createEngine } from "../engine";
import { SpatialHash } from "../spatial/spatial-hash";
import { updateFishAi } from "../systems/ai";
import { updateBloodMoonBoss } from "../systems/boss";
import { spawnTurtle } from "../systems/turtle";

describe("blood moon boss", () => {
	it("sweeps both directions and clears animals in its path", () => {
		const engine = createEngine({
			seed: 7,
			world: { fishCount: 4, width: 1_000, height: 600 },
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		engine.dispatch({ type: "admin", command: "bloodMoon" });
		const state = engine.getState() as GameState;
		const boss = state.boss!;
		const fish = Object.values(state.fishes);
		for (const current of fish) current.spawnTargetY = null;

		fish[0]!.x = 250;
		fish[0]!.y = boss.y;
		fish[1]!.x = 750;
		fish[1]!.y = boss.y;
		fish[2]!.x = 500;
		fish[2]!.y = boss.y;
		fish[3]!.x = 500;
		fish[3]!.y = boss.y > 300 ? 40 : 560;

		const turtle = spawnTurtle(state, () => 0);
		turtle.x = 500;
		turtle.y = boss.y;
		turtle.vx = 0;
		turtle.vy = 0;

		for (let tick = 0; tick < 160 && state.boss; tick++) {
			updateBloodMoonBoss(state, 0.033, () => 0.5);
		}

		expect(state.boss).toBeNull();
		expect(state.bloodMoonUntilMs).toBe(0);
		expect(fish.slice(0, 3).every((current) => !current.alive)).toBe(true);
		expect(fish[3]!.alive).toBe(true);
		expect(state.turtle).toBeNull();
		expect(
			state.eventLog.some((entry) =>
				entry.message.includes("finished two sweeps"),
			),
		).toBe(true);

		const survivor = fish[3]!;
		survivor.vx = 500;
		survivor.vy = 0;
		const beforeCruise = speedFromRadius(survivor.radius);
		const fishHash = new SpatialHash(100);
		fishHash.insert(survivor.id, survivor.x, survivor.y);
		updateFishAi(
			state,
			survivor,
			1 / 30,
			fishHash,
			new SpatialHash(100),
			() => 0.5,
		);
		// After blood moon, swim at normal cruise (turn-rate steer keeps magnitude).
		expect(Math.hypot(survivor.vx, survivor.vy)).toBeGreaterThan(
			beforeCruise * 0.9,
		);
		expect(Math.hypot(survivor.vx, survivor.vy)).toBeLessThanOrEqual(
			beforeCruise * 1.26,
		);
		engine.destroy();
	});
});

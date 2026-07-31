import { describe, expect, it } from "vitest";
import {
	evolutionFromLevel,
	levelFromExp,
	radiusFromLevel,
	speedFromRadius,
} from "../constants";
import { createEngine } from "../engine";
import { SpatialHash } from "../spatial/spatial-hash";
import {
	applyProgression,
	createEmptyState,
	createFish,
	createPlayer,
} from "../state";
import { crabGroundY, dampenFoodExp } from "../systems/food-catalog";

describe("level and evolution", () => {
	it("maps exp to level and evolution stages", () => {
		expect(levelFromExp(0)).toBe(1);
		expect(levelFromExp(79)).toBe(1);
		expect(levelFromExp(80)).toBe(2);
		expect(evolutionFromLevel(1)).toBe(0);
		expect(evolutionFromLevel(8)).toBe(1);
		expect(evolutionFromLevel(15)).toBe(2);
		expect(evolutionFromLevel(25)).toBe(3);
		expect(evolutionFromLevel(40)).toBe(4);
	});

	it("grows fish radius clearly with level", () => {
		const r1 = radiusFromLevel(1);
		const r8 = radiusFromLevel(8);
		const r25 = radiusFromLevel(25);
		const r50 = radiusFromLevel(50);
		expect(r1).toBeGreaterThan(10);
		expect(r8 - r1).toBeGreaterThan(12);
		expect(r25 - r8).toBeGreaterThan(25);
		expect(r50).toBeGreaterThan(r25);
		expect(r50).toBeLessThanOrEqual(120);
	});

	it("slows fish as they get bigger", () => {
		const s1 = speedFromRadius(radiusFromLevel(1));
		const s25 = speedFromRadius(radiusFromLevel(25));
		const s50 = speedFromRadius(radiusFromLevel(50));
		expect(s1).toBeGreaterThan(s25);
		expect(s25).toBeGreaterThan(s50);
		expect(s50).toBeGreaterThanOrEqual(50);
	});

	it("resets movement to the new level base when fish evolves", () => {
		const state = createEmptyState();
		const player = createPlayer("p0", "Player");
		const fish = createFish(state, player, 100, 100, 7, 559);
		fish.vx = 120;
		fish.vy = -60;
		fish.aiState = "FindFood";
		fish.targetFoodId = "food-1";
		fish.targetFishId = "fish-2";

		const progress = applyProgression(fish, 1);

		expect(progress.evolved).toBe(true);
		expect(fish.level).toBe(8);
		expect(fish.radius).toBe(radiusFromLevel(8));
		expect(fish.vx).toBe(0);
		expect(fish.vy).toBe(0);
		expect(fish.spawnTargetY).toBeNull();
		expect(fish.aiState).toBe("Idle");
		expect(fish.targetFoodId).toBeNull();
		expect(fish.targetFishId).toBeNull();
	});
});

describe("SpatialHash", () => {
	it("returns nearby ids", () => {
		const hash = new SpatialHash(50);
		hash.insert("a", 10, 10);
		hash.insert("b", 60, 10);
		hash.insert("c", 400, 400);
		expect(hash.query(10, 10, 40)).toContain("a");
		expect(hash.query(10, 10, 60)).toEqual(expect.arrayContaining(["a", "b"]));
		expect(hash.query(10, 10, 40)).not.toContain("c");
	});
});

describe("createEngine", () => {
	it("keeps entity allocators isolated across engine instances", () => {
		const first = createEngine({
			world: { fishCount: 4, maxFood: 40 },
		});
		first.dispatch({ type: "seed", fishCount: 4 });
		const before = Object.keys(first.getState().foods).length;
		createEngine();
		first.dispatch({ type: "spawnFood", count: 8 });
		expect(Object.keys(first.getState().foods)).toHaveLength(before + 8);
		first.destroy();
	});

	it("continues allocating unique ids after restoring state", () => {
		const original = createEngine({ world: { fishCount: 4, maxFood: 40 } });
		original.dispatch({ type: "seed", fishCount: 4 });
		const saved = structuredClone(original.getState());
		const restored = createEngine({ initialState: saved });
		const existing = new Set(Object.keys(restored.getState().foods));
		restored.dispatch({ type: "spawnFood", count: 3 });
		const added = Object.keys(restored.getState().foods).filter(
			(id) => !existing.has(id),
		);
		expect(added).toHaveLength(3);
		original.destroy();
		restored.destroy();
	});

	it("widens legacy 16:9 state and preserves horizontal placement", () => {
		const saved = createEmptyState({ width: 1920, height: 1080 });
		const player = createPlayer("legacy", "Legacy");
		const fish = createFish(saved, player, 960, 540);
		saved.players[player.id] = player;
		saved.fishes[fish.id] = fish;
		const restored = createEngine({ initialState: saved });
		expect(restored.getState().config.width).toBe(2520);
		expect(restored.getState().fishes[fish.id]?.x).toBe(1260);
		restored.destroy();
	});

	it("seeds one food per alive fish", () => {
		const engine = createEngine({
			world: { fishCount: 10, maxFood: 80 },
			players: Array.from({ length: 10 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 10 });
		const state = engine.getState();
		expect(Object.keys(state.fishes)).toHaveLength(10);
		expect(state.fishAlive).toBe(10);
		expect(state.foodAlive).toBe(10);
		engine.destroy();
	});

	it("refills food to match the alive fish count", () => {
		const engine = createEngine({
			seed: 3,
			world: { fishCount: 10, maxFood: 80 },
		});
		engine.dispatch({ type: "seed", fishCount: 10 });
		expect(engine.getState().foodAlive).toBe(10);

		// Wipe food — next tick should refill to 5.
		for (const food of Object.values(engine.getState().foods)) {
			food.alive = false;
		}
		engine.dispatch({ type: "tick", dtMs: 33 });
		expect(engine.getState().foodAlive).toBe(10);
		engine.destroy();
	});

	it("spawns food across multiple exp/size tiers", () => {
		const engine = createEngine({
			seed: 11,
			world: { fishCount: 40, maxFood: 80 },
		});
		engine.dispatch({ type: "seed", fishCount: 40 });
		const foods = Object.values(engine.getState().foods).filter((f) => f.alive);
		expect(foods.length).toBe(40);
		const kinds = new Set(foods.map((f) => f.kind));
		expect(kinds.size).toBeGreaterThan(1);
		const exps = foods.map((f) => f.exp);
		expect(Math.max(...exps)).toBeGreaterThan(Math.min(...exps));
		const radii = foods.map((f) => f.radius);
		expect(Math.max(...radii)).toBeGreaterThan(Math.min(...radii));
		engine.destroy();
	});

	it("dampens food exp for higher-level fish", () => {
		expect(dampenFoodExp(100, 1)).toBe(100);
		expect(dampenFoodExp(100, 11)).toBeLessThan(100);
		expect(dampenFoodExp(100, 26)).toBeLessThan(dampenFoodExp(100, 11));
	});

	it("adds players from admin controls", () => {
		const engine = createEngine({
			world: { fishCount: 10 },
			players: Array.from({ length: 10 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 10 });
		engine.dispatch({
			type: "admin",
			command: "addPlayer",
			payload: { username: "NeoFish" },
		});
		engine.dispatch({
			type: "admin",
			command: "addPlayers",
			payload: { count: 3 },
		});
		const state = engine.getState();
		expect(Object.keys(state.players).length).toBeGreaterThanOrEqual(14);
		const neo = Object.values(state.players).find(
			(p) => p.username === "NeoFish",
		);
		expect(neo).toBeTruthy();
		expect(neo!.level).toBe(1);
		expect(neo!.exp).toBe(0);
		expect(neo!.fishId).not.toBeNull();
		expect(state.fishes[neo!.fishId!]?.alive).toBe(true);
		const addedViewers = Object.values(state.players).filter((player) =>
			player.username.startsWith("Viewer"),
		);
		expect(addedViewers).toHaveLength(3);
		expect(
			addedViewers.every(
				(player) => player.fishId && state.fishes[player.fishId]?.alive,
			),
		).toBe(true);

		engine.dispatch({
			type: "comment",
			playerId: neo!.id,
			username: neo!.username,
			text: "hi tank",
		});
		const spawned = engine.getState().players[neo!.id]!;
		const neoFish = spawned.fishId
			? engine.getState().fishes[spawned.fishId]
			: undefined;
		expect(neoFish?.alive).toBe(true);
		expect(neoFish?.level).toBe(1);
		expect(neoFish?.evolutionStage).toBe(0);
		expect(neoFish?.radius).toBeLessThanOrEqual(12);
		expect(neoFish?.commentText).toBe("hi tank");
		engine.destroy();
	});

	it("runs AI ticks and updates leaderboard", () => {
		const engine = createEngine({
			seed: 7,
			world: { fishCount: 40, foodSpawnIntervalMs: 200, foodSpawnBatch: 6 },
		});
		engine.dispatch({ type: "seed", fishCount: 40 });
		for (let i = 0; i < 90; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
		}
		const state = engine.getState();
		expect(state.leaderboard.length).toBeGreaterThan(0);
		expect(state.timeMs).toBeGreaterThan(0);
		const moved = Object.values(state.fishes).some(
			(f) => f.alive && (f.vx !== 0 || f.vy !== 0 || f.aiState !== "Idle"),
		);
		expect(moved).toBe(true);
		engine.destroy();
	});

	it("supports join and spawnFood events", () => {
		const engine = createEngine({ world: { fishCount: 10 } });
		engine.dispatch({ type: "seed", fishCount: 10 });
		engine.dispatch({ type: "join", playerId: "hero", username: "Hero" });
		engine.dispatch({ type: "spawnFood", count: 5 });
		const state = engine.getState();
		expect(state.players.hero?.username).toBe("Hero");
		expect(state.players.hero?.fishId).toBeNull();
		expect(state.foodAlive).toBeGreaterThan(0);
		engine.destroy();
	});

	it("clears listeners on destroy", () => {
		const engine = createEngine({ world: { fishCount: 5 } });
		let calls = 0;
		engine.subscribe(() => {
			calls++;
		});
		engine.dispatch({ type: "seed", fishCount: 5 });
		const before = calls;
		engine.destroy();
		engine.dispatch({ type: "tick", dtMs: 16 });
		expect(calls).toBe(before);
	});

	it("levels up fish after eating food via ticks", () => {
		const engine = createEngine({
			seed: 99,
			world: {
				fishCount: 8,
				maxFood: 80,
				foodSpawnIntervalMs: 100,
				foodSpawnBatch: 10,
				width: 400,
				height: 400,
			},
		});
		engine.dispatch({ type: "seed", fishCount: 8 });
		engine.dispatch({ type: "spawnFood", count: 40 });
		for (let i = 0; i < 400; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
		}
		const leveled = Object.values(engine.getState().fishes).some(
			(f) => f.exp > 0 || f.level > 1 || f.kills > 0,
		);
		expect(leveled).toBe(true);
		engine.destroy();
	});

	it("keeps fish moving during random wander instead of damping to a stop", () => {
		const engine = createEngine({
			seed: 3,
			world: {
				fishCount: 20,
				width: 800,
				height: 600,
				foodSpawnIntervalMs: 99999,
			},
		});
		engine.dispatch({ type: "seed", fishCount: 20 });
		for (const food of Object.values(engine.getState().foods)) {
			food.alive = false;
		}
		// Equal size so predation does not empty the tank mid-test.
		for (const fish of Object.values(engine.getState().fishes)) {
			fish.level = 1;
			fish.exp = 0;
			fish.evolutionStage = 0;
			fish.radius = radiusFromLevel(1);
		}
		for (let i = 0; i < 60; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
		}
		const moving = Object.values(engine.getState().fishes).filter(
			(f) => f.alive && Math.hypot(f.vx, f.vy) > 5,
		);
		expect(moving.length).toBeGreaterThan(5);
		engine.destroy();
	});

	it("pulls a fish through the turtle mouth cone and eats it", () => {
		const engine = createEngine({
			seed: 9,
			world: {
				fishCount: 8,
				width: 1200,
				height: 600,
				foodSpawnIntervalMs: 99999,
				respawnDelayMs: 60_000,
			},
		});
		engine.dispatch({ type: "seed", fishCount: 8 });
		const state = engine.getState();
		for (const food of Object.values(state.foods)) food.alive = false;

		const prey = Object.values(state.fishes)[0]!;
		prey.level = 5;
		prey.evolutionStage = 0;
		prey.radius = 12;
		prey.alive = true;
		prey.x = 650;
		prey.y = 360;
		prey.vx = 0;
		prey.vy = 0;
		prey.spawnTargetY = null;

		for (const fish of Object.values(state.fishes)) {
			if (fish.id === prey.id) continue;
			fish.alive = false;
		}

		const mutable = state as {
			turtleNextSpawnAtMs: number;
			turtle: typeof state.turtle;
		};
		mutable.turtleNextSpawnAtMs = Number.MAX_SAFE_INTEGER;
		mutable.turtle = {
			id: "turtle-test",
			x: 100,
			y: 300,
			vx: 110,
			vy: 0,
			radius: 220,
			alive: true,
			eatMinRadius: 8,
			eaten: 0,
		};

		const mouthBefore = mutable.turtle.x + mutable.turtle.radius * 1.05;
		const distanceBefore = Math.hypot(
			prey.x - mouthBefore,
			prey.y - mutable.turtle.y,
		);
		engine.dispatch({ type: "tick", dtMs: 33 });
		const turtleAfter = engine.getState().turtle!;
		const mouthAfter = turtleAfter.x + turtleAfter.radius * 1.05;
		const distanceAfter = Math.hypot(
			prey.x - mouthAfter,
			prey.y - turtleAfter.y,
		);
		expect(distanceAfter).toBeLessThan(distanceBefore);
		const foodIdsBeforeEat = new Set(Object.keys(engine.getState().foods));

		for (let i = 0; i < 200; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
			if (!prey.alive) break;
		}

		expect(prey.alive).toBe(false);
		expect(engine.getState().turtle?.eaten ?? 0).toBeGreaterThan(0);
		const droppedFood = Object.values(engine.getState().foods).filter(
			(food) => food.alive && !foodIdsBeforeEat.has(food.id),
		);
		expect(droppedFood).toHaveLength(1);
		expect(droppedFood[0]?.kind).toBe("crab");
		const droppedCrab = droppedFood[0]!;
		expect([
			droppedCrab.radius,
			state.config.width - droppedCrab.radius,
		]).toContain(droppedCrab.x);
		expect(droppedCrab.y).toBe(
			crabGroundY(state.config.height, droppedCrab.radius),
		);
		expect(droppedCrab.vx).not.toBe(0);
		engine.destroy();
	});

	it("locks one suction target and leaves fish alive after a turtle pass", () => {
		const engine = createEngine({
			seed: 10,
			world: {
				fishCount: 8,
				width: 1200,
				height: 600,
				foodSpawnIntervalMs: 99999,
			},
		});
		engine.dispatch({ type: "seed", fishCount: 8 });
		const state = engine.getState();
		for (const food of Object.values(state.foods)) food.alive = false;
		for (const fish of Object.values(state.fishes)) {
			fish.level = 1;
			fish.evolutionStage = 0;
			fish.radius = 12;
			fish.alive = true;
			fish.x = 340;
			fish.y = 300;
			fish.vx = 0;
			fish.vy = 0;
			fish.spawnTargetY = null;
		}

		state.turtleNextSpawnAtMs = Number.MAX_SAFE_INTEGER;
		state.turtle = {
			id: "turtle-group-test",
			x: 100,
			y: 300,
			vx: 1,
			vy: 0,
			radius: 220,
			alive: true,
			eatMinRadius: 8,
			eaten: 0,
		};

		engine.dispatch({ type: "tick", dtMs: 33 });
		expect(
			Object.values(state.fishes).filter((fish) => !fish.alive),
		).toHaveLength(1);

		for (let i = 0; i < 10; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
		}
		expect(state.turtle?.eaten).toBe(3);
		expect(
			Object.values(state.fishes).filter((fish) => fish.alive),
		).toHaveLength(5);
		engine.destroy();
	});

	it("drops sized fishing hooks that can catch matching fish", () => {
		const engine = createEngine({
			world: { fishCount: 6, width: 600, height: 500 },
			players: Array.from({ length: 6 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 6 });
		const state = engine.getState();
		const prey = Object.values(state.fishes)[0]!;
		prey.x = 300;
		prey.y = 250;
		prey.vx = 0;
		prey.vy = 0;
		prey.radius = 14;
		prey.level = 2;

		engine.dispatch({
			type: "admin",
			command: "dropHook",
			payload: { size: "small", username: "Angler" },
		});
		const afterHook = engine.getState();
		expect(afterHook.cameraFocus).toBeNull();
		const hook = Object.values(afterHook.hooks)[0]!;
		expect(hook.size).toBe("small");
		hook.x = prey.x;
		hook.y = prey.y;
		hook.phase = "waiting";
		hook.targetY = prey.y;

		for (let i = 0; i < 90; i++) {
			prey.x = hook.x;
			prey.y = hook.y;
			engine.dispatch({ type: "tick", dtMs: 33 });
			if (!prey.alive) break;
		}
		expect(prey.alive).toBe(false);
		engine.destroy();
	});

	it("uses a substantially larger capture net for Hook L", () => {
		const engine = createEngine({
			world: { fishCount: 4, width: 600, height: 500 },
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		engine.dispatch({
			type: "admin",
			command: "dropHook",
			payload: { size: "large", username: "Netter" },
		});
		const hook = Object.values(engine.getState().hooks)[0]!;
		expect(hook.size).toBe("large");
		expect(hook.radius).toBe(78);
		expect(hook.radius).toBeGreaterThan(hook.maxFishRadius / 2);
		engine.destroy();
	});

	it("keeps active Hook L nets from overlapping", () => {
		const engine = createEngine({
			seed: 41,
			world: { fishCount: 4, width: 1200, height: 600 },
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		for (let i = 0; i < 10; i++) {
			engine.dispatch({
				type: "admin",
				command: "dropHook",
				payload: { size: "large", username: `Netter${i}` },
			});
		}
		const hooks = Object.values(engine.getState().hooks);
		expect(hooks.length).toBeGreaterThan(1);
		for (let i = 0; i < hooks.length; i++) {
			for (let j = i + 1; j < hooks.length; j++) {
				expect(Math.abs(hooks[i]!.x - hooks[j]!.x)).toBeGreaterThanOrEqual(272);
			}
		}
		engine.destroy();
	});

	it("reels an expired empty hook back before removing it", () => {
		const engine = createEngine({
			world: { fishCount: 4, width: 600, height: 500 },
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		engine.dispatch({
			type: "admin",
			command: "dropHook",
			payload: { size: "small", username: "Angler" },
		});
		const hook = Object.values(engine.getState().hooks)[0]!;
		hook.y = 200;
		hook.phase = "waiting";
		hook.vy = 0;
		hook.waitUntilMs = 0;

		engine.dispatch({ type: "tick", dtMs: 33 });
		expect(hook.phase).toBe("reeling");
		expect(engine.getState().hooks[hook.id]).toBe(hook);

		for (let i = 0; i < 60 && hook.phase !== "departing"; i++) {
			engine.dispatch({ type: "tick", dtMs: 33 });
		}
		expect(hook.phase).toBe("departing");
		expect(hook.y).toBe(-20);
		expect(engine.getState().hooks[hook.id]).toBe(hook);

		engine.dispatch({ type: "tick", dtMs: 300 });
		expect(engine.getState().hooks[hook.id]).toBeUndefined();
		engine.destroy();
	});

	it("zoomFish focuses a fish without dropping a fishing hook", () => {
		const engine = createEngine({
			world: { fishCount: 4, width: 600, height: 500 },
			players: Array.from({ length: 4 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		engine.dispatch({
			type: "admin",
			command: "zoomFish",
		});
		const state = engine.getState();
		expect(Object.keys(state.hooks)).toHaveLength(0);
		expect(state.cameraFocus?.fishId).toBeTruthy();
		expect(state.fishes[state.cameraFocus!.fishId]?.alive).toBe(true);
		engine.destroy();
	});

	it("respawns a dead fish after the configured delay or an earlier comment", () => {
		const engine = createEngine({
			world: { fishCount: 4, respawnDelayMs: 3_000 },
			players: Array.from({ length: 4 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		const state = engine.getState();
		const fish = Object.values(state.fishes)[0]!;
		const playerId = fish.playerId;
		const player = state.players[playerId]!;

		fish.level = 25;
		fish.exp = 1_920;
		fish.evolutionStage = 3;
		fish.radius = radiusFromLevel(25);
		fish.vx = 140;
		fish.vy = -80;
		fish.aiState = "FindFood";
		fish.targetFoodId = "food-target";
		fish.targetFishId = "fish-target";
		fish.alive = false;
		fish.respawnAt = state.timeMs + state.config.respawnDelayMs;

		engine.dispatch({ type: "tick", dtMs: 2_999 });
		expect(engine.getState().fishes[fish.id]?.alive).toBe(false);
		engine.dispatch({ type: "tick", dtMs: 1 });
		expect(engine.getState().fishes[fish.id]?.alive).toBe(true);
		expect(engine.getState().fishes[fish.id]?.respawnAt).toBeNull();
		expect(fish.level).toBe(1);
		expect(fish.exp).toBe(0);
		expect(fish.evolutionStage).toBe(0);
		expect(fish.radius).toBe(radiusFromLevel(1));
		expect(fish.y).toBeLessThan(0);
		expect(fish.vy).toBeGreaterThan(0);
		expect(fish.spawnTargetY).toBeGreaterThan(0);
		expect(fish.aiState).toBe("Idle");
		expect(fish.targetFoodId).toBeNull();
		expect(fish.targetFishId).toBeNull();
		expect(player.level).toBe(1);
		expect(player.exp).toBe(0);
		expect(engine.getState().fishes[fish.id]?.shieldUntilMs).toBe(
			state.timeMs + 5_000,
		);

		fish.alive = false;
		fish.shieldUntilMs = 0;
		fish.respawnAt = state.timeMs + state.config.respawnDelayMs;
		engine.dispatch({
			type: "comment",
			playerId,
			username: fish.username,
			text: "back!",
		});
		const after = engine.getState();
		expect(after.fishes[fish.id]?.alive).toBe(true);
		expect(after.fishes[fish.id]?.commentText).toBe("back!");
		expect(after.fishes[fish.id]!.commentUntilMs).toBeGreaterThan(after.timeMs);
		expect(after.fishes[fish.id]?.shieldUntilMs).toBe(after.timeMs + 5_000);
		engine.destroy();
	});

	it("lets admin grant a ten-second gift shield to a living fish", () => {
		const engine = createEngine({
			world: { fishCount: 1 },
			players: [{ id: "p0", username: "User0" }],
		});
		engine.dispatch({ type: "seed", fishCount: 1 });
		const state = engine.getState();
		const fish = Object.values(state.fishes)[0]!;

		engine.dispatch({
			type: "admin",
			command: "buyShield",
			payload: { playerId: fish.playerId },
		});

		expect(fish.shieldUntilMs).toBe(state.timeMs + 10_000);
		engine.destroy();
	});

	it("blocks a banned player and allows admin spawn after the ban expires", () => {
		let now = 1_000_000;
		const engine = createEngine({
			now: () => now,
			world: { fishCount: 4 },
			players: Array.from({ length: 4 }, (_, i) => ({
				id: `p${i}`,
				username: `User${i}`,
			})),
		});
		engine.dispatch({ type: "seed", fishCount: 4 });
		const player = engine.getState().players.p0!;
		const fish = engine.getState().fishes[player.fishId!]!;
		const expBefore = player.exp;

		engine.dispatch({
			type: "admin",
			command: "banPlayer",
			payload: { playerId: player.id, durationMinutes: 3 },
		});
		expect(player.bannedUntilMs).toBe(now + 180_000);
		expect(fish.alive).toBe(false);
		engine.dispatch({ type: "tick", dtMs: 3_001 });
		expect(fish.alive).toBe(false);

		engine.dispatch({
			type: "comment",
			playerId: player.id,
			username: player.username,
			text: "let me in",
		});
		engine.dispatch({
			type: "admin",
			command: "spawnPlayer",
			payload: { playerId: player.id },
		});
		expect(fish.alive).toBe(false);
		expect(player.exp).toBe(expBefore);

		now += 180_001;
		engine.dispatch({
			type: "admin",
			command: "spawnPlayer",
			payload: { playerId: player.id },
		});
		expect(fish.alive).toBe(true);
		engine.destroy();
	});

	it("lets admin spawn a room player who has no fish", () => {
		const engine = createEngine({ world: { fishCount: 4 } });
		engine.dispatch({ type: "seed", fishCount: 4 });
		engine.dispatch({
			type: "join",
			playerId: "waiting-viewer",
			username: "WaitingViewer",
		});
		const player = engine.getState().players["waiting-viewer"]!;
		expect(player.fishId).toBeNull();

		engine.dispatch({
			type: "admin",
			command: "spawnPlayer",
			payload: { playerId: player.id },
		});
		expect(player.fishId).toBeTruthy();
		expect(engine.getState().fishes[player.fishId!]?.alive).toBe(true);
		engine.destroy();
	});
});

import { describe, expect, it } from "vitest";
import { speedFromRadius } from "../constants";
import { SpatialHash } from "../spatial/spatial-hash";
import {
	createEmptyState,
	createFish,
	createFood,
	createPlayer,
	grantFishShield,
} from "../state";
import { updateFishAi } from "../systems/ai";
import { updateBloodMoonBoss } from "../systems/boss";
import {
	FOOD_CATALOG,
	pickFoodTemplate,
	SHIELD_FOOD_KIND,
} from "../systems/food-catalog";
import { dropFishingHook, updateFishingHooks } from "../systems/hooks";
import { updateTurtle } from "../systems/turtle";

function setupFish() {
	const state = createEmptyState({ width: 1_000, height: 600 });
	const player = createPlayer("player", "Player");
	const fish = createFish(state, player, 500, 300);
	player.fishId = fish.id;
	state.players[player.id] = player;
	state.fishes[fish.id] = fish;
	return { state, fish };
}

describe("shield food", () => {
	it("defines movement, experience and effects for every food", () => {
		for (const food of FOOD_CATALOG) {
			expect(food.exp).toBeGreaterThan(0);
			expect(food.radius).toBeGreaterThan(0);
			expect(food.motion.drift).toBeGreaterThan(0);
			expect(food.motion.sink).toBeGreaterThan(0);
			expect(food.motion.wobble).toBeGreaterThan(0);
			expect(food.effect.durationMs).toBeGreaterThanOrEqual(0);
		}
		expect(new Set(FOOD_CATALOG.map((food) => food.motion.sink)).size).toBe(
			FOOD_CATALOG.length,
		);
	});

	it("drops at an independent three percent probability", () => {
		expect(pickFoodTemplate(FOOD_CATALOG, () => 0.029).kind).toBe(
			SHIELD_FOOD_KIND,
		);
		const values = [0.03, 0];
		expect(
			pickFoodTemplate(FOOD_CATALOG, () => values.shift() ?? 0).kind,
		).not.toBe(SHIELD_FOOD_KIND);
	});

	it("grants five seconds of protection when eaten", () => {
		const { state, fish } = setupFish();
		const template = FOOD_CATALOG.find(
			(food) => food.kind === SHIELD_FOOD_KIND,
		)!;
		const shield = createFood(
			state,
			fish.x,
			fish.y,
			template.kind,
			template.exp,
			template.radius,
			undefined,
			{
				driftSpeed: template.motion.drift,
				sinkSpeed: template.motion.sink,
				wobble: template.motion.wobble,
				effectKind: template.effect.kind,
				effectDurationMs: template.effect.durationMs,
			},
		);
		state.foods[shield.id] = shield;
		const fishHash = new SpatialHash(100);
		fishHash.insert(fish.id, fish.x, fish.y);
		const foodHash = new SpatialHash(100);
		foodHash.insert(shield.id, shield.x, shield.y);

		updateFishAi(state, fish, 1 / 30, fishHash, foodHash, () => 1);
		expect(fish.shieldUntilMs).toBe(5_000);
		expect(shield.alive).toBe(false);
	});

	it("blocks predator, hook, turtle and boss attacks", () => {
		const { state, fish } = setupFish();
		grantFishShield(state, fish);

		const predatorPlayer = createPlayer("predator", "Predator");
		const predator = createFish(state, predatorPlayer, 510, 300);
		predator.radius = fish.radius + 20;
		state.players[predatorPlayer.id] = predatorPlayer;
		state.fishes[predator.id] = predator;
		const fishHash = new SpatialHash(100);
		fishHash.insert(fish.id, fish.x, fish.y);
		fishHash.insert(predator.id, predator.x, predator.y);
		updateFishAi(
			state,
			predator,
			1 / 30,
			fishHash,
			new SpatialHash(100),
			() => 0,
		);
		predator.alive = false;

		const hook = dropFishingHook(
			state,
			"large",
			"host",
			"Host",
			"Gift",
			() => 0.5,
		);
		hook.x = fish.x;
		hook.y = fish.y;
		hook.targetY = fish.y;
		hook.phase = "waiting";
		hook.waitUntilMs = state.timeMs + 1_000;
		updateFishingHooks(state, 1 / 30);

		state.turtle = {
			id: "turtle",
			x: fish.x - 220 * 1.05,
			y: fish.y,
			vx: 0,
			vy: 0,
			radius: 220,
			alive: true,
			eatMinRadius: 8,
			eaten: 0,
		};
		updateTurtle(state, 1 / 30, () => 0.5);
		expect(state.turtle?.eaten).toBe(0);

		state.boss = {
			id: "boss",
			name: "Boss",
			x: fish.x - 20,
			y: fish.y,
			vx: 1_100,
			radius: 160,
			sweepsCompleted: 0,
			hp: 2,
			maxHp: 2,
			alive: true,
		};
		updateBloodMoonBoss(state, 1 / 30, () => 0.5);

		expect(fish.alive).toBe(true);
		expect(hook.caughtFishId).toBeNull();
	});

	it("halves self-propelled speed during blood moon", () => {
		const { state, fish } = setupFish();
		state.bloodMoonUntilMs = 20_000;
		fish.vx = 500;
		const fishHash = new SpatialHash(100);
		fishHash.insert(fish.id, fish.x, fish.y);

		updateFishAi(
			state,
			fish,
			1 / 30,
			fishHash,
			new SpatialHash(100),
			() => 0.5,
		);
		expect(Math.hypot(fish.vx, fish.vy)).toBeCloseTo(
			speedFromRadius(fish.radius) * 0.5,
		);
	});
});

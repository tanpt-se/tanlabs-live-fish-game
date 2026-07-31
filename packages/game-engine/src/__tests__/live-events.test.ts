import { describe, expect, it } from "vitest";
import { createEngine } from "../engine";

describe("phase 2 live events", () => {
	it("handles gift like follow comment share and admin controls", () => {
		const engine = createEngine({ world: { fishCount: 10 } });
		engine.dispatch({ type: "seed", fishCount: 10 });

		const giftedFish = Object.values(engine.getState().fishes)[0]!;
		engine.dispatch({
			type: "gift",
			playerId: giftedFish.playerId,
			username: giftedFish.username,
			giftId: "rose",
			giftName: "Rose",
			exp: 20,
		});
		engine.dispatch({
			type: "like",
			playerId: "anna",
			username: "Anna",
			count: 5,
		});
		engine.dispatch({ type: "follow", playerId: "bob", username: "Bob" });
		engine.dispatch({
			type: "comment",
			playerId: "bob",
			username: "Bob",
			text: "hi",
		});
		engine.dispatch({ type: "share", playerId: "bob", username: "Bob" });
		engine.dispatch({ type: "admin", command: "foodRain" });
		engine.dispatch({ type: "admin", command: "spawnTurtle" });
		engine.dispatch({ type: "admin", command: "bloodMoon" });
		engine.dispatch({ type: "admin", command: "pause" });

		const state = engine.getState();
		expect(giftedFish.shieldUntilMs).toBe(10_000);
		expect(state.turtle?.alive).toBe(true);
		expect(state.paused).toBe(true);
		expect(state.bloodMoonUntilMs).toBeGreaterThan(0);
		expect(state.eventLog.length).toBeGreaterThan(5);
		expect(state.foodAlive).toBeGreaterThan(10);

		engine.dispatch({ type: "tick", dtMs: 33 });
		expect(engine.getState().timeMs).toBe(0);

		engine.dispatch({ type: "admin", command: "resume" });
		engine.dispatch({ type: "tick", dtMs: 33 });
		expect(engine.getState().timeMs).toBe(33);
		engine.destroy();
	});
});

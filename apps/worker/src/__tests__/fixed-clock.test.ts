import { describe, expect, it } from "vitest";
import { advanceFixedClock } from "../fixed-clock";

describe("fixed simulation clock", () => {
	it("converts a 200ms alarm interval into fixed 30Hz steps", () => {
		const clock = { lastWallAt: 1000, accumulatorMs: 0 };
		expect(advanceFixedClock(clock, 1200, 1000 / 30, 250)).toBe(6);
		expect(clock.accumulatorMs).toBeCloseTo(0);
	});

	it("caps catch-up work after a long suspension", () => {
		const clock = { lastWallAt: 1000, accumulatorMs: 0 };
		expect(advanceFixedClock(clock, 10_000, 1000 / 30, 250)).toBe(7);
		expect(clock.accumulatorMs).toBeLessThan(1000 / 30);
	});

	it("ignores clocks moving backwards", () => {
		const clock = { lastWallAt: 1000, accumulatorMs: 10 };
		expect(advanceFixedClock(clock, 900, 1000 / 30, 250)).toBe(0);
		expect(clock.accumulatorMs).toBe(10);
	});
});

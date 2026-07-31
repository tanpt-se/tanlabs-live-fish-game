import { describe, expect, it } from "vitest";
import { fishOrientationFromVelocity } from "./orientation";

describe("fishOrientationFromVelocity", () => {
	it("faces left by flipping instead of rotating upside down", () => {
		const pose = fishOrientationFromVelocity(-120, 0, 1, 40, 0.75, 0.38);
		expect(pose.facing).toBe(-1);
		expect(pose.pitch).toBeCloseTo(0);
	});

	it("keeps vertical swimming within the upright pitch limit", () => {
		for (const facing of [-1, 1] as const) {
			for (const vy of [-300, 300]) {
				const pose = fishOrientationFromVelocity(
					0,
					vy,
					facing,
					40,
					0.75,
					0.38,
				);
				expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(0.38);
				expect(pose.facing).toBe(facing);
			}
		}
	});

	it("uses horizontal hysteresis to prevent rapid direction flicker", () => {
		expect(fishOrientationFromVelocity(-20, 0, 1, 40, 0.75, 0.38).facing).toBe(
			1,
		);
		expect(fishOrientationFromVelocity(-50, 0, 1, 40, 0.75, 0.38).facing).toBe(
			-1,
		);
	});

	it("keeps facing while movement is mostly vertical", () => {
		expect(
			fishOrientationFromVelocity(-30, 100, 1, 40, 0.75, 0.38).facing,
		).toBe(1);
	});

	it("never keeps facing against horizontal swim (no backwards drift)", () => {
		const dwell = { sinceFlipMs: 50, dwellMs: 250, forceMul: 2 };
		// Mid-strength opposite vx would formerly stay facing forward during dwell.
		expect(
			fishOrientationFromVelocity(-50, 0, 1, 40, 0.75, 0.38, dwell).facing,
		).toBe(-1);
		expect(
			fishOrientationFromVelocity(50, 0, -1, 40, 0.75, 0.38, dwell).facing,
		).toBe(1);
	});

	it("still requires strong |vx| to force-flip when not swimming backwards", () => {
		// Mostly vertical: horizontal intent fails — facing held.
		const dwell = { sinceFlipMs: 50, dwellMs: 250, forceMul: 2 };
		expect(
			fishOrientationFromVelocity(-30, 100, 1, 40, 0.75, 0.38, dwell).facing,
		).toBe(1);
	});

	it("allows facing flip after dwell window", () => {
		const dwell = { sinceFlipMs: 300, dwellMs: 250, forceMul: 2 };
		expect(
			fishOrientationFromVelocity(-50, 0, 1, 40, 0.75, 0.38, dwell).facing,
		).toBe(-1);
	});
});

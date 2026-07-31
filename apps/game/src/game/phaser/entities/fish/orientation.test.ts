import { describe, expect, it } from "vitest";
import { fishOrientationFromVelocity } from "./orientation";

describe("fishOrientationFromVelocity", () => {
	it("faces left by flipping instead of rotating upside down", () => {
		const pose = fishOrientationFromVelocity(-120, 0, 1, 5, 0.45, 0.38);
		expect(pose.facing).toBe(-1);
		expect(pose.pitch).toBeCloseTo(0);
	});

	it("keeps vertical swimming within the upright pitch limit", () => {
		for (const facing of [-1, 1] as const) {
			for (const vy of [-300, 300]) {
				const pose = fishOrientationFromVelocity(0, vy, facing, 5, 0.45, 0.38);
				expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(0.38);
				expect(pose.facing).toBe(facing);
			}
		}
	});

	it("uses horizontal hysteresis to prevent rapid direction flicker", () => {
		expect(fishOrientationFromVelocity(-3, 0, 1, 5, 0.45, 0.38).facing).toBe(1);
		expect(fishOrientationFromVelocity(-8, 0, 1, 5, 0.45, 0.38).facing).toBe(
			-1,
		);
	});

	it("keeps facing while movement is mostly vertical", () => {
		expect(
			fishOrientationFromVelocity(-30, 100, 1, 18, 0.45, 0.38).facing,
		).toBe(1);
	});
});

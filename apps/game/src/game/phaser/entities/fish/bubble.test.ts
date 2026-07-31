import { describe, expect, it } from "vitest";
import { commentBubbleScale } from "./bubble-scale";

describe("commentBubbleScale", () => {
	it("keeps the rem-sized text stable across camera zoom", () => {
		expect(commentBubbleScale(1, 1280, 720)).toBe(1);
		expect(commentBubbleScale(2 / 3, 1280, 720)).toBeCloseTo(1.5);
		expect(commentBubbleScale(2, 1280, 720)).toBe(0.75);
	});
});

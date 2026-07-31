import { describe, expect, it } from "vitest";
import {
	focusedFishPosition,
	focusSpotlightFrame,
} from "./focus-spotlight-motion";

describe("focus spotlight", () => {
	it("scales around the fish and fades at the end", () => {
		const active = focusSpotlightFrame(600, 40, 1_000);
		const ending = focusSpotlightFrame(600, 40, 175);

		expect(active.radius).toBe(72);
		expect(active.scan).toBe(0.5);
		expect(active.alpha).toBe(1);
		expect(ending.alpha).toBe(0.5);
	});

	it("centers on the rendered fish including swim bob", () => {
		expect(focusedFishPosition(100, 200, 110, 190, 4)).toEqual({
			x: 110,
			y: 194,
		});
		expect(focusedFishPosition(100, 200)).toEqual({ x: 100, y: 200 });
	});
});

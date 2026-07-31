import { describe, expect, it } from "vitest";
import { worldBackdropLayout } from "./backdrop-layout";

describe("world backdrop layout", () => {
	it("fills by height and stays centered in world coordinates", () => {
		expect(worldBackdropLayout(2_520, 1_080, 1_890, 810)).toEqual({
			x: 1260,
			y: 540,
			scale: 4 / 3,
		});
		expect(worldBackdropLayout(1_920, 1_080, 1_000, 1_000)).toEqual({
			x: 960,
			y: 540,
			scale: 1.08,
		});
		expect(worldBackdropLayout(1_000, 2_000, 1_000, 500).scale).toBe(4);
	});
});

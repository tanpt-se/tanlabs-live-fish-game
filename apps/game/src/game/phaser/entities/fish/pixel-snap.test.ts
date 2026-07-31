import { describe, expect, it } from "vitest";
import { snapWorldToCameraPixel } from "./pixel-snap";

describe("snapWorldToCameraPixel", () => {
	it("aligns world coordinates to camera pixels", () => {
		expect(snapWorldToCameraPixel(10.3, 0, 1)).toBe(10);
		expect(snapWorldToCameraPixel(10.3, 0, 2)).toBe(10.5);
	});

	it("accounts for camera scrolling", () => {
		expect(snapWorldToCameraPixel(110.3, 100.25, 2)).toBe(110.25);
	});

	it("guards against an invalid zoom", () => {
		expect(snapWorldToCameraPixel(10.3, 0, 0)).toBe(20);
	});
});

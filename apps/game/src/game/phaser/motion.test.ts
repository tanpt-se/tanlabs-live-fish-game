import { describe, expect, it } from "vitest";
import { advanceStreamedAxis } from "./motion";

describe("advanceStreamedAxis", () => {
	it("continues moving between streamed snapshots without snapping", () => {
		const next = advanceStreamedAxis(100, 100, -150, 1 / 60, 12);
		expect(next).toBeLessThan(100);
		expect(next).toBeGreaterThan(97.5);
	});

	it("smoothly corrects prediction error toward the latest target", () => {
		const next = advanceStreamedAxis(90, 100, 0, 1 / 60, 12);
		expect(next).toBeGreaterThan(90);
		expect(next).toBeLessThan(100);
	});
});

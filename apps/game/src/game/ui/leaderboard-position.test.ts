import { describe, expect, it } from "vitest";
import { clampLeaderboardPosition } from "./leaderboard-position";

describe("clampLeaderboardPosition", () => {
	it("keeps the panel inside the viewport", () => {
		const panel = { width: 300, height: 420 };
		const viewport = { width: 1280, height: 720 };
		const origin = { x: 14, y: 14 };

		expect(
			clampLeaderboardPosition({ x: -100, y: -100 }, panel, viewport, origin),
		).toEqual({ x: -6, y: -6 });
		expect(
			clampLeaderboardPosition({ x: 2000, y: 2000 }, panel, viewport, origin),
		).toEqual({ x: 958, y: 278 });
	});

	it("pins an oversized panel to the safe padding", () => {
		expect(
			clampLeaderboardPosition(
				{ x: 100, y: 100 },
				{ width: 500, height: 800 },
				{ width: 320, height: 600 },
				{ x: 8, y: 8 },
			),
		).toEqual({ x: 0, y: 0 });
	});
});

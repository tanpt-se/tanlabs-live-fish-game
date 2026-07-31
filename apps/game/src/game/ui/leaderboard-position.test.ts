import { describe, expect, it } from "vitest";
import {
	clampLeaderboardPosition,
	denormalizeLeaderboardPosition,
	normalizeLeaderboardPosition,
} from "./leaderboard-position";

describe("clampLeaderboardPosition", () => {
	it("keeps the panel inside the container", () => {
		const panel = { width: 300, height: 420 };
		const container = { width: 1280, height: 720 };

		expect(
			clampLeaderboardPosition({ left: -100, top: -100 }, panel, container),
		).toEqual({ left: 8, top: 8 });
		expect(
			clampLeaderboardPosition({ left: 2000, top: 2000 }, panel, container),
		).toEqual({ left: 972, top: 292 });
	});

	it("pins an oversized panel to the safe padding", () => {
		expect(
			clampLeaderboardPosition(
				{ left: 100, top: 100 },
				{ width: 500, height: 800 },
				{ width: 320, height: 600 },
			),
		).toEqual({ left: 8, top: 8 });
	});
});

describe("normalizeLeaderboardPosition", () => {
	it("round-trips through denormalize across containers", () => {
		const panel = { width: 300, height: 200 };
		const desktop = { width: 1280, height: 720 };
		const phone = { width: 390, height: 844 };
		const normalized = normalizeLeaderboardPosition(
			{ left: 400, top: 120 },
			panel,
			desktop,
		);
		expect(normalized.nx).toBeGreaterThan(0);
		expect(normalized.ny).toBeGreaterThan(0);
		const onPhone = denormalizeLeaderboardPosition(normalized, panel, phone);
		const again = normalizeLeaderboardPosition(onPhone, panel, phone);
		expect(again.nx).toBeCloseTo(normalized.nx, 5);
		expect(again.ny).toBeCloseTo(normalized.ny, 5);
	});
});

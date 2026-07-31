import { describe, expect, it } from "vitest";
import { formatBoardScore } from "./format-board-score";

describe("formatBoardScore", () => {
	it("keeps values under 1000 without a unit", () => {
		expect(formatBoardScore(12)).toBe("12");
		expect(formatBoardScore(12.1)).toBe("12,1");
		expect(formatBoardScore(999)).toBe("999");
		expect(formatBoardScore(999.99)).toBe("999,99");
	});

	it("formats thousands as K with one truncated decimal", () => {
		expect(formatBoardScore(1_000)).toBe("1 K");
		expect(formatBoardScore(1_299)).toBe("1,2 K");
		expect(formatBoardScore(12_100)).toBe("12,1 K");
		expect(formatBoardScore(12_166)).toBe("12,1 K");
		expect(formatBoardScore(121_100)).toBe("121,1 K");
		expect(formatBoardScore(9_999)).toBe("9,9 K");
		expect(formatBoardScore(10_000)).toBe("10 K");
	});

	it("formats millions as M with up to 5 digits", () => {
		expect(formatBoardScore(1_123_400)).toBe("1,1234 M");
		expect(formatBoardScore(12_345_000)).toBe("12,345 M");
		expect(formatBoardScore(123_450_000)).toBe("123,45 M");
	});

	it("handles zero and non-finite input", () => {
		expect(formatBoardScore(0)).toBe("0");
		expect(formatBoardScore(Number.NaN)).toBe("0");
		expect(formatBoardScore(-20)).toBe("0");
	});
});

import { describe, expect, it } from "vitest";
import { foodsData, getMockBoss, playersData } from "../index";

describe("mock data", () => {
	it("exposes players, foods, and boss catalogs", () => {
		expect(playersData.length).toBe(10);
		expect(foodsData.length).toBeGreaterThan(0);
		expect(getMockBoss().id).toBe("boss-kraken");
	});
});

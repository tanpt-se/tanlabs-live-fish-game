import { describe, expect, it } from "vitest";
import { parseShowToastSetting } from "./toast-setting";

describe("parseShowToastSetting", () => {
	it("defaults to enabled and only disables an explicit false value", () => {
		expect(parseShowToastSetting(null)).toBe(true);
		expect(parseShowToastSetting("true")).toBe(true);
		expect(parseShowToastSetting("false")).toBe(false);
	});
});

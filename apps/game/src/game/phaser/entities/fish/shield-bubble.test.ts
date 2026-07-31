import { describe, expect, it } from "vitest";
import { shieldFadeAlpha } from "./shield-fade";

describe("shield bubble", () => {
	it("fades continuously during its final three seconds", () => {
		expect(shieldFadeAlpha(4_000)).toBe(0.92);
		expect(shieldFadeAlpha(1_500)).toBe(0.46);
		expect(shieldFadeAlpha(0)).toBe(0);
	});
});

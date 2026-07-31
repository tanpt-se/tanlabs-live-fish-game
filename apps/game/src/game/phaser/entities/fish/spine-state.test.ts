import { describe, expect, it } from "vitest";
import { fishSpineAnimationKind } from "./spine-state";

describe("fishSpineAnimationKind", () => {
	it("maps simulation states to skeletal animations", () => {
		expect(fishSpineAnimationKind("Idle", 0, 9)).toBe("idle");
		expect(fishSpineAnimationKind("RandomMove", 16, 9)).toBe("swim");
		expect(fishSpineAnimationKind("ChaseSmaller", 16, 9)).toBe("dash");
		expect(fishSpineAnimationKind("AvoidBigger", 16, 9)).toBe("dash");
		expect(fishSpineAnimationKind("Eat", 0, 9)).toBe("eat");
	});
});

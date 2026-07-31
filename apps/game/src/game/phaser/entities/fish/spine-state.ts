import type { AiState } from "@tanlabs/types";

export type FishSpineAnimationKind = "idle" | "swim" | "dash" | "eat";

export function fishSpineAnimationKind(
	aiState: AiState,
	speedSq: number,
	idleSpeedSq: number,
): FishSpineAnimationKind {
	if (aiState === "Eat") return "eat";
	if (aiState === "ChaseSmaller" || aiState === "AvoidBigger") return "dash";
	if (aiState === "Idle" && speedSq < idleSpeedSq) return "idle";
	return "swim";
}

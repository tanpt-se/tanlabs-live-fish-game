const FADE_DURATION_MS = 3_000;

export function shieldFadeAlpha(remainingMs: number): number {
	return Math.max(0, Math.min(1, remainingMs / FADE_DURATION_MS)) * 0.92;
}

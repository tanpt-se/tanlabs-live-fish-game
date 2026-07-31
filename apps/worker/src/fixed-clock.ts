export interface FixedClockState {
	lastWallAt: number;
	accumulatorMs: number;
}

export function advanceFixedClock(
	state: FixedClockState,
	now: number,
	stepMs: number,
	maxCatchupMs: number,
): number {
	const elapsed = Math.min(maxCatchupMs, Math.max(0, now - state.lastWallAt));
	state.lastWallAt = now;
	state.accumulatorMs += elapsed;
	const steps = Math.floor(state.accumulatorMs / stepMs);
	state.accumulatorMs -= steps * stepMs;
	return steps;
}

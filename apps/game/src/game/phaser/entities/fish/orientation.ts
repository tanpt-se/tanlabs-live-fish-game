export type FishFacing = -1 | 1;

export interface FishOrientation {
	facing: FishFacing;
	pitch: number;
}

export interface FacingDwellOptions {
	/** Elapsed ms since last facing flip. */
	sinceFlipMs: number;
	dwellMs: number;
	/** |vx| above switchSpeedX * this bypasses dwell. */
	forceMul: number;
}

function isSwimmingBackwards(
	facing: FishFacing,
	vx: number,
	switchSpeedX: number,
): boolean {
	return (
		(facing === 1 && vx < -switchSpeedX) ||
		(facing === -1 && vx > switchSpeedX)
	);
}

/**
 * Pick facing from velocity with horizontal hysteresis.
 * Dwell can defer noisy flips, but never leave the fish swimming backwards.
 */
export function fishOrientationFromVelocity(
	vx: number,
	vy: number,
	currentFacing: FishFacing,
	switchSpeedX: number,
	switchVerticalRatio: number,
	maxPitch: number,
	dwell?: FacingDwellOptions,
): FishOrientation {
	let facing = currentFacing;
	const horizontalIntent = Math.abs(vx) >= Math.abs(vy) * switchVerticalRatio;
	let wanted: FishFacing | null = null;
	if (horizontalIntent && vx > switchSpeedX) wanted = 1;
	else if (horizontalIntent && vx < -switchSpeedX) wanted = -1;

	if (wanted != null && wanted !== facing) {
		const backwards = isSwimmingBackwards(facing, vx, switchSpeedX);
		const force =
			backwards ||
			(dwell != null && Math.abs(vx) >= switchSpeedX * dwell.forceMul);
		const dwellOk =
			dwell == null || dwell.sinceFlipMs >= dwell.dwellMs || force;
		if (dwellOk) facing = wanted;
	}

	const rawPitch = Math.atan2(vy, Math.max(1, Math.abs(vx)));
	const uprightPitch = Math.max(-maxPitch, Math.min(maxPitch, rawPitch));
	return {
		facing,
		pitch: uprightPitch * facing,
	};
}

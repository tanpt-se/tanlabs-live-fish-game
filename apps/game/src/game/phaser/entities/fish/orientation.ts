export type FishFacing = -1 | 1;

export interface FishOrientation {
	facing: FishFacing;
	pitch: number;
}

export function fishOrientationFromVelocity(
	vx: number,
	vy: number,
	currentFacing: FishFacing,
	switchSpeedX: number,
	switchVerticalRatio: number,
	maxPitch: number,
): FishOrientation {
	let facing = currentFacing;
	const horizontalIntent = Math.abs(vx) >= Math.abs(vy) * switchVerticalRatio;
	if (horizontalIntent && vx > switchSpeedX) facing = 1;
	else if (horizontalIntent && vx < -switchSpeedX) facing = -1;

	const rawPitch = Math.atan2(vy, Math.max(1, Math.abs(vx)));
	const uprightPitch = Math.max(-maxPitch, Math.min(maxPitch, rawPitch));
	return {
		facing,
		pitch: uprightPitch * facing,
	};
}

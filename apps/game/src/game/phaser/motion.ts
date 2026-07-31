/** Shared motion defaults — entity ANIM configs spread from here. */
export const MOTION_DEFAULTS = {
	posSmooth: 11,
	rotSmooth: 7,
	snapDist: 220,
} as const;

/** @deprecated Prefer MOTION_DEFAULTS / entity ANIM. Kept for any leftover imports. */
export const POS_SMOOTH = MOTION_DEFAULTS.posSmooth;
export const ROT_SMOOTH = MOTION_DEFAULTS.rotSmooth;
export const SNAP_DIST = MOTION_DEFAULTS.snapDist;

export function lerpAngle(a: number, b: number, t: number): number {
	let diff = b - a;
	while (diff > Math.PI) diff -= Math.PI * 2;
	while (diff < -Math.PI) diff += Math.PI * 2;
	return a + diff * t;
}

export function smoothBlend(rate: number, dt: number): number {
	return 1 - Math.exp(-rate * dt);
}

export function advanceStreamedAxis(
	current: number,
	target: number,
	velocity: number,
	dt: number,
	correctionRate: number,
): number {
	const projected = current + velocity * dt;
	return projected + (target - projected) * smoothBlend(correctionRate, dt);
}

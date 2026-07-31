export function createRng(seed = 1): () => number {
	let state = seed >>> 0 || 1;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 0x100000000;
	};
}

export function randRange(rng: () => number, min: number, max: number): number {
	return min + (max - min) * rng();
}

export function distanceSq(
	ax: number,
	ay: number,
	bx: number,
	by: number,
): number {
	const dx = ax - bx;
	const dy = ay - by;
	return dx * dx + dy * dy;
}

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export interface FocusSpotlightFrame {
	radius: number;
	pulse: number;
	scan: number;
	rotation: number;
	alpha: number;
}

export function focusedFishPosition(
	fishX: number,
	fishY: number,
	visualX?: number,
	visualY?: number,
	bob = 0,
): { x: number; y: number } {
	return {
		x: visualX ?? fishX,
		y: (visualY ?? fishY) + bob,
	};
}

export function focusSpotlightFrame(
	timeMs: number,
	fishRadius: number,
	remainingMs: number,
): FocusSpotlightFrame {
	return {
		radius: Math.max(26, fishRadius * 1.8),
		pulse: (Math.sin(timeMs / 190) + 1) * 0.5,
		scan: (timeMs % 1_200) / 1_200,
		rotation: timeMs / 850,
		alpha: Math.max(0, Math.min(1, remainingMs / 350)),
	};
}

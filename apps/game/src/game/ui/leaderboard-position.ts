export interface LeaderboardPosition {
	x: number;
	y: number;
}

interface Size {
	width: number;
	height: number;
}

export function clampLeaderboardPosition(
	position: LeaderboardPosition,
	panel: Size,
	viewport: Size,
	origin: LeaderboardPosition,
	padding = 8,
): LeaderboardPosition {
	const minX = padding - origin.x;
	const minY = padding - origin.y;
	const maxX = Math.max(
		minX,
		viewport.width - padding - origin.x - panel.width,
	);
	const maxY = Math.max(
		minY,
		viewport.height - padding - origin.y - panel.height,
	);
	return {
		x: Math.min(maxX, Math.max(minX, position.x)),
		y: Math.min(maxY, Math.max(minY, position.y)),
	};
}

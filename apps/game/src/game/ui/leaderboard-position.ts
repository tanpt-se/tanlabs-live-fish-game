export interface LeaderboardPosition {
	left: number;
	top: number;
}

export interface NormalizedLeaderboardPosition {
	nx: number;
	ny: number;
}

interface Size {
	width: number;
	height: number;
}

interface ClampRange {
	minLeft: number;
	maxLeft: number;
	minTop: number;
	maxTop: number;
}

function clampUnit(value: number): number {
	if (!Number.isFinite(value)) return 0;
	return Math.min(1, Math.max(0, value));
}

/** Clamp range inside the overlay container (not the window). */
export function leaderboardClampRange(
	panel: Size,
	container: Size,
	padding = 8,
): ClampRange {
	const minLeft = padding;
	const minTop = padding;
	const maxLeft = Math.max(minLeft, container.width - padding - panel.width);
	const maxTop = Math.max(minTop, container.height - padding - panel.height);
	return { minLeft, maxLeft, minTop, maxTop };
}

export function clampLeaderboardPosition(
	position: LeaderboardPosition,
	panel: Size,
	container: Size,
	padding = 8,
): LeaderboardPosition {
	const { minLeft, maxLeft, minTop, maxTop } = leaderboardClampRange(
		panel,
		container,
		padding,
	);
	return {
		left: Math.min(maxLeft, Math.max(minLeft, position.left)),
		top: Math.min(maxTop, Math.max(minTop, position.top)),
	};
}

export function normalizeLeaderboardPosition(
	position: LeaderboardPosition,
	panel: Size,
	container: Size,
	padding = 8,
): NormalizedLeaderboardPosition {
	const { minLeft, maxLeft, minTop, maxTop } = leaderboardClampRange(
		panel,
		container,
		padding,
	);
	const spanX = maxLeft - minLeft;
	const spanY = maxTop - minTop;
	return {
		nx: spanX <= 0 ? 0 : clampUnit((position.left - minLeft) / spanX),
		ny: spanY <= 0 ? 0 : clampUnit((position.top - minTop) / spanY),
	};
}

export function denormalizeLeaderboardPosition(
	normalized: NormalizedLeaderboardPosition,
	panel: Size,
	container: Size,
	padding = 8,
): LeaderboardPosition {
	const { minLeft, maxLeft, minTop, maxTop } = leaderboardClampRange(
		panel,
		container,
		padding,
	);
	return {
		left: minLeft + clampUnit(normalized.nx) * (maxLeft - minLeft),
		top: minTop + clampUnit(normalized.ny) * (maxTop - minTop),
	};
}

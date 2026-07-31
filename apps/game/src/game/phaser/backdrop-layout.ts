export interface WorldBackdropLayout {
	x: number;
	y: number;
	scale: number;
}

export function worldBackdropLayout(
	worldWidth: number,
	worldHeight: number,
	_textureWidth: number,
	textureHeight: number,
): WorldBackdropLayout {
	const safeTextureHeight = Math.max(1, textureHeight);
	return {
		x: worldWidth * 0.5,
		y: worldHeight * 0.5,
		scale: worldHeight / safeTextureHeight,
	};
}

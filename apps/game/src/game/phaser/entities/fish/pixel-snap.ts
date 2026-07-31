export function snapWorldToCameraPixel(
	value: number,
	viewStart: number,
	zoom: number,
): number {
	const safeZoom = Math.max(0.05, zoom);
	return viewStart + Math.round((value - viewStart) * safeZoom) / safeZoom;
}

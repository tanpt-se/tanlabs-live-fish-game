import { FISH_BUBBLE, type FishBubbleConfig } from "./anim";

export function commentBubbleScale(
	cameraZoom: number,
	_viewW: number,
	_viewH: number,
	cfg: FishBubbleConfig = FISH_BUBBLE,
): number {
	const zoom = Math.max(0.05, cameraZoom);
	return Math.max(cfg.scaleMin, Math.min(cfg.scaleMax, 1 / zoom));
}

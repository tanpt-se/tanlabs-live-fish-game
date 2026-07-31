import Phaser from "phaser";
import { FISH_BUBBLE, type FishBubbleConfig } from "./anim";
import { snapWorldToCameraPixel } from "./pixel-snap";
import type { BubbleHost } from "./visual";

export { commentBubbleScale } from "./bubble-scale";

function rootFontSizePx(): number {
	if (typeof document === "undefined") return 16;
	const size = Number.parseFloat(
		globalThis.getComputedStyle(document.documentElement).fontSize,
	);
	return Number.isFinite(size) && size > 0 ? size : 16;
}

export function syncFishCommentBubble(
	scene: Phaser.Scene,
	visual: BubbleHost,
	fish: { commentText: string | null; commentUntilMs: number },
	timeMs: number,
	bubbleScale: number,
	/** Extra world-px lift so bubble sits above the nameplate. */
	nameClearance = 0,
	cfg: FishBubbleConfig = FISH_BUBBLE,
): void {
	const active = Boolean(fish.commentText) && timeMs < fish.commentUntilMs;
	const text = active ? fish.commentText! : "";

	if (!active) {
		if (visual.bubble) visual.bubble.setVisible(false);
		visual.bubbleText = "";
		return;
	}

	if (!visual.bubble || visual.bubbleText !== text) {
		visual.bubble?.destroy(true);
		visual.bubbleText = text;
		const rootPx = rootFontSizePx();
		const padX = cfg.paddingXRem * rootPx;
		const padY = cfg.paddingYRem * rootPx;
		const cornerRadius = cfg.cornerRadiusRem * rootPx;

		const label = scene.add
			.text(0, -10, text, {
				fontFamily: '"Segoe UI", "Trebuchet MS", sans-serif',
				fontSize: `${cfg.fontRem * rootPx}px`,
				fontStyle: "600",
				color: "#123246",
				align: "center",
				wordWrap: { width: cfg.wrapWidthRem * rootPx },
			})
			.setOrigin(0.5, 1);
		label.setResolution(
			Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)),
		);
		label.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);

		const w = Math.max(56, label.width + padX * 2);
		const h = Math.max(34, label.height + padY * 2);
		const gfx = scene.add.graphics();
		gfx.fillStyle(0xf2fbff, 0.97);
		gfx.fillRoundedRect(-w / 2, -h - 14, w, h, cornerRadius);
		gfx.fillTriangle(-8, -14, 8, -14, 0, -2);
		gfx.lineStyle(2, 0x7eb7d4, 0.6);
		gfx.strokeRoundedRect(-w / 2, -h - 14, w, h, cornerRadius);

		label.setPosition(0, -16 - padY);
		visual.bubble = scene.add.container(0, 0, [gfx, label]).setDepth(25);
		visual.lastBubbleScale = 0;
	}

	if (Math.abs(visual.lastBubbleScale - bubbleScale) > 0.03) {
		visual.bubble.setScale(bubbleScale);
		visual.lastBubbleScale = bubbleScale;
	}
	if (!visual.bubble.visible) visual.bubble.setVisible(true);
	const camera = scene.cameras.main;
	const x = snapWorldToCameraPixel(visual.rx, camera.worldView.x, camera.zoom);
	const y = snapWorldToCameraPixel(
		visual.ry +
			visual.bob -
			visual.radius -
			cfg.offsetYRem * rootFontSizePx() * visual.lastBubbleScale -
			nameClearance,
		camera.worldView.y,
		camera.zoom,
	);
	if (visual.bubble.x !== x || visual.bubble.y !== y) {
		visual.bubble.setPosition(x, y);
	}
	const remain = fish.commentUntilMs - timeMs;
	const alpha = remain < cfg.fadeMs ? Math.max(0.2, remain / cfg.fadeMs) : 1;
	if (visual.bubble.alpha !== alpha) visual.bubble.setAlpha(alpha);
}

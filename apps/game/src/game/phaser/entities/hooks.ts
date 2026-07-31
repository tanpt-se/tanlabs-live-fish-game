import type { GameState, HookSize } from "@tanlabs/types";
import Phaser from "phaser";
import { advanceStreamedAxis, MOTION_DEFAULTS } from "../motion";
import type { RenderCtx } from "../render-ctx";

export const HOOK_TEX_BASE = 24;
export const HOOK_SIZES: readonly HookSize[] = ["small", "medium", "large"];
const HOOK_ART_BASE_URL = "/assets/entities/hooks";

export const HOOK_ANIM = {
	...MOTION_DEFAULTS,
	streamCorrection: 12,
	depth: 6,
	lineDepth: 7,
	lineColor: 0xd7e8f5,
	lineAlpha: 0.55,
	lineWidth: 2,
	reelColor: 0xffe082,
	reelGlowColor: 0xff8f4d,
	reelLineWidth: 3,
	reelGlowWidth: 8,
} as const;

const HOOK_COLORS: Record<HookSize, number> = {
	small: 0xffd166,
	medium: 0xff8a4c,
	large: 0xff4d6d,
};

export interface HookVisual {
	image: Phaser.GameObjects.Image;
	rx: number;
	ry: number;
	size: HookSize;
	radius: number;
	imageBaseRadius: number;
	caughtRx: number | null;
	caughtRy: number | null;
}

export function hookTextureKey(size: HookSize): string {
	return `hook-v2-${size}`;
}

export function preloadHookArt(scene: Phaser.Scene): void {
	for (const size of HOOK_SIZES) {
		scene.load.image(hookTextureKey(size), `${HOOK_ART_BASE_URL}/${size}.png`);
	}
}

function hookTextureBaseRadius(
	scene: Phaser.Scene,
	textureKey: string,
): number {
	const frame = scene.textures.getFrame(textureKey);
	return frame.height > 96 ? frame.height * 0.5 : HOOK_TEX_BASE;
}

function drawHookOnCanvas(
	ctx: CanvasRenderingContext2D,
	size: HookSize,
	r: number,
	ox: number,
	oy: number,
): void {
	const color = HOOK_COLORS[size];
	const hex = `#${color.toString(16).padStart(6, "0")}`;

	if (size === "large") {
		ctx.strokeStyle = "#ffd166";
		ctx.lineWidth = Math.max(2, r * 0.18);
		ctx.beginPath();
		ctx.ellipse(ox, oy, r * 1.05, r * 0.62, 0, 0, Math.PI * 2);
		ctx.stroke();
		ctx.strokeStyle = "rgba(90,220,255,0.9)";
		ctx.lineWidth = Math.max(1, r * 0.08);
		for (let i = -3; i <= 3; i++) {
			ctx.beginPath();
			ctx.moveTo(ox + i * r * 0.28, oy - r * 0.5);
			ctx.lineTo(ox - i * r * 0.18, oy + r * 1.05);
			ctx.stroke();
		}
		ctx.beginPath();
		ctx.moveTo(ox, oy - r * 0.62);
		ctx.lineTo(ox, oy - r * 1.18);
		ctx.stroke();
		return;
	}

	// Sinker / bait
	const grad = ctx.createRadialGradient(
		ox - r * 0.2,
		oy - r * 0.2,
		0,
		ox,
		oy,
		r,
	);
	grad.addColorStop(0, "#ffffff");
	grad.addColorStop(0.35, hex);
	grad.addColorStop(1, "#5a3a20");
	ctx.beginPath();
	ctx.arc(ox, oy, r, 0, Math.PI * 2);
	ctx.fillStyle = grad;
	ctx.fill();
	ctx.strokeStyle = "rgba(255,255,255,0.4)";
	ctx.lineWidth = Math.max(1, r * 0.1);
	ctx.stroke();

	// Hook tip
	ctx.strokeStyle = "#cfd8dc";
	ctx.lineWidth = Math.max(2, r * 0.18);
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.beginPath();
	ctx.moveTo(ox, oy + r * 0.25);
	ctx.quadraticCurveTo(
		ox + r * 0.55,
		oy + r * 0.7,
		ox + r * 0.2,
		oy + r * 1.15,
	);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(ox + r * 0.05, oy + r * 1.05);
	ctx.lineTo(ox + r * 0.35, oy + r * 1.2);
	ctx.stroke();

	if (size === "medium") {
		for (const direction of [-1, 1]) {
			ctx.beginPath();
			ctx.moveTo(ox, oy + r * 0.3);
			ctx.quadraticCurveTo(
				ox + direction * r * 0.7,
				oy + r * 0.7,
				ox + direction * r * 0.52,
				oy + r * 1.08,
			);
			ctx.stroke();
		}
	}
}

export function bakeHookTextures(scene: Phaser.Scene): void {
	for (const size of HOOK_SIZES) {
		const key = hookTextureKey(size);
		if (scene.textures.exists(key)) continue;
		const r = HOOK_TEX_BASE;
		const w = Math.ceil(r * 2.6);
		const h = Math.ceil(r * 2.8);
		const canvas = document.createElement("canvas");
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext("2d");
		if (!ctx) continue;
		drawHookOnCanvas(ctx, size, r * 0.55, w * 0.45, h * 0.38);
		scene.textures.addCanvas(key, canvas);
	}
}

export function syncHooks(
	ctx: RenderCtx,
	hookGfx: Map<string, HookVisual>,
	state: Readonly<GameState>,
	lineGfx: Phaser.GameObjects.Graphics,
): void {
	const { scene, dt } = ctx;
	lineGfx.clear();
	lineGfx.setDepth(HOOK_ANIM.lineDepth);
	for (const id in state.hooks) {
		const hook = state.hooks[id];
		if (!hook) continue;
		if (!hook.alive) continue;
		const size = hook.size;

		let visual = hookGfx.get(hook.id);
		if (!visual) {
			const image = scene.add
				.image(hook.x, hook.y, hookTextureKey(size))
				.setDepth(HOOK_ANIM.depth);
			const imageBaseRadius = hookTextureBaseRadius(
				scene,
				hookTextureKey(size),
			);
			visual = {
				image,
				rx: hook.x,
				ry: hook.y,
				size,
				radius: hook.radius,
				imageBaseRadius,
				caughtRx: null,
				caughtRy: null,
			};
			image.setScale((hook.radius * 2) / imageBaseRadius);
			hookGfx.set(hook.id, visual);
		} else if (visual.size !== size) {
			visual.size = size;
			visual.image.setTexture(hookTextureKey(size));
			visual.imageBaseRadius = hookTextureBaseRadius(
				scene,
				hookTextureKey(size),
			);
			visual.image.setScale((hook.radius * 2) / visual.imageBaseRadius);
		}

		visual.rx = advanceStreamedAxis(
			visual.rx,
			hook.x,
			0,
			dt,
			HOOK_ANIM.streamCorrection,
		);
		visual.ry = advanceStreamedAxis(
			visual.ry,
			hook.y,
			hook.vy,
			dt,
			HOOK_ANIM.streamCorrection,
		);

		if (visual.radius !== hook.radius) {
			visual.radius = hook.radius;
			visual.image.setScale((hook.radius * 2) / visual.imageBaseRadius);
		}
		visual.image.setPosition(visual.rx, visual.ry);
		const reeling = hook.phase === "reeling" || hook.phase === "departing";
		const renderTime = scene.time.now;
		const pulse = 0.5 + 0.5 * Math.sin(renderTime / 90);
		const baseScale = (hook.radius * 2) / visual.imageBaseRadius;
		visual.image.setScale(baseScale * (reeling ? 1.04 + pulse * 0.08 : 1));
		visual.image.setRotation(
			reeling
				? Math.sin(renderTime / 70) * (size === "large" ? 0.025 : 0.09)
				: 0,
		);
		visual.image.setAlpha(reeling && size === "large" ? 0.8 + pulse * 0.1 : 1);
		if (!visual.image.visible) visual.image.setVisible(true);

		const lineEndY = visual.ry - visual.image.displayHeight * 0.46;
		if (reeling) {
			lineGfx.lineStyle(
				HOOK_ANIM.reelGlowWidth,
				HOOK_ANIM.reelGlowColor,
				0.2 + pulse * 0.16,
			);
			lineGfx.beginPath();
			lineGfx.moveTo(visual.rx, -30);
			lineGfx.lineTo(visual.rx, lineEndY);
			lineGfx.strokePath();
			lineGfx.lineStyle(HOOK_ANIM.reelLineWidth, HOOK_ANIM.reelColor, 0.9);
		} else {
			lineGfx.lineStyle(
				HOOK_ANIM.lineWidth,
				HOOK_ANIM.lineColor,
				HOOK_ANIM.lineAlpha,
			);
		}
		lineGfx.beginPath();
		lineGfx.moveTo(visual.rx, -30);
		lineGfx.lineTo(visual.rx, lineEndY);
		lineGfx.strokePath();

		const caughtFish = hook.caughtFishId
			? state.fishes[hook.caughtFishId]
			: undefined;
		if (reeling && caughtFish?.alive) {
			visual.caughtRx =
				visual.caughtRx == null
					? caughtFish.x
					: advanceStreamedAxis(
							visual.caughtRx,
							caughtFish.x,
							caughtFish.vx,
							dt,
							HOOK_ANIM.streamCorrection,
						);
			visual.caughtRy =
				visual.caughtRy == null
					? caughtFish.y
					: advanceStreamedAxis(
							visual.caughtRy,
							caughtFish.y,
							caughtFish.vy,
							dt,
							HOOK_ANIM.streamCorrection,
						);
			const caughtX = visual.caughtRx;
			const caughtY = visual.caughtRy;
			lineGfx.lineStyle(5, HOOK_ANIM.reelGlowColor, 0.22 + pulse * 0.18);
			lineGfx.beginPath();
			lineGfx.moveTo(visual.rx, visual.ry);
			lineGfx.lineTo(caughtX, caughtY);
			lineGfx.strokePath();
			lineGfx.lineStyle(2, 0xffffff, 0.82);
			lineGfx.beginPath();
			lineGfx.moveTo(visual.rx, visual.ry);
			lineGfx.lineTo(caughtX, caughtY);
			lineGfx.strokePath();
			const captureRadius = Math.max(14, caughtFish.radius * 1.15);
			lineGfx.lineStyle(6, HOOK_ANIM.reelGlowColor, 0.2 + pulse * 0.22);
			lineGfx.strokeCircle(caughtX, caughtY, captureRadius + 5);
			lineGfx.lineStyle(2, 0xffffff, 0.75 + pulse * 0.2);
			lineGfx.strokeCircle(caughtX, caughtY, captureRadius);
		} else {
			visual.caughtRx = null;
			visual.caughtRy = null;
		}

		if (size === "large" && hook.phase === "waiting") {
			lineGfx.lineStyle(2, 0x5ceaff, 0.3 + pulse * 0.22);
			lineGfx.strokeCircle(visual.rx, visual.ry, hook.radius);
		}
	}

	for (const [id, visual] of hookGfx) {
		const hook = state.hooks[id];
		if (!hook?.alive) {
			visual.image.destroy();
			hookGfx.delete(id);
		}
	}
}

export function destroyAllHooks(hookGfx: Map<string, HookVisual>): void {
	for (const visual of hookGfx.values()) visual.image.destroy();
	hookGfx.clear();
}

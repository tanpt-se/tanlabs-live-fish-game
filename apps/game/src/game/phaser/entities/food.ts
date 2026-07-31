import { FOOD_CATALOG, SHIELD_FOOD_KIND } from "@tanlabs/game-engine";
import type { GameState } from "@tanlabs/types";
import Phaser from "phaser";
import { MOTION_DEFAULTS, smoothBlend } from "../motion";
import type { RenderCtx } from "../render-ctx";
import {
	createCrabFoodVisual,
	preloadCrabFoodArt,
	resizeCrabFood,
	syncCrabFood,
	type CrabFoodVisual,
} from "./crab-food";

/** Drawn pellet radius inside the baked texture. */
export const FOOD_TEX_BASE = 16;
const FOOD_ART_BASE_URL = "/assets/entities/food";

export const FOOD_ANIM = {
	...MOTION_DEFAULTS,
	posSmooth: 14,
	depth: 1,
	alpha: 1,
	displayScale: 2.6,
	minDisplayRadius: 10,
} as const;

/** Visual tint by food tier (larger / richer = warmer). */
const FOOD_COLORS: Record<string, number> = {
	crumb: 0xc8f59a,
	plankton: 0x9fff7a,
	krill: 0xffd166,
	shrimp: 0xff9f6b,
	crab: 0xff6b6b,
	steak: 0xff4d8d,
	squid: 0xc77dff,
	[SHIELD_FOOD_KIND]: 0x4de8ff,
};

const FALLBACK_KIND = "plankton";
const FOOD_ART_FILES: Record<string, string> = {
	shrimp: "shrimp-live-v2.png",
	squid: "squid-v2.png",
};

export interface FoodVisual {
	image: Phaser.GameObjects.Image | null;
	crab: CrabFoodVisual | null;
	rx: number;
	ry: number;
	tx: number;
	ty: number;
	kind: string;
	radius: number;
	imageBaseRadius: number;
}

export function foodTextureKey(kind: string): string {
	return `food-v1-${kind}`;
}

export function preloadFoodArt(scene: Phaser.Scene): void {
	preloadCrabFoodArt(scene);
	for (const { kind } of FOOD_CATALOG) {
		if (kind === SHIELD_FOOD_KIND || kind === "crab") continue;
		scene.load.image(
			foodTextureKey(kind),
			`${FOOD_ART_BASE_URL}/${FOOD_ART_FILES[kind] ?? `${kind}.png`}`,
		);
	}
}

function foodTextureBaseRadius(
	scene: Phaser.Scene,
	textureKey: string,
): number {
	const frame = scene.textures.getFrame(textureKey);
	return frame.height > 64 ? frame.height * 0.5 : FOOD_TEX_BASE;
}

function colorForKind(kind: string): number {
	return FOOD_COLORS[kind] ?? FOOD_COLORS[FALLBACK_KIND]!;
}

function toHex(color: number): string {
	return `#${color.toString(16).padStart(6, "0")}`;
}

function drawFoodOnCanvas(
	ctx: CanvasRenderingContext2D,
	kind: string,
	r: number,
	ox: number,
	oy: number,
): void {
	const color = colorForKind(kind);
	const hex = toHex(color);

	// Soft underwater glow
	const glow = ctx.createRadialGradient(ox, oy, r * 0.2, ox, oy, r * 1.35);
	glow.addColorStop(0, `${hex}99`);
	glow.addColorStop(1, `${hex}00`);
	ctx.beginPath();
	ctx.arc(ox, oy, r * 1.35, 0, Math.PI * 2);
	ctx.fillStyle = glow;
	ctx.fill();

	if (kind === SHIELD_FOOD_KIND) {
		const bubble = ctx.createRadialGradient(
			ox - r * 0.32,
			oy - r * 0.38,
			r * 0.08,
			ox,
			oy,
			r,
		);
		bubble.addColorStop(0, "rgba(255,255,255,0.82)");
		bubble.addColorStop(0.18, "rgba(145,242,255,0.2)");
		bubble.addColorStop(0.72, "rgba(47,177,255,0.12)");
		bubble.addColorStop(1, "rgba(26,119,220,0.48)");
		ctx.beginPath();
		ctx.arc(ox, oy, r, 0, Math.PI * 2);
		ctx.fillStyle = bubble;
		ctx.fill();
		ctx.strokeStyle = "rgba(190,248,255,0.92)";
		ctx.lineWidth = Math.max(1.4, r * 0.11);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(ox, oy, r * 0.82, 0.2, Math.PI * 1.55);
		ctx.strokeStyle = "rgba(68,190,255,0.42)";
		ctx.lineWidth = Math.max(1, r * 0.06);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(ox, oy - r * 0.52);
		ctx.lineTo(ox + r * 0.42, oy - r * 0.28);
		ctx.lineTo(ox + r * 0.34, oy + r * 0.24);
		ctx.quadraticCurveTo(ox, oy + r * 0.64, ox, oy + r * 0.68);
		ctx.quadraticCurveTo(ox, oy + r * 0.64, ox - r * 0.34, oy + r * 0.24);
		ctx.lineTo(ox - r * 0.42, oy - r * 0.28);
		ctx.closePath();
		ctx.fillStyle = "rgba(226,252,255,0.64)";
		ctx.fill();
		ctx.strokeStyle = "rgba(109,221,255,0.86)";
		ctx.lineWidth = Math.max(1, r * 0.08);
		ctx.stroke();
		return;
	}

	// Core pellet
	const core = ctx.createRadialGradient(
		ox - r * 0.28,
		oy - r * 0.28,
		0,
		ox,
		oy,
		r,
	);
	core.addColorStop(0, "#ffffff");
	core.addColorStop(0.35, hex);
	core.addColorStop(1, "#1a3a28");
	ctx.beginPath();
	ctx.arc(ox, oy, r, 0, Math.PI * 2);
	ctx.fillStyle = core;
	ctx.fill();
	ctx.strokeStyle = "rgba(255,255,255,0.35)";
	ctx.lineWidth = Math.max(1, r * 0.08);
	ctx.stroke();

	// Spec highlight
	ctx.beginPath();
	ctx.arc(ox - r * 0.28, oy - r * 0.3, r * 0.22, 0, Math.PI * 2);
	ctx.fillStyle = "rgba(255,255,255,0.55)";
	ctx.fill();

	// Rare tiers get a thin ring
	if (kind === "steak" || kind === "squid") {
		ctx.beginPath();
		ctx.arc(ox, oy, r * 0.78, 0, Math.PI * 2);
		ctx.strokeStyle =
			kind === "squid" ? "rgba(220,180,255,0.65)" : "rgba(255,120,160,0.55)";
		ctx.lineWidth = Math.max(1.2, r * 0.12);
		ctx.stroke();
	}
}

export function bakeFoodTextures(scene: Phaser.Scene): void {
	const kinds = new Set<string>([
		...FOOD_CATALOG.map((t) => t.kind),
		FALLBACK_KIND,
	]);
	for (const kind of kinds) {
		const key = foodTextureKey(kind);
		if (scene.textures.exists(key)) continue;
		const r = FOOD_TEX_BASE;
		const w = Math.ceil(r * 2.8);
		const h = Math.ceil(r * 2.8);
		const canvas = document.createElement("canvas");
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext("2d");
		if (!ctx) continue;
		drawFoodOnCanvas(ctx, kind, r * 0.72, w * 0.5, h * 0.5);
		scene.textures.addCanvas(key, canvas);
	}
}

function resolveKind(kind: string): string {
	return FOOD_COLORS[kind] ? kind : FALLBACK_KIND;
}

function foodDisplayRadius(radius: number): number {
	return Math.max(FOOD_ANIM.minDisplayRadius, radius * FOOD_ANIM.displayScale);
}

function syncFoodImagePose(
	visual: FoodVisual,
	kind: string,
	phase: number,
	vx: number,
): void {
	const image = visual.image;
	if (!image) return;
	const baseScale = foodDisplayRadius(visual.radius) / visual.imageBaseRadius;
	image.setAlpha(FOOD_ANIM.alpha);
	if (kind === SHIELD_FOOD_KIND) {
		const pulse = Math.sin(phase * 2.4);
		image.setRotation(Math.sin(phase * 1.3) * 0.04);
		image.setScale(
			baseScale * (1 + pulse * 0.045),
			baseScale * (1 - pulse * 0.06),
		);
		image.setAlpha(0.84 + (pulse + 1) * 0.07);
		return;
	}
	if (kind === "shrimp") {
		const kick = Math.max(0, Math.sin(phase * 4.8)) ** 5;
		const facing = vx < 0 ? -1 : 1;
		image.setRotation((Math.sin(phase * 2.1) * 0.09 - kick * 0.12) * facing);
		image.setScale(
			baseScale * facing * (1 - kick * 0.1),
			baseScale * (1 + kick * 0.08),
		);
		return;
	}
	if (kind === "squid") {
		const pulse = Math.max(0, Math.sin(phase * 3.2)) ** 4;
		image.setRotation(Math.sin(phase * 0.9) * 0.11);
		image.setScale(
			baseScale * (1 + pulse * 0.08),
			baseScale * (1 - pulse * 0.1),
		);
		return;
	}
	image.setRotation(Math.sin(phase) * 0.08);
	image.setScale(baseScale);
}

export function syncFoods(
	ctx: RenderCtx,
	foodGfx: Map<string, FoodVisual>,
	state: Readonly<GameState>,
): void {
	const { scene, dt } = ctx;
	const posBlend = smoothBlend(FOOD_ANIM.posSmooth, dt);

	for (const id in state.foods) {
		const food = state.foods[id];
		if (!food) continue;
		if (!food.alive) continue;
		const kind = resolveKind(food.kind);
		let visual = foodGfx.get(food.id);
		if (!visual) {
			const isCrab = kind === "crab";
			const image = isCrab
				? null
				: scene.add
						.image(food.x, food.y, foodTextureKey(kind))
						.setDepth(FOOD_ANIM.depth)
						.setAlpha(FOOD_ANIM.alpha);
			const imageBaseRadius = image
				? foodTextureBaseRadius(scene, foodTextureKey(kind))
				: 1;
			image?.setScale(foodDisplayRadius(food.radius) / imageBaseRadius);
			const crab = isCrab
				? createCrabFoodVisual(
						scene,
						food.x,
						food.y,
						foodDisplayRadius(food.radius),
						FOOD_ANIM.depth,
					)
				: null;
			visual = {
				image,
				crab,
				rx: food.x,
				ry: food.y,
				tx: food.x,
				ty: food.y,
				kind,
				radius: food.radius,
				imageBaseRadius,
			};
			foodGfx.set(food.id, visual);
		} else if (visual.kind !== kind) {
			visual.image?.destroy();
			visual.crab?.root.destroy(true);
			visual.kind = kind;
			if (kind === "crab") {
				visual.image = null;
				visual.crab = createCrabFoodVisual(
					scene,
					food.x,
					food.y,
					foodDisplayRadius(food.radius),
					FOOD_ANIM.depth,
				);
				visual.imageBaseRadius = 1;
			} else {
				visual.image = scene.add
					.image(food.x, food.y, foodTextureKey(kind))
					.setDepth(FOOD_ANIM.depth)
					.setAlpha(FOOD_ANIM.alpha);
				visual.crab = null;
				visual.imageBaseRadius = foodTextureBaseRadius(
					scene,
					foodTextureKey(kind),
				);
				visual.image.setScale(
					foodDisplayRadius(food.radius) / visual.imageBaseRadius,
				);
			}
		}
		visual.tx = food.x;
		visual.ty = food.y;
		if (visual.radius !== food.radius) {
			visual.radius = food.radius;
			visual.image?.setScale(
				foodDisplayRadius(food.radius) / visual.imageBaseRadius,
			);
			if (visual.crab) {
				resizeCrabFood(visual.crab, foodDisplayRadius(food.radius));
			}
		}
		if (visual.image && !visual.image.visible) visual.image.setVisible(true);
		if (visual.crab && !visual.crab.root.visible) {
			visual.crab.root.setVisible(true);
		}
	}

	for (const [id, visual] of foodGfx) {
		const food = state.foods[id];
		if (!food?.alive) {
			visual.image?.destroy();
			visual.crab?.root.destroy(true);
			foodGfx.delete(id);
			continue;
		}
		visual.rx += (visual.tx - visual.rx) * posBlend;
		visual.ry += (visual.ty - visual.ry) * posBlend;
		if (visual.crab) {
			syncCrabFood(visual.crab, visual.rx, visual.ry, food.phase, food.vx);
		} else {
			visual.image?.setPosition(visual.rx, visual.ry);
			syncFoodImagePose(visual, resolveKind(food.kind), food.phase, food.vx);
		}
	}
}

export function destroyAllFoods(foodGfx: Map<string, FoodVisual>): void {
	for (const visual of foodGfx.values()) {
		visual.image?.destroy();
		visual.crab?.root.destroy(true);
	}
	foodGfx.clear();
}

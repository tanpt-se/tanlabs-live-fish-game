import type { EvolutionStage } from "@tanlabs/types";
import Phaser from "phaser";

export const STAGE_COLORS = [0x5ad0ff, 0x52e0a0, 0xffd166, 0xff7a59, 0xc77dff];
/** Baked silhouette radius; runtime size = scale(radius / FISH_TEX_BASE). */
export const FISH_TEX_BASE = 36;
const FISH_ART_BASE_URL = "/assets/spine/fish/stages";

export function fishArtTextureKey(stage: EvolutionStage): string {
	return `fish-art-stage-${stage}`;
}

export function preloadFishArt(scene: Phaser.Scene): void {
	for (let stage = 0; stage <= 4; stage++) {
		scene.load.image(
			fishArtTextureKey(stage as EvolutionStage),
			`${FISH_ART_BASE_URL}/stage-${stage}.png`,
		);
	}
}

export function fishDisplayTextureKey(
	scene: Phaser.Scene,
	stage: EvolutionStage,
	color: number,
): string {
	const artKey = fishArtTextureKey(stage);
	return scene.textures.exists(artKey) ? artKey : fishTextureKey(stage, color);
}

export function fishTextureBaseRadius(
	scene: Phaser.Scene,
	textureKey: string,
): number {
	if (!textureKey.startsWith("fish-art-stage-")) return FISH_TEX_BASE;
	const frame = scene.textures.getFrame(textureKey);
	return Math.max(1, frame.height * 0.5);
}

/**
 * Fish facing +X. Local "up" is -Y so the dorsal fin always points up on the body.
 */
export function drawFishSilhouette(
	g: Phaser.GameObjects.Graphics,
	radius: number,
	stage: EvolutionStage,
	color: number,
	ox = 0,
	oy = 0,
): void {
	const r = Math.max(4, radius);
	const base = Phaser.Display.Color.IntegerToColor(color);
	const accent = base.clone().lighten(32).color;
	const belly = base.clone().lighten(48).color;
	const shade = base.clone().darken(22).color;
	const fin = base.clone().lighten(12).color;

	g.fillStyle(fin, 0.95);
	g.fillTriangle(
		ox - r * 0.55,
		oy,
		ox - r * 1.55,
		oy - r * (0.72 + stage * 0.05),
		ox - r * 1.2,
		oy,
	);
	g.fillTriangle(
		ox - r * 0.55,
		oy,
		ox - r * 1.2,
		oy,
		ox - r * 1.55,
		oy + r * (0.55 + stage * 0.04),
	);
	g.fillStyle(accent, 0.55);
	g.fillTriangle(
		ox - r * 0.7,
		oy,
		ox - r * 1.35,
		oy - r * 0.28,
		ox - r * 1.35,
		oy + r * 0.22,
	);

	g.fillStyle(shade, 0.35);
	g.fillEllipse(ox + r * 0.08, oy + r * 0.12, r * 1.7, r * 0.95);

	g.fillStyle(color, 0.98);
	g.fillEllipse(ox + r * 0.12, oy, r * 1.9, r * 1.05);

	g.fillStyle(belly, 0.42);
	g.fillEllipse(ox + r * 0.18, oy + r * 0.22, r * 1.35, r * 0.48);

	g.fillStyle(accent, 0.28);
	g.fillEllipse(ox + r * 0.1, oy - r * 0.22, r * 1.25, r * 0.32);

	g.fillStyle(fin, 0.96);
	g.fillTriangle(
		ox - r * 0.05,
		oy - r * 0.35,
		ox + r * 0.28,
		oy - r * (1.15 + stage * 0.1),
		ox + r * 0.55,
		oy - r * 0.28,
	);
	g.fillStyle(accent, 0.65);
	g.fillTriangle(
		ox + r * 0.05,
		oy - r * 0.38,
		ox + r * 0.3,
		oy - r * (0.95 + stage * 0.08),
		ox + r * 0.42,
		oy - r * 0.32,
	);

	g.fillStyle(fin, 0.8);
	g.fillTriangle(
		ox + r * 0.05,
		oy + r * 0.28,
		ox + r * 0.35,
		oy + r * 0.28,
		ox + r * 0.22,
		oy + r * (0.72 + stage * 0.04),
	);

	g.fillStyle(accent, 0.75);
	g.fillEllipse(ox + r * 0.05, oy + r * 0.08, r * 0.55, r * 0.22);
	g.fillStyle(fin, 0.55);
	g.fillTriangle(
		ox - r * 0.05,
		oy - r * 0.05,
		ox + r * 0.35,
		oy - r * 0.45,
		ox + r * 0.45,
		oy + r * 0.05,
	);

	if (stage >= 2) {
		g.lineStyle(Math.max(1, r * 0.06), 0xffffff, 0.22);
		g.strokeEllipse(ox + r * 0.12, oy, r * 1.55, r * 0.85);
	}
	if (stage >= 3) {
		g.fillStyle(accent, 0.85);
		g.fillTriangle(
			ox + r * 0.55,
			oy - r * 0.2,
			ox + r * 0.95,
			oy - r * 0.85,
			ox + r * 0.75,
			oy - r * 0.05,
		);
	}
	if (stage >= 4) {
		g.fillStyle(0xffe08a, 0.5);
		g.fillCircle(ox + r * 0.2, oy - r * 0.05, r * 0.26);
		g.lineStyle(Math.max(1.5, r * 0.09), 0xff88ff, 0.4);
		g.strokeEllipse(ox + r * 0.12, oy, r * 1.95, r * 1.15);
	}

	const eyeR = Math.max(1.6, r * 0.17);
	g.fillStyle(0xffffff, 0.98);
	g.fillCircle(ox + r * 0.78, oy - r * 0.14, eyeR);
	g.fillStyle(0x0b1c28, 1);
	g.fillCircle(ox + r * 0.84, oy - r * 0.14, eyeR * 0.48);
	g.fillStyle(0xffffff, 0.9);
	g.fillCircle(ox + r * 0.8, oy - r * 0.18, eyeR * 0.18);

	g.lineStyle(Math.max(1, r * 0.05), shade, 0.55);
	g.beginPath();
	g.moveTo(ox + r * 0.95, oy + r * 0.08);
	g.lineTo(ox + r * 1.12, oy + r * 0.12);
	g.strokePath();
}

export function fishTextureKey(stage: EvolutionStage, color: number): string {
	return `fish-v3-${stage}-${color.toString(16)}`;
}

export function bakeFishTextures(scene: Phaser.Scene): void {
	for (let stage = 0; stage <= 4; stage++) {
		const color = STAGE_COLORS[stage]!;
		const key = fishTextureKey(stage as EvolutionStage, color);
		if (scene.textures.exists(key)) continue;
		const r = FISH_TEX_BASE;
		const w = Math.ceil(r * 3.5);
		const h = Math.ceil(r * 3.1);
		const g = scene.make.graphics({ x: 0, y: 0 }, false);
		drawFishSilhouette(
			g,
			r,
			stage as EvolutionStage,
			color,
			w * 0.48,
			h * 0.58,
		);
		g.generateTexture(key, w, h);
		g.destroy();
	}
}

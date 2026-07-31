import type { GameState } from "@tanlabs/types";
import Phaser from "phaser";
import { MOTION_DEFAULTS, smoothBlend } from "../motion";
import type { RenderCtx } from "../render-ctx";

export const BOSS_ANIM = {
	...MOTION_DEFAULTS,
	depth: 5,
	fill: 0x7a3cff,
	stroke: 0xff88ff,
} as const;

export const BOSS_TEX = "abyssal-shark-boss";
const BOSS_ART_URL = "/assets/entities/boss/abyssal-shark.png";

export type BossVisual = Phaser.GameObjects.Image | Phaser.GameObjects.Arc;

export function preloadBossArt(scene: Phaser.Scene): void {
	scene.load.image(BOSS_TEX, BOSS_ART_URL);
}

export function syncBoss(
	ctx: RenderCtx,
	bossGfx: BossVisual | null,
	state: Readonly<GameState>,
): BossVisual | null {
	if (!state.boss?.alive) {
		if (bossGfx) bossGfx.setVisible(false);
		return bossGfx;
	}

	const { scene, dt } = ctx;
	let gfx = bossGfx;
	if (!gfx) {
		gfx = scene.textures.exists(BOSS_TEX)
			? scene.add
					.image(state.boss.x, state.boss.y, BOSS_TEX)
					.setDepth(BOSS_ANIM.depth)
			: scene.add
					.circle(
						state.boss.x,
						state.boss.y,
						state.boss.radius,
						BOSS_ANIM.fill,
						0.9,
					)
					.setStrokeStyle(3, BOSS_ANIM.stroke, 0.7)
					.setDepth(BOSS_ANIM.depth);
	}
	gfx.setVisible(true);
	const blend = smoothBlend(BOSS_ANIM.posSmooth, dt);
	gfx.setPosition(
		gfx.x + (state.boss.x - gfx.x) * blend,
		gfx.y + (state.boss.y - gfx.y) * blend,
	);
	if (gfx instanceof Phaser.GameObjects.Image) {
		const frame = scene.textures.getFrame(BOSS_TEX);
		const scale = state.boss.radius / Math.max(1, frame.height * 0.5);
		gfx.setScale(scale * (state.boss.vx >= 0 ? 1 : -1), scale);
	} else {
		gfx.setRadius(state.boss.radius);
	}
	return gfx;
}

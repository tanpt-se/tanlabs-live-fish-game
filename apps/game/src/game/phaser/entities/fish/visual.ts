import type { EvolutionStage } from "@tanlabs/types";
import Phaser from "phaser";
import { FISH_ANIM } from "./anim";
import { fishDisplayTextureKey, fishTextureBaseRadius } from "./draw";
import { destroyFishNameplate } from "./nameplate";
import { fishOrientationFromVelocity, type FishFacing } from "./orientation";
import type { FishImagePool } from "./pool";
import { createSpineFish, type SpineFish } from "./spine";

/** Debug only — hitboxes are expensive and noisy at 100 fish. */
const SHOW_HITBOX = false;

export interface FishVisual {
	image: Phaser.GameObjects.Image | null;
	spine: SpineFish | null;
	hitbox: Phaser.GameObjects.Arc | null;
	shield: Phaser.GameObjects.Container | null;
	bubble: Phaser.GameObjects.Container | null;
	bubbleText: string;
	lastBubbleScale: number;
	nameplate: Phaser.GameObjects.Image | null;
	nameLabel: Phaser.GameObjects.Text | null;
	nameText: string;
	avatarInitial: Phaser.GameObjects.Text | null;
	nameTexKey: string;
	lastNameScale: number;
	radius: number;
	stage: EvolutionStage;
	color: number;
	texKey: string;
	imageBaseRadius: number;
	rx: number;
	ry: number;
	rot: number;
	facing: FishFacing;
	/** performance.now() when facing last flipped (dwell). */
	facingFlippedAtMs: number;
	phase: number;
	/** Last swim bob offset applied to the sprite. */
	bob: number;
	tx: number;
	ty: number;
	tvx: number;
	tvy: number;
}

/** Minimal host for comment bubbles (avoids circular import with sync). */
export interface BubbleHost {
	bubble: Phaser.GameObjects.Container | null;
	bubbleText: string;
	lastBubbleScale: number;
	rx: number;
	ry: number;
	radius: number;
	bob: number;
}

export function createFishVisual(
	scene: Phaser.Scene,
	pool: FishImagePool,
	x: number,
	y: number,
	vx: number,
	vy: number,
	worldRadius: number,
	stage: EvolutionStage,
	color: number,
	displayRadius: number,
): FishVisual {
	const texKey = fishDisplayTextureKey(scene, stage, color);
	const spine = createSpineFish(scene, x, y, stage);
	const image = spine ? null : pool.acquire(x, y, texKey);
	const imageBaseRadius = fishTextureBaseRadius(scene, texKey);
	const initialFacing: FishFacing = vx < -FISH_ANIM.facingSwitchSpeedX ? -1 : 1;
	const pose =
		vx * vx + vy * vy > FISH_ANIM.minSpeedSqForInitRot
			? fishOrientationFromVelocity(
					vx,
					vy,
					initialFacing,
					FISH_ANIM.facingSwitchSpeedX,
					FISH_ANIM.facingSwitchVerticalRatio,
					FISH_ANIM.maxPitch,
				)
			: { facing: initialFacing, pitch: 0 };
	const imageScale = displayRadius / imageBaseRadius;
	image?.setScale(imageScale * pose.facing, imageScale);
	image?.setRotation(pose.pitch);
	if (spine) {
		const spineScale = displayRadius / spine.baseRadius;
		spine.object.setScale(spineScale * pose.facing, spineScale);
		spine.object.setRotation(pose.pitch);
	}

	let hitbox: Phaser.GameObjects.Arc | null = null;
	if (SHOW_HITBOX) {
		hitbox = scene.add.circle(x, y, worldRadius, 0xffffff, 0).setDepth(3);
		hitbox.setStrokeStyle(1, 0xffffff, 0.35);
	}

	return {
		image,
		spine,
		hitbox,
		shield: null,
		bubble: null,
		bubbleText: "",
		lastBubbleScale: 0,
		nameplate: null,
		nameLabel: null,
		nameText: "",
		avatarInitial: null,
		nameTexKey: "",
		lastNameScale: 0,
		radius: displayRadius,
		stage,
		color,
		texKey,
		imageBaseRadius,
		rx: x,
		ry: y,
		rot: pose.pitch,
		facing: pose.facing,
		facingFlippedAtMs: 0,
		phase: Math.random() * Math.PI * 2,
		bob: 0,
		tx: x,
		ty: y,
		tvx: vx,
		tvy: vy,
	};
}

export function destroyFishVisual(
	visual: FishVisual,
	pool: FishImagePool,
): void {
	visual.bubble?.destroy(true);
	visual.bubble = null;
	destroyFishNameplate(pool.scene.textures, visual);
	visual.hitbox?.destroy();
	visual.shield?.destroy(true);
	visual.shield = null;
	visual.spine?.object.destroy();
	visual.spine = null;
	if (visual.image) pool.release(visual.image);
	visual.image = null;
}

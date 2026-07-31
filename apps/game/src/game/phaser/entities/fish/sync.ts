import type { Fish, GameState } from "@tanlabs/types";
import Phaser from "phaser";
import { advanceStreamedAxis, lerpAngle, smoothBlend } from "../../motion";
import type { RenderCtx } from "../../render-ctx";
import { FISH_ANIM, type FishAnimConfig } from "./anim";
import { commentBubbleScale, syncFishCommentBubble } from "./bubble";
import {
	fishDisplayTextureKey,
	fishTextureBaseRadius,
	STAGE_COLORS,
} from "./draw";
import { nameplateScreenFontPx, syncFishNameplate } from "./nameplate";
import { fishOrientationFromVelocity } from "./orientation";
import { createShieldBubble, syncShieldBubble } from "./shield-bubble";
import { setSpineFishAnimation, setSpineFishSkin } from "./spine";
import { createFishVisual, destroyFishVisual, type FishVisual } from "./visual";

const reelingFishIds = new Set<string>();
/** Cached 1/zoom so nameplates skip setScale when camera zoom is unchanged. */
let lastNameplateInvZoom = Number.NaN;

function isOnScreen(
	rx: number,
	ry: number,
	radius: number,
	worldView: Phaser.Geom.Rectangle,
	marginMul: number,
): boolean {
	const m = radius * marginMul;
	return (
		rx + m >= worldView.x &&
		ry + m >= worldView.y &&
		rx - m <= worldView.right &&
		ry - m <= worldView.bottom
	);
}

function collectReelingFishIds(state: Readonly<GameState>): Set<string> {
	reelingFishIds.clear();
	for (const id in state.hooks) {
		const hook = state.hooks[id];
		if (!hook) continue;
		if (
			hook.alive &&
			(hook.phase === "reeling" || hook.phase === "departing") &&
			hook.caughtFishId
		) {
			reelingFishIds.add(hook.caughtFishId);
		}
	}
	return reelingFishIds;
}

function applySwimPose(
	visual: FishVisual,
	fish: Fish,
	dt: number,
	anim: FishAnimConfig,
): void {
	const speedSq = visual.tvx * visual.tvx + visual.tvy * visual.tvy;
	const speed = Math.sqrt(speedSq);
	const rotBlend = smoothBlend(anim.rotSmooth, dt);
	if (speedSq > anim.minSpeedSqForTurn) {
		const now = performance.now();
		const prevFacing = visual.facing;
		const pose = fishOrientationFromVelocity(
			visual.tvx,
			visual.tvy,
			visual.facing,
			anim.facingSwitchSpeedX,
			anim.facingSwitchVerticalRatio,
			anim.maxPitch,
			{
				sinceFlipMs: now - visual.facingFlippedAtMs,
				dwellMs: anim.facingDwellMs,
				forceMul: anim.facingDwellForceMul,
			},
		);
		visual.facing = pose.facing;
		if (pose.facing !== prevFacing) visual.facingFlippedAtMs = now;
		visual.rot = lerpAngle(visual.rot, pose.pitch, rotBlend);
	}

	const swimHz =
		anim.swimHzBase + Math.min(anim.swimHzMax, speed * anim.swimHzSpeed);
	visual.phase += dt * swimHz;
	const wag = Math.sin(visual.phase);
	const bob =
		Math.sin(visual.phase * anim.bobPhaseScale) *
		(anim.bobAmpBase + visual.radius * anim.bobAmpRadius);
	const roll = wag * anim.wagRoll;
	const baseScale = visual.radius / visual.imageBaseRadius;
	visual.bob = bob;

	if (visual.spine) {
		const spineScale = visual.radius / visual.spine.baseRadius;
		visual.spine.object.setPosition(visual.rx, visual.ry + bob);
		visual.spine.object.setRotation(visual.rot + roll * 0.15 * visual.facing);
		visual.spine.object.setScale(spineScale * visual.facing, spineScale);
		visual.spine.object.animationState.timeScale = Phaser.Math.Clamp(
			0.75 + speed * 0.008,
			0.75,
			1.8,
		);
		setSpineFishAnimation(visual.spine, fish.aiState, speedSq);
	} else if (visual.image) {
		visual.image.setPosition(visual.rx, visual.ry + bob);
		visual.image.setRotation(visual.rot + roll * visual.facing);
		visual.image.setScale(
			baseScale * (1 + wag * anim.stretch) * visual.facing,
			baseScale * (1 - wag * anim.squash),
		);
	}
	if (visual.hitbox) {
		visual.hitbox.setPosition(visual.rx, visual.ry + bob);
	}
}

export function syncFishes(
	ctx: RenderCtx,
	fishGfx: Map<string, FishVisual>,
	state: Readonly<GameState>,
	anim: FishAnimConfig = FISH_ANIM,
): void {
	const { scene, dt, presentRadius, zoom, viewW, viewH, worldView, fishPool } =
		ctx;
	const posBlend = smoothBlend(anim.posSmooth, dt);
	const snapSq = anim.snapDist * anim.snapDist;
	const reelingIds = collectReelingFishIds(state);
	const bubbleScale = commentBubbleScale(zoom, viewW, viewH);
	const nameFontPx = nameplateScreenFontPx(viewW, viewH);
	const invZoom = 1 / Math.max(0.05, zoom);
	const zoomChanged = invZoom !== lastNameplateInvZoom;
	if (zoomChanged) lastNameplateInvZoom = invZoom;

	for (const id in state.fishes) {
		const fish = state.fishes[id];
		if (!fish) continue;
		let visual = fishGfx.get(fish.id);

		if (!fish.alive) {
			if (visual) {
				destroyFishVisual(visual, fishPool);
				fishGfx.delete(fish.id);
			}
			continue;
		}

		const color = STAGE_COLORS[fish.evolutionStage] ?? STAGE_COLORS[0]!;
		if (!visual) {
			visual = createFishVisual(
				scene,
				fishPool,
				fish.x,
				fish.y,
				fish.vx,
				fish.vy,
				fish.radius,
				fish.evolutionStage,
				color,
				presentRadius(fish.radius),
			);
			fishGfx.set(fish.id, visual);
		}

		visual.tx = fish.x;
		visual.ty = fish.y;
		visual.tvx = fish.vx;
		visual.tvy = fish.vy;

		if (visual.stage !== fish.evolutionStage || visual.color !== color) {
			visual.stage = fish.evolutionStage;
			visual.color = color;
			visual.texKey = fishDisplayTextureKey(scene, fish.evolutionStage, color);
			visual.imageBaseRadius = fishTextureBaseRadius(scene, visual.texKey);
			visual.image?.setTexture(visual.texKey);
			if (visual.spine) setSpineFishSkin(visual.spine, fish.evolutionStage);
		}

		const visualRadius = Math.round(presentRadius(fish.radius) * 2) / 2;
		if (visual.radius !== visualRadius) {
			visual.radius = visualRadius;
			visual.hitbox?.setRadius(fish.radius);
		}
	}

	for (const [id, visual] of fishGfx) {
		const fish = state.fishes[id] as Fish | undefined;
		if (!fish?.alive) {
			destroyFishVisual(visual, fishPool);
			fishGfx.delete(id);
			continue;
		}

		if (reelingIds.has(id)) {
			visual.rx = advanceStreamedAxis(
				visual.rx,
				visual.tx,
				visual.tvx,
				dt,
				anim.posSmooth,
			);
			visual.ry = advanceStreamedAxis(
				visual.ry,
				visual.ty,
				visual.tvy,
				dt,
				anim.posSmooth,
			);
		} else {
			const dx = visual.tx - visual.rx;
			const dy = visual.ty - visual.ry;
			if (dx * dx + dy * dy > snapSq) {
				visual.rx = visual.tx;
				visual.ry = visual.ty;
			} else {
				visual.rx += dx * posBlend;
				visual.ry += dy * posBlend;
			}
		}

		const onScreen =
			!worldView ||
			isOnScreen(
				visual.rx,
				visual.ry,
				visual.radius,
				worldView,
				anim.cullMargin,
			);

		if (!onScreen) {
			if (visual.image?.visible) visual.image.setVisible(false);
			if (visual.spine?.object.visible) visual.spine.object.setVisible(false);
			if (visual.spine?.object.active) visual.spine.object.setActive(false);
			if (visual.bubble?.visible) visual.bubble.setVisible(false);
			if (visual.nameplate?.visible) visual.nameplate.setVisible(false);
			if (visual.shield?.visible) visual.shield.setVisible(false);
			continue;
		}

		if (visual.image && !visual.image.visible) visual.image.setVisible(true);
		if (visual.image && !visual.image.active) visual.image.setActive(true);
		if (visual.spine && !visual.spine.object.visible) {
			visual.spine.object.setVisible(true);
		}
		if (visual.spine && !visual.spine.object.active) {
			visual.spine.object.setActive(true);
		}

		applySwimPose(visual, fish, dt, anim);
		const shielded = (fish.shieldUntilMs ?? 0) > state.timeMs;
		if (shielded) {
			if (!visual.shield) {
				visual.shield = createShieldBubble(scene, visual.rx, visual.ry);
			}
			syncShieldBubble(
				visual.shield,
				visual.rx,
				visual.ry + visual.bob,
				visual.radius,
				state.timeMs,
				(fish.shieldUntilMs ?? 0) - state.timeMs,
			);
		} else if (visual.shield) {
			visual.shield.destroy(true);
			visual.shield = null;
		}

		const nameClearance = syncFishNameplate(
			scene,
			visual,
			fish.id,
			fish.username,
			fish.level,
			nameFontPx,
			zoom,
			invZoom,
			zoomChanged,
		);

		if (fish.commentText || visual.bubble) {
			syncFishCommentBubble(
				scene,
				visual,
				fish,
				state.timeMs,
				bubbleScale,
				nameClearance,
			);
		}
	}
}

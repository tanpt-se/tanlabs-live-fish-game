import type { GameState } from "@tanlabs/types";
import Phaser from "phaser";
import { worldBackdropLayout } from "./backdrop-layout";
import { type BossVisual, preloadBossArt, syncBoss } from "./entities/boss";
import {
	bakeFishTextures,
	destroyFishVisual,
	FISH_SPINE_ENABLED,
	FishImagePool,
	type FishVisual,
	preloadFishArt,
	preloadFishSpineAssets,
	SpinePlugin,
	syncFishes,
} from "./entities/fish";
import {
	drawFocusSpotlight,
	FOCUS_SPOTLIGHT_DEPTH,
} from "./entities/focus-spotlight";
import { focusedFishPosition } from "./entities/focus-spotlight-motion";
import {
	bakeFoodTextures,
	destroyAllFoods,
	type FoodVisual,
	preloadFoodArt,
	syncFoods,
} from "./entities/food";
import {
	bakeHookTextures,
	destroyAllHooks,
	type HookVisual,
	preloadHookArt,
	syncHooks,
} from "./entities/hooks";
import {
	bakeTurtleTexture,
	destroyTurtleVisual,
	preloadTurtleArt,
	syncTurtle,
	type TurtleVisual,
} from "./entities/turtle";
import { fillRenderCtx, type RenderCtx } from "./render-ctx";

const FPS_REPORT_MS = 500;

interface Bubble {
	gfx: Phaser.GameObjects.Arc;
	speed: number;
	wobble: number;
	phase: number;
	age: number;
	lifetime: number;
	baseAlpha: number;
}

const OCEAN_BG_IMAGE_KEY = "ocean-bg-image";
const OCEAN_BG_IMAGE_URL = "/assets/ocean-bg-21x9.webp";

export class OceanScene extends Phaser.Scene {
	private fishGfx = new Map<string, FishVisual>();
	private foodGfx = new Map<string, FoodVisual>();
	private bossGfx: BossVisual | null = null;
	private turtleGfx: TurtleVisual | null = null;
	private hookGfx = new Map<string, HookVisual>();
	private hookLineGfx: Phaser.GameObjects.Graphics | null = null;
	private fishPool: FishImagePool | null = null;
	private readonly renderCtx = {} as RenderCtx;
	private latestState: Readonly<GameState> | null = null;
	private onFps: ((fps: number) => void) | null = null;
	private fpsReportAcc = 0;
	private bloodMoonMix = 0;
	private fittedWorldKey = "";
	private overviewZoom = 1;
	private overviewCx = 960;
	private overviewCy = 540;
	/** User-adjusted camera center (null = world center). */
	private userPanCx: number | null = null;
	private userPanCy: number | null = null;
	private isPanning = false;
	private panPointerId: number | null = null;
	private panLastScreenX = 0;
	private panLastScreenY = 0;
	private worldW = 1920;
	private worldH = 1080;
	/** Extra sprite scale so fish stay readable when the full tank is contain-fitted. */
	private presentBoost = 1;
	private readonly presentRadiusFn = (r: number) => this.presentRadius(r);
	private focusRing: Phaser.GameObjects.Graphics | null = null;
	private bubbles: Bubble[] = [];
	private bubbleSpawnInMs = 0;
	private bgMedia: Phaser.GameObjects.Image | null = null;

	constructor() {
		super("ocean");
	}

	init(data: { onFps?: (fps: number) => void }): void {
		this.onFps = data.onFps ?? null;
	}

	preload(): void {
		preloadFishArt(this);
		preloadFishSpineAssets(this);
		preloadFoodArt(this);
		preloadTurtleArt(this);
		preloadHookArt(this);
		preloadBossArt(this);
		this.load.image(OCEAN_BG_IMAGE_KEY, OCEAN_BG_IMAGE_URL);
	}

	create(): void {
		this.fishPool = new FishImagePool(this);
		bakeFishTextures(this);
		bakeTurtleTexture(this);
		bakeHookTextures(this);
		bakeFoodTextures(this);
		this.hookLineGfx = this.add.graphics().setDepth(5);
		this.drawOceanBackdrop(this.worldW, this.worldH);
		this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
		this.cameras.main.roundPixels = true;

		this.scale.on("resize", () => {
			this.fittedWorldKey = "";
			this.fitCameraToWorld();
		});
		this.setupCameraPanInput();
		this.fitCameraToWorld();
	}

	/** Drag to pan when the tank is cropped (common on tall phones). */
	private setupCameraPanInput(): void {
		this.input.addPointer(2);
		this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
			if (this.isCameraFocusActive(this.latestState)) return;
			if (this.isPanning) return;
			if (!this.canPanCamera()) return;
			this.isPanning = true;
			this.panPointerId = pointer.id;
			this.panLastScreenX = pointer.x;
			this.panLastScreenY = pointer.y;
		});
		this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
			if (!this.isPanning || pointer.id !== this.panPointerId) return;
			if (!pointer.isDown) {
				this.endCameraPan();
				return;
			}
			if (this.isCameraFocusActive(this.latestState)) {
				this.endCameraPan();
				return;
			}
			const cam = this.cameras.main;
			const zoom = Math.max(0.05, cam.zoom);
			const dx = (pointer.x - this.panLastScreenX) / zoom;
			const dy = (pointer.y - this.panLastScreenY) / zoom;
			this.panLastScreenX = pointer.x;
			this.panLastScreenY = pointer.y;
			if (dx === 0 && dy === 0) return;

			const next = this.clampCameraCenter(
				this.overviewCx - dx,
				this.overviewCy - dy,
			);
			this.userPanCx = next.x;
			this.userPanCy = next.y;
			this.overviewCx = next.x;
			this.overviewCy = next.y;
			cam.centerOn(next.x, next.y);
		});
		const end = (pointer: Phaser.Input.Pointer) => {
			if (pointer.id === this.panPointerId) this.endCameraPan();
		};
		this.input.on("pointerup", end);
		this.input.on("pointerupoutside", end);
		this.input.on("pointercancel", end);
	}

	private endCameraPan(): void {
		this.isPanning = false;
		this.panPointerId = null;
	}

	private canPanCamera(): boolean {
		const limits = this.cameraPanLimits();
		return (
			limits.maxX - limits.minX > 1 || limits.maxY - limits.minY > 1
		);
	}

	private cameraPanLimits(): {
		minX: number;
		maxX: number;
		minY: number;
		maxY: number;
	} {
		const zoom = Math.max(0.05, this.overviewZoom);
		const viewW = Math.max(1, this.scale.width);
		const viewH = Math.max(1, this.scale.height);
		const halfW = viewW / zoom / 2;
		const halfH = viewH / zoom / 2;
		const minX = Math.min(halfW, this.worldW / 2);
		const maxX = Math.max(this.worldW - halfW, this.worldW / 2);
		const minY = Math.min(halfH, this.worldH / 2);
		const maxY = Math.max(this.worldH - halfH, this.worldH / 2);
		return { minX, maxX, minY, maxY };
	}

	private clampCameraCenter(x: number, y: number): { x: number; y: number } {
		const { minX, maxX, minY, maxY } = this.cameraPanLimits();
		return {
			x: Phaser.Math.Clamp(x, minX, maxX),
			y: Phaser.Math.Clamp(y, minY, maxY),
		};
	}

	private clearBackdrop(): void {
		for (const b of this.bubbles) b.gfx.destroy();
		this.bubbles = [];
		this.bubbleSpawnInMs = 150 + Math.random() * 500;
		this.bgMedia?.destroy();
		this.bgMedia = null;
	}

	private layoutBackdrop(): void {
		const tint = this.bloodMoonTint();

		if (!this.bgMedia && this.textures.exists(OCEAN_BG_IMAGE_KEY)) {
			this.bgMedia = this.add
				.image(0, 0, OCEAN_BG_IMAGE_KEY)
				.setScrollFactor(1)
				.setDepth(-20)
				.setOrigin(0.5);
		}
		if (!this.bgMedia) return;

		const texW = Math.max(1, this.bgMedia.width || 1920);
		const texH = Math.max(1, this.bgMedia.height || 1080);
		const layout = worldBackdropLayout(this.worldW, this.worldH, texW, texH);
		this.bgMedia.setPosition(layout.x, layout.y);
		this.bgMedia.setScale(layout.scale);
		this.bgMedia.setTint(tint);
	}

	private bloodMoonTint(): number {
		const mix = Phaser.Math.Clamp(this.bloodMoonMix, 0, 1);
		return Phaser.Display.Color.GetColor(
			255,
			Math.round(255 + (102 - 255) * mix),
			Math.round(255 + (136 - 255) * mix),
		);
	}

	private drawOceanBackdrop(worldW: number, worldH: number): void {
		this.clearBackdrop();
		this.worldW = worldW;
		this.worldH = worldH;
		this.layoutBackdrop();
	}

	private spawnBubbleBurst(): void {
		const count = 1 + Math.floor(Math.random() * 4);
		const sourceX = Math.random() * this.worldW;
		for (let i = 0; i < count; i++) {
			const r = 2 + Math.pow(Math.random(), 1.7) * 8;
			const x = Phaser.Math.Clamp(
				sourceX + (Math.random() - 0.5) * 90,
				r,
				this.worldW - r,
			);
			const speed = 28 + Math.random() * 54;
			const baseAlpha = 0.18 + Math.random() * 0.24;
			const gfx = this.add
				.circle(
					x,
					this.worldH + r * (1.5 + Math.random()),
					r,
					0xc9f5ff,
					baseAlpha * 0.45,
				)
				.setStrokeStyle(Math.max(1, r * 0.2), 0xe8fbff, baseAlpha)
				.setBlendMode(Phaser.BlendModes.ADD)
				.setDepth(-5);
			this.bubbles.push({
				gfx,
				speed,
				wobble: 6 + Math.random() * 22,
				phase: Math.random() * Math.PI * 2,
				age: 0,
				lifetime: (this.worldH + r * 5) / speed,
				baseAlpha,
			});
		}
	}

	syncState(state: Readonly<GameState>): void {
		this.latestState = state;
		const worldW = state.config.width;
		const worldH = state.config.height;
		if (worldW !== this.worldW || worldH !== this.worldH) {
			this.drawOceanBackdrop(worldW, worldH);
			this.fittedWorldKey = "";
			this.fitCameraToWorld();
		}
	}

	private fitCameraToWorld(): void {
		const state = this.latestState;
		const worldW = state?.config.width ?? this.worldW;
		const worldH = state?.config.height ?? this.worldH;
		const viewW = Math.max(1, this.scale.width);
		const viewH = Math.max(1, this.scale.height);
		const key = `${worldW}x${worldH}@${viewW}x${viewH}`;
		if (key === this.fittedWorldKey) return;
		this.fittedWorldKey = key;

		this.cameras.main.setBounds(0, 0, worldW, worldH);
		const heightFit = viewH / worldH;
		const qZoom = Math.round(heightFit * 1000) / 1000;
		this.overviewZoom = qZoom;
		const preferred = this.clampCameraCenter(
			this.userPanCx ?? worldW / 2,
			this.userPanCy ?? worldH / 2,
		);
		this.overviewCx = preferred.x;
		this.overviewCy = preferred.y;
		if (this.userPanCx != null) this.userPanCx = preferred.x;
		if (this.userPanCy != null) this.userPanCy = preferred.y;
		this.refreshPresentBoost(viewW, viewH);

		const focusing = this.isCameraFocusActive(this.latestState);
		if (!focusing) {
			this.cameras.main.setZoom(qZoom);
			this.cameras.main.centerOn(preferred.x, preferred.y);
		}
		this.layoutBackdrop();
	}

	private refreshPresentBoost(viewW: number, viewH: number): void {
		const viewMin = Math.min(viewW, viewH);
		const zoom = Math.max(0.05, this.overviewZoom);
		const targetFryPx = Phaser.Math.Clamp(viewMin * 0.045, 24, 38);
		this.presentBoost = Phaser.Math.Clamp(targetFryPx / (12 * zoom), 1, 4.5);
	}

	private presentRadius(worldRadius: number): number {
		const boost = this.presentBoost;
		const t = Phaser.Math.Clamp((worldRadius - 12) / 90, 0, 1);
		const eased = t * t * (3 - 2 * t);
		const factor = Phaser.Math.Linear(
			boost,
			Math.max(1.08, Math.pow(boost, 0.42)),
			eased,
		);
		return worldRadius * factor * 0.5;
	}

	/** Called from outside when the host element size changes. */
	refitViewport(): void {
		this.fittedWorldKey = "";
		this.fitCameraToWorld();
	}

	private isCameraFocusActive(state: Readonly<GameState> | null): boolean {
		const focus = state?.cameraFocus;
		if (!focus || !state) return false;
		return state.timeMs < focus.untilMs;
	}

	private updateCameraFocus(state: Readonly<GameState>, dt: number): void {
		const cam = this.cameras.main;
		const focus = state.cameraFocus;
		const active =
			focus != null &&
			state.timeMs < focus.untilMs &&
			Boolean(state.fishes[focus.fishId]?.alive);

		let targetX = this.overviewCx;
		let targetY = this.overviewCy;
		let targetZoom = this.overviewZoom;

		if (active && focus) {
			const fish = state.fishes[focus.fishId]!;
			const visual = this.fishGfx.get(focus.fishId);
			targetX = visual?.rx ?? fish.x;
			targetY = visual?.ry ?? fish.y;
			targetZoom = this.overviewZoom * 1.95;
		}

		const blend = 1 - Math.exp(-dt * (active ? 3.2 : 2.4));
		const nextZoom = cam.zoom + (targetZoom - cam.zoom) * blend;
		cam.setZoom(nextZoom);
		if (active) {
			cam.centerOn(targetX, targetY);
		} else if (this.isPanning) {
			// Keep the camera under the user's finger; don't fight the drag.
			cam.centerOn(this.overviewCx, this.overviewCy);
		} else {
			const curX = cam.worldView.centerX;
			const curY = cam.worldView.centerY;
			cam.centerOn(
				curX + (targetX - curX) * blend,
				curY + (targetY - curY) * blend,
			);
		}
	}

	private syncCameraFocusOverlay(state: Readonly<GameState>): void {
		if (!this.focusRing) {
			this.focusRing = this.add.graphics().setDepth(FOCUS_SPOTLIGHT_DEPTH);
		}
		const ring = this.focusRing;
		ring.clear();
		const focus = state.cameraFocus;
		const active =
			focus != null &&
			state.timeMs < focus.untilMs &&
			Boolean(state.fishes[focus.fishId]?.alive);
		if (active && focus) {
			const fish = state.fishes[focus.fishId]!;
			const visual = this.fishGfx.get(focus.fishId);
			const { x, y } = focusedFishPosition(
				fish.x,
				fish.y,
				visual?.rx,
				visual?.ry,
				visual?.bob,
			);
			this.cameras.main.centerOn(x, y);
			drawFocusSpotlight(
				ring,
				x,
				y,
				visual?.radius ?? this.presentRadius(fish.radius),
				state.timeMs,
				focus.untilMs - state.timeMs,
			);
		}
	}

	update(_time: number, delta: number): void {
		const fps = Math.round(this.game.loop.actualFps);
		this.fpsReportAcc += delta;
		if (this.fpsReportAcc >= FPS_REPORT_MS) {
			this.fpsReportAcc = 0;
			this.onFps?.(fps);
		}

		const dt = Math.min(0.05, delta / 1000);
		this.bubbleSpawnInMs -= delta;
		if (this.bubbleSpawnInMs <= 0 && this.bubbles.length < 40) {
			this.spawnBubbleBurst();
			this.bubbleSpawnInMs = 280 + Math.random() * 1_050;
		}
		for (let index = this.bubbles.length - 1; index >= 0; index--) {
			const bubble = this.bubbles[index]!;
			bubble.age += dt;
			bubble.phase += dt * (1.1 + bubble.speed * 0.008);
			bubble.gfx.y -= bubble.speed * dt;
			bubble.gfx.x += Math.sin(bubble.phase) * bubble.wobble * dt;
			const progress = Phaser.Math.Clamp(bubble.age / bubble.lifetime, 0, 1);
			const fadeIn = Phaser.Math.Clamp(bubble.age / 0.4, 0, 1);
			const fadeOut = Phaser.Math.Clamp((1 - progress) / 0.14, 0, 1);
			bubble.gfx.setAlpha(bubble.baseAlpha * fadeIn * fadeOut);
			bubble.gfx.setScale(1 + Math.sin(bubble.phase * 1.7) * 0.08);
			if (progress >= 1 || bubble.gfx.y < -20) {
				bubble.gfx.destroy();
				this.bubbles.splice(index, 1);
			}
		}

		const state = this.latestState;
		if (!state) return;

		const bloodMoon = state.bloodMoonUntilMs > state.timeMs;
		const bloodMoonBlend = 1 - Math.exp(-2.4 * dt);
		this.bloodMoonMix +=
			((bloodMoon ? 1 : 0) - this.bloodMoonMix) * bloodMoonBlend;
		this.bgMedia?.setTint(this.bloodMoonTint());

		const ctx = this.renderCtx;
		this.updateCameraFocus(state, dt);
		fillRenderCtx(ctx, this, dt, this.presentRadiusFn, this.fishPool!);

		this.bossGfx = syncBoss(ctx, this.bossGfx, state);
		this.turtleGfx = syncTurtle(ctx, this.turtleGfx, state);
		syncFishes(ctx, this.fishGfx, state);
		this.syncCameraFocusOverlay(state);
		syncFoods(ctx, this.foodGfx, state);
		if (this.hookLineGfx) {
			syncHooks(ctx, this.hookGfx, state, this.hookLineGfx);
		}
	}

	shutdown(): void {
		const pool = this.fishPool;
		if (pool) {
			for (const visual of this.fishGfx.values()) {
				destroyFishVisual(visual, pool);
			}
			pool.clear();
		}
		destroyAllFoods(this.foodGfx);
		destroyAllHooks(this.hookGfx);
		this.bossGfx?.destroy();
		destroyTurtleVisual(this.turtleGfx);
		this.hookLineGfx?.destroy();
		this.focusRing?.destroy();
		this.clearBackdrop();
		this.fishGfx.clear();
		this.bossGfx = null;
		this.turtleGfx = null;
		this.hookLineGfx = null;
		this.fishPool = null;
		this.focusRing = null;
		this.latestState = null;
		this.onFps = null;
		this.fittedWorldKey = "";
		this.bloodMoonMix = 0;
		this.bubbleSpawnInMs = 0;
		this.endCameraPan();
		this.userPanCx = null;
		this.userPanCy = null;
	}
}

/** Ensures at most one Phaser.Game exists (avoids stacked canvases in dev). */
let activePhaserGame: Phaser.Game | null = null;

export function createPhaserGame(
	parent: HTMLElement,
	onFps: (fps: number) => void,
): Phaser.Game {
	if (activePhaserGame) {
		try {
			activePhaserGame.destroy(true);
		} catch {
			// ignore
		}
		activePhaserGame = null;
	}
	parent.replaceChildren();

	const width = Math.max(320, parent.clientWidth || 1280);
	const height = Math.max(240, parent.clientHeight || 720);

	const game = new Phaser.Game({
		type: Phaser.AUTO,
		parent,
		width,
		height,
		backgroundColor: "#00000000",
		transparent: true,
		fps: { target: 120, min: 30 },
		banner: false,
		render: {
			antialias: true,
			powerPreference: "high-performance",
			roundPixels: true,
			transparent: true,
		},
		plugins: {
			scene: FISH_SPINE_ENABLED
				? [
						{
							key: "spine.SpinePlugin",
							plugin: SpinePlugin,
							mapping: "spine",
						},
					]
				: [],
		},
		scale: {
			mode: Phaser.Scale.RESIZE,
			autoCenter: Phaser.Scale.CENTER_BOTH,
			expandParent: false,
			resizeInterval: 100,
		},
		scene: [],
	});

	activePhaserGame = game;
	game.events.once(Phaser.Core.Events.DESTROY, () => {
		if (activePhaserGame === game) activePhaserGame = null;
	});

	game.scene.add("ocean", OceanScene, true, { onFps });
	return game;
}

export function destroyPhaserGame(game: Phaser.Game | null | undefined): void {
	if (!game) return;
	try {
		game.destroy(true);
	} catch {
		// ignore
	}
	if (activePhaserGame === game) activePhaserGame = null;
}

export function getOceanScene(game: Phaser.Game): OceanScene | null {
	const scene = game.scene.getScene("ocean");
	return scene instanceof OceanScene ? scene : null;
}

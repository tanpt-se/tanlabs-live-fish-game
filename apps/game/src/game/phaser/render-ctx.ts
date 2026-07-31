import type Phaser from "phaser";
import type { FishImagePool } from "./entities/fish/pool";

/** Shared per-frame render context passed to every entity sync. */
export interface RenderCtx {
	scene: Phaser.Scene;
	dt: number;
	presentRadius: (worldRadius: number) => number;
	zoom: number;
	viewW: number;
	viewH: number;
	/** Camera world view for culling (null = skip cull). */
	worldView: Phaser.Geom.Rectangle | null;
	fishPool: FishImagePool;
}

/** Mutate an existing ctx in place — avoids per-frame object allocation. */
export function fillRenderCtx(
	ctx: RenderCtx,
	scene: Phaser.Scene,
	dt: number,
	presentRadius: (worldRadius: number) => number,
	fishPool: FishImagePool,
): void {
	const cam = scene.cameras.main;
	ctx.scene = scene;
	ctx.dt = dt;
	ctx.presentRadius = presentRadius;
	ctx.zoom = cam.zoom;
	ctx.viewW = scene.scale.width;
	ctx.viewH = scene.scale.height;
	ctx.worldView = cam.worldView;
	ctx.fishPool = fishPool;
}

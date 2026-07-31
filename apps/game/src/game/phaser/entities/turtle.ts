import {
	TURTLE_MOUTH_OFFSET,
	TURTLE_MOUTH_RADIUS,
	TURTLE_SUCTION_HALF_WIDTH,
	TURTLE_SUCTION_LENGTH,
} from "@tanlabs/game-engine";
import type { GameState, Turtle } from "@tanlabs/types";
import Phaser from "phaser";
import { MOTION_DEFAULTS, smoothBlend } from "../motion";
import type { RenderCtx } from "../render-ctx";

export const TURTLE_TEX = "sea-turtle-v2";
export const TURTLE_FLIPPER_TEX = "sea-turtle-flipper-v2";
export const TURTLE_TEX_BASE = 56;
const TURTLE_ART_URL = "/assets/entities/turtle/sea-turtle-body-v3.png";
const TURTLE_FLIPPER_ART_URL =
	"/assets/entities/turtle/sea-turtle-flipper-v2.png";

export const TURTLE_ANIM = {
	...MOTION_DEFAULTS,
	phaseHzBase: 1.4,
	phaseHzSpeed: 0.02,
	phaseHzMax: 1.6,
	bobAmpBase: 2.2,
	bobAmpRadius: 0.03,
	roll: 0.06,
	stretch: 0.02,
	squash: 0.015,
	cullMargin: 6,
	depth: 4,
} as const;

export type TurtleAnimConfig = typeof TURTLE_ANIM;

interface TurtleFlipperVisual {
	image: Phaser.GameObjects.Image;
	baseAngle: number;
	amplitude: number;
	phaseOffset: number;
}

export interface TurtleVisual {
	root: Phaser.GameObjects.Container;
	body: Phaser.GameObjects.Image;
	flippers: TurtleFlipperVisual[];
	suction: Phaser.GameObjects.Graphics;
	rx: number;
	ry: number;
	tx: number;
	ty: number;
	tvx: number;
	phase: number;
	imageBaseRadius: number;
}

export function preloadTurtleArt(scene: Phaser.Scene): void {
	scene.load.image(TURTLE_TEX, TURTLE_ART_URL);
	scene.load.image(TURTLE_FLIPPER_TEX, TURTLE_FLIPPER_ART_URL);
}

function turtleTextureBaseRadius(scene: Phaser.Scene): number {
	const frame = scene.textures.getFrame(TURTLE_TEX);
	return frame.width > 512 ? frame.height * 0.5 : TURTLE_TEX_BASE;
}

function canvasEllipse(
	ctx: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	rx: number,
	ry: number,
): void {
	ctx.beginPath();
	ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
}

function drawTurtleFlipper(
	ctx: CanvasRenderingContext2D,
	ox: number,
	oy: number,
	angle: number,
	len: number,
	width: number,
	fill: CanvasGradient | string,
): void {
	ctx.save();
	ctx.translate(ox, oy);
	ctx.rotate(angle);
	ctx.beginPath();
	ctx.moveTo(0, 0);
	ctx.bezierCurveTo(
		len * 0.25,
		-width * 0.85,
		len * 0.7,
		-width * 0.55,
		len,
		0,
	);
	ctx.bezierCurveTo(len * 0.7, width * 0.45, len * 0.25, width * 0.75, 0, 0);
	ctx.closePath();
	ctx.fillStyle = fill;
	ctx.fill();
	ctx.strokeStyle = "rgba(20, 55, 35, 0.35)";
	ctx.lineWidth = Math.max(1, len * 0.04);
	ctx.stroke();
	ctx.strokeStyle = "rgba(255,255,255,0.18)";
	ctx.lineWidth = Math.max(0.8, len * 0.03);
	ctx.beginPath();
	ctx.moveTo(len * 0.12, 0);
	ctx.quadraticCurveTo(len * 0.5, -width * 0.15, len * 0.88, -width * 0.05);
	ctx.stroke();
	ctx.restore();
}

export function drawTurtleOnCanvas(
	ctx: CanvasRenderingContext2D,
	r: number,
	ox: number,
	oy: number,
): void {
	const shellRx = r * 0.95;
	const shellRy = r * 0.72;

	ctx.save();
	ctx.fillStyle = "rgba(8, 30, 40, 0.22)";
	canvasEllipse(
		ctx,
		ox + r * 0.04,
		oy + r * 0.18,
		shellRx * 1.05,
		shellRy * 0.85,
	);
	ctx.fill();
	ctx.restore();

	const flipGrad = ctx.createLinearGradient(0, -r, 0, r);
	flipGrad.addColorStop(0, "#5cb87a");
	flipGrad.addColorStop(0.55, "#3d8f5a");
	flipGrad.addColorStop(1, "#2a6a42");
	drawTurtleFlipper(
		ctx,
		ox - r * 0.35,
		oy - r * 0.42,
		-2.35,
		r * 0.85,
		r * 0.32,
		flipGrad,
	);
	drawTurtleFlipper(
		ctx,
		ox - r * 0.35,
		oy + r * 0.42,
		2.35,
		r * 0.85,
		r * 0.32,
		flipGrad,
	);
	drawTurtleFlipper(
		ctx,
		ox + r * 0.28,
		oy - r * 0.38,
		-1.05,
		r * 1.05,
		r * 0.34,
		flipGrad,
	);
	drawTurtleFlipper(
		ctx,
		ox + r * 0.28,
		oy + r * 0.38,
		1.05,
		r * 1.05,
		r * 0.34,
		flipGrad,
	);

	ctx.beginPath();
	ctx.moveTo(ox - shellRx * 0.92, oy);
	ctx.quadraticCurveTo(ox - r * 1.15, oy - r * 0.08, ox - r * 1.28, oy);
	ctx.quadraticCurveTo(ox - r * 1.15, oy + r * 0.08, ox - shellRx * 0.92, oy);
	ctx.closePath();
	ctx.fillStyle = "#3d8f5a";
	ctx.fill();

	const belly = ctx.createRadialGradient(
		ox,
		oy + r * 0.1,
		r * 0.1,
		ox,
		oy,
		r * 1.1,
	);
	belly.addColorStop(0, "#c8e6a8");
	belly.addColorStop(0.55, "#8fbf6a");
	belly.addColorStop(1, "#4a8a55");
	canvasEllipse(ctx, ox, oy + r * 0.06, shellRx * 1.02, shellRy * 0.95);
	ctx.fillStyle = belly;
	ctx.fill();

	const shell = ctx.createRadialGradient(
		ox - r * 0.15,
		oy - r * 0.25,
		r * 0.08,
		ox,
		oy,
		r * 1.15,
	);
	shell.addColorStop(0, "#7dcb8e");
	shell.addColorStop(0.35, "#4aa86a");
	shell.addColorStop(0.75, "#2f7a4c");
	shell.addColorStop(1, "#1e5234");
	canvasEllipse(ctx, ox, oy - r * 0.04, shellRx, shellRy);
	ctx.fillStyle = shell;
	ctx.fill();

	ctx.strokeStyle = "rgba(18, 55, 32, 0.55)";
	ctx.lineWidth = Math.max(1.5, r * 0.055);
	canvasEllipse(ctx, ox, oy - r * 0.04, shellRx, shellRy);
	ctx.stroke();

	ctx.save();
	ctx.beginPath();
	ctx.ellipse(
		ox,
		oy - r * 0.04,
		shellRx * 0.92,
		shellRy * 0.88,
		0,
		0,
		Math.PI * 2,
	);
	ctx.clip();
	ctx.strokeStyle = "rgba(20, 60, 35, 0.45)";
	ctx.lineWidth = Math.max(1, r * 0.045);
	ctx.fillStyle = "rgba(255, 255, 220, 0.06)";

	const plates: Array<[number, number, number, number]> = [
		[0, -0.08, 0.32, 0.28],
		[-0.38, -0.12, 0.28, 0.24],
		[0.38, -0.12, 0.28, 0.24],
		[-0.55, 0.18, 0.26, 0.22],
		[0, 0.22, 0.3, 0.24],
		[0.55, 0.18, 0.26, 0.22],
		[-0.22, -0.42, 0.24, 0.18],
		[0.22, -0.42, 0.24, 0.18],
	];
	for (const [dx, dy, prx, pry] of plates) {
		canvasEllipse(ctx, ox + r * dx, oy + r * dy, r * prx, r * pry);
		ctx.fill();
		ctx.stroke();
	}
	ctx.strokeStyle = "rgba(255,255,255,0.12)";
	ctx.lineWidth = Math.max(0.8, r * 0.03);
	ctx.beginPath();
	ctx.moveTo(ox - r * 0.55, oy - r * 0.05);
	ctx.quadraticCurveTo(ox, oy - r * 0.35, ox + r * 0.55, oy - r * 0.05);
	ctx.stroke();
	ctx.restore();

	ctx.save();
	ctx.globalAlpha = 0.35;
	const shine = ctx.createRadialGradient(
		ox - r * 0.25,
		oy - r * 0.35,
		0,
		ox - r * 0.1,
		oy - r * 0.2,
		r * 0.55,
	);
	shine.addColorStop(0, "#ffffff");
	shine.addColorStop(1, "rgba(255,255,255,0)");
	canvasEllipse(ctx, ox - r * 0.18, oy - r * 0.28, r * 0.45, r * 0.22);
	ctx.fillStyle = shine;
	ctx.fill();
	ctx.restore();

	const skin = ctx.createLinearGradient(
		ox + r * 0.6,
		oy - r * 0.2,
		ox + r * 1.35,
		oy + r * 0.2,
	);
	skin.addColorStop(0, "#6ec48a");
	skin.addColorStop(0.5, "#4cae6e");
	skin.addColorStop(1, "#3a8f58");
	canvasEllipse(ctx, ox + r * 0.78, oy + r * 0.02, r * 0.28, r * 0.2);
	ctx.fillStyle = skin;
	ctx.fill();
	canvasEllipse(ctx, ox + r * 1.05, oy, r * 0.34, r * 0.26);
	ctx.fill();

	ctx.fillStyle = "rgba(30, 80, 45, 0.35)";
	canvasEllipse(ctx, ox + r * 0.95, oy + r * 0.08, r * 0.06, r * 0.045);
	ctx.fill();
	canvasEllipse(ctx, ox + r * 1.12, oy + r * 0.1, r * 0.05, r * 0.035);
	ctx.fill();

	const eyeX = ox + r * 1.18;
	const eyeY = oy - r * 0.06;
	const eyeR = r * 0.09;
	ctx.fillStyle = "#ffffff";
	ctx.beginPath();
	ctx.arc(eyeX, eyeY, eyeR, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#142820";
	ctx.beginPath();
	ctx.arc(eyeX + eyeR * 0.25, eyeY, eyeR * 0.52, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "#ffffff";
	ctx.beginPath();
	ctx.arc(eyeX + eyeR * 0.05, eyeY - eyeR * 0.28, eyeR * 0.22, 0, Math.PI * 2);
	ctx.fill();

	ctx.beginPath();
	ctx.moveTo(ox + r * 1.32, oy + r * 0.02);
	ctx.quadraticCurveTo(
		ox + r * 1.48,
		oy + r * 0.04,
		ox + r * 1.38,
		oy + r * 0.12,
	);
	ctx.quadraticCurveTo(
		ox + r * 1.28,
		oy + r * 0.1,
		ox + r * 1.32,
		oy + r * 0.02,
	);
	ctx.closePath();
	ctx.fillStyle = "#2f6b45";
	ctx.fill();
}

export function bakeTurtleTexture(scene: Phaser.Scene): void {
	if (scene.textures.exists(TURTLE_TEX)) return;
	const r = TURTLE_TEX_BASE;
	const w = Math.ceil(r * 3.2);
	const h = Math.ceil(r * 2.6);
	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	drawTurtleOnCanvas(ctx, r, w * 0.48, h * 0.5);
	scene.textures.addCanvas(TURTLE_TEX, canvas);
}

export function createTurtleVisual(
	scene: Phaser.Scene,
	turtle: Turtle,
	displayRadius: number,
): TurtleVisual {
	const root = scene.add
		.container(turtle.x, turtle.y)
		.setDepth(TURTLE_ANIM.depth);
	const createFlipper = (
		x: number,
		y: number,
		scale: number,
		baseAngle: number,
		amplitude: number,
		phaseOffset: number,
		alpha = 1,
	) => {
		const image = scene.add
			.image(x, y, TURTLE_FLIPPER_TEX)
			.setOrigin(0.16, 0.5)
			.setScale(scale)
			.setAlpha(alpha);
		return { image, baseAngle, amplitude, phaseOffset };
	};
	const farRear = createFlipper(
		-310,
		62,
		0.44,
		2.58,
		0.16,
		Math.PI * 0.8,
		0.58,
	);
	const farFront = createFlipper(154, 65, 0.5, 0.62, 0.2, Math.PI, 0.62);
	const body = scene.add.image(0, 0, TURTLE_TEX);
	const nearRear = createFlipper(-318, 88, 0.56, 2.24, 0.22, Math.PI);
	const nearFront = createFlipper(162, 88, 0.66, 0.82, 0.28, 0);
	const flippers = [farRear, farFront, nearRear, nearFront];
	root.add([
		farRear.image,
		farFront.image,
		nearRear.image,
		nearFront.image,
		body,
	]);
	const imageBaseRadius = turtleTextureBaseRadius(scene);
	root.setScale(displayRadius / imageBaseRadius);
	const suction = scene.add.graphics().setDepth(TURTLE_ANIM.depth - 1);
	return {
		root,
		body,
		flippers,
		suction,
		rx: turtle.x,
		ry: turtle.y,
		tx: turtle.x,
		ty: turtle.y,
		tvx: turtle.vx,
		phase: Math.random() * Math.PI * 2,
		imageBaseRadius,
	};
}

export function destroyTurtleVisual(visual: TurtleVisual | null): void {
	visual?.root.destroy(true);
	visual?.suction.destroy();
}

export function syncTurtle(
	ctx: RenderCtx,
	turtleGfx: TurtleVisual | null,
	state: Readonly<GameState>,
	anim: TurtleAnimConfig = TURTLE_ANIM,
): TurtleVisual | null {
	if (!state.turtle?.alive) {
		if (turtleGfx) {
			destroyTurtleVisual(turtleGfx);
		}
		return null;
	}

	const { scene, dt, presentRadius, worldView } = ctx;
	const turtle = state.turtle;
	let tv = turtleGfx;
	if (!tv) {
		tv = createTurtleVisual(scene, turtle, presentRadius(turtle.radius));
	}

	tv.tx = turtle.x;
	tv.ty = turtle.y;
	tv.tvx = turtle.vx;

	const tBlend = smoothBlend(anim.posSmooth, dt);
	const snapSq = anim.snapDist * anim.snapDist;
	const tdx = tv.tx - tv.rx;
	const tdy = tv.ty - tv.ry;
	if (tdx * tdx + tdy * tdy > snapSq) {
		tv.rx = tv.tx;
		tv.ry = tv.ty;
	} else {
		tv.rx += tdx * tBlend;
		tv.ry += tdy * tBlend;
	}

	const displayR = presentRadius(turtle.radius);
	if (
		worldView &&
		(tv.rx + displayR * anim.cullMargin < worldView.x ||
			tv.ry + displayR * anim.cullMargin < worldView.y ||
			tv.rx - displayR * anim.cullMargin > worldView.right ||
			tv.ry - displayR * anim.cullMargin > worldView.bottom)
	) {
		if (tv.root.visible) tv.root.setVisible(false);
		if (tv.suction.visible) tv.suction.setVisible(false);
		return tv;
	}

	if (!tv.root.visible) tv.root.setVisible(true);
	if (!tv.suction.visible) tv.suction.setVisible(true);

	const speed = Math.hypot(turtle.vx, turtle.vy);
	tv.phase +=
		dt *
		(anim.phaseHzBase + Math.min(anim.phaseHzMax, speed * anim.phaseHzSpeed));
	const stroke = Math.sin(tv.phase);
	const bob = stroke * (anim.bobAmpBase + turtle.radius * anim.bobAmpRadius);
	const roll = stroke * anim.roll;
	const baseScale = displayR / tv.imageBaseRadius;
	const direction = turtle.vx >= 0 ? 1 : -1;
	tv.root.setScale(
		baseScale * direction * (1 + stroke * anim.stretch),
		baseScale * (1 - stroke * anim.squash),
	);
	tv.root.setRotation(roll * direction);
	tv.root.setPosition(tv.rx, tv.ry + bob);
	for (const flipper of tv.flippers) {
		const paddle = Math.sin(tv.phase * 1.9 + flipper.phaseOffset);
		flipper.image.setRotation(flipper.baseAngle + paddle * flipper.amplitude);
		flipper.image.setScale(
			flipper.image.scaleX,
			Math.max(0.32, Math.abs(flipper.image.scaleX)) *
				(1 - Math.abs(paddle) * 0.12),
		);
	}

	const mouthX = tv.rx + direction * turtle.radius * TURTLE_MOUTH_OFFSET;
	const mouthY = tv.ry + bob;
	const coneLength = turtle.radius * TURTLE_SUCTION_LENGTH;
	const endX = mouthX + direction * coneLength;
	const mouthHalfWidth = turtle.radius * TURTLE_MOUTH_RADIUS;
	const endHalfWidth = turtle.radius * TURTLE_SUCTION_HALF_WIDTH;
	const pulse = 0.5 + 0.5 * Math.sin(tv.phase * 2.1);
	tv.suction.clear();
	tv.suction.fillStyle(0x6cefff, 0.075 + pulse * 0.035);
	tv.suction.beginPath();
	tv.suction.moveTo(mouthX, mouthY - mouthHalfWidth);
	tv.suction.lineTo(endX, mouthY - endHalfWidth);
	tv.suction.lineTo(endX, mouthY + endHalfWidth);
	tv.suction.lineTo(mouthX, mouthY + mouthHalfWidth);
	tv.suction.closePath();
	tv.suction.fillPath();
	tv.suction.lineStyle(2, 0xa8f7ff, 0.2 + pulse * 0.1);
	tv.suction.strokePath();
	tv.suction.lineStyle(2, 0xc9fbff, 0.14 + pulse * 0.1);
	for (const lane of [-0.58, 0, 0.58]) {
		tv.suction.beginPath();
		tv.suction.moveTo(endX, mouthY + lane * endHalfWidth);
		tv.suction.lineTo(
			mouthX + direction * coneLength * 0.46,
			mouthY + lane * mouthHalfWidth * 1.6,
		);
		tv.suction.lineTo(mouthX, mouthY + lane * mouthHalfWidth);
		tv.suction.strokePath();
	}
	return tv;
}

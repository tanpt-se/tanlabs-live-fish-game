import Phaser from "phaser";

const CRAB_BODY_KEY = "food-crab-body-v2";
const CRAB_BODY_URL = "/assets/entities/food/crab-body-v2.png";
const CRAB_BASE_RADIUS = 52;

export interface CrabFoodVisual {
	root: Phaser.GameObjects.Container;
	body: Phaser.GameObjects.Image;
	legs: Phaser.GameObjects.Graphics[];
	scale: number;
}

export function preloadCrabFoodArt(scene: Phaser.Scene): void {
	scene.load.image(CRAB_BODY_KEY, CRAB_BODY_URL);
}

function drawLeg(
	leg: Phaser.GameObjects.Graphics,
	side: number,
	index: number,
	step: number,
): void {
	const rootX = side * (19 + index * 8);
	const rootY = 12 + index * 3;
	const lift = Math.max(0, Math.sin(step)) * 6;
	const reach = Math.cos(step) * 7;
	const kneeX = rootX + side * (14 + reach);
	const kneeY = 25 - lift;
	const footX = kneeX + side * (12 - reach * 0.35);
	const footY = 42 - lift * 0.22;

	leg.clear();
	leg.lineStyle(7, 0x8f1d18, 1);
	leg.beginPath();
	leg.moveTo(rootX, rootY);
	leg.lineTo(kneeX, kneeY);
	leg.lineTo(footX, footY);
	leg.strokePath();
	leg.lineStyle(3.5, 0xff5c35, 1);
	leg.beginPath();
	leg.moveTo(rootX, rootY - 1);
	leg.lineTo(kneeX, kneeY - 1);
	leg.lineTo(footX, footY - 1);
	leg.strokePath();
}

export function createCrabFoodVisual(
	scene: Phaser.Scene,
	x: number,
	y: number,
	displayRadius: number,
	depth: number,
): CrabFoodVisual {
	const root = scene.add.container(x, y).setDepth(depth);
	const shadow = scene.add
		.ellipse(0, 40, 88, 15, 0x02131c, 0.32)
		.setStrokeStyle(1, 0x70d9e8, 0.12);
	const legs = Array.from({ length: 6 }, (_, index) => {
		const leg = scene.add.graphics();
		const side = index < 3 ? -1 : 1;
		drawLeg(leg, side, index % 3, index * Math.PI);
		return leg;
	});
	const body = scene.add.image(0, -3, CRAB_BODY_KEY).setDisplaySize(104, 104);
	root.add([shadow, ...legs, body]);
	const scale = displayRadius / CRAB_BASE_RADIUS;
	root.setScale(scale);
	return { root, body, legs, scale };
}

export function resizeCrabFood(
	visual: CrabFoodVisual,
	displayRadius: number,
): void {
	visual.scale = displayRadius / CRAB_BASE_RADIUS;
}

export function syncCrabFood(
	visual: CrabFoodVisual,
	x: number,
	y: number,
	phase: number,
	vx: number,
): void {
	const direction = vx < 0 ? -1 : 1;
	visual.root.setPosition(x, y);
	visual.root.setScale(direction * visual.scale, visual.scale);
	visual.body.setY(-3 - Math.abs(Math.sin(phase * 3.2)) * 1.6);
	visual.body.setRotation(Math.sin(phase * 1.6) * 0.025);
	for (let index = 0; index < visual.legs.length; index++) {
		const side = index < 3 ? -1 : 1;
		const legIndex = index % 3;
		const step = phase * 4 + legIndex * Math.PI + (side > 0 ? Math.PI : 0);
		drawLeg(visual.legs[index]!, side, legIndex, step);
	}
}

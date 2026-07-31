import Phaser from "phaser";
import { shieldFadeAlpha } from "./shield-fade";

const BASE_RADIUS = 32;

export function createShieldBubble(
	scene: Phaser.Scene,
	x: number,
	y: number,
): Phaser.GameObjects.Container {
	const halo = scene.add
		.circle(0, 0, BASE_RADIUS * 1.08, 0x28dfff, 0.07)
		.setStrokeStyle(2.4, 0x6cefff, 0.38);
	const membrane = scene.add
		.circle(0, 0, BASE_RADIUS, 0x83efff, 0.1)
		.setStrokeStyle(1.8, 0xc8fbff, 0.8);
	const innerGlow = scene.add
		.circle(0, 0, BASE_RADIUS * 0.9, 0x79e8ff, 0.035)
		.setStrokeStyle(1, 0x49d8ff, 0.28);
	const shine = scene.add.graphics();
	shine.lineStyle(3.2, 0xffffff, 0.82);
	shine.beginPath();
	shine.arc(
		-BASE_RADIUS * 0.08,
		-BASE_RADIUS * 0.04,
		BASE_RADIUS * 0.76,
		Math.PI * 1.08,
		Math.PI * 1.48,
	);
	shine.strokePath();
	shine.lineStyle(1.8, 0xbaf8ff, 0.62);
	shine.beginPath();
	shine.arc(
		BASE_RADIUS * 0.08,
		BASE_RADIUS * 0.08,
		BASE_RADIUS * 0.82,
		Math.PI * 0.03,
		Math.PI * 0.28,
	);
	shine.strokePath();
	shine.setBlendMode(Phaser.BlendModes.ADD);

	const glintLarge = scene.add.circle(
		-BASE_RADIUS * 0.48,
		-BASE_RADIUS * 0.47,
		BASE_RADIUS * 0.09,
		0xffffff,
		0.88,
	);
	const glintSmall = scene.add.circle(
		-BASE_RADIUS * 0.31,
		-BASE_RADIUS * 0.65,
		BASE_RADIUS * 0.045,
		0xffffff,
		0.72,
	);
	const sparkle = scene.add.circle(
		BASE_RADIUS * 0.58,
		-BASE_RADIUS * 0.25,
		BASE_RADIUS * 0.035,
		0xc8fbff,
		0.66,
	);

	return scene.add
		.container(x, y, [
			halo,
			membrane,
			innerGlow,
			shine,
			glintLarge,
			glintSmall,
			sparkle,
		])
		.setDepth(4);
}

export function syncShieldBubble(
	bubble: Phaser.GameObjects.Container,
	x: number,
	y: number,
	radius: number,
	timeMs: number,
	remainingMs: number,
): void {
	const phase = timeMs / 280;
	const pulse = Math.sin(phase) * 0.025;
	const scale = (radius * 1.3) / BASE_RADIUS;
	bubble
		.setVisible(true)
		.setPosition(x, y)
		.setScale(scale * (1 + pulse), scale * (1 - pulse * 0.65))
		.setRotation(Math.sin(phase * 0.47) * 0.025)
		.setAlpha(shieldFadeAlpha(remainingMs));
}

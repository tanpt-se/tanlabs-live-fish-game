import Phaser from "phaser";
import { focusSpotlightFrame } from "./focus-spotlight-motion";

export const FOCUS_SPOTLIGHT_DEPTH = 23;

export function drawFocusSpotlight(
	graphics: Phaser.GameObjects.Graphics,
	x: number,
	y: number,
	fishRadius: number,
	timeMs: number,
	remainingMs: number,
): void {
	const frame = focusSpotlightFrame(timeMs, fishRadius, remainingMs);
	const { radius, pulse, scan, rotation, alpha } = frame;
	const outerRadius = radius + 12;
	const glowAlpha = alpha * (0.08 + pulse * 0.04);

	graphics.clear();
	graphics.fillStyle(0x4de8ff, alpha * 0.035);
	graphics.fillCircle(x, y, radius * 1.18);
	graphics.lineStyle(12, 0x38d9ff, glowAlpha);
	graphics.strokeCircle(x, y, outerRadius);
	graphics.lineStyle(2.4, 0xbff9ff, alpha * (0.62 + pulse * 0.22));
	graphics.strokeCircle(x, y, radius);
	graphics.lineStyle(1.2, 0xffdc73, alpha * 0.68);
	graphics.strokeCircle(x, y, outerRadius + 5);

	graphics.lineStyle(4, 0x5ceaff, alpha * 0.9);
	for (let index = 0; index < 4; index++) {
		const start = rotation + index * (Math.PI / 2);
		graphics.beginPath();
		graphics.arc(x, y, outerRadius, start, start + Math.PI * 0.3);
		graphics.strokePath();
	}

	graphics.lineStyle(2.5, 0xffde73, alpha * 0.82);
	for (let index = 0; index < 8; index++) {
		const angle = -rotation * 0.65 + index * (Math.PI / 4);
		const inner = outerRadius + 8;
		const outer = inner + (index % 2 === 0 ? 8 : 4);
		graphics.beginPath();
		graphics.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
		graphics.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
		graphics.strokePath();
	}

	const scanRadius = radius * (0.7 + scan * 0.65);
	graphics.lineStyle(2, 0xffffff, alpha * (1 - scan) * 0.48);
	graphics.strokeCircle(x, y, scanRadius);
}

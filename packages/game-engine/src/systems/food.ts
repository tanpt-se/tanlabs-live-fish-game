import type { GameState } from "@tanlabs/types";
import { crabEdgeSpawn, crabGroundY, SHIELD_FOOD_KIND } from "./food-catalog";

const WOBBLE_HZ = 1.6;

/**
 * Drift + sink food pellets. Wrap horizontally; resurface at the top when
 * they sink past the tank floor so motion feels continuous.
 */
export function updateFoods(
	state: GameState,
	dtSec: number,
	rng: () => number,
): void {
	const { width, height } = state.config;
	const margin = 20;

	for (const food of Object.values(state.foods)) {
		if (!food.alive) continue;

		food.phase += dtSec * WOBBLE_HZ;
		if (food.kind === "crab") {
			const direction = food.vx < 0 ? -1 : 1;
			const pace = 0.88 + Math.sin(food.phase * 4) * 0.12;
			food.vx = direction * Math.max(1, food.driftSpeed);
			food.x += food.vx * pace * dtSec;
			food.y = crabGroundY(height, food.radius);
			if (
				(food.vx < 0 && food.x <= food.radius) ||
				(food.vx > 0 && food.x >= width - food.radius)
			) {
				const edge = crabEdgeSpawn(width, food.radius, food.driftSpeed, rng);
				food.x = edge.x;
				food.vx = edge.vx;
				food.phase = rng() * Math.PI * 2;
			}
			continue;
		}
		if (food.kind === SHIELD_FOOD_KIND) {
			const sway = Math.sin(food.phase * 1.35) * food.wobble;
			food.vy = -Math.max(1, food.sinkSpeed);
			food.x += (food.vx + sway) * dtSec;
			food.y += food.vy * dtSec;
			if (food.x < food.radius) {
				food.x = food.radius;
				food.vx = Math.abs(food.vx);
			} else if (food.x > width - food.radius) {
				food.x = width - food.radius;
				food.vx = -Math.abs(food.vx);
			}
			if (food.y < -food.radius * 2) {
				food.y = height + food.radius * 2 + rng() * 30;
				food.x = margin + rng() * Math.max(1, width - margin * 2);
				food.vx = (rng() * 2 - 1) * food.driftSpeed * 0.4;
				food.phase = rng() * Math.PI * 2;
			}
			continue;
		}
		const sway = Math.sin(food.phase) * food.wobble;
		if (food.kind === "shrimp") {
			const kick = Math.max(0, Math.sin(food.phase * 4.8)) ** 5;
			const direction = food.vx < 0 ? -1 : 1;
			food.x += (food.vx + sway + direction * kick * food.wobble * 2.2) * dtSec;
			food.y += food.vy * (0.82 + kick * 0.18) * dtSec;
		} else if (food.kind === "squid") {
			const pulse = Math.max(0, Math.sin(food.phase * 3.2)) ** 4;
			food.x += (food.vx * 0.45 + sway * 0.6) * dtSec;
			food.y += food.vy * (0.68 + pulse * 0.32) * dtSec;
		} else {
			food.x += (food.vx + sway) * dtSec;
			food.y += food.vy * dtSec;
		}

		if (food.x < -food.radius) food.x = width + food.radius;
		else if (food.x > width + food.radius) food.x = -food.radius;

		if (food.y > height + food.radius * 2) {
			food.y = -food.radius * 2 - rng() * 40;
			food.x = margin + rng() * Math.max(1, width - margin * 2);
			food.vx = (rng() * 2 - 1) * food.driftSpeed;
			food.vy = food.sinkSpeed * (0.8 + rng() * 0.4);
			food.phase = rng() * Math.PI * 2;
		}
	}
}

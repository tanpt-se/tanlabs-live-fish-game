import type { Fish, FishingHook, GameState, HookSize } from "@tanlabs/types";
import { distanceSq } from "../math";
import {
	allocId,
	isFishShielded,
	pushLog,
	scheduleFishRespawn,
	syncPlayerFromFish,
} from "../state";

interface HookTemplate {
	size: HookSize;
	radius: number;
	clearanceRadius: number;
	maxFishRadius: number;
	dropSpeed: number;
	reelSpeed: number;
	label: string;
}

const HOOK_TEMPLATES: Record<HookSize, HookTemplate> = {
	small: {
		size: "small",
		radius: 10,
		clearanceRadius: 18,
		maxFishRadius: 22,
		dropSpeed: 140,
		reelSpeed: 200,
		label: "single",
	},
	medium: {
		size: "medium",
		radius: 18,
		clearanceRadius: 30,
		maxFishRadius: 55,
		dropSpeed: 160,
		reelSpeed: 180,
		label: "treble",
	},
	large: {
		size: "large",
		radius: 78,
		clearanceRadius: 126,
		maxFishRadius: 150,
		dropSpeed: 180,
		reelSpeed: 150,
		label: "capture-net",
	},
};

const WAIT_MS = 12_000;
const DEPART_MS = 250;
const MAX_HOOKS = 50;
const HOOK_START_Y = -20;
const HOOK_GAP = 20;

function hasDropClearance(
	state: GameState,
	x: number,
	template: HookTemplate,
): boolean {
	for (const hook of Object.values(state.hooks)) {
		if (!hook.alive) continue;
		const other = HOOK_TEMPLATES[hook.size];
		if (
			Math.abs(x - hook.x) <
			template.clearanceRadius + other.clearanceRadius + HOOK_GAP
		) {
			return false;
		}
	}
	return true;
}

function findDropX(
	state: GameState,
	template: HookTemplate,
	rng: () => number,
): number | null {
	const margin = template.clearanceRadius + 16;
	const minX = margin;
	const maxX = state.config.width - margin;
	if (maxX < minX) return null;

	for (let attempt = 0; attempt < 24; attempt++) {
		const x = minX + rng() * (maxX - minX);
		if (hasDropClearance(state, x, template)) return x;
	}

	const startFromRight = rng() >= 0.5;
	for (let offset = 0; offset <= maxX - minX; offset += 8) {
		const x = startFromRight ? maxX - offset : minX + offset;
		if (hasDropClearance(state, x, template)) return x;
	}
	return null;
}

export function hookSizeFromGift(giftId: string, exp: number): HookSize {
	const id = giftId.toLowerCase();
	if (
		id.includes("big") ||
		id.includes("large") ||
		id.includes("yacht") ||
		exp >= 80
	) {
		return "large";
	}
	if (id.includes("mid") || id.includes("shell") || exp >= 35) {
		return "medium";
	}
	return "small";
}

export function dropFishingHook(
	state: GameState,
	size: HookSize,
	ownerPlayerId: string,
	ownerUsername: string,
	giftName: string,
	rng: () => number,
): FishingHook | null {
	if (Object.keys(state.hooks).length >= MAX_HOOKS) return null;
	const template = HOOK_TEMPLATES[size];
	const x = findDropX(state, template, rng);
	if (x == null) return null;
	const targetY = state.config.height * (0.35 + rng() * 0.45);
	const hook: FishingHook = {
		id: allocId(state, "hook"),
		x,
		y: HOOK_START_Y,
		targetY,
		vy: template.dropSpeed,
		size: template.size,
		radius: template.radius,
		maxFishRadius: template.maxFishRadius,
		phase: "dropping",
		caughtFishId: null,
		ownerPlayerId,
		ownerUsername,
		giftName,
		alive: true,
		waitUntilMs: null,
	};
	state.hooks[hook.id] = hook;
	pushLog(
		state,
		"hook",
		`${ownerUsername} cast a ${template.label} hook (${giftName})`,
		ownerUsername,
	);
	return hook;
}

export function isFishHooked(state: GameState, fishId: string): boolean {
	for (const hook of Object.values(state.hooks)) {
		if (hook.alive && hook.caughtFishId === fishId) return true;
	}
	return false;
}

function tryBite(state: GameState, hook: FishingHook, fish: Fish): void {
	if (!fish.alive || hook.caughtFishId) return;
	if (isFishShielded(state, fish)) return;
	if (fish.radius > hook.maxFishRadius) return;
	if (isFishHooked(state, fish.id)) return;
	const reach = hook.radius + fish.radius * 0.55;
	if (distanceSq(hook.x, hook.y, fish.x, fish.y) > reach * reach) return;

	hook.caughtFishId = fish.id;
	hook.phase = "reeling";
	hook.vy = -HOOK_TEMPLATES[hook.size].reelSpeed;
	fish.vx = 0;
	fish.vy = 0;
	fish.aiState = "Idle";
	fish.targetFoodId = null;
	fish.targetFishId = null;
	pushLog(
		state,
		"catch",
		`${hook.ownerUsername}'s ${hook.size} hook caught ${fish.username}!`,
		hook.ownerUsername,
	);
}

function finishCatch(state: GameState, hook: FishingHook): void {
	const fishId = hook.caughtFishId;
	if (fishId) {
		const fish = state.fishes[fishId];
		if (fish) {
			fish.alive = false;
			scheduleFishRespawn(state, fish);
			fish.deaths += 1;
			fish.shieldUntilMs = 0;
			fish.vx = 0;
			fish.vy = 0;
			fish.x = hook.x;
			fish.y = -40;
			syncPlayerFromFish(state, fish);
		}
	}
	hook.alive = false;
	delete state.hooks[hook.id];
}

export function updateFishingHooks(state: GameState, dtSec: number): void {
	for (const hook of Object.values(state.hooks)) {
		if (!hook.alive) continue;

		if (hook.phase === "dropping") {
			hook.y += hook.vy * dtSec;
			if (hook.y >= hook.targetY) {
				hook.y = hook.targetY;
				hook.vy = 0;
				hook.phase = "waiting";
				hook.waitUntilMs = state.timeMs + WAIT_MS;
			}
		} else if (hook.phase === "reeling") {
			hook.vy = -HOOK_TEMPLATES[hook.size].reelSpeed;
			hook.y += hook.vy * dtSec;
			const fish = hook.caughtFishId
				? state.fishes[hook.caughtFishId]
				: undefined;
			if (fish?.alive) {
				const sway =
					Math.sin(state.timeMs / 85) *
					Math.min(18, Math.max(5, fish.radius * 0.5));
				fish.x = hook.x + sway;
				fish.y = hook.y + hook.radius * 0.45 + Math.max(8, fish.radius * 0.7);
				fish.vx = 0;
				fish.vy = hook.vy;
			}
			if (hook.y <= HOOK_START_Y) {
				hook.y = HOOK_START_Y;
				hook.vy = 0;
				hook.phase = "departing";
				hook.waitUntilMs = state.timeMs + DEPART_MS;
				continue;
			}
		} else if (hook.phase === "departing") {
			if (hook.waitUntilMs != null && state.timeMs >= hook.waitUntilMs) {
				finishCatch(state, hook);
				continue;
			}
		} else if (hook.phase === "waiting") {
			if (hook.waitUntilMs != null && state.timeMs >= hook.waitUntilMs) {
				hook.phase = "reeling";
				hook.vy = -HOOK_TEMPLATES[hook.size].reelSpeed;
				hook.waitUntilMs = null;
			}
		}

		if (hook.phase === "dropping" || hook.phase === "waiting") {
			for (const fish of Object.values(state.fishes)) {
				tryBite(state, hook, fish);
				if (hook.caughtFishId) break;
			}
		}
	}
}

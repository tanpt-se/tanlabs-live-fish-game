/// <reference lib="dom" />

import { FOOD_CATALOG } from "@tanlabs/game-engine";
import type { GameEvent } from "@tanlabs/types";
import bossData from "./data/boss.json";
import playersData from "./data/players.json";

export { MockLiveSocket } from "./mock-live-socket";
export type {
	MockLiveSocketEventType,
	MockLiveSocketOptions,
} from "./mock-live-socket";
export { bossData, FOOD_CATALOG, playersData };
/** @deprecated Prefer FOOD_CATALOG from @tanlabs/game-engine — kept as alias. */
export const foodsData = FOOD_CATALOG;

export interface EventSink {
	dispatch(event: GameEvent): void;
	destroy(): void;
}

export interface MockEventProviderOptions {
	engine: EventSink;
	autoSeed?: boolean;
	fishCount?: number;
}

/**
 * Feeds GameEvents into the engine. Source of events only — engine stays source-agnostic.
 * Host app owns the simulation clock (dispatch tick).
 */
export class MockEventProvider {
	private readonly engine: EventSink;
	private readonly autoSeed: boolean;
	private readonly fishCount: number;
	private started = false;

	constructor(options: MockEventProviderOptions) {
		this.engine = options.engine;
		this.autoSeed = options.autoSeed ?? true;
		this.fishCount = options.fishCount ?? 10;
	}

	start(): void {
		if (this.started) return;
		this.started = true;
		if (this.autoSeed) {
			this.emit({ type: "seed", fishCount: this.fishCount });
		}
	}

	stop(): void {
		this.started = false;
	}

	destroy(): void {
		this.stop();
		this.engine.destroy();
	}

	emit(event: GameEvent): void {
		this.engine.dispatch(event);
	}

	async joinViaApi(
		baseUrl: string,
		username: string,
	): Promise<{ playerId: string; username: string }> {
		const res = await fetch(`${baseUrl}/mock/join`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ username }),
		});
		const data = (await res.json()) as { playerId: string; username: string };
		this.emit({
			type: "join",
			playerId: data.playerId,
			username: data.username,
		});
		return data;
	}
}

export function getMockPlayers(): { id: string; username: string }[] {
	return playersData.map((p) => ({ id: p.id, username: p.username }));
}

export function getMockFoodTemplates() {
	return FOOD_CATALOG.map((f) => ({
		kind: f.kind,
		exp: f.exp,
		radius: f.radius,
		weight: f.weight,
		motion: { ...f.motion },
		effect: { ...f.effect },
	}));
}

export function getMockBoss() {
	return bossData;
}

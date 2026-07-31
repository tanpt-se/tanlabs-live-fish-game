/// <reference lib="dom" />

import type { GameEvent } from "@tanlabs/types";

export interface EventSink {
	dispatch(event: GameEvent): void;
}

export type MockLiveSocketEventType =
	| "Gift"
	| "Like"
	| "Comment"
	| "Join"
	| "Share"
	| "Follow"
	| "FoodRain"
	| "TurtleSpawn"
	| "BloodMoon"
	| "Rose";

const EVENT_TYPES: MockLiveSocketEventType[] = [
	"Gift",
	"Like",
	"Comment",
	"Join",
	"Share",
	"Follow",
	"FoodRain",
	"TurtleSpawn",
	"BloodMoon",
	"Rose",
];

const USERNAMES = [
	"Anna",
	"Leo",
	"Mika",
	"Sora",
	"Kai",
	"Nina",
	"Rex",
	"Yuna",
	"Otto",
	"Luna",
];

const COMMENTS = [
	"go fish go!",
	"blood moon pls",
	"that evolution tho",
	"feed them!",
	"boss when?",
	"love this stream",
];

export interface MockLiveSocketOptions {
	engine: EventSink;
	minIntervalMs?: number;
	maxIntervalMs?: number;
	enabled?: boolean;
}

/**
 * Simulates livestream events without TikTok.
 * Emits GameEvents into the engine every 2–5 seconds.
 */
export class MockLiveSocket {
	private readonly engine: EventSink;
	private readonly minIntervalMs: number;
	private readonly maxIntervalMs: number;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private seq = 0;
	private running = false;

	constructor(options: MockLiveSocketOptions) {
		this.engine = options.engine;
		this.minIntervalMs = options.minIntervalMs ?? 12_000;
		this.maxIntervalMs = options.maxIntervalMs ?? 30_000;
		if (options.enabled !== false) {
			// caller starts explicitly
		}
	}

	static get eventTypes(): MockLiveSocketEventType[] {
		return [...EVENT_TYPES];
	}

	start(): void {
		if (this.running) return;
		this.running = true;
		this.schedule();
	}

	stop(): void {
		this.running = false;
		if (this.timer != null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
	}

	destroy(): void {
		this.stop();
	}

	/** Fire one random live event immediately (tests / manual). */
	emitRandom(): GameEvent {
		const event = this.buildRandomEvent();
		this.engine.dispatch(event);
		return event;
	}

	private schedule(): void {
		if (!this.running) return;
		const span = this.maxIntervalMs - this.minIntervalMs;
		const delay = this.minIntervalMs + Math.random() * span;
		this.timer = setTimeout(() => {
			if (!this.running) return;
			this.emitRandom();
			this.schedule();
		}, delay);
	}

	private buildRandomEvent(): GameEvent {
		this.seq += 1;
		const kind =
			EVENT_TYPES[Math.floor(Math.random() * EVENT_TYPES.length)] ?? "Like";
		const username =
			USERNAMES[Math.floor(Math.random() * USERNAMES.length)] ?? "Viewer";
		const playerId = `live-${username.toLowerCase()}`;

		switch (kind) {
			case "Join":
				return { type: "follow", playerId, username };
			case "Rose":
				return {
					type: "gift",
					playerId,
					username,
					giftId: "rose",
					giftName: "Rose",
					exp: 20,
				};
			case "Gift":
				return {
					type: "gift",
					playerId,
					username,
					giftId: "shell",
					giftName: "Shell",
					exp: 40,
				};
			case "Like":
				return {
					type: "like",
					playerId,
					username,
					count: 1 + Math.floor(Math.random() * 15),
				};
			case "Follow":
				return { type: "follow", playerId, username };
			case "Comment":
				return {
					type: "comment",
					playerId,
					username,
					text: COMMENTS[Math.floor(Math.random() * COMMENTS.length)] ?? "hi",
				};
			case "Share":
				return { type: "share", playerId, username };
			case "FoodRain":
				return { type: "admin", command: "foodRain" };
			case "TurtleSpawn":
				return { type: "admin", command: "spawnTurtle" };
			case "BloodMoon":
				return { type: "admin", command: "bloodMoon" };
		}
	}
}

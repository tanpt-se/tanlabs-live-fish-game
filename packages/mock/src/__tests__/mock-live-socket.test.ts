import type { GameEvent } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import { MockLiveSocket } from "../mock-live-socket";

describe("MockLiveSocket", () => {
	it("exposes at least 10 event types", () => {
		expect(MockLiveSocket.eventTypes.length).toBeGreaterThanOrEqual(10);
	});

	it("dispatches GameEvents into an EventSink", () => {
		const received: GameEvent[] = [];
		const socket = new MockLiveSocket({
			engine: {
				dispatch(event) {
					received.push(event);
				},
			},
			enabled: false,
		});
		for (let i = 0; i < 40; i++) {
			socket.emitRandom();
		}
		const kinds = new Set(received.map((e) => e.type));
		expect(received.length).toBe(40);
		expect(kinds.size).toBeGreaterThan(1);
		socket.destroy();
	});
});

import { createEngine } from "@tanlabs/game-engine";
import type { GameState } from "@tanlabs/types";
import { describe, expect, it } from "vitest";
import { persistGameSnapshot } from "../db/persist";

interface FakeStatement {
	sql: string;
	values: unknown[];
}

function createFakeDb() {
	const batches: FakeStatement[][] = [];
	const db = {
		prepare(sql: string) {
			return {
				bind(...values: unknown[]) {
					return { sql, values };
				},
			};
		},
		async batch(statements: FakeStatement[]) {
			batches.push(statements);
			return [];
		},
	} as unknown as D1Database;
	return { db, batches };
}

describe("D1 snapshot persistence", () => {
	it("writes only dirty players and caps batch size", async () => {
		const players = Array.from({ length: 100 }, (_, index) => ({
			id: `p${index}`,
			username: `Player${index}`,
		}));
		const engine = createEngine({
			world: { fishCount: players.length },
			players,
		});
		engine.dispatch({ type: "seed", fishCount: players.length });
		const state = engine.getState() as GameState;
		const { db, batches } = createFakeDb();

		let cursor = await persistGameSnapshot(db, "main", state);
		expect(
			Math.max(...batches.map((batch) => batch.length)),
		).toBeLessThanOrEqual(80);

		batches.length = 0;
		cursor = await persistGameSnapshot(db, "main", state, cursor);
		expect(batches.flat()).toHaveLength(2);

		state.players.p0!.exp += 1;
		batches.length = 0;
		await persistGameSnapshot(db, "main", state, cursor);
		expect(batches.flat()).toHaveLength(3);
		engine.destroy();
	});
});

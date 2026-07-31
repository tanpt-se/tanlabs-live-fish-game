import type { GameEvent } from "@tanlabs/types";

/**
 * Live event source plugged into the Durable Object.
 * Swap SimulatedLiveConnector for a real TikTok connector without touching the engine.
 */
export interface LiveEventConnector {
	readonly name: string;
	start(dispatch: (event: GameEvent) => void): void;
	stop(): void;
}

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

type Kind =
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

const KINDS: Kind[] = [
	"Gift",
	"Like",
	"Comment",
	"Join",
	"Share",
	"Follow",
	"Rose",
	// Rare spectacle events (weighted by repeating commons above)
	"FoodRain",
	"TurtleSpawn",
	"BloodMoon",
];

const KIND_WEIGHT: Record<Kind, number> = {
	Gift: 3,
	Like: 4,
	Comment: 3,
	Join: 2,
	Share: 2,
	Follow: 2,
	Rose: 3,
	FoodRain: 1,
	TurtleSpawn: 1,
	BloodMoon: 1,
};

function pickKind(): Kind {
	const entries = KINDS.flatMap((k) => Array(KIND_WEIGHT[k]).fill(k));
	return entries[Math.floor(Math.random() * entries.length)] ?? "Like";
}

/** Stand-in for TikTok LIVE until a real connector is wired. */
export class SimulatedLiveConnector implements LiveEventConnector {
	readonly name = "simulated-live";
	private timer: ReturnType<typeof setTimeout> | null = null;
	private running = false;
	private seq = 0;
	private dispatch: ((event: GameEvent) => void) | null = null;

	start(dispatch: (event: GameEvent) => void): void {
		this.dispatch = dispatch;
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

	private schedule(): void {
		if (!this.running) return;
		// Much quieter than a real live — admin can enable when needed.
		const delay = 12_000 + Math.random() * 18_000;
		this.timer = setTimeout(() => {
			if (!this.running || !this.dispatch) return;
			this.dispatch(this.build());
			this.schedule();
		}, delay);
	}

	private build(): GameEvent {
		this.seq += 1;
		const kind = pickKind();
		const username =
			USERNAMES[Math.floor(Math.random() * USERNAMES.length)] ?? "Viewer";
		const playerId = `live-${username.toLowerCase()}`;

		switch (kind) {
			case "Join":
				// Don't mint infinite new fish — treat as a soft presence ping.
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

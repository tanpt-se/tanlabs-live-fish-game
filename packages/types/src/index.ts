export type AiState =
	"Idle" | "FindFood" | "Eat" | "RandomMove" | "AvoidBigger" | "ChaseSmaller";

export type EvolutionStage = 0 | 1 | 2 | 3 | 4;
export type FoodEffectKind = "none" | "shield";

export type AdminCommand =
	| "pause"
	| "resume"
	| "spawnTurtle"
	| "foodRain"
	| "spawnFood"
	| "bloodMoon"
	| "reset"
	| "addPlayer"
	| "addPlayers"
	| "spawnPlayer"
	| "buyShield"
	| "banPlayer"
	| "dropHook"
	| "zoomFish";

export type HookSize = "small" | "medium" | "large";

export type LiveFxKind =
	| "rose"
	| "heart"
	| "foodRain"
	| "boss"
	| "evolution"
	| "levelUp"
	| "kill"
	| "join"
	| "follow"
	| "share"
	| "comment"
	| "bloodMoon"
	| "turtle"
	| "hook"
	| "catch";

export interface Player {
	id: string;
	username: string;
	level: number;
	exp: number;
	kills: number;
	deaths: number;
	fishId: string | null;
	bannedUntilMs?: number;
}

export interface Fish {
	id: string;
	playerId: string;
	username: string;
	x: number;
	y: number;
	vx: number;
	vy: number;
	level: number;
	exp: number;
	evolutionStage: EvolutionStage;
	radius: number;
	aiState: AiState;
	kills: number;
	deaths: number;
	alive: boolean;
	respawnAt: number | null;
	spawnTargetY: number | null;
	targetFoodId: string | null;
	targetFishId: string | null;
	idleUntil: number;
	/** Live comment bubble text; null when idle. */
	commentText: string | null;
	/** Sim time when the comment bubble expires. */
	commentUntilMs: number;
	shieldUntilMs: number;
}

export interface Food {
	id: string;
	x: number;
	y: number;
	/** Horizontal drift (px/s). */
	vx: number;
	/** Sink speed (px/s, positive = down). */
	vy: number;
	/** Wobble phase for gentle sideways sway. */
	phase: number;
	radius: number;
	exp: number;
	kind: string;
	driftSpeed: number;
	sinkSpeed: number;
	wobble: number;
	effectKind: FoodEffectKind;
	effectDurationMs: number;
	alive: boolean;
}

export interface Boss {
	id: string;
	name: string;
	x: number;
	y: number;
	radius: number;
	vx: number;
	sweepsCompleted: number;
	hp: number;
	maxHp: number;
	alive: boolean;
}

/** Roaming predator that culls oversized fish along a horizontal path. */
export interface Turtle {
	id: string;
	x: number;
	y: number;
	vx: number;
	vy: number;
	radius: number;
	alive: boolean;
	/** Only eat fish with radius >= this (keeps fry safe). */
	eatMinRadius: number;
	eaten: number;
}

/** Gift-dropped fishing hook that can reel a fish up. */
export interface FishingHook {
	id: string;
	x: number;
	y: number;
	targetY: number;
	vy: number;
	size: HookSize;
	/** Bite / bait hitbox radius. */
	radius: number;
	/** Only fish with radius <= this can take the bait. */
	maxFishRadius: number;
	phase: "dropping" | "waiting" | "reeling" | "departing";
	caughtFishId: string | null;
	ownerPlayerId: string;
	ownerUsername: string;
	giftName: string;
	alive: boolean;
	/** When waiting bait despawns (null while dropping/reeling). */
	waitUntilMs: number | null;
}

export interface LeaderboardEntry {
	playerId: string;
	username: string;
	level: number;
	exp: number;
	kills: number;
	deaths: number;
	evolutionStage: EvolutionStage;
}

export interface GameLogEntry {
	id: string;
	timeMs: number;
	kind: LiveFxKind | string;
	message: string;
	username?: string;
}

/** Client camera spotlight — single zoom type, null when idle. */
export interface CameraFocus {
	fishId: string;
	untilMs: number;
}

export interface WorldConfig {
	width: number;
	height: number;
	fishCount: number;
	maxFood: number;
	foodSpawnIntervalMs: number;
	foodSpawnBatch: number;
	tickHz: number;
	respawnDelayMs: number;
	bloodMoonDurationMs: number;
	eventLogLimit: number;
}

/** Fractional position inside the panel's clamp range (0 = min edge, 1 = max). */
export interface NormalizedPanelPosition {
	nx: number;
	ny: number;
}

export interface LeaderboardLayout extends NormalizedPanelPosition {
	/** When false, the game overlay hides the board on every client. */
	visible: boolean;
}

export interface UiLayout {
	leaderboard: LeaderboardLayout;
	/** Gameplay toast stack on the viewer surface. */
	toastsVisible: boolean;
}

export interface GameState {
	nextEntityId: number;
	timeMs: number;
	config: WorldConfig;
	players: Record<string, Player>;
	fishes: Record<string, Fish>;
	foods: Record<string, Food>;
	boss: Boss | null;
	turtle: Turtle | null;
	turtleNextSpawnAtMs: number;
	hooks: Record<string, FishingHook>;
	leaderboard: LeaderboardEntry[];
	foodSpawnAccumulatorMs: number;
	fishAlive: number;
	foodAlive: number;
	paused: boolean;
	bloodMoonUntilMs: number;
	/** Spotlight a fish after gift — null when idle. */
	cameraFocus: CameraFocus | null;
	/** Shared overlay layout (synced across clients). */
	uiLayout: UiLayout;
	currentEvent: string | null;
	eventLog: GameLogEntry[];
}

export type GameEvent =
	| { type: "seed"; fishCount?: number }
	| { type: "join"; playerId: string; username: string }
	| { type: "spawnFood"; count?: number }
	| { type: "tick"; dtMs: number }
	| {
			type: "gift";
			playerId: string;
			username: string;
			giftId: string;
			giftName: string;
			exp: number;
	  }
	| { type: "like"; playerId: string; username: string; count: number }
	| { type: "follow"; playerId: string; username: string }
	| { type: "comment"; playerId: string; username: string; text: string }
	| { type: "share"; playerId: string; username: string }
	| { type: "setLeaderboardLayout"; nx: number; ny: number }
	| {
			type: "setUiVisibility";
			leaderboardVisible?: boolean;
			toastsVisible?: boolean;
	  }
	| { type: "admin"; command: AdminCommand; payload?: unknown };

export type GameStateListener = (state: Readonly<GameState>) => void;

export interface EngineConfig {
	world?: Partial<WorldConfig>;
	seed?: number;
	initialState?: GameState;
}

export interface LiveEventEnvelope {
	eventId: string;
	source: "tiktok" | "simulated" | "admin" | "client";
	liveId: string;
	roomId: string;
	userId: string;
	occurredAt: number;
	receivedAt: number;
	event: GameEvent;
}

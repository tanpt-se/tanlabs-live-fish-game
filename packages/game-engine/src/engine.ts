import type {
	AdminCommand,
	EngineConfig,
	GameEvent,
	GameState,
	GameStateListener,
	HookSize,
} from "@tanlabs/types";
import {
	DEFAULT_WORLD,
	GIFT_SHIELD_DURATION_MS,
	TURTLE_FIRST_SPAWN_DELAY_MS,
} from "./constants";
import { SpatialHash } from "./spatial/spatial-hash";
import {
	applyProgression,
	clearExpiredFishComments,
	createEmptyState,
	createRng,
	defaultUiLayout,
	focusCameraOnPlayerFish,
	grantFishShield,
	pushLog,
	rebuildLeaderboard,
	recount,
	setFishComment,
	syncPlayerFromFish,
} from "./state";
import { updateFishAi } from "./systems/ai";
import { spawnBloodMoonBoss, updateBloodMoonBoss } from "./systems/boss";
import { updateFoods } from "./systems/food";
import { FOOD_CATALOG } from "./systems/food-catalog";
import {
	dropFishingHook,
	hookSizeFromGift,
	isFishHooked,
	updateFishingHooks,
} from "./systems/hooks";
import {
	joinPlayer,
	maintainFoodPopulation,
	pruneDeadFood,
	respawnPlayerFish,
	seedWorld,
	spawnFoodBatch,
	spawnOrRespawnOnComment,
	spawnPlayerFish,
	type FoodTemplate,
	type PlayerTemplate,
} from "./systems/spawn";
import {
	scheduleTurtleSpawn,
	spawnTurtle,
	updateTurtle,
} from "./systems/turtle";

export interface CreateEngineOptions extends EngineConfig {
	players?: PlayerTemplate[];
	foodTemplates?: readonly FoodTemplate[];
	now?: () => number;
}

const DEFAULT_FOOD: readonly FoodTemplate[] = FOOD_CATALOG;

function migrateLegacyWideWorld(state: GameState): void {
	if (state.config.width !== 1920 || state.config.height !== 1080) return;
	const scaleX = DEFAULT_WORLD.width / state.config.width;
	state.config.width = DEFAULT_WORLD.width;
	for (const fish of Object.values(state.fishes)) fish.x *= scaleX;
	for (const food of Object.values(state.foods)) food.x *= scaleX;
	for (const hook of Object.values(state.hooks)) hook.x *= scaleX;
	if (state.boss) state.boss.x *= scaleX;
	if (state.turtle) state.turtle.x *= scaleX;
}

function clampUnit(value: number): number {
	if (!Number.isFinite(value)) return 0;
	return Math.min(1, Math.max(0, value));
}

function ensureUiLayout(state: GameState): void {
	const defaults = defaultUiLayout();
	const layout = state.uiLayout?.leaderboard;
	state.uiLayout = {
		leaderboard: {
			nx: clampUnit(
				layout && Number.isFinite(layout.nx)
					? layout.nx
					: defaults.leaderboard.nx,
			),
			ny: clampUnit(
				layout && Number.isFinite(layout.ny)
					? layout.ny
					: defaults.leaderboard.ny,
			),
			visible: layout?.visible !== false,
		},
		toastsVisible: state.uiLayout?.toastsVisible !== false,
	};
}

export interface GameEngine {
	dispatch(event: GameEvent): void;
	getState(): Readonly<GameState>;
	subscribe(listener: GameStateListener): () => void;
	destroy(): void;
}

function ensurePlayer(
	state: GameState,
	playerId: string,
	username: string,
): void {
	if (!state.players[playerId]) {
		joinPlayer(state, playerId, username);
	}
}

function grantExp(
	state: GameState,
	playerId: string,
	username: string,
	exp: number,
): void {
	ensurePlayer(state, playerId, username);
	const player = state.players[playerId];
	if (!player?.fishId) return;
	const fish = state.fishes[player.fishId];
	if (!fish?.alive) return;
	const progress = applyProgression(fish, exp);
	syncPlayerFromFish(state, fish);
	if (progress.evolved) {
		pushLog(
			state,
			"evolution",
			`${username} evolved to stage ${fish.evolutionStage}`,
			username,
		);
	}
}

export function createEngine(options: CreateEngineOptions = {}): GameEngine {
	const rng = createRng(options.seed ?? 42);
	const state = options.initialState
		? structuredClone(options.initialState)
		: createEmptyState(options.world);
	if (options.initialState) migrateLegacyWideWorld(state);
	ensureUiLayout(state);
	if (!Number.isSafeInteger(state.nextEntityId) || state.nextEntityId < 1) {
		const ids = [
			...Object.keys(state.fishes),
			...Object.keys(state.foods),
			...Object.keys(state.hooks),
			...state.eventLog.map((entry) => entry.id),
			state.turtle?.id,
		];
		state.nextEntityId =
			Math.max(
				0,
				...ids.map((id) => {
					const match = id?.match(/-(\d+)$/);
					return match ? Number(match[1]) : 0;
				}),
			) + 1;
	}
	const listeners = new Set<GameStateListener>();
	const fishHash = new SpatialHash(64);
	const foodHash = new SpatialHash(64);
	const foodTemplates = options.foodTemplates ?? DEFAULT_FOOD;
	for (const fish of Object.values(state.fishes)) {
		fish.spawnTargetY ??= null;
	}
	for (const food of Object.values(state.foods)) {
		if (food.kind === "feast") food.kind = "squid";
		const template =
			foodTemplates.find((candidate) => candidate.kind === food.kind) ??
			FOOD_CATALOG[0]!;
		food.driftSpeed ??= template.motion.drift;
		food.sinkSpeed ??= template.motion.sink;
		food.wobble ??= template.motion.wobble;
		food.effectKind ??= template.effect.kind;
		food.effectDurationMs ??= template.effect.durationMs;
	}
	const players = options.players ?? [];
	const now = options.now ?? Date.now;
	let destroyed = false;
	/** HUD reads live scores from fishes; board array only needs periodic refresh. */
	const LEADERBOARD_REBUILD_MS = 125;
	let lastLeaderboardMs = Number.NEGATIVE_INFINITY;

	function notify(): void {
		for (const listener of listeners) listener(state);
	}

	function rebuildSpatial(): void {
		fishHash.clear();
		foodHash.clear();
		for (const fish of Object.values(state.fishes)) {
			if (fish.alive) fishHash.insert(fish.id, fish.x, fish.y);
		}
		for (const food of Object.values(state.foods)) {
			if (food.alive) foodHash.insert(food.id, food.x, food.y);
		}
	}

	function respawnDueFishes(): void {
		for (const fish of Object.values(state.fishes)) {
			if (
				fish.alive ||
				fish.respawnAt == null ||
				state.timeMs < fish.respawnAt
			) {
				continue;
			}
			const player = state.players[fish.playerId];
			if (!player || (player.bannedUntilMs ?? 0) > now()) continue;
			respawnPlayerFish(state, player.id, rng);
		}
	}

	function step(dtMs: number): void {
		if (state.paused) return;

		state.timeMs += dtMs;
		const dtSec = dtMs / 1000;

		if (state.bloodMoonUntilMs > 0 && state.timeMs >= state.bloodMoonUntilMs) {
			state.bloodMoonUntilMs = 0;
			state.boss = null;
			pushLog(state, "bloodMoon", "Blood Moon faded", undefined);
		}

		if (state.cameraFocus && state.timeMs >= state.cameraFocus.untilMs) {
			state.cameraFocus = null;
		}

		clearExpiredFishComments(state);
		respawnDueFishes();

		updateFoods(state, dtSec, rng);
		rebuildSpatial();

		for (const fish of Object.values(state.fishes)) {
			if (isFishHooked(state, fish.id)) continue;
			updateFishAi(state, fish, dtSec, fishHash, foodHash, rng);
		}

		updateTurtle(state, dtSec, rng);
		updateBloodMoonBoss(state, dtSec, rng);
		updateFishingHooks(state, dtSec);

		pruneDeadFood(state);
		recount(state);
		maintainFoodPopulation(state, foodTemplates, rng);
		if (state.timeMs - lastLeaderboardMs >= LEADERBOARD_REBUILD_MS) {
			lastLeaderboardMs = state.timeMs;
			rebuildLeaderboard(state);
		}
	}

	function dispatch(event: GameEvent): void {
		if (destroyed) return;
		if ("playerId" in event) {
			const actor = state.players[event.playerId];
			if ((actor?.bannedUntilMs ?? 0) > now()) return;
		}
		switch (event.type) {
			case "seed": {
				const count = event.fishCount ?? state.config.fishCount;
				state.config.fishCount = count;
				seedWorld(state, players, count, rng);
				maintainFoodPopulation(state, foodTemplates, rng);
				pushLog(state, "join", `Seeded ${count} fish`, undefined);
				scheduleTurtleSpawn(state, rng, TURTLE_FIRST_SPAWN_DELAY_MS);
				rebuildLeaderboard(state);
				notify();
				break;
			}
			case "join":
				joinPlayer(state, event.playerId, event.username);
				pushLog(
					state,
					"join",
					`${event.username} joined the stream`,
					event.username,
				);
				rebuildLeaderboard(state);
				notify();
				break;
			case "spawnFood":
				spawnFoodBatch(state, foodTemplates, event.count ?? 8, rng);
				notify();
				break;
			case "gift": {
				grantExp(state, event.playerId, event.username, event.exp);
				const player = state.players[event.playerId];
				const fish = player?.fishId ? state.fishes[player.fishId] : undefined;
				if (fish?.alive) {
					grantFishShield(state, fish, GIFT_SHIELD_DURATION_MS);
				}
				const kind = event.giftId === "rose" ? "rose" : "gift";
				pushLog(
					state,
					kind,
					`${event.username} sent ${event.giftName} (+${event.exp} EXP)`,
					event.username,
				);
				const giftSize = hookSizeFromGift(event.giftId, event.exp);
				dropFishingHook(
					state,
					giftSize,
					event.playerId,
					event.username,
					event.giftName,
					rng,
				);
				focusCameraOnPlayerFish(state, event.playerId);
				rebuildLeaderboard(state);
				notify();
				break;
			}
			case "like": {
				const exp = Math.max(1, event.count) * 2;
				grantExp(state, event.playerId, event.username, exp);
				pushLog(
					state,
					"heart",
					`${event.username} liked x${event.count} (+${exp} EXP)`,
					event.username,
				);
				rebuildLeaderboard(state);
				notify();
				break;
			}
			case "follow":
				grantExp(state, event.playerId, event.username, 25);
				pushLog(
					state,
					"follow",
					`${event.username} followed (+25 EXP)`,
					event.username,
				);
				rebuildLeaderboard(state);
				notify();
				break;
			case "comment": {
				const outcome = spawnOrRespawnOnComment(
					state,
					event.playerId,
					event.username,
					rng,
				);
				grantExp(state, event.playerId, event.username, 8);
				setFishComment(state, event.playerId, event.text);
				const prefix =
					outcome === "spawned"
						? `${event.username} spawned in:`
						: outcome === "respawned"
							? `${event.username} commented and respawned:`
							: `${event.username}:`;
				pushLog(state, "comment", `${prefix} ${event.text}`, event.username);
				rebuildLeaderboard(state);
				notify();
				break;
			}
			case "share":
				grantExp(state, event.playerId, event.username, 30);
				pushLog(
					state,
					"share",
					`${event.username} shared the live (+30 EXP)`,
					event.username,
				);
				rebuildLeaderboard(state);
				notify();
				break;
			case "tick":
				step(event.dtMs);
				notify();
				break;
			case "setLeaderboardLayout":
				ensureUiLayout(state);
				state.uiLayout = {
					...state.uiLayout,
					leaderboard: {
						...state.uiLayout.leaderboard,
						nx: clampUnit(event.nx),
						ny: clampUnit(event.ny),
					},
				};
				notify();
				break;
			case "setUiVisibility":
				ensureUiLayout(state);
				state.uiLayout = {
					leaderboard: {
						...state.uiLayout.leaderboard,
						visible:
							event.leaderboardVisible == null
								? state.uiLayout.leaderboard.visible
								: event.leaderboardVisible,
					},
					toastsVisible:
						event.toastsVisible == null
							? state.uiLayout.toastsVisible
							: event.toastsVisible,
				};
				notify();
				break;
			case "admin":
				handleAdmin(event.command, event.payload);
				notify();
				break;
		}
	}

	function handleAdmin(command: AdminCommand, payload?: unknown): void {
		switch (command) {
			case "pause":
				state.paused = true;
				pushLog(state, "pause", "Simulation paused", undefined);
				break;
			case "resume":
				state.paused = false;
				pushLog(state, "resume", "Simulation resumed", undefined);
				break;
			case "spawnTurtle":
				spawnTurtle(state, rng);
				break;
			case "spawnFood": {
				const body = (payload ?? {}) as { count?: number };
				const count = Math.max(
					1,
					Math.min(
						40,
						Math.floor(body.count ?? state.config.foodSpawnBatch ?? 8),
					),
				);
				const spawned = spawnFoodBatch(state, foodTemplates, count, rng);
				pushLog(state, "foodRain", `Spawned ${spawned} food`, undefined);
				break;
			}
			case "foodRain":
				spawnFoodBatch(state, foodTemplates, 30, rng);
				pushLog(state, "foodRain", "Food Rain!", undefined);
				break;
			case "bloodMoon":
				state.bloodMoonUntilMs =
					state.timeMs + state.config.bloodMoonDurationMs;
				spawnBloodMoonBoss(state, rng);
				pushLog(state, "bloodMoon", "Blood Moon rises", undefined);
				break;
			case "dropHook": {
				const body = (payload ?? {}) as {
					size?: HookSize;
					username?: string;
				};
				const size = parseHookSize(body.size);
				const caster = pickAliveCaster(state, rng);
				const username = body.username?.trim() || caster?.username || "Host";
				const playerId = caster?.id ?? "admin-host";
				const giftName =
					size === "large"
						? "Big Gift"
						: size === "medium"
							? "Shell Gift"
							: "Rose";
				dropFishingHook(state, size, playerId, username, giftName, rng);
				break;
			}
			case "zoomFish": {
				const body = (payload ?? {}) as { username?: string };
				const caster = pickAliveCaster(state, rng);
				const username = body.username?.trim() || caster?.username || "Host";
				const playerId = caster?.id ?? "admin-host";
				focusCameraOnPlayerFish(state, playerId);
				pushLog(state, "gift", `Zoom on ${username}'s fish`, username);
				break;
			}
			case "addPlayer": {
				const body = (payload ?? {}) as { username?: string };
				const n = Object.keys(state.players).length + 1;
				const username = body.username?.trim() || `Viewer${n}`;
				const playerId = `admin-${username.toLowerCase().replace(/\s+/g, "-")}-${n}`;
				const addedPlayerId = state.players[playerId]
					? `${playerId}-${state.timeMs}`
					: playerId;
				joinPlayer(state, addedPlayerId, username);
				spawnPlayerFish(state, addedPlayerId, rng);
				pushLog(state, "join", `${username} joined the room`, username);
				rebuildLeaderboard(state);
				break;
			}
			case "addPlayers": {
				const body = (payload ?? {}) as { count?: number };
				const count = Math.max(1, Math.min(20, Math.floor(body.count ?? 5)));
				let added = 0;
				for (let i = 0; i < count; i++) {
					const n = Object.keys(state.players).length + 1;
					const username = `Viewer${n}`;
					const playerId = `admin-viewer-${n}`;
					if (state.players[playerId]) continue;
					joinPlayer(state, playerId, username);
					spawnPlayerFish(state, playerId, rng);
					added += 1;
				}
				pushLog(state, "join", `Added ${added} players to the room`, undefined);
				rebuildLeaderboard(state);
				break;
			}
			case "spawnPlayer": {
				const body = (payload ?? {}) as { playerId?: string };
				const player = body.playerId ? state.players[body.playerId] : undefined;
				if (!player || (player.bannedUntilMs ?? 0) > now()) break;
				const spawned =
					spawnPlayerFish(state, player.id, rng) ||
					respawnPlayerFish(state, player.id, rng);
				if (spawned) {
					pushLog(
						state,
						"join",
						`${player.username} was spawned by admin`,
						player.username,
					);
					rebuildLeaderboard(state);
				}
				break;
			}
			case "buyShield": {
				const body = (payload ?? {}) as { playerId?: string };
				const player = body.playerId ? state.players[body.playerId] : undefined;
				const fish = player?.fishId ? state.fishes[player.fishId] : undefined;
				if (!player || !fish?.alive || (player.bannedUntilMs ?? 0) > now()) {
					break;
				}
				grantFishShield(state, fish, GIFT_SHIELD_DURATION_MS);
				pushLog(
					state,
					"gift",
					`${player.username} received a 10-second gift shield`,
					player.username,
				);
				break;
			}
			case "banPlayer": {
				const body = (payload ?? {}) as {
					playerId?: string;
					durationMinutes?: number;
				};
				const player = body.playerId ? state.players[body.playerId] : undefined;
				const duration = [3, 5, 15].includes(body.durationMinutes ?? 0)
					? body.durationMinutes!
					: null;
				if (!player || duration == null) break;
				player.bannedUntilMs = now() + duration * 60_000;
				const fish = player.fishId ? state.fishes[player.fishId] : undefined;
				if (fish?.alive) {
					fish.alive = false;
					fish.respawnAt = null;
					fish.vx = 0;
					fish.vy = 0;
					fish.shieldUntilMs = 0;
				}
				for (const [hookId, hook] of Object.entries(state.hooks)) {
					if (hook.ownerPlayerId === player.id) delete state.hooks[hookId];
				}
				if (state.cameraFocus?.fishId === fish?.id) state.cameraFocus = null;
				recount(state);
				pushLog(
					state,
					"ban",
					`${player.username} was banned for ${duration} minutes`,
					player.username,
				);
				rebuildLeaderboard(state);
				break;
			}
			case "reset": {
				const previousLayout = state.uiLayout;
				const baseCount = Math.max(1, players.length || 10);
				const next = createEmptyState({
					...state.config,
					fishCount: baseCount,
				});
				Object.assign(state, next);
				state.uiLayout = previousLayout ?? defaultUiLayout();
				seedWorld(state, players, baseCount, rng);
				scheduleTurtleSpawn(state, rng, TURTLE_FIRST_SPAWN_DELAY_MS);
				pushLog(state, "join", "World reset", undefined);
				rebuildLeaderboard(state);
				break;
			}
		}
	}

	return {
		dispatch,
		getState: () => state,
		subscribe(listener) {
			listeners.add(listener);
			listener(state);
			return () => {
				listeners.delete(listener);
			};
		},
		destroy() {
			listeners.clear();
			destroyed = true;
		},
	};
}

function parseHookSize(size: HookSize | undefined): HookSize {
	if (size === "medium" || size === "large") return size;
	return "small";
}

function pickAliveCaster(state: GameState, rng: () => number) {
	const withFish = Object.values(state.players).filter((p) => {
		const fish = p.fishId ? state.fishes[p.fishId] : undefined;
		return fish?.alive;
	});
	const pool = withFish.length > 0 ? withFish : Object.values(state.players);
	if (pool.length === 0) return null;
	return pool[Math.floor(rng() * pool.length)] ?? null;
}

import type {
	ClientToServerMessage,
	ServerToClientMessage,
} from "@tanlabs/cloud";
import { cloneGameStateForDelta, createGameStateDelta } from "@tanlabs/cloud";
import { createEngine, type GameEngine } from "@tanlabs/game-engine";
import { getMockFoodTemplates, getMockPlayers } from "@tanlabs/mock";
import type { GameEvent, GameState, LiveEventEnvelope } from "@tanlabs/types";
import { DurableObject } from "cloudflare:workers";
import {
	SimulatedLiveConnector,
	type LiveEventConnector,
} from "./connectors/live-connector";
import { persistGameSnapshot, type GamePersistenceCursor } from "./db/persist";
import { advanceFixedClock } from "./fixed-clock";
import {
	parseAdminCommand,
	parseGameEvent,
	parseLiveEventEnvelope,
} from "./validation";

const TICK_MS = 1000 / 30;
const BROADCAST_EVERY_MS = 100;
const CHECKPOINT_EVERY_MS = 1000;
const PERSIST_EVERY_MS = 5000;
const ALARM_MS = 200;
const MAX_CATCHUP_MS = 250;
const MAX_PROCESSED_EVENTS = 5000;

interface StoredMetadata {
	roomId: string;
	connectorEnabled: boolean;
	revision: number;
	processedEventIds: string[];
}

export class GameRoom extends DurableObject<Env> {
	private engine: GameEngine | null = null;
	private connector: LiveEventConnector = new SimulatedLiveConnector();
	private connectorEnabled = false;
	private lastBroadcastAt = 0;
	private lastCheckpointAt = 0;
	private lastPersistAt = 0;
	private clock = { lastWallAt: Date.now(), accumulatorMs: 0 };
	private roomId = "main";
	private revision = 0;
	private tickLoopRunning = false;
	private checkpointScheduled = false;
	private checkpointDirty = false;
	private persistRunning = false;
	private persistenceCursor: GamePersistenceCursor | null = null;
	private processedEventIds = new Set<string>();
	private lastBroadcastSnapshot: GameState | null = null;
	private socketRateWindows = new WeakMap<
		WebSocket,
		{ count: number; resetAt: number }
	>();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.ctx.blockConcurrencyWhile(async () => {
			const [savedState, metadata] = await Promise.all([
				this.ctx.storage.get<GameState>("game-state"),
				this.ctx.storage.get<StoredMetadata>("metadata"),
			]);
			if (metadata) {
				this.roomId = metadata.roomId;
				this.connectorEnabled = metadata.connectorEnabled;
				this.revision = metadata.revision;
				this.processedEventIds = new Set(metadata.processedEventIds);
			}
			this.initializeEngine(savedState);
			this.clock.lastWallAt = Date.now();
			if (this.connectorEnabled) {
				this.startConnectorIfNeeded();
				await this.ensureAlarm();
			}
		});
	}

	private initializeEngine(initialState?: GameState): GameEngine {
		if (this.engine) return this.engine;
		const engine = createEngine({
			seed: 42,
			world: { fishCount: 10 },
			players: getMockPlayers(),
			foodTemplates: getMockFoodTemplates(),
			initialState,
		});
		if (!initialState) {
			engine.dispatch({ type: "seed", fishCount: 10 });
			this.revision += 1;
		}
		this.engine = engine;
		return engine;
	}

	private ensureEngine(): GameEngine {
		return this.engine ?? this.initializeEngine();
	}

	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const requestedRoomId = url.searchParams.get("roomId");
		if (requestedRoomId) this.roomId = requestedRoomId;
		this.ensureEngine();

		if (request.headers.get("Upgrade") === "websocket") {
			const pair = new WebSocketPair();
			this.ctx.acceptWebSocket(pair[1]);
			this.startTickLoop();
			this.send(pair[1], {
				type: "hello",
				phase: 3,
				roomId: this.roomId,
			});
			this.sendState(pair[1]);
			return new Response(null, { status: 101, webSocket: pair[0] });
		}

		if (request.method === "GET" && url.pathname.endsWith("/state")) {
			this.stepSimulation();
			return Response.json({
				state: this.snapshot(),
				revision: this.revision,
				serverTime: Date.now(),
				connectorEnabled: this.connectorEnabled,
				connector: this.connector.name,
			});
		}

		if (request.method === "POST" && url.pathname.endsWith("/event")) {
			const event = parseGameEvent(await request.json());
			if (!event)
				return Response.json(
					{ ok: false, error: "invalid event" },
					{ status: 400 },
				);
			this.dispatch(event);
			return Response.json({ ok: true, revision: this.revision });
		}

		if (request.method === "POST" && url.pathname.endsWith("/ingest")) {
			const envelope = parseLiveEventEnvelope(await request.json());
			if (!envelope || envelope.roomId !== this.roomId) {
				return Response.json(
					{ ok: false, error: "invalid envelope" },
					{ status: 400 },
				);
			}
			return this.ingest(envelope);
		}

		if (request.method === "POST" && url.pathname.endsWith("/admin")) {
			const body = (await request.json()) as {
				command: unknown;
				payload?: unknown;
			};
			const command = parseAdminCommand(body.command);
			if (!command) {
				return Response.json(
					{ ok: false, error: "invalid command" },
					{ status: 400 },
				);
			}
			this.dispatch({
				type: "admin",
				command,
				payload: body.payload,
			});
			return Response.json({
				ok: true,
				state: this.snapshot(),
				revision: this.revision,
			});
		}

		if (request.method === "POST" && url.pathname.endsWith("/connector")) {
			const body = (await request.json()) as { enabled?: unknown };
			if (typeof body.enabled !== "boolean") {
				return Response.json(
					{ ok: false, error: "invalid connector state" },
					{ status: 400 },
				);
			}
			this.setConnectorEnabled(body.enabled);
			return Response.json({
				ok: true,
				connectorEnabled: this.connectorEnabled,
			});
		}

		return new Response("GameRoom", { status: 200 });
	}

	async webSocketMessage(
		ws: WebSocket,
		message: string | ArrayBuffer,
	): Promise<void> {
		this.startTickLoop();
		const size =
			typeof message === "string" ? message.length : message.byteLength;
		if (size > 16_384 || !this.allowSocketMessage(ws)) {
			ws.close(1008, "message limit exceeded");
			return;
		}
		let parsed: unknown;
		try {
			parsed = JSON.parse(String(message));
		} catch {
			this.send(ws, { type: "error", message: "invalid json" });
			return;
		}

		const body = parsed as Partial<ClientToServerMessage>;
		if (body.type === "ping") {
			this.send(ws, { type: "pong" });
			return;
		}
		if (body.type === "setLeaderboardLayout") {
			const event = parseGameEvent(body);
			if (!event || event.type !== "setLeaderboardLayout") {
				this.send(ws, { type: "error", message: "invalid layout" });
				return;
			}
			this.dispatch(event);
			return;
		}
		if (body.type === "setUiVisibility") {
			const event = parseGameEvent(body);
			if (!event || event.type !== "setUiVisibility") {
				this.send(ws, { type: "error", message: "invalid visibility" });
				return;
			}
			this.dispatch(event);
			return;
		}
		this.send(ws, { type: "error", message: "invalid message" });
	}

	async webSocketClose(): Promise<void> {
		if (this.ctx.getWebSockets().length === 0) {
			this.tickLoopRunning = false;
			if (this.connectorEnabled) await this.ensureAlarm();
		}
	}

	async webSocketError(ws: WebSocket): Promise<void> {
		ws.close(1011, "websocket error");
	}

	async alarm(): Promise<void> {
		if (!this.tickLoopRunning && this.connectorEnabled) {
			this.stepSimulation();
			await this.ensureAlarm(true);
		}
	}

	private async ingest(envelope: LiveEventEnvelope): Promise<Response> {
		if (this.processedEventIds.has(envelope.eventId)) {
			return Response.json({
				ok: true,
				duplicate: true,
				revision: this.revision,
			});
		}
		this.processedEventIds.add(envelope.eventId);
		while (this.processedEventIds.size > MAX_PROCESSED_EVENTS) {
			const oldest = this.processedEventIds.values().next().value as
				string | undefined;
			if (!oldest) break;
			this.processedEventIds.delete(oldest);
		}
		this.dispatch(envelope.event);
		return Response.json({
			ok: true,
			duplicate: false,
			revision: this.revision,
		});
	}

	private startTickLoop(): void {
		if (this.tickLoopRunning) return;
		this.tickLoopRunning = true;
		this.clock.lastWallAt = Date.now();
		this.ctx.waitUntil(this.runTickLoop());
	}

	private async runTickLoop(): Promise<void> {
		while (this.tickLoopRunning && this.ctx.getWebSockets().length > 0) {
			this.stepSimulation();
			await scheduler.wait(TICK_MS);
		}
		this.tickLoopRunning = false;
		if (this.connectorEnabled) await this.ensureAlarm();
	}

	private stepSimulation(now = Date.now()): void {
		const steps = advanceFixedClock(this.clock, now, TICK_MS, MAX_CATCHUP_MS);
		for (let step = 0; step < steps; step++) {
			this.ensureEngine().dispatch({ type: "tick", dtMs: TICK_MS });
			this.revision += 1;
		}

		if (now - this.lastBroadcastAt >= BROADCAST_EVERY_MS) {
			this.lastBroadcastAt = now;
			this.broadcastState();
		}
		if (now - this.lastCheckpointAt >= CHECKPOINT_EVERY_MS) {
			this.scheduleCheckpoint();
		}
		if (now - this.lastPersistAt >= PERSIST_EVERY_MS) {
			this.lastPersistAt = now;
			this.ctx.waitUntil(this.persistSnapshot());
		}
	}

	private async persistSnapshot(): Promise<void> {
		if (this.persistRunning) return;
		this.persistRunning = true;
		try {
			this.persistenceCursor = await persistGameSnapshot(
				this.env.DB,
				this.roomId,
				this.ensureEngine().getState(),
				this.persistenceCursor,
			);
		} catch (error) {
			console.error("D1 snapshot failed", error);
		} finally {
			this.persistRunning = false;
		}
	}

	private dispatch(event: GameEvent): void {
		this.ensureEngine().dispatch(event);
		this.revision += 1;
		this.broadcastState();
		this.scheduleCheckpoint();
	}

	private allowSocketMessage(ws: WebSocket): boolean {
		const now = Date.now();
		const current = this.socketRateWindows.get(ws);
		if (!current || current.resetAt <= now) {
			this.socketRateWindows.set(ws, { count: 1, resetAt: now + 10_000 });
			return true;
		}
		if (current.count >= 120) return false;
		current.count += 1;
		return true;
	}

	private snapshot(): GameState {
		const state = this.ensureEngine().getState();
		return {
			...state,
			eventLog: state.eventLog.slice(0, 12),
			leaderboard: state.leaderboard.slice(0, 20),
		};
	}

	private stateMessage(state = this.snapshot()): ServerToClientMessage {
		return {
			type: "state",
			state,
			revision: this.revision,
			serverTime: Date.now(),
		};
	}

	private setConnectorEnabled(enabled: boolean): void {
		this.connectorEnabled = enabled;
		if (enabled) {
			this.startConnectorIfNeeded();
			void this.ensureAlarm();
		} else {
			this.connector.stop();
		}
		this.scheduleCheckpoint();
	}

	private startConnectorIfNeeded(): void {
		if (!this.connectorEnabled) return;
		this.connector.start((event) => this.dispatch(event));
	}

	private scheduleCheckpoint(): void {
		this.checkpointDirty = true;
		if (this.checkpointScheduled) return;
		this.checkpointScheduled = true;
		const delay = Math.max(
			0,
			CHECKPOINT_EVERY_MS - (Date.now() - this.lastCheckpointAt),
		);
		this.ctx.waitUntil(
			(async () => {
				try {
					if (delay > 0) await scheduler.wait(delay);
					this.checkpointDirty = false;
					await this.checkpoint();
				} catch (error) {
					console.error("Durable Object checkpoint failed", error);
				} finally {
					this.checkpointScheduled = false;
					if (this.checkpointDirty) this.scheduleCheckpoint();
				}
			})(),
		);
	}

	private async checkpoint(): Promise<void> {
		const now = Date.now();
		this.lastCheckpointAt = now;
		const metadata: StoredMetadata = {
			roomId: this.roomId,
			connectorEnabled: this.connectorEnabled,
			revision: this.revision,
			processedEventIds: [...this.processedEventIds],
		};
		await this.ctx.storage.put({
			"game-state": this.ensureEngine().getState(),
			metadata,
		});
	}

	private async ensureAlarm(replace = false): Promise<void> {
		const current = await this.ctx.storage.getAlarm();
		if (replace || current == null) {
			await this.ctx.storage.setAlarm(Date.now() + ALARM_MS);
		}
	}

	private broadcastState(): void {
		const state = this.snapshot();
		const message: ServerToClientMessage = this.lastBroadcastSnapshot
			? {
					type: "delta",
					delta: createGameStateDelta(this.lastBroadcastSnapshot, state),
					revision: this.revision,
					serverTime: Date.now(),
				}
			: this.stateMessage(state);
		this.lastBroadcastSnapshot = cloneGameStateForDelta(state);
		this.broadcast(message);
	}

	private broadcast(message: ServerToClientMessage): void {
		const payload = JSON.stringify(message);
		for (const ws of this.ctx.getWebSockets()) {
			if (ws.readyState !== WebSocket.OPEN) continue;
			try {
				ws.send(payload);
			} catch (error) {
				console.error("WebSocket broadcast failed", error);
			}
		}
	}

	private sendState(ws: WebSocket): void {
		this.send(ws, this.stateMessage());
	}

	private send(ws: WebSocket, message: ServerToClientMessage): void {
		try {
			ws.send(JSON.stringify(message));
		} catch (error) {
			console.error("WebSocket send failed", error);
		}
	}
}

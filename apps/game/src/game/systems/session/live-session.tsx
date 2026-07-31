import {
	applyGameStateDelta,
	connectGameRoom,
	createGameApiClient,
	gameRoomWebSocketUrl,
	type GameRoomSocket,
} from "@tanlabs/cloud";
import { TURTLE_FIRST_SPAWN_DELAY_MS } from "@tanlabs/game-engine";
import type { AdminCommand, GameEvent, GameState } from "@tanlabs/types";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";

const HUD_MIN_MS = 200;
const RECONNECT_MAX_MS = 30_000;
let sessionConnectionId = 0;

function emptyState(): GameState {
	return {
		nextEntityId: 1,
		timeMs: 0,
		config: {
			width: 1920,
			height: 1080,
			fishCount: 10,
			maxFood: 80,
			foodSpawnIntervalMs: 800,
			foodSpawnBatch: 4,
			tickHz: 30,
			respawnDelayMs: 3_000,
			bloodMoonDurationMs: 20_000,
			eventLogLimit: 80,
		},
		players: {},
		fishes: {},
		foods: {},
		boss: null,
		turtle: null,
		turtleNextSpawnAtMs: TURTLE_FIRST_SPAWN_DELAY_MS,
		hooks: {},
		leaderboard: [],
		foodSpawnAccumulatorMs: 0,
		fishAlive: 0,
		foodAlive: 0,
		paused: false,
		bloodMoonUntilMs: 0,
		cameraFocus: null,
		uiLayout: {
			leaderboard: { nx: 0, ny: 0, visible: true },
			toastsVisible: true,
		},
		currentEvent: null,
		eventLog: [],
	};
}

type StateListener = (state: Readonly<GameState>) => void;

interface LiveSessionValue {
	state: Readonly<GameState>;
	fps: number;
	setFps: (fps: number) => void;
	connected: boolean;
	mode: "cloud" | "offline";
	dispatch: (event: GameEvent) => void;
	admin: (command: AdminCommand, payload?: unknown) => void;
	setLeaderboardLayout: (nx: number, ny: number) => void;
	setUiVisibility: (flags: {
		leaderboardVisible?: boolean;
		toastsVisible?: boolean;
	}) => void;
	liveSocketRunning: boolean;
	setLiveSocketRunning: (running: boolean) => void;
	resetConnection: () => void;
	reconnecting: boolean;
	lastError: string | null;
	adminAuthenticated: boolean;
	loginAdmin: (username: string, password: string) => Promise<boolean>;
	logoutAdmin: () => Promise<void>;
	subscribeRenderState: (listener: StateListener) => () => void;
}

const LiveSessionContext = createContext<LiveSessionValue | null>(null);

export function LiveSessionProvider({ children }: { children: ReactNode }) {
	const api = useMemo(() => createGameApiClient(""), []);
	const socketRef = useRef<GameRoomSocket | null>(null);
	const latestStateRef = useRef<Readonly<GameState>>(emptyState());
	const latestRevisionRef = useRef(-1);
	const renderListenersRef = useRef(new Set<StateListener>());
	const lastHudAtRef = useRef(0);
	const hudTimerRef = useRef<number | null>(null);
	const lastFpsRef = useRef(0);

	const [state, setState] = useState<Readonly<GameState>>(emptyState);
	const [fps, setFpsState] = useState(0);
	const [connected, setConnected] = useState(false);
	const [liveSocketRunning, setLiveSocketRunningState] = useState(false);
	const [connectionEpoch, setConnectionEpoch] = useState(0);
	const [reconnecting, setReconnecting] = useState(true);
	const [lastError, setLastError] = useState<string | null>(null);
	const [adminAuthenticated, setAdminAuthenticated] = useState(false);

	const flushHud = useCallback(() => {
		hudTimerRef.current = null;
		lastHudAtRef.current = performance.now();
		setState(latestStateRef.current);
	}, []);

	const publishState = useCallback(
		(next: Readonly<GameState>, revision: number) => {
			if (revision < latestRevisionRef.current) return;
			latestRevisionRef.current = revision;
			latestStateRef.current = next;
			for (const listener of renderListenersRef.current) listener(next);
			const now = performance.now();
			const elapsed = now - lastHudAtRef.current;
			if (elapsed >= HUD_MIN_MS) {
				if (hudTimerRef.current != null) {
					window.clearTimeout(hudTimerRef.current);
					hudTimerRef.current = null;
				}
				lastHudAtRef.current = now;
				setState(next);
				return;
			}
			if (hudTimerRef.current == null) {
				hudTimerRef.current = window.setTimeout(
					flushHud,
					Math.max(0, HUD_MIN_MS - elapsed),
				);
			}
		},
		[flushHud],
	);

	const setFps = useCallback((next: number) => {
		if (next === lastFpsRef.current) return;
		lastFpsRef.current = next;
		setFpsState(next);
	}, []);

	const subscribeRenderState = useCallback((listener: StateListener) => {
		renderListenersRef.current.add(listener);
		listener(latestStateRef.current);
		return () => renderListenersRef.current.delete(listener);
	}, []);

	const resetConnection = useCallback(() => {
		sessionConnectionId += 1;
		socketRef.current?.close();
		socketRef.current = null;
		setConnected(false);
		setReconnecting(true);
		setConnectionEpoch((value) => value + 1);
	}, []);

	useEffect(() => {
		let active = true;
		void api
			.getAdminSession()
			.then(({ authenticated }) => {
				if (active) setAdminAuthenticated(authenticated);
			})
			.catch(() => {
				if (active) setAdminAuthenticated(false);
			});
		return () => {
			active = false;
		};
	}, [api]);

	useEffect(() => {
		const connectionId = ++sessionConnectionId;
		let closed = false;
		let reconnectAttempt = 0;
		let reconnectTimer: number | null = null;

		const isCurrent = () => !closed && connectionId === sessionConnectionId;

		const scheduleReconnect = () => {
			if (!isCurrent() || reconnectTimer != null) return;
			const base = Math.min(
				RECONNECT_MAX_MS,
				500 * 2 ** Math.min(reconnectAttempt, 6),
			);
			const delay =
				base + Math.floor(Math.random() * Math.max(100, base * 0.25));
			reconnectAttempt += 1;
			setReconnecting(true);
			reconnectTimer = window.setTimeout(() => {
				reconnectTimer = null;
				connect();
			}, delay);
		};

		const connect = () => {
			if (!isCurrent()) return;
			const socket = connectGameRoom(gameRoomWebSocketUrl("main"), {
				onOpen: () => {
					if (!isCurrent()) return;
					reconnectAttempt = 0;
					setConnected(true);
					setReconnecting(false);
					setLastError(null);
				},
				onClose: () => {
					if (!isCurrent()) return;
					if (socketRef.current === socket) socketRef.current = null;
					setConnected(false);
					scheduleReconnect();
				},
				onError: () => {
					if (!isCurrent()) return;
					setLastError("WebSocket connection failed");
				},
				onMessage: (message) => {
					if (!isCurrent()) return;
					if (message.type === "state") {
						publishState(message.state, message.revision);
					} else if (message.type === "delta") {
						publishState(
							applyGameStateDelta(
								latestStateRef.current as GameState,
								message.delta,
							),
							message.revision,
						);
					} else if (message.type === "error") {
						setLastError(message.message);
					}
				},
			});
			socketRef.current?.close();
			socketRef.current = socket;
		};

		connect();
		void api
			.getGame()
			.then((snapshot) => {
				if (!isCurrent()) return;
				publishState(snapshot.state, snapshot.revision);
				setLiveSocketRunningState(snapshot.connectorEnabled);
			})
			.catch((error: unknown) => {
				if (!isCurrent()) return;
				setLastError(
					error instanceof Error ? error.message : "Snapshot failed",
				);
			});

		return () => {
			closed = true;
			if (reconnectTimer != null) window.clearTimeout(reconnectTimer);
			socketRef.current?.close();
			socketRef.current = null;
			if (hudTimerRef.current != null) {
				window.clearTimeout(hudTimerRef.current);
				hudTimerRef.current = null;
			}
		};
	}, [api, connectionEpoch, publishState]);

	const dispatch = useCallback(
		(event: GameEvent) => {
			if (!adminAuthenticated) {
				setLastError("Please sign in as admin");
				return;
			}
			void api.postEvent(event).catch((error: unknown) => {
				if (error instanceof Error && error.message === "unauthorized") {
					setAdminAuthenticated(false);
				}
				setLastError(error instanceof Error ? error.message : "Event failed");
			});
		},
		[adminAuthenticated, api],
	);

	const admin = useCallback(
		(command: AdminCommand, payload?: unknown) => {
			if (!adminAuthenticated) {
				setLastError("Please sign in as admin");
				return;
			}
			void api
				.postAdmin(command, payload)
				.then(() => setLastError(null))
				.catch((error: unknown) => {
					if (error instanceof Error && error.message === "unauthorized") {
						setAdminAuthenticated(false);
					}
					setLastError(
						error instanceof Error ? error.message : "Admin command failed",
					);
				});
		},
		[adminAuthenticated, api],
	);

	const setLeaderboardLayout = useCallback((nx: number, ny: number) => {
		socketRef.current?.send({ type: "setLeaderboardLayout", nx, ny });
	}, []);

	const setUiVisibility = useCallback(
		(flags: { leaderboardVisible?: boolean; toastsVisible?: boolean }) => {
			socketRef.current?.send({ type: "setUiVisibility", ...flags });
		},
		[],
	);

	const setLiveSocketRunning = useCallback(
		(running: boolean) => {
			if (!adminAuthenticated) {
				setLastError("Please sign in as admin");
				return;
			}
			void api
				.setConnector(running)
				.then(() => {
					setLiveSocketRunningState(running);
					setLastError(null);
				})
				.catch((error: unknown) => {
					if (error instanceof Error && error.message === "unauthorized") {
						setAdminAuthenticated(false);
					}
					setLastError(
						error instanceof Error ? error.message : "Connector update failed",
					);
				});
		},
		[adminAuthenticated, api],
	);

	const loginAdmin = useCallback(
		async (username: string, password: string) => {
			try {
				await api.loginAdmin(username.trim(), password);
				setAdminAuthenticated(true);
				setLastError(null);
				return true;
			} catch (error) {
				setAdminAuthenticated(false);
				setLastError(
					error instanceof Error ? error.message : "Admin login failed",
				);
				return false;
			}
		},
		[api],
	);

	const logoutAdmin = useCallback(async () => {
		try {
			await api.logoutAdmin();
		} finally {
			setAdminAuthenticated(false);
			setLastError(null);
		}
	}, [api]);

	const value = useMemo<LiveSessionValue>(
		() => ({
			state,
			fps,
			setFps,
			connected,
			mode: connected ? "cloud" : "offline",
			dispatch,
			admin,
			setLeaderboardLayout,
			setUiVisibility,
			liveSocketRunning,
			setLiveSocketRunning,
			resetConnection,
			reconnecting,
			lastError,
			adminAuthenticated,
			loginAdmin,
			logoutAdmin,
			subscribeRenderState,
		}),
		[
			state,
			fps,
			setFps,
			connected,
			dispatch,
			admin,
			setLeaderboardLayout,
			setUiVisibility,
			liveSocketRunning,
			setLiveSocketRunning,
			resetConnection,
			reconnecting,
			lastError,
			adminAuthenticated,
			loginAdmin,
			logoutAdmin,
			subscribeRenderState,
		],
	);

	return (
		<LiveSessionContext.Provider value={value}>
			{children}
		</LiveSessionContext.Provider>
	);
}

export function useLiveSession(): LiveSessionValue {
	const ctx = useContext(LiveSessionContext);
	if (!ctx) throw new Error("useLiveSession requires LiveSessionProvider");
	return ctx;
}

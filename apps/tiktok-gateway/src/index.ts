import type { EventEmitter } from "node:events";
import {
	ControlEvent,
	TikTokLiveConnection,
	type TikTokLiveConstructorConnectionOptions,
	WebcastEvent,
} from "tiktok-live-connector";
import { readGatewayConfig } from "./config.js";
import { IngestClient } from "./ingest-client.js";
import { mapTikTokEvent, type TikTokEventKind } from "./mapper.js";

const config = readGatewayConfig();
const client = new IngestClient(config.ingestUrl, config.ingestToken);
const abortController = new AbortController();
let connection: TikTokLiveConnection | null = null;

function wait(delayMs: number): Promise<void> {
	return new Promise((resolve) => {
		const onAbort = () => {
			clearTimeout(timer);
			resolve();
		};
		const timer = setTimeout(() => {
			abortController.signal.removeEventListener("abort", onAbort);
			resolve();
		}, delayMs);
		abortController.signal.addEventListener("abort", onAbort, { once: true });
	});
}

function connectionOptions(): TikTokLiveConstructorConnectionOptions {
	const hasSession = Boolean(config.sessionId && config.targetIdc);
	const base = {
		processInitialData: false,
		enableExtendedGiftInfo: true,
		...(config.signApiKey ? { signApiKey: config.signApiKey } : {}),
	};
	if (!hasSession) return { ...base, authenticateWs: false };
	return {
		...base,
		authenticateWs: true,
		session: {
			cookie: {
				type: "cookie",
				value: {
					sessionId: config.sessionId!,
					ttTargetIdc: config.targetIdc!,
				},
			},
		},
	};
}

function eventEmitter(active: TikTokLiveConnection): EventEmitter {
	return active as unknown as EventEmitter;
}

function wireEvent(
	active: TikTokLiveConnection,
	kind: TikTokEventKind,
	event: WebcastEvent,
	liveId: () => string,
): void {
	eventEmitter(active).on(event, (data: unknown) => {
		const envelope = mapTikTokEvent(kind, data, {
			liveId: liveId(),
			roomId: config.gameRoomId,
		});
		if (envelope) client.enqueue(envelope);
	});
}

async function run(): Promise<void> {
	let reconnectMs = 2_000;
	while (!abortController.signal.aborted) {
		const active = new TikTokLiveConnection(
			config.username,
			connectionOptions(),
		);
		connection = active;
		let liveId = config.tiktokRoomId ?? "pending";
		const disconnected = new Promise<void>((resolve) => {
			eventEmitter(active).once(ControlEvent.DISCONNECTED, () => resolve());
		});
		eventEmitter(active).on(ControlEvent.ERROR, (error: unknown) => {
			console.error("TikTok connection error", error);
		});
		wireEvent(active, "member", WebcastEvent.MEMBER, () => liveId);
		wireEvent(active, "chat", WebcastEvent.CHAT, () => liveId);
		wireEvent(active, "gift", WebcastEvent.GIFT, () => liveId);
		wireEvent(active, "like", WebcastEvent.LIKE, () => liveId);
		wireEvent(active, "social", WebcastEvent.SOCIAL, () => liveId);
		wireEvent(active, "social", WebcastEvent.FOLLOW, () => liveId);
		wireEvent(active, "social", WebcastEvent.SHARE, () => liveId);

		try {
			const state = await active.connect(config.tiktokRoomId);
			liveId = state.roomId;
			reconnectMs = 2_000;
			console.info(`Connected to TikTok LIVE room ${liveId}`);
			await disconnected;
		} catch (error) {
			console.error("TikTok LIVE connect failed", error);
		}
		if (abortController.signal.aborted) break;
		await wait(reconnectMs);
		reconnectMs = Math.min(60_000, reconnectMs * 2);
	}
}

async function shutdown(): Promise<void> {
	abortController.abort();
	await Promise.allSettled([connection?.disconnect(), client.flush()]);
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());

void run();

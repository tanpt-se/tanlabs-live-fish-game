export interface GatewayConfig {
	username: string;
	ingestUrl: string;
	gameRoomId: string;
	ingestToken: string;
	tiktokRoomId?: string;
	signApiKey?: string;
	sessionId?: string;
	targetIdc?: string;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
	const value = env[name]?.trim();
	if (!value) throw new Error(`Missing ${name}`);
	return value;
}

function optional(env: NodeJS.ProcessEnv, name: string): string | undefined {
	return env[name]?.trim() || undefined;
}

export function readGatewayConfig(
	env: NodeJS.ProcessEnv = process.env,
): GatewayConfig {
	const username = required(env, "TIKTOK_USERNAME").replace(/^@/u, "");
	if (!/^[\w.]{2,30}$/u.test(username)) {
		throw new Error("TIKTOK_USERNAME is invalid");
	}
	const ingestUrl = required(env, "GAME_INGEST_URL");
	const url = new URL(ingestUrl);
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("GAME_INGEST_URL must use http or https");
	}
	const gameRoomId = optional(env, "GAME_ROOM_ID") ?? "main";
	if (!/^[\w.-]{1,100}$/u.test(gameRoomId)) {
		throw new Error("GAME_ROOM_ID is invalid");
	}
	const sessionId = optional(env, "TIKTOK_SESSION_ID");
	const targetIdc = optional(env, "TIKTOK_TARGET_IDC");
	if (Boolean(sessionId) !== Boolean(targetIdc)) {
		throw new Error(
			"TIKTOK_SESSION_ID and TIKTOK_TARGET_IDC must be configured together",
		);
	}
	return {
		username,
		ingestUrl: url.toString(),
		gameRoomId,
		ingestToken: required(env, "INGEST_TOKEN"),
		tiktokRoomId: optional(env, "TIKTOK_ROOM_ID"),
		signApiKey: optional(env, "TIKTOK_SIGN_API_KEY"),
		sessionId,
		targetIdc,
	};
}

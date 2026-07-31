import { describe, expect, it } from "vitest";
import { readGatewayConfig } from "./config.js";

const base = {
	TIKTOK_USERNAME: "@tanlabs.live",
	GAME_INGEST_URL: "http://127.0.0.1:5180/api/ingest/tiktok",
	INGEST_TOKEN: "secret",
};

describe("TikTok gateway config", () => {
	it("normalizes the username and defaults the game room", () => {
		expect(readGatewayConfig(base)).toMatchObject({
			username: "tanlabs.live",
			gameRoomId: "main",
		});
	});

	it("requires authenticated session values as a pair", () => {
		expect(() =>
			readGatewayConfig({ ...base, TIKTOK_SESSION_ID: "session" }),
		).toThrow("must be configured together");
	});

	it("rejects non-http ingestion URLs", () => {
		expect(() =>
			readGatewayConfig({ ...base, GAME_INGEST_URL: "file:///tmp/event" }),
		).toThrow("must use http or https");
	});
});

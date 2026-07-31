import { describe, expect, it } from "vitest";
import {
	adminSessionCookie,
	allowRequest,
	createAdminSessionToken,
	hasAdminAccess,
	hasAdminCredentials,
	hasBearerToken,
	verifyAdminSessionToken,
} from "../security";

describe("worker security helpers", () => {
	it("requires an exact configured bearer token", () => {
		expect(
			hasBearerToken(
				new Request("https://example.test", {
					headers: { authorization: "Bearer secret" },
				}),
				"secret",
			),
		).toBe(true);
		expect(
			hasBearerToken(
				new Request("https://example.test", {
					headers: { authorization: "Bearer wrong" },
				}),
				"secret",
			),
		).toBe(false);
		expect(hasBearerToken(new Request("https://example.test"), undefined)).toBe(
			false,
		);
	});

	it("limits requests within a fixed window", () => {
		const key = `test-${Math.random()}`;
		expect(allowRequest(key, 2, 1000, 100)).toBe(true);
		expect(allowRequest(key, 2, 1000, 100)).toBe(true);
		expect(allowRequest(key, 2, 1000, 100)).toBe(false);
		expect(allowRequest(key, 2, 1000, 1101)).toBe(true);
	});

	it("validates configured admin credentials", () => {
		expect(hasAdminCredentials("admin", "secret", "admin", "secret")).toBe(
			true,
		);
		expect(hasAdminCredentials("admin", "wrong", "admin", "secret")).toBe(
			false,
		);
		expect(hasAdminCredentials("admin", "secret", undefined, "secret")).toBe(
			false,
		);
	});

	it("creates expiring signed admin sessions", async () => {
		const now = 1_000_000;
		const token = await createAdminSessionToken("signing-secret", now);
		expect(
			await verifyAdminSessionToken(token, "signing-secret", now + 1),
		).toBe(true);
		expect(await verifyAdminSessionToken(token, "wrong-secret", now + 1)).toBe(
			false,
		);
		expect(
			await verifyAdminSessionToken(
				token,
				"signing-secret",
				now + 12 * 60 * 60 * 1000,
			),
		).toBe(false);

		const request = new Request("https://example.test/api/admin", {
			headers: { cookie: `tanlabs_admin_session=${token}` },
		});
		expect(await hasAdminAccess(request, "signing-secret")).toBe(false);
		const currentToken = await createAdminSessionToken("signing-secret");
		const currentRequest = new Request("https://example.test/api/admin", {
			headers: { cookie: `tanlabs_admin_session=${currentToken}` },
		});
		expect(await hasAdminAccess(currentRequest, "signing-secret")).toBe(true);
		expect(adminSessionCookie(token, request.url)).toContain(
			"HttpOnly; SameSite=Strict",
		);
		expect(adminSessionCookie(token, request.url)).toContain("Secure");
	});
});

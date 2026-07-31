interface RateBucket {
	count: number;
	resetAt: number;
}

const buckets = new Map<string, RateBucket>();
const ADMIN_SESSION_COOKIE = "tanlabs_admin_session";
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function safeEqual(left: string, right: string): boolean {
	if (left.length !== right.length) return false;
	let mismatch = 0;
	for (let i = 0; i < left.length; i++) {
		mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
	}
	return mismatch === 0;
}

function cookieValue(request: Request, name: string): string | null {
	const header = request.headers.get("cookie");
	if (!header) return null;
	for (const item of header.split(";")) {
		const [key, ...parts] = item.trim().split("=");
		if (key === name) return parts.join("=") || null;
	}
	return null;
}

function toBase64Url(bytes: Uint8Array): string {
	let value = "";
	for (const byte of bytes) value += String.fromCharCode(byte);
	return btoa(value)
		.replace(/\+/gu, "-")
		.replace(/\//gu, "_")
		.replace(/=+$/gu, "");
}

async function signAdminSession(
	expiresAt: number,
	secret: string,
): Promise<string> {
	const encoder = new TextEncoder();
	const key = await crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		["sign"],
	);
	const signature = await crypto.subtle.sign(
		"HMAC",
		key,
		encoder.encode(`admin:${expiresAt}`),
	);
	return toBase64Url(new Uint8Array(signature));
}

export function hasBearerToken(
	request: Request,
	expected: string | undefined,
): boolean {
	if (!expected) return false;
	const header = request.headers.get("authorization") ?? "";
	return header.startsWith("Bearer ") && safeEqual(header.slice(7), expected);
}

export function hasAdminCredentials(
	username: string,
	password: string,
	expectedUsername: string | undefined,
	expectedPassword: string | undefined,
): boolean {
	if (!expectedUsername || !expectedPassword) return false;
	return (
		safeEqual(username, expectedUsername) &&
		safeEqual(password, expectedPassword)
	);
}

export async function createAdminSessionToken(
	secret: string,
	now = Date.now(),
): Promise<string> {
	const expiresAt = now + ADMIN_SESSION_TTL_MS;
	return `${expiresAt}.${await signAdminSession(expiresAt, secret)}`;
}

export async function verifyAdminSessionToken(
	token: string,
	secret: string | undefined,
	now = Date.now(),
): Promise<boolean> {
	if (!secret) return false;
	const separator = token.indexOf(".");
	if (separator <= 0) return false;
	const expiresAt = Number(token.slice(0, separator));
	if (
		!Number.isSafeInteger(expiresAt) ||
		expiresAt <= now ||
		expiresAt > now + ADMIN_SESSION_TTL_MS
	) {
		return false;
	}
	const expected = await signAdminSession(expiresAt, secret);
	return safeEqual(token.slice(separator + 1), expected);
}

export async function hasAdminAccess(
	request: Request,
	adminToken: string | undefined,
): Promise<boolean> {
	if (hasBearerToken(request, adminToken)) return true;
	const session = cookieValue(request, ADMIN_SESSION_COOKIE);
	return session ? verifyAdminSessionToken(session, adminToken) : false;
}

export function adminSessionCookie(
	token: string,
	requestUrl: string,
	maxAgeSeconds = ADMIN_SESSION_TTL_MS / 1000,
): string {
	const secure = new URL(requestUrl).protocol === "https:" ? "; Secure" : "";
	return `${ADMIN_SESSION_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

export function allowRequest(
	key: string,
	limit: number,
	windowMs: number,
	now = Date.now(),
): boolean {
	const current = buckets.get(key);
	if (!current || current.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + windowMs });
		return true;
	}
	if (current.count >= limit) return false;
	current.count += 1;
	if (buckets.size > 10_000) {
		for (const [bucketKey, bucket] of buckets) {
			if (bucket.resetAt <= now) buckets.delete(bucketKey);
		}
	}
	return true;
}

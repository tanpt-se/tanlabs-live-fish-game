import type { GameEvent, LiveEventEnvelope } from "@tanlabs/types";

export type TikTokEventKind = "chat" | "gift" | "member" | "like" | "social";

interface MapContext {
	liveId: string;
	roomId: string;
	now?: number;
	randomId?: () => string;
}

function record(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

function text(value: unknown, max: number): string | null {
	if (typeof value !== "string") return null;
	const cleaned = value.trim().replace(/\s+/gu, " ").slice(0, max);
	return cleaned || null;
}

function numberValue(value: unknown): number | null {
	if (typeof value === "bigint") return Number(value);
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && /^\d+$/u.test(value)) return Number(value);
	return null;
}

function identifier(value: unknown, max: number): string | null {
	const valueText = text(String(value ?? ""), max);
	if (!valueText) return null;
	const cleaned = valueText.replace(/[^\w.:@-]+/gu, "_");
	return cleaned || null;
}

function userIdentity(data: Record<string, unknown>) {
	const user = record(data.user);
	if (!user) return null;
	const rawId = user.userId ?? user.secUid ?? user.uniqueId;
	const id = identifier(rawId, 110);
	const username =
		text(user.nickname, 48) ?? text(user.uniqueId, 48) ?? "TikTok viewer";
	if (!id) return null;
	return { playerId: `tiktok:${id}`, username };
}

function eventMessageId(data: Record<string, unknown>, randomId: () => string) {
	const raw = data.msgId ?? data.messageId ?? data.createTime;
	return identifier(raw, 120) ?? randomId();
}

function occurredAt(data: Record<string, unknown>, now: number): number {
	const raw = numberValue(data.createTime);
	if (raw == null) return now;
	return raw < 10_000_000_000 ? raw * 1000 : raw;
}

function slug(value: string): string {
	return (
		value
			.normalize("NFKD")
			.toLowerCase()
			.replace(/[^a-z0-9]+/gu, "-")
			.replace(/^-+|-+$/gu, "")
			.slice(0, 100) || "gift"
	);
}

function mapEvent(
	kind: TikTokEventKind,
	data: Record<string, unknown>,
	identity: { playerId: string; username: string },
): GameEvent | null {
	switch (kind) {
		case "member":
			return { type: "join", ...identity };
		case "chat": {
			const comment = text(data.comment, 160);
			return comment ? { type: "comment", ...identity, text: comment } : null;
		}
		case "like": {
			const count = Math.max(
				1,
				Math.min(10_000, numberValue(data.likeCount) ?? 1),
			);
			return { type: "like", ...identity, count: Math.floor(count) };
		}
		case "social": {
			const displayType = text(data.displayType, 160)?.toLowerCase() ?? "";
			if (displayType.includes("share")) return { type: "share", ...identity };
			if (displayType.includes("follow"))
				return { type: "follow", ...identity };
			return null;
		}
		case "gift": {
			const details = record(data.giftDetails);
			const giftType = numberValue(details?.giftType);
			if (giftType === 1 && data.repeatEnd !== true) return null;
			const giftName =
				text(details?.giftName, 80) ?? text(data.giftName, 80) ?? "TikTok Gift";
			const giftId = slug(giftName);
			const repeatCount = Math.max(1, numberValue(data.repeatCount) ?? 1);
			const extended = record(data.extendedGiftInfo);
			const diamonds = Math.max(
				1,
				numberValue(extended?.diamondCount) ??
					numberValue(details?.diamondCount) ??
					1,
			);
			const exp = Math.min(10_000, Math.max(10, diamonds * repeatCount * 10));
			return {
				type: "gift",
				...identity,
				giftId,
				giftName,
				exp: Math.floor(exp),
			};
		}
	}
}

export function mapTikTokEvent(
	kind: TikTokEventKind,
	value: unknown,
	context: MapContext,
): LiveEventEnvelope | null {
	const data = record(value);
	if (!data) return null;
	const identity = userIdentity(data);
	if (!identity) return null;
	const event = mapEvent(kind, data, identity);
	if (!event) return null;
	const now = context.now ?? Date.now();
	const randomId = context.randomId ?? crypto.randomUUID;
	const messageId = eventMessageId(data, randomId);
	return {
		eventId: `${context.liveId}:${kind}:${messageId}`.slice(0, 180),
		source: "tiktok",
		liveId: context.liveId,
		roomId: context.roomId,
		userId: identity.playerId,
		occurredAt: occurredAt(data, now),
		receivedAt: now,
		event,
	};
}

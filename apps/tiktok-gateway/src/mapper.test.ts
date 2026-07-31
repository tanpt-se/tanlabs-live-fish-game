import { describe, expect, it } from "vitest";
import { mapTikTokEvent } from "./mapper.js";

const context = {
	liveId: "live-1",
	roomId: "main",
	now: 1_700_000_000_000,
	randomId: () => "random",
};

describe("TikTok event mapper", () => {
	it("maps chat with a stable TikTok identity", () => {
		const envelope = mapTikTokEvent(
			"chat",
			{
				msgId: "message-1",
				createTime: "1700000000",
				user: { userId: "42", uniqueId: "viewer", nickname: "Viewer" },
				comment: "hello fish",
			},
			context,
		);
		expect(envelope?.eventId).toBe("live-1:chat:message-1");
		expect(envelope?.occurredAt).toBe(1_700_000_000_000);
		expect(envelope?.event).toEqual({
			type: "comment",
			playerId: "tiktok:42",
			username: "Viewer",
			text: "hello fish",
		});
	});

	it("emits only the final gift streak event", () => {
		const gift = {
			msgId: "gift-1",
			user: { userId: "42", uniqueId: "viewer" },
			giftDetails: { giftType: 1, giftName: "Rose" },
			repeatCount: 3,
			extendedGiftInfo: { diamondCount: 1 },
		};
		expect(mapTikTokEvent("gift", gift, context)).toBeNull();
		expect(
			mapTikTokEvent("gift", { ...gift, repeatEnd: true }, context)?.event,
		).toEqual({
			type: "gift",
			playerId: "tiktok:42",
			username: "viewer",
			giftId: "rose",
			giftName: "Rose",
			exp: 30,
		});
	});

	it("maps likes, follows and shares", () => {
		const base = { user: { userId: "7", nickname: "Kai" } };
		expect(
			mapTikTokEvent("like", { ...base, likeCount: 12 }, context)?.event,
		).toMatchObject({ type: "like", count: 12 });
		expect(
			mapTikTokEvent(
				"social",
				{ ...base, displayType: "pm_main_follow_message_viewer_2" },
				context,
			)?.event,
		).toMatchObject({ type: "follow" });
		expect(
			mapTikTokEvent(
				"social",
				{ ...base, displayType: "pm_mt_guidance_share" },
				context,
			)?.event,
		).toMatchObject({ type: "share" });
	});
});

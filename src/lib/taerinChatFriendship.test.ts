import { describe, expect, it } from "vitest";
import {
  CHANNEL_BADGE,
  channelMessages,
  bubblesByAuthor,
  mergeMessages,
  nextCursor,
  whisperTargets,
  type WorldChatMessage,
} from "./taerinWorldChat";
import { friendshipText, bonusOf, powerOf, withFriendship, bestPresentBonus, friendshipLeft } from "./taerinFriendship";
import type { FriendEntry } from "./taerinFriends";

function message(over: Partial<WorldChatMessage> = {}): WorldChatMessage {
  return {
    id: "m1",
    channel: "world",
    from: "태린",
    to: "",
    room: "",
    text: "안녕",
    at: 1000,
    mine: false,
    ...over,
  };
}

function friend(over: Partial<FriendEntry> = {}): FriendEntry {
  return { nickname: "친구", online: true, where: "마을", last_seen_sec: 0, ...over };
}

describe("💬 채팅 3채널", () => {
  it("받은 말을 id 로 겹치지 않게 합칩니다 — 같은 ms 의 말도 잃지 않음", () => {
    const first = [message({ id: "a", at: 1000, text: "하나" })];
    const incoming = [message({ id: "a", at: 1000, text: "하나" }), message({ id: "b", at: 1000, text: "둘" })];
    const merged = mergeMessages(first, incoming);
    expect(merged.map((row) => row.text)).toEqual(["하나", "둘"]);
  });

  it("다음 since 는 받은 말 중 가장 늦은 시각", () => {
    expect(nextCursor([message({ at: 1200 }), message({ at: 900 })], 500)).toBe(1200);
    expect(nextCursor([], 500)).toBe(500);
  });

  it("채널마다 다른 기록을 보여 줍니다 — 귓속말은 나와 관계된 것만", () => {
    const rows = [
      message({ id: "w", channel: "world", text: "전체" }),
      message({ id: "p", channel: "party", text: "파티" }),
      message({ id: "x", channel: "whisper", from: "친구", to: "태린", text: "나에게" }),
      message({ id: "y", channel: "whisper", from: "친구", to: "지나", text: "남에게" }),
    ];
    expect(channelMessages(rows, "world", "태린").map((row) => row.id)).toEqual(["w"]);
    expect(channelMessages(rows, "party", "태린").map((row) => row.id)).toEqual(["p"]);
    expect(channelMessages(rows, "whisper", "태린").map((row) => row.id)).toEqual(["x"]);
  });

  it("말풍선은 채널별 최근 한 줄 — 6초가 지나면 사라집니다", () => {
    const rows = [
      message({ id: "1", at: 1000, from: "친구", text: "예전" }),
      message({ id: "2", at: 9000, from: "친구", text: "최근" }),
    ];
    expect(bubblesByAuthor(rows, "world", 9500, 6000)["친구"].text).toBe("최근");
    expect(bubblesByAuthor(rows, "world", 20000, 6000)["친구"]).toBeUndefined();
  });

  it("귓속말 상대로 친구를 먼저 보여 줍니다", () => {
    const rows = whisperTargets(
      [
        { nickname: "낯선사람", where: "마을", same_space: true },
        { nickname: "친구", where: "방 AB12", same_space: false },
        { nickname: "태린", where: "마을", same_space: true },
      ],
      [friend()],
      "태린",
    );
    expect(rows.map((row) => row.nickname)).toEqual(["친구", "낯선사람"]);
    expect(rows[0].friend).toBe(true);
  });

  it("채널 배지는 3종", () => {
    expect(CHANNEL_BADGE.world).toContain("전체");
    expect(CHANNEL_BADGE.party).toContain("파티");
    expect(CHANNEL_BADGE.whisper).toContain("귓속말");
  });
});

describe("💞 우정 파워", () => {
  it("100%면 공격·방어 +50, 그 아래는 0", () => {
    expect(bonusOf({ power: 100 })).toEqual({ attack: 50, defense: 50, full: true });
    expect(bonusOf({ power: 99 })).toEqual({ attack: 0, defense: 0, full: false });
    expect(powerOf({ power: 150 })).toBe(100);
    expect(powerOf(null)).toBe(0);
  });

  it("전투 값에 보너스를 더합니다 — 방어 +50은 HP도 함께", () => {
    const base = { attack: 14, guard: 2, maxHp: 100 };
    const withBonus = withFriendship(base, bonusOf({ power: 100 }));
    expect(withBonus.attack).toBe(64);
    expect(withBonus.guard).toBe(52);
    expect(withBonus.maxHp).toBe(1100);
    expect(withFriendship(base, bonusOf({ power: 10 })).attack).toBe(14);
  });

  it("같은 곳에 있는 100% 친구만 지금 보너스를 줍니다", () => {
    const best = bestPresentBonus([
      friend({ nickname: "멀리", same_space: false, power: 100 }),
      friend({ nickname: "옆", same_space: true, power: 100 }),
      friend({ nickname: "보통", same_space: true, power: 40 }),
    ]);
    expect(best.friend).toBe("옆");
    expect(best.bonus.attack).toBe(50);
  });

  it("친구 창 문구 — 72% / 100까지 남은 양", () => {
    expect(friendshipText({ power: 72.4 })).toBe("💞 72%");
    expect(friendshipLeft({ power: 72 })).toBe(28);
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HEART_CAP,
  HeartsError,
  buyFriendshipItem,
  clampHearts,
  fetchHearts,
  heartLine,
  isFullPower,
  mergeCount,
  mergeHearts,
  reportHeartVisit,
  sendHeart,
  sentToday,
  type HeartWallet,
} from "./taerinHearts";
import { applyCosmetic, closetCount, loadClosetCache, storeClosetCache } from "./taerinCloset";
import { defaultAvatar } from "./taerinAvatar";

const IDENTITY = { nickname: "태린", key: "123" };

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const WALLET: HeartWallet = {
  nickname: "태린",
  hearts: 10,
  friendship_stars: 1,
  merged: 1,
  cap: 10,
  merge_ready: 1,
  can_merge: true,
  full: true,
  today: { friend: 2, visit: 1, full: 1 },
  today_with: { day: "2026-12-13", friend: ["친구"], visit: ["지나"], full: ["민수"] },
  day: "2026-12-13",
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("💗 하트 · ⭐ 친구 별 규칙", () => {
  it("하트는 0~10 사이로만 센다", () => {
    expect(clampHearts(-3)).toBe(0);
    expect(clampHearts(4.8)).toBe(4);
    expect(clampHearts(14)).toBe(HEART_CAP);
    expect(clampHearts("7")).toBe(7);
    expect(clampHearts("abc")).toBe(0);
  });

  it("10개가 모여야 친구 별 1개 — 9개는 아직", () => {
    expect(mergeCount(9)).toBe(0);
    expect(mergeCount(10)).toBe(1);
    expect(mergeCount(20)).toBe(1); // 카운터는 10에서 멈춥니다
  });

  it("하트 줄 문구는 남은 개수를 알려 준다", () => {
    expect(heartLine(3)).toContain("3/10");
    expect(heartLine(3)).toContain("7개 더");
    expect(heartLine(10)).toContain("합치기 준비 완료");
  });

  it("오늘 그 친구에게 보냈는지 확인한다", () => {
    expect(sentToday(WALLET, "친구")).toBe(true);
    expect(sentToday(WALLET, "지나")).toBe(false);
    expect(sentToday(null, "친구")).toBe(false);
  });

  it("우정 파워 100% 만 자동 하트 대상", () => {
    expect(isFullPower(100)).toBe(true);
    expect(isFullPower(99.99)).toBe(true);
    expect(isFullPower(99)).toBe(false);
  });
});

describe("💗 하트 서버", () => {
  it("내 하트를 받아 온다 — 닉네임·키를 쿼리로", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, WALLET));
    const wallet = await fetchHearts(IDENTITY);
    expect(wallet.hearts).toBe(10);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("/api/taerin/hearts?");
    expect(url).toContain("nickname=%ED%83%9C%EB%A6%B0");
  });

  it("친구에게 하트를 보낸다", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true, added: 1, message: "💗 보냈어요" }));
    const body = await sendHeart(IDENTITY, "친구");
    expect(body.added).toBe(1);
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({ nickname: "태린", to: "친구" });
  });

  it("하루 두 번은 서버 문장을 그대로 보여 준다", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, { detail: "오늘은 이미 하트를 주고받았어요 — 내일 또 만나요!" }),
    );
    await expect(sendHeart(IDENTITY, "친구")).rejects.toBeInstanceOf(HeartsError);
    await expect(sendHeart(IDENTITY, "친구")).rejects.toThrow("오늘은 이미");
  });

  it("합치기·집 방문·커플 구매도 같은 주소로 보낸다", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true, merged: 1 }));
    await mergeHearts(IDENTITY);
    await reportHeartVisit(IDENTITY, "친구");
    await buyFriendshipItem(IDENTITY, "friend-gym-sky", "친구");
    const paths = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(paths[0]).toContain("/merge");
    expect(paths[1]).toContain("/visit");
    expect(paths[2]).toContain("/shop/buy");
    const buyBody = JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body));
    expect(buyBody).toMatchObject({ item_id: "friend-gym-sky", to: "친구" });
  });

  it("서버에 닿지 못하면 안내 문장으로 감싼다", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await expect(fetchHearts(IDENTITY)).rejects.toThrow("하트 서버에 닿지 못했어요");
  });
});

describe("👗 옷장", () => {
  it("옷은 모양과 색을 함께 바꾼다", () => {
    const parts = defaultAvatar().parts;
    const next = applyCosmetic(parts, { part: "outfit", value: "varsity", color: "navy" });
    expect(next.outfit).toBe("varsity");
    expect(next.outfitColor).toBe("navy");
    expect(parts.outfit).not.toBe("varsity");
  });

  it("가방·모자·날개도 그 칸만 바꾼다", () => {
    const parts = defaultAvatar().parts;
    expect(applyCosmetic(parts, { part: "hand", value: "bag" }).hand).toBe("bag");
    expect(applyCosmetic(parts, { part: "accessory", value: "sunglasses" }).accessory).toBe("sunglasses");
    expect(applyCosmetic(parts, { part: "back", value: "butterfly" }).back).toBe("butterfly");
  });

  it("옷장이 아닌 칸은 그대로 둔다", () => {
    const parts = defaultAvatar().parts;
    expect(applyCosmetic(parts, { part: "hair", value: "bob" }).hair).toBe(parts.hair);
  });

  it("옷장·가방 개수를 센다", () => {
    expect(closetCount(null)).toEqual({ closet: 0, bag: 0 });
    expect(
      closetCount({
        nickname: "태린",
        closet: [{ id: "a", name: "a", emoji: "a", slot: "cosmetic", source: "style", price: 1 }],
        bag: [],
        friendship_stars: 0,
      }),
    ).toEqual({ closet: 1, bag: 0 });
  });

  it("마지막 옷장 목록을 기기에 둔다", () => {
    const state = { nickname: "태린", closet: [], bag: [], friendship_stars: 2 };
    storeClosetCache(state);
    expect(loadClosetCache()?.friendship_stars).toBe(2);
    storeClosetCache(null);
    expect(loadClosetCache()).toBeNull();
  });
});

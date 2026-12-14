/**
 * 🌐 v3.9.9 — 공용 채널(1~N · 정원 10명) 화면 규칙 점검.
 *
 * 서버(`office-server-v2/routers/taerin_world_channels.py`)가 번호·정원을 판정하고,
 * 화면은 여기 있는 순수 함수로 글자·자리·같은 맵 사람을 정합니다.
 */

import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  CHANNEL_MAX_MEMBERS,
  channelLabel,
  channelNotice,
  channelNumberFromCode,
  channelRowCount,
  channelRowLabel,
  clearChannelSeat,
  isChannelCode,
  membersInPlace,
  readChannelPick,
  readChannelSeat,
  rememberChannelPick,
  saveChannelSeat,
} from "./lib/taerinChannels";

function installStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, String(value)),
        removeItem: (key: string) => void store.delete(key),
      },
    },
    configurable: true,
  });
  return store;
}

beforeEach(() => {
  installStorage();
  vi.useRealTimers();
});

describe("채널 글자", () => {
  it("상단 배지는 `1채널 (3/10명)` 모양이다", () => {
    expect(channelLabel(1, 3)).toBe("1채널 (3/10명)");
    expect(channelLabel(2, 10)).toBe("2채널 (10/10명)");
    expect(channelLabel(0, 0)).toBe("채널 연결 중…");
  });

  it("목록 한 줄은 이름과 인원을 따로 쓴다", () => {
    const row = { number: 3, code: "CH3", member_count: 4, max_members: 10, full: false, open: true };
    expect(channelRowLabel(row)).toBe("3채널");
    expect(channelRowCount(row)).toBe("4/10명");
  });

  it("정원은 10명이고, 넘는 숫자는 잘라 보여 준다", () => {
    expect(CHANNEL_MAX_MEMBERS).toBe(10);
    expect(channelLabel(1, 12)).toBe("1채널 (10/10명)");
  });
});

describe("채널 코드", () => {
  it("`CH3` 은 채널 코드이고 번호는 3", () => {
    expect(isChannelCode("CH3")).toBe(true);
    expect(isChannelCode("ch12")).toBe(true);
    expect(channelNumberFromCode("CH12")).toBe(12);
  });

  it("초대 방 코드(AB12)는 채널이 아니다", () => {
    expect(isChannelCode("AB12")).toBe(false);
    expect(channelNumberFromCode("AB12")).toBe(0);
    expect(isChannelCode(null)).toBe(false);
  });
});

describe("같은 맵 사람만", () => {
  it("상점에 들어간 친구는 광장에 그리지 않는다", () => {
    const members = [
      { id: "a", nickname: "태린", place: "world" },
      { id: "b", nickname: "친구", place: "shop" },
      { id: "c", nickname: "옆집", place: "world" },
      { id: "d", nickname: "사냥꾼", place: "" },
    ];
    expect(membersInPlace(members, "world").map((member) => member.nickname)).toEqual([
      "태린",
      "옆집",
      "사냥꾼",
    ]);
    expect(membersInPlace(members, "field")).toEqual([]);
  });
});

describe("내 자리 기억", () => {
  it("저장한 자리를 그대로 다시 읽는다", () => {
    const saved = saveChannelSeat({ channel: 2, code: "CH2", memberId: "w_1", token: "tok" });
    expect(saved.channel).toBe(2);
    const again = readChannelSeat();
    expect(again).toEqual({ channel: 2, code: "CH2", memberId: "w_1", token: "tok", at: saved.at });
  });

  it("마지막 채널 번호를 기억한다(내 집에서 돌아올 때)", () => {
    saveChannelSeat({ channel: 3, code: "CH3", memberId: "w_2", token: "tok" });
    expect(readChannelPick()).toBe(3);
    rememberChannelPick(4);
    expect(readChannelPick()).toBe(4);
  });

  it("지우면 자리가 없다", () => {
    saveChannelSeat({ channel: 1, code: "CH1", memberId: "w_3", token: "tok" });
    clearChannelSeat();
    expect(readChannelSeat()).toBeNull();
  });

  it("오래된 자리(1시간 지남)는 쓰지 않는다", () => {
    saveChannelSeat({ channel: 1, code: "CH1", memberId: "w_4", token: "tok", at: Date.now() - 61 * 60 * 1000 });
    expect(readChannelSeat()).toBeNull();
  });
});

describe("안내 문구", () => {
  it("1채널이 찼으면 2채널로 들어왔다고 알려 준다", () => {
    const notice = channelNotice({
      channel: 2,
      code: "CH2",
      member_id: "w_5",
      token: "tok",
      member_count: 1,
      max_members: 10,
      members: [],
      channels: [],
      moved: true,
      requested: 1,
    });
    expect(notice).toBe("1채널이 가득 차서 2채널로 들어왔어요");
  });

  it("그냥 들어왔을 때는 채널과 인원을 알려 준다", () => {
    const notice = channelNotice({
      channel: 1,
      code: "CH1",
      member_id: "w_6",
      token: "tok",
      member_count: 3,
      max_members: 10,
      members: [],
      channels: [],
    });
    expect(notice).toBe("🌐 1채널에 들어왔어요 — 3/10명");
  });
});

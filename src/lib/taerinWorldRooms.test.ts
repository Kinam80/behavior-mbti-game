import { afterEach, describe, expect, it, vi } from "vitest";
import {
  WORLD_CHAT_MS,
  WORLD_SYNC_MS,
  chatRemainingMs,
  createWorldRoom,
  emoteAgeMs,
  fetchWorldRoom,
  isChatVisible,
  joinWorldRoom,
  leaveWorldRoom,
  otherMembers,
  readRoomCode,
  readWorldSeat,
  roomCountLabel,
  saveWorldSeat,
  shareWorldRoom,
  syncWorldRoom,
  worldRoomLink,
  WorldRoomError,
  type WorldMember,
  type WorldRoomState,
} from "./taerinWorldRooms";
import { AVATAR_DEFAULT_PARTS } from "./taerinAvatar";

const member = (over: Partial<WorldMember> = {}): WorldMember => ({
  id: "w_1",
  nickname: "태린",
  x: 0,
  z: 0,
  yaw: 0,
  walking: false,
  avatar: { ...AVATAR_DEFAULT_PARTS },
  emote: null,
  chat: null,
  joined_at: 0,
  ...over,
});

const roomState = (over: Partial<WorldRoomState> = {}): WorldRoomState => ({
  code: "AB12",
  max_members: 8,
  member_count: 1,
  server_ms: 1_000_000,
  you_id: "w_1",
  host_id: "w_1",
  full: false,
  members: [member()],
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(handler: (url: string, init?: RequestInit) => { status?: number; body: unknown }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const { status = 200, body } = handler(url, init);
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      } as unknown as Response;
    }),
  );
  return calls;
}

describe("초대 링크·방 코드", () => {
  it("해시·검색 주소 어느 쪽으로 들어와도 네 글자 방 코드를 읽는다", () => {
    expect(readRoomCode("#/?room=ab23")).toBe("AB23");
    expect(readRoomCode("#/taerin?room=3456")).toBe("3456");
    expect(readRoomCode("#/", "?room=WXYZ")).toBe("WXYZ");
    expect(readRoomCode("#/?foo=1&room=2345&bar=2")).toBe("2345");
  });

  it("없거나 잘못된 코드는 무시한다", () => {
    expect(readRoomCode("#/")).toBeNull();
    expect(readRoomCode("#/?room=ABC")).toBeNull(); // 세 글자
    expect(readRoomCode("#/?room=ABC1X")).toBeNull(); // 다섯 글자
    expect(readRoomCode("#/?room=AB1O")).toBeNull(); // 0/O, 1/I 는 쓰지 않는 글자
    expect(readRoomCode("#/?room=")).toBeNull();
  });

  it("초대 링크는 지도 첫 화면의 방 코드 주소다", () => {
    expect(worldRoomLink("ab12")).toBe("https://mbti.hancum.com/#/?room=AB12");
  });

  it("동기화 간격은 0.5~1초 사이", () => {
    expect(WORLD_SYNC_MS).toBeGreaterThanOrEqual(500);
    expect(WORLD_SYNC_MS).toBeLessThanOrEqual(1000);
  });
});

describe("초대 링크 보내기", () => {
  it("폰 공유 시트를 열면 shared", async () => {
    const share = vi.fn(async () => undefined);
    await expect(shareWorldRoom("AB12", { share })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://mbti.hancum.com/#/?room=AB12" }),
    );
  });

  it("공유를 그냥 닫으면 cancelled — 실패라고 말하지 않는다", async () => {
    const share = vi.fn(async () => {
      throw Object.assign(new Error("cancel"), { name: "AbortError" });
    });
    await expect(shareWorldRoom("AB12", { share })).resolves.toBe("cancelled");
  });

  it("공유가 없으면 링크를 복사한다", async () => {
    const writeText = vi.fn(async () => undefined);
    await expect(shareWorldRoom("AB12", { clipboard: { writeText } })).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://mbti.hancum.com/#/?room=AB12");
  });

  it("둘 다 없으면 failed", async () => {
    await expect(shareWorldRoom("AB12", {})).resolves.toBe("failed");
  });
});

describe("방 API", () => {
  it("방을 만들면 코드·내 자리(토큰)·방 상태를 돌려준다", async () => {
    const calls = stubFetch(() => ({
      body: { ok: true, code: "AB12", member_id: "w_1", token: "tkn", state: roomState() },
    }));
    const seat = await createWorldRoom({ nickname: "태린", avatar: AVATAR_DEFAULT_PARTS, clientId: "c_1" });
    expect(seat).toEqual({ code: "AB12", memberId: "w_1", token: "tkn", state: roomState() });
    expect(calls[0].url).toMatch(/\/api\/taerin\/world-rooms$/);
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body).toMatchObject({ nickname: "태린", max_members: 8, client_id: "c_1" });
    expect(body.avatar.gender).toBe("girl");
  });

  it("방 코드로 들어가면 서버가 정한 자리를 받는다", async () => {
    const calls = stubFetch(() => ({
      body: { ok: true, code: "AB12", member_id: "w_2", token: "tkn2", state: roomState() },
    }));
    const seat = await joinWorldRoom({ code: "ab12", nickname: "민준", avatar: AVATAR_DEFAULT_PARTS });
    expect(seat.memberId).toBe("w_2");
    expect(calls[0].url).toMatch(/\/world-rooms\/AB12\/join$/);
  });

  it("방이 꽉 찼으면 서버 안내 문구를 그대로 보여 준다", async () => {
    stubFetch(() => ({
      status: 409,
      body: { detail: "지금 이 방에는 8명이 다 모였어요. 친구에게 새 방을 만들어 달라고 해요." },
    }));
    await expect(
      joinWorldRoom({ code: "AB12", nickname: "민준", avatar: AVATAR_DEFAULT_PARTS }),
    ).rejects.toMatchObject({
      name: "WorldRoomError",
      status: 409,
      message: expect.stringContaining("8명"),
    });
  });

  it("서버가 닿지 않으면 안내 문구로 바꾼다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    await expect(
      createWorldRoom({ nickname: "태린", avatar: AVATAR_DEFAULT_PARTS }),
    ).rejects.toBeInstanceOf(WorldRoomError);
    await expect(
      createWorldRoom({ nickname: "태린", avatar: AVATAR_DEFAULT_PARTS }),
    ).rejects.toThrow("서버에 닿지 못했어요");
  });

  it("내 자리·걷기·이모트·말풍선을 올리면 방 안 모든 사람을 돌려받는다", async () => {
    const calls = stubFetch(() => ({
      body: { ok: true, state: roomState({ member_count: 2, members: [member(), member({ id: "w_2", nickname: "민준" })] }) },
    }));
    const state = await syncWorldRoom(
      { code: "AB12", memberId: "w_1", token: "tkn" },
      {
        x: 1.5,
        z: -3,
        yaw: 0.5,
        walking: true,
        avatar: { ...AVATAR_DEFAULT_PARTS, gender: "boy" },
        emote: { id: "dance" },
        chat: { text: "안녕" },
      },
    );
    expect(state.member_count).toBe(2);
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body).toMatchObject({
      member_id: "w_1",
      token: "tkn",
      x: 1.5,
      z: -3,
      yaw: 0.5,
      walking: true,
      emote: { id: "dance" },
      chat: { text: "안녕" },
    });
    expect(body.avatar.gender).toBe("boy");
  });

  it("이모트·말풍선이 없으면 서버에 보내지 않는다(지난 말풍선을 다시 띄우지 않게)", async () => {
    const calls = stubFetch(() => ({ body: { ok: true, state: roomState() } }));
    await syncWorldRoom({ code: "AB12", memberId: "w_1", token: "tkn" }, { x: 0, z: 0, yaw: 0, walking: false });
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.emote).toBeUndefined();
    expect(body.chat).toBeUndefined();
  });

  it("방 상태를 읽고, 나갈 때는 남은 상태(또는 null)를 받는다", async () => {
    const calls = stubFetch(() => ({ body: { ok: true, state: roomState() } }));
    await fetchWorldRoom("AB12");
    expect(calls[0].url).toMatch(/\/world-rooms\/AB12$/);
    stubFetch(() => ({ body: { ok: true, state: null } }));
    await expect(leaveWorldRoom({ code: "AB12", memberId: "w_1", token: "tkn" })).resolves.toBeNull();
  });
});

describe("말풍선·이모트 시간", () => {
  it("6초 안에 한 말만 머리 위에 떠 있다", () => {
    const said = member({ chat: { text: "안녕", at: 1_000_000 } });
    expect(isChatVisible(said, 1_000_000)).toBe(true);
    expect(isChatVisible(said, 1_000_000 + WORLD_CHAT_MS)).toBe(true);
    expect(isChatVisible(said, 1_000_001 + WORLD_CHAT_MS)).toBe(false);
    expect(isChatVisible(member(), 1_000_000)).toBe(false);
  });

  it("남은 시간은 지난 만큼 줄어든다", () => {
    const said = member({ chat: { text: "안녕", at: 1_000_000 } });
    expect(chatRemainingMs(said, 1_000_000)).toBe(WORLD_CHAT_MS);
    expect(chatRemainingMs(said, 1_000_000 + 2_000)).toBe(WORLD_CHAT_MS - 2_000);
    expect(chatRemainingMs(said, 1_000_000 + WORLD_CHAT_MS + 5)).toBe(0);
  });

  it("이모트 나이는 서버 시각끼리 계산한다", () => {
    const dancing = member({ emote: { id: "dance", at: 1_000_000 } });
    expect(emoteAgeMs(dancing, 1_000_300)).toBe(300);
    expect(emoteAgeMs(member(), 1_000_300)).toBe(0);
  });
});

describe("방 인원 표시", () => {
  it("나를 뺀 친구만 3D 길에 그린다", () => {
    const state = roomState({
      members: [member(), member({ id: "w_2", nickname: "민준" }), member({ id: "w_3", nickname: "서연" })],
    });
    expect(otherMembers(state, "w_1").map((item) => item.nickname)).toEqual(["민준", "서연"]);
    expect(otherMembers(null, "w_1")).toEqual([]);
  });

  it("인원은 8명 기준으로 보여 준다", () => {
    expect(roomCountLabel(roomState({ member_count: 3 }))).toBe("3/8");
    expect(roomCountLabel(null)).toBe("0/8");
  });
});

describe("이 브라우저의 자리 기억", () => {
  it("저장한 자리는 새로 저장소를 읽어도 그대로다(브라우저 밖이면 null)", () => {
    // vitest 는 node 환경이라 sessionStorage 가 없다 — 예외 없이 null 로 돌아와야 한다.
    expect(readWorldSeat("AB12")).toBeNull();
    expect(() => saveWorldSeat("AB12", { memberId: "w_1", token: "tkn" })).not.toThrow();
  });
});

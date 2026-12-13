// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_FRIENDS,
  FriendsError,
  addFriend,
  fetchFriends,
  freshInvites,
  kindLabel,
  myFriendIdentity,
  newlyOnlineFriends,
  pingFriends,
  readInviteLock,
  respondInvite,
  saveInviteLock,
  sendFriendInvite,
  setInviteLock,
  whereLabel,
  type FriendsState,
} from "./taerinFriends";

const IDENTITY = { nickname: "태린", key: "123" };

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const STATE: FriendsState = {
  me: "태린",
  locked: false,
  friends: [
    { nickname: "친구", online: true, where: "방 AB34", last_seen_sec: 3 },
    { nickname: "지나", online: false, where: "", last_seen_sec: -1 },
  ],
  online: [
    { nickname: "친구", where: "방 AB34", last_seen_sec: 3, friend: true, me: false },
  ],
  invites: [{ id: "i_1", from: "친구", code: "AB34", kind: "room", at: 1, age_sec: 5 }],
  cooldown_sec: 30,
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("👋 태린이 마을 친구 API", () => {
  it("내 아바타가 없으면 친구를 맺을 수 없다", () => {
    expect(myFriendIdentity()).toBeNull();
    window.localStorage.setItem("taerin:avatar:name", "태린");
    window.localStorage.setItem("taerin:avatar:key", "123");
    expect(myFriendIdentity()).toEqual(IDENTITY);
  });

  it("어디에 있는지·초대 종류를 한국어로 바꾼다", () => {
    expect(whereLabel("taerin", "")).toBe("마을");
    expect(whereLabel("taerin", "ab34")).toBe("방 AB34");
    expect(whereLabel("home", "")).toBe("내 집");
    expect(whereLabel("field", "")).toBe("외곽");
    expect(kindLabel("room")).toBe("방");
    expect(kindLabel("world")).toBe("마을");
    expect(kindLabel("home")).toBe("내 집");
  });

  it("친구 목록·접속자·받은 초대를 받아 온다", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true, ...STATE }));
    const state = await fetchFriends(IDENTITY);
    expect(state.friends).toHaveLength(2);
    expect(state.friends[0]).toMatchObject({ nickname: "친구", online: true, where: "방 AB34" });
    expect(state.invites[0]?.code).toBe("AB34");
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain("/api/taerin/friends?nickname=");
  });

  it("접속 알림(하트비트)은 POST 로 보낸다", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true, ...STATE }));
    const state = await pingFriends(IDENTITY, "taerin", "AB34");
    expect(state.friends).toHaveLength(2);
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(String(init?.body)).toContain('"room":"AB34"');
  });

  it("없는 닉네임이면 서버 안내(404)를 그대로 보여 준다", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(404, { detail: "'없는사람' 닉네임을 쓰는 사람이 없어요 — 철자를 확인해 주세요" }),
    );
    await expect(addFriend(IDENTITY, "없는사람")).rejects.toMatchObject({
      status: 404,
      detail: expect.stringContaining("없어요"),
    });
  });

  it("이미 처리·거절·쿨타임 같은 서버 거절을 FriendsError 로 감싼다", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(429, { detail: "같은 친구에게는 30초에 한 번만 초대할 수 있어요 — 31초 뒤에 다시 해 주세요" }),
    );
    const error = await sendFriendInvite(IDENTITY, "친구", "AB34").catch((caught) => caught);
    expect(error).toBeInstanceOf(FriendsError);
    expect((error as FriendsError).status).toBe(429);
    expect((error as FriendsError).message).toContain("30초");

    fetchMock.mockResolvedValueOnce(jsonResponse(409, { detail: "상대방이 초대 안 받기 상태예요" }));
    const locked = await sendFriendInvite(IDENTITY, "친구", "AB34").catch((caught) => caught);
    expect((locked as FriendsError).message).toContain("초대 안 받기");
  });

  it("초대 수락은 방 코드·보낸 사람을 돌려준다", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { ok: true, invite: { id: "i_1", from: "친구", code: "AB34", kind: "room", status: "accepted" } }),
    );
    const result = await respondInvite(IDENTITY, "i_1", true);
    expect(result).toMatchObject({ status: "accepted", code: "AB34", from: "친구" });
  });

  it("🔕 초대 안 받기는 서버에 알리고 기기에도 남긴다", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { ok: true, locked: true, cleared: 2 }));
    const result = await setInviteLock(IDENTITY, true);
    saveInviteLock(result.locked);
    expect(result).toEqual({ locked: true, cleared: 2 });
    expect(readInviteLock()).toBe(true);
    saveInviteLock(false);
    expect(readInviteLock()).toBe(false);
  });

  it("새로 접속한 친구·새로 온 초대만 골라낸다", () => {
    const before: FriendsState = {
      ...EMPTY_FRIENDS,
      friends: [{ nickname: "친구", online: false, where: "", last_seen_sec: -1 }],
    };
    expect(newlyOnlineFriends(before, STATE)).toEqual(["친구"]);
    expect(newlyOnlineFriends(null, STATE)).toEqual([]);
    const seen = new Set<string>();
    expect(freshInvites(seen, STATE).map((invite) => invite.id)).toEqual(["i_1"]);
    seen.add("i_1");
    expect(freshInvites(seen, STATE)).toEqual([]);
  });

  it("서버에 닿지 못하면 화면이 죽지 않고 안내 문구를 준다", async () => {
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    await expect(fetchFriends(IDENTITY)).rejects.toBeInstanceOf(FriendsError);
  });
});

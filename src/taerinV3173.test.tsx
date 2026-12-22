/**
 * 🤝 v3.17.3 — 채팅 깜빡임 · 초대 지연 · 친구 창 파티/채널 · 파티 유지 keeper 점검.
 *
 * 2026-12-20 권기남 님 실기 제보(사진 `7311`·`7312`)
 *  ① 채팅을 친 뒤 하단 `대장 어` 미리보기 바가 깜빡이며 안 사라지고 장소 독과 겹쳤습니다.
 *     → 서버는 `since` 와 같은 ms 의 말을 매번 다시(`>=`) 내려 주는데, 미리보기 바·알림이
 *       그 되풀이되는 말에 2초마다 또 반응했습니다. 이제 **이미 본 id 는 빼고 새 말에만** 반응.
 *  ② 채팅·친구 초대가 늦게 떴습니다 → 채팅 1초, 초대 확인 1.5초.
 *  ③ `방 초대` → `[친구 채널로 가기]`, 친구 창 두 목록 모두에 `[🤝 파티 맺기]`
 *     (같은 파티면 `[파티 중]` + `[파티 탈퇴]`).
 *  ④ 파티를 맺고 던전에 가면 파티가 안 떴습니다 → App 한 곳의 파티 keeper 가 저장해 둔 파티를
 *     자동으로 불러오고, 어느 화면에서든 1.2초마다 하트비트를 보내 유지합니다.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TaerinFriendsWindow } from "./components/TaerinFriendsWindow";
import {
  CHAT_POLL_MS,
  freshChatMessages,
  type WorldChatMessage,
} from "./lib/taerinWorldChat";
import { FRIEND_POLL_MS, type FriendsState } from "./lib/taerinFriends";
import { partyRowAction, partyWithMember } from "./lib/taerinMemberActions";
import { PARTY_POLL_MS, type PartyState } from "./lib/taerinParty";
import {
  getPartySnapshot,
  partyKeeperTick,
  resetPartyKeeperForTests,
  setPartyPoseSource,
  setPartyState,
  startPartyKeeper,
  subscribeParty,
} from "./lib/taerinPartyKeeper";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

const IDENTITY = { nickname: "기남", key: "alpha-key-1" };

function partyState(overrides: Partial<PartyState> = {}): PartyState {
  return {
    ok: true,
    code: "ABC234",
    leader: "기남",
    max_members: 4,
    members: [
      {
        id: "p1",
        nickname: "기남",
        is_me: true,
        is_leader: true,
        admin: false,
        x: 0,
        z: 0,
        yaw: 0,
        walking: false,
        attack_at: 0,
        boss_no: 0,
        weapon: null,
        armor: null,
        body: null,
        avatar: {},
        last_drop: null,
        place: "village",
        seen_sec: 0,
      },
    ],
    member_count: 1,
    you: "p1",
    can_solo: false,
    min_members: 2,
    dungeon: { boss_no: 0, hp: 0, max_hp: 0, kills: 0, respawn_in: 0, down: false },
    server_ms: 0,
    ...overrides,
  };
}

/* ---------------- 가짜 저장소(window.localStorage) — node 시험 환경에서 ---------------- */

function installFakeWindow() {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  };
  (globalThis as unknown as { window: unknown }).window = { localStorage };
  return { store, localStorage };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("🏷️ v3.17.3 버전", () => {
  it("버전 배지는 v3.17.3, 노트에 채팅 깜빡임·초대 지연·파티 유지가 적힌다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.18.0");
    expect(TAERIN_VERSION_NOTE).toContain("파티 유지");
    expect(TAERIN_VERSION_NOTE).toContain("친구 채널로 가기");
    expect(TAERIN_VERSION_NOTE).toContain("파티 맺기");
    /* 이전 버전 기록은 그대로 남는다 */
    expect(TAERIN_VERSION_NOTE).toContain("v3.17.2");
  });
});

describe("🐞① 채팅 미리보기 바 깜빡임 — 이미 본 말에는 다시 반응하지 않는다", () => {
  const msg = (id: string, at = 1000): WorldChatMessage => ({
    id,
    channel: "world",
    from: "대장",
    to: "",
    room: "",
    text: "어",
    at,
    mine: false,
  });

  it("이미 본 id 는 빼고 새 말만 돌려준다", () => {
    const known = new Set(["m1"]);
    expect(freshChatMessages(known, [msg("m1"), msg("m1")])).toEqual([]);
    const next = freshChatMessages(known, [msg("m1"), msg("m2")]);
    expect(next.map((row) => row.id)).toEqual(["m2"]);
  });

  it("한 번 고른 말은 같은 호출 안에서 두 번 나오지 않는다", () => {
    const next = freshChatMessages(new Set(), [msg("a"), msg("a"), msg("b")]);
    expect(next.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("채팅 폴링은 1초 — 체감상 바로 뜬다", () => {
    expect(CHAT_POLL_MS).toBeLessThanOrEqual(1000);
  });

  it("화면은 새 말에만 미리보기·귓속말 알림·우정 파워를 반응시킨다", async () => {
    const world = String((await import("./components/TaerinWorld3D.tsx?raw")).default);
    expect(world).toContain("freshChatMessages(chatSeenRef.current, poll.messages)");
    expect(world).toContain("for (const row of poll.messages) chatSeenRef.current.add(row.id)");
    /* 기존 계약(테스트)도 그대로 */
    expect(world).toContain("showChatPeek(incomingLine.text, false, incomingLine.from)");
    expect(world).toContain("window.setTimeout(() => setChatPeek(null), 3000)");
    expect(world).not.toContain("const incomingLine = [...poll.messages]");
  });
});

describe("🏠① 미리보기 바가 장소 독과 겹치지 않는다", () => {
  it("장소 독을 펼치면(`is-dock-open`) 독 위로 올라간다", async () => {
    const css = String((await import("./styles.css?raw")).default);
    const world = String((await import("./components/TaerinWorld3D.tsx?raw")).default);
    expect(world).toContain("dockOpen ? \" is-dock-open\" : \"\"");
    expect(world).toContain('!chatOpen && !typing ? " is-docked" : ""');
    const block = css.slice(css.indexOf(".taerin-chat-peek.is-docked.is-dock-open {"));
    expect(block.slice(0, 260)).toContain("--tw-dock-h");
    expect(block.slice(0, 260)).toContain("--tw-dock-toggle-h");
    expect(css).toContain(".taerin-chat-peek.is-docked {");
  });
});

describe("⚡② 채팅·친구 초대가 늦게 뜨지 않는다", () => {
  it("받은 초대·접속 확인은 1.5초마다 — 15초 핑과 별개로 돈다", async () => {
    expect(FRIEND_POLL_MS).toBeLessThanOrEqual(2000);
    const world = String((await import("./components/TaerinWorld3D.tsx?raw")).default);
    expect(world).toContain("baseMs: FRIEND_POLL_MS");
    expect(world).toContain("baseMs: 15000");
    expect(world).toContain("pingFriends(");
    expect(world).toContain("applyFriends(await fetchFriends(friendIdentity), \"poll\")");
  });
});

describe("👥③ 친구 창 — [친구 채널로 가기] · [🤝 파티 맺기] · [파티 중]/[파티 탈퇴]", () => {
  const friendsState = (): FriendsState => ({
    me: "기남",
    locked: false,
    friends: [
      {
        nickname: "대장",
        online: true,
        where: "방 CH2",
        channel: 2,
        page: "taerin",
        last_seen_sec: 1,
        same_space: false,
        power: 50,
        max_power: 100,
      },
    ],
    online: [{ nickname: "친구", where: "방 CH2", channel: 2, last_seen_sec: 1, friend: false, me: false }],
    invites: [],
    cooldown_sec: 0,
  });

  const baseProps = {
    open: true,
    state: friendsState(),
    me: "기남",
    hasAvatar: true,
    busy: "",
    error: "",
    onClose: () => undefined,
    onAddFriend: () => undefined,
    onGoFriendChannel: () => undefined,
    onPartyWith: () => undefined,
    onPartyLeave: () => undefined,
    onInviteHome: () => undefined,
    onVisitHome: () => undefined,
    onWhisper: () => undefined,
    onRemoveFriend: () => undefined,
    onAcceptInvite: () => undefined,
    onDeclineInvite: () => undefined,
    onToggleLock: () => undefined,
    locked: false,
  };

  it("내 친구·지금 접속 중 두 목록 모두에 파티 맺기 버튼과 친구 채널로 가기가 있다", () => {
    const html = renderToStaticMarkup(<TaerinFriendsWindow {...baseProps} party={null} />);
    const partyButtons = html.match(/🤝 파티 맺기/g) ?? [];
    expect(partyButtons.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("친구 채널로 가기");
    expect(html).toContain("이 친구가 있는 2채널로 가기");
    expect(html).not.toContain(">방 초대<");
    /* 채널이 있는 친구는 버튼이 눌린다(disabled 아님) */
    const channelBtn = html.slice(html.indexOf("친구 채널로 가기") - 220, html.indexOf("친구 채널로 가기") + 10);
    expect(channelBtn).not.toContain("disabled");
  });

  it("이미 같은 파티인 친구는 [파티 중] · [파티 탈퇴] 로 바뀌고 맨 위에 파티 현황이 뜬다", () => {
    const party = partyState({
      members: [
        ...partyState().members,
        {
          ...partyState().members[0],
          id: "p2",
          nickname: "대장",
          is_me: false,
          is_leader: false,
        },
      ],
      member_count: 2,
    });
    const html = renderToStaticMarkup(<TaerinFriendsWindow {...baseProps} party={party} />);
    expect(html).toContain("파티 중");
    expect(html).toContain("파티 탈퇴");
    expect(html).toContain("taerin-fw-party");
    expect(html).toContain("ABC234");
    expect(html).toContain("2/4명");
    /* 대장 줄에는 파티 맺기가 아니라 파티 중 — 접속 중 목록(친구, 다른 사람)에는 파티 맺기가 남는다 */
    expect(html).toContain("🤝 파티 맺기");
  });

  it("partyRowAction: 같은 파티면 파티 중, 가득 찬 파티면 맺을 수 없다", () => {
    const state = partyState({ member_count: 4 });
    expect(partyRowAction(null, "대장")).toMatchObject({ inParty: false, label: "파티 맺기" });
    expect(partyRowAction(partyState(), "기남")).toMatchObject({
      inParty: true,
      label: "파티 중",
      leaveLabel: "파티 탈퇴",
    });
    expect(partyRowAction(state, "대장").canInvite).toBe(false);
  });
});

describe("🌐③ [친구 채널로 가기] — 서버가 준 채널 번호로 옮긴다", () => {
  it("친구 항목·접속자 항목에 channel 이 있고 마을 화면은 그 번호로 채널을 옮긴다", async () => {
    const world = String((await import("./components/TaerinWorld3D.tsx?raw")).default);
    expect(world).toContain("const goFriendChannel = useCallback(");
    expect(world).toContain("await changeChannel(channel)");
    expect(world).toContain("(entry as { channel?: number }).channel ?? 0");
    expect(world).toContain("onGoFriendChannel={(nickname) => void goFriendChannel(nickname)}");
    /* 예전 '방 초대'(sendFriendInvite kind room)는 친구 창에서 더 이상 쓰지 않는다 */
    expect(world).not.toContain("inviteFriendNow");
  });
});

describe("🤝④ 파티 유지 keeper — 어디로 옮겨도 파티가 이어진다", () => {
  beforeEach(() => {
    resetPartyKeeperForTests();
  });

  it("하트비트 간격은 1.2초 — 서버의 20초 활동 창 안에 계속 들어온다", () => {
    expect(PARTY_POLL_MS).toBeLessThanOrEqual(1500);
  });

  it("저장해 둔 파티 코드를 App keeper 가 **자동으로 불러옵니다**(던전 입장 즉시 인식)", async () => {
    const { store } = installFakeWindow();
    store.set("taerin:party:code", "ABC234");
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("/api/taerin/party/ABC234?") || url.endsWith("/api/taerin/party/ABC234")) {
        return jsonResponse(partyState());
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    await partyKeeperTick(IDENTITY);
    const snap = getPartySnapshot();
    expect(snap.state?.code).toBe("ABC234");
    expect(snap.state?.member_count).toBe(1);
    expect(calls.some((url) => url.includes("/api/taerin/party/ABC234"))).toBe(true);
    /* 파티가 있으면 같은 tick 에서 바로 하트비트를 보냅니다 */
    expect(calls.some((url) => url.includes("/api/taerin/party/ABC234/state"))).toBe(true);
  });

  it("화면이 넘겨준 자리·장비·place 를 하트비트에 실어 보내 파티가 유지된다", async () => {
    installFakeWindow();
    setPartyState(partyState());
    setPartyPoseSource(() => ({ x: 1.5, z: -2.5, yaw: 0.5, walking: true, place: "hunt", mythic: false }));
    let body: Record<string, unknown> = {};
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/taerin/party/ABC234/state")) {
        body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return jsonResponse(partyState());
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    await partyKeeperTick(IDENTITY);
    expect(body.x).toBe(1.5);
    expect(body.z).toBe(-2.5);
    expect(body.walking).toBe(true);
    expect(body.place).toBe("hunt");
    expect(getPartySnapshot().state?.code).toBe("ABC234");
  });

  it("사냥터·마을 화면이 없으면(마을 등) place=village 로 하트비트를 계속 보낸다", async () => {
    installFakeWindow();
    setPartyState(partyState());
    let body: Record<string, unknown> = {};
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/state")) {
        body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return jsonResponse(partyState());
      }
      throw new Error("unexpected");
    }) as unknown as typeof fetch;
    await partyKeeperTick(IDENTITY);
    expect(body.place).toBe("village");
    expect(body.x).toBe(0);
  });

  it("사라진 파티(404)는 기억한 코드를 지우고 상태를 비웁니다", async () => {
    const { store } = installFakeWindow();
    store.set("taerin:party:code", "GONE99");
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ detail: "파티를 찾지 못했어요." }, 404),
    ) as unknown as typeof fetch;
    await partyKeeperTick(IDENTITY);
    expect(getPartySnapshot().state).toBeNull();
    expect(store.has("taerin:party:code")).toBe(false);
  });

  it("파티가 없을 때는 받은 파티 초대를 1.2초마다 확인합니다", async () => {
    installFakeWindow();
    const invite = {
      id: "pi123",
      code: "ZZZ999",
      from: "대장",
      at: 1,
      age_sec: 0,
      leader: "대장",
      member_count: 1,
      max_members: 4,
    };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/taerin/party/invites")) {
        return jsonResponse({ ok: true, invites: [invite], count: 1 });
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;
    await partyKeeperTick(IDENTITY);
    expect(getPartySnapshot().invites).toEqual([invite]);
  });

  it("구독자에게 상태 변화를 알립니다", () => {
    installFakeWindow();
    const seen: Array<string | null> = [];
    const off = subscribeParty(() => seen.push(getPartySnapshot().state?.code ?? null));
    setPartyState(partyState());
    setPartyState(null);
    off();
    setPartyState(partyState());
    expect(seen).toEqual(["ABC234", null]);
  });

  it("startPartyKeeper 는 1.2초마다 돌고 멈추면 요청이 끊긴다", async () => {
    installFakeWindow();
    vi.useFakeTimers();
    try {
      setPartyState(partyState());
      let hits = 0;
      globalThis.fetch = vi.fn(async () => {
        hits += 1;
        return jsonResponse(partyState());
      }) as unknown as typeof fetch;
      const stop = startPartyKeeper(IDENTITY);
      await vi.advanceTimersByTimeAsync(0);
      expect(hits).toBe(1);
      await vi.advanceTimersByTimeAsync(PARTY_POLL_MS * 2 + 50);
      expect(hits).toBeGreaterThanOrEqual(3);
      stop();
      const after = hits;
      await vi.advanceTimersByTimeAsync(PARTY_POLL_MS * 3);
      expect(hits).toBe(after);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("🤝③ [파티 맺기] 한 번 — 서버 파티 초대 또는 상대 파티 참가", () => {
  beforeEach(() => {
    resetPartyKeeperForTests();
    installFakeWindow();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("내 파티가 있으면 상대를 서버로 초대한다 — 서버 초대가 가면 귓속말은 보내지 않는다(중복 알림 방지)", async () => {
    const urls: string[] = [];
    let inviteBody: Record<string, unknown> = {};
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith("/api/taerin/party/ABC234/invite")) {
        inviteBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return jsonResponse({ ok: true, invite: { id: "pi1", code: "ABC234", from: "기남" } });
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    const outcome = await partyWithMember(IDENTITY, "대장", partyState());
    expect(inviteBody).toMatchObject({ nickname: "기남", to: "대장" });
    expect(outcome.state?.code).toBe("ABC234");
    expect(outcome.message).toContain("파티 초대를 보냈어요");
    expect(urls.some((url) => url.includes("/world-chat/send"))).toBe(false);
  });

  it("서버 초대가 막히면 예전처럼 귓속말로 파티 코드를 알려 준다", async () => {
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith("/api/taerin/party/ABC234/invite")) {
        return jsonResponse({ detail: "초대를 막았어요" }, 409);
      }
      if (url.endsWith("/api/taerin/world-chat/send")) {
        return jsonResponse({
          ok: true,
          message: { id: "m1", channel: "whisper", from: "기남", to: "대장", text: "파티", at: 1, mine: true },
        });
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    const outcome = await partyWithMember(IDENTITY, "대장", partyState());
    expect(outcome.state?.code).toBe("ABC234");
    expect(outcome.message).toContain("파티 코드 ABC234");
    expect(urls.some((url) => url.includes("/world-chat/send"))).toBe(true);
  });

  it("상대가 파티원으로 들어가 있는 파티가 있으면 그 파티로 들어간다(member_names)", async () => {
    let joinedCode = "";
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/taerin/party/open")) {
        return jsonResponse({
          ok: true,
          parties: [
            {
              code: "ZZZ999",
              leader: "리더",
              member_names: ["리더", "대장"],
              members: 2,
              max_members: 4,
              boss_no: 0,
              age_sec: 10,
            },
          ],
        });
      }
      if (url.includes("/api/taerin/party/ZZZ999/join")) {
        joinedCode = "ZZZ999";
        return jsonResponse(partyState({ code: "ZZZ999", leader: "리더", member_count: 3 }));
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    const outcome = await partyWithMember(IDENTITY, "대장", null);
    expect(joinedCode).toBe("ZZZ999");
    expect(outcome.state?.code).toBe("ZZZ999");
    expect(outcome.message).toContain("파티(ZZZ999)에 들어왔어요");
  });

  it("아무 파티도 없으면 내가 만들고 상대를 초대한다", async () => {
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      if (url.endsWith("/api/taerin/party/open")) return jsonResponse({ ok: true, parties: [] });
      if (url.endsWith("/api/taerin/party") || url.endsWith("/api/taerin/party/")) {
        return jsonResponse(partyState({ code: "NEW234", member_count: 1 }));
      }
      if (url.includes("/api/taerin/party/NEW234/invite")) {
        return jsonResponse({ ok: true, invite: { id: "pi2", code: "NEW234", from: "기남" } });
      }
      throw new Error(`예상하지 못한 요청 ${url}`);
    }) as unknown as typeof fetch;

    const outcome = await partyWithMember(IDENTITY, "대장", null);
    expect(outcome.state?.code).toBe("NEW234");
    expect(outcome.message).toContain("초대했어요");
    expect(urls.some((url) => url.includes("/api/taerin/party/NEW234/invite"))).toBe(true);
  });
});

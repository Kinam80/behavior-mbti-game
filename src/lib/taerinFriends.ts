/**
 * 👋 태린이 마을 — 닉네임 친구 · 지금 접속 중 · 인앱 방 초대.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/friends` (routers/taerin_friends.py)
 * - 로그인 없음: **아바타 닉네임 + 접속 키**(아바타를 저장할 때 쓴 그 키)로 확인합니다.
 * - 친구: 닉네임으로 등록하면 **서로** 친구가 됩니다(상대도 내 친구 목록에 보임).
 * - 접속: 마을 화면이 열려 있는 동안 15초마다 조용히 알려, 친구가 새로 들어오면 알 수 있습니다.
 * - 초대: 방 코드를 함께 보내 상대 화면에 "○○님이 초대했어요 [바로 들어가기]" 카드를 띄웁니다.
 *   같은 사람에게 30초에 한 번만, `🔕 초대 안 받기` 상태면 보내지 못합니다(서버가 판정).
 * - 서버에 닿지 못해도 화면이 죽지 않게 모든 호출은 `FriendsError` 로 감싸 돌려줍니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { recallAvatarKey, recallAvatarName } from "./taerinAvatar";

export const FRIENDS_API = `${BOARDS_API_BASE}/api/taerin/friends`;

/**
 * 📨 v3.17.3 — 받은 초대·접속 변화를 확인하는 간격(ms).
 * 예전에는 15초 접속 핑 안에 묶여 있어 초대 팝업이 최대 15초 뒤에 떴습니다.
 * 이제 1.5초마다 가볍게(읽기 `sync` 버킷) 확인해 초대가 바로 뜹니다.
 */
export const FRIEND_POLL_MS = 1500;

export type InviteKind = "room" | "world" | "home";

export interface Identity {
  nickname: string;
  key: string;
}

export interface FriendEntry {
  nickname: string;
  online: boolean;
  /** 어디에 있는지 — "마을" · "방 AB12" · "내 집" */
  where: string;
  last_seen_sec: number;
  /** 💞 v3.6.0 — 지금 같은 방/마을에 있는지 */
  same_space?: boolean;
  /** 🌐 v3.17.3 — 친구가 있는 공용 채널 번호(`CH3` → 3). 채널에 없으면 0 */
  channel?: number;
  /** 🗺️ v3.17.3 — 친구가 있는 화면(`taerin`·`field`·`home`…) */
  page?: string;
  room?: string;
  /** 💞 우정 파워 0~100 (%) */
  power?: number;
  max_power?: number;
  bonus?: { attack: number; defense: number; full: boolean };
  last_interaction_sec?: number;
  /** 48시간 소멸까지 남은 초 */
  reset_in_sec?: number;
}

export interface OnlineEntry {
  nickname: string;
  where: string;
  /** 🌐 v3.17.3 — 지금 있는 채널 번호(없으면 0) */
  channel?: number;
  page?: string;
  room?: string;
  last_seen_sec: number;
  friend: boolean;
  me: boolean;
}

export interface FriendInvite {
  id: string;
  from: string;
  code: string;
  kind: InviteKind;
  at: number;
  age_sec: number;
}

export interface FriendsState {
  me: string;
  locked: boolean;
  friends: FriendEntry[];
  online: OnlineEntry[];
  invites: FriendInvite[];
  cooldown_sec: number;
  friendship?: {
    max: number;
    reset_after_sec: number;
    bonus_at_full: { attack: number; defense: number };
    same_space_double: boolean;
  };
}

export const EMPTY_FRIENDS: FriendsState = {
  me: "",
  locked: false,
  friends: [],
  online: [],
  invites: [],
  cooldown_sec: 0,
};

/** 서버가 내려 주는 `where` 문구 — 나와 친구 모두 같은 규칙 */
export function whereLabel(page: string, room: string): string {
  const code = (room || "").trim().toUpperCase();
  if (code) return `방 ${code}`;
  if (page === "home") return "내 집";
  if (page === "field") return "외곽";
  return "마을";
}

export function kindLabel(kind: InviteKind | string): string {
  if (kind === "home") return "내 집";
  if (kind === "world") return "마을";
  return "방";
}

export class FriendsError extends Error {
  status: number;
  detail: string;
  constructor(message: string, status = 0, detail = "") {
    super(message);
    this.name = "FriendsError";
    this.status = status;
    this.detail = detail || message;
  }
}

/** 내 아바타 닉네임·키 — 없으면 null(먼저 아바타를 만들어야 친구를 맺습니다) */
export function myFriendIdentity(): Identity | null {
  const nickname = recallAvatarName().trim();
  const key = recallAvatarKey().trim();
  if (!nickname || !key) return null;
  return { nickname, key };
}

const TIMEOUT_MS = 12000;

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new FriendsError("지금은 인터넷을 쓸 수 없어요.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${FRIENDS_API}${path}`, {
      method: init.method ?? "GET",
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: init.signal ?? controller.signal,
    });
    const body = (await response.json().catch(() => null)) as
      | (Record<string, unknown> & { detail?: unknown })
      | null;
    if (!response.ok) {
      const detail = typeof body?.detail === "string" ? body.detail : "";
      throw new FriendsError(detail || `서버가 ${response.status} 로 답했어요.`, response.status, detail);
    }
    return (body ?? {}) as T;
  } catch (error) {
    if (error instanceof FriendsError) throw error;
    if ((error as { name?: string } | null)?.name === "AbortError") {
      throw new FriendsError("서버 응답이 늦어요. 잠시 뒤 다시 해 주세요.");
    }
    throw new FriendsError("서버에 닿지 못했어요. 잠시 뒤 다시 해 주세요.");
  } finally {
    clearTimeout(timer);
  }
}

function query(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
}

function toState(body: Record<string, unknown>): FriendsState {
  const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  return {
    me: typeof body.me === "string" ? body.me : "",
    locked: body.locked === true,
    friends: list<FriendEntry>(body.friends),
    online: list<OnlineEntry>(body.online),
    invites: list<FriendInvite>(body.invites),
    cooldown_sec: typeof body.cooldown_sec === "number" ? body.cooldown_sec : 0,
  };
}

/** 친구 목록·접속자·받은 초대·잠금 상태를 모두 받습니다. */
export async function fetchFriends(identity: Identity): Promise<FriendsState> {
  const body = await request<Record<string, unknown>>(
    `?${query({ nickname: identity.nickname, key: identity.key })}`,
  );
  return toState(body);
}

/** 접속 알림(하트비트) — 마을에 있는 동안 15초마다 부릅니다. 응답은 fetchFriends 와 같습니다. */
export async function pingFriends(
  identity: Identity,
  page: string,
  room = "",
): Promise<FriendsState> {
  const body = await request<Record<string, unknown>>("/presence", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, page, room },
  });
  return toState(body);
}

export interface AddFriendResult {
  added: boolean;
  friend: string;
  message: string;
  state: FriendsState;
}

export async function addFriend(identity: Identity, friend: string): Promise<AddFriendResult> {
  const body = await request<Record<string, unknown>>("", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, friend },
  });
  return {
    added: body.added === true,
    friend: typeof body.friend === "string" ? body.friend : friend,
    message: typeof body.message === "string" ? body.message : "",
    state: toState(body),
  };
}

export async function removeFriend(identity: Identity, friend: string): Promise<FriendsState> {
  const body = await request<Record<string, unknown>>(
    `/${encodeURIComponent(friend)}?${query({ nickname: identity.nickname, key: identity.key })}`,
    { method: "DELETE" },
  );
  return toState(body);
}

export interface InviteResult {
  ok: boolean;
  invite: FriendInvite | null;
  message: string;
}

/** 접속 중인 친구(또는 접속자)에게 방 초대를 보냅니다 — 서버가 30초 쿨타임·잠금을 판정합니다. */
export async function sendFriendInvite(
  identity: Identity,
  to: string,
  code: string,
  kind: InviteKind = "room",
): Promise<InviteResult> {
  const body = await request<Record<string, unknown>>("/invite", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, to, code, kind },
  });
  return {
    ok: body.ok === true,
    invite: (body.invite as FriendInvite | null) ?? null,
    message: typeof body.message === "string" ? body.message : "",
  };
}

export interface RespondResult {
  status: "accepted" | "declined" | "expired" | "unknown";
  from: string;
  code: string;
  kind: InviteKind;
  already: boolean;
  message: string;
}

export async function respondInvite(
  identity: Identity,
  inviteId: string,
  accept: boolean,
): Promise<RespondResult> {
  const body = await request<Record<string, unknown>>(
    `/invites/${encodeURIComponent(inviteId)}/${accept ? "accept" : "decline"}`,
    { method: "POST", body: { nickname: identity.nickname, key: identity.key } },
  );
  const invite = (body.invite ?? {}) as Record<string, unknown>;
  return {
    status: (typeof invite.status === "string" ? invite.status : "unknown") as RespondResult["status"],
    from: typeof invite.from === "string" ? invite.from : "",
    code: typeof invite.code === "string" ? invite.code : "",
    kind: (typeof invite.kind === "string" ? invite.kind : "room") as InviteKind,
    already: invite.already === true,
    message: typeof body.message === "string" ? body.message : "",
  };
}

export interface VisitHomeResult {
  ok: boolean;
  host: string;
  code: string;
  place: string;
  message: string;
}

/** 🏠 친구 집 공간을 열고 코드를 받습니다 — 이 코드로 친구 집에 들어갑니다. */
export async function visitFriendHome(identity: Identity, host: string): Promise<VisitHomeResult> {
  const body = await request<Record<string, unknown>>("/home", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, host },
  });
  return {
    ok: body.ok === true,
    host: typeof body.host === "string" ? body.host : host,
    code: typeof body.code === "string" ? body.code : "",
    place: typeof body.place === "string" ? body.place : "home",
    message: typeof body.message === "string" ? body.message : "",
  };
}


export interface LockResult {
  locked: boolean;
  cleared: number;
}

/** `🔕 초대 안 받기` — 켜면 지금 쌓인 초대도 함께 치웁니다. */
export async function setInviteLock(identity: Identity, locked: boolean): Promise<LockResult> {
  const body = await request<Record<string, unknown>>("/lock", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, locked },
  });
  return {
    locked: body.locked === true,
    cleared: typeof body.cleared === "number" ? body.cleared : 0,
  };
}

/* ---------------- 이 기기에 남기는 잠금 표시(서버에 닿기 전에도 화면이 바로 바뀌게) ---------------- */

const LOCK_KEY = "taerin:friends:locked";

export function readInviteLock(): boolean {
  try {
    return window.localStorage.getItem(LOCK_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveInviteLock(locked: boolean): void {
  try {
    window.localStorage.setItem(LOCK_KEY, locked ? "1" : "0");
  } catch {
    /* 저장을 못 해도 이번 화면에서는 그대로 동작합니다 */
  }
}

/* ---------------- 작은 계산 ---------------- */

/** 새로 접속한 친구 — 이전 목록에 없던 사람(폴링 두 번 사이에 들어옴) */
export function newlyOnlineFriends(previous: FriendsState | null, next: FriendsState): string[] {
  if (!previous) return [];
  const before = new Set(previous.friends.filter((entry) => entry.online).map((entry) => entry.nickname));
  return next.friends
    .filter((entry) => entry.online && !before.has(entry.nickname))
    .map((entry) => entry.nickname);
}

/** 새로 온 초대 — 이미 보여 준 id 는 빼고 */
export function freshInvites(seen: Set<string>, state: FriendsState): FriendInvite[] {
  return state.invites.filter((invite) => !seen.has(invite.id));
}

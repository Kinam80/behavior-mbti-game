/**
 * 💌 태린이 지도 — 3D 마을 '친구 초대 방' API 클라이언트.
 *
 * 혼자 걷던 3D 마을 길에 초대 링크(`#/?room=AB12`)로 친구가 들어오면, 서버
 * (`api.hancum.com`)가 방 안 모든 사람의 자리·걷기·아바타·말풍선·감정표현을 들고 있다가
 * 0.8초마다 서로에게 나눠 줍니다. 앱은 받은 값을 그리기만 합니다(점수·판정 없음).
 *
 * - 말풍선·이모트의 `at` 은 서버 시각이고, 같은 응답의 `server_ms` 와 함께 오므로
 *   기기 시계가 달라도 "몇 초 전에 한 말"인지 정확히 알 수 있습니다.
 * - 이 브라우저의 자리(멤버 id·토큰)는 새로고침해도 이어지도록 sessionStorage 에 둡니다.
 */

import { TAERIN_API_BASE } from "./taerinRooms";
import type { AvatarParts } from "./taerinAvatar";

export const WORLD_ROOMS_API = `${TAERIN_API_BASE}/api/taerin/world-rooms`;

/** 방 하나에 모일 수 있는 사람 수 — 서버와 같은 값 */
export const WORLD_MAX_MEMBERS = 8;
/** 화면을 새로 고치는 간격(ms) — 0.5~1초 사이에서 부드럽게 보이는 값 */
export const WORLD_SYNC_MS = 800;
/** 내 말풍선·친구 말풍선이 머리 위에 떠 있는 시간(ms) */
export const WORLD_CHAT_MS = 6000;
/** 이만큼 말이 없으면 친구가 나간 것으로 본다(서버의 15초와 맞춘 안내용) */
export const WORLD_ACTIVE_SEC = 15;

export interface WorldEmote {
  id: string;
  /** 서버 시각(ms) */
  at: number;
}

export interface WorldChat {
  text: string;
  /** 서버 시각(ms) */
  at: number;
}

export interface WorldMember {
  id: string;
  nickname: string;
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  avatar: AvatarParts;
  emote: WorldEmote | null;
  chat: WorldChat | null;
  /** 🌐 v3.9.9 — 지금 맵("world" 광장 · "shop" 상점 · "field" 사냥터 …) */
  place?: string;
  joined_at: number;
}

export interface WorldRoomState {
  code: string;
  /** v3.6.0 — "world" 마을 · "home" 친구 집 · "field" 외곽 */
  place?: string;
  /** 🌐 v3.9.9 — 공용 채널이면 채널 번호(초대 방은 0) */
  channel?: number;
  /** 친구 집 주인 닉네임 */
  host_nickname?: string;
  max_members: number;
  member_count: number;
  /** 이 응답을 만든 서버 시각(ms) */
  server_ms: number;
  you_id: string | null;
  host_id: string | null;
  full: boolean;
  members: WorldMember[];
}

export interface WorldSeat {
  code: string;
  memberId: string;
  token: string;
  state: WorldRoomState;
}

export interface WorldPose {
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  emote?: { id: string } | null;
  chat?: { text: string } | null;
  avatar?: AvatarParts;
}

export class WorldRoomError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "WorldRoomError";
    this.status = status;
  }
}

const TIMEOUT_MS = 8000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new WorldRoomError("지금은 인터넷을 쓸 수 없어요.", 0);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${WORLD_ROOMS_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === "object" && typeof (body as { detail?: unknown }).detail === "string"
          ? String((body as { detail: string }).detail)
          : "잠시 문제가 생겼어요. 다시 해 볼까요?";
      throw new WorldRoomError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof WorldRoomError) throw error;
    throw new WorldRoomError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

interface SeatBody {
  code: string;
  member_id: string;
  token: string;
  state: WorldRoomState;
}

function toSeat(body: SeatBody): WorldSeat {
  return { code: body.code, memberId: body.member_id, token: body.token, state: body.state };
}

/* ---------------- 이 브라우저만의 이름표(중복 입장 방지) ---------------- */

const CLIENT_KEY = "taerin:world:client";

export function worldClientId(): string {
  try {
    const saved = window.localStorage.getItem(CLIENT_KEY);
    if (saved) return saved;
    const made = `c_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    window.localStorage.setItem(CLIENT_KEY, made);
    return made;
  } catch {
    return "";
  }
}

/* ---------------- 방 코드 읽기·링크 ---------------- */

const CODE_PATTERN = /^[2-9A-HJ-NP-Z]{4}$/;

/** `#/?room=AB12` · `?room=AB12` 어느 쪽으로 들어와도 방 코드를 읽습니다. */
export function readRoomCode(hash: string, search = ""): string | null {
  const candidates: string[] = [];
  const hashQuery = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  if (hashQuery) candidates.push(hashQuery);
  if (search) candidates.push(search.replace(/^\?/, ""));
  for (const query of candidates) {
    const params = new URLSearchParams(query);
    const raw = (params.get("room") ?? "").trim().toUpperCase();
    if (CODE_PATTERN.test(raw)) return raw;
  }
  return null;
}

/** 지금 주소에 붙어 있는 방 코드(없으면 null) */
export function roomCodeFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  return readRoomCode(window.location.hash, window.location.search);
}

export const WORLD_SITE_URL = "https://mbti.hancum.com/";

/** 친구에게 보낼 초대 링크 — 열면 그 방으로 바로 들어갑니다. */
export function worldRoomLink(code: string): string {
  return `${WORLD_SITE_URL}#/?room=${encodeURIComponent(code.trim().toUpperCase())}`;
}

/** 주소에 방 코드를 붙이거나(enter) 뗍니다(exit) — 새로고침 없이 해시만 바꿉니다. */
export function setRoomCodeInLocation(code: string | null): void {
  if (typeof window === "undefined") return;
  const hash = window.location.hash || "#/";
  const base = hash.split("?")[0] || "#/";
  const next = code ? `${base}?room=${encodeURIComponent(code.trim().toUpperCase())}` : base;
  if (next === window.location.hash) return;
  window.history.replaceState(null, "", next);
}

/* ---------------- 이 브라우저가 잡은 자리 ---------------- */

function seatKey(code: string): string {
  return `taerin:world:seat:${code.toUpperCase()}`;
}

export function readWorldSeat(code: string): { memberId: string; token: string } | null {
  try {
    const raw = window.sessionStorage.getItem(seatKey(code));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as { memberId?: unknown }).memberId === "string" &&
      typeof (parsed as { token?: unknown }).token === "string"
    ) {
      return { memberId: (parsed as { memberId: string }).memberId, token: (parsed as { token: string }).token };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveWorldSeat(code: string, seat: { memberId: string; token: string }): void {
  try {
    window.sessionStorage.setItem(seatKey(code), JSON.stringify(seat));
  } catch {
    /* 저장을 못 해도 이번에는 그대로 놉니다 */
  }
}

export function clearWorldSeat(code: string): void {
  try {
    window.sessionStorage.removeItem(seatKey(code));
  } catch {
    /* 무시 */
  }
}

/* ---------------- 아바타를 만들러 갔다 돌아올 때 기억하는 방 ---------------- */

const PENDING_KEY = "taerin:world:pending";

/** 초대 링크로 들어왔는데 아직 아바타가 없을 때 — 만들고 돌아오면 그 방으로 들어갑니다. */
export function rememberPendingRoom(code: string): void {
  try {
    window.sessionStorage.setItem(PENDING_KEY, code.trim().toUpperCase());
  } catch {
    /* 무시 */
  }
}

export function readPendingRoom(): string | null {
  try {
    const raw = (window.sessionStorage.getItem(PENDING_KEY) ?? "").trim().toUpperCase();
    return CODE_PATTERN.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function clearPendingRoom(): void {
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* 무시 */
  }
}

/* ---------------- 서버와 주고받기 ---------------- */

export async function createWorldRoom(input: {
  nickname: string;
  avatar: AvatarParts;
  maxMembers?: number;
  clientId?: string;
}): Promise<WorldSeat> {
  const body = await request<SeatBody>("", {
    method: "POST",
    body: JSON.stringify({
      nickname: input.nickname,
      avatar: input.avatar,
      max_members: input.maxMembers ?? WORLD_MAX_MEMBERS,
      client_id: input.clientId ?? "",
    }),
  });
  return toSeat(body);
}

export async function joinWorldRoom(input: {
  code: string;
  nickname: string;
  avatar: AvatarParts;
  clientId?: string;
}): Promise<WorldSeat> {
  const body = await request<SeatBody>(`/${encodeURIComponent(input.code.trim().toUpperCase())}/join`, {
    method: "POST",
    body: JSON.stringify({
      nickname: input.nickname,
      avatar: input.avatar,
      client_id: input.clientId ?? "",
    }),
  });
  return toSeat(body);
}

export async function syncWorldRoom(
  seat: { code: string; memberId: string; token: string },
  pose: WorldPose & { place?: string },
): Promise<WorldRoomState> {
  const body = await request<{ state: WorldRoomState }>(
    `/${encodeURIComponent(seat.code)}/state`,
    {
      method: "POST",
      body: JSON.stringify({
        member_id: seat.memberId,
        token: seat.token,
        x: pose.x,
        z: pose.z,
        yaw: pose.yaw,
        walking: pose.walking,
        // 🌐 v3.9.9 — 지금 맵(광장·상점·사냥터). 채널은 그대로 유지됩니다.
        place: pose.place ?? "world",
        avatar: pose.avatar,
        emote: pose.emote ? { id: pose.emote.id } : undefined,
        chat: pose.chat ? { text: pose.chat.text } : undefined,
      }),
    },
  );
  return body.state;
}

export async function fetchWorldRoom(code: string): Promise<WorldRoomState> {
  const body = await request<{ state: WorldRoomState }>(`/${encodeURIComponent(code)}`);
  return body.state;
}

export async function leaveWorldRoom(seat: {
  code: string;
  memberId: string;
  token: string;
}): Promise<WorldRoomState | null> {
  const body = await request<{ state: WorldRoomState | null }>(
    `/${encodeURIComponent(seat.code)}/leave`,
    {
      method: "POST",
      body: JSON.stringify({ member_id: seat.memberId, token: seat.token }),
    },
  );
  return body.state;
}

/* ---------------- 초대 링크 보내기 ---------------- */

export type WorldShareResult = "shared" | "copied" | "cancelled" | "failed";

export interface WorldShareTarget {
  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
}

export const WORLD_SHARE_TITLE = "태린이의 비밀 놀이터 · 같이 걷자!";

export async function shareWorldRoom(
  code: string,
  target: WorldShareTarget | undefined = globalThis.navigator,
): Promise<WorldShareResult> {
  const url = worldRoomLink(code);
  const data = {
    title: WORLD_SHARE_TITLE,
    text: `내 3D 마을 방(${code})에 초대할게! 링크를 누르면 같은 길에서 같이 걸어요 🚶`,
    url,
  };
  if (target && typeof target.share === "function") {
    try {
      await target.share(data);
      return "shared";
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") return "cancelled";
    }
  }
  try {
    if (!target?.clipboard) return "failed";
    await target.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/* ---------------- 화면에 쓰는 작은 계산 ---------------- */

/** 친구 머리 위에 지금 떠 있어야 할 말풍선인가 */
export function isChatVisible(member: WorldMember, serverMs: number): boolean {
  if (!member.chat) return false;
  const age = serverMs - member.chat.at;
  return age >= 0 && age <= WORLD_CHAT_MS;
}

/** 받은 순간부터 말풍선이 사라질 때까지 남은 시간(ms) */
export function chatRemainingMs(member: WorldMember, serverMs: number): number {
  if (!member.chat) return 0;
  return Math.max(0, WORLD_CHAT_MS - (serverMs - member.chat.at));
}

/** 이모트를 시작한 지 얼마나 지났는지(ms) — 3D 가 그 지점부터 동작을 이어 그립니다. */
export function emoteAgeMs(member: WorldMember, serverMs: number): number {
  if (!member.emote) return 0;
  return Math.max(0, serverMs - member.emote.at);
}

/** 나를 뺀 친구들 — 3D 길에 그릴 사람들 */
export function otherMembers(state: WorldRoomState | null, youId: string | null): WorldMember[] {
  if (!state) return [];
  return state.members.filter((member) => member.id !== youId);
}

export function roomCountLabel(state: WorldRoomState | null): string {
  if (!state) return `0/${WORLD_MAX_MEMBERS}`;
  return `${state.member_count}/${state.max_members}`;
}

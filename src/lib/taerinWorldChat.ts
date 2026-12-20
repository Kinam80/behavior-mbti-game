/**
 * 💬 태린이 마을 — 채팅 3채널(전체 · 파티 · 귓속말) 클라이언트 (v3.6.0).
 *
 * 예전 채팅은 **초대 방의 위치 동기화(0.8초)** 에 얹혀 있었습니다. 그래서
 * - 방에 없으면(혼자 마을) 아무 말도 오가지 않고,
 * - 위치 요청이 한 번 실패하면 보내려던 말이 사라지고,
 * - 내 말이 기록에 남지 않았습니다(말풍선만 떴다 사라짐).
 *
 * 이제 채팅은 전용 주소(`/api/taerin/world-chat`)로 **따로** 오갑니다.
 * - `world`   전체 — 마을에 접속한 **모든 사람**에게
 * - `party`   파티 — 같은 초대 방/친구 집 사람에게만
 * - `whisper` 귓속말 — 닉네임을 지정한 **1:1**(보낸 사람·받은 사람만)
 */

import { TAERIN_API_BASE } from "./taerinRooms";
import { myFriendIdentity, type Identity } from "./taerinFriends";

export const WORLD_CHAT_API = `${TAERIN_API_BASE}/api/taerin/world-chat`;

/** 새 말을 받는 간격(ms) — v3.17.3: 2초 → 1초(채팅이 체감상 바로 뜨게) */
export const CHAT_POLL_MS = 1000;
/** 화면에 남기는 최근 줄 수 */
export const CHAT_KEEP = 60;

export type ChatChannel = "world" | "party" | "whisper";

export interface WorldChatMessage {
  id: string;
  channel: ChatChannel;
  from: string;
  to: string;
  room: string;
  text: string;
  /** 서버 시각(ms) */
  at: number;
  mine: boolean;
}

export interface ChatSeat {
  room: string;
  memberId: string;
  token: string;
}

export interface ChatPoll {
  ok: boolean;
  me: string;
  server_ms: number;
  channel: { world: boolean; party: boolean; whisper: boolean };
  party_place: string;
  messages: WorldChatMessage[];
  online?: { nickname: string; where: string; same_space: boolean }[];
}

export class WorldChatError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "WorldChatError";
    this.status = status;
  }
}

export const CHANNEL_LABEL: Record<ChatChannel, string> = {
  world: "전체",
  party: "파티",
  whisper: "귓속말",
};

export const CHANNEL_BADGE: Record<ChatChannel, string> = {
  world: "🌍 전체",
  party: "🎉 파티",
  whisper: "🤫 귓속말",
};

const TIMEOUT_MS = 8000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new WorldChatError("지금은 인터넷을 쓸 수 없어요.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${WORLD_CHAT_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === "object" && typeof (body as { detail?: unknown }).detail === "string"
          ? String((body as { detail: string }).detail)
          : "말을 주고받지 못했어요.";
      throw new WorldChatError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof WorldChatError) throw error;
    throw new WorldChatError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.");
  } finally {
    clearTimeout(timer);
  }
}

export async function sendWorldChat(
  input: { channel: ChatChannel; text: string; to?: string; seat?: ChatSeat | null },
  identity: Identity | null = myFriendIdentity(),
): Promise<WorldChatMessage> {
  if (!identity) throw new WorldChatError("아바타를 먼저 만들어 주세요.");
  const body = await request<{ message: WorldChatMessage }>("/send", {
    method: "POST",
    body: JSON.stringify({
      nickname: identity.nickname,
      key: identity.key,
      channel: input.channel,
      text: input.text,
      to: input.to ?? "",
      room: input.seat?.room ?? "",
      member_id: input.seat?.memberId ?? "",
      token: input.seat?.token ?? "",
    }),
  });
  return { ...body.message, mine: body.message.from === identity.nickname };
}

export async function pollWorldChat(
  input: { since: number; seat?: ChatSeat | null; withOnline?: boolean },
  identity: Identity | null = myFriendIdentity(),
): Promise<ChatPoll> {
  if (!identity) throw new WorldChatError("아바타를 먼저 만들어 주세요.");
  const params = new URLSearchParams({
    nickname: identity.nickname,
    key: identity.key,
    since: String(Math.max(0, Math.floor(input.since))),
    room: input.seat?.room ?? "",
    member_id: input.seat?.memberId ?? "",
    token: input.seat?.token ?? "",
    online: input.withOnline ? "1" : "0",
  });
  return request<ChatPoll>(`/poll?${params.toString()}`);
}

/* ---------------- 화면에 쓰는 작은 계산 ---------------- */

/**
 * 🐞 v3.17.3 — 서버는 `since` 와 **같은 ms 의 말도 다시**(`>=`) 내려 줍니다.
 * 그래서 매 폴링마다 마지막 말이 또 오는데, 합치기(`mergeMessages`)는 id 로 걸러도
 * **미리보기 바·귓속말 알림·우정 파워**는 그 되풀이되는 말에 또 반응했습니다
 * (제보 사진 `7311`: "대장 어" 미리보기 바가 2초마다 깜빡이며 안 사라짐).
 * 이 함수로 **아직 못 본 id**만 골라 그 말에만 반응합니다.
 */
export function freshChatMessages<T extends { id: string }>(known: Set<string>, incoming: readonly T[]): T[] {
  const out: T[] = [];
  const seen = new Set(known);
  for (const row of incoming) {
    if (!row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

/** 받은 말을 id 로 겹치지 않게 합칩니다(같은 ms 의 말도 잃지 않습니다). */
export function mergeMessages(
  current: WorldChatMessage[],
  incoming: WorldChatMessage[],
  limit = CHAT_KEEP,
): WorldChatMessage[] {
  if (!incoming.length) return current;
  const seen = new Set(current.map((row) => row.id));
  const next = [...current];
  for (const row of incoming) {
    if (!row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    next.push(row);
  }
  next.sort((left, right) => left.at - right.at);
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/** 다음 `since` — 받은 말 중 가장 늦은 시각(없으면 그대로) */
export function nextCursor(messages: WorldChatMessage[], current: number): number {
  let cursor = current;
  for (const row of messages) if (row.at > cursor) cursor = row.at;
  return cursor;
}

/** 채널 하나의 기록만 */
export function channelMessages(
  messages: WorldChatMessage[],
  channel: ChatChannel,
  me: string,
): WorldChatMessage[] {
  if (channel === "whisper") {
    return messages.filter(
      (row) => row.channel === "whisper" && (row.from === me || row.to === me || row.mine),
    );
  }
  return messages.filter((row) => row.channel === channel);
}

/** 머리 위 말풍선 — 같은 채널의 가장 최근 한 줄(보낸 사람별) */
export function bubblesByAuthor(
  messages: WorldChatMessage[],
  channel: ChatChannel,
  serverMs: number,
  withinMs = 6000,
  me = "",
): Record<string, WorldChatMessage> {
  const out: Record<string, WorldChatMessage> = {};
  for (const row of messages) {
    if (row.channel !== channel) continue;
    if (channel === "whisper" && row.to && row.from !== me && row.to !== me) continue;
    if (channel === "whisper" && row.from === me) continue;
    if (serverMs - row.at > withinMs) continue;
    const before = out[row.from];
    if (!before || before.at < row.at) out[row.from] = row;
  }
  return out;
}

/** 서버가 준 사람 목록 — 귓속말 상대 고르기(친구 먼저) */
export function whisperTargets(
  online: { nickname: string; where: string; same_space: boolean }[] | undefined,
  friends: { nickname: string; online: boolean }[],
  me: string,
): { nickname: string; where: string; friend: boolean }[] {
  const friendNames = new Set(friends.map((entry) => entry.nickname));
  const rows = (online ?? [])
    .filter((entry) => entry.nickname && entry.nickname !== me)
    .map((entry) => ({ nickname: entry.nickname, where: entry.where, friend: friendNames.has(entry.nickname) }));
  return rows.sort((left, right) => Number(right.friend) - Number(left.friend) || left.nickname.localeCompare(right.nickname));
}

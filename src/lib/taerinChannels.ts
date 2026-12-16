/**
 * 🌐 태린이 마을 — 공용 채널(1채널~N채널, 정원 10명) 클라이언트 (v3.9.9).
 *
 * 2026-12-15 요청: *"접속할 때마다 각자 개별 방 코드로 흩어져 혼자 있게 되는 구조를,
 * 채널(공용 방) 자동 배정 + 채널 선택 방식으로 개편해 줘. 1채널 우선, 정원 10명,
 * 10명이 차면 2채널. 상단에 `1채널 (3/10명)`, 눌러서 이동. 건물·사냥터에 가도 채널 유지."*
 *
 * 역할
 * - 접속하면 **초대 코드 없이** 서버가 1채널부터 빈자리로 배정합니다(`enterChannel`).
 * - 내 자리(채널 번호·멤버 id·토큰)는 `localStorage` 에 남겨 **맵을 옮겨도** 이어집니다.
 * - 화면(마을)이 0.8초마다 위치를 올리는 동안, 건물·사냥터에서는 12초마다 `heartbeat` 로
 *   "아직 여기 있어요"만 보냅니다(자리·번호 그대로, `place` 만 바뀜).
 * - 내 집(개인 공간)에 들어가면 자리를 비웁니다(`leaveChannel`) — 돌아올 때는 기억해 둔 번호로.
 */

import { TAERIN_API_BASE } from "./taerinRooms";

export const CHANNELS_API = `${TAERIN_API_BASE}/api/taerin/world-channels`;

/** 한 채널에 모일 수 있는 사람 수 — 서버와 같은 값 */
export const CHANNEL_MAX_MEMBERS = 10;
/** 건물·사냥터에서 자리를 지키는 신호 간격(ms) */
export const CHANNEL_BEAT_MS = 12000;
/** 저장해 둔 자리를 쓸 수 있는 시간(ms) — 서버가 60초 조용하면 자리를 비웁니다 */
export const CHANNEL_SEAT_TTL_MS = 60 * 60 * 1000;

export interface ChannelRow {
  number: number;
  code: string;
  member_count: number;
  max_members: number;
  full: boolean;
  open: boolean;
}

export interface ChannelSeat {
  channel: number;
  code: string;
  memberId: string;
  token: string;
  /** 저장 시각(ms) */
  at: number;
}

export interface ChannelMember {
  id: string;
  nickname: string;
  place: string;
  x?: number;
  z?: number;
}

export interface ChannelState {
  channel: number;
  code: string;
  member_id: string;
  token: string;
  member_count: number;
  max_members: number;
  members: ChannelMember[];
  channels: ChannelRow[];
  /** 요청한 번호가 다 차서 다른 번호로 배정됐는지 */
  moved?: boolean;
  requested?: number;
  resumed?: boolean;
}

export class ChannelError extends Error {
  status: number;
  channels: ChannelRow[];
  constructor(message: string, status = 0, channels: ChannelRow[] = []) {
    super(message);
    this.name = "ChannelError";
    this.status = status;
    this.channels = channels;
  }
}

const SEAT_KEY = "taerin:channel:seat";
const PICK_KEY = "taerin:channel:pick";
const TIMEOUT_MS = 8000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new ChannelError("지금은 인터넷을 쓸 수 없어요.");
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;
  try {
    const response = await doFetch(`${CHANNELS_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: controller?.signal,
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const payload = (body ?? {}) as Record<string, unknown>;
    if (!response.ok) {
      const detail = typeof payload.detail === "string" ? payload.detail : `요청이 막혔어요 (${response.status})`;
      const channels = Array.isArray(payload.channels) ? (payload.channels as ChannelRow[]) : [];
      throw new ChannelError(detail, response.status, channels);
    }
    return payload as T;
  } catch (caught) {
    if (caught instanceof ChannelError) throw caught;
    if (caught instanceof Error && caught.name === "AbortError") {
      throw new ChannelError("서버가 늦게 답해요 — 잠시 뒤에 다시 해 주세요.");
    }
    throw new ChannelError(caught instanceof Error ? caught.message : "채널에 연결하지 못했어요.");
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ---------------- 내 자리 저장(브라우저) ---------------- */

export function readChannelSeat(): ChannelSeat | null {
  try {
    const raw = window.localStorage.getItem(SEAT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChannelSeat>;
    const channel = Number(parsed.channel ?? 0);
    const memberId = String(parsed.memberId ?? "");
    const token = String(parsed.token ?? "");
    const code = String(parsed.code ?? "");
    const at = Number(parsed.at ?? 0);
    if (!channel || !memberId || !token || !code) return null;
    if (Date.now() - at > CHANNEL_SEAT_TTL_MS) return null;
    return { channel, code, memberId, token, at };
  } catch {
    return null;
  }
}

export function saveChannelSeat(seat: Omit<ChannelSeat, "at"> & { at?: number }): ChannelSeat {
  const next: ChannelSeat = { ...seat, at: seat.at ?? Date.now() };
  try {
    window.localStorage.setItem(SEAT_KEY, JSON.stringify(next));
    window.localStorage.setItem(PICK_KEY, String(next.channel));
  } catch {
    /* 저장이 막혀도 이번 화면은 그대로 동작합니다. */
  }
  return next;
}

export function clearChannelSeat(): void {
  try {
    window.localStorage.removeItem(SEAT_KEY);
  } catch {
    /* 무시 */
  }
}

/** 마지막으로 있던 채널 번호(다시 접속하거나 내 집에서 돌아올 때) */
export function readChannelPick(): number {
  try {
    const value = Number(window.localStorage.getItem(PICK_KEY) ?? 0);
    return Number.isFinite(value) && value >= 1 ? Math.trunc(value) : 0;
  } catch {
    return 0;
  }
}

export function rememberChannelPick(channel: number): void {
  if (!channel) return;
  try {
    window.localStorage.setItem(PICK_KEY, String(Math.trunc(channel)));
  } catch {
    /* 무시 */
  }
}

/* ---------------- API ---------------- */

function toChannelState(body: Record<string, unknown>): ChannelState {
  const state = (body.state ?? {}) as Record<string, unknown>;
  const members = Array.isArray(state.members) ? (state.members as Record<string, unknown>[]) : [];
  return {
    channel: Number(body.channel ?? state.channel ?? 0),
    code: String(body.code ?? state.code ?? ""),
    member_id: String(body.member_id ?? ""),
    token: String(body.token ?? ""),
    member_count: Number(state.member_count ?? members.length),
    max_members: Number(state.max_members ?? CHANNEL_MAX_MEMBERS),
    members: members.map((member) => ({
      id: String(member.id ?? ""),
      nickname: String(member.nickname ?? ""),
      place: String(member.place ?? "world"),
      x: Number(member.x ?? 0),
      z: Number(member.z ?? 0),
    })),
    channels: Array.isArray(body.channels) ? (body.channels as ChannelRow[]) : [],
    moved: Boolean(body.moved),
    requested: Number(body.requested ?? 0),
    resumed: Boolean(body.resumed),
  };
}

export async function enterChannel(input: {
  nickname: string;
  avatar?: Record<string, string> | null;
  clientId?: string;
  channel?: number;
  place?: string;
}): Promise<ChannelState> {
  const body = await request<Record<string, unknown>>("/enter", {
    method: "POST",
    body: JSON.stringify({
      nickname: input.nickname,
      avatar: input.avatar ?? null,
      client_id: input.clientId ?? "",
      channel: input.channel ?? 0,
      place: input.place ?? "world",
    }),
  });
  const next = toChannelState(body);
  if (next.code && next.member_id && next.token) {
    saveChannelSeat({
      channel: next.channel,
      code: next.code,
      memberId: next.member_id,
      token: next.token,
    });
  }
  return next;
}

export async function moveChannel(seat: ChannelSeat, channel: number): Promise<ChannelState> {
  const body = await request<Record<string, unknown>>("/move", {
    method: "POST",
    body: JSON.stringify({ member_id: seat.memberId, token: seat.token, channel }),
  });
  const next = toChannelState(body);
  if (next.code && next.member_id && next.token) {
    saveChannelSeat({
      channel: next.channel,
      code: next.code,
      memberId: next.member_id,
      token: next.token,
    });
  }
  return next;
}

export async function heartbeatChannel(
  seat: ChannelSeat,
  place: string,
  extra: { nickname?: string; clientId?: string; avatar?: Record<string, string> | null } = {},
): Promise<ChannelState> {
  const body = await request<Record<string, unknown>>("/heartbeat", {
    method: "POST",
    body: JSON.stringify({
      member_id: seat.memberId,
      token: seat.token,
      place,
      nickname: extra.nickname ?? "",
      client_id: extra.clientId ?? "",
      avatar: extra.avatar ?? null,
    }),
  });
  const next = toChannelState(body);
  if (next.code && next.member_id && next.token) {
    saveChannelSeat({
      channel: next.channel,
      code: next.code,
      memberId: next.member_id,
      token: next.token,
    });
  }
  return next;
}

export async function leaveChannel(seat: ChannelSeat): Promise<void> {
  try {
    await request("/leave", {
      method: "POST",
      body: JSON.stringify({ member_id: seat.memberId, token: seat.token }),
    });
  } catch {
    /* 이미 비었거나 서버가 쉬는 중 — 화면은 그대로 나갑니다. */
  }
  clearChannelSeat();
}

export async function fetchChannels(): Promise<ChannelRow[]> {
  const body = await request<{ channels?: ChannelRow[] }>("");
  return Array.isArray(body.channels) ? body.channels : [];
}

/* ---------------- 화면용 도우미 ---------------- */

/** `1채널 (3/10명)` — 상단 배지 글자 */
export function channelLabel(channel: number, count: number, max = CHANNEL_MAX_MEMBERS): string {
  if (!channel) return "채널 연결 중…";
  return `${channel}채널 (${Math.max(0, Math.min(count, max))}/${max}명)`;
}

/** 채널 목록 한 줄의 이름 — `2채널` */
export function channelRowLabel(row: ChannelRow): string {
  return `${row.number}채널`;
}

/** 채널 목록 한 줄의 인원 — `3/10명` */
export function channelRowCount(row: ChannelRow): string {
  return `${row.member_count}/${row.max_members}명`;
}

/** 서버가 준 방 코드가 채널(`CH3`)인지 */
export function isChannelCode(code: string | null | undefined): boolean {
  return /^CH\d+$/.test(String(code ?? "").toUpperCase());
}

/** 채널 코드(`CH3`)에서 번호(3) */
export function channelNumberFromCode(code: string | null | undefined): number {
  const matched = String(code ?? "").toUpperCase().match(/^CH(\d+)$/);
  return matched ? Number(matched[1]) : 0;
}

/** 지금 자리에서 같은 맵에 있는 사람만(마을 3D 에 그릴 사람) */
export function membersInPlace(members: readonly ChannelMember[], place: string): ChannelMember[] {
  return members.filter((member) => (member.place || "world") === place);
}

/** 채널 자리에 대한 짧은 안내 문구 */
export function channelNotice(state: ChannelState): string {
  if (state.moved && state.requested && state.requested !== state.channel) {
    return `${state.requested}채널이 가득 차서 ${state.channel}채널로 들어왔어요`;
  }
  return `🌐 ${state.channel}채널에 들어왔어요 — ${state.member_count}/${state.max_members}명`;
}

/**
 * 👋 v3.14.1 — 아바타가 아직 없는 손님도 **공용 채널에 자동 배정**되게 하는 임시 이름.
 *
 * 예전에는 아바타가 있어야만 채널에 들어가서, 신규/게스트 화면에는 `1채널 (N/10명)`
 * 배지가 아예 없고 다른 사람도 볼 수 없었습니다(2026-12-16 제보).
 * 브라우저마다 다른 `손님 + 4자리`(같은 기기 새로고침이면 같은 이름)로 들어가고,
 * 아바타를 만들면 그때는 진짜 닉네임으로 채널에 이어 들어갑니다.
 */
export function guestChannelName(): string {
  let seed = "";
  try {
    seed = window.localStorage.getItem("taerin:world:client") ?? "";
    if (!seed) {
      seed = `c_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
      window.localStorage.setItem("taerin:world:client", seed);
    }
  } catch {
    seed = `c_${Date.now().toString(36)}`;
  }
  const tail = seed.replace(/[^a-z0-9]/gi, "").slice(-4).toUpperCase().padStart(4, "0");
  return `손님${tail}`;
}

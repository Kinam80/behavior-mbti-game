/**
 * 🤝 v3.13.0 — **친구와 파티 · 파티 던전 동시 입장** 클라이언트.
 *
 * 2026-12-16 권기남 님 지시(#19602)
 *  - 마을·던전 입구에서 **파티 만들기 / 코드로 참가 / 열린 파티 목록**으로 함께 들어간다.
 *  - 파티원이 같은 던전 방에 서고, **보스 HP 를 서버가 공유**한다(둘이 함께 깎음).
 *  - **1인 단독 입장은 관리자만** — 일반 유저는 2명 이상이어야 하고,
 *    서버(`POST /api/taerin/party/{code}/enter`)도 같은 규칙으로 막습니다.
 *
 * 왜 서버가 보스 HP 를 갖나
 *  - 각자 기기에서 HP 를 깎으면 친구 화면의 보스가 따로 놉니다. 그래서 **한 방의 보스는 서버 한 곳**이
 *    HP 를 들고, 내 타격은 `attack` 으로 알려(0.5초 간격) 서버가 정한 HP 를 그대로 그립니다.
 *  - 드롭도 서버가 **사람마다 따로** 뽑아 주고(`last_drop`), 내 화면이 그것을 보관함에 넣습니다.
 *  - 혼자(관리자) 도전은 예전처럼 **기기 안에서** 돌아갑니다(서버가 없어도 됨).
 *
 * 요청은 1.2초에 한 번(`PARTY_POLL_MS`) 그리고 공격할 때만 보냅니다 — `rate_limit.py` 의
 * `play`(분당 360) 안에 넉넉히 들어옵니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import type { GearLook } from "./taerinDungeon";

export const PARTY_API = `${BOARDS_API_BASE}/api/taerin/party`;
/** 파티 상태 갱신 간격 — 1.2초(서버 rate_limit `play` 분당 360 안) */
export const PARTY_POLL_MS = 1200;
/** 서버도 이 간격보다 잦은 타격을 무시합니다(0.35초) */
export const PARTY_ATTACK_GAP_MS = 420;

export type PartyGearSlot = "weapon" | "top" | "bottom" | "gloves" | "shoes";

/** 서버로 보내는 방어구 4부위(전송 형식) */
export interface BodyGearPayload {
  top: PartyGear | null;
  bottom: PartyGear | null;
  gloves: PartyGear | null;
  shoes: PartyGear | null;
}

/** 화면이 그리는 방어구 4부위 */
export interface BodyLooks {
  top: GearLook | null;
  bottom: GearLook | null;
  gloves: GearLook | null;
  shoes: GearLook | null;
}

export interface PartyGear {
  baseId: string;
  level: number;
  tier: number;
  kind: string;
  color: string;
  glow: string;
  grade: string;
}

export interface PartyMember {
  id: string;
  nickname: string;
  is_me: boolean;
  is_leader: boolean;
  admin: boolean;
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  attack_at: number;
  boss_no: number;
  weapon: PartyGear | null;
  /** 예전 이름 — 상의 한 벌(서버가 `body.top` 을 그대로 넣어 줍니다) */
  armor: PartyGear | null;
  /** ⚔️ v3.14.0 — 방어구 4부위(상의·하의·장갑·신발) */
  body?: Partial<Record<PartyGearSlot, PartyGear | null>> | null;
  /** 👑 v3.14.0 — [신화 전장 세트] 9/9 를 입고 있는가 */
  mythic?: boolean;
  avatar: Record<string, string>;
  last_drop: { outcome: "weapon" | "armor" | "none"; gear: string | null } | null;
  /** 🌍 v3.17.3 — 지금 어느 화면에 있는지(village·hunt·gather·dungeon) */
  place?: string;
  seen_sec: number;
}

export interface PartyDungeon {
  boss_no: number;
  hp: number;
  max_hp: number;
  kills: number;
  respawn_in: number;
  down: boolean;
}

export interface PartyState {
  ok: boolean;
  code: string;
  leader: string;
  max_members: number;
  members: PartyMember[];
  member_count: number;
  you: string;
  can_solo: boolean;
  min_members: number;
  /** 👑 v3.14.0 — 신화 세트 파티 버프(2 = 공격 ×2). 여러 명이 입어도 2 그대로 */
  attack_buff?: number;
  /** 파티에서 신화 세트 9/9 를 입은 사람 수 */
  mythic_count?: number;
  dungeon: PartyDungeon;
  server_ms: number;
}

export interface OpenParty {
  code: string;
  leader: string;
  members: number;
  max_members: number;
  boss_no: number;
  age_sec: number;
  /** v3.17.3 — 지금 이 파티에 있는 사람들(친구가 파티원으로 있으면 그 파티로 들어가게) */
  member_names?: string[];
}

/** v3.17.3 — 친구 창 [🤝 파티 맺기] 한 번으로 상대 화면에 뜨는 파티 초대 */
export interface PartyInvite {
  id: string;
  code: string;
  from: string;
  at: number;
  age_sec: number;
  leader: string;
  member_count: number;
  max_members: number;
}

export interface AttackResult {
  ok: boolean;
  hp: number;
  max_hp: number;
  killed: boolean;
  down: boolean;
  respawn_in: number;
  drop: { outcome: "weapon" | "armor" | "none"; gear: string | null } | null;
}

export class PartyError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "PartyError";
    this.status = status;
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new PartyError("지금은 인터넷을 쓸 수 없어요.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await doFetch(`${PARTY_API}${path}`, {
      method: init.method ?? "GET",
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && typeof (payload as { detail?: unknown }).detail === "string"
          ? String((payload as { detail: string }).detail)
          : "파티 서버가 잠시 쉬고 있어요.";
      throw new PartyError(detail, response.status);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof PartyError) throw error;
    throw new PartyError("파티 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.");
  } finally {
    clearTimeout(timer);
  }
}

/** 화면이 그릴 수 있는 형태로만 — 서버가 준 값을 그대로 쓰되 없으면 null */
export function gearLookFrom(member: PartyMember, slot: PartyGearSlot): GearLook | null {
  const gear =
    slot === "weapon" ? member.weapon : slot === "top" && !member.body ? member.armor : (member.body?.[slot] ?? null);
  if (!gear || !gear.baseId) return null;
  return {
    baseId: gear.baseId,
    kind: slot,
    level: Math.max(0, Math.min(50, Number(gear.level) || 0)),
    tier: Math.max(1, Math.min(21, Number(gear.tier) || 1)),
    color: gear.color || "#cfd8e3",
    glow: gear.glow || "#ffffff",
    grade: gear.grade || "기본",
  };
}

/** 파티원의 방어구 4부위 — 화면이 `body` 로 그립니다 */
export function bodyLooksFrom(member: PartyMember): BodyLooks | null {
  if (!member.body && !member.armor) return null;
  return {
    top: gearLookFrom(member, "top"),
    bottom: gearLookFrom(member, "bottom"),
    gloves: gearLookFrom(member, "gloves"),
    shoes: gearLookFrom(member, "shoes"),
  };
}

export function gearPayload(look: GearLook | null): PartyGear | null {
  if (!look) return null;
  return {
    baseId: look.baseId,
    level: look.level,
    tier: look.tier,
    kind: look.kind,
    color: look.color,
    glow: look.glow,
    grade: look.grade,
  };
}

/* ------------------------------------------------------------------ *\
 * 서버 호출 — 모두 짧고 명확하게
\* ------------------------------------------------------------------ */

export async function createParty(identity: { nickname: string; key: string }, avatar?: Record<string, string>): Promise<PartyState> {
  return request<PartyState>("", { method: "POST", body: { nickname: identity.nickname, key: identity.key, avatar } });
}

export async function joinParty(
  code: string,
  identity: { nickname: string; key: string },
  avatar?: Record<string, string>,
): Promise<PartyState> {
  return request<PartyState>(`/${encodeURIComponent(code)}/join`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, avatar },
  });
}

export async function fetchParty(
  code: string,
  identity: { nickname: string; key: string },
): Promise<PartyState> {
  const params = new URLSearchParams({ nickname: identity.nickname, key: identity.key });
  return request<PartyState>(`/${encodeURIComponent(code)}?${params.toString()}`);
}

export async function pushPartyState(
  code: string,
  identity: { nickname: string; key: string },
  payload: {
    x: number;
    z: number;
    yaw: number;
    walking: boolean;
    attackAt?: number;
    weapon?: PartyGear | null;
    armor?: PartyGear | null;
    /** ⚔️ v3.14.0 — 방어구 4부위 */
    body?: BodyGearPayload | null;
    /** 👑 신화 세트 9/9 */
    mythic?: boolean;
    avatar?: Record<string, string>;
    /** 🌍 v3.17.3 — 지금 화면(village·hunt·gather·dungeon) */
    place?: string;
  },
): Promise<PartyState> {
  return request<PartyState>(`/${encodeURIComponent(code)}/state`, {
    method: "POST",
    body: {
      nickname: identity.nickname,
      key: identity.key,
      x: payload.x,
      z: payload.z,
      yaw: payload.yaw,
      walking: payload.walking,
      place: payload.place ?? undefined,
      attack_at: payload.attackAt ? payload.attackAt / 1000 : 0,
      weapon: payload.weapon ?? undefined,
      armor: payload.armor ?? undefined,
      body: payload.body ?? undefined,
      mythic: Boolean(payload.mythic),
      avatar: payload.avatar,
    },
  });
}

export async function enterDungeon(
  code: string,
  identity: { nickname: string; key: string },
  bossNo: number,
): Promise<PartyState> {
  return request<PartyState>(`/${encodeURIComponent(code)}/enter`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, boss_no: bossNo },
  });
}

export async function attackBoss(
  code: string,
  identity: { nickname: string; key: string },
  bossNo: number,
  damage: number,
): Promise<AttackResult> {
  return request<AttackResult>(`/${encodeURIComponent(code)}/attack`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, boss_no: bossNo, damage },
  });
}

export async function leaveParty(code: string, identity: { nickname: string; key: string }): Promise<void> {
  await request<{ ok: boolean }>(`/${encodeURIComponent(code)}/leave`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

export async function listOpenParties(): Promise<OpenParty[]> {
  const body = await request<{ ok: boolean; parties: OpenParty[] }>("/open");
  return Array.isArray(body.parties) ? body.parties : [];
}

/* ------------------------------------------------------------------ *\
 * 🤝 v3.17.3 — 파티 초대 (서버가 저장 · 상대 화면에 1.2초 안에 뜸)
\* ------------------------------------------------------------------ */

/** 파티원이 상대를 초대합니다 — 받는 사람 화면에 [파티 들어가기] 팝업이 뜹니다. */
export async function inviteToParty(
  code: string,
  identity: { nickname: string; key: string },
  to: string,
): Promise<PartyInvite> {
  const body = await request<{ ok: boolean; invite: PartyInvite; message?: string }>(
    `/${encodeURIComponent(code)}/invite`,
    {
      method: "POST",
      body: { nickname: identity.nickname, key: identity.key, to },
    },
  );
  return body.invite;
}

/** 내게 온 파티 초대 목록 — 아직 파티에 들어가지 않았을 때만 부릅니다. */
export async function fetchPartyInvites(identity: { nickname: string; key: string }): Promise<PartyInvite[]> {
  const params = new URLSearchParams({ nickname: identity.nickname, key: identity.key });
  const body = await request<{ ok: boolean; invites: PartyInvite[] }>(`/invites?${params.toString()}`);
  return Array.isArray(body.invites) ? body.invites : [];
}

/** 받은 파티 초대 수락 → 그 파티 상태(멤버·보스 HP)를 그대로 돌려줍니다. */
export async function acceptPartyInvite(
  identity: { nickname: string; key: string },
  inviteId: string,
): Promise<PartyState> {
  return request<PartyState>(`/invites/${encodeURIComponent(inviteId)}/accept`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

/** 받은 파티 초대 거절 */
export async function declinePartyInvite(
  identity: { nickname: string; key: string },
  inviteId: string,
): Promise<void> {
  await request<{ ok: boolean }>(`/invites/${encodeURIComponent(inviteId)}/decline`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

/* ------------------------------------------------------------------ *\
 * 화면에 쓰는 작은 계산
\* ------------------------------------------------------------------ */

/** 이 파티로 **던전에 들어갈 수 있는가** — 관리자는 1인, 일반은 2인부터 */
export function canEnterDungeon(state: PartyState | null, isAdmin: boolean): { ok: boolean; reason: string } {
  if (!state) return { ok: false, reason: "파티를 먼저 만들어 주세요" };
  if (isAdmin) return { ok: true, reason: "관리자 1인 테스트 입장" };
  if (state.member_count >= 2) return { ok: true, reason: `${state.member_count}명 함께 입장` };
  return { ok: false, reason: "파티 던전은 친구와 2명 이상 함께여야 입장할 수 있어요" };
}

/** 파티 코드 안내 — 6자리, 헷갈리는 글자(0·O·1·I) 없이 */
export function normalizePartyCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 6);
}

/** 보스 HP 비율(0~1) — 게이지 */
export function partyHpRatio(dungeon: PartyDungeon | null | undefined): number {
  if (!dungeon || dungeon.max_hp <= 0) return 0;
  return Math.max(0, Math.min(1, dungeon.hp / dungeon.max_hp));
}

/* ------------------------------------------------------------------ *\
 * 🧑‍🤝‍🧑 v3.16.0 — 마지막 파티 코드 기억
 *
 * 마을에서 상대를 눌러 파티를 맺고 나면, 사람들은 그길로 **던전으로 걸어갑니다**.
 * 그때 파티 코드를 다시 적게 하지 않도록 기기에 남겨 두고, 던전 입구가 읽어 바로 들어갑니다.
\* ------------------------------------------------------------------ */

const PARTY_CODE_KEY = "taerin:party:code";

/** 파티 코드를 기기에 남깁니다(마을에서 맺은 파티를 던전까지 이어 주기) */
export function rememberPartyCode(code: string): void {
  const next = normalizePartyCode(code);
  if (!next) return;
  try {
    window.localStorage.setItem(PARTY_CODE_KEY, next);
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 */
  }
}

/** 기억해 둔 파티 코드(없으면 "") */
export function readPartyCode(): string {
  try {
    return normalizePartyCode(window.localStorage.getItem(PARTY_CODE_KEY) ?? "");
  } catch {
    return "";
  }
}

/** 더 이상 쓸 수 없는 파티 코드(서버가 모르는 코드)를 지움 */
export function forgetPartyCode(): void {
  try {
    window.localStorage.removeItem(PARTY_CODE_KEY);
  } catch {
    /* 무시 */
  }
}

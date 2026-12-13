/**
 * 💞 태린이 마을 — 우정 파워 클라이언트 (v3.6.0).
 *
 * 친구 한 쌍마다 0~100% 의 우정 파워가 있습니다.
 * - 함께 사냥·제작·게임·채팅을 하면 오릅니다(같은 방/마을이면 2배).
 * - 48시간 함께하지 않으면 0으로 돌아갑니다(서버가 계산).
 * - **100%면 공격력 +50 · 방어력 +50** 이 실제 전투에 붙습니다.
 *
 * 서버: `GET/POST /api/taerin/friends/power` — 친구 목록(`/friends`)에도 같은 값이 실려 옵니다.
 */

import { FRIENDS_API, myFriendIdentity, type FriendEntry, type Identity } from "./taerinFriends";

export const FRIENDSHIP_MAX = 100;
export const FRIENDSHIP_FULL_BONUS = { attack: 50, defense: 50 } as const;
export const FRIENDSHIP_RESET_SEC = 48 * 3600;

export type FriendshipKind = "chat" | "hunt" | "craft" | "game" | "wave";

export interface FriendshipBonus {
  attack: number;
  defense: number;
  full: boolean;
}

export interface FriendshipEntry {
  nickname: string;
  online: boolean;
  where: string;
  same_space: boolean;
  power: number;
  max_power: number;
  bonus: FriendshipBonus;
  last_interaction_sec: number;
  reset_in_sec: number;
}

export function emptyBonus(): FriendshipBonus {
  return { attack: 0, defense: 0, full: false };
}

/** 서버 응답의 power 필드가 없는 옛 목록도 안전하게 읽습니다. */
export function powerOf(friend: Partial<FriendEntry> | FriendshipEntry | null | undefined): number {
  const value = Number((friend as { power?: unknown } | null)?.power ?? 0);
  if (!Number.isFinite(value)) return 0;
  return Math.min(FRIENDSHIP_MAX, Math.max(0, value));
}

export function bonusOf(friend: Partial<FriendEntry> | FriendshipEntry | null | undefined): FriendshipBonus {
  const bonus = (friend as { bonus?: Partial<FriendshipBonus> } | null)?.bonus;
  const power = powerOf(friend);
  if (!bonus) return power >= FRIENDSHIP_MAX ? { ...FRIENDSHIP_FULL_BONUS, full: true } : emptyBonus();
  return {
    attack: Math.max(0, Number(bonus.attack ?? 0)),
    defense: Math.max(0, Number(bonus.defense ?? 0)),
    full: bonus.full === true || power >= FRIENDSHIP_MAX,
  };
}

/** "💞 72%" — 친구 창·HUD 공통 문구 */
export function friendshipText(friend: Partial<FriendEntry> | FriendshipEntry | null | undefined): string {
  const power = powerOf(friend);
  return `💞 ${Math.round(power)}%`;
}

/** 100% 까지 남은 양 — 소수점 찌꺼기가 화면에 새지 않게 반올림합니다. */
export function friendshipLeft(friend: Partial<FriendEntry> | FriendshipEntry | null | undefined): number {
  const left = FRIENDSHIP_MAX - powerOf(friend);
  if (left <= 0.5) return 0;
  return Math.max(1, Math.round(left));
}

/** 48시간 소멸까지 남은 시간 문구 — "46시간 뒤 풀림" */
export function friendshipResetText(friend: Partial<FriendEntry> | FriendshipEntry | null | undefined): string {
  const sec = Number((friend as { reset_in_sec?: unknown } | null)?.reset_in_sec ?? NaN);
  if (!Number.isFinite(sec) || sec <= 0) return "48시간 함께하지 않으면 0%로 돌아가요";
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  if (hours >= 1) return `${hours}시간 ${minutes}분 뒤 0%로 돌아가요`;
  return `${Math.max(1, minutes)}분 뒤 0%로 돌아가요`;
}

/** 전투 값에 우정 보너스를 더합니다 — 100% 친구와 같은 공간이면 +50/+50 */
export function withFriendship<T extends { attack: number; guard: number; maxHp: number }>(
  profile: T,
  bonus: FriendshipBonus | null | undefined,
): T & { friendship: FriendshipBonus } {
  const safe = bonus ?? emptyBonus();
  if (!safe.attack && !safe.defense) return { ...profile, friendship: safe };
  // 방어 +50은 피해 감소 계수(guard)로 들어가 HP·피해 감소가 함께 올라갑니다.
  return {
    ...profile,
    attack: profile.attack + safe.attack,
    guard: profile.guard + safe.defense,
    maxHp: profile.maxHp + safe.defense * 20,
    friendship: safe,
  };
}

/** 지금 같은 공간에 있는 친구 중 가장 높은 우정 보너스 */
export function bestPresentBonus(friends: FriendEntry[] | null | undefined): {
  bonus: FriendshipBonus;
  friend: string;
  power: number;
} {
  let best = { bonus: emptyBonus(), friend: "", power: 0 };
  for (const friend of friends ?? []) {
    if (!friend.online || !friend.same_space) continue;
    const power = powerOf(friend);
    if (power > best.power) best = { bonus: bonusOf(friend), friend: friend.nickname, power };
  }
  return best;
}

/* ---------------- 서버와 주고받기 ---------------- */

export interface FriendshipState {
  ok: boolean;
  me: string;
  max: number;
  reset_after_sec: number;
  same_space_double: boolean;
  friends: FriendshipEntry[];
  bonus_now: { power: number; friend: string; attack: number; defense: number; full: boolean };
}

export async function fetchFriendship(identity: Identity | null = myFriendIdentity()): Promise<FriendshipState> {
  if (!identity) throw new Error("아바타를 먼저 만들어 주세요.");
  const params = new URLSearchParams({ nickname: identity.nickname, key: identity.key });
  const response = await fetch(`${FRIENDS_API}/power?${params.toString()}`);
  if (!response.ok) throw new Error("우정 파워를 받지 못했어요.");
  return (await response.json()) as FriendshipState;
}

export async function addFriendship(
  friend: string,
  kind: FriendshipKind = "chat",
  identity: Identity | null = myFriendIdentity(),
): Promise<FriendshipEntry> {
  if (!identity) throw new Error("아바타를 먼저 만들어 주세요.");
  const response = await fetch(`${FRIENDS_API}/power/interact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, friend, kind }),
  });
  const body = (await response.json().catch(() => null)) as
    | (Partial<FriendshipEntry> & { detail?: string })
    | null;
  if (!response.ok) throw new Error(body?.detail || "우정 파워를 올리지 못했어요.");
  return body as FriendshipEntry;
}

/** 채팅하면 친구와의 우정이 오릅니다 — 실패는 조용히 넘어갑니다(채팅이 막히면 안 됨). */
export function pingFriendshipOnChat(friends: FriendEntry[] | null | undefined, author: string): void {
  const match = (friends ?? []).find((friend) => friend.nickname === author && friend.online);
  if (!match) return;
  void addFriendship(match.nickname, "chat").catch(() => undefined);
}

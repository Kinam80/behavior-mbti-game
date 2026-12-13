/**
 * 💗 태린이 마을 — 하트 · ⭐ 친구 별 · 👗 옷장 (v3.7.0).
 *
 * - 하트는 **하나의 카운터(0~10)** 로만 쌓입니다. 10개가 모이면 `[합치기]` 로
 *   **⭐ 친구 별 1개**가 됩니다(일반 ⭐ 별과 다른 재화).
 * - 서버: `/api/taerin/hearts` (사무실 서버). 닉네임 + 접속 키는 아바타와 같은 것을 씁니다.
 * - 서버에 닿지 못해도 화면이 죽지 않게 모든 호출은 `HeartsError` 로 감싸 돌려줍니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import type { EconomyItem, Identity } from "./taerinEconomy";

export const HEARTS_API = `${BOARDS_API_BASE}/api/taerin/hearts`;
export const HEART_CAP = 10;
export const HEARTS_PER_STAR = 10;

export interface HeartWallet {
  nickname: string;
  hearts: number;
  friendship_stars: number;
  merged: number;
  cap: number;
  /** 지금 합칠 수 있는 친구 별 개수 */
  merge_ready: number;
  can_merge: boolean;
  full: boolean;
  auto_full?: number;
  today: { friend: number; visit: number; full: number };
  today_with?: { day: string; friend: string[]; visit: string[]; full: string[] };
  day: string;
}

export interface HeartResult extends Partial<HeartWallet> {
  ok: boolean;
  bought?: boolean;
  added?: number;
  merged?: number;
  reason?: string;
  message?: string;
  wallet?: HeartWallet;
}

export interface ClosetState {
  nickname: string;
  closet: EconomyItem[];
  bag: EconomyItem[];
  friendship_stars: number;
}

export interface WearResult {
  part: string;
  value: string;
  color: string;
  item: EconomyItem;
  message: string;
}

export class HeartsError extends Error {}

export function clampHearts(value: unknown): number {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(HEART_CAP, Math.floor(number)));
}

export function mergeCount(hearts: unknown): number {
  return Math.floor(clampHearts(hearts) / HEARTS_PER_STAR);
}

/** 하트 줄에 보여 줄 한 줄 — "💗 7/10 · 3개 더 모으면 친구 별" */
export function heartLine(hearts: unknown): string {
  const value = clampHearts(hearts);
  if (value >= HEART_CAP) return `💗 ${value}/${HEART_CAP} · 합치기 준비 완료!`;
  return `💗 ${value}/${HEART_CAP} · ${HEART_CAP - value}개 더 모으면 ⭐ 친구 별`;
}

/** 오늘 그 친구에게 하트를 보냈는지 */
export function sentToday(wallet: HeartWallet | null, friend: string): boolean {
  if (!wallet) return false;
  return (wallet.today_with?.friend ?? []).includes(friend);
}

/** 우정 파워가 100% 인지 — 자동 하트 안내에 씁니다. */
export function isFullPower(power: unknown): boolean {
  const value = Number(power ?? 0);
  return Number.isFinite(value) && value >= 99.99;
}

function identityQuery(identity: Identity): string {
  return `nickname=${encodeURIComponent(identity.nickname)}&key=${encodeURIComponent(identity.key)}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${HEARTS_API}${path}`, init);
  } catch {
    throw new HeartsError("하트 서버에 닿지 못했어요 — 잠시 뒤 다시 해 주세요");
  }
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const detail = typeof body.detail === "string" ? body.detail : "하트를 처리하지 못했어요";
    throw new HeartsError(detail);
  }
  return body as T;
}

export async function fetchHearts(identity: Identity): Promise<HeartWallet> {
  return request<HeartWallet>(`?${identityQuery(identity)}`);
}

export async function sendHeart(identity: Identity, to: string): Promise<HeartResult> {
  return request<HeartResult>("/gift", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, to }),
  });
}

export async function reportHeartVisit(identity: Identity, host: string): Promise<HeartResult> {
  return request<HeartResult>("/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, host }),
  });
}

export async function mergeHearts(identity: Identity): Promise<HeartResult> {
  return request<HeartResult>("/merge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key }),
  });
}

export async function fetchFriendshipShop(): Promise<{ counters: { id: string; name: string; emoji: string; hint: string; items: EconomyItem[] }[] }> {
  return request("/shop");
}

export async function buyFriendshipItem(
  identity: Identity,
  itemId: string,
  to = "",
): Promise<HeartResult & { item?: EconomyItem; pair?: boolean; gifted_to?: string; friendship_stars?: number }> {
  return request("/shop/buy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, item_id: itemId, to }),
  });
}

export async function fetchCloset(identity: Identity): Promise<ClosetState> {
  return request<ClosetState>(`/closet?${identityQuery(identity)}`);
}

export async function moveClosetItem(
  identity: Identity,
  itemId: string,
  to: "closet" | "bag",
): Promise<ClosetState> {
  return request<ClosetState>("/closet/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, item_id: itemId, to }),
  });
}

export async function wearClosetItem(identity: Identity, itemId: string): Promise<WearResult> {
  return request<WearResult>("/closet/wear", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, item_id: itemId }),
  });
}

/* ---------------------------------------------------------------- 🎣 호수 낚시 */

export interface FishBookEntry {
  count: number;
  best_kg: number;
}

export interface FishBook {
  fish: Record<string, FishBookEntry>;
  total: number;
}

export interface CatchResult extends Omit<FishBook, "fish"> {
  caught: string;
  book: Record<string, FishBookEntry>;
  stars_awarded: number;
  reward_cap: number;
  message: string;
  today: number;
  kinds: number;
}

export async function catchFish(
  identity: Identity,
  fish: string,
  sizeKg: number,
): Promise<CatchResult> {
  return request<CatchResult>("/fishing/catch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, fish, size_kg: sizeKg }),
  });
}

export async function fetchFishBook(identity: Identity): Promise<FishBook> {
  return request<FishBook>(`/fishing/book?${identityQuery(identity)}`);
}

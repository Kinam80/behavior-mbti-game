/**
 * ⚒️ 태린이 마을 — 제련소(장비 강화) 클라이언트 (v3.6.0).
 *
 * `🔨 공동 작업실` 안의 **⚒️ 제련소** 탭과, 길가 **⚒️ 강화소** 건물이 같이 씁니다.
 * - 무기 강화 = 한 방 피해↑ · 방어구 강화 = 받는 피해↓(방어 +1 마다 HP·감소가 함께)
 * - 재료(광석·석재)와 별이 듭니다. 3단계까지는 실패 없음, 그 뒤로는 확률(최소 50%).
 *
 * 서버: `GET/POST /api/taerin/enhance`
 */

import { TAERIN_API_BASE } from "./taerinRooms";
import { myFriendIdentity, type Identity } from "./taerinFriends";

export const ENHANCE_API = `${TAERIN_API_BASE}/api/taerin/enhance`;
export const ENHANCE_MAX_LEVEL = 10;
export const ENHANCE_SAFE_LEVEL = 3;

export interface EnhanceBonus {
  atk: number;
  guard: number;
}

export interface EnhanceItem {
  id: string;
  name: string;
  emoji: string;
  slot: "weapon" | "armor" | string;
  look: string;
  desc: string;
  color: string;
  glow: string;
  level: number;
  max_level: number;
  chance: number;
  safe: boolean;
  bonus: EnhanceBonus;
  base: { atk: number; guard: number; dark: number };
  cost: { materials: Record<string, number>; stars: number };
  maxed: boolean;
  next_bonus: EnhanceBonus;
  owned: boolean;
}

export interface EnhanceState {
  ok: boolean;
  nickname: string;
  max_level: number;
  safe_level: number;
  items: EnhanceItem[];
  levels: Record<string, { level: number; attempts: number }>;
  attack_bonus: number;
  guard_bonus: number;
  owned?: string[];
}

export class EnhanceError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "EnhanceError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new EnhanceError("지금은 인터넷을 쓸 수 없어요.");
  try {
    const response = await doFetch(`${ENHANCE_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === "object" && typeof (body as { detail?: unknown }).detail === "string"
          ? String((body as { detail: string }).detail)
          : "제련소가 잠시 쉬고 있어요.";
      throw new EnhanceError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof EnhanceError) throw error;
    throw new EnhanceError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.");
  }
}

export async function fetchEnhanceState(identity: Identity | null = myFriendIdentity()): Promise<EnhanceState> {
  if (!identity) throw new EnhanceError("아바타를 먼저 만들어 주세요.");
  const params = new URLSearchParams({ nickname: identity.nickname, key: identity.key });
  return request<EnhanceState>(`/state?${params.toString()}`);
}

export interface EnhanceResult {
  ok: boolean;
  success: boolean;
  chance: number;
  item: EnhanceItem;
  message: string;
  state: EnhanceState;
}

export async function enhanceItem(
  itemId: string,
  identity: Identity | null = myFriendIdentity(),
): Promise<EnhanceResult> {
  if (!identity) throw new EnhanceError("아바타를 먼저 만들어 주세요.");
  return request<EnhanceResult>("", {
    method: "POST",
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, item: itemId }),
  });
}

/* ---------------- 화면에 쓰는 작은 계산 ---------------- */

/** 강화 단계 → 추가 능력치 합계 (무기 공격 · 갑옷 방어) */
export function enhanceTotals(state: EnhanceState | null): EnhanceBonus {
  if (!state) return { atk: 0, guard: 0 };
  return { atk: state.attack_bonus ?? 0, guard: state.guard_bonus ?? 0 };
}

/** 전투 값에 강화 보너스를 더합니다 — 강화한 무기·갑옷이 실제로 체감됩니다. */
export function withEnhance<T extends { attack: number; guard: number; maxHp: number }>(
  profile: T,
  totals: EnhanceBonus | null | undefined,
): T & { enhance: EnhanceBonus } {
  const atk = Math.max(0, totals?.atk ?? 0);
  const guard = Math.max(0, totals?.guard ?? 0);
  return {
    ...profile,
    attack: profile.attack + atk,
    guard: profile.guard + guard,
    maxHp: profile.maxHp + guard * 20,
    enhance: { atk, guard },
  };
}

/** 성공 확률 문구 — "안전 강화" / "80%" */
export function chanceText(item: EnhanceItem): string {
  if (item.maxed) return "최고 단계";
  if (item.safe) return "안전 강화 (100%)";
  return `성공 ${Math.round(item.chance * 100)}%`;
}

/** 재료 문구 — "🪨 6 · ⛏️ 4 · ⭐ 1" */
export function costText(item: EnhanceItem): string {
  const icons: Record<string, string> = {
    stone: "🪨",
    "iron-ore": "⛏️",
    "copper-ore": "🟠",
    quartz: "💠",
    "gold-ore": "✨",
  };
  const parts = Object.entries(item.cost.materials).map(
    ([material, qty]) => `${icons[material] ?? material} ${qty}`,
  );
  parts.push(`⭐ ${item.cost.stars}`);
  return parts.join(" · ");
}

/** 단계 막대 — "＋3 / 10" */
export function levelText(item: EnhanceItem): string {
  return `＋${item.level} / ${item.max_level}`;
}

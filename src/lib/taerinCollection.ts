/**
 * 🏅 v3.17.0 — **보유 효과(Collection)** — 입지 않아도 가지고 있으면 켜지는 힘
 *
 * 2026-12-18 권기남 님 요청(`#21338`):
 *  5. 지금 장착하지 않는 하위·옛 장비들도 **가지고만 있으면 보유 효과**(공격력·방어력·HP·치명타 등
 *     소량 영구 가산)가 발동하게 하고, 가방·장비 창에서 **보유 효과 합계**를 확인할 수 있게.
 *
 * ## 규칙
 * - **종류(같은 장비 id)마다 1회** — 같은 장비를 10개 모아도 보유 효과는 한 번만 늘어납니다.
 *   (그래서 "옛 장비를 버리지 않고 모으는 것"에 의미가 생기고, 파괴로 잃으면 그 힘도 줄어듭니다.)
 * - 장착 여부와 무관합니다(장착한 것도 '보유'에 포함 — 이중 계산은 없습니다: 보유 효과는 한 번만).
 * - **사냥터·던전에서만** 적용됩니다(마을 스탯은 v3.15.0 그대로 평화).
 * - 등급(tier)이 높을수록 조금 더 줍니다. 상한(아래 `COLLECTION_LIMITS`)이 있어 끝없이 세지지 않습니다.
 */

import { DUNGEON_GEAR, DUNGEON_MAX_LEVEL, type DungeonInventory } from "./taerinDungeon";

/** 같은 장비 하나(tier t)가 주는 보유 효과 — 소량입니다 */
export const COLLECTION_PER_TIER = {
  /** 공격력  — tier 1 → +1, tier 10 → +5, tier 21 → +11 (반올림 t/2) */
  attack: 0.5,
  /** 방어력  — tier 10 → +2, tier 21 → +4 (t/5 내림) */
  guard: 0.2,
  /** 최대 HP — tier 10 → +24, tier 21 → +50 */
  hp: 2.4,
  /** 치명타(%p) — tier 21 → +0.63%p */
  crit: 0.03,
} as const;

/** 보유 효과 상한 — 다 모아도 이 이상은 오르지 않습니다 */
export const COLLECTION_LIMITS = {
  attack: 400,
  guard: 70,
  hp: 1400,
  crit: 10,
} as const;

export interface CollectionBonus {
  attack: number;
  guard: number;
  hp: number;
  /** 치명타 확률(%p) */
  crit: number;
  /** 보유 효과가 켜진 **장비 종류** 수 */
  kinds: number;
  /** 보유한 장비 개수(중복 포함) */
  items: number;
  /** 상한에 닿았는가(화면 안내용) */
  capped: { attack: boolean; guard: boolean; hp: boolean; crit: boolean };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 장비 한 종류의 보유 효과 — 화면(목록)과 합계가 같은 식을 씁니다 */
export function collectionOfTier(tier: number): { attack: number; guard: number; hp: number; crit: number } {
  const t = Math.max(0, Math.min(DUNGEON_MAX_LEVEL + 1, Math.round(tier)));
  return {
    attack: Math.round(t * COLLECTION_PER_TIER.attack),
    guard: Math.floor(t * COLLECTION_PER_TIER.guard),
    hp: Math.round(t * COLLECTION_PER_TIER.hp),
    crit: round2(t * COLLECTION_PER_TIER.crit),
  };
}

const TIER_BY_ID: Record<string, number> = Object.fromEntries(
  DUNGEON_GEAR.map((gear) => [gear.id, gear.tier]),
);

/**
 * 보관함의 **보유 효과 합계**.
 * 같은 `baseId` 는 한 번만 셉니다 — 창고에 쌓아 둔 옛 장비가 곧 힘입니다.
 */
export function collectionBonuses(inventory: DungeonInventory): CollectionBonus {
  const seen = new Set<string>();
  let attack = 0;
  let guard = 0;
  let hp = 0;
  let crit = 0;
  let items = 0;
  for (const item of inventory.items) {
    items += 1;
    if (seen.has(item.baseId)) continue;
    const tier = TIER_BY_ID[item.baseId];
    if (!tier) continue;
    seen.add(item.baseId);
    const row = collectionOfTier(tier);
    attack += row.attack;
    guard += row.guard;
    hp += row.hp;
    crit += row.crit;
  }
  const limited = {
    attack: Math.min(COLLECTION_LIMITS.attack, attack),
    guard: Math.min(COLLECTION_LIMITS.guard, guard),
    hp: Math.min(COLLECTION_LIMITS.hp, hp),
    crit: Math.min(COLLECTION_LIMITS.crit, round2(crit)),
  };
  return {
    ...limited,
    kinds: seen.size,
    items,
    capped: {
      attack: attack >= COLLECTION_LIMITS.attack,
      guard: guard >= COLLECTION_LIMITS.guard,
      hp: hp >= COLLECTION_LIMITS.hp,
      crit: crit >= COLLECTION_LIMITS.crit,
    },
  };
}

/** 보유 효과 한 줄 — `공격 +12 · 방어 +3 · HP +80 · 치명 +1.2%p` */
export function collectionText(bonus: CollectionBonus | null | undefined): string {
  if (!bonus) return "";
  const parts: string[] = [];
  if (bonus.attack > 0) parts.push(`공격 +${bonus.attack}`);
  if (bonus.guard > 0) parts.push(`방어 +${bonus.guard}`);
  if (bonus.hp > 0) parts.push(`HP +${bonus.hp}`);
  if (bonus.crit > 0) parts.push(`치명 +${bonus.crit}%p`);
  return parts.length ? parts.join(" · ") : "아직 보유 효과가 없어요";
}

/** 보관함에 있는 장비 종류별 보유 효과 — 장비창 목록이 씁니다 */
export function collectionRows(
  inventory: DungeonInventory,
): { baseId: string; tier: number; attack: number; guard: number; hp: number; crit: number }[] {
  const seen = new Set<string>();
  const rows: { baseId: string; tier: number; attack: number; guard: number; hp: number; crit: number }[] = [];
  for (const item of inventory.items) {
    if (seen.has(item.baseId)) continue;
    const tier = TIER_BY_ID[item.baseId];
    if (!tier) continue;
    seen.add(item.baseId);
    rows.push({ baseId: item.baseId, tier, ...collectionOfTier(tier) });
  }
  return rows.sort((a, b) => b.tier - a.tier || a.baseId.localeCompare(b.baseId));
}

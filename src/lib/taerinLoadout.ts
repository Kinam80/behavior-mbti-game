/**
 * 🧮 v3.17.0 — **사냥터·던전 전투 보너스 한 줄기** (장비 9부위 + 세트 + 유물 + 보유 효과)
 *
 * 사냥터 방·파티 던전에서만 쓰는 힘을 **한 함수**로 모읍니다. 화면(`TaerinField`)과
 * 장비창·유물 창, 검사가 모두 이 값을 그대로 씁니다 — 창마다 다른 숫자가 나오지 않게.
 *
 * | 출처 | 공격 | 방어 | HP | 치명타 |
 * |---|---|---|---|---|
 * | 9부위 장비(기본+강화) | `dungeonPower` | 〃 | 〃 | — |
 * | 세트 효과(2/9·5/9·9/9 …) | 〃 | 〃 | 〃 | 세트에 `crit` 이 있으면 |
 * | 유물(보유) | `relicBonuses` | 〃 | 〃 | `crit` %p |
 * | 보유 효과(옛 장비 포함) | `collectionBonuses` | 〃 | 〃 | `crit` %p |
 *
 * 치명타는 기본 20%(`COMBAT.critChance`)에 더하되 **최대 50%**까지만 오릅니다.
 * 회복은 최대 HP 비례(`COMBAT.regenRatioPerSec` = 11.7%/초)에 유물의 회복력을 더합니다.
 */

import { COMBAT, regenPerSecond } from "./taerinCombat";
import { collectionBonuses, type CollectionBonus } from "./taerinCollection";
import { dungeonPower, type DungeonInventory } from "./taerinDungeon";
import { relicBonuses, type RelicInventory, type RelicStats } from "./taerinRelic";

/** 치명타 확률 상한 — 유물·세트·보유 효과를 다 모아도 넘지 않습니다 */
export const CRIT_CAP = 0.5;

export interface LoadoutBonus {
  /** 9부위 기본+강화 + 세트 + 유물 + 보유 효과 */
  attack: number;
  guard: number;
  hp: number;
  /** 치명타 확률(%p) — 기본 20%에 더합니다 */
  crit: number;
  /** HP 회복력(%p/초) — 기본 비례 회복에 더합니다 */
  regen: number;
  parts: {
    gear: { attack: number; guard: number; hp: number };
    set: { attack: number; guard: number; hp: number; crit: number };
    relic: RelicStats & { kinds: number };
    collection: CollectionBonus;
  };
}

/** 보관함(9부위) + 유물 보관함 → 사냥터·던전 보너스 */
export function loadoutBonus(inventory: DungeonInventory, relics: RelicInventory): LoadoutBonus {
  const power = dungeonPower(inventory);
  const relic = relicBonuses(relics);
  const collection = collectionBonuses(inventory);
  const gear = {
    attack: power.attack - power.setAttack,
    guard: power.guard - power.setGuard,
    hp: power.hpBonus - power.setHp,
  };
  return {
    attack: gear.attack + power.setAttack + relic.attack + collection.attack,
    guard: gear.guard + power.setGuard + relic.guard + collection.guard,
    hp: gear.hp + power.setHp + relic.hp + collection.hp,
    crit: Math.round((power.setCrit + relic.crit + collection.crit) * 100) / 100,
    regen: relic.regen,
    parts: {
      gear,
      set: { attack: power.setAttack, guard: power.setGuard, hp: power.setHp, crit: power.setCrit },
      relic: { attack: relic.attack, guard: relic.guard, hp: relic.hp, crit: relic.crit, regen: relic.regen, kinds: relic.kinds },
      collection,
    },
  };
}

/** 실제 치명타 확률 — 기본 20% + 보너스, 최대 50% */
export function critChanceOf(bonus: LoadoutBonus | null | undefined): number {
  const extra = Math.max(0, bonus?.crit ?? 0) / 100;
  return Math.min(CRIT_CAP, COMBAT.critChance + extra);
}

/** 1초에 차는 HP — 최대 HP 비례(유물 회복력 포함) */
export function regenOf(maxHp: number, bonus: LoadoutBonus | null | undefined): number {
  return regenPerSecond(maxHp, Math.max(0, bonus?.regen ?? 0) / 100);
}

/** 0 → 가득까지 걸리는 시간(초) — HP 60이든 2,000이든 같습니다 */
export function fullHealSecondsOf(bonus: LoadoutBonus | null | undefined): number {
  const ratio = COMBAT.regenRatioPerSec + Math.max(0, bonus?.regen ?? 0) / 100;
  return Math.round(100 / Math.max(0.01, ratio * 100)) / 10;
}

/** 창에 그대로 쓰는 네 줄 — 장비 / 세트 / 유물 / 보유 효과 */
export function loadoutLines(bonus: LoadoutBonus): { key: string; label: string; text: string }[] {
  const line = (row: { attack?: number; guard?: number; hp?: number; crit?: number }, withCrit = true) => {
    const parts: string[] = [];
    if ((row.attack ?? 0) > 0) parts.push(`공격 +${row.attack}`);
    if ((row.guard ?? 0) > 0) parts.push(`방어 +${row.guard}`);
    if ((row.hp ?? 0) > 0) parts.push(`HP +${row.hp}`);
    if (withCrit && (row.crit ?? 0) > 0) parts.push(`치명 +${row.crit}%p`);
    return parts.join(" · ") || "—";
  };
  return [
    { key: "gear", label: "⚔️ 9부위 장비", text: line(bonus.parts.gear, false) },
    { key: "set", label: "🎯 세트 효과", text: line(bonus.parts.set) },
    { key: "relic", label: "🪬 유물", text: line(bonus.parts.relic) },
    { key: "collection", label: "🏅 보유 효과", text: line(bonus.parts.collection) },
  ];
}

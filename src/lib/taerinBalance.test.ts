/**
 * ⚖️ v3.13.0 — 밸런스 검사.
 *
 * 2026-12-16 사용자 요청을 **숫자로** 확인합니다:
 *  - 기본 장비로 **던전 1번 보스는 쉽게**, **2번은 아슬아슬하게** 잡힌다.
 *  - 기본 장비로 **3~10번 보스는 잡히지 않는다**.
 *  - 바로 앞 단계 장비(+0)로는 **혼자 못 잡고**(3번부터), **2인 파티면 잡힌다**, **+10 강화면 혼자도 잡는다**.
 *  - 사냥터: 기본 장비로 **존 1 은 쉽고**, **존 2 는 아슬아슬**, **존 3·보스는 불가**.
 *  - 강화(+1~+50)가 공격·방어·HP 로 **실제로 오른다**.
 */

import { describe, expect, it } from "vitest";
import {
  DUNGEON_BOSS_STATS,
  HUNT_ZONE_STATS,
  difficultyOf,
  simulateFight,
} from "./taerinBalance";
import { bossByNo, DUNGEON_MAX_LEVEL, dungeonPower, emptyInventory, gearById, gearStats, itemStats } from "./taerinDungeon";

/** 기본 장비(교환소 장비 없음) + 던전 장비 한 벌 — 화면(`TaerinField`)과 같은 식 */
function fighter(weaponId: string | null, armorId: string | null, level = 0) {
  const weapon = weaponId ? gearById(weaponId) : null;
  const armor = armorId ? gearById(armorId) : null;
  const w = gearStats(weapon, level);
  const a = gearStats(armor, level);
  return { attack: 4 + w.attack, guard: a.guard, maxHp: 60 + a.hpBonus };
}

const gearSet = (tier: number, level = 0) =>
  fighter(tier > 0 ? `dun-weapon-${Math.min(11, tier)}` : null, tier > 0 ? `dun-armor-${Math.min(10, tier)}` : null, level);

function bossFoe(no: number) {
  const boss = bossByNo(no);
  if (!boss) throw new Error(`보스 ${no} 없음`);
  return { hp: boss.maxHp, damage: boss.damage, boss: true };
}

describe("파티 던전 보스 1~10 밸런스", () => {
  it("1번은 기본 장비로 쉽게 잡힌다", () => {
    const result = simulateFight(fighter(null, null), bossFoe(1));
    expect(result.won).toBe(true);
    expect(difficultyOf(result)).toBe("쉬움");
    expect(result.hpLeft).toBeGreaterThan(0.4);
  });

  it("2번은 기본 장비로 아슬아슬하게 잡힌다", () => {
    const result = simulateFight(fighter(null, null), bossFoe(2));
    expect(result.won).toBe(true);
    expect(difficultyOf(result)).toBe("아슬아슬");
  });

  it("3~10번은 기본 장비로 잡히지 않는다", () => {
    for (const boss of DUNGEON_BOSS_STATS.filter((row) => row.no >= 3)) {
      const result = simulateFight(fighter(null, null), bossFoe(boss.no));
      expect(result.won, `${boss.no}번 보스가 기본 장비로 잡혔습니다`).toBe(false);
    }
  });

  it("바로 앞 단계 장비(+0)만으로는 3번부터 혼자 못 잡는다", () => {
    for (const boss of DUNGEON_BOSS_STATS.filter((row) => row.no >= 3)) {
      const result = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no));
      expect(result.won, `${boss.no}번 보스가 +0 장비로 혼자 잡혔습니다`).toBe(false);
    }
  });

  it("같은 장비라도 2인 파티면 3번부터 잡힌다 (파티 협동의 의미)", () => {
    for (const boss of DUNGEON_BOSS_STATS.filter((row) => row.no >= 3)) {
      const solo = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no));
      const party = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no), { party: 2 });
      expect(solo.won).toBe(false);
      expect(party.won, `${boss.no}번 보스가 2인 파티로도 못 잡힙니다`).toBe(true);
    }
  });

  it("+10 강화하면 앞 단계 장비로 혼자서도 잡힌다 (강화의 의미)", () => {
    for (const boss of DUNGEON_BOSS_STATS.filter((row) => row.no >= 3)) {
      const result = simulateFight(gearSet(boss.no - 1, 10), bossFoe(boss.no));
      expect(result.won, `${boss.no}번 보스가 +10 장비로도 못 잡힙니다`).toBe(true);
      expect(result.seconds).toBeLessThan(90);
    }
  });

  it("10번 보스는 최고 단계(+20)에서도 만만하지 않다", () => {
    const weak = simulateFight(gearSet(8, 0), bossFoe(10));
    expect(weak.won).toBe(false);
    const strong = simulateFight(gearSet(9, 20), bossFoe(10));
    expect(strong.won).toBe(true);
    expect(strong.hpLeft).toBeLessThan(0.8);
  });

  it("번호가 높을수록 HP·공격이 확실히 세다", () => {
    for (let index = 1; index < DUNGEON_BOSS_STATS.length; index += 1) {
      const previous = DUNGEON_BOSS_STATS[index - 1];
      const current = DUNGEON_BOSS_STATS[index];
      expect(current.maxHp).toBeGreaterThan(previous.maxHp);
      expect(current.damage).toBeGreaterThan(previous.damage);
    }
  });
});

describe("사냥터 존 1~3 · 보스 밸런스", () => {
  const foe = (zone: "zone1" | "zone2" | "zone3" | "boss") => ({
    hp: HUNT_ZONE_STATS[zone].maxHp,
    damage: HUNT_ZONE_STATS[zone].damage,
    boss: zone === "boss",
  });

  it("존 1 은 기본 장비로 무난하다", () => {
    const result = simulateFight(fighter(null, null), foe("zone1"));
    expect(result.won).toBe(true);
    expect(result.hpLeft).toBeGreaterThan(0.5);
    expect(result.seconds).toBeLessThan(8);
  });

  it("존 2 는 기본 장비로 꽤 아프다", () => {
    const result = simulateFight(fighter(null, null), foe("zone2"));
    expect(result.won).toBe(true);
    expect(result.hpLeft).toBeLessThan(0.4);
    expect(result.seconds).toBeGreaterThan(6);
  });

  it("존 3 은 기본 장비로 잡히지 않고, 3단계 던전 장비면 잡힌다", () => {
    expect(simulateFight(fighter(null, null), foe("zone3")).won).toBe(false);
    expect(simulateFight(gearSet(3), foe("zone3")).won).toBe(true);
  });

  it("사냥터 보스는 기본 장비로 불가, 5단계 장비여야 아슬아슬하다", () => {
    expect(simulateFight(fighter(null, null), foe("boss")).won).toBe(false);
    const withTier5 = simulateFight(gearSet(5), foe("boss"));
    expect(withTier5.won).toBe(true);
    expect(withTier5.hpLeft).toBeLessThan(0.5);
    const enhanced = simulateFight(gearSet(5, 10), foe("boss"));
    expect(enhanced.hpLeft).toBeGreaterThan(withTier5.hpLeft);
  });
});

describe("강화(+1~+50) 스탯 상승", () => {
  it("무기는 +1 마다 공격이 1 오르고 최대 +50 까지 오른다", () => {
    const weapon = gearById("dun-weapon-1");
    expect(weapon).toBeTruthy();
    const base = gearStats(weapon, 0).attack;
    for (const level of [1, 2, 10, 25, 49, DUNGEON_MAX_LEVEL]) {
      expect(gearStats(weapon, level).attack).toBe(base + level);
    }
  });

  it("방어구는 +1 마다 방어 1 · HP 12 가 오른다", () => {
    const armor = gearById("dun-armor-1");
    expect(armor).toBeTruthy();
    const baseGuard = gearStats(armor, 0).guard;
    const baseHp = gearStats(armor, 0).hpBonus;
    for (const level of [1, 5, 20, 50]) {
      const stats = gearStats(armor, level);
      expect(stats.guard).toBe(baseGuard + level);
      expect(stats.hpBonus).toBe(baseHp + level * 12);
    }
  });

  it("장착한 장비의 강화 단계가 전투 값(dungeonPower)에 그대로 들어간다", () => {
    const inventory = {
      ...emptyInventory(),
      items: [
        { uid: "w", kind: "weapon" as const, baseId: "dun-weapon-4", level: 17, at: 0 },
        { uid: "a", kind: "armor" as const, baseId: "dun-armor-4", level: 9, at: 0 },
      ],
      equippedWeapon: "w",
      equippedArmor: "a",
    };
    const power = dungeonPower(inventory);
    const weapon = gearById("dun-weapon-4")!;
    const armor = gearById("dun-armor-4")!;
    expect(power.attack).toBe(weapon.power + 17);
    expect(power.guard).toBe(armor.power + 9);
    expect(power.hpBonus).toBe((armor.power + 9) * 12);
    expect(power.weaponName).toBe(`+17 ${weapon.name}`);
    expect(itemStats({ uid: "w", kind: "weapon", baseId: "dun-weapon-4", level: 17, at: 0 }).attack).toBe(weapon.power + 17);
  });
});

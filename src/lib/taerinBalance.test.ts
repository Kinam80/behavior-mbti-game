/**
 * ⚖️ v3.14.0 — 밸런스 검사.
 *
 * 2026-12-17 사용자 요청(v3.14.0)을 **숫자로** 확인합니다:
 *  - 파티 던전 **1~10번은 v3.13.0 곡선 그대로**: 기본 장비로 1번은 쉽게·2번은 아슬아슬·3~10번 불가,
 *    앞 단계 장비 +0 혼자로는 3번부터 불가, 2인 파티면 가능, +10 강화면 혼자도 가능.
 *  - **11~20번**은 **9부위 장비 + 세트 + 강화 + 파티**가 필요합니다:
 *    11번은 10단계 9부위로 혼자 불가/2인 파티 가능, 12~16번은 [심연 세트]로 혼자 가능,
 *    17~18번은 심연 강화 + 파티(또는 신화 세트), 19~20번은 **[신화 전장 세트]** + 고강화 + 파티.
 *  - 사냥터: 기본 장비로 **존 1 무난 · 존 2 아프고 · 존 3·4 불가**, 존 4는 9부위 장비가 있어야 편하고,
 *    사냥터 최종 보스는 **신화 세트**가 있어야 잡힙니다.
 *  - 강화(+1~+50)가 9부위 모두에서 공격·방어·HP 로 **실제로 오른다**.
 */

import { describe, expect, it } from "vitest";
import { DUNGEON_BOSS_STATS, HUNT_ZONE_STATS, difficultyOf, simulateFight } from "./taerinBalance";
import {
  DUNGEON_MAX_LEVEL,
  MYTHIC_GEAR_IDS,
  bossByNo,
  dungeonPower,
  emptyInventory,
  gearById,
  gearStats,
  itemStats,
  type DungeonInventory,
} from "./taerinDungeon";

/** 기본 장비(교환소 장비 없음) + 던전 장비 한 벌 — 화면(`TaerinField`)과 같은 식 */
function fighter(weaponId: string | null, armorId: string | null, level = 0) {
  const weapon = weaponId ? gearById(weaponId) : null;
  const armor = armorId ? gearById(armorId) : null;
  const w = gearStats(weapon, level);
  const a = gearStats(armor, level);
  return { attack: 4 + w.attack, guard: a.guard, maxHp: 60 + a.hpBonus };
}

/** 등급(tier) 한 벌 — 무기 + 상의 (v3.13.0 검사와 같은 기준) */
const gearSet = (tier: number, level = 0) =>
  fighter(tier > 0 ? `dun-weapon-${Math.min(20, tier)}` : null, tier > 0 ? `dun-armor-${Math.min(10, tier)}` : null, level);

/** 9부위 한 벌 — 한 등급으로 무기·상의·하의·장갑·신발·반지·팔찌·목걸이·귀걸이 */
function nineSlots(tier: number, level = 0): DungeonInventory {
  const t = Math.min(14, tier);
  const items = [
    { id: `dun-weapon-${Math.min(20, tier)}`, level },
    { id: t <= 10 ? `dun-armor-${t}` : `dun-top-${t}`, level },
    { id: `dun-bottom-${t}`, level },
    { id: `dun-gloves-${t}`, level },
    { id: `dun-shoes-${t}`, level },
    { id: `dun-ring-${t}`, level },
    { id: `dun-bracelet-${t}`, level },
    { id: `dun-necklace-${t}`, level },
    { id: `dun-earring-${t}`, level },
  ].map((row, index) => ({ uid: `u${index}`, kind: gearById(row.id)!.slot, baseId: row.id, level: row.level, at: index }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

/** 11~14번 보스가 주는 **[심연 세트] 9/9** */
function abyssSet(level = 0): DungeonInventory {
  const ids = [
    ["dun-weapon-13", level],
    ["dun-top-13", level],
    ["dun-bottom-12", level],
    ["dun-gloves-12", level],
    ["dun-shoes-11", level],
    ["dun-ring-13", level],
    ["dun-bracelet-12", level],
    ["dun-necklace-11", level],
    ["dun-earring-13", level],
  ] as const;
  const items = ids.map(([id, lv], index) => ({ uid: `a${index}`, kind: gearById(id)!.slot, baseId: id, level: lv, at: index }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

/** **[신화 전장 세트] 9/9** — 파티 공격 ×2 포함 */
function mythicSet(level = 0): DungeonInventory {
  const items = MYTHIC_GEAR_IDS.map((id, index) => ({ uid: `m${index}`, kind: gearById(id)!.slot, baseId: id, level, at: index }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

/** 9부위 장비 → 전투 값 (신화 세트 파티 버프 ×2 포함) */
function fromGear(inventory: DungeonInventory) {
  const power = dungeonPower(inventory);
  return {
    attack: (4 + power.attack) * power.partyAttackMul,
    guard: power.guard,
    maxHp: 60 + power.hpBonus,
  };
}

function bossFoe(no: number) {
  const boss = bossByNo(no);
  if (!boss) throw new Error(`보스 ${no} 없음`);
  return { hp: boss.maxHp, damage: boss.damage, boss: true };
}

describe("파티 던전 보스 1~10 밸런스 (v3.13.0 그대로)", () => {
  const early = DUNGEON_BOSS_STATS.filter((row) => row.no <= 10);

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
    for (const boss of early.filter((row) => row.no >= 3)) {
      const result = simulateFight(fighter(null, null), bossFoe(boss.no));
      expect(result.won, `${boss.no}번 보스가 기본 장비로 잡혔습니다`).toBe(false);
    }
  });

  it("바로 앞 단계 장비(+0)만으로는 3번부터 혼자 못 잡는다", () => {
    for (const boss of early.filter((row) => row.no >= 3)) {
      const result = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no));
      expect(result.won, `${boss.no}번 보스가 +0 장비로 혼자 잡혔습니다`).toBe(false);
    }
  });

  it("같은 장비라도 2인 파티면 3번부터 잡힌다 (파티 협동의 의미)", () => {
    for (const boss of early.filter((row) => row.no >= 3)) {
      const solo = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no));
      const party = simulateFight(gearSet(boss.no - 1), bossFoe(boss.no), { party: 2 });
      expect(solo.won).toBe(false);
      expect(party.won, `${boss.no}번 보스가 2인 파티로도 못 잡힙니다`).toBe(true);
    }
  });

  it("+10 강화하면 앞 단계 장비로 혼자서도 잡힌다 (강화의 의미)", () => {
    for (const boss of early.filter((row) => row.no >= 3)) {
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
    expect(strong.hpLeft).toBeLessThan(0.85);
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

describe("파티 던전 보스 11~20 — 9부위·세트·강화·파티가 필요하다", () => {
  it("11번은 10단계 9부위로 혼자 못 잡고, 2인 파티면 잡는다", () => {
    const solo = simulateFight(fromGear(nineSlots(10)), bossFoe(11));
    expect(solo.won).toBe(false);
    const party = simulateFight(fromGear(nineSlots(10)), bossFoe(11), { party: 2 });
    expect(party.won).toBe(true);
  });

  it("12~14번은 [심연 세토] 9/9(+0)로 혼자 잡을 수 있다", () => {
    for (const no of [12, 13, 14]) {
      const result = simulateFight(fromGear(abyssSet(0)), bossFoe(no));
      expect(result.won, `${no}번 보스가 심연 세트로 잡히지 않습니다`).toBe(true);
    }
  });

  it("15~16번은 심연 세트 **+10 강화**가 있어야 혼자 잡는다", () => {
    for (const no of [15, 16]) {
      expect(simulateFight(fromGear(abyssSet(0)), bossFoe(no)).won, `${no}번 +0 혼자`).toBe(false);
      expect(simulateFight(fromGear(abyssSet(10)), bossFoe(no)).won, `${no}번 +10 혼자`).toBe(true);
    }
  });

  it("17~18번은 심연 세트 고강화 혼자로는 버겁고, 2인 파티면 잡는다", () => {
    expect(simulateFight(fromGear(abyssSet(10)), bossFoe(17)).won).toBe(false);
    expect(simulateFight(fromGear(abyssSet(10)), bossFoe(17), { party: 2 }).won).toBe(true);
    expect(simulateFight(fromGear(abyssSet(10)), bossFoe(18)).won).toBe(false);
    expect(simulateFight(fromGear(abyssSet(10)), bossFoe(18), { party: 2 }).won).toBe(true);
  });

  it("20번은 [신화 전장 세트] 없이는 파티로도 못 잡는다", () => {
    const result = simulateFight(fromGear(abyssSet(20)), bossFoe(20), { party: 2 });
    expect(result.won, "20번이 심연 세트 파티로 잡혔습니다").toBe(false);
  });

  it("19번은 신화 세트 + 강화면 혼자, 20번은 신화 세트 + 파티가 필요하다", () => {
    expect(simulateFight(fromGear(mythicSet(0)), bossFoe(19)).won).toBe(false);
    expect(simulateFight(fromGear(mythicSet(30)), bossFoe(19)).won).toBe(true);
    expect(simulateFight(fromGear(mythicSet(0)), bossFoe(20)).won).toBe(false);
    expect(simulateFight(fromGear(mythicSet(0)), bossFoe(20), { party: 2 }).won).toBe(true);
    expect(simulateFight(fromGear(mythicSet(50)), bossFoe(20)).won).toBe(true);
  });

  it("11~20번은 기본 장비로는 한 대도 못 버틴다", () => {
    for (const boss of DUNGEON_BOSS_STATS.filter((row) => row.no >= 11)) {
      const result = simulateFight(fighter(null, null), bossFoe(boss.no));
      expect(result.won).toBe(false);
      expect(result.seconds).toBeLessThan(10);
    }
  });

  it("신화 세트 9/9 는 파티 공격 ×2 로 계산된다(한 번만)", () => {
    const power = dungeonPower(mythicSet(0));
    expect(power.mythicFull).toBe(true);
    expect(power.partyAttackMul).toBe(2);
    expect(power.worn).toBe(9);
  });
});

describe("사냥터 존 1~4 · 보스 밸런스", () => {
  const foe = (zone: "zone1" | "zone2" | "zone3" | "zone4" | "boss") => ({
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

  it("존 4(심연/전장)는 기본 장비로 불가, 9부위 장비가 있어야 잡는다", () => {
    expect(simulateFight(fighter(null, null), foe("zone4")).won).toBe(false);
    expect(simulateFight(fromGear(nineSlots(10)), foe("zone4")).won).toBe(true);
  });

  it("사냥터 최종 보스는 9부위 장비로도 버겁고, [신화 전장 세트]면 잡힌다", () => {
    expect(simulateFight(fighter(null, null), foe("boss")).won).toBe(false);
    const abyss = simulateFight(fromGear(abyssSet(0)), foe("boss"));
    expect(abyss.won).toBe(true);
    expect(abyss.hpLeft).toBeLessThan(0.3);
    const mythic = simulateFight(fromGear(mythicSet(0)), foe("boss"));
    expect(mythic.won).toBe(true);
    expect(mythic.hpLeft).toBeGreaterThan(0.6);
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

  it("장신구는 +1 마다 공격이 오른다", () => {
    const ring = gearById("dun-ring-10")!;
    expect(gearStats(ring, 0).attack).toBe(ring.attack);
    expect(gearStats(ring, 25).attack).toBe(ring.attack + 25);
  });

  it("장착한 장비의 강화 단계가 전투 값(dungeonPower)에 그대로 들어간다", () => {
    const inventory: DungeonInventory = {
      ...emptyInventory(),
      items: [
        { uid: "w", kind: "weapon", baseId: "dun-weapon-4", level: 17, at: 0 },
        { uid: "a", kind: "top", baseId: "dun-armor-4", level: 9, at: 0 },
      ],
      equipped: { weapon: "w", top: "a" },
    };
    const power = dungeonPower(inventory);
    const weapon = gearById("dun-weapon-4")!;
    const armor = gearById("dun-armor-4")!;
    expect(power.attack).toBe(weapon.attack + 17);
    expect(power.guard).toBe(armor.guard + 9);
    expect(power.hpBonus).toBe(armor.hp + 9 * 12);
    expect(power.weaponName).toBe(`+17 ${weapon.name}`);
    expect(itemStats({ uid: "w", kind: "weapon", baseId: "dun-weapon-4", level: 17, at: 0 }).attack).toBe(weapon.attack + 17);
    expect(power.worn).toBe(2);
  });
});

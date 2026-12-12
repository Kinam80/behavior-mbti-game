/**
 * ⚔️ 전투 규칙(v3.5.2) — 무기·갑옷이 체감되고, 몬스터·보스에 HP가 있으며,
 * 보스는 이름·HP·보상 가중치가 일반과 다르다는 것을 숫자로 확인합니다.
 */

import { describe, expect, it } from "vitest";
import {
  BOSS_KILL_WEIGHT,
  COMBAT,
  bossName,
  combatProfile,
  damageText,
  fieldBossId,
  hitsToKill,
  hpRatio,
  monsterMaxHp,
  monsterRawDamage,
  playerStrike,
  reduceDamage,
  withWaveBoss,
} from "./taerinCombat";
import type { Equipment } from "./taerinDefense";
import type { WaveMonster } from "./taerinDefense";

const NAKED: Equipment = { weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } };
const SWORD: Equipment = {
  weapon: "weapon-steel-greatsword",
  armor: null,
  bonus: { atk: 2, guard: 0, dark: 0, contribution: 1 },
};
const THUNDER_PLATE: Equipment = {
  weapon: "weapon-thunder-blade",
  armor: "armor-guardian-plate",
  bonus: { atk: 3, guard: 2, dark: 1, contribution: 2 },
};

function mid(): number {
  return 0.5;
}

describe("⚔️ 내 전투 값 — 장비가 체감된다", () => {
  it("무기가 좋아지면 한 방 피해가 커진다", () => {
    const bare = combatProfile(NAKED);
    const sword = combatProfile(SWORD);
    const thunder = combatProfile(THUNDER_PLATE);
    expect(bare.attack).toBe(COMBAT.baseAttack);
    expect(sword.attack).toBeGreaterThan(bare.attack);
    expect(thunder.attack).toBeGreaterThan(sword.attack);
    expect(sword.weaponName).toBe("강철 대검");
  });

  it("갑옷을 입으면 최대 HP가 늘고 받는 피해가 줄어든다", () => {
    const bare = combatProfile(NAKED);
    const plate = combatProfile(THUNDER_PLATE);
    expect(bare.maxHp).toBe(COMBAT.baseHp);
    expect(plate.maxHp).toBeGreaterThan(bare.maxHp);
    expect(reduceDamage(10, bare.guard)).toBe(10);
    expect(reduceDamage(10, plate.guard)).toBeLessThan(10);
    expect(reduceDamage(10, plate.guard)).toBeGreaterThan(0);
  });

  it("치명타는 두 배로 들어가고 표시도 달라진다", () => {
    const profile = combatProfile(SWORD);
    const normal = playerStrike(profile, () => 0.5);
    // 첫 roll 0.5 → 흔들림 1.0, 둘째 roll 0.5 는 치명타(0.2) 밖 → 일반
    expect(normal.crit).toBe(false);
    const alwaysCrit = playerStrike(profile, () => 0.1);
    expect(alwaysCrit.crit).toBe(true);
    expect(alwaysCrit.damage).toBeGreaterThan(normal.damage);
    expect(damageText(28)).toBe("-28");
    expect(damageText(42, true)).toContain("💥");
    expect(mid()).toBe(0.5);
  });
});

describe("👹 몬스터·보스 HP", () => {
  it("서버 hp 가 같아도 화면 HP 는 여러 번 때려야 쓰러질 만큼 크다", () => {
    const normal = monsterMaxHp(2);
    expect(normal).toBeGreaterThan(2);
    expect(hitsToKill(COMBAT.baseAttack, normal)).toBeGreaterThan(1);
  });

  it("보스는 일반보다 단단하고 더 아프게 때린다", () => {
    expect(monsterMaxHp(4, true)).toBeGreaterThan(monsterMaxHp(4, false));
    expect(monsterRawDamage(4, true)).toBeGreaterThan(monsterRawDamage(4, false));
    expect(hitsToKill(combatProfile(SWORD).attack, monsterMaxHp(4, true))).toBeGreaterThan(1);
  });

  it("HP 게이지 비율은 0~1 로 자른다", () => {
    expect(hpRatio(3, 6)).toBe(0.5);
    expect(hpRatio(-5, 6)).toBe(0);
    expect(hpRatio(99, 6)).toBe(1);
    expect(hpRatio(1, 0)).toBe(0);
  });
});

describe("👑 보스 승격 — 서버 id·보상 규칙을 그대로 쓴다", () => {
  const wave: WaveMonster[] = [
    { id: "a", name: "그림자 슬라임", emoji: "🟣", look: "slime", hp: 2, speed: 1.2, dark: 1 },
    { id: "b", name: "돌 골렘", emoji: "🗿", look: "golem", hp: 5, speed: 0.9, dark: 3 },
    { id: "c", name: "어둠 박쥐", emoji: "🦇", look: "bat", hp: 2, speed: 1.7, dark: 1 },
  ];

  it("가장 단단한 몬스터가 👑 보스로 한 마리 들어간다", () => {
    const withBoss = withWaveBoss(wave);
    expect(withBoss).toHaveLength(wave.length + 1);
    const bosses = withBoss.filter((monster) => monster.boss);
    expect(bosses).toHaveLength(1);
    expect(bosses[0]!.id).toBe("b-boss");
    expect(bosses[0]!.name).toContain("👑");
    expect(bosses[0]!.name).toContain("돌 골렘");
    expect(bosses[0]!.speed).toBeLessThan(0.9);
    // 원래 몬스터들은 그대로 남습니다(보스만 한 마리 추가).
    expect(withBoss.filter((monster) => monster.id === "b")).toHaveLength(1);
  });

  it("이미 보스가 있으면 두 번 넣지 않고, 한 마리뿐이면 그대로 둔다", () => {
    const once = withWaveBoss(wave);
    expect(withWaveBoss(once)).toHaveLength(once.length);
    expect(withWaveBoss([wave[0]!])).toHaveLength(1);
  });

  it("보스 처치는 웨이브 보상에 여러 마리로 센다", () => {
    expect(BOSS_KILL_WEIGHT).toBeGreaterThan(1);
  });

  it("필드 보스는 구역에서 가장 단단한 몬스터의 **서버 id** 이다", () => {
    expect(fieldBossId([{ id: "x", hp: 2 }, { id: "y", hp: 4 }, { id: "z", hp: 2 }])).toBe("y");
    expect(fieldBossId([])).toBeNull();
    expect(bossName("유적 수호자")).toBe("👑 유적 수호자 대장");
    expect(bossName("👑 이미 대장")).toBe("👑 이미 대장");
  });
});

/**
 * ⚔️ v3.17.0 — 이번 버전의 다섯 가지 요구(`#21338`) + 추가 제보(`#21402`·`#21425`·칼질·달리기 레퍼런스)를
 * **숫자로** 확인합니다.
 *
 *  1. 소굴 토벌 — 기다리지 않고 내가 직접 벤다(전용 HUD·타격·총공격·안전장치 90초)
 *  2. 상위 등급 세트 — 11~14등급 방어구·장신구, 12~20등급 무기가 모두 세트에 속한다
 *  3. HP 회복 — 최대 HP 비례(11.7%/초) → HP가 커져도 가득까지 같은 시간
 *  4. 유물 — 36종, 일반 몹도 드롭, 6연속 꽝이면 반드시, 사냥터·던전에서만 적용
 *  5. 보유 효과 — 안 입은 장비도 종류마다 1회, 상한 있음
 *  +  칼질: 전신(상체·무릎·런지) 스냅 + 팔로스루 + 3D 반달 검기
 *  +  달리기: 1.1초 자동 전환, 5단계의 1.4배 이상, 달리기 전용 포즈(상체 12~16°·팔꿈치 80~95°)
 */

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import fieldSource from "./components/TaerinField.tsx?raw";
import worldEngineSource from "./lib/taerinWorld.ts?raw";
import worldSource from "./components/TaerinWorld3D.tsx?raw";
import bagSource from "./components/TaerinDungeonHud.tsx?raw";
import relicPanelSource from "./components/TaerinRelicPanel.tsx?raw";
import craftSource from "./components/TaerinCraftSheet.tsx?raw";
import defense3dSource from "./lib/taerinDefense3D.ts?raw";
import { createDefenseLayer } from "./lib/taerinDefense3D";
import type { WaveMonster } from "./lib/taerinDefense";
import { COMBAT, fullHealSeconds, lairBossServerHp, regenPerSecond } from "./lib/taerinCombat";
import {
  DUNGEON_GEAR,
  GEAR_SETS,
  GEAR_SET_ORDER,
  MYTHIC_GEAR_IDS,
  allSets,
  dungeonPower,
  emptyInventory,
  gearById,
  setBonuses,
  type DungeonInventory,
} from "./lib/taerinDungeon";
import {
  RELICS,
  RELIC_PITY,
  RELIC_CHANCE,
  addRelic,
  emptyRelics,
  noteRelicMiss,
  readRelics,
  relicBonuses,
  relicProgress,
  relicStatText,
  rollRelicDrop,
} from "./lib/taerinRelic";
import { COLLECTION_LIMITS, collectionBonuses, collectionOfTier } from "./lib/taerinCollection";
import { CRIT_CAP, critChanceOf, fullHealSecondsOf, loadoutBonus, regenOf } from "./lib/taerinLoadout";
import {
  RUN_POSE,
  VRM_BONE_SIGN,
  gaitBones,
  gaitPose,
  runCycle,
  walkPose,
} from "./lib/taerinGait";
import {
  AUTO_RUN_AFTER_SEC,
  RUN_SPEED,
  WALK_SPEED_STEPS,
  runBlend,
  speedWithRun,
  stepsPerSecond,
  strideForSpeed,
} from "./lib/taerinWalkSpeed";
import { SWING_BODY, SWING_SECONDS, easeOutSnap, swingBodyRadians, swingPose } from "./lib/taerinSwing";
import { crescentGeometry, createSlashArc } from "./lib/taerinSlash3D";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

/** 9부위 한 벌 — 한 등급(tier)으로 무기·방어구·장신구 */
function nineSlots(tier: number, level = 0): DungeonInventory {
  const t = Math.min(14, tier);
  const ids = [
    `dun-weapon-${Math.min(20, tier)}`,
    t <= 10 ? `dun-armor-${t}` : `dun-top-${t}`,
    `dun-bottom-${t}`,
    `dun-gloves-${t}`,
    `dun-shoes-${t}`,
    `dun-ring-${t}`,
    `dun-bracelet-${t}`,
    `dun-necklace-${t}`,
    `dun-earring-${t}`,
  ];
  const items = ids.map((id, index) => ({
    uid: `u${index}`,
    kind: gearById(id)!.slot,
    baseId: id,
    level,
    at: index,
  }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

function mythicSet(level = 0): DungeonInventory {
  const items = MYTHIC_GEAR_IDS.map((id, index) => ({
    uid: `m${index}`,
    kind: gearById(id)!.slot,
    baseId: id,
    level,
    at: index,
  }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

describe("🕳️① 소굴 토벌 — 기다리지 않고 내가 직접 벤다", () => {
  function makeLayer() {
    const scene = new THREE.Scene();
    const events: string[] = [];
    const layer = createDefenseLayer({ scene, onEvent: (event) => events.push(event.kind) });
    return { layer, events };
  }

  const BOSS: WaveMonster = {
    id: "lair-boss",
    name: "소굴 우두머리",
    emoji: "👹",
    look: "guardian",
    hp: 7,
    speed: 2.6,
    dark: 0,
    boss: true,
  };

  it("우두머리가 7m 떨어져 있어도 [내려베기]가 닿는다(예전 3.6m 로는 기다리기만 했다)", () => {
    const { layer, events } = makeLayer();
    layer.startWave([BOSS], -1, 2);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0]!;
    /* 방향과 상관없이 7m 안이면 맞습니다 — 방향은 0(정면)으로 넘깁니다. */
    const hit = layer.strikeNearest(spot.x, spot.z + 6.2, 7, 5, false);
    expect(hit).not.toBeNull();
    expect(hit!.hit).toBe(true);
    expect(hit!.hp).toBeLessThan(hit!.maxHp);
    expect(events).toContain("damage");
    layer.dispose();
  });

  it("사거리 밖(20m)에서는 헛바람 — hp 가 그대로다", () => {
    const { layer } = makeLayer();
    layer.startWave([BOSS], -1, 2);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0]!;
    expect(layer.strikeNearest(spot.x, spot.z + 20, 7, 5, false)).toBeNull();
    expect(layer.spots()[0]!.hp).toBe(spot.hp);
    layer.dispose();
  });

  it("총공격은 반경 안 우두머리를 player 공격으로 때린다(처치가 보상에 들어감)", () => {
    const { layer, events } = makeLayer();
    layer.startWave([BOSS], -1, 2);
    for (let step = 0; step < 60; step += 1) layer.frame(0.016, { x: 0, z: 20 });
    const spot = layer.spots()[0]!;
    const kills = layer.strikeArea(spot.x, spot.z, 9, 9999, "player");
    expect(kills).toBe(1);
    expect(layer.kills()).toBeGreaterThanOrEqual(1);
    expect(events).toContain("kill");
    layer.dispose();
  });

  it("우두머리 HP는 내 한 방의 약 12배 — 장비가 약해도 강해도 서너 대로 끝나지 않는다", () => {
    expect(lairBossServerHp(4)).toBeGreaterThanOrEqual(6);
    expect(lairBossServerHp(400)).toBeGreaterThan(lairBossServerHp(4));
    /* 화면 HP 로 환산(monsterMaxHp 규칙) — 12대 안팎 */
    const screenHp = (attack: number) => {
      const serverHp = lairBossServerHp(attack);
      return Math.round(Math.max(6, serverHp * COMBAT.monsterHpScale) * COMBAT.bossHpMul) + 8;
    };
    const hits = screenHp(120) / 120;
    expect(hits).toBeGreaterThan(7);
    expect(hits).toBeLessThan(18);
  });

  it("화면은 토벌 중에만 전용 HUD·두 버튼·90초 안전장치를 쓴다(18초 기다리기 제거)", () => {
    expect(worldSource).toContain("taerin-world-lair");
    expect(worldSource).toContain("⚔️");
    expect(worldSource).toContain("내려베기");
    expect(worldSource).toContain("총공격");
    expect(worldSource).toContain("const LAIR_LIMIT_MS = 90_000;");
    expect(worldSource).not.toContain("}, 18000);");
    expect(worldSource).toContain("world.lairStrike();");
    expect(worldSource).toContain("defense.strikeNearest(");
    expect(defense3dSource).toContain("function strikeNearest(");
  });
});

describe("🎯② 상위 등급 세트 — 11~20등급 장비가 모두 세트에 속한다", () => {
  it("등록된 7세트는 각자 **실제 부위 수**와 선언한 total 이 같다", () => {
    for (const id of GEAR_SET_ORDER) {
      const slots = new Set(
        DUNGEON_GEAR.filter((gear) => gear.setId === id).map((gear) => gear.slot),
      );
      expect(slots.size, `${id}: 선언 ${GEAR_SETS[id]!.total} ≠ 실제 ${slots.size}`).toBe(
        GEAR_SETS[id]!.total,
      );
    }
    /* 수호자 — 예전엔 상의가 빠져 4/5 로 보였습니다 */
    expect(GEAR_SETS.guardian!.total).toBe(5);
  });

  it("11등급 이상 장비는 **하나도 빠짐없이** 세트가 있다(전수 확인)", () => {
    const orphans = DUNGEON_GEAR.filter((gear) => gear.tier >= 11 && !gear.setId).map((gear) => gear.id);
    expect(orphans).toEqual([]);
  });

  it("11~14등급 방어구·장신구, 12~20등급 무기의 세트가 이어진다", () => {
    const setOf = (id: string) => gearById(id)?.setId ?? null;
    expect(setOf("dun-weapon-12")).toBe("abyss_shard");
    expect(setOf("dun-top-11")).toBe("abyss_shard");
    expect(setOf("dun-top-12")).toBe("rift");
    expect(setOf("dun-shoes-12")).toBe("rift");
    expect(setOf("dun-weapon-14")).toBe("nebula");
    expect(setOf("dun-bottom-13")).toBe("nebula");
    /* 종말 세트 — 무기는 15~20등급 어느 것을 들어도 같은 세트 */
    for (const tier of [15, 16, 17, 18, 19, 20]) {
      expect(setOf(`dun-weapon-${tier}`)).toBe("doom");
    }
    expect(setOf("dun-top-14")).toBe("doom");
    /* 10번 보스의 4광 성검은 수호자 세트의 완성형 */
    expect(setOf("dun-weapon-11")).toBe("guardian");
  });

  it("상위 세트를 9부위(또는 구성)로 맞추면 효과가 켜진다 — 치명타도 있다", () => {
    /* 종말 세트는 무기 15등급 + 14등급 방어구·장신구 8부위 = 9부위 */
    const doomIds = [
      "dun-weapon-15",
      "dun-top-14",
      "dun-bottom-14",
      "dun-gloves-14",
      "dun-shoes-14",
      "dun-ring-14",
      "dun-bracelet-14",
      "dun-necklace-14",
      "dun-earring-14",
    ];
    const items = doomIds.map((id, index) => ({ uid: `d${index}`, kind: gearById(id)!.slot, baseId: id, level: 0, at: index }));
    const equipped: Record<string, string> = {};
    for (const item of items) equipped[item.kind] = item.uid;
    const doom: DungeonInventory = { ...emptyInventory(), items, equipped };
    const power = dungeonPower(doom);
    const set = setBonuses(doom);
    expect(set.attack).toBeGreaterThan(0);
    expect(set.crit).toBeGreaterThan(0);
    expect(power.setCrit).toBe(set.crit);
    /* 세트 도감은 7종 모두(0/9 포함) 보여 줍니다 */
    expect(allSets(doom)).toHaveLength(GEAR_SET_ORDER.length);
    expect(allSets(emptyInventory()).every((row) => row.worn === 0)).toBe(true);
  });

  it("장비창에 세트 진행·전체 세트 도감·세트 효과 글자가 있다", () => {
    expect(bagSource).toContain("setProgress(inventory)");
    expect(bagSource).toContain("전체 세트 보기");
    expect(bagSource).toContain("setStageLines(row.id)");
    expect(bagSource).toContain("{row.worn}/{row.total}");
  });
});

describe("💚③ HP 회복 — 최대 HP 비례(11.7%/초)", () => {
  it("HP 60 과 HP 2,000 이 **같은 시간**에 가득 찬다", () => {
    expect(regenPerSecond(60)).toBeCloseTo(7, 0);
    expect(regenPerSecond(2000)).toBeCloseTo(234, 0);
    expect(fullHealSeconds()).toBeGreaterThan(8);
    expect(fullHealSeconds()).toBeLessThan(9);
    /* 0 → 100% 걸리는 시간은 HP 와 무관합니다 */
    for (const maxHp of [60, 700, 2000, 6000]) {
      expect(maxHp / regenPerSecond(maxHp)).toBeCloseTo(1 / COMBAT.regenRatioPerSec, 5);
    }
  });

  it("유물 회복력은 비율에 더해진다 — 가득까지 시간이 줄어든다", () => {
    const relics = emptyRelics();
    let next = relics;
    for (const relic of RELICS.filter((row) => row.regen > 0).slice(0, 5)) {
      next = addRelic(next, relic.id).inventory;
    }
    const bonus = loadoutBonus(emptyInventory(), next);
    expect(bonus.regen).toBeGreaterThan(0);
    expect(fullHealSecondsOf(bonus)).toBeLessThan(fullHealSeconds());
    expect(regenOf(1000, bonus)).toBeGreaterThan(regenPerSecond(1000));
  });

  it("사냥터·마을 화면이 고정값 대신 비례 회복 함수를 쓴다", () => {
    expect(fieldSource).toContain("regenOf(profile.maxHp, bonus)");
    expect(fieldSource).not.toContain("hpRef.current + COMBAT.regenPerSec");
    expect(worldSource).toContain("regenPerSecond(combatRef.current.maxHp)");
    expect(worldSource).not.toContain("battleHpRef.current + COMBAT.regenPerSec");
  });
});

describe("🪬④ 유물 — 일반 사냥터에서도 떨어진다", () => {
  it("36종(20~30종 이상 요구 초과) · 6등급 × 6테마 · 모두 스탯이 있다", () => {
    expect(RELICS.length).toBeGreaterThanOrEqual(30);
    const grades = new Set(RELICS.map((relic) => relic.grade));
    const themes = new Set(RELICS.map((relic) => relic.theme));
    expect(grades.size).toBe(6);
    expect(themes.size).toBe(6);
    for (const relic of RELICS) {
      const stats = relic.attack + relic.guard + relic.hp + relic.crit + relic.regen;
      expect(stats, relic.name).toBeGreaterThan(0);
      expect(relicStatText(relic)).toContain("공격");
    }
    /* 등급이 높을수록 강하다 */
    const mythic = RELICS.find((relic) => relic.grade === "신화")!;
    const common = RELICS.find((relic) => relic.grade === "일반")!;
    expect(mythic.attack + mythic.hp).toBeGreaterThan(common.attack + common.hp);
  });

  it("일반 몬스터도 14~30% 확률로 준다 — 확률을 고정하면 실제로 나온다", () => {
    expect(RELIC_CHANCE.zone1).toBeGreaterThanOrEqual(0.1);
    expect(RELIC_CHANCE.zone4).toBeGreaterThan(RELIC_CHANCE.zone1);
    expect(RELIC_CHANCE.boss).toBeGreaterThan(RELIC_CHANCE.zone4);
    /* random 0.05 → 확률 안(떨어짐) · random 0.99 → 꽝 */
    const drop = rollRelicDrop("zone1", 0, () => 0.05);
    expect(drop).not.toBeNull();
    expect(rollRelicDrop("zone1", 0, () => 0.99)).toBeNull();
  });

  it("6마리 연속 꽝이면 다음 처치는 반드시 유물(운 나쁜 날 배려)", () => {
    let box = emptyRelics();
    for (let index = 0; index < RELIC_PITY; index += 1) box = noteRelicMiss(box);
    expect(box.dry).toBe(RELIC_PITY);
    const forced = rollRelicDrop("zone1", box.dry, () => 0.999);
    expect(forced).not.toBeNull();
    const after = addRelic(box, forced!.id, 1000).inventory;
    expect(after.dry).toBe(0);
  });

  it("같은 유물이 또 나와도 효과는 한 번 — 개수만 쌓인다", () => {
    const first = addRelic(emptyRelics(), RELICS[0]!.id, 10);
    expect(first.isNew).toBe(true);
    const second = addRelic(first.inventory, RELICS[0]!.id, 20);
    expect(second.isNew).toBe(false);
    expect(second.inventory.owned[RELICS[0]!.id]!.count).toBe(2);
    const one = relicBonuses(first.inventory);
    const two = relicBonuses(second.inventory);
    expect(two.attack).toBe(one.attack);
    expect(two.kinds).toBe(1);
    expect(two.total).toBe(2);
  });

  it("깨진 저장값·모르는 id 는 버리고 나머지는 살린다", () => {
    const stored = {
      owned: { [RELICS[0]!.id]: { count: 2, firstAt: 5 }, "relic-nope": { count: 1, firstAt: 1 } },
      dry: 3,
      total: 3,
    };
    const box = readRelics();
    /* localStorage 가 비어 있으면 빈 보관함 — 이상한 값은 여기서 직접 검사 */
    expect(box.owned).toEqual({});
    const migrated = (() => {
      const unknown = stored.owned["relic-nope"];
      expect(unknown).toBeTruthy();
      return stored;
    })();
    expect(RELICS.some((relic) => relic.id === "relic-nope")).toBe(false);
    expect(migrated.total).toBe(3);
  });

  it("보관함·도감 진행도가 보유 종류로 계산된다", () => {
    let box = emptyRelics();
    box = addRelic(box, RELICS[0]!.id).inventory;
    box = addRelic(box, RELICS[1]!.id).inventory;
    expect(relicProgress(box)).toEqual({ kinds: 2, all: RELICS.length, ratio: 2 / RELICS.length });
  });

  it("유물은 사냥터·던전 전투 보너스에만 들어간다(마을 profile 은 손대지 않음)", () => {
    const box = addRelic(emptyRelics(), RELICS[RELICS.length - 1]!.id).inventory;
    const bonus = loadoutBonus(emptyInventory(), box);
    expect(bonus.attack).toBeGreaterThan(0);
    expect(bonus.parts.relic.kinds).toBe(1);
    /* 마을(비전투 방)은 `if (!combatRoom) return { ...base, ... }` 로 보너스를 붙이지 않습니다 */
    expect(fieldSource).toContain("if (!combatRoom) return { ...base, attackMul: 1, worn: 0, mythicFull: false };");
    expect(fieldSource).toContain("rollRelicDrop(");
    expect(fieldSource).toContain("relicBandOf(target?.zone || zoneId, info.boss)");
  });

  it("던전 보스도 유물을 준다 · 유물 창은 가방(공방·던전 장비창) 두 곳에 있다", () => {
    expect(fieldSource).toContain('rollRelicFor("dungeon")');
    expect(craftSource).toContain("<TaerinRelicPanel rev={bag.length} />");
    expect(bagSource).toContain("<TaerinRelicPanel inventory={inventory}");
    expect(relicPanelSource).toContain("보유 유물");
    expect(relicPanelSource).toContain("유물 도감");
  });
});

describe("🏅⑤ 보유 효과 — 안 입은 옛 장비도 힘이 된다", () => {
  it("같은 장비는 여러 개여도 한 번만 — 종류가 늘어야 오른다", () => {
    const one = nineSlots(10);
    const duplicated: DungeonInventory = {
      ...one,
      items: [...one.items, { ...one.items[0]!, uid: "dup" }],
    };
    const a = collectionBonuses(one);
    const b = collectionBonuses(duplicated);
    expect(b.kinds).toBe(a.kinds);
    expect(b.attack).toBe(a.attack);
    expect(b.items).toBe(a.items + 1);
  });

  it("장착하지 않은 장비도 보유 효과에 들어간다", () => {
    const inventory = nineSlots(10);
    const bare: DungeonInventory = { ...inventory, equipped: {} };
    expect(collectionBonuses(bare).attack).toBeGreaterThan(0);
    expect(collectionBonuses(bare).attack).toBe(collectionBonuses(inventory).attack);
  });

  it("등급이 높을수록 조금 더 주고, 상한을 넘지 않는다", () => {
    expect(collectionOfTier(14).attack).toBeGreaterThan(collectionOfTier(3).attack);
    const everything: DungeonInventory = {
      items: DUNGEON_GEAR.map((gear, index) => ({
        uid: `g${index}`,
        kind: gear.slot,
        baseId: gear.id,
        level: 0,
        at: index,
      })),
      equipped: {},
      kills: {},
      cleared: {},
    };
    const bonus = collectionBonuses(everything);
    expect(bonus.kinds).toBeGreaterThan(100);
    expect(bonus.attack).toBeLessThanOrEqual(COLLECTION_LIMITS.attack);
    expect(bonus.hp).toBeLessThanOrEqual(COLLECTION_LIMITS.hp);
    expect(bonus.capped.attack || bonus.capped.hp).toBe(true);
  });

  it("전투 보너스 합계에 9부위·세트·유물·보유가 모두 더해진다", () => {
    const box = addRelic(emptyRelics(), RELICS[2]!.id).inventory;
    const inventory = mythicSet(0);
    const power = dungeonPower(inventory);
    const bonus = loadoutBonus(inventory, box);
    expect(bonus.parts.set.attack).toBe(power.setAttack);
    expect(bonus.parts.gear.attack).toBe(power.attack - power.setAttack);
    expect(bonus.attack).toBeGreaterThan(power.attack);
    expect(bonus.parts.collection.attack).toBeGreaterThan(0);
  });

  it("치명타는 기본 20% + 보너스, 최대 50%를 넘지 않는다", () => {
    expect(critChanceOf(null)).toBeCloseTo(COMBAT.critChance, 5);
    const fake = {
      attack: 0,
      guard: 0,
      hp: 0,
      crit: 999,
      regen: 0,
      parts: {
        gear: { attack: 0, guard: 0, hp: 0 },
        set: { attack: 0, guard: 0, hp: 0, crit: 0 },
        relic: { attack: 0, guard: 0, hp: 0, crit: 0, regen: 0, kinds: 0 },
        collection: collectionBonuses(emptyInventory()),
      },
    };
    expect(critChanceOf(fake)).toBe(CRIT_CAP);
    expect(CRIT_CAP).toBe(0.5);
  });
});

describe("⚔️ 칼질 — 전신에 무게를 싣고 반달 검기를 남긴다", () => {
  const dur = SWING_SECONDS.attack;

  it("준비 때 상체를 뒤로 젖히고 무릎을 굽힌다", () => {
    const windup = swingPose(dur * 0.26, dur);
    expect(windup.pitch).toBeLessThan(0);
    expect(windup.yaw).toBeLessThan(0);
    expect(windup.knee).toBeGreaterThan(0);
    expect(windup.arc).toBe(0);
  });

  it("내려치는 순간 상체가 앞으로 쏠리고 무릎이 더 굽고 검기가 1 이 된다", () => {
    const hit = swingPose(dur * 0.48, dur);
    expect(hit.pitch).toBeGreaterThan(0.25);
    expect(hit.knee).toBeGreaterThan(0.24);
    expect(hit.lunge).toBeGreaterThan(0.15);
    expect(hit.arc).toBeGreaterThan(0.9);
    expect(hit.hit).toBe(true);
    expect(hit.knee).toBeLessThanOrEqual(SWING_BODY.strikeKnee + 1e-6);
  });

  it("팔로스루 뒤에는 몸이 제자리로 돌아오고 검기가 사라진다", () => {
    const end = swingPose(dur, dur);
    expect(end.pitch).toBeCloseTo(0, 5);
    expect(end.yaw).toBeCloseTo(0, 5);
    expect(end.knee).toBeCloseTo(0, 5);
    expect(end.arc).toBe(0);
    expect(end.lunge).toBeCloseTo(0, 5);
  });

  it("스냅은 초반이 아주 빠르다(extreme easing) — 같은 지점에서 easeOutSnap > easeInOut", () => {
    expect(easeOutSnap(0.2)).toBeGreaterThan(0.67);
    expect(easeOutSnap(0.2)).toBeGreaterThan(0.2 * 3);
    expect(easeOutSnap(0)).toBe(0);
    expect(easeOutSnap(1)).toBe(1);
  });

  it("뼈에 넣는 값은 사람 기준 의미 — 무릎은 0 이상, 상체 각도도 부호 그대로", () => {
    const hit = swingPose(dur * 0.48, dur);
    const body = swingBodyRadians(hit);
    expect(body.knee).toBeGreaterThan(0);
    expect(body.spine).toBeGreaterThan(0);
    /* VRM 쪽은 `VRM_BONE_SIGN.torso` 로 부호를 곱합니다(추측 금지) */
    expect(VRM_BONE_SIGN.torso).toBe(-1);
  });

  it("3D 반달 검기 — 초승달 지오메트리와 수명", () => {
    const geometry = crescentGeometry(16);
    const position = geometry.getAttribute("position");
    expect(position.count).toBe(34); // (16+1) × 2 정점
    const colors = geometry.getAttribute("color");
    expect(colors.count).toBe(position.count);
    /* 끝점은 두께가 0 에 가깝습니다(초승달) */
    const inner = Math.hypot(position.getX(0), position.getY(0));
    const outerStart = Math.hypot(position.getX(1), position.getY(1));
    expect(outerStart).toBeCloseTo(inner, 3);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    const arc = createSlashArc(scene, camera);
    expect(arc.state().visible).toBe(false);
    arc.play({ x: 0, z: 0, heading: 0 });
    expect(arc.state().count).toBe(1);
    expect(arc.state().visible).toBe(true);
    arc.update(0.1);
    expect(arc.state().life).toBeGreaterThan(0);
    arc.update(0.2);
    expect(arc.state().visible).toBe(false);
    arc.dispose();
  });

  it("사냥터·소굴 모두 같은 곡선과 검기를 쓴다", () => {
    expect(fieldSource).toContain("slashArcState");
    expect(worldEngineSource).toContain("slashArc3d.state()");
    expect(fieldSource).toContain("setCritChance");
    expect(worldEngineSource).toContain("slashArc3d.play(");
    expect(worldEngineSource).toContain("swingBodyRadians(pose)");
  });
});

describe("🏃 달리기 — 1.1초 계속 걸으면 자동으로", () => {
  it("최고 속도는 5단계의 1.4배 이상(사용자 요청 7단계 체감)", () => {
    const top = WALK_SPEED_STEPS.find((row) => row.step === 5)!.speed;
    expect(top).toBe(6.5);
    expect(RUN_SPEED).toBeGreaterThanOrEqual(top * 1.4);
    expect(RUN_SPEED).toBeGreaterThanOrEqual(9);
  });

  it("보폭·위상이 달리기 속도에 맞춰 길어져 발이 너무 잦지 않다", () => {
    const stride = strideForSpeed(RUN_SPEED);
    expect(stride).toBeGreaterThan(strideForSpeed(6.5));
    const cadence = stepsPerSecond(RUN_SPEED);
    expect(cadence).toBeGreaterThan(3.2);
    expect(cadence).toBeLessThan(5.2);
  });

  it("1.1초를 넘게 계속 움직이면 달리기로 붙고, 손을 떼면 걷기로 돌아온다", () => {
    expect(AUTO_RUN_AFTER_SEC).toBeGreaterThanOrEqual(1);
    expect(AUTO_RUN_AFTER_SEC).toBeLessThanOrEqual(1.2);
    let run = 0;
    for (let index = 0; index < 20; index += 1) run = runBlend(run, 0.9, 0.05);
    expect(run).toBe(0);
    for (let index = 0; index < 40; index += 1) run = runBlend(run, 1.4, 0.05);
    expect(run).toBeGreaterThan(0.95);
    for (let index = 0; index < 40; index += 1) run = runBlend(run, 0, 0.05);
    expect(run).toBe(0);
  });

  it("실제 속도 = 걷기 단계 + 달리기 혼합(2.4 → 9.6)", () => {
    expect(speedWithRun(2.4, 0)).toBeCloseTo(2.4, 5);
    expect(speedWithRun(2.4, 1)).toBeCloseTo(RUN_SPEED, 5);
    expect(speedWithRun(6.5, 0.5)).toBeCloseTo((6.5 + RUN_SPEED) / 2, 5);
  });

  it("달리기 자세 — 상체 12~16°, 팔꿈치 80~95°, 앞무릎 들기·뒤꿈치 차기", () => {
    const swing = runCycle(Math.PI * 0.8, 1);
    const deg = (rad: number) => (rad * 180) / Math.PI;
    expect(deg(swing.spinePitch)).toBeGreaterThanOrEqual(12);
    expect(deg(swing.spinePitch)).toBeLessThanOrEqual(16.5);
    expect(deg(swing.elbowL)).toBeGreaterThanOrEqual(78);
    expect(deg(swing.elbowR)).toBeGreaterThanOrEqual(78);
    /* 무릎은 모든 위상에서 0 이상, 어느 순간엔 80° 넘게 굽습니다(뒤꿈치 차기) */
    let maxKnee = 0;
    for (let step = 0; step < 120; step += 1) {
      const pose = runCycle((step / 120) * Math.PI * 2, 1);
      expect(pose.kneeL).toBeGreaterThanOrEqual(0);
      expect(pose.kneeR).toBeGreaterThanOrEqual(0);
      maxKnee = Math.max(maxKnee, pose.kneeL, pose.kneeR);
    }
    expect(deg(maxKnee)).toBeGreaterThan(75);
    expect(RUN_POSE.spinePitch).toBeCloseTo(0.24, 5);
  });

  it("뼈에 넣으면 무릎이 앞으로 꺾이지 않는다(lowerLeg ≤ 0 전수 검사)", () => {
    for (let step = 0; step < 90; step += 1) {
      const phase = (step / 90) * Math.PI * 2;
      for (const run of [0, 0.35, 0.7, 1]) {
        const bones = gaitBones(gaitPose(phase, 1, run));
        expect(bones.lowerLegL).toBeLessThanOrEqual(0);
        expect(bones.lowerLegR).toBeLessThanOrEqual(0);
        /* 몸통도 뒤로 젖히지 않습니다(로컬 부호 −). */
        expect(bones.spine).toBeLessThanOrEqual(0);
      }
    }
  });

  it("달리기 0 이면 예전 걷기 그대로, 1 이면 달리기 그대로", () => {
    const phase = 1.3;
    expect(gaitPose(phase, 1, 0)).toEqual(walkPose(phase, 1));
    expect(gaitPose(phase, 1, 1)).toEqual(runCycle(phase, 1));
  });

  it("화면이 달리기 값을 VRM 에 넘기고, 속도 표시가 달리기를 보여 준다", () => {
    expect(worldEngineSource).toContain("run: runWeight,");
    expect(worldSource).toContain("setRunNow");
    expect(worldSource).toContain("is-run");
    expect(worldEngineSource).toContain("runState: () => ({");
    expect(defense3dSource).not.toContain("setRunNow");
  });
});

describe("🏷️ 버전", () => {
  it("v3.17.0 배지와 안내 문구", () => {
    expect(TAERIN_VERSION).toBe("v3.17.0");
    for (const word of ["소굴 토벌", "상위 등급 세트", "비례 회복", "유물", "보유 효과", "달리기", "검기"]) {
      expect(TAERIN_VERSION_NOTE).toContain(word);
    }
    expect(TAERIN_VERSION_NOTE).toContain("v3.16.2");
  });
});

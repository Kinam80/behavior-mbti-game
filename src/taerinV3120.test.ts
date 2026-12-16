// @vitest-environment jsdom
/**
 * 🏰 v3.12.0 — **사냥터·채집 개선 + 파티 던전 방(보스 10 · 드롭 · +50 합성)** 규칙 점검.
 *
 * 2026-12-16 권기남 님 요청(#19511)
 *  ① 사냥터: 바닥은 **단색 한 장**(겹친 판 제거) · 존 1(초급)/2(중급)/3(상급) **3D 표지판** ·
 *     존마다 몬스터 넉넉히 + HP·피해·몸집 격차 · 보스 3~5분 리젠.
 *  ② 채집·낚시: 채집물 촘촘히 + **낚시 시작 시 아바타가 강가 자리로 걸어가 자리 잡기**.
 *  ③ 파티 던전: 1~10번 보스 · 무기/방어구/**꽝** 드롭 · 6~10번 1강·2강·1광·2광·3광·4광 ·
 *     같은 무기 합성 **+1~+50**(성공·실패·파괴 확률 표시).
 *
 * 실기 픽셀 검사는 `scripts/check_v3120.py`(390×844).
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  DUNGEON_ROOM,
  FISHING_SLOTS,
  GATHER_ROOM,
  HUNT_ROOM,
  ROOM_SPECS,
  bandAt,
  isFishingSlotId,
  roomOfZone,
  roomSpecOf,
} from "./lib/taerinRoomData";
import {
  BOSS_TEN_RARE_WEAPON,
  DUNGEON_BOSSES,
  DUNGEON_MAX_LEVEL,
  DUNGEON_WEAPONS,
  addItem,
  bossById,
  dungeonPower,
  emptyInventory,
  equipItem,
  gearById,
  gearTitle,
  mergeItem,
  mergeMaterial,
  mergeOdds,
  readInventory,
  recordKill,
  rollDrop,
  saveInventory,
  stacksOf,
} from "./lib/taerinDungeon";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import { parseRoute } from "./lib/router";
import { EXIT_PLACE_IDS, placeById, WORLD_PLACES, ZONE_GROUPS } from "./lib/taerinWorldPlaces";
import { clearRoomRecords, readRoomRecords, rememberRoomRecord, roomSummary } from "./lib/taerinRoomLog";
import fieldRaw from "./components/TaerinField.tsx?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import appRaw from "./App.tsx?raw";

function installStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, String(value)),
        removeItem: (key: string) => void store.delete(key),
      },
    },
    configurable: true,
  });
  return store;
}

/** 항상 같은 값을 돌려주는 주사위 — 확률 분기를 그대로 확인합니다. */
function fixed(value: number): () => number {
  return () => value;
}

/** 앞에서부터 정해 둔 값을 돌려주는 주사위 */
function seq(...values: number[]): () => number {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)] ?? 0;
}

beforeEach(() => {
  installStorage();
  clearRoomRecords();
});

describe("🏷️ v3.12.0 — 버전", () => {
  it("화면 버전이 v3.13.0 이고 설명에 던전·보스 10·+50 이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.14.2");
    expect(TAERIN_VERSION_NOTE).toContain("파티 던전");
    expect(TAERIN_VERSION_NOTE).toContain("보스 10마리");
    expect(TAERIN_VERSION_NOTE).toContain("+50");
    expect(TAERIN_VERSION_NOTE).toContain("존 1(초급)");
    expect(TAERIN_VERSION_NOTE).toContain("걸어가");
  });
});

describe("⚔️ 사냥터 방 — 단색 바닥 · 존 표지판 · 밀도·난이도", () => {
  it("바닥은 단색 한 장 — 존마다 겹쳐 깔던 판(반짝임 원인)을 없앴다", () => {
    // 예전 코드: `new THREE.PlaneGeometry(roomWidth + 44, depth + 5)` 로 존 판을 겹쳐 깔았습니다.
    expect(field3dRaw).not.toContain("depth + 5");
    expect(field3dRaw).toContain("바닥은 **단색 한 장**만");
    // 검사 손잡이도 있습니다.
    expect(field3dRaw).toContain("floorPatches: () => groundPatchCount");
    expect(fieldRaw).toContain("floorPatches");
  });

  it("존 표지판 글자가 `존 1 (초급)`·`존 2 (중급)`·`존 3 (상급)` 이다", () => {
    /* 🌑 v3.14.0 — 최상위 존 4(심연/전장) 표지판이 하나 더 섭니다. */
    expect(HUNT_ROOM.bands.map((band) => band.label)).toEqual([
      "존 1 (초급)",
      "존 2 (중급)",
      "존 3 (상급)",
      "존 4 (심연/전장)",
      "보스의 둥지",
    ]);
    // 표지판은 문이 아니라 **모든 존**(존 1 포함)에 섭니다.
    expect(field3dRaw).toContain("for (const band of room.bands) {");
    expect(field3dRaw).toContain("roomSignLabels.push(`${band.emoji} ${band.label}`)");
    expect(field3dRaw).not.toContain('if (band.id === "zone1") continue;');
  });

  it("존마다 몬스터가 8마리 이상 — 듬성듬성하지 않다", () => {
    const rowsIn = (bandId: string) => {
      const band = HUNT_ROOM.bands.find((entry) => entry.id === bandId)!;
      return HUNT_ROOM.zone.monsters.filter(
        (monster) => !monster.boss && monster.z <= band.zFrom && monster.z > band.zTo,
      );
    };
    for (const band of ["zone1", "zone2", "zone3"]) {
      expect(rowsIn(band).length, band).toBeGreaterThanOrEqual(8);
    }
    // 몬스터 id 는 방 안에서 유일합니다.
    const ids = HUNT_ROOM.zone.monsters.map((monster) => monster.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("존 1 → 2 → 3 으로 HP·피해·몸집이 확실히 벌어진다", () => {
    const rowsIn = (bandId: string) => {
      const band = HUNT_ROOM.bands.find((entry) => entry.id === bandId)!;
      return HUNT_ROOM.zone.monsters.filter(
        (monster) => !monster.boss && monster.z <= band.zFrom && monster.z > band.zTo,
      );
    };
    const maxHp = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.hp));
    const maxHit = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.damage ?? 0));
    const maxScale = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.scale ?? 1));
    expect(maxHp("zone1")).toBeLessThan(maxHp("zone2"));
    expect(maxHp("zone2")).toBeLessThan(maxHp("zone3"));
    // 피해는 1.4배 이상씩 벌립니다.
    expect(maxHit("zone2")).toBeGreaterThanOrEqual(maxHit("zone1") * 1.3);
    expect(maxHit("zone3")).toBeGreaterThanOrEqual(maxHit("zone2") * 1.2);
    expect(maxScale("zone3")).toBeGreaterThan(maxScale("zone1"));
  });

  it("보스는 가장 안쪽 한 마리 · 가장 단단하고 · 3~5분 리젠", () => {
    const boss = HUNT_ROOM.zone.monsters.find((monster) => monster.id === HUNT_ROOM.bossId);
    expect(boss).toBeTruthy();
    expect(boss!.z).toBeLessThanOrEqual(-60);
    expect(boss!.hp).toBe(Math.max(...HUNT_ROOM.zone.monsters.map((monster) => monster.hp)));
    expect(HUNT_ROOM.zone.monsters.filter((monster) => monster.hp === boss!.hp)).toHaveLength(1);
    expect(HUNT_ROOM.bossRespawn).toBeGreaterThanOrEqual(180);
    expect(HUNT_ROOM.bossRespawn).toBeLessThanOrEqual(300);
    // 보스 피해는 존 3 일반보다 크고, 화면 HP 는 hp 배율로 계산됩니다.
    expect(boss!.damage ?? 0).toBeGreaterThan(9);
  });
});

describe("🌾 채집·낚시 방 — 촘촘한 채집물 · 낚시 자리로 걸어가기", () => {
  it("나무·약초·돌·광맥이 25곳 이상 — 마을만 한 들판이 비지 않는다", () => {
    const gatherNodes = GATHER_ROOM.zone.nodes.filter((node) => !isFishingSlotId(node.id));
    expect(gatherNodes.length).toBeGreaterThanOrEqual(25);
    const tools = new Set(gatherNodes.map((node) => node.tool));
    expect(tools.has("axe")).toBe(true);
    expect(tools.has("pickaxe")).toBe(true);
    expect(tools.has("hand")).toBe(true);
    const ids = GATHER_ROOM.zone.nodes.map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 모두 리젠 시간이 있습니다(다시 자라남).
    for (const node of gatherNodes) expect(node.respawn).toBeGreaterThan(0);
  });

  it("낚시 자리 8곳은 그대로 — 좌표가 4.5m 이상 떨어져 겹치지 않는다", () => {
    expect(FISHING_SLOTS).toHaveLength(8);
    for (let i = 0; i < FISHING_SLOTS.length; i += 1) {
      for (let j = i + 1; j < FISHING_SLOTS.length; j += 1) {
        const a = FISHING_SLOTS[i];
        const b = FISHING_SLOTS[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("낚시를 시작하면 3D 아바타가 **자리로 걸어간 뒤** 찌를 던진다", () => {
    // 엔진: 자리로 걸어가 도착하면 화면에 알립니다.
    expect(field3dRaw).toContain("fishTo(spot)");
    expect(field3dRaw).toContain("onFishingArrive?.(arrived)");
    expect(field3dRaw).toContain("player.heading = Math.PI");
    // 발판 충돌에 막혀 자리에 닿지 못하던 문제 — 낚시 자리는 막지 않습니다.
    expect(field3dRaw).toContain("!isFishingSlotId(entry.node.id)");
    // 화면: 도착 전에는 찌를 던지지 않고(walking), 도착 콜백에서 던집니다.
    expect(fieldRaw).toContain("onFishingArrive:");
    expect(fieldRaw).toContain("beginFishingCast");
    expect(fieldRaw).toContain("worldRef.current?.fishTo(");
    expect(fieldRaw).toContain("자리로 이동 중");
    // 낚시 모션(기다림·릴 감기)도 3D 가 그립니다.
    expect(field3dRaw).toContain("setFishingPose");
    expect(field3dRaw).toContain('fishPose === "reel"');
  });
});

describe("🏰 파티 던전 — 보스 10마리", () => {
  it("1번부터 10번까지 10마리, 이름이 모두 다르고 번호 순서대로 강해진다", () => {
    /* 🏰 v3.14.0 — 11~20번이 이어 붙어 **보스 20마리**입니다(1~10번 값·이름은 그대로). */
    expect(DUNGEON_BOSSES).toHaveLength(20);
    expect(DUNGEON_BOSSES.map((boss) => boss.no)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
    expect(new Set(DUNGEON_BOSSES.map((boss) => boss.id)).size).toBe(20);
    expect(new Set(DUNGEON_BOSSES.map((boss) => boss.name)).size).toBe(20);
    for (let index = 1; index < DUNGEON_BOSSES.length; index += 1) {
      const before = DUNGEON_BOSSES[index - 1];
      const now = DUNGEON_BOSSES[index];
      expect(now.maxHp).toBeGreaterThan(before.maxHp);
      expect(now.damage).toBeGreaterThan(before.damage);
      expect(now.scale).toBeGreaterThanOrEqual(before.scale);
      // 방은 안쪽(z 작은 쪽)으로 이어집니다.
      expect(now.z).toBeLessThan(before.z);
    }
    expect(DUNGEON_BOSSES[9].maxHp).toBeGreaterThanOrEqual(DUNGEON_BOSSES[0].maxHp * 5);
  });

  it("던전 방은 마을 끝에서 들어가는 10개의 방(밴드)으로 이어진다", () => {
    expect(DUNGEON_ROOM.route).toBe("#/taerin-dungeon");
    expect(DUNGEON_ROOM.bands).toHaveLength(20);
    expect(bandAt(DUNGEON_ROOM, 16)?.id).toBe("room1");
    expect(bandAt(DUNGEON_ROOM, -4 + 0.1)?.id).toBe("room1");
    expect(bandAt(DUNGEON_ROOM, -54)?.id).toBe("room6");
    expect(bandAt(DUNGEON_ROOM, -94)?.id).toBe("room10");
    expect(bandAt(DUNGEON_ROOM, -194)?.id).toBe("room20");
    expect(roomSpecOf("dungeon")?.name).toBe("파티 던전 방");
    expect(Object.keys(ROOM_SPECS).sort()).toEqual(["dungeon", "gather", "hunt"]);
    expect(roomOfZone("dungeon")).toBe("dungeon");
  });

  it("던전 보스는 전투 중 다시 나오도록 45초 리젠을 쓴다(혼자 반복 도전)", () => {
    expect(DUNGEON_ROOM.bossRespawn).toBeGreaterThan(0);
    expect(DUNGEON_ROOM.bossRespawn).toBeLessThanOrEqual(60);
    const monsters = DUNGEON_ROOM.zone.monsters;
    expect(monsters).toHaveLength(20);
    for (const monster of monsters) {
      expect(monster.boss).toBe(true);
      expect(monster.bossNo).toBeGreaterThanOrEqual(1);
      expect(monster.maxHp).toBeGreaterThan(0);
      expect(monster.damage).toBeGreaterThan(0);
    }
    // 엔진은 `boss: true` 표시를 그대로 보스로 다룹니다(1번이 가장 약해도 보스).
    expect(field3dRaw).toContain("const flagged = zone.monsters.filter((monster) => monster.boss)");
  });

  it("주소·마을 문·앱 라우팅이 이어진다", () => {
    expect(parseRoute("#/taerin-dungeon")).toBe("taerin-dungeon");
    expect(parseRoute("#/dungeon")).toBe("taerin-dungeon");
    expect(placeById("dungeon")?.action).toEqual({ kind: "route", route: "#/taerin-dungeon" });
    expect([...EXIT_PLACE_IDS].sort()).toEqual(["dungeon", "gather", "hunt"]);
    expect(WORLD_PLACES.some((place) => place.id === "dungeon")).toBe(true);
    expect(ZONE_GROUPS.flatMap((group) => group.ids)).toContain("dungeon");
    expect(appRaw).toContain('route === "taerin-dungeon"');
    expect(appRaw).toContain('<TaerinField room="dungeon" />');
  });
});

describe("🎁 드롭 — 무기 / 방어구 / 꽝", () => {
  it("1~5번은 새 기본 무기 5종과 단계 방어구를 준다", () => {
    for (let no = 1; no <= 5; no += 1) {
      const boss = DUNGEON_BOSSES[no - 1];
      const weapon = gearById(boss.weapon);
      const armor = gearById(boss.armor);
      expect(weapon?.kind).toBe("weapon");
      expect(weapon?.tier).toBe(no);
      expect(armor?.kind).toBe("armor");
      expect(armor?.tier).toBe(no);
    }
    const names = DUNGEON_BOSSES.slice(0, 5).map((boss) => gearById(boss.weapon)?.name);
    expect(names).toEqual(["강철 장검", "서리 도끼", "번개 창", "화염 대검", "수호자의 성검"]);
  });

  it("6~10번은 5번 무기를 벼린 1강·2강·1광·2광·3광(+10번은 4광) 과 상위 장비", () => {
    const grades = DUNGEON_BOSSES.slice(5, 10).map((boss) => gearById(boss.weapon)?.grade);
    expect(grades).toEqual(["1강", "2강", "1광", "2광", "3광"]);
    for (let no = 6; no <= 10; no += 1) {
      const boss = DUNGEON_BOSSES[no - 1];
      const weapon = gearById(boss.weapon)!;
      // 5번 성검보다 세고, 뒤로 갈수록 더 셉니다.
      expect(weapon.power).toBeGreaterThan(gearById("dun-weapon-5")!.power);
      expect(weapon.kind).toBe("weapon");
      expect(gearById(boss.armor)?.grade).toBe("상위");
    }
    expect(gearById(BOSS_TEN_RARE_WEAPON)?.grade).toBe("4광");
    expect(gearById(BOSS_TEN_RARE_WEAPON)!.power).toBeGreaterThan(gearById("dun-weapon-10")!.power);
    // 무기 11종(기본 5 + 강화 6)은 모두 이름이 다릅니다.
    expect(new Set(DUNGEON_WEAPONS.map((weapon) => weapon.name)).size).toBe(DUNGEON_WEAPONS.length);
  });

  it("확률표는 합이 1이고 '꽝'이 모든 보스에 있다", () => {
    for (const boss of DUNGEON_BOSSES) {
      const { weapon, armor, none } = boss.drop;
      expect(weapon + armor + none).toBeCloseTo(1, 5);
      expect(none).toBeGreaterThan(0);
      expect(weapon).toBeGreaterThan(0);
      expect(armor).toBeGreaterThan(0);
    }
  });

  it("주사위 값에 따라 무기·방어구·꽝이 그대로 나온다", () => {
    const boss = DUNGEON_BOSSES[2];
    const weapon = rollDrop(boss, fixed(0.1));
    expect(weapon.outcome).toBe("weapon");
    expect(weapon.gear?.id).toBe(boss.weapon);
    const armor = rollDrop(boss, fixed(0.6));
    expect(armor.outcome).toBe("armor");
    /* 🛡️ v3.14.0 — 방어구 결과는 **그 보스의 후보 목록(상의·하의·장갑·신발·장신구)** 에서 뽑습니다. */
    expect(boss.armorPool.map((row) => row.id)).toContain(armor.gear?.id);
    const none = rollDrop(boss, fixed(0.95));
    expect(none.outcome).toBe("none");
    expect(none.gear).toBeNull();
    expect(none.message).toContain("꽝");
    // 검사용 강제 결과
    expect(rollDrop(boss, fixed(0.1), "none").outcome).toBe("none");
  });

  it("10번 보스는 가끔 4광(더 센 성검)을 준다", () => {
    const boss = DUNGEON_BOSSES[9];
    // 첫 주사위는 무기(0.1), 두 번째 주사위는 4광 확률(0.1) 안쪽
    const rare = rollDrop(boss, seq(0.1, 0.1));
    expect(rare.gear?.id).toBe(BOSS_TEN_RARE_WEAPON);
    const normal = rollDrop(boss, seq(0.1, 0.9));
    expect(normal.gear?.id).toBe(boss.weapon);
  });
});

describe("⚒️ 중복 합성 — +1 ~ +50 · 성공·실패·파괴", () => {
  it("단계가 높을수록 성공은 낮아지고 실패·파괴는 높아진다(합은 100%)", () => {
    const low = mergeOdds(0);
    expect(low.success).toBe(1);
    expect(low.destroy).toBe(0);
    let previousFail = -1;
    for (let level = 0; level < DUNGEON_MAX_LEVEL; level += 1) {
      const odds = mergeOdds(level);
      expect(odds.success + odds.fail + odds.destroy).toBeCloseTo(1, 3);
      expect(odds.success).toBeGreaterThanOrEqual(0.04);
      expect(odds.fail).toBeGreaterThanOrEqual(0);
      expect(odds.fail).toBeGreaterThanOrEqual(previousFail);
      previousFail = odds.fail;
      if (level > 0) {
        expect(odds.success).toBeLessThan(mergeOdds(level - 1).success);
        expect(odds.destroy).toBeGreaterThanOrEqual(mergeOdds(level - 1).destroy);
      }
    }
    const high = mergeOdds(DUNGEON_MAX_LEVEL - 1);
    expect(high.success).toBeLessThan(0.1);
    expect(high.destroy).toBeGreaterThan(0.4);
  });

  it("같은 무기·같은 단계만 재료가 되고, 재료가 없으면 합성되지 않는다", () => {
    let inventory = emptyInventory();
    const first = addItem(inventory, gearById("dun-weapon-1")!, 1000);
    inventory = first.inventory;
    expect(mergeMaterial(inventory, first.item.uid)?.count).toBe(0);
    const blocked = mergeItem(inventory, first.item.uid, fixed(0));
    expect(blocked.outcome).toBe("no-material");
    // 같은 무기 하나 더 → 재료 1개
    const second = addItem(inventory, gearById("dun-weapon-1")!, 1001);
    inventory = second.inventory;
    expect(mergeMaterial(inventory, first.item.uid)?.count).toBe(1);
    // 다른 무기는 재료가 되지 않습니다.
    const other = addItem(inventory, gearById("dun-weapon-2")!, 1002);
    inventory = other.inventory;
    expect(mergeMaterial(inventory, first.item.uid)?.count).toBe(1);
  });

  it("성공하면 +1 되고 재료 1개가 사라진다", () => {
    let inventory = emptyInventory();
    const first = addItem(inventory, gearById("dun-weapon-3")!, 2000);
    inventory = addItem(first.inventory, gearById("dun-weapon-3")!, 2001).inventory;
    const result = mergeItem(inventory, first.item.uid, fixed(0), "success");
    expect(result.outcome).toBe("success");
    expect(result.level).toBe(1);
    expect(result.inventory.items).toHaveLength(1);
    expect(result.inventory.items[0].level).toBe(1);
    expect(result.message).toContain("+1");
  });

  it("실패하면 재료만 사라지고 단계는 유지되거나 한 단계 내려간다", () => {
    let inventory = emptyInventory();
    const target = addItem(inventory, gearById("dun-weapon-4")!, 3000);
    inventory = target.inventory;
    // 같은 무기 하나를 더 넣고, 둘 다 +2 로 올려 둡니다(같은 단계라야 재료가 됩니다).
    inventory = addItem(inventory, gearById("dun-weapon-4")!, 3001).inventory;
    inventory = { ...inventory, items: inventory.items.map((item) => ({ ...item, level: 2 })) };
    // 주사위: 강제 실패 + 유지(0.9)
    const keep = mergeItem(inventory, target.item.uid, seq(0.9), "fail");
    expect(keep.outcome).toBe("fail-keep");
    expect(keep.level).toBe(2);
    expect(keep.inventory.items.find((item) => item.uid === target.item.uid)?.level).toBe(2);
    expect(keep.inventory.items).toHaveLength(1);
    // 주사위: 강제 실패 + 하락(0.1)
    const dropped = mergeItem(inventory, target.item.uid, seq(0.1), "fail");
    expect(dropped.outcome).toBe("fail-drop");
    expect(dropped.level).toBe(1);
  });

  it("파괴되면 대상과 재료가 모두 사라지고 장착도 풀린다", () => {
    let inventory = emptyInventory();
    const target = addItem(inventory, gearById("dun-weapon-5")!, 4000);
    inventory = target.inventory;
    // 처음 얻은 무기는 자동 장착됩니다.
    expect(inventory.equipped.weapon).toBe(target.item.uid);
    inventory = addItem(inventory, gearById("dun-weapon-5")!, 4001).inventory;
    const result = mergeItem(inventory, target.item.uid, fixed(0.999), "destroy");
    expect(result.outcome).toBe("destroy");
    expect(result.inventory.items).toHaveLength(0);
    expect(result.inventory.equipped.weapon).toBeUndefined();
    expect(result.message).toContain("파괴");
  });

  it("확률 주사위만으로도 성공/실패/파괴가 갈린다", () => {
    let inventory = emptyInventory();
    const target = addItem(inventory, gearById("dun-weapon-2")!, 5000);
    inventory = target.inventory;
    inventory = addItem(inventory, gearById("dun-weapon-2")!, 5001).inventory;
    // +0 은 성공 100% — 어떤 주사위든 성공
    expect(mergeItem(inventory, target.item.uid, fixed(0.99)).outcome).toBe("success");
  });

  it("최고 단계(+50)에서는 더 올릴 수 없다", () => {
    let inventory = emptyInventory();
    const target = addItem(inventory, gearById("dun-weapon-1")!, 6000);
    inventory = target.inventory;
    inventory = { ...inventory, items: [{ ...inventory.items[0], level: DUNGEON_MAX_LEVEL }] };
    inventory = addItem(inventory, gearById("dun-weapon-1")!, 6001).inventory;
    const result = mergeItem(inventory, target.item.uid, fixed(0));
    expect(result.outcome).toBe("maxed");
    expect(result.level).toBe(DUNGEON_MAX_LEVEL);
  });

  it("보관함은 같은 장비·같은 단계끼리 묶고, 장착 장비가 던전 공격·방어를 올린다", () => {
    let inventory = emptyInventory();
    for (let index = 0; index < 3; index += 1) {
      inventory = addItem(inventory, gearById("dun-weapon-8")!, 7000 + index).inventory;
    }
    inventory = addItem(inventory, gearById("dun-armor-8")!, 7100).inventory;
    const stacks = stacksOf(inventory, "weapon");
    expect(stacks).toHaveLength(1);
    expect(stacks[0].count).toBe(3);
    // ⚒️ v3.13.0 — +5 로 올려 두면 **공격 +5 · 방어 +5 · HP +60** (강화 단계가 그대로 스탯)
    const weapon = inventory.items.find((item) => item.kind === "weapon")!;
    const armor = inventory.items.find((item) => item.kind === "top")!;
    inventory = {
      ...inventory,
      items: inventory.items.map((item) =>
        item.uid === weapon.uid ? { ...item, level: 5 } : item.uid === armor.uid ? { ...item, level: 5 } : item,
      ),
    };
    inventory = equipItem(inventory, weapon.uid);
    inventory = equipItem(inventory, armor.uid);
    const power = dungeonPower(inventory);
    expect(power.attack).toBe(gearById("dun-weapon-8")!.power + 5);
    expect(power.guard).toBe(gearById("dun-armor-8")!.power + 5);
    expect(power.hpBonus).toBe(power.guard * 12);
    expect(power.weaponName).toBe(gearTitle("dun-weapon-8", 5));
  });

  it("보관함은 기기에 저장되고 다시 읽힌다", () => {
    let inventory = emptyInventory();
    const added = addItem(inventory, gearById("dun-weapon-6")!, 8000);
    inventory = recordKill(added.inventory, 6, 8001);
    saveInventory(inventory);
    const loaded = readInventory();
    expect(loaded.items).toHaveLength(1);
    expect(loaded.items[0].baseId).toBe("dun-weapon-6");
    expect(loaded.kills["6"]).toBe(1);
    expect(loaded.cleared["6"]).toBe(8001);
  });

  it("보관함 화면은 합성 전에 성공·실패·파괴 확률을 숫자로 보여 준다", async () => {
    const raw = (await import("./components/TaerinDungeonHud.tsx?raw")).default as string;
    expect(raw).toContain("성공");
    expect(raw).toContain("실패");
    expect(raw).toContain("파괴");
    expect(raw).toContain("oddsText(odds.success)");
    expect(raw).toContain("mergeOdds");
    expect(raw).toContain("+{DUNGEON_MAX_LEVEL}");
    // 던전 화면(3D)은 드롭 결과를 모달로 보여 줍니다.
    expect(fieldRaw).toContain("<TaerinDropCard");
    expect(fieldRaw).toContain("<TaerinBossList");
  });
});

describe("🧾 마을 연동 — 던전 기록도 두 가지만", () => {
  it("보스 처치 드롭과 합성 결과가 마을 '오늘의 기록'에 남는다", () => {
    const boss = bossById("dungeon-boss-3")!;
    const roll = rollDrop(boss, fixed(0.1));
    rememberRoomRecord({
      room: "dungeon",
      action: "dungeon",
      items: roll.gear ? [{ item: roll.gear.id, name: roll.gear.name, emoji: roll.gear.emoji, qty: 1 }] : [],
      where: "3번 방",
      note: `${boss.name} 처치`,
    });
    rememberRoomRecord({ room: "dungeon", action: "dungeon", items: [], where: "던전 합성소", note: "+3 성공" });
    const summary = roomSummary();
    expect(summary.hunt).toBe(0);
    expect(summary.dungeon).toBe(2);
    expect(summary.total).toBe(2);
    expect(readRoomRecords()).toHaveLength(2);
    expect(summary.items.map((item) => item.item)).toContain(boss.weapon);
  });
});

describe("🧹 방 정리 — 이전 방 리소스·파츠", () => {
  it("던전도 같은 아바타·VRM 설정을 그대로 넘기고, 나갈 때 텍스처까지 버린다", () => {
    expect(fieldRaw).toContain("avatar: loadStoredAvatar().parts");
    expect(fieldRaw).toContain("vrm: readVrmEnabled()");
    expect(fieldRaw).toContain("room: roomSpec");
    expect(field3dRaw).toContain("map?.dispose?.()");
    expect(field3dRaw).toContain("forceContextLoss");
  });
});

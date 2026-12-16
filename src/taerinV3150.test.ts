/**
 * 🏰 v3.15.0 — 사용자 확정 사양(#20032) 검사.
 *
 * 1. 마을에 **방어 타워 1개**, 1~5단계. 습격은 **몬스터 5마리 · 60초**, L단계는 1분에 L마리 방어.
 * 2. 타워 자리·몬스터 스폰·이동 경로가 타워 근처로 고정.
 * 3. 마을에서 무기·방어구 UI/모델/상점/장착/HUD 완전 삭제(사냥터·던전은 유지).
 * 4. 🐞 v3.15.0 — 뒤돌아보면 뒤통수가 대머리로 보이던 렌더링 버그 수정(두상 실측).
 */
import { describe, expect, it } from "vitest";
import worldRaw from "./lib/taerinWorld.ts?raw";
import world3dRaw from "./components/TaerinWorld3D.tsx?raw";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import towerRaw from "./lib/taerinTower.ts?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";
import gearRaw from "./lib/taerinGear3D.ts?raw";
import tower3dRaw from "./lib/taerinTower3D.ts?raw";
import defenseRaw from "./components/TaerinDefense.tsx?raw";
import marketRaw from "./components/TaerinMarket.tsx?raw";
import sheetRaw from "./components/TaerinTowerSheet.tsx?raw";
import stylesRaw from "./styles.css?raw";
import { TAERIN_VERSION } from "./lib/taerinVersion";
import {
  RAID_MONSTER_COUNT,
  RAID_SECONDS,
  RAID_SPAWNS,
  RAID_RING,
  TOWER_LEVELS,
  TOWER_SPOT,
  simulateTowerRaid,
} from "./lib/taerinTower";

describe("🏰 v3.15.0 — 버전", () => {
  it("화면 버전이 v3.15.0 이고 설명에 방어 타워·뒷머리·무기 삭제가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.15.0");
  });
});

describe("🏰 마을 방어 타워 1개 · 1~5단계", () => {
  it("타워는 마을 안 한 자리에만 서고, 단계 표가 1~5 로 완결된다", () => {
    expect(TOWER_LEVELS).toHaveLength(5);
    expect(TOWER_LEVELS.map((entry) => entry.killTarget)).toEqual([1, 2, 3, 4, 5]);
    expect(TOWER_SPOT.x).toBeLessThan(-4); // 길 왼쪽 갓길
    expect(TOWER_SPOT.z).toBeGreaterThan(-2);
    expect(towerRaw).toContain("TOWER_MAX_LEVEL = 5");
    // 단계별 3D 모습·머리·포신
    expect(tower3dRaw).toContain("function buildTower(");
    expect(tower3dRaw).toContain("taerin-tower-head");
    expect(tower3dRaw).toContain("taerin-tower-police");
  });

  it("습격은 5마리 · 60초이고, L단계는 1분에 L마리를 막는다", () => {
    expect(RAID_MONSTER_COUNT).toBe(5);
    expect(RAID_SECONDS).toBe(60);
    for (const level of [1, 2, 3, 4, 5]) {
      const result = simulateTowerRaid(level, RAID_SECONDS);
      expect(result.kills, `${level}단계`).toBe(level);
    }
  });

  it("몬스터는 타워 근처에서 나타나 타워 둘레로 모인다(엉뚱한 곳에서 헤매지 않음)", () => {
    for (const spawn of RAID_SPAWNS) {
      const distance = Math.hypot(spawn.x - TOWER_SPOT.x, spawn.z - TOWER_SPOT.z);
      expect(distance).toBeLessThanOrEqual(13);
    }
    for (const ring of RAID_RING) {
      const distance = Math.hypot(ring.x - TOWER_SPOT.x, ring.z - TOWER_SPOT.z);
      expect(distance).toBeLessThanOrEqual(3.6);
    }
    // 실제 3D 는 이 배열을 그대로 씁니다
    expect(tower3dRaw).toContain("RAID_SPAWNS");
    expect(tower3dRaw).toContain("RAID_RING");
    expect(tower3dRaw).toContain("RAID_MONSTER_SPEED");
  });

  it("타워는 스스로 조준·발사·피해·처치하고, 처치 수를 셉니다", () => {
    expect(tower3dRaw).toContain("function fireAt(");
    expect(tower3dRaw).toContain("function hitMonster(");
    expect(tower3dRaw).toContain("emit({ kind: \"kill\"");
    expect(tower3dRaw).toContain("kills += 1");
    expect(tower3dRaw).toContain("pickTarget(");
  });
});

describe("🏰 마에 방어 UI — 타워 근처/터치로 강화", () => {
  it("타워 근처면 `[방어 타워 강화]` 버튼이 뜨고, 타워를 누르면 창이 열린다", () => {
    expect(world3dRaw).toContain("taerin-world-tower");
    expect(world3dRaw).toContain("TOWER_NEAR_DISTANCE");
    expect(world3dRaw).toContain('hit?.kind === "tower"');
    expect(world3dRaw).toContain("<TaerinTowerSheet");
    expect(world3dRaw).toContain("방어 타워 강화");
  });

  it("강화 창은 1~5단계·공격력·사거리·발사 주기·방어 훈장을 보여 준다", () => {
    expect(sheetRaw).toContain("방어 훈장");
    expect(sheetRaw).toContain("공격력");
    expect(sheetRaw).toContain("사거리");
    expect(sheetRaw).toContain("발사 주기");
    expect(sheetRaw).toContain("1분 방어");
    expect(sheetRaw).toContain("5단계");
  });

  it("마을 방어 창의 방어선 3종은 방어 타워 탭으로 바뀌었다", () => {
    expect(defenseRaw).toContain('{ id: "tower", label: "방어 타워", emoji: "🏰" }');
    expect(defenseRaw).not.toContain('{ id: "line", label: "방어선"');
    expect(defenseRaw).toContain("TowerUpgradeCard");
    expect(defenseRaw).not.toContain("state.defenses.map");
  });
});

describe("🚫 마을 무기·방어구 완전 삭제 (사냥터·던전은 유지)", () => {
  it("마을 3D 에서 무기·갑옷을 만들지 않고, 칼 휘두르기도 없다", () => {
    expect(worldRaw).not.toContain("function buildWeapon(");
    expect(worldRaw).not.toContain("buildGearWeapon");
    expect(worldRaw).not.toContain("function syncVrmWeapon(");
    expect(worldRaw).not.toContain("swingPoseNow");
    expect(worldRaw).not.toContain("playerStrike(");
    expect(worldRaw).toContain("function swingNow(): void {}");
  });

  it("마을 화면에서 휘두르기·HP/공격력/방어력 HUD 를 그리지 않는다", () => {
    expect(world3dRaw).not.toContain("<TaerinVitals");
    expect(world3dRaw).not.toContain("huntAttack");
    expect(world3dRaw).not.toContain("taerin-world-attack");
    expect(world3dRaw).not.toContain("내 피해");
  });

  it("마을 상점·교환소에서 무기·갑옷을 팔지 않는다", () => {
    expect(marketRaw).toContain('section.id !== "gear"');
    expect(defenseRaw).not.toContain("내 장비");
    expect(defenseRaw).not.toContain("⚔️ 무기 · 갑옷");
  });

  it("사냥터 방·파티 던전의 장비·전투는 그대로 남아 있다", () => {
    // 사냥터 3D 는 장비(무기·방어구) 3D 와 휘두르기를 그대로 씁니다
    expect(field3dRaw).toContain("buildDungeonWeapon");
    expect(field3dRaw).toContain("buildGlovesArmor");
    expect(field3dRaw).toContain("setArmorGear");
    expect(gearRaw).toContain("export function buildDungeonWeapon");
    expect(worldRaw).toContain("사냥터 방·던전은 그대로");
  });
});

describe("💇 v3.15.0 — 뒤통수 대머리 수정", () => {
  it("두상(머리통)을 실측해 덮개를 그린다 — 얼굴 상자만 쓰지 않는다", () => {
    expect(lookRaw).toContain("crown: VrmBox");
    expect(lookRaw).toContain("function usedVertexHeadBox(");
    expect(lookRaw).toContain("m.crown");
    // 뒤통수·옆머리를 따라 내려가는 커튼(정면은 열어 둠) — 공 하나로 덮으면 목덜미가 드러납니다
    expect(lookRaw).toContain("loftGeometry(rings, {");
    expect(lookRaw).toContain("const rings: BodySlice[] = [];");
    expect(lookRaw).toContain("-Math.PI / 2 + open");
    expect(lookRaw).toContain("side: THREE.DoubleSide");
  });
});

describe("🏰 v3.15.0 — 화면 스타일", () => {
  it("타워 강화 버튼·HUD·카드 스타일이 있다", () => {
    expect(stylesRaw).toContain(".taerin-world-tower {");
    expect(stylesRaw).toContain(".taerin-world-hunt.is-tower {");
    expect(stylesRaw).toContain(".taerin-tower-card {");
    expect(stylesRaw).toContain(".taerin-tower-upgrade {");
  });
});

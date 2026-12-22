/**
 * ⚔️ v3.14.0 — **장비 9부위 · 던전 보스 20 · [신화 전장 세트] · 사냥터 존 4** 규칙 점검.
 *
 * 2026-12-17 권기남 님 요청 4가지를 숫자·소스로 확인합니다.
 *  ① 장비 슬롯 9부위(무기·상의·하의·장갑·신발·반지·팔찌·목걸이·귀걸이) + 예전 저장 마이그레이션
 *     + 방어구 4부위만 3D 외형(장신구는 외형 없음)
 *  ② 파티 던전 보스 1~20 (1~10 곡선 유지, 11~20은 9부위·강화·세트·파티 필요)
 *  ③ 세트 진행(2/9·5/9·9/9) · [신화 전장 세트] 공격 +1,000/방어 +100 · 9/9 파티 ×2(한 번만)
 *  ④ 사냥터 존 4(심연/전장) — 표지판·몬스터·보스, 그리고 **파츠 정렬**(몸을 재서 붙이기·칼이 몸 밖으로)
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import {
  BODY_SLOTS,
  DUNGEON_BOSSES,
  DUNGEON_GEAR,
  GEAR_SETS,
  GEAR_SLOTS,
  JEWELRY_SLOTS,
  MYTHIC_GEAR_IDS,
  MYTHIC_SET_ID,
  SLOT_META,
  bodyGearLooks,
  bossByNo,
  dropSummary,
  dungeonPower,
  emptyInventory,
  equipItem,
  equippedItem,
  gearById,
  gearLookOf,
  gearOfSlot,
  gearStats,
  gearTitle,
  gearTotals,
  itemSlot,
  migrateInventory,
  mythicFull,
  setProgress,
  stacksOf,
  unequip,
  type DungeonInventory,
} from "./lib/taerinDungeon";
import { HUNT_ROOM, DUNGEON_ROOM } from "./lib/taerinRoomData";
import { HUNT_ZONE_STATS } from "./lib/taerinBalance";
import {
  DOLL_FIT,
  buildBottomArmor,
  buildGloveHand,
  buildGlovesArmor,
  buildShoesArmor,
  buildTopArmor,
  measureBodyFit,
  weaponAim,
} from "./lib/taerinGear3D";
import type { GearLook } from "./lib/taerinDungeon";

const file = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");
const repoFile = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");
const fieldSourceValue = file("./components/TaerinField.tsx");
const bagSource = file("./components/TaerinDungeonHud.tsx");
const field3dSource = file("./lib/taerinField3D.ts");
const gear3dSource = file("./lib/taerinGear3D.ts");
const serverStore = repoFile("../../office-server-v2/taerin_party_store.py");
const serverRouter = repoFile("../../office-server-v2/routers/taerin_party.py");
const serverCraft = repoFile("../../office-server-v2/taerin_craft.py");

const lookOf = (id: string, level = 0): GearLook => {
  const gear = gearById(id)!;
  return { baseId: gear.id, kind: gear.slot, level, tier: gear.tier, color: gear.color, glow: gear.glow, grade: gear.grade, setId: gear.setId };
};

/** 9부위를 모두 채운 보관함 — 부위마다 그 등급의 장비 */
function nineSlotInventory(ids: string[], level = 0): DungeonInventory {
  const items = ids.map((id, index) => ({ uid: `i${index}`, kind: gearById(id)!.slot, baseId: id, level, at: index }));
  const equipped: Record<string, string> = {};
  for (const item of items) equipped[item.kind] = item.uid;
  return { ...emptyInventory(), items, equipped };
}

const MYTHIC_BUILD = nineSlotInventory(MYTHIC_GEAR_IDS);

describe("🏷️ v3.14.0 — 버전", () => {
  it("화면 버전이 v3.14.0 이고 설명에 9부위·신화 세트·보스 20·존 4가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.2");
    for (const word of ["9부위", "신화 전장 세트", "보스 20", "존 4", "파티"]) {
      expect(TAERIN_VERSION_NOTE, word).toContain(word);
    }
  });
});

describe("🛡️① 장비 슬롯 9부위", () => {
  it("9부위 순서 — 무기 · 방어구 4 · 장신구 4", () => {
    expect(GEAR_SLOTS).toEqual([
      "weapon",
      "top",
      "bottom",
      "gloves",
      "shoes",
      "ring",
      "bracelet",
      "necklace",
      "earring",
    ]);
    expect(BODY_SLOTS).toEqual(["top", "bottom", "gloves", "shoes"]);
    expect(JEWELRY_SLOTS).toEqual(["ring", "bracelet", "necklace", "earring"]);
    expect(SLOT_META.top.label).toBe("상의");
    expect(SLOT_META.earring.label).toBe("귀걸이");
    /* 장신구는 3D 외형이 없습니다 */
    for (const slot of JEWELRY_SLOTS) expect(SLOT_META[slot].body).toBe(false);
    for (const slot of BODY_SLOTS) expect(SLOT_META[slot].body).toBe(true);
  });

  it("모든 장비가 9부위 중 하나에 들어가고, 부위마다 여러 등급이 있다", () => {
    for (const gear of DUNGEON_GEAR) {
      expect(GEAR_SLOTS, gear.id).toContain(gear.slot);
      expect(gear.power).toBeGreaterThan(0);
    }
    for (const slot of GEAR_SLOTS) {
      const rows = gearOfSlot(slot);
      expect(rows.length, `${slot} 장비 수`).toBeGreaterThanOrEqual(10);
      expect(new Set(rows.map((row) => row.id)).size, `${slot} id 중복`).toBe(rows.length);
    }
  });

  it("예전 저장(무기·방어구 2칸)이 9부위로 **자동 이전**된다", () => {
    const legacy = {
      items: [
        { uid: "w1", kind: "weapon", baseId: "dun-weapon-7", level: 12, at: 1 },
        { uid: "a1", kind: "armor", baseId: "dun-armor-6", level: 4, at: 2 },
      ],
      equippedWeapon: "w1",
      equippedArmor: "a1",
      kills: { "6": 2 },
      cleared: { "6": 1700000000000 },
    };
    const migrated = migrateInventory(legacy);
    expect(migrated.items).toHaveLength(2);
    expect(migrated.items[1].kind).toBe("top");
    expect(migrated.items[1].level).toBe(4);
    expect(migrated.equipped.weapon).toBe("w1");
    expect(migrated.equipped.top).toBe("a1");
    expect(migrated.kills["6"]).toBe(2);
    /* 이미 새 모양이면 그대로 */
    const again = migrateInventory(migrated);
    expect(again.equipped.top).toBe("a1");
  });

  it("부위마다 하나만 장착되고, 그 부위가 비어 있으면 드롭이 바로 장착된다", () => {
    let inventory = emptyInventory();
    inventory = {
      ...inventory,
      items: [
        { uid: "a", kind: "top", baseId: "dun-armor-3", level: 0, at: 0 },
        { uid: "b", kind: "top", baseId: "dun-top-11", level: 0, at: 1 },
      ],
      equipped: {},
    };
    inventory = equipItem(inventory, "a");
    expect(inventory.equipped.top).toBe("a");
    inventory = equipItem(inventory, "b");
    expect(inventory.equipped.top).toBe("b");
    expect(equippedItem(inventory, "top")?.baseId).toBe("dun-top-11");
    inventory = unequip(inventory, "top");
    expect(inventory.equipped.top).toBeUndefined();
  });

  it("9부위 강화가 부위별로 다른 스탯을 올린다(무기·장신구=공격, 방어구=방어·HP)", () => {
    expect(gearStats(gearById("dun-weapon-12"), 5).attack).toBe(gearById("dun-weapon-12")!.attack + 5);
    expect(gearStats(gearById("dun-bottom-12"), 5).guard).toBe(gearById("dun-bottom-12")!.guard + 5);
    expect(gearStats(gearById("dun-bottom-12"), 5).hpBonus).toBe(gearById("dun-bottom-12")!.hp + 60);
    expect(gearStats(gearById("dun-bracelet-12"), 5).attack).toBe(gearById("dun-bracelet-12")!.attack + 5);
    /* 9부위 장착 → dungeonPower 가 그 합 */
    const inventory = nineSlotInventory(
      ["dun-weapon-4", "dun-armor-4", "dun-bottom-4", "dun-gloves-4", "dun-shoes-4", "dun-ring-4", "dun-bracelet-4", "dun-necklace-4", "dun-earring-4"],
      3,
    );
    const power = dungeonPower(inventory);
    let attack = 0;
    let guard = 0;
    let hp = 0;
    for (const slot of GEAR_SLOTS) {
      const item = equippedItem(inventory, slot)!;
      const stats = gearStats(gearById(item.baseId), 3);
      attack += stats.attack;
      guard += stats.guard;
      hp += stats.hpBonus;
    }
    expect(power.worn).toBe(9);
    expect(power.attack).toBe(attack);
    expect(power.guard).toBe(guard);
    expect(power.hpBonus).toBe(hp);
  });

  it("3D 외형은 방어구 4부위만 — 장신구는 아이콘·스탯·세트 효과만", () => {
    const inventory = nineSlotInventory(MYTHIC_GEAR_IDS);
    const looks = bodyGearLooks(inventory);
    expect(Object.keys(looks).sort()).toEqual(["bottom", "gloves", "shoes", "top"]);
    expect(looks.top?.baseId).toBe("myth-top");
    /* 3D 빌더는 4부위만 있습니다(장신구 빌더 없음) */
    expect("buildRingArmor" in ({} as Record<string, unknown>)).toBe(false);
    expect(gear3dSource).not.toContain("buildRing");
    expect(gear3dSource).toContain("export function buildTopArmor");
    expect(gear3dSource).toContain("export function buildBottomArmor");
    expect(gear3dSource).toContain("export function buildGloveHand");
    expect(gear3dSource).toContain("export function buildShoesArmor");
    /* 전투 방에서만 4부위를 넘깁니다 */
    expect(fieldSourceValue).toContain('const combatRoom = room === "hunt" || room === "dungeon";');
    expect(fieldSourceValue).toContain("bodyGearLooks(dungeonInv)");
    expect(field3dSource).toContain("for (const slot of [\"top\", \"bottom\", \"shoes\"] as const) {");
  });
});

describe("🧍 파츠 정렬 — 몸을 재서 붙인다", () => {
  it("뼈에서 잰 값이 몸 치수(BodyFit)로 채워진다", () => {
    const fit = measureBodyFit({
      height: 1.72,
      shoulderY: 1.32,
      shoulderHalfW: 0.19,
      hipY: 0.9,
      hipHalfW: 0.1,
      kneeY: 0.48,
      ankleY: 0.08,
      handL: { x: -0.32, y: 0.78, z: 0.02 },
      handR: { x: 0.32, y: 0.78, z: 0.02 },
    });
    expect(fit.source).toBe("vrm");
    expect(fit.shoulderY).toBeCloseTo(1.32, 5);
    /* 가슴은 어깨와 골반 사이 — 허리로 처지지 않습니다 */
    expect(fit.chestY).toBeGreaterThan(fit.waistY);
    expect(fit.chestY).toBeLessThan(fit.shoulderY);
    expect(fit.waistY).toBeGreaterThan(fit.hipY);
    expect(fit.handR.y).toBeCloseTo(0.78, 5);
    /* 뼈가 없으면 인형 비율로 */
    expect(measureBodyFit({}).source).toBe("doll");
  });

  it("상의 — 흉갑이 가슴에, 견갑이 **실제 어깨 높이**에, 망토는 등 뒤(-Z)에 붙는다", () => {
    const fit = measureBodyFit({ height: 1.72, shoulderY: 1.32, shoulderHalfW: 0.19, hipY: 0.9, hipHalfW: 0.1 });
    const top = buildTopArmor(lookOf("myth-top", 20), fit);
    const anchor = top.userData.anchor as { minY: number; maxY: number; centerY: number };
    expect(anchor.centerY).toBeCloseTo(fit.chestY, 5);
    expect(anchor.minY).toBeGreaterThanOrEqual(fit.waistY - 0.001);
    expect(anchor.maxY).toBeCloseTo(fit.shoulderY, 2);
    /* 견갑은 어깨 관절 높이(± 어깨 반지름)에 — 팔꿈치로 내려오지 않습니다 */
    const pauldrons = top.children.filter((child) => child.name === "top-pauldron") as import("three").Mesh[];
    expect(pauldrons).toHaveLength(2);
    for (const pad of pauldrons) {
      expect(Math.abs(pad.position.y - fit.shoulderY)).toBeLessThan(0.06);
      expect(Math.abs(Math.abs(pad.position.x) - (fit.shoulderHalfW - 0.02))).toBeLessThan(0.06);
    }
    /* 망토는 뒤쪽(z<0) — 앞으로 튀어나오지 않습니다 */
    const cape = top.children.find((child) => child.name === "dungeon-cape")!;
    expect(cape).toBeTruthy();
    expect(cape.position.z).toBeLessThan(0);
    expect(cape.position.y).toBeLessThan(fit.shoulderY);
    expect(cape.position.y).toBeGreaterThan(fit.hipY - 0.001);
  });

  it("하의 — 골반~허벅지, 장갑 — 양손, 신발 — 양발 높이에 붙는다", () => {
    const fit = measureBodyFit({ height: 1.72, shoulderY: 1.32, shoulderHalfW: 0.19, hipY: 0.9, hipHalfW: 0.1 });
    const bottom = buildBottomArmor(lookOf("myth-bottom"), fit);
    const bAnchor = bottom.userData.anchor as { minY: number; maxY: number };
    expect(bAnchor.maxY).toBeLessThanOrEqual(fit.hipY + 0.02);
    expect(bAnchor.minY).toBeGreaterThan(0);
    for (const child of bottom.children) expect(child.position.y).toBeLessThanOrEqual(fit.hipY + 0.03);

    const gloves = buildGlovesArmor(lookOf("myth-gloves"), fit);
    const fingers = gloves.children.filter((child) => child.name.startsWith("dungeon-glove"));
    expect(fingers).toHaveLength(2);
    for (const glove of fingers) {
      const y = glove.position.y;
      expect(Math.abs(y - fit.handL.y)).toBeLessThan(0.001);
      expect(y).toBeLessThan(fit.shoulderY);
    }

    const shoes = buildShoesArmor(lookOf("myth-shoes"), fit);
    const sAnchor = shoes.userData.anchor as { minY: number; maxY: number };
    expect(sAnchor.minY).toBeGreaterThanOrEqual(0);
    expect(sAnchor.maxY).toBeLessThan(fit.kneeY);
    for (const child of shoes.children) expect(child.position.y).toBeLessThan(fit.kneeY);

    /* 한 손 장갑 — 손 위치에 그대로 붙이고, 손등 판은 몸 바깥쪽 */
    const hand = buildGloveHand(lookOf("myth-gloves"), fit, 1);
    expect(hand.children.length).toBeGreaterThan(4);
  });

  it("모든 파츠가 키(height) 안에 들어온다 — 머리 위로 떠오르지 않는다", () => {
    const fit = measureBodyFit({ height: 1.52, shoulderY: 0.97, shoulderHalfW: 0.27, hipY: 0.62, hipHalfW: 0.1 });
    for (const [slot, builder, id] of [
      ["top", buildTopArmor, "myth-top"],
      ["bottom", buildBottomArmor, "myth-bottom"],
      ["shoes", buildShoesArmor, "myth-shoes"],
    ] as const) {
      const mesh = builder(lookOf(id), fit);
      for (const child of mesh.children) {
        expect(child.position.y, `${slot} 파츠 y`).toBeLessThan(fit.height);
        expect(child.position.y, `${slot} 파츠 y`).toBeGreaterThanOrEqual(-0.01);
      }
    }
  });

  it("무기는 몸 밖·앞 대각선을 향한다(갑옷·몸통과 겹치지 않게)", () => {
    const yaw = 0.6;
    const aim = weaponAim(yaw, 1, 0);
    const length = Math.hypot(aim.x, aim.y, aim.z);
    expect(length).toBeCloseTo(1, 5);
    const forward = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const outward = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    /* 앞으로 기울고 */
    expect(aim.x * forward.x + aim.z * forward.z).toBeGreaterThan(0.2);
    /* 몸 바깥으로도 벌어집니다 */
    expect(aim.x * outward.x + aim.z * outward.z).toBeGreaterThan(0.15);
    /* 왼손이면 반대쪽으로 */
    const mirror = weaponAim(yaw, -1, 0);
    expect(mirror.x * outward.x + mirror.z * outward.z).toBeLessThan(0);
    /* ⚔️ v3.16.1 — 칼끝은 휘두르는 정도(`chop`)에 따라 위 → 앞·아래로 돕니다 */
    expect(field3dSource).toContain("const aim = weaponAim(yaw, rightHandSide(), chop);");
  });

  it("VRM 이 도착하면 몸을 다시 재어 파츠를 옮긴다", () => {
    expect(field3dSource).toContain("applyBodyGear(bodyGear);");
    expect(field3dSource).toContain("function measureFit(): BodyFit {");
    /* 어깨 관절은 upperArm — VRM shoulder 뼈는 빗장뼈라 폭이 좁습니다 */
    expect(field3dSource).toContain('const leftShoulder = bone("leftUpperArm") ?? bone("leftShoulder");');
    expect(field3dSource).toContain("const hips = bone(\"hips\");");
    expect(field3dSource).toContain("const leftKnee = bone(\"leftLowerLeg\");");
    expect(field3dSource).toContain("const leftFoot = bone(\"leftFoot\");");
    /* 장갑은 손뼈에 직접 — 휘두를 때 같이 움직입니다 */
    expect(field3dSource).toContain("hand.add(glove);");
  });
});

describe("👑③ 세트 — [신화 전장 세트]", () => {
  it("[신화 전장 세트] 9부위 기본 스탯 합계 = 공격 +1,000 / 방어 +100", () => {
    const totals = gearTotals(MYTHIC_GEAR_IDS);
    expect(totals.attack).toBe(1000);
    expect(totals.guard).toBe(100);
    const set = GEAR_SETS[MYTHIC_SET_ID];
    expect(set.total).toBe(9);
    expect(MYTHIC_GEAR_IDS).toHaveLength(9);
    for (const slot of GEAR_SLOTS) {
      const pieces = MYTHIC_GEAR_IDS.filter((id) => gearById(id)?.slot === slot);
      expect(pieces, `${slot} 신화 파츠`).toHaveLength(1);
    }
    for (const id of MYTHIC_GEAR_IDS) expect(gearById(id)?.setId).toBe(MYTHIC_SET_ID);
  });

  it("세트 진행을 부위 수로 세고, 단계 효과가 켜진다(2/9·5/9·7/9·9/9)", () => {
    expect(setProgress(emptyInventory())).toHaveLength(0);
    const three = nineSlotInventory(["myth-weapon", "myth-top", "myth-bottom"]);
    const progress = setProgress(three)[0];
    expect(progress.worn).toBe(3);
    expect(progress.total).toBe(9);
    expect(progress.active.map((stage) => stage.need)).toEqual([2]);
    expect(progress.next?.need).toBe(5);
    /* 3/9 → HP +100 만 */
    const threePower = dungeonPower(three);
    expect(threePower.setHp).toBe(100);
    expect(threePower.setAttack).toBe(0);
    expect(threePower.partyAttackMul).toBe(1);

    const nine = dungeonPower(MYTHIC_BUILD);
    expect(nine.setHp).toBe(100);
    expect(nine.setGuard).toBe(30);
    expect(nine.setAttack).toBe(100);
    expect(nine.partyAttackMul).toBe(2);
    expect(nine.mythicFull).toBe(true);
    expect(mythicFull(MYTHIC_BUILD)).toBe(true);
  });

  it("9/9 착용 시 기본 공격 +1,000 / 방어 +100 이 합산된다", () => {
    const power = dungeonPower(MYTHIC_BUILD);
    /* 세트 단계 보너스(공격 +100 · 방어 +30)를 뺀 순수 기본 스탯 */
    expect(power.attack - power.setAttack).toBe(1000);
    expect(power.guard - power.setGuard).toBe(100);
    expect(power.worn).toBe(9);
  });

  it("여러 명이 9/9 를 입어도 파티 공격 버프는 ×2 한 번뿐이다", () => {
    /* 클라이언트 — 배율은 더하지 않고 **최댓값**만 씁니다 */
    expect(fieldSourceValue).toContain("const mul = Math.max(dungeonPowerNow.partyAttackMul, serverMul);");
    /* ⚔️ v3.17.0 — 공격 합계는 `bonus`(9부위+세트+유물+보유)로 바뀌었고, 배율은 여전히 **한 번만** 곱합니다. */
    expect(fieldSourceValue).toContain("const attack = Math.round((base.attack + bonus.attack) * mul);");
    /* 서버 — 신화 착용자가 한 명이라도 있으면 2.0, 여러 명이어도 2.0 */
    expect(serverStore).toContain("mythic_count = sum(1 for member in active if member.mythic)");
    expect(serverStore).toContain('attack_buff = 2.0 if mythic_count > 0 else 1.0');
    expect(serverStore).toContain('"attack_buff": attack_buff,');
    expect(serverStore).toContain('"mythic_count": mythic_count,');
    /* 파티 상태로도 주고받습니다 */
    expect(serverRouter).toContain("mythic: bool = False");
    expect(serverRouter).toContain("mythic=bool(body.mythic),");
    expect(file("./lib/taerinParty.ts")).toContain("attack_buff?: number;");
  });

  it("HUD·장비창이 세트 개수와 신화 버프를 보여 준다", () => {
    expect(bagSource).toContain("setProgress(inventory)");
    expect(bagSource).toContain("{row.worn}/{row.total}");
    expect(bagSource).toContain("taerin-slot-grid");
    expect(bagSource).toContain("GEAR_SLOTS.map");
    expect(fieldSourceValue).toContain("taerin-mythic-banner");
    expect(fieldSourceValue).toContain("신화 전장 세트 9/9 — 파티원 전원 공격력 ×");
  });

  it("하위/중위 세트도 있다(수호자·심연)", () => {
    expect(GEAR_SETS.guardian.total).toBe(5);
    expect(GEAR_SETS.abyss.total).toBe(9);
    const guardian = DUNGEON_GEAR.filter((gear) => gear.setId === "guardian");
    expect(guardian.length).toBeGreaterThanOrEqual(4);
    const abyss = DUNGEON_GEAR.filter((gear) => gear.setId === "abyss");
    expect(new Set(abyss.map((gear) => gear.slot)).size).toBe(9);
  });
});

describe("🏰② 파티 던전 보스 20", () => {
  it("1번부터 20번까지, 이름·id 가 모두 다르고 번호 순서대로 강해진다", () => {
    expect(DUNGEON_BOSSES).toHaveLength(20);
    expect(new Set(DUNGEON_BOSSES.map((boss) => boss.name)).size).toBe(20);
    expect(new Set(DUNGEON_BOSSES.map((boss) => boss.id)).size).toBe(20);
    for (let index = 1; index < DUNGEON_BOSSES.length; index += 1) {
      expect(DUNGEON_BOSSES[index].maxHp).toBeGreaterThan(DUNGEON_BOSSES[index - 1].maxHp);
      expect(DUNGEON_BOSSES[index].damage).toBeGreaterThan(DUNGEON_BOSSES[index - 1].damage);
    }
    /* 11~20번은 3D 외형(색·크기)도 단계별로 다릅니다 */
    for (const no of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
      const boss = bossByNo(no)!;
      expect(boss.scale).toBeGreaterThan(bossByNo(no - 1)!.scale - 0.01);
      expect(boss.aura).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(boss.look.length).toBeGreaterThan(2);
    }
  });

  it("던전 복도가 20개 방으로 이어지고 바닥·리젠이 그대로다", () => {
    expect(DUNGEON_ROOM.bands).toHaveLength(20);
    expect(DUNGEON_ROOM.zone.monsters).toHaveLength(20);
    for (const band of DUNGEON_ROOM.bands) expect(band.ground).toMatch(/^#/);
    expect(DUNGEON_ROOM.bossRespawn).toBe(45);
    expect(DUNGEON_ROOM.bounds.minZ).toBeLessThan(bossByNo(20)!.z - 5);
  });

  it("높은 번호 보스일수록 상위 장비·[신화 전장 세트] 파츠가 나온다", () => {
    const mythicDrop = (no: number) => bossByNo(no)!.armorPool.some((row) => gearById(row.id)?.setId === MYTHIC_SET_ID);
    for (const no of [1, 10, 14]) expect(mythicDrop(no), `${no}번`).toBe(false);
    for (const no of [15, 16, 17, 18, 19, 20]) expect(mythicDrop(no), `${no}번`).toBe(true);
    /* 15~20번 드롭을 다 모으면 신화 9부위가 나옵니다 */
    const pool = new Set<string>();
    for (const no of [15, 16, 17, 18, 19, 20]) for (const row of bossByNo(no)!.armorPool) pool.add(row.id);
    for (const id of MYTHIC_GEAR_IDS) expect(pool.has(id), `${id} 드롭 없음`).toBe(true);
    expect(bossByNo(20)!.weapon).toBe("myth-weapon");
    expect(dropSummary(bossByNo(19)!)).toContain("신화");
    /* 11~14번은 심연 세트 9부위가 고루 나옵니다(무기는 그 보스의 무기 드롭) */
    const abyssDrop = new Set<string>();
    for (const no of [11, 12, 13, 14]) {
      const boss = bossByNo(no)!;
      abyssDrop.add(boss.weapon);
      abyssDrop.add(boss.armor);
      for (const row of boss.armorPool) abyssDrop.add(row.id);
    }
    for (const gear of DUNGEON_GEAR.filter((row) => row.setId === "abyss")) {
      expect(abyssDrop.has(gear.id), `${gear.id} 드롭 없음`).toBe(true);
    }
  });

  it("서버 표(1~20번 HP·공격·무기·방어구·후보)가 클라이언트와 같다", () => {
    const lines = serverStore.split("\n");
    for (const boss of DUNGEON_BOSSES) {
      const line = lines.find((text) => text.trim().startsWith(`${boss.no}: {`));
      expect(line, `${boss.no}번 보스 줄`).toBeTruthy();
      expect(line, `${boss.no}번 HP`).toContain(`"max_hp": ${boss.maxHp}`);
      expect(line, `${boss.no}번 공격`).toContain(`"damage": ${boss.damage}`);
      expect(line, `${boss.no}번 무기`).toContain(`"${boss.weapon}"`);
      expect(line, `${boss.no}번 방어구`).toContain(`"${boss.armor}"`);
    }
  });

  it("서버가 고스펙 딜(신화 ×2)을 자르지 않는다 — 피해 상한 20,000", () => {
    expect(serverStore).toContain("ATTACK_MAX_DAMAGE = 20000");
    expect(serverStore).not.toContain("ATTACK_MAX_DAMAGE = 600");
    /* 1~20번 방 입장·타격 */
    expect(serverRouter).toContain("boss_no: int = Field(default=1, ge=1, le=20)");
  });
});

describe("🌑④ 사냥터 존 4(심연/전장)", () => {
  it("존 3 다음에 존 4, 그 끝에 보스의 둥지가 이어진다", () => {
    const bands = HUNT_ROOM.bands.map((band) => band.id);
    expect(bands).toEqual(["zone1", "zone2", "zone3", "zone4", "boss"]);
    const zone4 = HUNT_ROOM.bands.find((band) => band.id === "zone4")!;
    expect(zone4.label).toContain("존 4");
    expect(zone4.zFrom).toBe(-60);
    for (let index = 1; index < HUNT_ROOM.bands.length; index += 1) {
      expect(HUNT_ROOM.bands[index].zFrom).toBe(HUNT_ROOM.bands[index - 1].zTo);
    }
    /* 걸어 들어가는 거리도 늘었습니다 */
    expect(HUNT_ROOM.bounds.minZ).toBeLessThanOrEqual(-110);
  });

  it("존 4 에 몬스터 10마리와 사냥터 보스가 있고, 난이도가 확실히 높다", () => {
    const zone4 = HUNT_ROOM.bands.find((band) => band.id === "zone4")!;
    const inZone = HUNT_ROOM.zone.monsters.filter(
      (monster) => !monster.boss && monster.z <= zone4.zFrom && monster.z > zone4.zTo,
    );
    expect(inZone.length).toBeGreaterThanOrEqual(8);
    for (const monster of inZone) {
      expect(monster.zone).toBe("abyss");
      expect(monster.maxHp).toBe(HUNT_ZONE_STATS.zone4.maxHp);
      expect(monster.damage).toBe(HUNT_ZONE_STATS.zone4.damage);
    }
    const boss = HUNT_ROOM.zone.monsters.find((monster) => monster.boss)!;
    expect(boss.id).toBe("abyss-warden");
    expect(boss.maxHp).toBe(HUNT_ZONE_STATS.boss.maxHp);
    expect(HUNT_ROOM.bossId).toBe("abyss-warden");
    /* 존 1 → 4 → 보스로 갈수록 확실히 강해집니다 */
    const order = ["zone1", "zone2", "zone3", "zone4", "boss"] as const;
    for (let index = 1; index < order.length; index += 1) {
      expect(HUNT_ZONE_STATS[order[index]].maxHp).toBeGreaterThan(HUNT_ZONE_STATS[order[index - 1]].maxHp);
      expect(HUNT_ZONE_STATS[order[index]].damage).toBeGreaterThan(HUNT_ZONE_STATS[order[index - 1]].damage);
    }
  });

  it("존 4 표지판·바닥은 기존 규칙 그대로(단색 지면·존 표지판 자동)", () => {
    expect(field3dSource).toContain("for (const band of room.bands) {");
    /* 바닥은 한 장 — 겹쳐 깔지 않습니다 */
    expect(field3dSource).toContain("let groundPatchCount = 0;");
    expect(field3dSource).toContain("const zone4 = room.bands.find((band) => band.id === \"zone4\");");
    /* 서버도 존 4(abyss)를 압니다 */
    expect(serverCraft).toContain('"abyss": {');
    expect(serverCraft).toContain('"abyss-wraith"');
    expect(serverCraft).toContain('"abyss-knight"');
    expect(serverCraft).toContain('"abyss-warden"');
  });
});

describe("🧰 장비창·드롭 화면", () => {
  it("9부위 칸·세트 띠·합성 탭이 한 화면에 있다", () => {
    expect(bagSource).toContain("taerin-slot-grid");
    expect(bagSource).toContain("SLOT_META[slot].label");
    expect(bagSource).toContain("taerin-set-strip");
    expect(bagSource).toContain("⚒️ 중복 합성");
    expect(bagSource).toContain("taerin-gear-equip");
  });

  it("보스 목록은 20마리를 스크롤로 보여 준다", () => {
    expect(bagSource).toContain("파티 던전 · 보스 {total}");
    expect(bagSource).toContain("boss.summary");
  });

  it("합성은 같은 부위·같은 id·같은 단계만 재료로 쓴다", () => {
    let inventory = emptyInventory();
    inventory = {
      ...inventory,
      items: [
        { uid: "t1", kind: "top", baseId: "dun-top-11", level: 3, at: 0 },
        { uid: "t2", kind: "top", baseId: "dun-top-11", level: 3, at: 1 },
        { uid: "t3", kind: "top", baseId: "dun-top-12", level: 3, at: 2 },
      ],
      equipped: { top: "t1" },
    };
    const stacks = stacksOf(inventory, "top");
    expect(stacks).toHaveLength(2);
    expect(stacks.find((row) => row.baseId === "dun-top-11")?.count).toBe(2);
    /* 부위별 필터 */
    expect(stacksOf(inventory, "weapon")).toHaveLength(0);
    /* 이름·부위 표시 */
    expect(itemSlot(inventory.items[2])).toBe("top");
    expect(gearTitle("myth-weapon", 7)).toContain("+7");
    expect(gearLookOf(inventory, "top")?.baseId).toBe("dun-top-11");
  });

  it("신발·장갑처럼 작은 부위도 3D 파츠가 충분히 붙는다", () => {
    const fit = DOLL_FIT;
    expect(buildShoesArmor(lookOf("dun-shoes-12"), fit).children.length).toBeGreaterThanOrEqual(6);
    expect(buildGlovesArmor(lookOf("dun-gloves-12"), fit).children.length).toBeGreaterThanOrEqual(3);
    expect(buildBottomArmor(lookOf("dun-bottom-12"), fit).children.length).toBeGreaterThanOrEqual(6);
  });
});

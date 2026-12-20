/**
 * ⚔️ v3.13.0 — **장비 외형 · 강화 스탯 · 밸런스 · 파티 던전** 규칙 점검.
 *
 * 2026-12-16 권기남 님 요청 5가지 + 추가 지시 2가지(스티어링)를 숫자·소스로 확인합니다.
 *  ① 던전 무기·방어구를 끼면 3D(손·몸)에 **실제로** 나타난다 — 모양이 등급마다 다르고, 전투 방에서만.
 *  ② 던전 장비·강화 스탯이 **사냥터 방에서도** 그대로 (TaerinField 의 `combatRoom`).
 *  ③ 강화 +1~+50 이 공격·방어·HP 로 오른다 (`taerinBalance.test.ts` 와 함께).
 *  ④ 기본 장비로 모든 보스가 잡히지 않는다 (`taerinBalance.test.ts`).
 *  ⑤ 친구와 파티 · **1인 단독 입장은 관리자만** — 클라이언트 규칙 + 서버 표가 같은지.
 *  ⑥ 캐릭터 창은 2D 그림이 아니라 **3D VRM 미리보기**.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import {
  DUNGEON_GEAR,
  bossByNo,
  emptyInventory,
  equipItem,
  addItem,
  gearById,
  gearLookOf,
  gearStats,
} from "./lib/taerinDungeon";
import { DUNGEON_BOSS_STATS, HUNT_ZONE_STATS } from "./lib/taerinBalance";
import { HUNT_ROOM, DUNGEON_ROOM, GATHER_ROOM } from "./lib/taerinRoomData";
import { armorShapeOf, buildDungeonArmor, buildDungeonWeapon, weaponShapeOf } from "./lib/taerinGear3D";
import type { GearLook } from "./lib/taerinDungeon";

/** 장비 표 → 3D 외형 값(화면의 `gearLookOf` 와 같은 모양) */
const lookOf = (id: string, level = 0): GearLook => {
  const gear = gearById(id)!;
  return { baseId: gear.id, kind: gear.slot, level, tier: gear.tier, color: gear.color, glow: gear.glow, grade: gear.grade };
};
import { canEnterDungeon, normalizePartyCode, partyHpRatio, type PartyState } from "./lib/taerinParty";

const file = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");
const repoFile = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");

/** 이 검사 파일은 `src/` 안에 있으므로 저장소 뿌리는 `../` */
const fieldSource = file("./components/TaerinField.tsx");
const field3dSource = file("./lib/taerinField3D.ts");
const profileSource = file("./components/TaerinWorld3D.tsx");
const serverStore = repoFile("../../office-server-v2/taerin_party_store.py");

describe("🏷️ v3.13.0 — 버전", () => {
  it("화면 버전이 v3.13.0 이고 설명에 장비 외형·강화 스탯·밸런스·파티가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.3");
    for (const word of ["장비", "강화", "밸런스", "파티", "관리자만", "3D VRM"]) {
      expect(TAERIN_VERSION_NOTE, word).toContain(word);
    }
  });
});

describe("⚔️① 장비 외형 — 무기 모양은 등급마다 다르고, 방어구는 판금·망토로 덧입혀진다", () => {
  it("무기 tier → 모양(검·도끼·창·대검·성검)", () => {
    expect(weaponShapeOf(1)).toBe("sword");
    expect(weaponShapeOf(2)).toBe("axe");
    expect(weaponShapeOf(3)).toBe("spear");
    expect(weaponShapeOf(4)).toBe("greatsword");
    expect(weaponShapeOf(5)).toBe("holy");
    expect(weaponShapeOf(11)).toBe("holy");
  });

  it("방어구 tier → 모양(가죽·비늘·망토·판금)", () => {
    expect(armorShapeOf(1)).toBe("leather");
    expect(armorShapeOf(3)).toBe("scale");
    expect(armorShapeOf(4)).toBe("cape");
    expect(armorShapeOf(5)).toBe("plate");
  });

  it("무기 5종이 서로 다른 3D 메쉬를 만든다(이름만 다른 파츠 금지)", () => {
    const shapes = new Set<string>();
    for (const id of ["dun-weapon-1", "dun-weapon-2", "dun-weapon-3", "dun-weapon-4", "dun-weapon-5"]) {
      const mesh = buildDungeonWeapon(lookOf(id));
      shapes.add(String(mesh.userData.shape));
      expect(mesh.children.length, id).toBeGreaterThan(2);
      expect(mesh.userData.level).toBe(0);
    }
    expect(shapes.size).toBe(5);
  });

  it("강화 단계가 오르면 무기·갑옷 3D 에 단계가 실리고 빛(보석)이 더해진다", () => {
    const plain = buildDungeonWeapon(lookOf("dun-weapon-8", 0));
    const enhanced = buildDungeonWeapon(lookOf("dun-weapon-8", 40));
    expect(plain.userData.level).toBe(0);
    expect(enhanced.userData.level).toBe(40);
    expect(enhanced.children.length).toBeGreaterThan(plain.children.length - 1);
  });

  it("방어구 3D 는 흉갑·견갑·보호대·(판금이면) 망토를 함께 단다", () => {
    const plate = buildDungeonArmor(lookOf("dun-armor-10", 12));
    expect(plate.userData.shape).toBe("plate");
    /* ⚔️ v3.16.1 — 각진 메쉬 여러 개 대신 **흉갑·견갑 2·망토** 묶음으로 다시 그렸습니다(몸에 밀착). */
    expect(plate.children.length).toBeGreaterThanOrEqual(4);
    expect(plate.children.filter((child) => child.name === "top-pauldron")).toHaveLength(2);
    const cape = plate.children.find((child) => child.name === "dungeon-cape");
    expect(cape, "판금·망토 등급에는 망토 메쉬가 있어야 합니다").toBeTruthy();
    const leather = buildDungeonArmor(lookOf("dun-armor-1"));
    expect(leather.children.find((child) => child.name === "dungeon-cape")).toBeFalsy();
  });

  it("장착한 장비의 외형 값(gearLookOf)에 강화 단계·등급 색이 담긴다", () => {
    let inventory = emptyInventory();
    const added = addItem(inventory, gearById("dun-weapon-7")!, 100);
    inventory = equipItem(added.inventory, added.item.uid);
    const armored = addItem(inventory, gearById("dun-armor-6")!, 101);
    inventory = equipItem(armored.inventory, armored.item.uid);
    inventory = {
      ...inventory,
      items: inventory.items.map((item) =>
        item.kind === "weapon" ? { ...item, level: 23 } : { ...item, level: 4 },
      ),
    };
    const weapon = gearLookOf(inventory, "weapon")!;
    /* 🛡️ v3.14.0 — 예전 `dun-armor-*` 는 이제 **상의(top)** 칸입니다. */
    const armor = gearLookOf(inventory, "top")!;
    expect(weapon.baseId).toBe("dun-weapon-7");
    expect(weapon.level).toBe(23);
    expect(weapon.tier).toBe(7);
    expect(weapon.color).toBe(gearById("dun-weapon-7")!.color);
    expect(armor.baseId).toBe("dun-armor-6");
    expect(armor.kind).toBe("top");
  });

  it("사냥터·던전 방에서만 장비 외형을 넘긴다(마을·채집은 원래 옷)", () => {
    expect(fieldSource).toContain('const combatRoom = room === "hunt" || room === "dungeon";');
    expect(fieldSource).toContain("weaponGear,");
    /* 🛡️ v3.14.0 — 방어구는 상의 하나가 아니라 **4부위(bodyGear)** 를 넘깁니다. */
    expect(fieldSource).toContain("bodyGear,");
    expect(fieldSource).toContain("worldRef.current?.setWeaponGear(weaponGear);");
    expect(fieldSource).toContain("worldRef.current?.setBodyGear(bodyGear);");
    /* 3D 엔진은 전투 방에서 손의 칼·몸의 갑옷을 만들고, VRM 가슴뼈로 옮깁니다. */
    expect(field3dSource).toContain("buildDungeonWeapon(weaponGear)");
    expect(field3dSource).toContain("buildBodyParts(slot, look, fit)");
    expect(field3dSource).toContain("figure.root.add(mesh)");
  });
});

describe("⚔️② 던전 장비·강화 스탯이 사냥터 방에서도 유지된다", () => {
  it("전투 방(사냥터·던전)이면 던전 장비 스탯이 profile 에 더해진다", () => {
    expect(fieldSource).toContain("if (!combatRoom) return { ...base, attackMul: 1, worn: 0, mythicFull: false };");
    /* ⚔️ v3.17.0 — 9부위 + 세트 + **유물 + 보유 효과**를 한 줄기(`bonus`)로 더합니다 */
    expect(fieldSource).toContain("const bonus = useMemo(() => loadoutBonus(dungeonInv, relics), [dungeonInv, relics]);");
    expect(fieldSource).toContain("(base.attack + bonus.attack)");
    expect(fieldSource).toContain("maxHp: base.maxHp + bonus.hp");
    expect(fieldSource).not.toContain("if (!isDungeon) return base;");
  });

  it("HUD 는 내 공격·방어·HP 를 그대로 보여 준다", () => {
    expect(fieldSource).toContain("<TaerinVitals hp={hp} maxHp={profile.maxHp} profile={profile}");
    expect(fieldSource).toContain("attack: profileRef.current.attack");
  });

  it("던전 보스 HP·공격이 밸런스 표와 정확히 같다", () => {
    for (const row of DUNGEON_BOSS_STATS) {
      const boss = bossByNo(row.no)!;
      expect(boss.maxHp, `${row.no}번 HP`).toBe(row.maxHp);
      expect(boss.damage, `${row.no}번 공격`).toBe(row.damage);
    }
  });
});

describe("⚖️④ 사냥터 존 난이도가 기본 장비 기준으로 벌어졌다", () => {
  it("존 1 → 존 2 → 존 3 → 보스 순서로 HP·피해가 커진다", () => {
    const order = ["zone1", "zone2", "zone3", "zone4", "boss"] as const;
    for (let index = 1; index < order.length; index += 1) {
      const previous = HUNT_ZONE_STATS[order[index - 1]];
      const current = HUNT_ZONE_STATS[order[index]];
      expect(current.maxHp).toBeGreaterThan(previous.maxHp);
      expect(current.damage).toBeGreaterThan(previous.damage);
    }
  });

  it("사냥터 방 몬스터가 그 값을 그대로 쓴다(존·보스)", () => {
    const monsters = HUNT_ROOM.zone.monsters;
    expect(monsters.length).toBeGreaterThan(20);
    for (const monster of monsters) {
      const stats = monster.boss
        ? HUNT_ZONE_STATS.boss
        : monster.zone === "forest"
          ? HUNT_ZONE_STATS.zone1
          : monster.zone === "mountain"
            ? HUNT_ZONE_STATS.zone2
            : monster.zone === "abyss"
              ? HUNT_ZONE_STATS.zone4
              : HUNT_ZONE_STATS.zone3;
      expect(monster.maxHp, monster.id).toBe(stats.maxHp);
      expect(monster.damage, monster.id).toBe(stats.damage);
    }
    const boss = monsters.find((monster) => monster.boss);
    expect(boss?.damage).toBe(HUNT_ZONE_STATS.boss.damage);
  });

  it("채집·낚시 방에는 몬스터가 없다(전투 없음 — 무기 숨김 원칙)", () => {
    expect(GATHER_ROOM.zone.monsters).toHaveLength(0);
    expect(DUNGEON_ROOM.zone.monsters).toHaveLength(20);
  });
});

describe("🤝⑤ 친구와 파티 — 1인 단독 입장은 관리자만", () => {
  const state = (memberCount: number): PartyState => ({
    ok: true,
    code: "ABC234",
    leader: "기남",
    max_members: 4,
    members: [],
    member_count: memberCount,
    you: "p1",
    can_solo: false,
    min_members: 2,
    dungeon: { boss_no: 3, hp: 500, max_hp: 700, kills: 0, respawn_in: 0, down: false },
    server_ms: 0,
  });

  it("일반 유저는 혼자면 입장할 수 없다", () => {
    expect(canEnterDungeon(null, false).ok).toBe(false);
    expect(canEnterDungeon(state(1), false).ok).toBe(false);
    expect(canEnterDungeon(state(1), false).reason).toContain("2명 이상");
  });

  it("2명 이상이면 들어갈 수 있다", () => {
    expect(canEnterDungeon(state(2), false).ok).toBe(true);
    expect(canEnterDungeon(state(3), true).ok).toBe(true);
  });

  it("관리자는 1인 테스트 입장이 열린다", () => {
    expect(canEnterDungeon(state(1), true).ok).toBe(true);
    expect(canEnterDungeon(state(1), true).reason).toContain("관리자");
  });

  it("파티 코드는 6자리로 정리된다(헷갈리는 글자 없이)", () => {
    expect(normalizePartyCode("abc-234")).toBe("ABC234");
    expect(normalizePartyCode("ab 12!!")).toBe("AB12");
  });

  it("보스 HP 비율은 0~1 로 잘린다", () => {
    expect(partyHpRatio(state(2).dungeon)).toBeCloseTo(500 / 700, 5);
    expect(partyHpRatio(null)).toBe(0);
  });

  it("던전 화면은 혼자면 입장 안내를 띄우고 파티 창을 연다", () => {
    expect(fieldSource).toContain("data-party-guard=\"1\"");
    expect(fieldSource).toContain("const entryAllowed = isAdmin || Boolean(party && party.member_count >= 2);");
    expect(fieldSource).toContain("<TaerinPartySheet");
    expect(fieldSource).toContain("setServerBossAuthority(serverBossMode)");
  });

  it("서버도 같은 규칙으로 2명 미만을 막는다(관리자 예외)", () => {
    expect(serverStore).toContain("파티 던전은 친구와 2명 이상 함께여야 입장할 수 있어요");
    expect(serverStore).toContain("if len(active) < 2 and not member.admin:");
    expect(serverStore).toContain("if len(active) < 2 and not member.admin:");
  });

  it("서버 보스 표(HP·공격·무기·방어구)가 클라이언트와 같다", () => {
    const lines = serverStore.split("\n");
    for (const row of DUNGEON_BOSS_STATS) {
      const line = lines.find((text) => text.trim().startsWith(`${row.no}: {`));
      expect(line, `${row.no}번 보스 줄`).toBeTruthy();
      expect(line, `${row.no}번 HP`).toContain(`"max_hp": ${row.maxHp}`);
      expect(line, `${row.no}번 공격`).toContain(`"damage": ${row.damage}`);
      const boss = bossByNo(row.no)!;
      expect(line, `${row.no}번 무기`).toContain(`"${boss.weapon}"`);
      expect(line, `${row.no}번 방어구`).toContain(`"${boss.armor}"`);
    }
  });

  it("파티 요청은 사용자 기기 한 대의 정상 사용을 막지 않는 버킷(play)에 들어간다", () => {
    const rate = repoFile("../../office-server-v2/rate_limit.py");
    expect(rate).toContain('"play": {"limit": 360, "burst": 120}');
    expect(fieldSource).toContain("PARTY_POLL_MS");
  });
});

describe("🧑‍🎨⑥ 캐릭터 창은 3D VRM 미리보기", () => {
  it("프로필 창이 2D 그림 대신 3D 미리보기를 쓴다", () => {
    expect(profileSource).toContain("<TaerinAvatar3DView parts={avatar.parts} label=\"내 아바타\" />");
    const view = file("./components/TaerinAvatar3DView.tsx");
    expect(view).toContain("vrm: true");
    expect(view).toContain("showGear: false");
    expect(view).toContain("setParts(parts)");
    /* WebGL 을 못 쓰는 기기에서만 2D 로 내려갑니다(빈 화면 금지) */
    expect(view).toContain("TaerinAvatarArt");
  });

  it("3D 미리보기 무대가 프로필 카드 안에 들어간다(390px 에서 잘리지 않게)", () => {
    const css = file("./styles.css");
    expect(css).toContain(".taerin-avatar3d {");
    expect(css).toContain(".taerin-profile-art-wrap {\n  width: 132px;");
  });
});

describe("⚒️③ 강화 스탯이 목록·배지·전투에서 같은 식을 쓴다", () => {
  it("TaerinDungeonBag 이 gearStats 대신 직접 계산식을 쓰지 않는다", async () => {
    const hud = (await import("./components/TaerinDungeonHud.tsx?raw")).default as string;
    expect(hud).toContain("statText(");
    expect(hud).not.toContain("Math.floor(level / 2)");
    expect(hud).not.toContain("Math.floor(row.level / 2)");
    /* 강화 단계가 목록·합성 패널에 그대로 보입니다(+17 …) */
    /* v3.17.1 — 합성 패널을 목록의 [⬆️ 강화] 로 바꿨습니다(최고 단계는 버튼이 사라집니다) */
    expect(hud).toContain("DUNGEON_MAX_LEVEL");
  });

  it("장비마다 3D 로 그릴 색·광채가 있다", () => {
    for (const gear of DUNGEON_GEAR) {
      expect(gear.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(gear.glow).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(gearStats(gear, 3).attack + gearStats(gear, 3).guard).toBeGreaterThan(0);
    }
  });
});

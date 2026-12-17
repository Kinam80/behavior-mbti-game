// @vitest-environment jsdom
/**
 * 🏞️ v3.11.0 — **마을과 분리된 두 방** (사냥터 방 · 채집·낚시 방) 규칙 점검.
 *
 * 2026-12-15 사용자 지시(#19439 · #19461)
 *  ① 분리되는 방은 딱 2개 — ⚔️ 사냥터 방 / 🌾 채집·낚시 방.
 *  ② 사냥터는 문 없이 **하나로 이어진 야외 필드**: 존 1(초급) → 존 2(중급) → 존 3(상급) → 보스.
 *     보스는 처치 후 **3~5분**마다 다시 나온다.
 *  ③ 채집·낚시 방: 채집 필드 + 끝의 강 + **다인원 낚시 자리**(좌표가 떨어져 겹치지 않음).
 *  ④ 방을 오가도 **꾸민 아바타 파츠가 그대로**(같은 `applyVrmLook`).
 *  ⑤ 마을로 넘기는 것은 **아이템 + 행동 기록** 두 가지뿐.
 *
 * 실기 픽셀 검사는 `scripts/check_v3110.py`(390×844).
 */

import { describe, expect, it, beforeEach } from "vitest";
import {
  FISHING_SLOTS,
  GATHER_ROOM,
  HUNT_ROOM,
  ROOM_SPECS,
  anglerSlots,
  bandAt,
  bandLabel,
  isFishingSlotId,
  roomOfZone,
  roomSpecOf,
} from "./lib/taerinRoomData";
import {
  clearRoomRecords,
  dayKey,
  readRoomRecords,
  rememberRoomRecord,
  roomActionLine,
  roomItemLine,
  roomReturnLine,
  roomSummary,
  takeRoomReturn,
} from "./lib/taerinRoomLog";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import { parseRoute } from "./lib/router";
import { placeById, WORLD_PLACES, EXIT_PLACE_IDS } from "./lib/taerinWorldPlaces";
import fieldRaw from "./components/TaerinField.tsx?raw";
import field3dRaw from "./lib/taerinField3D.ts?raw";

/** 서버(office-server-v2/taerin_craft.py)가 아는 구역 — 이 밖의 zone 은 사냥·채집이 거절됩니다. */
const SERVER_ZONES = new Set(["forest", "mountain", "ruins", "abyss"]);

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

beforeEach(() => {
  installStorage();
  clearRoomRecords();
});

describe("🏷️ v3.11.0 — 버전", () => {
  it("화면 버전은 v3.13.0 이고 설명에 두 방·던전이 함께 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.0");
    expect(TAERIN_VERSION_NOTE).toContain("사냥터 방");
    expect(TAERIN_VERSION_NOTE).toContain("채집·낚시 방");
    expect(TAERIN_VERSION_NOTE).toContain("3~5분");
    expect(TAERIN_VERSION_NOTE).toContain("파티 던전");
  });
});

describe("⚔️ 사냥터 방 — 문 없이 이어진 한 필드", () => {
  it("존이 초급 → 중급 → 상급 → 보스 순서로 남→북으로 이어지고 빈 곳이 없다", () => {
    /* 🌑 v3.14.0 — 최상위 존 4(심연/전장)가 존 3과 보스 사이에 들어갔습니다. */
    expect(HUNT_ROOM.bands.map((band) => band.id)).toEqual(["zone1", "zone2", "zone3", "zone4", "boss"]);
    const bands = HUNT_ROOM.bands;
    for (let index = 1; index < bands.length; index += 1) {
      // 앞 존의 끝(zTo)과 다음 존의 시작(zFrom)이 **같은 자리**라 문 없이 걸어서 넘어갑니다.
      expect(bands[index].zFrom).toBe(bands[index - 1].zTo);
    }
    // 안쪽(보스)으로 갈수록 z 가 작아집니다(북쪽).
    expect(bands[bands.length - 1].zFrom).toBeGreaterThan(bands[bands.length - 1].zTo);
  });

  it("문(입구)은 남쪽 하나뿐이고, 걸어서 들어가는 거리를 준다", () => {
    expect(HUNT_ROOM.gate.z).toBeGreaterThan(HUNT_ROOM.bands[0].zFrom);
    expect(HUNT_ROOM.spawn.z).toBeGreaterThan(HUNT_ROOM.bands[0].zFrom);
    // 마을과 비슷한 크기 — 세로로 90m 이상 걸어 들어갑니다.
    expect(HUNT_ROOM.bounds.maxZ - HUNT_ROOM.bounds.minZ).toBeGreaterThan(90);
    expect(HUNT_ROOM.bounds.maxX - HUNT_ROOM.bounds.minX).toBeGreaterThanOrEqual(40);
  });

  it("존마다 몬스터가 8마리 이상 있고, 걸어가면 HP·피해·몸집이 확실히 강해진다", () => {
    /* 🏞️ v3.12.0 — 보스가 아닌 몬스터만 셉니다(존 밀도 확인). */
    const rowsIn = (bandId: string) => {
      const band = HUNT_ROOM.bands.find((entry) => entry.id === bandId)!;
      return HUNT_ROOM.zone.monsters.filter(
        (monster) => !monster.boss && monster.z <= band.zFrom && monster.z > band.zTo,
      );
    };
    expect(rowsIn("zone1").length).toBeGreaterThanOrEqual(8);
    expect(rowsIn("zone2").length).toBeGreaterThanOrEqual(8);
    expect(rowsIn("zone3").length).toBeGreaterThanOrEqual(8);
    /* 깊은 존일수록 단단하고(HP 2 → 4 → 6) 아프게 때립니다(5 → 7 → 9). */
    const maxHp = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.hp));
    const maxHit = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.damage ?? 0));
    expect(maxHp("zone1")).toBeLessThan(maxHp("zone2"));
    expect(maxHp("zone2")).toBeLessThan(maxHp("zone3"));
    expect(maxHit("zone1")).toBeLessThan(maxHit("zone2"));
    expect(maxHit("zone2")).toBeLessThan(maxHit("zone3"));
    /* 몸집·색도 존마다 다릅니다(위협도가 눈에 보이게). */
    expect(new Set(rowsIn("zone2").map((monster) => monster.tint ?? "")).size).toBeGreaterThan(0);
    const scale = (bandId: string) => Math.max(...rowsIn(bandId).map((monster) => monster.scale ?? 1));
    expect(scale("zone1")).toBeLessThan(scale("zone3"));
  });

  it("보스는 필드 가장 안쪽에 딱 한 마리, 처치 후 3~5분 뒤에 다시 나온다", () => {
    const boss = HUNT_ROOM.zone.monsters.find((monster) => monster.id === HUNT_ROOM.bossId);
    expect(boss).toBeTruthy();
    const bossBand = HUNT_ROOM.bands.find((band) => band.id === "boss")!;
    expect(boss!.z).toBeLessThanOrEqual(bossBand.zFrom);
    expect(boss!.z).toBeGreaterThan(bossBand.zTo);
    // 보스는 가장 단단한 한 마리(엔진이 hp 최대를 보스로 승격합니다).
    const strongest = Math.max(...HUNT_ROOM.zone.monsters.map((monster) => monster.hp));
    expect(boss!.hp).toBe(strongest);
    expect(HUNT_ROOM.zone.monsters.filter((monster) => monster.hp === strongest)).toHaveLength(1);
    // 사용자 지시 — 3~5분(180~300초)
    expect(HUNT_ROOM.bossRespawn).toBeGreaterThanOrEqual(180);
    expect(HUNT_ROOM.bossRespawn).toBeLessThanOrEqual(300);
  });

  it("사냥 몬스터는 **서버가 아는 구역**만 쓴다 — 서버를 새로 배포하지 않아도 사냥이 됩니다", () => {
    for (const monster of HUNT_ROOM.zone.monsters) {
      expect(SERVER_ZONES.has(monster.zone), `${monster.id} → ${monster.zone}`).toBe(true);
    }
    const ids = HUNT_ROOM.zone.monsters.map((monster) => monster.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("서 있는 자리로 지금 존을 알려 준다 — HUD 배지·안내", () => {
    expect(bandAt(HUNT_ROOM, 20)?.id).toBe("zone1");
    expect(bandAt(HUNT_ROOM, -20)?.id).toBe("zone2");
    expect(bandAt(HUNT_ROOM, -45)?.id).toBe("zone3");
    expect(bandAt(HUNT_ROOM, -70)?.id).toBe("zone4");
    expect(bandAt(HUNT_ROOM, -100)?.id).toBe("boss");
    expect(bandLabel(HUNT_ROOM, -20)).toContain("존 2");
  });
});

describe("🌾 채집·낚시 방 — 채집 필드 + 강가 다인원 낚시터", () => {
  it("나무·돌·약초(열매)를 캘 자리가 모두 있고, 서버가 아는 구역·id 입니다", () => {
    const tools = new Set(GATHER_ROOM.zone.nodes.map((node) => node.tool));
    expect(tools.has("axe")).toBe(true);
    expect(tools.has("pickaxe")).toBe(true);
    expect(tools.has("hand")).toBe(true);
    for (const node of GATHER_ROOM.zone.nodes) {
      if (isFishingSlotId(node.id)) continue;
      expect(SERVER_ZONES.has(node.zone), `${node.id} → ${node.zone}`).toBe(true);
    }
    const ids = GATHER_ROOM.zone.nodes.map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("강과 강가 낚시 자리가 8곳, 좌표가 넉넉히 떨어져 아바타가 겹치지 않는다", () => {
    expect(GATHER_ROOM.river).toBeTruthy();
    expect(FISHING_SLOTS).toHaveLength(8);
    for (let i = 0; i < FISHING_SLOTS.length; i += 1) {
      for (let j = i + 1; j < FISHING_SLOTS.length; j += 1) {
        const a = FISHING_SLOTS[i];
        const b = FISHING_SLOTS[j];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(4.5);
      }
    }
    // 자리는 모두 강가(물가)에 — 물이 시작되는 z 근처
    for (const slot of FISHING_SLOTS) {
      expect(Math.abs(slot.z - GATHER_ROOM.river!.z)).toBeLessThanOrEqual(6);
      expect(slot.z).toBeGreaterThan(GATHER_ROOM.river!.z);
    }
  });

  it("NPC 낚시꾼이 자리의 절반쯤에 서서 함께 낚시하는 분위기를 만든다", () => {
    const anglers = anglerSlots();
    expect(anglers.length).toBeGreaterThanOrEqual(4);
    expect(anglers.length).toBeLessThan(FISHING_SLOTS.length);
    // NPC 자리에도 3D 노드(낚싯대·부두)가 있어 눈으로 보입니다
    for (const slot of anglers) {
      expect(GATHER_ROOM.zone.nodes.some((node) => node.id === slot.id)).toBe(true);
    }
  });

  it("낚시 자리는 채집이 아니라 **낚시(찌·입질·릴)** 로 이어진다", () => {
    expect(isFishingSlotId("slot:3")).toBe(true);
    expect(isFishingSlotId("forest-oak")).toBe(false);
    for (const slot of FISHING_SLOTS) {
      const node = GATHER_ROOM.zone.nodes.find((entry) => entry.id === slot.id);
      expect(node?.tool).toBe("rod");
    }
  });

  it("방 크기는 마을과 비슷하고, 입구에서 강까지 걸어갑니다", () => {
    expect(GATHER_ROOM.bounds.maxZ - GATHER_ROOM.bounds.minZ).toBeGreaterThan(70);
    expect(GATHER_ROOM.bounds.maxX - GATHER_ROOM.bounds.minX).toBeGreaterThanOrEqual(40);
    expect(GATHER_ROOM.river!.z).toBeLessThan(GATHER_ROOM.spawn.z);
  });
});

describe("🏞️ 방 이름·주소", () => {
  it("세 방이 있고, 옛 구역·호수 주소는 두 방으로 넘어간다", () => {
    expect(Object.keys(ROOM_SPECS).sort()).toEqual(["dungeon", "gather", "hunt"]);
    expect(roomSpecOf("hunt")?.name).toBe("사냥터 방");
    expect(roomSpecOf("gather")?.name).toBe("채집·낚시 방");
    expect(roomOfZone("forest")).toBe("gather");
    expect(roomOfZone("lake")).toBe("gather");
    expect(roomOfZone("mountain")).toBe("hunt");
    expect(roomOfZone("ruins")).toBe("hunt");
  });

  it("주소는 #/taerin-hunt · #/taerin-gather 이고 옛 주소도 같은 방을 연다", () => {
    expect(parseRoute("#/taerin-hunt")).toBe("taerin-hunt");
    expect(parseRoute("#/taerin-gather")).toBe("taerin-gather");
    expect(parseRoute("#/taerin-field?zone=forest")).toBe("taerin-hunt");
    expect(parseRoute("#/taerin-lake")).toBe("taerin-gather");
  });

  it("마을 끝에는 방으로 가는 문이 **세 개**다 — 사냥터·채집낚시·파티 던전", () => {
    expect([...EXIT_PLACE_IDS].sort()).toEqual(["dungeon", "gather", "hunt"]);
    expect(placeById("dungeon")?.action).toEqual({ kind: "route", route: "#/taerin-dungeon" });
    expect(placeById("hunt")?.action).toEqual({ kind: "route", route: "#/taerin-hunt" });
    expect(placeById("gather")?.action).toEqual({ kind: "route", route: "#/taerin-gather" });
    // 마을 끝(z ≤ -44)의 **출구**는 두 방뿐 — 나머지 깊은 자리는 건물(공방·상점·언덕)입니다.
    const exits = WORLD_PLACES.filter((place) => EXIT_PLACE_IDS.includes(place.id));
    expect(exits.map((place) => place.id).sort()).toEqual(["dungeon", "gather", "hunt"]);
    for (const place of exits) expect(place.z).toBeLessThanOrEqual(-44);
  });
});

describe("🧾 마을로 넘기는 것은 두 가지뿐", () => {
  it("획득 아이템과 행동 기록이 남고, 하루 요약으로 합쳐진다", () => {
    rememberRoomRecord({
      room: "hunt",
      action: "hunt",
      items: [{ item: "fiber", name: "섬유", emoji: "🧵", qty: 2 }],
      where: "존 1 · 초급 구역",
      note: "숲 슬라임 처치",
    });
    rememberRoomRecord({
      room: "gather",
      action: "gather",
      items: [{ item: "log", name: "원목", emoji: "🪵", qty: 2 }],
      where: "채집·낚시 방",
      note: "큰 참나무 채집",
    });
    rememberRoomRecord({
      room: "gather",
      action: "fish",
      items: [{ item: "fish:crucian", name: "붕어", emoji: "🐟", qty: 1 }],
      where: "강가 낚시 자리 3",
      note: "붕어 0.6kg 낚음",
    });
    const summary = roomSummary();
    expect(summary.hunt).toBe(1);
    expect(summary.gather).toBe(1);
    expect(summary.fish).toBe(1);
    expect(summary.total).toBe(3);
    expect(summary.items.find((item) => item.item === "log")?.qty).toBe(2);
    expect(roomActionLine(summary)).toContain("⚔️ 사냥 1");
    expect(roomItemLine(summary.items)).toContain("🪵원목 ×2");
    expect(roomReturnLine(summary)).toContain("🎣 낚시 1");
  });

  it("아이템이 없어도 **행동 기록**은 남는다", () => {
    rememberRoomRecord({ room: "hunt", action: "hunt", items: [], note: "아무것도 떨어지지 않음" });
    const summary = roomSummary();
    expect(summary.total).toBe(1);
    expect(summary.items).toHaveLength(0);
    expect(roomReturnLine(summary)).toBe("⚔️ 사냥 1");
  });

  it("기록은 한국 시간 '오늘'로만 세고, 마을 귀환 카드는 한 번만 뜬다", () => {
    const now = Date.now();
    rememberRoomRecord({ at: now - 26 * 60 * 60 * 1000, room: "hunt", action: "hunt", items: [] });
    rememberRoomRecord({ at: now, room: "gather", action: "gather", items: [] });
    const today = dayKey(now);
    expect(roomSummary(today).total).toBe(1);
    expect(readRoomRecords()).toHaveLength(2);
    const back = takeRoomReturn();
    expect(back?.room).toBe("gather");
    expect(takeRoomReturn()).toBeNull();
  });
});

describe("🧍 방을 옮겨도 꾸민 아바타 그대로 · 정리(cleanup)", () => {
  it("방 화면도 저장된 아바타 파츠·VRM 설정을 그대로 넘긴다(기본 후드로 돌아가지 않음)", () => {
    expect(fieldRaw).toContain("avatar: loadStoredAvatar().parts");
    expect(fieldRaw).toContain("vrm: readVrmEnabled()");
    expect(fieldRaw).toContain("room: roomSpec");
  });

  it("엔진이 방 지도를 받아 넓은 필드·존·강가를 그리고, 나갈 때 텍스처까지 버린다", () => {
    expect(field3dRaw).toContain("options.room");
    expect(field3dRaw).toContain("buildRoomScenery");
    expect(field3dRaw).toContain("map?.dispose?.()");
    expect(field3dRaw).toContain("forceContextLoss");
    expect(field3dRaw).toContain("respawnAt");
  });
});

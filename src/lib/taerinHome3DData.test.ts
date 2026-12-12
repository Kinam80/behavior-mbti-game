import { describe, expect, it } from "vitest";
import {
  FURNITURE_3D,
  FURNITURE_HEIGHT_SCALE,
  INTERACTIONS,
  ROOM_LEVELS,
  ROOM_UPGRADE_COST,
  canPlace,
  cellAt,
  cellCenter,
  clampAvatar,
  clampFurniture,
  footprintOf,
  furnitureInfo,
  interactionOf,
  nearestFurniture,
  roomExtent,
  roomLevel,
  surfaceOf,
} from "./taerinHome3DData";
import { TAERIN_VERSION } from "./taerinVersion";

/**
 * 🏡 3D 내 집 — 방 칸·가구·상호작용·테라스의 **순수 규칙**.
 * 서버(`taerin_economy.py`)와 같은 숫자를 쓰는지 여기서 확인합니다.
 */
describe("3D 내 집 방 단계", () => {
  it("1단계는 10×10 원룸, 2단계는 14×14 + 테라스", () => {
    expect(ROOM_LEVELS[1].cols).toBe(10);
    expect(ROOM_LEVELS[1].rows).toBe(10);
    expect(ROOM_LEVELS[1].maxFurniture).toBe(16);
    expect(ROOM_LEVELS[1].terrace).toBe(false);
    expect(ROOM_LEVELS[2].cols).toBe(14);
    expect(ROOM_LEVELS[2].rows).toBe(14);
    expect(ROOM_LEVELS[2].maxFurniture).toBe(28);
    expect(ROOM_LEVELS[2].terrace).toBe(true);
    expect(ROOM_UPGRADE_COST).toBe(8);
    expect(roomLevel(undefined).level).toBe(1);
    expect(roomLevel(99).level).toBe(1); // 모르는 단계는 1단계로
  });

  it("가구 칸이 곧 보이는 크기이고 높이만 0.55배다", () => {
    // 2026-12-12 v3.0.3 — "가구가 너무 답답하다" → 칸을 절반으로(서버와 같은 값).
    expect(FURNITURE_HEIGHT_SCALE).toBeCloseTo(0.55, 5);
    expect(footprintOf("bed-basic")).toEqual([3, 2]);
    expect(FURNITURE_3D["bed-basic"].height).toBeCloseTo(0.66, 5);
    // 작은 가구는 1×1 아래로 내려가지 않습니다.
    expect(footprintOf("chair-basic")).toEqual([1, 1]);
    expect(footprintOf("color-rug")).toEqual([2, 1]);
  });

  it("가구 칸은 서버와 같은 값이고, 돌리면 가로·세로가 바뀐다", () => {
    expect(footprintOf("bed-basic", 0)).toEqual([3, 2]);
    expect(footprintOf("bed-basic", 90)).toEqual([2, 3]);
    expect(footprintOf("home-sofa", 180)).toEqual([2, 1]);
    expect(footprintOf("color-rug", 90)).toEqual([1, 2]);
    // 서버 `taerin_economy.ITEMS` 의 가구 33종(기본·상점 24 + 🔨 공방 제작 9)과 같은 칸 수
    expect(Object.keys(FURNITURE_3D)).toHaveLength(33);
  });

  it("집 안에는 제작대가 없다 — 만드는 일은 마을 공방에서", () => {
    // 2026-12-12(2단계): `craft-*` 는 **공방에서 만들어 집에 놓는 가구**입니다(제작대가 아님).
    // 집 안에 제작·작업대(kind workbench)를 두지 않는다는 규칙만 지킵니다.
    for (const id of Object.keys(FURNITURE_3D)) {
      expect(id).not.toMatch(/workbench|work-table|작업대/i);
      expect(FURNITURE_3D[id].kind).not.toBe("workbench");
    }
    // 힐링·생활 가구는 있다.
    for (const id of ["bed-basic", "home-sofa", "home-fishtank", "home-fridge", "home-plant"]) {
      expect(FURNITURE_3D[id]).toBeTruthy();
    }
    // 공방에서 만든 가구 9종도 집에 놓을 수 있다(칸은 서버와 같은 값).
    for (const id of [
      "craft-tv-wall",
      "craft-console",
      "craft-lamp-moon",
      "craft-sofa-star",
      "craft-aquarium",
      "craft-shelf-wall",
      "craft-clock-gear",
      "craft-plant-glow",
      "craft-washer",
    ]) {
      expect(FURNITURE_3D[id], id).toBeTruthy();
      expect(footprintOf(id)[0]).toBeGreaterThanOrEqual(1);
    }
    expect(footprintOf("craft-tv-wall")).toEqual([2, 1]);
    expect(footprintOf("craft-washer")).toEqual([1, 2]);
  });

  it("방 밖·겹침은 놓을 수 없다", () => {
    const placed = [{ item: "bed-basic", x: 0, y: 4, rot: 0 }];
    expect(canPlace(placed, "chair-basic", 0, 9, 9, 1)).toBe(true);
    expect(canPlace(placed, "chair-basic", 0, 10, 9, 1)).toBe(false); // 10×10 밖
    expect(canPlace(placed, "chair-basic", 0, 2, 5, 1)).toBe(false); // 침대 위(0~2 × 4~5)
    // 2단계 방에서는 10,10 자리도 방 안입니다.
    expect(canPlace([], "chair-basic", 0, 13, 13, 2)).toBe(true);
    expect(canPlace([], "chair-basic", 0, 14, 13, 2)).toBe(false);
  });

  it("칸 가운데 좌표와 칸 찾기가 서로 맞는다", () => {
    for (const level of [1, 2]) {
      const center = cellCenter(2, 3, 1, 1, level);
      expect(cellAt(center.x + 0.1, center.z - 0.1, level)).toEqual({ cx: 2, cy: 3 });
    }
  });

  it("아바타는 벽을 뚫지 않고, 테라스는 문으로만 나간다", () => {
    const level1 = clampAvatar(99, 99, 1);
    const extent1 = roomExtent(1);
    expect(level1.x).toBeCloseTo(extent1.room.maxX, 5);
    expect(level1.z).toBeCloseTo(extent1.room.maxZ, 5);

    const extent2 = roomExtent(2);
    const terrace = extent2.terrace!;
    // 오른쪽 벽의 문이 아닌 곳으로 나가려 하면 방 안에 머뭅니다.
    const blocked = clampAvatar(99, extent2.room.minZ + 0.3, 2);
    expect(blocked.x).toBeCloseTo(extent2.room.maxX, 5);
    // 문 앞에서는 테라스로 나갈 수 있습니다.
    const through = clampAvatar(99, (terrace.doorMinZ + terrace.doorMaxZ) / 2, 2);
    expect(through.x).toBeCloseTo(terrace.maxX, 5);
  });

  it("화면 밖 좌표의 가구는 방 안으로 당긴다", () => {
    const moved = clampFurniture(
      [
        { item: "bed-basic", x: 10, y: 10, rot: 0 },
        { item: "color-rug", x: 2, y: 2, rot: 0 },
      ],
      1,
    );
    expect(moved[0].x).toBe(7);
    expect(moved[0].y).toBe(8);
    expect(moved[1]).toEqual({ item: "color-rug", x: 2, y: 2, rot: 0 });
  });

  it("가까이 간 가구만 상호작용 버튼이 뜬다", () => {
    const furniture = [{ item: "bed-basic", x: 0, y: 4, rot: 0 }];
    const bedCenter = cellCenter(0, 4, 3, 2, 1);
    // 가구 끝(1.5칸)에서 1.25 안 — 다가가면 버튼이 뜹니다.
    const near = nearestFurniture(furniture, { x: bedCenter.x + 2.4, z: bedCenter.z }, 1);
    expect(near?.item).toBe("bed-basic");
    const far = nearestFurniture(furniture, { x: -3, z: -3 }, 1);
    expect(far).toBeNull();
    // 러그는 밟고 지나가는 것이라 버튼이 뜨지 않습니다.
    const rug = [{ item: "color-rug", x: 0, y: 0, rot: 0 }];
    expect(nearestFurniture(rug, { x: 0, z: 0 }, 1)).toBeNull();
  });

  it("가구마다 상호작용이 있고, 벽지·바닥 그림이 준비돼 있다", () => {
    expect(interactionOf("bed-basic")?.label).toBe("눕기");
    expect(interactionOf("home-fishtank")?.emoji).toBe("🐠");
    expect(interactionOf("없는가구")).toBeNull();
    for (const id of Object.keys(FURNITURE_3D)) {
      if (id === "color-rug") continue;
      expect(INTERACTIONS[id], id).toBeTruthy();
    }
    expect(furnitureInfo("없는가구").w).toBe(1);
    const look = surfaceOf("wall-night", "floor-mint");
    expect(look.wall.pattern).toBe("galaxy");
    expect(look.floor.pattern).toBe("tiles");
  });

  it("화면 버전은 vX.Y.Z 모양이다", () => {
    expect(TAERIN_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
  });

  it("📺 TV 가구는 '켜 보기' — 방송이 열리는 특별한 상호작용이다", () => {
    for (const id of ["tv-basic", "craft-tv-wall"]) {
      expect(interactionOf(id)?.kind, id).toBe("tv");
      expect(FURNITURE_3D[id].kind, id).toBe("tv");
      expect(FURNITURE_3D[id].wallish, id).toBe(true);
    }
    // TV 는 벽에 붙고, 두 종류가 같은 규칙을 씁니다.
    expect(footprintOf("tv-basic")).toEqual(footprintOf("craft-tv-wall"));
  });
});

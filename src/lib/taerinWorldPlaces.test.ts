import { describe, expect, it } from "vitest";
import {
  BUILDING_X,
  CLOUD_SPOTS,
  PATH_WIDTH,
  START_POSITION,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  WORLD_BOUNDS,
  WORLD_PLACES,
  ZONE_GROUPS,
  clampWalk,
  placeById,
} from "./taerinWorldPlaces";

/**
 * 🗺️ 3D 마을 배치표 — 화면(3D/2D)·장면·목록이 같은 구역을 가리키는지 확인합니다.
 * 여기가 어긋나면 3D 에서 건물을 눌러도 엉뚱한 곳으로 갑니다.
 */
describe("태린이 3D 마을 배치", () => {
  it("모든 구역은 서로 다른 id·자리를 갖는다", () => {
    const ids = WORLD_PLACES.map((place) => place.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const place of WORLD_PLACES) {
      expect(place.side === "left" ? place.x < 0 : place.x > 0).toBe(true);
      expect(place.name.length).toBeGreaterThan(0);
    }
    // 길을 따라 위로 올라가며 놓입니다 — 같은 편 건물끼리 겹치지 않게 z 간격을 둡니다.
    for (const side of ["left", "right"] as const) {
      const zs = WORLD_PLACES.filter((place) => place.side === side)
        .map((place) => place.z)
        .sort((a, b) => b - a);
      for (let index = 1; index < zs.length; index += 1) {
        expect(zs[index - 1] - zs[index]).toBeGreaterThan(2.2);
      }
    }
  });

  it("넓고 시원한 마을 — 길 폭·건물 간격·전체 크기가 넉넉하다", () => {
    // 돌길은 캐릭터(약 1.5) 여섯 명이 나란히 설 만큼 넓습니다.
    expect(PATH_WIDTH).toBeGreaterThanOrEqual(8);
    // 걷는 범위도 길가 잔디까지 넓게 열려 있습니다.
    expect(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX).toBeGreaterThanOrEqual(10);
    // 마을은 입구부터 끝까지 길게 이어집니다(새 건물이 들어갈 여유).
    expect(VILLAGE_NEAR_Z - VILLAGE_FAR_Z).toBeGreaterThan(60);
    // 건물은 길에서 충분히 떨어져 있고, 같은 편끼리 앞뒤로 넉넉히 떨어져 있습니다.
    for (const place of WORLD_PLACES) {
      if (place.id === "sign") continue;
      expect(Math.abs(place.x)).toBeGreaterThanOrEqual(BUILDING_X - 2);
    }
    for (const side of ["left", "right"] as const) {
      const zs = WORLD_PLACES.filter((place) => place.side === side && place.id !== "sign")
        .map((place) => place.z)
        .sort((a, b) => b - a);
      for (let index = 1; index < zs.length; index += 1) {
        expect(zs[index - 1] - zs[index]).toBeGreaterThan(10);
      }
    }
  });

  it("기존 MBTI 테스트와 태린이 구역이 모두 길 위에 있다", () => {
    expect(placeById("light")?.action).toEqual({ kind: "mode", mode: "lite" });
    expect(placeById("deep")?.action).toEqual({ kind: "mode", mode: "deep" });
    expect(placeById("kids")?.action).toEqual({ kind: "mode", mode: "kids" });
    expect(placeById("mz")?.action).toEqual({ kind: "mode", mode: "mz" });
    expect(placeById("hill")?.action).toEqual({ kind: "survival" });
    expect(placeById("color")?.action).toEqual({ kind: "route", route: "#/taerin-color" });
    expect(placeById("lounge")?.action).toEqual({ kind: "route", route: "#/taerin-lounge" });
    expect(placeById("school")?.action).toEqual({ kind: "route", route: "#/taerin-school" });
    expect(placeById("study")?.action).toEqual({ kind: "route", route: "#/taerin-study" });
    expect(placeById("avatar")?.action).toEqual({ kind: "route", route: "#/taerin-avatar" });
    expect(placeById("sign")?.action).toEqual({ kind: "map" });
    expect(placeById("works")?.action).toEqual({ kind: "soon" });
  });

  it("전체 목록은 실제 구역만 가리키고, 빠진 구역이 없다", () => {
    const listed = ZONE_GROUPS.flatMap((group) => group.ids);
    expect(new Set(listed).size).toBe(listed.length);
    for (const id of listed) expect(placeById(id)).toBeTruthy();
    const missing = WORLD_PLACES.filter(
      (place) => place.action.kind !== "map" && !listed.includes(place.id),
    );
    expect(missing).toEqual([]);
  });

  it("걷는 범위를 벗어난 탭은 길 안으로 당긴다", () => {
    expect(clampWalk(99, 99)).toEqual({ x: WORLD_BOUNDS.maxX, z: WORLD_BOUNDS.maxZ });
    expect(clampWalk(-99, -99)).toEqual({ x: WORLD_BOUNDS.minX, z: WORLD_BOUNDS.minZ });
    const start = clampWalk(START_POSITION.x, START_POSITION.z);
    expect(start).toEqual({ x: START_POSITION.x, z: START_POSITION.z });
  });

  it("예정 구름은 길 위쪽 하늘에 떠 있다", () => {
    expect(CLOUD_SPOTS).toHaveLength(3);
    for (const cloud of CLOUD_SPOTS) {
      expect(cloud.z).toBeLessThan(-20);
      expect(cloud.y).toBeGreaterThan(5);
    }
  });
});

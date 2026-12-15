import { describe, expect, it } from "vitest";
import {
  ARCH_GATE,
  BUILDING_X,
  CLOUD_SPOTS,
  DOOR_NEAR_RADIUS,
  EXIT_PLACE_IDS,
  PATH_WIDTH,
  PLACE_BLOCKERS,
  ROAD_FAR_EDGE,
  ROAD_KEEP_OUT,
  ROAD_NEAR_EDGE,
  START_POSITION,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  WORLD_BOUNDS,
  WORLD_FENCE,
  WORLD_PLACES,
  ZONE_GROUPS,
  clampWalk,
  doorPaths,
  doorPointFor,
  doorStepFor,
  placeById,
  placeFootprint,
} from "./taerinWorldPlaces";
import { blockedAt, type Blockers } from "./taerinWorldCollision";

/**
 * 🗺️ 3D 마을 배치표 — 화면(3D/2D)·장면·목록이 같은 구역을 가리키는지 확인합니다.
 * 여기가 어긋나면 3D 에서 건물을 눌러도 엉뚱한 곳으로 갑니다.
 */
describe("태린이 3D 마을 배치", () => {
  it("모든 구역은 서로 다른 id·자리를 갖는다", () => {
    const ids = WORLD_PLACES.map((place) => place.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const place of WORLD_PLACES) {
      if (EXIT_PLACE_IDS.includes(place.id)) {
        // 🌲 외곽 출구는 마을 끝에만 섭니다(길 끝 문).
        expect(place.z).toBeLessThan(-44);
      } else {
        expect(place.side === "left" ? place.x < 0 : place.x > 0).toBe(true);
      }
      expect(place.name.length).toBeGreaterThan(0);
    }
    // 길을 따라 위로 올라가며 놓입니다 — 같은 편 건물끼리 겹치지 않게 z 간격을 둡니다.
    for (const side of ["left", "right"] as const) {
      const zs = WORLD_PLACES.filter((place) => place.side === side && !EXIT_PLACE_IDS.includes(place.id))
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
      if (place.id === "sign" || EXIT_PLACE_IDS.includes(place.id)) continue;
      expect(Math.abs(place.x)).toBeGreaterThanOrEqual(BUILDING_X - 2);
    }
    for (const side of ["left", "right"] as const) {
      const rows = WORLD_PLACES.filter(
        (place) => place.side === side && place.id !== "sign" && !EXIT_PLACE_IDS.includes(place.id),
      ).sort((a, b) => b.z - a.z);
      for (let index = 1; index < rows.length; index += 1) {
        const gap = rows[index - 1].z - rows[index].z;
        // v3.6.0 — 🕹️ 오락실·🛒 마을 상점은 기존 줄(6 ↔ -5) 사이 좁은 한 줄에 들어가므로
        // 이 두 건물이 낀 간격만 5m 까지 허용합니다(문 앞 자리 반경 2.5m×2 가 서로 닿지 않는 한계).
        const narrow = ["arcade", "shop"].includes(rows[index].id) || ["arcade", "shop"].includes(rows[index - 1].id);
        expect(gap).toBeGreaterThan(narrow ? 5 : 10);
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
    // 🔨 공동 작업실 — 2026-12-12(2단계)에 문을 열었습니다(제작 창).
    const craft = placeById("craft");
    expect(craft?.action.kind).toBe("craft");
    /* 🏞️ v3.11.0 — 마을 밖은 **두 방**뿐입니다: ⚔️ 사냥터 · 🌾 채집·낚시터 */
    expect(placeById("hunt")?.action).toEqual({ kind: "route", route: "#/taerin-hunt" });
    expect(placeById("gather")?.action).toEqual({ kind: "route", route: "#/taerin-gather" });
    expect(placeById("field-forest")).toBeUndefined();
    expect(placeById("field-mountain")).toBeUndefined();
    expect(placeById("field-ruins")).toBeUndefined();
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

  it("건물은 차도·인도 위에 올라타지 않는다 — 입구 → 인도 → 차도 → 인도 → 건물 줄", () => {
    // 가로 차도(횡단보도·자동차)는 z 12.8 을 중심으로 폭 5.4, 양옆에 1.4 인도가 붙습니다.
    expect(ROAD_KEEP_OUT.far).toBeCloseTo(8.7, 5);
    expect(ROAD_KEEP_OUT.near).toBeCloseTo(16.9, 5);
    for (const place of WORLD_PLACES) {
      const footprint = placeFootprint(place);
      if (!footprint) continue;
      // 아스팔트(차가 다니는 길) 위에는 어떤 건물도 올라타지 않습니다.
      const onAsphalt = footprint.z2 > ROAD_FAR_EDGE && footprint.z1 < ROAD_NEAR_EDGE;
      expect({ id: place.id, onAsphalt }).toEqual({ id: place.id, onAsphalt: false });
    }
    // 다른 건물은 차도 **건너편** 건물 줄에, 아바타 공방·안내판은 입구 쪽에 있습니다.
    const avatar = placeById("avatar")!;
    const avatarFoot = placeFootprint(avatar)!;
    expect(avatarFoot.z1).toBeGreaterThan(ROAD_NEAR_EDGE);
    expect(placeById("sign")!.z).toBeGreaterThan(ROAD_KEEP_OUT.near);
    // 내 집도 입구 쪽 인도에 서 있습니다(아바타 공방 맞은편).
    const homeFoot = placeFootprint(placeById("home")!)!;
    expect(homeFoot.z1).toBeGreaterThan(ROAD_NEAR_EDGE);
    for (const place of WORLD_PLACES) {
      if (place.id === "avatar" || place.id === "sign" || place.id === "home") continue;
      const footprint = placeFootprint(place);
      if (!footprint) continue;
      expect({ id: place.id, beyond: footprint.z2 < ROAD_KEEP_OUT.far }).toEqual({
        id: place.id,
        beyond: true,
      });
    }
    // 건물은 차도 건너편에서 좌우 짝을 맞춰 나란히 섭니다.
    const rows = new Map<number, string[]>();
    for (const place of WORLD_PLACES) {
      if (!place.side) continue;
      // 내 집은 입구 쪽에서 아바타 공방과 마주 봅니다 — 짝을 그대로 확인합니다.
      // 🌲 외곽 출구 3개는 길 끝에 나란히 서므로 짝 규칙에서 뺍니다.
      if (place.id === "sign" || EXIT_PLACE_IDS.includes(place.id)) continue;
      rows.set(place.z, [...(rows.get(place.z) ?? []), place.side]);
    }
    for (const [, sides] of rows) {
      expect(sides.sort()).toEqual(["left", "right"]);
    }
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

  it("오픈월드 — 길 밖 잔디·건물 사이·울타리 안쪽까지 걸을 수 있다", () => {
    // 가운데 길 폭(±4.3)보다 훨씬 넓게, 건물 줄(±11.5) 바깥까지 열려 있습니다.
    expect(WORLD_BOUNDS.minX).toBeLessThan(-BUILDING_X);
    expect(WORLD_BOUNDS.maxX).toBeGreaterThan(BUILDING_X);
    expect(WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX).toBeGreaterThan(30);
    expect(VILLAGE_NEAR_Z - VILLAGE_FAR_Z).toBeGreaterThan(60);
    // 건물 뒤편·마을 위쪽도 걸을 수 있습니다.
    expect(clampWalk(BUILDING_X + 4, -20)).toEqual({ x: BUILDING_X + 4, z: -20 });
    // 울타리는 걸을 수 있는 범위의 가장자리입니다.
    expect(WORLD_FENCE.x).toBe(WORLD_BOUNDS.maxX);
    expect(WORLD_FENCE.farZ).toBe(WORLD_BOUNDS.minZ);
  });

  it("건물 본체는 충돌 상자로 막고, 그 앞 문 자리는 비어 있다", () => {
    const blockers: Blockers = { rects: PLACE_BLOCKERS, circles: [] };
    for (const place of WORLD_PLACES) {
      if (!place.blocker) continue;
      // 건물 중심은 막혀 있다
      expect(blockedAt(place.x + place.blocker.ox, place.z + place.blocker.oz, blockers)).toBe(true);
      // 문 앞 자리는 서 있을 수 있다
      const door = doorPointFor(place);
      expect(blockedAt(door.x, door.z, blockers)).toBe(false);
      // 문 앞은 걸을 수 있는 범위 안
      expect(door.x).toBeGreaterThan(WORLD_BOUNDS.minX);
      expect(door.x).toBeLessThan(WORLD_BOUNDS.maxX);
      expect(door.z).toBeGreaterThan(WORLD_BOUNDS.minZ);
      expect(door.z).toBeLessThan(WORLD_BOUNDS.maxZ);
      // 지도·목록에서 건물로 갈 때도 문 앞으로 갑니다
      expect(doorStepFor(place)).toEqual(door);
    }
    // 시작 자리와 입구 아치 기둥 사이도 걸을 수 있다
    expect(blockedAt(START_POSITION.x, START_POSITION.z, blockers)).toBe(false);
    expect(DOOR_NEAR_RADIUS).toBeGreaterThan(1.5);
  });

  it("돌길에서 각 건물 문 앞으로 오솔길이 이어진다", () => {
    const paths = doorPaths();
    expect(paths.length).toBe(
      WORLD_PLACES.filter((place) => place.blocker && !EXIT_PLACE_IDS.includes(place.id)).length,
    );
    for (const path of paths) {
      const place = placeById(path.id)!;
      expect(path.end).toEqual(doorPointFor(place));
      // 길 쪽에서 건물 쪽으로 이어집니다
      expect(Math.sign(path.end.x - path.start.x)).toBe(Math.sign(place.x));
      expect(Math.hypot(path.end.x - path.start.x, path.end.z - path.start.z)).toBeGreaterThan(3);
    }
  });

  it("입구 아치문은 캐릭터 앞, 길 폭보다 넓게 서고 기둥은 비켜 간다", () => {
    expect(ARCH_GATE.z).toBeLessThan(START_POSITION.z);
    // 기둥은 길 가장자리 돌(턱) 밖 잔디에 서고, 길은 그대로 열려 있습니다
    expect(ARCH_GATE.span).toBeGreaterThan(PATH_WIDTH / 2);
    expect(ARCH_GATE.span).toBeLessThan(PATH_WIDTH / 2 + 1.4);
    expect(ARCH_GATE.title).toBe("태린이의 비밀 놀이터");
    expect(ARCH_GATE.subtitle).toContain("환영합니다");
    // 현판은 지붕 아래, 캐릭터 머리 위에 매달립니다
    expect(ARCH_GATE.signY).toBeLessThan(ARCH_GATE.postHeight);
    expect(ARCH_GATE.signY).toBeGreaterThan(2.2);
    const blockers: Blockers = { rects: PLACE_BLOCKERS, circles: [] };
    // 기둥은 막히고, 아치 아래 길은 그대로 걸을 수 있다
    expect(blockedAt(-ARCH_GATE.span, ARCH_GATE.z, blockers)).toBe(true);
    expect(blockedAt(ARCH_GATE.span, ARCH_GATE.z, blockers)).toBe(true);
    expect(blockedAt(0, ARCH_GATE.z, blockers)).toBe(false);
  });
});

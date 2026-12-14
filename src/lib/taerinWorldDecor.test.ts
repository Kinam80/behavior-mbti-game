import { describe, expect, it } from "vitest";
import {
  BENCH_SPOTS,
  BUSH_SPOTS,
  DOOR_PATH_CLEAR_HALF,
  DOOR_YARD_CLEAR_RADIUS,
  LAMP_SPOTS,
  ROCK_SPOTS,
  TREE_SPOTS,
  isDoorApproachClear,
} from "./taerinWorldDecor";
import { WORLD_PLACES, doorPaths, doorPointFor } from "./taerinWorldPlaces";

/**
 * 🌳 길가 장식 — 건물 문 앞 오솔길을 막지 않는지 확인합니다.
 * 2026-12-10: 'MZ MBTI' 앞 오솔길을 큰 나무가 가로막던 문제를 고친 뒤의 규칙입니다.
 */

function segmentDistance(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq === 0) return Math.hypot(px - ax, pz - az);
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / lengthSq));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

const DECOR: { name: string; spots: [number, number][] }[] = [
  { name: "나무", spots: TREE_SPOTS.map(([x, z]) => [x, z] as [number, number]) },
  { name: "수풀", spots: BUSH_SPOTS },
  { name: "가로등", spots: LAMP_SPOTS },
  { name: "벤치", spots: BENCH_SPOTS.map(([x, z]) => [x, z] as [number, number]) },
  { name: "길가 돌", spots: ROCK_SPOTS.map(([x, z]) => [x, z] as [number, number]) },
];

describe("태린이 마을 장식 — 문 앞 오솔길 비우기", () => {
  it("어떤 나무·수풀·가로등·벤치도 오솔길·문 앞 자리와 겹치지 않는다", () => {
    const paths = doorPaths();
    expect(paths.length).toBeGreaterThan(5);

    for (const { name, spots } of DECOR) {
      expect({ name, count: spots.length > 0 }).toEqual({ name, count: true });
      for (const [x, z] of spots) {
        for (const path of paths) {
          const distance = segmentDistance(x, z, path.start.x, path.start.z, path.end.x, path.end.z);
          // 오솔길 중심선 ±1.8m 안에는 아무 장식도 없습니다.
          expect({
            name,
            pathId: path.id,
            clear: distance > DOOR_PATH_CLEAR_HALF,
          }).toEqual({ name, pathId: path.id, clear: true });
        }
        for (const place of WORLD_PLACES) {
          if (!place.blocker) continue;
          const door = doorPointFor(place);
          // 문 앞 반경 2.5m 도 통째로 비어 있습니다.
          expect({
            name,
            placeId: place.id,
            clear: Math.hypot(x - door.x, z - door.z) > DOOR_YARD_CLEAR_RADIUS,
          }).toEqual({ name, placeId: place.id, clear: true });
        }
      }
    }
  });

  it("자리가 걸려도 장식을 지우지 않고 비켜 세운다 — 길가가 휑해지지 않는다", () => {
    // 오솔길이 열한 곳, 그 옆으로 나무는 넉넉히 남아 있습니다.
    expect(TREE_SPOTS.length).toBeGreaterThanOrEqual(40);
    expect(LAMP_SPOTS.length).toBeGreaterThanOrEqual(5);
    expect(BENCH_SPOTS.length).toBeGreaterThanOrEqual(3);
    expect(BUSH_SPOTS.length).toBeGreaterThanOrEqual(6);
  });

  it("오솔길 위·문 앞은 장식 금지, 길가 잔디는 허용", () => {
    const path = doorPaths()[0];
    const midX = (path.start.x + path.end.x) / 2;
    const midZ = (path.start.z + path.end.z) / 2;
    expect(isDoorApproachClear(midX, midZ)).toBe(false);

    const place = WORLD_PLACES.find((item) => item.id === path.id)!;
    const door = doorPointFor(place);
    expect(isDoorApproachClear(door.x, door.z)).toBe(false);
    expect(isDoorApproachClear(door.x, door.z + 1.6)).toBe(false);

    // 건물 뒤편 잔디처럼 문에서 먼 곳은 그대로 괜찮습니다.
    expect(isDoorApproachClear(0, 0)).toBe(true);
  });
});

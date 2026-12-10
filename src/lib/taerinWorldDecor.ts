/**
 * 🌳 마을 장식 자리 — 나무·수풀·가로등·벤치·길가 돌.
 *
 * 좌표만 담은 **순수 값**이라 테스트에서도 그대로 확인합니다(three 없음).
 * 그림(`taerinWorldArt`)과 걷기(`taerinWorld`)는 이 목록을 그대로 씁니다.
 *
 * 2026-12-10: 건물 문 앞 **오솔길(발돌)을 큰 나무가 가로막던** 문제를 고칩니다.
 * - 오솔길 중심선에서 좌우 `DOOR_PATH_CLEAR_HALF`(1.8m) 안쪽은 비웁니다.
 * - 문 앞 자리(`doorPointFor`) 반경 `DOOR_YARD_CLEAR_RADIUS`(2.5m)도 통째로 비웁니다.
 * - 자리가 걸리면 **지우지 않고 조금 비켜 옮겨** 길가가 휑해지지 않게 합니다.
 * → 어떤 장식도 문 앞 오솔길·문 앞 자리와 겹치지 않습니다.
 */

import {
  BUILDING_X,
  CURB_X,
  DOOR_NEAR_RADIUS,
  PATH_HALF,
  ROAD_KEEP_OUT,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  WORLD_PLACES,
  doorPaths,
  doorPointFor,
} from "./taerinWorldPlaces";

/** 오솔길 중심선에서 이만큼(좌우)은 장식을 두지 않습니다 */
export const DOOR_PATH_CLEAR_HALF = 1.8;
/** 문 앞 이 반경은 통째로 비워 둡니다(들어가기 안내가 뜨는 자리와 같습니다) */
export const DOOR_YARD_CLEAR_RADIUS = DOOR_NEAR_RADIUS;

export interface DoorClearOptions {
  /** 오솔길 중심선에서 비워 둘 반폭 */
  pathHalf?: number;
  /** 문 앞에서 비워 둘 반경 */
  yardRadius?: number;
  /** 장식 반지름만큼 더 여유를 둘 때 */
  margin?: number;
}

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

/**
 * 이 자리에 큰 장식을 놓아도 되는가 —
 * 모든 건물의 문 앞 오솔길과 문 앞 자리에서 충분히 떨어져 있으면 참.
 */
export function isDoorApproachClear(
  x: number,
  z: number,
  options: DoorClearOptions = {},
): boolean {
  const pathHalf = options.pathHalf ?? DOOR_PATH_CLEAR_HALF;
  const yardRadius = options.yardRadius ?? DOOR_YARD_CLEAR_RADIUS;
  const margin = options.margin ?? 0;

  for (const path of doorPaths()) {
    const distance = segmentDistance(x, z, path.start.x, path.start.z, path.end.x, path.end.z);
    if (distance <= pathHalf + margin) return false;
  }

  for (const place of WORLD_PLACES) {
    if (!place.blocker) continue;
    const door = doorPointFor(place);
    if (Math.hypot(x - door.x, z - door.z) <= yardRadius + margin) return false;
  }

  return true;
}

/** 같은 씨앗이면 늘 같은 자리가 나오는 작은 난수기 (장식 배치용) */
export function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 차도·인도 위인가 (장식 금지 구역) */
export function isOnRoad(z: number): boolean {
  return z > ROAD_KEEP_OUT.far - 1.2 && z < ROAD_KEEP_OUT.near + 1.2;
}

/**
 * 자리가 문 앞 오솔길과 겹치면 **조금 비켜 옮긴 자리**를 찾습니다.
 * (지워 버리면 길가가 휑해지므로, 가까운 대안부터 차례로 봅니다.)
 */
function relocate(
  x: number,
  z: number,
  options: DoorClearOptions,
  shifts: [number, number][],
): [number, number] | null {
  if (isDoorApproachClear(x, z, options)) return [x, z];
  for (const [dx, dz] of shifts) {
    const nx = x + dx;
    const nz = z + dz;
    if (isOnRoad(nz)) continue;
    if (isDoorApproachClear(nx, nz, options)) return [nx, nz];
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * 자리 계산 — 아래 값들은 전부 문 앞 오솔길을 피해서 걸러진 결과입니다
 * ------------------------------------------------------------------ */

/** 나무 잎이 차지하는 반지름 — 이만큼 더 여유를 두고 오솔길을 피합니다 */
export const TREE_CLEAR_MARGIN = 1.1;

/** 나무 자리 — [x, z, 잎 색 index] */
export const TREE_SPOTS: [number, number, number][] = (() => {
  const random = makeRandom(1507);
  const spots: [number, number, number][] = [];
  const options: DoorClearOptions = { margin: TREE_CLEAR_MARGIN };

  // 1) 길가 앞잔디 — 길에 바짝 붙여 건물이 가리지 않게
  for (let z = VILLAGE_NEAR_Z - 1; z > VILLAGE_FAR_Z + 2; z -= 8.6) {
    for (const side of [-1, 1] as const) {
      if (isOnRoad(z)) continue;
      if (random() > 0.6) continue;
      const x = side * (PATH_HALF + 1.3 + random() * 1.7);
      const zz = z + (random() - 0.5) * 2.6;
      const tone = Math.floor(random() * 6);
      // 걸리면 길에서 조금 더 물러나거나 앞뒤로 비켜 섭니다.
      const spot = relocate(x, zz, options, [
        [side * 2.4, 0],
        [0, 3.4],
        [0, -3.4],
        [side * 3.2, 2.2],
        [0, 6.2],
        [0, -6.2],
      ]);
      if (spot) spots.push([spot[0], spot[1], tone]);
    }
  }

  // 2) 건물 뒤·옆 — 마을이 넓어 보이도록 바깥쪽에도
  for (let z = VILLAGE_NEAR_Z; z > VILLAGE_FAR_Z; z -= 7.6) {
    for (const side of [-1, 1] as const) {
      if (isOnRoad(z)) continue;
      if (random() > 0.72) continue;
      const x = side * (BUILDING_X + 3.6 + random() * 4.4);
      const zz = z + (random() - 0.5) * 3.2;
      const tone = Math.floor(random() * 6);
      const spot = relocate(x, zz, options, [
        [0, 3.2],
        [0, -3.2],
        [side * 2.2, 0],
        [0, 6],
      ]);
      if (spot) spots.push([spot[0], spot[1], tone]);
    }
  }

  // 3) 길 끝의 미래 숲
  for (let z = VILLAGE_FAR_Z - 2; z > VILLAGE_FAR_Z - 20; z -= 3.6) {
    for (let i = 0; i < 7; i += 1) {
      const x = -21 + i * 7 + (random() - 0.5) * 4;
      const zz = z + (random() - 0.5) * 2.6;
      const tone = Math.floor(random() * 6);
      if (!isDoorApproachClear(x, zz, options)) continue;
      spots.push([x, zz, tone]);
    }
  }
  return spots;
})();

/** 길가 덤불 — 길 가장자리에 낮게 (문 앞 오솔길은 비켜 섭니다) */
export const BUSH_SPOTS: [number, number][] = (
  [
    [PATH_HALF + 0.75, 18.2],
    [-(PATH_HALF + 0.8), 7.0],
    [PATH_HALF + 0.9, 0.4],
    [-(PATH_HALF + 0.7), -9.6],
    [PATH_HALF + 0.8, -18.4],
    [-(PATH_HALF + 1.0), -27.0],
    [PATH_HALF + 0.7, -35.6],
    [-(PATH_HALF + 0.9), -43.2],
  ] as [number, number][]
).flatMap(([x, z]) => {
  const spot = relocate(x, z, { margin: 0.8 }, [
    [0, 2.6],
    [0, -2.6],
    [0, 4.4],
    [0, -4.4],
  ]);
  return spot ? [spot] : [];
});

/** 가로등 — 길가에 번갈아 서는 기둥 (문 앞을 피해 앞뒤로 살짝 비켜 섭니다) */
export const LAMP_SPOTS: [number, number][] = (() => {
  const spots: [number, number][] = [];
  for (let z = VILLAGE_NEAR_Z - 2, k = 0; z > VILLAGE_FAR_Z; z -= 11.5, k += 1) {
    // 차도·인도 위에는 가로등을 세우지 않습니다(차가 지나가는 자리).
    if (isOnRoad(z)) continue;
    const x = (k % 2 === 0 ? 1 : -1) * (CURB_X + 0.5);
    const spot = relocate(x, z, { margin: 0.5 }, [
      [0, 2.8],
      [0, -2.8],
      [0, 5.2],
      [0, -5.2],
    ]);
    if (spot) spots.push(spot);
  }
  return spots;
})();

/** 벤치 — 길가에 여유롭게 (x, z, 살짝 튼 각도) */
export const BENCH_SPOTS: [number, number, number][] = (
  [
    [-(CURB_X + 0.9), 17.6, 0.15],
    [CURB_X + 0.9, 6.2, -0.1],
    [-(CURB_X + 0.9), -12.0, 0.12],
    [CURB_X + 0.9, -30.6, -0.12],
  ] as [number, number, number][]
).flatMap(([x, z, ry]) => {
  const spot = relocate(x, z, { margin: 0.9 }, [
    [0, 2.6],
    [0, -2.6],
    [0, 4.6],
    [0, -4.6],
  ]);
  return spot ? [[spot[0], spot[1], ry] as [number, number, number]] : [];
});

/** 길가 돌 — 자잘한 회색 돌 */
export const ROCK_SPOTS: [number, number, number][] = (() => {
  const random = makeRandom(303);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 26; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (CURB_X + 0.5 + random() * 1.6);
    const z = VILLAGE_NEAR_Z - 2 - random() * (VILLAGE_NEAR_Z - VILLAGE_FAR_Z - 4);
    const radius = 0.16 + random() * 0.12;
    if (isOnRoad(z)) continue;
    const spot = relocate(x, z, { margin: 0.35 }, [
      [0, 1.8],
      [0, -1.8],
      [0, 3.4],
      [0, -3.4],
    ]);
    if (spot) spots.push([spot[0], spot[1], radius]);
  }
  return spots;
})();

/**
 * 🚗 태린이 지도 — 횡단보도와 차량.
 *
 * 차는 횡단보도(z = CROSSWALK_Z)를 가로지르는 차도에서 x 축으로 달립니다.
 * 보행자(내 아바타·초대 방 친구·길을 걷는 아이)가 **횡단보도나 그 앞 인도**에 있으면
 * 차는 횡단보도 줄무늬 앞 **정지선**에서 부드럽게 서고, 보행자가 완전히 벗어나면
 * 다시 천천히 출발합니다. 또 보행자가 차도 위에 서 있으면 그 앞에서도 섭니다
 * (예전에는 사람을 뚫고 지나가 '유령'처럼 보였습니다).
 *
 * three 없이 숫자만 다루는 순수 모듈이라 테스트에서 그대로 확인합니다.
 */

import { CROSSWALK_Z, PATH_WIDTH, ROAD_HALF_DEPTH, SIDEWALK_DEPTH } from "./taerinWorldPlaces";

export interface PointLike {
  x: number;
  z: number;
}

/** 횡단보도 줄무늬의 x 반폭 — makeCrossing 이 긋는 흰 줄과 같은 폭(PATH_WIDTH - 0.3) */
export const CROSSWALK_HALF_X = (PATH_WIDTH - 0.3) / 2;

/** 차가 줄무늬 앞에서 세우는 정지선 여유 (m) */
export const CROSSWALK_STOP_GAP = 0.55;

/**
 * 보행자 감지 구역 — 줄무늬보다 조금 넓게, 차도 양옆 인도 끝까지.
 * (인도에서 막 내딛으려는 사람을 보고 미리 서도록)
 */
export const CROSSWALK_ZONE = {
  minX: -(CROSSWALK_HALF_X + 1.1),
  maxX: CROSSWALK_HALF_X + 1.1,
  minZ: CROSSWALK_Z - ROAD_HALF_DEPTH - SIDEWALK_DEPTH,
  maxZ: CROSSWALK_Z + ROAD_HALF_DEPTH + SIDEWALK_DEPTH,
} as const;

/** 차가 한 번에 설 때 쓰는 감속도 (m/s²) — 이보다 세게 밟지 않습니다 */
export const CAR_BRAKE = 6.2;
/** 보행자가 비켜 준 뒤 출발할 때 속도가 붙는 시간 상수 (초) */
export const CAR_LAUNCH_TAU = 0.85;
/** 이미 앞차가 서 있을 때 지키는 여유 (m) */
export const CAR_FOLLOW_GAP = 1.3;
/** 차도 위에 선 사람 앞에서 지키는 여유 (m) */
export const PEDESTRIAN_GAP = 1.6;
/** 사람 몸 반폭 (m) */
export const PEDESTRIAN_RADIUS = 0.5;
/** 차도 위 사람을 볼 때 차선을 이만큼은 넓게 봅니다 (m) */
export const LANE_PEDESTRIAN_REACH = 1.15;

/** 이 점이 횡단보도(차도·양옆 인도) 안에 있는지 */
export function onCrosswalk(point: PointLike): boolean {
  return (
    point.x >= CROSSWALK_ZONE.minX &&
    point.x <= CROSSWALK_ZONE.maxX &&
    point.z >= CROSSWALK_ZONE.minZ &&
    point.z <= CROSSWALK_ZONE.maxZ
  );
}

/** 보행자 목록 중 횡단보도 구역에 한 명이라도 있는지 */
export function anybodyOnCrosswalk(points: readonly PointLike[]): boolean {
  for (const point of points) {
    if (onCrosswalk(point)) return true;
  }
  return false;
}

/** 차선(z) 위, 차 앞쪽으로 이만큼 안에 있는 사람 */
export function pedestrianInLane(
  point: PointLike,
  laneZ: number,
  reach = LANE_PEDESTRIAN_REACH,
): boolean {
  return Math.abs(point.z - laneZ) <= reach;
}

/**
 * 진행 방향 dir(1 = +x, -1 = -x)인 차가 세워야 하는 x.
 * 차의 **앞범퍼**가 줄무늬(+정지선 여유) 앞에 오도록 중심 x 를 잡습니다.
 */
export function crosswalkStopX(dir: 1 | -1, halfLength: number): number {
  return -dir * (CROSSWALK_HALF_X + CROSSWALK_STOP_GAP + halfLength);
}

/** 차 앞을 막는 것 하나 — 사람이거나 앞차 */
export interface CarObstacle {
  /** 막는 것의 중심 x */
  x: number;
  /** 막는 것의 반폭 (앞차는 차 반길이, 사람은 몸 반폭) */
  radius: number;
  /** 이만큼은 떨어져 섭니다 */
  gap: number;
}

export interface CarStepInput {
  x: number;
  /** 지금 속도 (m/s, 0 이상) */
  speed: number;
  /** 진행 방향 */
  dir: 1 | -1;
  /** 막는 것이 없을 때의 속도 (m/s) */
  cruise: number;
  /** 차 반길이 (m) */
  halfLength: number;
  /** 이번 프레임 시간 (초) */
  dt: number;
  /** 앞을 막는 것들 — 뒤에 있는 것은 넣어도 무시됩니다 */
  obstacles: readonly CarObstacle[];
}

export interface CarStep {
  /** 이번 프레임 뒤의 x */
  x: number;
  /** 이번 프레임 뒤의 속도 */
  speed: number;
  /** 앞이 막혀 서 있는 상태인지 */
  stopped: boolean;
  /** 정지선·사람까지 남은 거리 (m, 막는 것이 없으면 Infinity) */
  gapAhead: number;
}

/**
 * 차 한 대를 한 프레임 굴립니다.
 *
 * 남은 거리 d 에 대해 목표 속도를 `min(순항, √(2·a·d))` 로 두면
 * 정지선에 가까울수록 저절로 느려지고, 정지선을 넘지 않는 선에서 딱 서며,
 * 막는 것이 사라지면 0 에서 지수 곡선으로 부드럽게 다시 나아갑니다.
 */
export function stepCar(input: CarStepInput): CarStep {
  const { x, speed, dir, cruise, halfLength, dt, obstacles } = input;
  let gapAhead = Number.POSITIVE_INFINITY;
  for (const obstacle of obstacles) {
    const stopX = obstacle.x - dir * (obstacle.radius + halfLength + obstacle.gap);
    const ahead = dir * (stopX - x);
    if (ahead < 0) continue; // 이미 지나쳤거나 뒤쪽
    if (ahead < gapAhead) gapAhead = ahead;
  }

  const limit = Math.sqrt(Math.max(0, 2 * CAR_BRAKE * gapAhead));
  const target = Math.min(cruise, limit);
  const ease = 1 - Math.exp(-dt / CAR_LAUNCH_TAU);
  let next = speed + (target - speed) * ease;
  if (!Number.isFinite(next) || next < 0) next = 0;
  // 아주 작으면 0 으로 떨궈 미세한 크리프를 없앱니다.
  if (next < 0.03 && target < 0.03) next = 0;

  const travel = next * dt;
  if (travel > gapAhead) {
    next = gapAhead > 1e-4 ? gapAhead / dt : 0;
  }

  return {
    x: x + dir * next * dt,
    speed: next,
    stopped: next < 0.06,
    gapAhead,
  };
}

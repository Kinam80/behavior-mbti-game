/**
 * 🕹️ v3.9.4 — 모바일 조작 표준 (조이스틱 · 시점 회전).
 *
 * 2026-12-14 사용자 요청: "조이스틱·카메라를 모바일 액션 RPG 표준으로 다듬어 달라."
 *
 * 조이스틱 (마을 · 외곽 필드 공통)
 * - **데드존(deadzone)** — 손가락이 가운데에서 아주 조금 흔들려도 캐릭터가 부르르 떨지 않게,
 *   이동 반경의 9%(최소 3px)까지는 0으로 봅니다. 데드존을 넘어서면 0 → 1 로 **부드럽게**
 *   올라가고(smoothstep), 반경 밖으로 나가면 **최대 반경으로 클램프**합니다.
 * - **대각선** — 오른쪽·앞 값을 각각 -1~1 로 주되 길이가 1을 넘지 않게 잘라, 대각선이
 *   직선보다 빠르지 않고(정규화) 방향이 매끄럽게 나옵니다.
 * - 손가락을 떼면 `magnitude` 가 곧바로 0 — 화면은 즉시 `setMoveIntent(0, 0)` 을 부릅니다
 *   (몸의 관성은 세계 쪽 감속 곡선이 맡습니다).
 *
 * 시점 회전 (360도 궤도 카메라)
 * - 손가락 이동량을 **목표 각도(goal)** 에 쌓고, 실제 각도는 매 프레임 지수 감속으로
 *   goal 을 따라갑니다 — 손가락이 툭 끊겨도 시점이 뚝 끊기지 않고 살짝 따라가며 멎습니다.
 * - 위아래(pitch)는 목표를 만들 때 바로 상·하한으로 자르므로, 벽·건물 뒤로 너무 내려가
 *   시야가 가리는 각도까지 가지 않습니다.
 *
 * three.js 를 쓰지 않는 순수 계산이라 테스트에서 그대로 확인합니다.
 */

/** 이동 반경 대비 데드존 비율 — 모바일 액션 RPG 표준 8~10% */
export const STICK_DEADZONE = 0.09;
/** 작은 원에서도 손떨림을 걸러 내도록 두는 절대 데드존(px) */
export const STICK_MIN_DEADZONE_PX = 3;
/** 최소 이동 반경(px) — 손잡이가 아주 작아도 0으로 나누지 않게 */
export const STICK_MIN_TRAVEL = 16;

/**
 * 손잡이가 움직일 수 있는 최대 반경 — 손잡이 테두리가 바닥 원 테두리에 닿는 거리.
 * (예전에는 지름의 0.34배라 손잡이가 원 밖으로 조금 삐져나갔습니다.)
 */
export function stickTravel(baseSize: number, knobSize = 0): number {
  if (!Number.isFinite(baseSize) || baseSize <= 0) return STICK_MIN_TRAVEL;
  const knob = Number.isFinite(knobSize) && knobSize > 0 ? knobSize : 0;
  return Math.max(STICK_MIN_TRAVEL, (baseSize - knob) / 2);
}

/** 이번 프레임의 데드존(px) — 반경의 9%, 최소 3px */
export function stickDeadzone(travel: number): number {
  if (!Number.isFinite(travel) || travel <= 0) return STICK_MIN_DEADZONE_PX;
  return Math.max(STICK_MIN_DEADZONE_PX, travel * STICK_DEADZONE);
}

export interface StickRead {
  /** 손잡이를 옮길 거리(px) — 최대 반경으로 클램프된 값 */
  knobX: number;
  knobY: number;
  /** 오른쪽(-1~1) · 앞(1~1) — 화면 좌표(y 아래)를 세계 앞으로 뒤집어 돌려줍니다 */
  right: number;
  forward: number;
  /** 밀린 세기 0~1 (데드존 안이면 0) */
  magnitude: number;
}

export const STICK_IDLE: StickRead = { knobX: 0, knobY: 0, right: 0, forward: 0, magnitude: 0 };

/**
 * 손가락 위치 → 조이스틱 값.
 *
 * @param centerX 바닥 원의 중심(화면 px)
 * @param centerY 바닥 원의 중심(화면 px)
 * @param travel  최대 이동 반경(px) — `stickTravel()`
 * @param x       손가락 x(화면 px)
 * @param y       손가락 y(화면 px)
 */
export function readStick(centerX: number, centerY: number, travel: number, x: number, y: number): StickRead {
  const radius = Number.isFinite(travel) && travel > 0 ? travel : STICK_MIN_TRAVEL;
  let dx = x - centerX;
  let dy = y - centerY;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return STICK_IDLE;

  let length = Math.hypot(dx, dy);
  if (length > radius) {
    // 최대 반경 클램프 — 손가락이 원 밖으로 나가도 손잡이는 테두리에 머뭅니다.
    dx = (dx / length) * radius;
    dy = (dy / length) * radius;
    length = radius;
  }

  const dead = stickDeadzone(radius);
  if (length <= dead) return STICK_IDLE;

  // 데드존 바로 밖에서는 아주 천천히, 끝에서 1 — smoothstep 으로 부르르 떨림을 없앱니다.
  const t = Math.min(1, (length - dead) / Math.max(0.0001, radius - dead));
  const magnitude = t * t * (3 - 2 * t);
  const ux = dx / length;
  const uy = dy / length;

  return {
    knobX: dx,
    knobY: dy,
    right: ux * magnitude,
    // 화면에서 위로 밀면(y 감소) 앞으로 — 세계 좌표는 위가 + 입니다.
    forward: -uy * magnitude,
    magnitude,
  };
}

/* ------------------------------------------------------------------ *
 * 시점 회전 — 목표 각도 + 지수 감속
 * ------------------------------------------------------------------ */

export interface OrbitGoal {
  yaw: number;
  pitch: number;
}

/**
 * 시점 목표 각도에 손가락 이동량을 쌓습니다.
 * 위아래는 여기서 **바로 상·하한으로 자릅니다** — 목표가 한계를 넘어도 실제 각도는
 * 한계 안에서만 움직이므로, 벽·건물 뒤로 시야가 가리는 각도까지 내려가지 않습니다.
 */
export function addOrbit(
  goal: OrbitGoal,
  dx: number,
  dy: number,
  options: { yawSpeed: number; pitchSpeed: number; minPitch: number; maxPitch: number },
): OrbitGoal {
  const { yawSpeed, pitchSpeed, minPitch, maxPitch } = options;
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  goal.yaw -= safeDx * yawSpeed;
  const next = goal.pitch + safeDy * pitchSpeed;
  goal.pitch = Math.min(maxPitch, Math.max(minPitch, Number.isFinite(next) ? next : goal.pitch));
  return goal;
}

/** 프레임 시간에 맞춘 지수 감속 계수 — dt 가 커도 1을 넘지 않습니다. */
export function dampingFactor(dt: number, rate: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  if (!Number.isFinite(rate) || rate <= 0) return 1;
  return Math.min(1, 1 - Math.exp(-rate * dt));
}

/** 목표를 향해 한 프레임 움직인 값 */
export function easeToward(current: number, target: number, dt: number, rate: number): number {
  if (!Number.isFinite(current)) return Number.isFinite(target) ? target : 0;
  if (!Number.isFinite(target)) return current;
  return current + (target - current) * dampingFactor(dt, rate);
}

/** 조이스틱 회전 감속(1/초) — 손을 멈추면 약 0.06초 만에 목표에 붙습니다. */
export const ORBIT_SMOOTH_RATE = 18;
/** 카메라 따라가기(위치) 감속(1/초) */
export const CAMERA_FOLLOW_RATE = 4.2;
/** 줌 감속(1/초) */
export const ZOOM_SMOOTH_RATE = 9;

/**
 * 시점 각도를 목표로 부드럽게 옮깁니다(한 프레임).
 * yaw 는 감긴 각이라 그대로 빼도 되고, pitch 는 한계 안이라 그대로 씁니다.
 */
export function easeOrbit(orbit: OrbitGoal, goal: OrbitGoal, dt: number): void {
  orbit.yaw = easeToward(orbit.yaw, goal.yaw, dt, ORBIT_SMOOTH_RATE);
  orbit.pitch = easeToward(orbit.pitch, goal.pitch, dt, ORBIT_SMOOTH_RATE);
}

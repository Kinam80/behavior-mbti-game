/**
 * 🧱 태린이 지도 — 오픈월드 충돌.
 *
 * 마을 전체(길 · 잔디 · 건물 사이 · 울타리 안쪽)를 걸을 수 있게 넓히면서, 건물 본체와
 * 큰 나무만 살짝 피해 가도록 만든 **아주 단순한** 충돌입니다.
 *
 * - 건물·큰 구조물 → 축에 맞춘 사각형(RectBlocker)
 * - 나무 기둥 → 원(CircleBlocker)
 * - 캐릭터는 작은 원(PLAYER_RADIUS)으로 보고, 벽에 닿으면 **미끄러지듯** 옆으로 갑니다
 *   (x 만 옮겨 보고, 안 되면 z 만 옮겨 보는 방식 — 벽을 따라 걷는 느낌).
 *
 * three 를 쓰지 않는 순수 계산이라 테스트에서 그대로 확인합니다.
 */

export interface RectBlocker {
  id: string;
  x: number;
  z: number;
  /** x 방향 반폭 */
  hw: number;
  /** z 방향 반폭 */
  hd: number;
}

export interface CircleBlocker {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface Blockers {
  rects: RectBlocker[];
  circles: CircleBlocker[];
}

export const EMPTY_BLOCKERS: Blockers = { rects: [], circles: [] };

/** 내 캐릭터의 몸 반지름 — 건물 벽에 딱 붙지 않고 살짝 떨어져 섭니다. */
export const PLAYER_RADIUS = 0.36;

export function insideRect(rect: RectBlocker, x: number, z: number, pad = 0): boolean {
  return Math.abs(x - rect.x) < rect.hw + pad && Math.abs(z - rect.z) < rect.hd + pad;
}

export function insideCircle(circle: CircleBlocker, x: number, z: number, pad = 0): boolean {
  const dx = x - circle.x;
  const dz = z - circle.z;
  const reach = circle.radius + pad;
  return dx * dx + dz * dz < reach * reach;
}

/** 이 자리에 설 수 없나? */
export function blockedAt(x: number, z: number, blockers: Blockers, pad = PLAYER_RADIUS): boolean {
  for (const rect of blockers.rects) {
    if (insideRect(rect, x, z, pad)) return true;
  }
  for (const circle of blockers.circles) {
    if (insideCircle(circle, x, z, pad)) return true;
  }
  return false;
}

export interface SlideResult {
  x: number;
  z: number;
  /** 무언가에 막혀 방향을 틀었나 */
  blocked: boolean;
}

/**
 * 지금 자리에서 (toX, toZ) 로 한 걸음 옮겨 봅니다.
 * 막히면 벽을 따라 미끄러지고, 완전히 막히면 제자리에 섭니다.
 */
export function slideStep(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  blockers: Blockers,
  pad = PLAYER_RADIUS,
): SlideResult {
  if (!blockedAt(toX, toZ, blockers, pad)) return { x: toX, z: toZ, blocked: false };
  if (!blockedAt(toX, fromZ, blockers, pad)) return { x: toX, z: fromZ, blocked: true };
  if (!blockedAt(fromX, toZ, blockers, pad)) return { x: fromX, z: toZ, blocked: true };
  return { x: fromX, z: fromZ, blocked: true };
}

/** 반경 안에서 나무를 피해 갈 때 쓰는 — 가장 가까운 원까지의 거리(테스트·디버그용) */
export function nearestBlocked(blockers: Blockers, x: number, z: number): string | null {
  for (const rect of blockers.rects) {
    if (insideRect(rect, x, z, PLAYER_RADIUS)) return rect.id;
  }
  for (const circle of blockers.circles) {
    if (insideCircle(circle, x, z, PLAYER_RADIUS)) return circle.id;
  }
  return null;
}

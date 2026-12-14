/**
 * 🎯 v3.9.5 — 전투·채집 **자동 조준 보정** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-14 사용자 요청(모바일 액션 RPG 표준):
 *   "캐릭터 정면 부채꼴(±60°) 사거리 안에 몬스터나 채집 노드가 있으면 **가장 가까운 대상**을
 *    살짝 향해 공격/채집이 닿도록 판정을 여유 있게 보정해 헛스윙 스트레스를 줄여라."
 *
 * ## 왜 필요한가
 * - 지금까지 `near()` 는 **방향을 보지 않고** 가까운 대상만 골랐습니다(등 뒤 몬스터도 잡힘).
 * - 그 바깥(4.4m 너머)에 있는 대상은 아무리 정면에 있어도 `휘두르기`(헛스윙)가 나갔습니다.
 * - 손가락으로 조이스틱을 미세 조정하기 어려운 폰에서는 이 "살짝 빗나감"이 가장 큰 스트레스입니다.
 *
 * ## 규칙
 * 1. **정면 부채꼴 ±60°** 안에 있는 대상만 보정 대상입니다(뒤·옆은 그대로 헛스윙 — 의도는 살립니다).
 * 2. 부채꼴 안에서 **가장 가까운 대상 하나**를 고릅니다(거리가 같으면 각도가 작은 쪽).
 * 3. 보정 사거리는 몬스터 **5.2m** · 채집 노드 **3.6m** — 화면의 `near()`(4.4 / 2.6)보다 조금 넉넉합니다.
 * 4. 대상이 `stepIn`(1.9m)보다 멀면 **앞으로 살짝 디뎌**(최대 1.6m) 닿게 합니다 — 순간이동이 아닙니다.
 * 5. 쿨타임 중인 노드·이미 쓰러진 몬스터는 고르지 않습니다(헛버튼 방지).
 *
 * 이 파일은 화면·3D 없이 계산만 하므로 테스트에서 그대로 확인합니다.
 */

/** 자동 조준 값 — 화면과 테스트가 같은 숫자를 봅니다. */
export const AIM = {
  /** 정면 부채꼴 반각(라디안) — 좌우 60° */
  halfAngle: Math.PI / 3,
  /** 몬스터를 향해 손이 닿는 보정 사거리(m) */
  monsterRange: 5.2,
  /** 채집 노드를 향해 손이 닿는 보정 사거리(m) */
  nodeRange: 3.6,
  /** 이보다 멀면 앞으로 살짝 디딥니다(m) */
  stepIn: 1.9,
  /** 디딜 때 한 번에 나아가는 최대 거리(m) — 순간이동 금지 */
  stepMax: 1.6,
} as const;

export type AimKind = "node" | "monster";

export interface AimSpot {
  kind: AimKind;
  id: string;
  x: number;
  z: number;
  /** 노드 쿨타임(초) — 0보다 크면 지금은 캘 수 없습니다 */
  readyIn?: number;
  /** 몬스터 HP — 0 이면 이미 쓰러진 상태 */
  hp?: number;
  /** 사라졌거나 리스폰 대기 중 */
  gone?: boolean;
}

export interface AimPick {
  kind: AimKind;
  id: string;
  x: number;
  z: number;
  /** 나와의 거리(m) */
  distance: number;
  /** 정면과 이루는 각(라디안, 절댓값) */
  angle: number;
}

export interface AimOrigin {
  x: number;
  z: number;
  /** 보는 방향(rad) — 앞 = (sin h, cos h) */
  heading: number;
}

/** 두 점을 잇는 방향(rad) — 화면의 `player.heading` 과 같은 규칙 */
export function headingBetween(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** 두 각의 차이를 -π~π 로 접습니다. */
export function angleDelta(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** 정면 부채꼴 안인가 — 반각 기본 60° */
export function withinCone(facing: number, toTarget: number, halfAngle: number = AIM.halfAngle): boolean {
  if (!Number.isFinite(facing) || !Number.isFinite(toTarget)) return false;
  return Math.abs(angleDelta(toTarget, facing)) <= halfAngle + 1e-6;
}

function rangeFor(kind: AimKind): number {
  return kind === "monster" ? AIM.monsterRange : AIM.nodeRange;
}

/** 화면·테스트가 쓰는 보정 사거리 */
export function aimRange(kind: AimKind): number {
  return rangeFor(kind);
}

/**
 * 지금 때릴 수 있는 **가장 가까운** 대상을 고릅니다.
 * - 부채꼴(±60°) 안 · 보정 사거리 안 · 아직 살아 있는 대상만.
 * - 없으면 `null` (헛스윙 — 아무것도 잃지 않습니다).
 */
export function pickAimTarget(
  origin: AimOrigin,
  spots: readonly AimSpot[],
  options: { halfAngle?: number; monsterRange?: number; nodeRange?: number } = {},
): AimPick | null {
  const halfAngle = options.halfAngle ?? AIM.halfAngle;
  let best: AimPick | null = null;
  for (const spot of spots) {
    if (spot.gone) continue;
    if (spot.kind === "node" && (spot.readyIn ?? 0) > 0) continue;
    if (spot.kind === "monster" && (spot.hp ?? 1) <= 0) continue;
    const distance = Math.hypot(spot.x - origin.x, spot.z - origin.z);
    const range =
      spot.kind === "monster" ? options.monsterRange ?? AIM.monsterRange : options.nodeRange ?? AIM.nodeRange;
    if (distance > range) continue;
    const bearing = headingBetween(origin, spot);
    if (!withinCone(origin.heading, bearing, halfAngle)) continue;
    const angle = Math.abs(angleDelta(bearing, origin.heading));
    if (!best || distance < best.distance - 1e-6 || (Math.abs(distance - best.distance) <= 1e-6 && angle < best.angle)) {
      best = { kind: spot.kind, id: spot.id, x: spot.x, z: spot.z, distance, angle };
    }
  }
  return best;
}

/**
 * 대상에게 닿도록 **살짝 디디는** 자리 — 대상이 `stepIn` 보다 멀 때만 움직입니다.
 * 돌려주는 `stopAt` 은 그 자리에서 멈추는 거리입니다(대상 위로 걸어 들어가지 않음).
 */
export function stepInSpot(
  from: { x: number; z: number },
  target: { x: number; z: number },
  options: { stepIn?: number; stepMax?: number } = {},
): { x: number; z: number; stopAt: number } | null {
  const stepIn = options.stepIn ?? AIM.stepIn;
  const stepMax = options.stepMax ?? AIM.stepMax;
  const distance = Math.hypot(target.x - from.x, target.z - from.z);
  const stopAt = Math.min(stepIn, Math.max(0.4, distance));
  if (distance <= stepIn + 1e-6) return null;
  const go = Math.min(distance - stepIn, stepMax);
  return {
    x: from.x + ((target.x - from.x) / distance) * go,
    z: from.z + ((target.z - from.z) / distance) * go,
    stopAt,
  };
}

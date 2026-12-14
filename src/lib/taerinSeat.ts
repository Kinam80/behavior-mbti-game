/**
 * 🪑 v3.9.7 — **모든 3D 맵 공통 '앉기/일어서기' 규칙** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-15 사용자 지시(실기):
 *   "모든 맵에서 상시 노출되던 '앉기'와 불필요한 '눕기' 버튼은 기본 화면에서 빼 줘.
 *    어떤 건물에 들어가든 의자 가까이 가거나 의자를 눌렀을 때만 '앉기' 문구/버튼이 뜨고,
 *    앉은 상태에서는 '일어서기'로 바뀌어 일어날 수 있게 동일한 규칙으로 연결해 줘."
 *
 * ## 규칙 (이 파일 하나가 기준)
 * 1. 기본 화면에는 앉기·눕기 버튼이 **없습니다**. (`seatChipState` 가 `none`)
 * 2. 의자(또는 앉을 수 있는 가구) **반경 1.35m 안**에 서면 `🪑 앉기` 칩이 뜹니다.
 * 3. 앉은 상태에서는 `🧍 일어서기` 로 바뀌고, 그 자리에서 일어납니다.
 * 4. 앉는 순간 걸어 나가면 자동으로 일어납니다(맵마다 따로 구현하지 않고 `shouldAutoStand`).
 */

/** 앉을 수 있는 것 — 3D 가구의 `kind` 와 같은 이름을 씁니다. */
export type SeatKind = "chair" | "sofa" | "cushion" | "bed";

/** 앉을 수 있는 가구 종류 */
export const SEAT_KINDS: readonly SeatKind[] = ["chair", "sofa", "cushion", "bed"];

/** 의자에 닿는 거리(m). 너무 넓으면 지나가기만 해도 칩이 떠서 1.35m 로 정했습니다. */
export const SEAT_RADIUS = 1.35;

/** 앉을 자리 하나 — 화면(씬)이 월드 좌표를 그대로 넘깁니다. */
export interface SeatSpot {
  id: string;
  kind: SeatKind;
  /** 이름(안내 문구용) */
  label: string;
  x: number;
  z: number;
  /** 앉았을 때 바라볼 방향(라디안, optional) */
  heading?: number;
}

export function isSeatKind(kind: string): kind is SeatKind {
  return (SEAT_KINDS as readonly string[]).includes(kind);
}

/** 가장 가까운 앉을 자리 — 반경 밖이면 null */
export function nearestSeat(
  seats: readonly SeatSpot[],
  x: number,
  z: number,
  radius = SEAT_RADIUS,
): { seat: SeatSpot; distance: number } | null {
  let best: { seat: SeatSpot; distance: number } | null = null;
  for (const seat of seats) {
    const distance = Math.hypot(seat.x - x, seat.z - z);
    if (distance > radius) continue;
    if (!best || distance < best.distance) best = { seat, distance };
  }
  return best;
}

/** 칩이 보여야 하는 상태 — 없으면 `none` */
export type SeatChipState = "none" | "sit" | "stand";

/**
 * 화면이 그릴 칩 상태.
 *
 * @param sitting 지금 앉아 있는가
 * @param near    반경 안의 앉을 자리(있으면)
 */
export function seatChipState(sitting: boolean, near: SeatSpot | null): SeatChipState {
  if (sitting) return "stand";
  return near ? "sit" : "none";
}

/** 칩의 글자·이모지 — 모든 맵이 **같은 문구**를 씁니다 */
export function seatChipLabel(state: SeatChipState): { emoji: string; text: string; aria: string } {
  if (state === "stand") return { emoji: "🧍", text: "일어서기", aria: "일어서기" };
  if (state === "sit") return { emoji: "🪑", text: "앉기", aria: "의자에 앉기" };
  return { emoji: "", text: "", aria: "" };
}

/** 걷기 시작하면 앉아 있던 자리에서 자동으로 일어납니다. */
export function shouldAutoStand(sitting: boolean, moving: boolean): boolean {
  return sitting && moving;
}

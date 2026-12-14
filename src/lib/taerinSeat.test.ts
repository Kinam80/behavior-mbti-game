/**
 * 🪑 v3.9.7 — 공통 '앉기/일어서기' 규칙 검사.
 *
 * 2026-12-15 사용자 지시: "상시 앉기·눕기 버튼은 기본 화면에서 빼고,
 * 의자 가까이 가거나 의자를 눌렀을 때만 앉기 ↔ 일어서기".
 * 그 규칙을 숫자로 못 박아 둡니다(맵마다 다르게 구현되는 것을 막습니다).
 */

import { describe, expect, it } from "vitest";
import {
  SEAT_KINDS,
  SEAT_RADIUS,
  isSeatKind,
  nearestSeat,
  seatChipLabel,
  seatChipState,
  shouldAutoStand,
  type SeatSpot,
} from "./taerinSeat";

const chair: SeatSpot = { id: "chair-1", kind: "chair", label: "의자", x: 0, z: 2 };

describe("🪑 v3.9.7 — 공통 앉기 규칙", () => {
  it("기본 화면에는 앉기 칩이 없습니다(멀리 있으면 none)", () => {
    expect(seatChipState(false, null)).toBe("none");
    expect(nearestSeat([chair], 0, 0)).toBeNull();
  });

  it("반경 1.35m 안에서만 앉을 자리를 찾습니다", () => {
    expect(SEAT_RADIUS).toBeCloseTo(1.35, 3);
    expect(nearestSeat([chair], 0, 0.75)?.seat.id).toBe("chair-1");
    expect(nearestSeat([chair], 0, 2 - 1.4)).toBeNull();
    expect(nearestSeat([chair], 0, 2 - 1.3)?.seat.id).toBe("chair-1");
  });

  it("가까운 의자 하나만 고릅니다", () => {
    const left: SeatSpot = { id: "left", kind: "chair", label: "의자", x: -1, z: 2 };
    const right: SeatSpot = { id: "right", kind: "chair", label: "의자", x: 1, z: 2 };
    expect(nearestSeat([left, right], 0.6, 2)?.seat.id).toBe("right");
    expect(nearestSeat([left, right], -0.6, 2)?.seat.id).toBe("left");
  });

  it("앉은 상태에서는 일어서기로 바뀝니다", () => {
    expect(seatChipState(false, chair)).toBe("sit");
    expect(seatChipState(true, chair)).toBe("stand");
    // 의자에서 멀어져도 앉아 있으면 일어설 수 있어야 합니다
    expect(seatChipState(true, null)).toBe("stand");
    expect(seatChipLabel("sit")).toMatchObject({ emoji: "🪑", text: "앉기" });
    expect(seatChipLabel("stand")).toMatchObject({ emoji: "🧍", text: "일어서기" });
    expect(seatChipLabel("none").text).toBe("");
  });

  it("걸어 나가면 저절로 일어납니다", () => {
    expect(shouldAutoStand(true, true)).toBe(true);
    expect(shouldAutoStand(true, false)).toBe(false);
    expect(shouldAutoStand(false, true)).toBe(false);
  });

  it("앉을 수 있는 가구 종류는 의자·소파·쿠션·침대뿐입니다", () => {
    expect([...SEAT_KINDS]).toEqual(["chair", "sofa", "cushion", "bed"]);
    expect(isSeatKind("chair")).toBe(true);
    expect(isSeatKind("bed")).toBe(true);
    expect(isSeatKind("table")).toBe(false);
    expect(isSeatKind("jukebox")).toBe(false);
  });
});

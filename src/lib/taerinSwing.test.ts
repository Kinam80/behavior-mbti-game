/**
 * ⚔️ v3.9.3 — 칼 휘두르기·채굴 팔 동작 곡선.
 *
 * 2026-12-14 사용자 제보: "사냥터·마을에서 공격하면 손과 팔이 거의 안 움직이거나 툭툭 끊긴다."
 * 규칙으로 못 박아 둡니다 — **0.48~0.55초**, 위 +65° → 아래 -35° → 복귀, 이음매 없는 easeInOut.
 */

import { describe, expect, it } from "vitest";
import {
  SWING_DEG,
  SWING_HIT_AT,
  SWING_SECONDS,
  SWING_TIMING,
  armRaiseDegrees,
  easeInOut,
  swingArmRadians,
  swingPose,
} from "./taerinSwing";
import { ACTION_SECONDS } from "./taerinFieldAction";

describe("⚔️ v3.9.3 — 휘두르기 곡선", () => {
  it("한 주기는 0.48~0.55초입니다", () => {
    for (const seconds of Object.values(SWING_SECONDS)) {
      expect(seconds).toBeGreaterThanOrEqual(0.48);
      expect(seconds).toBeLessThanOrEqual(0.55);
    }
    // 필드 버튼도 같은 값을 씁니다(한곳에서 정함)
    for (const [kind, seconds] of Object.entries(SWING_SECONDS)) {
      expect(ACTION_SECONDS[kind as keyof typeof ACTION_SECONDS]).toBe(seconds);
    }
  });

  it("위 +118° 로 들어 올렸다가 아래 -58° 로 베고 0° 로 돌아옵니다", () => {
    const dur = SWING_SECONDS.attack;
    const rest = swingPose(0, dur);
    expect(rest.deg).toBeCloseTo(SWING_DEG.rest, 5);
    const top = swingPose(dur * SWING_TIMING.raise, dur);
    expect(top.deg).toBeCloseTo(SWING_DEG.up, 4);
    const bottom = swingPose(dur * SWING_HIT_AT, dur);
    expect(bottom.deg).toBeCloseTo(SWING_DEG.down, 4);
    const end = swingPose(dur, dur);
    expect(end.deg).toBeCloseTo(SWING_DEG.rest, 4);
    expect(end.done).toBe(true);
  });

  it("내려치는 순간(hit)은 베기 구간이 끝나는 자리 한 번뿐입니다", () => {
    const dur = SWING_SECONDS.chop;
    expect(swingPose(dur * (SWING_HIT_AT - 0.05), dur).hit).toBe(false);
    expect(swingPose(dur * SWING_HIT_AT, dur).hit).toBe(true);
    expect(swingPose(dur, dur).hit).toBe(true);
  });

  it("구간 경계에서 각도가 튀지 않습니다 — 1프레임(약 16ms) 변화가 30° 를 넘지 않음", () => {
    /* ⚔️ v3.9.7 — 호를 176°(머리 위 → 아래)로 넓혀 프레임당 변화량도 커졌습니다(예전 100° · 20° 기준).
       그래도 **끊김(튐)** 은 없습니다 — 세 구간 모두 easeInOut 이고, 경계에서 값이 이어집니다. */
    const dur = SWING_SECONDS.mine;
    const step = 0.016;
    let previous = swingPose(0, dur).deg;
    let maxJump = 0;
    for (let t = step; t <= dur + step; t += step) {
      const deg = swingPose(t, dur).deg;
      maxJump = Math.max(maxJump, Math.abs(deg - previous));
      previous = deg;
    }
    expect(maxJump).toBeLessThan(30);
    /* 전체 호는 넓고(176°), 프레임 변화는 그 1/6 이하 — 곡선이 매끄럽습니다. */
    const arc = SWING_DEG.up - SWING_DEG.down;
    expect(arc).toBeGreaterThanOrEqual(170);
    expect(maxJump).toBeLessThan(arc / 6);
  });

  it("easeInOut 은 0·1 에서 멈추고 가운데가 가장 빠릅니다", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 5);
    const slow = easeInOut(0.1) - easeInOut(0);
    const fast = easeInOut(0.55) - easeInOut(0.45);
    expect(fast).toBeGreaterThan(slow);
  });

  it("VRM 뼈 각도(라디안)는 위쪽이 +, 아래쪽이 - 입니다", () => {
    const up = swingArmRadians(swingPose(SWING_SECONDS.swing * SWING_TIMING.raise, SWING_SECONDS.swing));
    expect(up.armX).toBeCloseTo((SWING_DEG.up * Math.PI) / 180, 4);
    const down = swingArmRadians(swingPose(SWING_SECONDS.swing * SWING_HIT_AT, SWING_SECONDS.swing));
    expect(down.armX).toBeLessThan(0);
    // 팔꿈치는 들 때 굽고 내려칠 때 펴집니다
    expect(up.elbow).toBeGreaterThan(down.elbow);
  });
});

describe("🫳 v3.9.3 — 팔 각도 재기(검사용)", () => {
  it("팔을 내리면 0°, 앞으로 들면 +, 뒤로 넘어가면 -", () => {
    const facing = { x: 0, z: 1 };
    expect(armRaiseDegrees({ x: 0, y: -1, z: 0 }, facing)).toBeCloseTo(0, 1);
    const raised = { x: 0, y: -Math.cos((65 * Math.PI) / 180), z: Math.sin((65 * Math.PI) / 180) };
    expect(armRaiseDegrees(raised, facing)).toBeCloseTo(65, 1);
    const back = { x: 0, y: -Math.cos((35 * Math.PI) / 180), z: -Math.sin((35 * Math.PI) / 180) };
    expect(armRaiseDegrees(back, facing)).toBeCloseTo(-35, 1);
  });

  it("길이가 0 인 벡터는 0° 로 안전하게 돌려줍니다", () => {
    expect(armRaiseDegrees({ x: 0, y: 0, z: 0 }, { x: 0, z: 1 })).toBe(0);
  });
});

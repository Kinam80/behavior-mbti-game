/**
 * ⚔️ v3.16.1 — 칼 휘두르기 곡선 (**위에서 아래로 내려베기** · 한 단계 빠르게).
 *
 * 2026-12-17 제보(`#20869`)
 *  - "지금은 팔/칼을 아래에서 위로 찌르거나 치켜드는 형태인데, 위에서 아래로 시원하게 내려찍고 베는 모션으로."
 *  - "뚱, 뚱, 뚱 하고 너무 느리게 휘둘러진다 — 애니메이션 속도와 연타 템포를 한 단계 더."
 *
 * 규칙으로 못 박아 둡니다 — **0.34~0.55초**, 머리 위 +158° → 몸 앞·아래 +24° → 0° 복귀,
 * 모든 구간 easeInOut 이고, 베는 동안 팔이 **몸 뒤로 넘어가지 않습니다**(예전 -58° 가 "치켜드는" 원인).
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

describe("⚔️ v3.16.1 — 휘두르기 곡선", () => {
  it("한 주기는 0.34~0.55초이고, 칼질(attack)은 0.4초로 빨라졌다", () => {
    for (const seconds of Object.values(SWING_SECONDS)) {
      expect(seconds).toBeGreaterThanOrEqual(0.34);
      expect(seconds).toBeLessThanOrEqual(0.55);
    }
    /* ⚔️ v3.16.1 — "뚱, 뚱, 뚱" 소리가 나던 0.5초에서 한 단계 올렸습니다. */
    expect(SWING_SECONDS.attack).toBeLessThanOrEqual(0.4);
    expect(SWING_SECONDS.attack).toBeLessThan(0.5);
    // 필드 버튼도 같은 값을 씁니다(한곳에서 정함)
    for (const [kind, seconds] of Object.entries(SWING_SECONDS)) {
      expect(ACTION_SECONDS[kind as keyof typeof ACTION_SECONDS]).toBe(seconds);
    }
  });

  it("머리 위 +158° 로 치켜들었다가 몸 앞·아래 +24° 로 내려베고 0° 로 돌아옵니다", () => {
    const dur = SWING_SECONDS.attack;
    const rest = swingPose(0, dur);
    expect(rest.deg).toBeCloseTo(SWING_DEG.rest, 5);
    const top = swingPose(dur * SWING_TIMING.raise, dur);
    expect(top.deg).toBeCloseTo(SWING_DEG.up, 4);
    expect(top.deg).toBeGreaterThan(150);
    const bottom = swingPose(dur * SWING_HIT_AT, dur);
    expect(bottom.deg).toBeCloseTo(SWING_DEG.down, 4);
    /* 🔑 내려치는 자리는 **몸 앞**(+)입니다 — 몸 뒤(-)로 넘어가면 "아래에서 위로 치켜드는" 동작이 됩니다. */
    expect(bottom.deg).toBeGreaterThan(0);
    expect(bottom.deg).toBeLessThan(40);
    const end = swingPose(dur, dur);
    expect(end.deg).toBeCloseTo(SWING_DEG.rest, 4);
    expect(end.done).toBe(true);
  });

  it("베는 동안 팔이 몸 뒤로 넘어가지 않습니다 (위 → 아래 한 방향)", () => {
    const dur = SWING_SECONDS.attack;
    let previous = swingPose(0, dur).deg;
    for (let t = 0; t < dur * SWING_HIT_AT; t += dur / 240) {
      const deg = swingPose(t, dur).deg;
      /* 들기 구간은 올라가고(증가), 베기 구간은 내려옵니다(감소) — 방향이 한 번만 바뀝니다. */
      if (t > 0) expect(deg).toBeGreaterThanOrEqual(-0.001);
      previous = deg;
    }
    expect(previous).toBeGreaterThan(SWING_DEG.down - 2);
    expect(previous).toBeLessThanOrEqual(SWING_DEG.down + 2);
    /* 들기 정점이 내려치는 자리보다 **훨씬 위** — 시원한 내려베기의 핵심입니다. */
    expect(SWING_DEG.up - SWING_DEG.down).toBeGreaterThanOrEqual(120);
  });

  it("내려치는 순간(hit)은 베기 구간이 끝나는 자리 한 번뿐입니다", () => {
    const dur = SWING_SECONDS.chop;
    expect(swingPose(dur * (SWING_HIT_AT - 0.05), dur).hit).toBe(false);
    expect(swingPose(dur * SWING_HIT_AT, dur).hit).toBe(true);
    expect(swingPose(dur, dur).hit).toBe(true);
  });

  it("구간 경계에서 각도가 튀지 않습니다 — 1프레임(약 16ms) 변화가 40° 를 넘지 않음", () => {
    const dur = SWING_SECONDS.mine;
    const step = 0.016;
    let previous = swingPose(0, dur).deg;
    let maxJump = 0;
    for (let t = step; t <= dur + step; t += step) {
      const deg = swingPose(t, dur).deg;
      maxJump = Math.max(maxJump, Math.abs(deg - previous));
      previous = deg;
    }
    /* ⚔️ v3.16.1 — 한 주기가 0.4초로 짧아져 **들기(0.1초)가 가장 빠른 구간**입니다(약 36°/프레임).
       그래도 easeInOut 이라 경계에서 꺾이지 않고, 세 구간 값이 이어집니다. */
    expect(maxJump).toBeLessThan(40);
    const arc = SWING_DEG.up - SWING_DEG.down;
    expect(arc).toBeGreaterThanOrEqual(120);
    expect(maxJump).toBeLessThan(arc / 3);
  });

  it("easeInOut 은 0·1 에서 멈추고 가운데가 가장 빠릅니다", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 5);
    const slow = easeInOut(0.1) - easeInOut(0);
    const fast = easeInOut(0.55) - easeInOut(0.45);
    expect(fast).toBeGreaterThan(slow);
  });

  it("VRM 뼈 각도(라디안) — 위가 크게 +, 내려치는 자리는 작은 +", () => {
    const up = swingArmRadians(swingPose(SWING_SECONDS.swing * SWING_TIMING.raise, SWING_SECONDS.swing));
    expect(up.armX).toBeCloseTo((SWING_DEG.up * Math.PI) / 180, 4);
    const down = swingArmRadians(swingPose(SWING_SECONDS.swing * SWING_HIT_AT, SWING_SECONDS.swing));
    expect(down.armX).toBeGreaterThan(0);
    expect(down.armX).toBeLessThan(up.armX / 3);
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

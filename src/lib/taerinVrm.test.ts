import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { armDownRotation } from "./taerinVrm";

/**
 * 🧍 VRM T포즈 해제 검사 (v3.8.0).
 *
 * 2026-12-13 사용자 지적 — "왜 양팔을 벌리고 있느냐(T포즈), 자연스럽게 팔을 내려야지."
 * VRM 0.x 모델은 어깨에서 팔이 수평으로 뻗은 T포즈이므로, 어깨→팔꿈치 방향을
 * 아래(살짝 바깥)로 돌려야 합니다. 좌우 어느 쪽이든, 모델이 살짝 기울어 있어도
 * 결과 방향은 **아래쪽**이어야 합니다.
 */
function applied(rest: [number, number, number]): THREE.Vector3 {
  const dir = new THREE.Vector3(...rest);
  const spin = armDownRotation(dir);
  expect(spin).not.toBeNull();
  return dir.clone().normalize().applyQuaternion(spin!);
}

describe("🧍 VRM 팔 내리기 — T포즈 해제", () => {
  it("왼팔(+X T포즈)은 아래·바깥으로 내려온다", () => {
    const out = applied([1, 0, 0]);
    expect(out.y).toBeLessThan(-0.9);
    expect(out.x).toBeGreaterThan(0.15);
    expect(Math.abs(out.x)).toBeLessThan(0.4);
  });

  it("오른팔(-X T포즈)도 아래·바깥으로 내려온다", () => {
    const out = applied([-1, 0, 0]);
    expect(out.y).toBeLessThan(-0.9);
    expect(out.x).toBeLessThan(-0.15);
    expect(Math.abs(out.x)).toBeLessThan(0.4);
  });

  it("살짝 기울거나 앞뒤로 어긋난 어깨도 아래로 내려온다", () => {
    for (const rest of [
      [1, 0.18, 0.12],
      [-1, 0.18, -0.12],
      [0.92, -0.1, 0.25],
    ] as [number, number, number][]) {
      const out = applied(rest);
      expect(out.y).toBeLessThan(-0.85);
      // 몸을 뚫지 않게 바깥쪽 성분이 남아 있다
      expect(Math.sign(out.x)).toBe(Math.sign(rest[0]) || 1);
    }
  });

  it("길이가 0 인 어깨는 건드리지 않는다(회전 없음)", () => {
    expect(armDownRotation(new THREE.Vector3(0, 0, 0))).toBeNull();
  });

  it("내린 각도는 65~80도 사이 — 너무 세우지도, 몸에 붙이지도 않는다", () => {
    const out = applied([1, 0, 0]);
    const degrees = (Math.asin(Math.min(1, Math.abs(out.y))) * 180) / Math.PI;
    expect(degrees).toBeGreaterThan(65);
    expect(degrees).toBeLessThan(80);
  });
});

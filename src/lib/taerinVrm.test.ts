import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { aimInHand, armDownRotation } from "./taerinVrm";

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

/**
 * 🞞 v3.9.0 — 2026-12-14 사용자 제보: "VRM 이 칼을 역수(칼날이 등 뒤)로 쥔다".
 * 로폴리 인형 손의 고정 각도(rotation.x=1.42)는 VRM 손뼈 축에서 등 뒤를 향했습니다.
 * `aimInHand` 는 손뼈가 어떻게 돌아가 있든 칼날(로컬 +Y)이 지정한 월드 방향을 향하게 합니다.
 */
describe("🗡 VRM 손 그립 — 역수 그립 방지", () => {
  const bladeDirection = (blade: THREE.Object3D): THREE.Vector3 =>
    new THREE.Vector3(0, 1, 0).applyQuaternion(blade.getWorldQuaternion(new THREE.Quaternion())).normalize();

  it("손뼈가 어떤 방향으로 돌아가 있어도 칼날은 위·앞을 향한다", () => {
    for (const rot of [
      [0, 0, 0],
      [1.42, 0, -0.3],
      [0.3, 1.2, -0.4],
      [-1.1, 2.4, 0.9],
    ] as [number, number, number][]) {
      const scene = new THREE.Object3D();
      scene.rotation.y = Math.PI; // 캐릭터가 -Z 를 보고 서 있음
      const hand = new THREE.Object3D();
      hand.rotation.set(rot[0], rot[1], rot[2]);
      scene.add(hand);
      const blade = new THREE.Object3D();
      hand.add(blade);
      scene.updateMatrixWorld(true);

      // 위(+1) + 앞(-Z) 으로 살짝
      const aim = new THREE.Vector3(0, 1, -0.28).normalize();
      aimInHand(blade, hand, aim);
      scene.updateMatrixWorld(true);

      const dir = bladeDirection(blade);
      expect(dir.dot(aim)).toBeGreaterThan(0.999); // 1도 이내
      expect(dir.y).toBeGreaterThan(0.9); // 위로
      expect(dir.z).toBeLessThan(-0.2); // 등 뒤(+Z) 가 아니라 앞(-Z)
    }
  });

  it("손이 옆으로 누워 있어도(걷기 스윙) 결과는 같다 — 자세가 바뀌면 칼도 같이 돈다", () => {
    const scene = new THREE.Object3D();
    const hand = new THREE.Object3D();
    scene.add(hand);
    const blade = new THREE.Object3D();
    hand.add(blade);
    scene.updateMatrixWorld(true);
    const aim = new THREE.Vector3(0, 1, 0);
    aimInHand(blade, hand, aim);
    scene.updateMatrixWorld(true);
    const before = bladeDirection(blade);
    expect(before.y).toBeGreaterThan(0.999);

    hand.rotation.z = 0.8; // 팔을 휘두름
    scene.updateMatrixWorld(true);
    const after = bladeDirection(blade);
    const turned = before.angleTo(after);
    expect(turned).toBeGreaterThan(0.5); // 손과 함께 돈다(고정 각도처럼 어긋나지 않음)
  });

  it("방향이 0 이어도 터지지 않고 위로 쥔다", () => {
    const hand = new THREE.Object3D();
    const blade = new THREE.Object3D();
    hand.add(blade);
    hand.updateMatrixWorld(true);
    aimInHand(blade, hand, new THREE.Vector3(0, 0, 0));
    hand.updateMatrixWorld(true);
    expect(bladeDirection(blade).y).toBeGreaterThan(0.99);
  });
});

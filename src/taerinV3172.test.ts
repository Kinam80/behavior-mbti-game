/**
 * 🌙 v3.17.2 — 칼질 반달 검기(`taerinSlash3D`)가 **캐릭터 정면(+칼 궤적)** 을 향하는지 숫자로 확인합니다.
 *
 * 2026-12-18 권기남 님 제보(실기 프레임 `f18`): 캐릭터가 몬스터(왼쪽-아래)를 보고 내려치는 순간,
 * 반달 검기의 **볼록한 바깥날이 등 뒤/오른쪽**을 향해 `)` 모양으로 반대로 그려졌습니다.
 *
 * 원인: `play()` 가 정면 각도(`rotateZ(atan2(my,mx))`)를 맞춰도, 다음 프레임의 `update()` 가
 *       `quaternion.copy(baseQuat); rotateZ(spin)` 으로 그 각도를 덮어썼습니다(팔로스루 각만 남음).
 * 규칙: 바깥날(`bulge`, local +x) 방향은 **캐릭터 `heading` 만으로**(`slashBulge`) 정합니다.
 *       카메라는 바깥날 축 둘레의 기울기(roll)만 정하므로, 어느 시점·어느 방향에서도 뒤집히지 않습니다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import slash3dSource from "./lib/taerinSlash3D.ts?raw";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import {
  SLASH_AHEAD,
  SLASH_RISE,
  crescentGeometry,
  createSlashArc,
  slashBulge,
  slashFrame,
} from "./lib/taerinSlash3D";

const HEADINGS: Array<[string, number]> = [
  ["f18 왼쪽-아래", -Math.PI / 4],
  ["오른쪽", Math.PI / 2],
  ["앞(카메라 정면)", 0],
  ["뒤(카메라 등짐)", Math.PI],
  ["왼쪽", -Math.PI / 2],
  ["대각선 무작위", 2.21],
];

const CAMERAS: Array<[string, THREE.Vector3]> = [
  ["카메라 등 뒤(+z)", new THREE.Vector3(0, 4.2, 2.9)],
  ["카메라 앞(+z 반대)", new THREE.Vector3(0, 4.2, -6.5)],
  ["카메라 왼쪽", new THREE.Vector3(-7, 4, 0)],
  ["카메라 오른쪽", new THREE.Vector3(7, 4, 0)],
];

/** 그룹의 local +x(반달의 볼록한 바깥날 중심)가 월드에서 향하는 방향 */
function bulgeOf(arc: ReturnType<typeof createSlashArc>): THREE.Vector3 {
  return new THREE.Vector3(1, 0, 0).applyQuaternion(arc.group.quaternion).normalize();
}
/** 그룹의 local +z(검기 평면의 법선)가 월드에서 향하는 방향 */
function normalOf(arc: ReturnType<typeof createSlashArc>): THREE.Vector3 {
  return new THREE.Vector3(0, 0, 1).applyQuaternion(arc.group.quaternion).normalize();
}

describe("🌙 v3.17.2 바깥날 방향 — 캐릭터 heading 만으로 정면을 향한다", () => {
  it.each(HEADINGS)("%s — 볼록한 바깥날(bulge)이 정면과 같은 쪽(전방 성분 ≥ 0.95)", (_name, heading) => {
    const { forward, bulge } = slashBulge(heading);
    expect(bulge.length()).toBeCloseTo(1, 5);
    /* 볼록한 바깥날(local +x)은 정면(+살짝 위) — 절대 뒤집히지 않는다 */
    expect(bulge.dot(forward)).toBeGreaterThan(0.95);
    /* 수평 성분은 정면과 같은 방향 */
    const flat = new THREE.Vector3(bulge.x, 0, bulge.z).normalize();
    expect(flat.dot(forward)).toBeGreaterThan(0.999);
    /* 살짝 위(칼이 머리 위에서 앞·아래로 내려오는 궤적의 중간) — 크면 카메라를 정면으로 가려 선이 된다 */
    expect(bulge.y).toBeGreaterThan(0.1);
    expect(bulge.y).toBeLessThan(0.45);
    expect(SLASH_RISE).toBeLessThan(0.4);
  });

  it.each(HEADINGS)("%s — 시점이 어디에 있든 바깥날 방향은 똑같다(뒤집힘 0)", (_name, heading) => {
    const reference = slashBulge(heading).bulge;
    for (const [_camName, camPos] of CAMERAS) {
      const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
      cam.position.copy(camPos);
      const frame = slashFrame(heading, cam, new THREE.Vector3(0, 1, 0));
      expect(frame.bulge.dot(reference)).toBeCloseTo(1, 6);
      /* 세 축은 단위 길이 · 서로 수직 · 오른손 좌표계 */
      expect(frame.bulge.length()).toBeCloseTo(1, 5);
      expect(frame.up.length()).toBeCloseTo(1, 5);
      expect(frame.normal.length()).toBeCloseTo(1, 5);
      expect(frame.bulge.dot(frame.up)).toBeCloseTo(0, 5);
      expect(frame.bulge.dot(frame.normal)).toBeCloseTo(0, 5);
      expect(frame.up.dot(frame.normal)).toBeCloseTo(0, 5);
      const cross = new THREE.Vector3().crossVectors(frame.bulge, frame.up);
      expect(cross.dot(frame.normal)).toBeCloseTo(1, 5);
    }
  });

  it.each(CAMERAS)("%s — 평면은 바깥날 축을 품은 채 시점 쪽으로 열려 선으로 사라지지 않는다", (_camName, camPos) => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    cam.position.copy(camPos);
    for (const [_name, heading] of HEADINGS.slice(0, 4)) {
      const frame = slashFrame(heading, cam, new THREE.Vector3(0, 1, 0));
      const toCam = camPos.clone().sub(new THREE.Vector3(0, 1, 0)).normalize();
      /* 법선이 시점을 향할수록 잘 보인다 — 바깥날 방향이 시점과 겹치지 않는 한 충분히 열린다 */
      const facing = Math.abs(frame.normal.dot(toCam));
      const alongBulge = Math.abs(frame.bulge.dot(toCam));
      if (alongBulge < 0.9) expect(facing).toBeGreaterThan(0.3);
    }
  });
});

describe("🌙 v3.17.2 play → update 뒤에도 방향이 유지된다(덮어쓰기 버그 재발 방지)", () => {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 4.2, 2.9);

  it.each(HEADINGS)("%s — update 프레임이 지나도 바깥날이 정면을 향한다", (_name, heading) => {
    const scene = new THREE.Scene();
    const arc = createSlashArc(scene, camera);
    arc.play({ x: 1, z: 2, heading, y: 1.0, scale: 1.05 });
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));

    /* play 직후 */
    expect(bulgeOf(arc).dot(forward)).toBeGreaterThan(0.9);
    /* update() 가 여러 번 돈 뒤에도(팔로스루 회전만 더해진다) 정면 성분이 남아 있다 */
    for (const dt of [0.02, 0.02, 0.05, 0.05, 0.05]) {
      arc.update(dt);
      if (!arc.state().visible) break;
      expect(bulgeOf(arc).dot(forward)).toBeGreaterThan(0.6);
    }
    arc.dispose();
  });

  it("시점이 반대여도(카메라를 캐릭터 앞으로) 검기의 바깥날은 그대로 정면이다", () => {
    const heading = 0.7;
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const front = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    front.position.set(0, 4.2, -6.5);
    const behind = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    behind.position.set(0, 4.2, 2.9);
    const a = createSlashArc(new THREE.Scene(), front);
    const b = createSlashArc(new THREE.Scene(), behind);
    a.play({ x: 0, z: 0, heading });
    b.play({ x: 0, z: 0, heading });
    expect(bulgeOf(a).dot(forward)).toBeGreaterThan(0.95);
    expect(bulgeOf(b).dot(forward)).toBeGreaterThan(0.95);
    expect(bulgeOf(a).dot(bulgeOf(b))).toBeGreaterThan(0.999);
    /* 법선은 서로 다른 쪽(시점 쪽)을 향하지만, 바깥날 방향은 같다 */
    expect(Math.abs(normalOf(a).dot(normalOf(b)))).toBeLessThan(0.99);
    a.dispose();
    b.dispose();
  });

  it("검기 중심은 캐릭터 몸(앞으로 0.12m) — 예전처럼 0.85m 앞에 떠 있지 않다", () => {
    const scene = new THREE.Scene();
    const arc = createSlashArc(scene, null);
    const heading = -Math.PI / 4;
    arc.play({ x: 3, z: -4, heading, y: 1.0 });
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const offset = arc.group.position.clone().sub(new THREE.Vector3(3, 1.0, -4));
    expect(offset.length()).toBeCloseTo(SLASH_AHEAD, 4);
    expect(offset.clone().normalize().dot(forward)).toBeGreaterThan(0.99);
    expect(arc.state().at).toEqual({ x: 3, y: 1.0, z: -4 });
    arc.dispose();
  });

  it("update() 는 baseQuat 을 덮어쓰지 않고 그 위에 rotateZ(spin) 만 더한다", () => {
    const update = slash3dSource.slice(slash3dSource.indexOf("function update("));
    expect(update).toContain("group.quaternion.copy(baseQuat);");
    expect(update).toContain("group.rotateZ(spin);");
    /* play 에서 atan2 로 각도를 따로 더하던 v3.17.1 방식은 사라졌다 */
    expect(slash3dSource).not.toContain("Math.atan2(my, mx)");
    expect(slash3dSource).toContain("const frame = slashFrame(opts.heading, camera, group.position);");
    expect(slash3dSource).toContain("makeBasis(frame.bulge, frame.up, frame.normal)");
    /* 바깥날 방향 함수는 카메라를 인자로 받지 않는다 */
    expect(slash3dSource).toContain("export function slashBulge(heading: number)");
  });
});

describe("🌙 v3.17.2 초승달 — 볼록한 바깥날이 local +x, 오목한 안쪽이 캐릭터 쪽", () => {
  it("가운데(각 0 = local +x)에서 바깥 반지름이 가장 크고, 안쪽 호는 반지름이 일정하다", () => {
    const geometry = crescentGeometry(16);
    const position = geometry.getAttribute("position");
    /* 정점 짝: [안쪽, 바깥쪽] × (segments+1) */
    const mid = 16 / 2; // 가운데 = 각도 0
    const innerMid = Math.hypot(position.getX(mid * 2), position.getY(mid * 2));
    const outerMid = Math.hypot(position.getX(mid * 2 + 1), position.getY(mid * 2 + 1));
    expect(position.getX(mid * 2 + 1)).toBeGreaterThan(0); // local +x 쪽
    expect(outerMid).toBeGreaterThan(innerMid * 1.5);
    /* 안쪽 호는 모든 각도에서 같은 반지름(오목한 원호) */
    for (let i = 0; i <= 16; i += 1) {
      const rIn = Math.hypot(position.getX(i * 2), position.getY(i * 2));
      expect(rIn).toBeCloseTo(innerMid, 4);
    }
  });
});

describe("🏷️ v3.17.2 버전", () => {
  it("버전 배지는 v3.17.2, 노트에 검기 방향 수정이 적힌다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.17.2");
    expect(TAERIN_VERSION_NOTE).toContain("검기");
  });
});

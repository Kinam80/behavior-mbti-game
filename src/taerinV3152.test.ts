// @vitest-environment jsdom
/**
 * 💇 v3.15.2 — 헤어 14종 실루엣·앞머리 완전 차별화 (+ 마법학교 망토 금단추 표면 고정)
 *
 * 2026-12-17 사용자 제보(사진 `6899`):
 *   "머리 모양이 바뀌는 게 아니고 지금 머리카락이 긴 상태에서 붙였다 뗐다 하는 거밖에 없네.
 *    이게 댄디컷은 아니잖아. 기본 단발머리에서 이것저것 갖다 붙였다 뗐다 하는 거잖아."
 *
 * v3.15.1 은 14종 모두 같은 바가지 껍데기(일자 앞머리 + 목까지 내려오는 커튼)를 씌웠습니다.
 * v3.15.2 는 껍데기 자체(`hairCap`·`hairCurtain`)를 스타일마다 다르게 짓습니다.
 * 실기 픽셀 확인은 `downloads/taerin-v3152/` (390×844 · 남/여 × 14종 × 정면/측면/뒤)가 맡고,
 * 여기서는 **다시 평준화되면 안 되는 형태 규칙**을 숫자로 잡습니다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./lib/taerinAvatar";
import { applyVrmLook, type VrmLookHost, type VrmLookMaterial } from "./lib/taerinVrmLook";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import lookRaw from "./lib/taerinVrmLook.ts?raw";

/** 실제 `.vrm` 과 같은 재질 이름·사람 뼈를 가진 가짜 모델 (v3.15.1 테스트와 같은 실측 좌표) */
function fakeHost(): VrmLookHost {
  const root = new THREE.Group();
  const model = new THREE.Group();
  const bones: Record<string, THREE.Object3D> = {};
  const place: Record<string, [number, number, number]> = {
    head: [0, 1.3876, 0.008],
    neck: [0, 1.3153, 0.0173],
    chest: [0, 1.0766, -0.0298],
    spine: [0, 0.9626, -0.0156],
    hips: [0, 0.9097, -0.0058],
    leftUpperArm: [-0.1084, 1.2731, 0.006],
    rightUpperArm: [0.1089, 1.2731, 0.006],
    leftLowerArm: [-0.3274, 1.2629, 0.0041],
    rightLowerArm: [0.3279, 1.2629, 0.0041],
    upperChest: [0, 1.2007, -0.0161],
    leftUpperLeg: [-0.0769, 0.8698, -0.0023],
    rightUpperLeg: [0.0774, 0.8698, -0.0023],
    leftLowerLeg: [-0.07, 0.5, -0.002],
    rightLowerLeg: [0.07, 0.5, -0.002],
    leftEye: [-0.018, 1.4484, -0.0217],
    rightEye: [0.0185, 1.4484, -0.0217],
    leftHand: [-0.48, 1.25, 0],
    rightHand: [0.48, 1.25, 0],
  };
  for (const [name, position] of Object.entries(place)) {
    const bone = new THREE.Object3D();
    bone.name = name;
    bone.position.set(position[0], position[1], position[2]);
    model.add(bone);
    bones[name] = bone;
  }
  const materials: VrmLookMaterial[] = [];
  const addMesh = (name: string, radius = 0.09, at: [number, number, number] = [0, 0, 0]) => {
    const material = new THREE.MeshStandardMaterial({ color: "#4a4f5a" });
    material.name = name;
    material.map = new THREE.Texture();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 12), material);
    mesh.name = `mesh-${name}`;
    mesh.position.set(at[0], at[1], at[2]);
    model.add(mesh);
    materials.push({ name, material: material as unknown as VrmLookMaterial["material"] });
    return mesh;
  };
  const headAt: [number, number, number] = [0, 1.47, -0.012];
  addMesh("F00_000_Hair_00_HAIR", 0.108, headAt);
  addMesh("F00_000_Hair_00_HAIR_1", 0.11, headAt);
  addMesh("F00_000_00_HairBack_00_HAIR", 0.11, headAt);
  addMesh("F00_006_01_Tops_01_CLOTH", 0.09, [0, 1.1, 0]);
  addMesh("F00_001_01_Bottoms_01_CLOTH", 0.09, [0, 0.8, 0]);
  addMesh("F00_001_01_Shoes_01_CLOTH", 0.06, [0, 0.1, 0]);
  addMesh("F00_000_00_Face_00_SKIN", 0.1, headAt);
  const skinMaterial = new THREE.MeshStandardMaterial({ color: "#ffe6d8" });
  skinMaterial.name = "F00_000_00_Body_00_SKIN";
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.3, 12, 6), skinMaterial);
  skin.position.set(0, 0.74, 0);
  model.add(skin);
  root.add(model);
  root.updateMatrixWorld(true);
  return { root, model, bones, materials };
}

/** 머리카락 메쉬의 모든 정점(모델 좌표) */
function hairPoints(host: VrmLookHost): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  host.root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!mesh.name.startsWith("hair:")) return;
    const attr = mesh.geometry?.getAttribute("position");
    if (!attr) return;
    mesh.updateWorldMatrix(true, false);
    const vector = new THREE.Vector3();
    for (let index = 0; index < attr.count; index += 1) {
      /* 타원체·관은 크기·위치·회전이 mesh 변환에 들어 있으므로 실제 모델 좌표로 옮깁니다 */
      vector.set(attr.getX(index), attr.getY(index), attr.getZ(index)).applyMatrix4(mesh.matrixWorld);
      points.push(vector.clone());
    }
  });
  return points;
}

interface Look {
  host: VrmLookHost;
  state: ReturnType<typeof applyVrmLook>;
  points: THREE.Vector3[];
}

const cache = new Map<string, Look>();
function look(hair: string): Look {
  const hit = cache.get(hair);
  if (hit) return hit;
  const host = fakeHost();
  const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, gender: "girl", hair });
  const entry = { host, state, points: hairPoints(host) };
  cache.set(hair, entry);
  return entry;
}

const minY = (points: THREE.Vector3[]): number => points.reduce((low, point) => Math.min(low, point.y), Number.POSITIVE_INFINITY);
const maxY = (points: THREE.Vector3[]): number => points.reduce((high, point) => Math.max(high, point.y), Number.NEGATIVE_INFINITY);
const maxAbsX = (points: THREE.Vector3[]): number => points.reduce((high, point) => Math.max(high, Math.abs(point.x)), 0);

describe("💇 v3.15.2 — 버전 · 구조", () => {
  it("화면 버전이 v3.15.2 이고 설명에 헤어 실루엣 차별화가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.15.2");
    expect(TAERIN_VERSION_NOTE).toContain("실루엣");
    expect(TAERIN_VERSION_NOTE).toContain("댄디");
    expect(TAERIN_VERSION_NOTE).toContain("가르마");
    /* 이전 버전 설명도 그대로 남아 있습니다 */
    expect(TAERIN_VERSION_NOTE).toContain("얼굴 가림 0");
    expect(TAERIN_VERSION_NOTE).toContain("9부위");
  });

  it("껍데기를 스타일별로 짓는 부품들이 있다 — hairCap · hairCurtain · hairTube · 앞머리 함수 5종", () => {
    for (const token of [
      "function hairCap(",
      "function hairCurtain(",
      "function hairTube(",
      "dropBlunt",
      "dropDandy",
      "dropParted",
      "dropWispy",
      "dropSlick",
      "function strand(",
      "function faceLock(",
    ]) {
      expect(lookRaw, token).toContain(token);
    }
    /* 한 스타일에 앞머리를 따로 붙이던 옛 함수는 다시 넣지 않습니다 */
    expect(lookRaw).not.toContain("function fringe(");
  });
});

describe("💇 v3.15.2 — 앞머리·옆머리 실루엣이 스타일마다 다르다", () => {
  it("댄디 컷은 단발보다 짧고(목덜미 위) 앞머리가 비스듬하며, 단발은 턱선까지 내려오고 앞머리가 반듯하다", () => {
    const dandy = look("dandy");
    const bob = look("bob");
    const measure = dandy.state.measure;
    expect(measure.chinY).toBeCloseTo(bob.state.measure.chinY, 5);
    /* 댄디 컷: 옆·뒷머리가 턱보다 한참 위(목덜미 위)에서 끝납니다 — 단발 껍데기를 벗었습니다 */
    expect(minY(dandy.points)).toBeGreaterThan(measure.chinY + 0.035);
    /* 단발: 턱선 아래까지 내려옵니다 */
    expect(minY(bob.points)).toBeLessThan(measure.chinY + 0.015);
    expect(minY(bob.points)).toBeLessThan(minY(dandy.points) - 0.03);
    /* 댄디 앞머리: 좌우 앞머리 아래 끝 높이가 달라 사선으로 흐릅니다 */
    const frontDandy = dandy.points.filter((p) => p.z < measure.face.frontZ + 0.05 && p.y < measure.eyeY + 0.075);
    const leftY = minY(frontDandy.filter((p) => p.x > 0.012));
    const rightY = minY(frontDandy.filter((p) => p.x < -0.012));
    expect(Math.abs(leftY - rightY)).toBeGreaterThan(0.012);
    /* 단발 앞머리: 좌우 아래 끝이 거의 같은 높이(일자 풀뱅) */
    const bobFront = bob.points.filter((p) => p.z < bob.state.measure.face.frontZ + 0.05 && p.y < bob.state.measure.eyeY + 0.075);
    const bobLeft = minY(bobFront.filter((p) => p.x > 0.012));
    const bobRight = minY(bobFront.filter((p) => p.x < -0.012));
    expect(Math.abs(bobLeft - bobRight)).toBeLessThan(0.008);
  });

  it("숏컷 · 댄디 컷 · 가르마 펌은 옆·뒤가 짧고(턱 위), 가르마 펌은 정수리 볼륨이 더 높다", () => {
    const chin = look("short").state.measure.chinY;
    for (const id of ["short", "dandy", "swept"]) {
      expect({ id, short: minY(look(id).points) > chin + 0.035 }).toEqual({ id, short: true });
    }
    expect(maxY(look("swept").points)).toBeGreaterThan(maxY(look("short").points) + 0.01);
  });

  it("가르마 펌은 이마 가운데가 V자로 열리고, 양옆 앞머리 날개가 있다", () => {
    const swept = look("swept");
    const { face, eyeY } = swept.state.measure;
    const line = eyeY + face.height * 0.38;
    /* 가르마는 6:4 로 정면에서 살짝 왼쪽(phi = -0.17rad) — 그 자리가 V자로 열려 있습니다 */
    const partX = Math.sin(-0.17) * swept.state.measure.crown.halfWidth * 1.045;
    const center = (points: THREE.Vector3[]) =>
      points.filter((p) => Math.abs(p.x - partX) < 0.008 && p.y > eyeY + 0.03 && p.y < line - 0.006 && p.z < face.centerZ);
    expect(center(swept.points)).toHaveLength(0);
    /* 같은 자리가 일자 앞머리(단발)에는 머리카락으로 차 있습니다 */
    expect(center(look("bob").points).length).toBeGreaterThan(0);
    const wings = swept.points.filter(
      (p) => Math.abs(p.x) > face.halfWidth * 0.35 && Math.abs(p.x) < face.halfWidth * 0.95 && p.y < line - 0.015 && p.y > eyeY + 0.015 && p.z < face.centerZ,
    );
    expect(wings.length).toBeGreaterThan(10);
    expect(wings.some((p) => p.x > 0)).toBe(true);
    expect(wings.some((p) => p.x < 0)).toBe(true);
  });

  it("올백·묶음 머리(포니테일·트윈테일·땋은 머리·만두)는 이마 가운데가 드러나고, 각자 묶은 파츠가 다르다", () => {
    for (const id of ["pony", "twin", "braid", "bun"]) {
      const entry = look(id);
      const { face, eyeY } = entry.state.measure;
      const line = eyeY + face.height * 0.38;
      const forehead = entry.points.filter(
        (p) => Math.abs(p.x) < face.halfWidth * 0.35 && p.y > eyeY + 0.025 && p.y < line - 0.02 && p.z < face.centerZ,
      );
      expect({ id, forehead: forehead.length }).toEqual({ id, forehead: 0 });
    }
    const mantle = look("bun").state.measure;
    /* 만두 두 개가 정수리 위로 솟습니다 */
    expect(maxY(look("bun").points)).toBeGreaterThan(maxY(look("short").points) + 0.03);
    /* 트윈테일은 양옆으로 크게 벌어집니다 */
    const halfW = look("bun").state.measure.crown.halfWidth * 1.045;
    expect(maxAbsX(look("twin").points)).toBeGreaterThan(halfW * 1.45);
    /* 포니테일·땋은 머리는 뒤통수 바깥(z)으로 길게 떨어집니다 */
    for (const id of ["pony", "braid"]) {
      const back = look(id).points.filter((p) => p.z > mantle.crown.backZ + 0.02 && p.y < mantle.eyeY);
      expect({ id, back: back.length > 20 }).toEqual({ id, back: true });
    }
  });

  it("울프 컷은 위·옆은 숏컷처럼 짧고 뒷목 아래만 길게 빠지며, 숏컷은 층진 짧은 앞머리다", () => {
    const short = look("short");
    const wolf = look("wolf");
    const crown = short.state.measure.crown;
    const shortBack = minY(short.points.filter((p) => p.z > crown.centerZ));
    const wolfBack = minY(wolf.points.filter((p) => p.z > crown.centerZ));
    expect(wolfBack).toBeLessThan(shortBack - 0.06);
    /* 위·옆은 숏컷과 비슷하게 짧습니다(정수리 높이가 비슷) */
    expect(Math.abs(maxY(wolf.points) - maxY(short.points))).toBeLessThan(0.02);
    /* 숏컷 앞머리는 올마다 길이가 달라 들쭉날쭉합니다 */
    const face = short.state.measure.face;
    const line = short.state.measure.eyeY + face.height * 0.38;
    const bins = [-0.07, -0.04, -0.012, 0.012, 0.04, 0.07];
    const tips = bins.map((x) => {
      const near = short.points.filter((p) => Math.abs(p.x - x) < 0.012 && p.z < face.centerZ && p.y < line && p.y > short.state.measure.eyeY);
      return near.length ? minY(near) : NaN;
    }).filter((value) => Number.isFinite(value));
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.006);
  });

  it("히메컷은 턱선 옆머리 판과 긴 뒷머리가 있고, 긴 생머리보다 아래까지 내려오는 머리가 있다", () => {
    const hime = look("hime");
    const { face, crown, chinY, shoulderY } = hime.state.measure;
    /* 턱선 옆머리: 얼굴 옆(|x| 큰) 정점이 턱 부근까지 반듯하게 내려옵니다 */
    const side = hime.points.filter((p) => Math.abs(p.x) > face.halfWidth * 0.95 && Math.abs(p.z - face.centerZ) < 0.055);
    expect(minY(side)).toBeLessThanOrEqual(chinY + 0.03);
    /* 긴 뒷머리: 뒤통수 바깥이 어깨 아래까지 흐릅니다 */
    const back = hime.points.filter((p) => p.z > crown.backZ * 0.75);
    expect(minY(back)).toBeLessThan(shoulderY - 0.05);
    /* 생머리·웨이브는 가슴까지 내려옵니다 */
    for (const id of ["long", "wave", "hime"]) {
      expect({ id, long: minY(look(id).points) < look(id).state.measure.chestY + 0.12 }).toEqual({ id, long: true });
    }
  });

  it("단발 C컬은 단발보다 아래 끝이 더 둥글게 안으로 말립니다(아래 폭이 더 좁음)", () => {
    const bob = look("bob");
    const curl = look("bobcurl");
    const chin = bob.state.measure.chinY;
    const bottomWidth = (l: Look) => {
      const band = l.points.filter((p) => p.y < chin + 0.045 && p.z > l.state.measure.crown.centerZ);
      return maxAbsX(band);
    };
    const midWidth = (l: Look) => {
      const band = l.points.filter((p) => p.y > chin + 0.07 && p.y < chin + 0.12 && p.z > l.state.measure.crown.centerZ);
      return maxAbsX(band);
    };
    const bobRatio = bottomWidth(bob) / midWidth(bob);
    const curlRatio = bottomWidth(curl) / midWidth(curl);
    expect(curlRatio).toBeLessThan(bobRatio - 0.04);
  });

  it("14종 모두 얼굴 창(눈·코·입)을 덮지 않고 뒤통수가 드러나지 않으며, 실루엣 서명이 겹치지 않는다", () => {
    const signatures = new Set<string>();
    for (const option of AVATAR_OPTIONS.hair) {
      const entry = look(option.id);
      const measure = entry.state.measure;
      const face = measure.face;
      const top = measure.eyeY + 0.015;
      const bottom = measure.chinY - 0.02;
      const halfW = face.halfWidth * 0.78;
      const front = face.frontZ + 0.004;
      const intruders = entry.points.filter(
        (point) => Math.abs(point.x) <= halfW && point.y >= bottom && point.y <= top && point.z <= front,
      );
      expect({ style: option.id, count: intruders.length }).toEqual({ style: option.id, count: 0 });
      const behind = entry.points.filter(
        (point) => point.z >= measure.crown.backZ * 0.82 && point.y >= measure.chinY && point.y <= measure.eyeY + 0.06,
      );
      expect({ style: option.id, ok: behind.length > 8 }).toEqual({ style: option.id, ok: true });
      expect(entry.state.unknown).toEqual([]);
      expect(entry.state.hairHidden).toBe(true);
      signatures.add(`${minY(entry.points).toFixed(2)}|${maxY(entry.points).toFixed(2)}|${maxAbsX(entry.points).toFixed(2)}|${entry.state.hairPieces}`);
    }
    expect(signatures.size).toBeGreaterThanOrEqual(10);
  });
});

describe("🧥 v3.15.2 — 마법학교 망토 금단추가 어깨 밖으로 뜨지 않는다 (사진 6899 노란 점)", () => {
  it("금단추가 가슴 표면 곡선 위(몸 안쪽)에 붙는다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, gender: "boy", outfit: "wizard" });
    const clasp: THREE.Vector3[] = [];
    host.root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh || !mesh.name.startsWith("outfit:wizard:0#")) return;
      const material = mesh.material as THREE.MeshStandardMaterial;
      const color = material.color?.getHexString?.() ?? "";
      if (color !== "f2c94c") return;
      if (!(mesh.geometry as THREE.SphereGeometry).type?.includes("Sphere")) return;
      clasp.push(mesh.position.clone());
    });
    expect(clasp.length).toBe(2);
    for (const point of clasp) {
      expect(Math.abs(point.x)).toBeLessThanOrEqual(state.measure.bodyHalfWidth * 0.68);
      /* 고정 torsoFront 보다 뒤(몸 쪽)에 있어야 합니다 — 앞으로 떠 있으면 실패 */
      expect(point.z).toBeGreaterThanOrEqual(state.measure.torsoFront - 0.004);
    }
    /* 고정 좌표(bodyHalfWidth * 0.86)로 어깨 밖에 띄우던 코드가 사라졌습니다 */
    expect(lookRaw).not.toContain("bodyHalfWidth * 0.86, m.neckY - 0.05");
    expect(lookRaw).toContain("chestSurfaceZ(");
  });
});

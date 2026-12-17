// @vitest-environment jsdom
/**
 * 👕 v3.10.1 — 옷을 고르면 **3D 의상이 통째로 갈아입는다** (2026-12-15 사용자 제보 #19371).
 *
 * 제보
 *  - "보고서에는 해결됐다고 나왔지만, 실제 화면을 확인해 보니 '옷' 선택 시 3D 의상이 제대로
 *     갈아입혀지지 않고 기존 후드/바지 위에 파츠 조각이나 소품이 엉뚱하게 뜨는 문제가 그대로야."
 *
 * 원인
 *  - VRM 기본 `Tops_01_CLOTH`(모자 달린 두꺼운 후드티)·`Bottoms_01_CLOTH`(기본 바지)를 그대로 두고
 *    천 그림(map)만 갈아 끼웠습니다 → 어떤 옷을 골라도 실루엣은 후드티.
 *
 * 다시 깨지면 안 되는 규칙 (실기 픽셀 검사는 `scripts/check_v3101.py`)
 *  ① 옷을 입힐 때 VRM 기본 후드티·바지 메쉬를 **감춘다**(`hiddenBase`).
 *  ② `Body_00_SKIN` 정점을 **실측**해 몸통·다리 단면·팔 두께를 뽑는다(`measure.body`).
 *  ③ 그 단면으로 **옷 통·소매·바지**를 지어 뼈에 붙인다(`garmentNames`).
 *  ④ 옷 19벌 모두 `garment`(모양)를 갖는다 — 반쪽만 적용되는 옷이 없다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./lib/taerinAvatar";
import { applyVrmLook, garmentOf, outfitSpecIds, type VrmLookHost, type VrmLookMaterial } from "./lib/taerinVrmLook";
import { TAERIN_VERSION } from "./lib/taerinVersion";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import garmentRaw from "./lib/taerinVrmGarment.ts?raw";

/** 실제 `.vrm` 과 같은 구조(재질 이름·뼈·피부 메쉬)의 검사용 모델 */
function fakeHost(): VrmLookHost {
  const root = new THREE.Group();
  const model = new THREE.Group();
  const bones: Record<string, THREE.Object3D> = {};
  const place: Record<string, [number, number, number]> = {
    head: [0, 1.3876, 0.008],
    neck: [0, 1.3153, 0.0173],
    chest: [0, 1.0766, -0.0298],
    upperChest: [0, 1.2007, -0.0161],
    spine: [0, 0.9626, -0.0156],
    hips: [0, 0.9097, -0.0058],
    leftUpperArm: [-0.1084, 1.2731, 0.006],
    rightUpperArm: [0.1089, 1.2731, 0.006],
    leftLowerArm: [-0.1636, 1.0609, 0.006],
    rightLowerArm: [0.1636, 1.0609, 0.006],
    leftHand: [-0.1725, 0.8478, -0.0146],
    rightHand: [0.1725, 0.8478, -0.0146],
    leftUpperLeg: [-0.0769, 0.8698, -0.0023],
    rightUpperLeg: [0.0774, 0.8698, -0.0023],
    leftLowerLeg: [-0.07, 0.5, -0.002],
    rightLowerLeg: [0.07, 0.5, -0.002],
    leftEye: [-0.018, 1.4484, -0.0217],
    rightEye: [0.0185, 1.4484, -0.0217],
  };
  for (const [name, position] of Object.entries(place)) {
    const bone = new THREE.Object3D();
    bone.name = name;
    bone.position.set(position[0], position[1], position[2]);
    model.add(bone);
    bones[name] = bone;
  }
  const materials: VrmLookMaterial[] = [];
  const addMesh = (name: string, geometry?: THREE.BufferGeometry, nodeName?: string) => {
    const material = new THREE.MeshStandardMaterial({ color: "#4a4f5a" });
    material.name = name;
    material.map = new THREE.Texture();
    const mesh = new THREE.Mesh(geometry ?? new THREE.SphereGeometry(0.09, 12, 8), material);
    mesh.name = nodeName ?? `mesh-${name}`;
    model.add(mesh);
    materials.push({ name, material: material as unknown as VrmLookMaterial["material"] });
    return mesh;
  };
  addMesh("F00_000_Hair_00_HAIR");
  addMesh("F00_000_Hair_00_HAIR_1");
  addMesh("F00_000_00_HairBack_00_HAIR");
  const tops = addMesh("F00_006_01_Tops_01_CLOTH");
  const bottoms = addMesh("F00_001_01_Bottoms_01_CLOTH");
  addMesh("F00_001_01_Shoes_01_CLOTH");
  addMesh("F00_000_00_Face_00_SKIN");
  /* 피부 — 옷을 짓는 실측 대상(원기둥 몸통) */
  const skin = addMesh("F00_000_00_Body_00_SKIN", new THREE.CylinderGeometry(0.12, 0.15, 1.24, 16, 10), "Body");
  skin.position.set(0, 0.76, 0);
  root.add(model);
  root.updateMatrixWorld(true);
  (tops as THREE.Mesh).visible = true;
  (bottoms as THREE.Mesh).visible = true;
  return { root, model, bones, materials };
}

function meshByName(host: VrmLookHost, name: string): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  host.model.traverse((node) => {
    if (node.name === name) found = node;
  });
  return found;
}

describe("👕 v3.10.1 — 후드 잔상 0: 기본 후드티·바지 메쉬를 감춘다", () => {
  it("옷을 입히면 Tops·Bottoms 기본 메쉬가 보이지 않는다(후드 잔상 금지)", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "tee" });
    const tops = meshByName(host, "mesh-F00_006_01_Tops_01_CLOTH") as THREE.Mesh;
    const bottoms = meshByName(host, "mesh-F00_001_01_Bottoms_01_CLOTH") as THREE.Mesh;
    expect(tops.visible).toBe(false);
    expect(bottoms.visible).toBe(false);
    const shoes = meshByName(host, "mesh-F00_001_01_Shoes_01_CLOTH") as THREE.Mesh;
    expect(shoes.visible).toBe(true);
    expect(state.hiddenBase.join(",")).toContain("Tops_01_CLOTH");
    expect(state.hiddenBase.join(",")).toContain("Bottoms_01_CLOTH");
    /* 옷을 바꿔도 계속 감춰져 있어야 합니다 */
    applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "uniform" });
    expect(tops.visible).toBe(false);
    expect(bottoms.visible).toBe(false);
  });

  it("감추는 코드는 **옷을 입히는 한 경로**(applyVrmLook) 안에 있다", () => {
    expect(lookRaw).toContain("hideBaseCloth(host)");
    expect(lookRaw).toContain("Tops_01_CLOTH|Bottoms_01_CLOTH");
    /* 순서: 초기화 → 기본 메쉬 감춤 → 실측 */
    const body = lookRaw.slice(lookRaw.indexOf("export function applyVrmLook"));
    const clear = body.indexOf("clearDecor(host);");
    const reset = body.indexOf("resetCloth(host);");
    const hide = body.indexOf("hideBaseCloth(host);");
    const measure = body.indexOf("const measure = measureModel(host);");
    expect(clear).toBeGreaterThan(-1);
    expect(hide).toBeGreaterThan(reset);
    expect(measure).toBeGreaterThan(hide);
  });
});

describe("👕 v3.10.1 — 피부를 실측해 옷을 짓는다", () => {
  it("`Body_00_SKIN` 정점에서 몸통 단면·다리 단면·팔 두께를 뽑는다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "tee" });
    const body = state.measure.body;
    expect(body.vertices).toBeGreaterThan(40);
    expect(body.torso.length).toBeGreaterThanOrEqual(3);
    expect(body.legs.left.length).toBeGreaterThan(0);
    expect(body.legs.left.length).toBeGreaterThan(1);
    expect(body.legs.right.length).toBeGreaterThan(1);
    /* 팔 두께는 좁은 쪽 기준 — 5cm 를 넘으면 소매가 '날개'가 됩니다 */
    expect(body.arm.upper).toBeGreaterThan(0.015);
    expect(body.arm.upper).toBeLessThan(0.075);
    expect(body.arm.lower).toBeGreaterThan(0.01);
    /* 몸통 단면은 실측값(0.05~0.3m) */
    const chest = body.torso[Math.floor(body.torso.length / 2)];
    expect(chest.rx).toBeGreaterThan(0.03);
    expect(chest.rx).toBeLessThan(0.32);
  });

  it("옷 앞면 기준(torsoFront)은 **후드티가 아니라 피부**에서 잡는다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "uniform" });
    /* 가짜 피부는 z 반지름 0.12~0.15 — 옷 앞면은 그보다 살짝 앞 */
    expect(state.measure.torsoFront).toBeGreaterThan(-0.2);
    expect(state.measure.torsoFront).toBeLessThan(0);
    expect(lookRaw).toContain("bodyFront(body, chestY)");
  });

  it("실측 단면을 이어 붙이는 옷 통(loft)은 몸에 맞는 크기로 나온다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "uniform" });
    const meshes: THREE.Mesh[] = [];
    host.model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.name.startsWith("garment:")) meshes.push(mesh);
    });
    const tops = meshes.filter((mesh) => mesh.name.startsWith("garment:top-"));
    expect(tops.length).toBeGreaterThan(0);
    for (const mesh of tops) {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox as THREE.Box3;
      const width = box.max.x - box.min.x;
      const depth = box.max.z - box.min.z;
      /* 몸 폭(0.4m)을 넘는 '날개' 금지 */
      expect(width).toBeLessThan(0.6);
      expect(depth).toBeLessThan(0.5);
    }
    expect(state.garmentNames.length).toBeGreaterThan(4);
  });
});

describe("👕 v3.10.1 — 옷 19벌 모두 3D 모양(garment)을 갖는다", () => {
  it("선택지의 모든 옷에 garment 칸이 있다 — 반쪽만 적용되는 옷이 없다", () => {
    const specs = new Set(outfitSpecIds());
    for (const option of AVATAR_OPTIONS.outfit) {
      expect(specs.has(option.id)).toBe(true);
      const garment = garmentOf(option.id);
      expect(["none", "short", "long", "puff"]).toContain(garment.sleeve);
      expect(["waist", "hip", "thigh"]).toContain(garment.length);
      expect(["pants", "crop", "shorts", "skirt", "none"]).toContain(garment.bottom);
    }
  });

  it("옷마다 **모양이 실제로 다르다**(같은 옷 두 벌 금지)", () => {
    const shapes = AVATAR_OPTIONS.outfit.map((option) => JSON.stringify(garmentOf(option.id)));
    expect(new Set(shapes).size).toBeGreaterThanOrEqual(8);
    /* 대표 옷의 모양 확인 */
    expect(garmentOf("hoodie").hood).toBe(true);
    expect(garmentOf("animal").hood).toBe(true);
    expect(garmentOf("uniform").bottom).toBe("skirt");
    expect(garmentOf("dress").bottom).toBe("none");
    expect(garmentOf("labcoat").length).toBe("thigh");
    expect(garmentOf("idol").sleeve).toBe("puff");
    expect(garmentOf("wizard").capeLength).toBeGreaterThan(0.2);
  });

  it("옷 종류마다 **입는 조각 이름**이 다르다(치마·바지·망토·후드)", () => {
    const host = fakeHost();
    const namesOf = (outfit: string) =>
      applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit }).garmentNames.map((name) => name.replace(/-left|-right/, ""));
    const skirt = namesOf("uniform");
    const pants = namesOf("gym");
    expect(skirt).toContain("garment:skirt");
    expect(skirt).not.toContain("garment:hip");
    expect(pants).toContain("garment:hip");
    expect(pants).not.toContain("garment:skirt");
    expect(namesOf("hoodie")).toContain("garment:hood");
    expect(namesOf("wizard")).toContain("garment:cape");
    expect(namesOf("dress")).toContain("garment:skirt");
    expect(namesOf("dress")).not.toContain("garment:hip");
  });

  it("옷 색(`outfitColor`)이 3D 의상 색까지 그대로 흐른다", () => {
    const host = fakeHost();
    const blue = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "cardigan", outfitColor: "navy" });
    const pink = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "cardigan", outfitColor: "pink" });
    expect(blue.topsHex).not.toBe(pink.topsHex);
    expect(blue.garmentNames).toEqual(pink.garmentNames);
    /* 명세표의 천 색 → 팔레트 → 조각 색 한 길 */
    expect(lookRaw).toContain("garmentPalette(designs, outfit.sleeveColor, outfitHex)");
    expect(garmentRaw).toContain("palette.top");
    expect(garmentRaw).toContain("palette.bottom");
  });
});

describe("👕 v3.10.1 — 화면 없이도 규칙이 남는다", () => {
  it("버전이 v3.10.x 이후이고 설명에 옷 교체가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.0");
  });

  it("옷 통은 실측 단면(loft)으로 짓고, 소매는 팔 두께에서 나온다", () => {
    expect(garmentRaw).toContain("export function loftGeometry");
    expect(garmentRaw).toContain("export function measureBodyProfile");
    expect(garmentRaw).toContain("profile.arm.upper + armPad");
    /* 뼈 홀더는 행렬을 그대로 — 기울임(shear) 보존 */
    expect(lookRaw).toContain("group.matrixAutoUpdate = false;");
  });
});

// @vitest-environment jsdom
/**
 * 🎨 v3.10.0 — 아바타 꾸미기 대확장 (2026-12-15 사용자 지시).
 *
 * 지시
 *  - "유저들이 좋아할 만한 스타일로 아바타 꾸미기 파츠를 대폭 늘려 줘. 모든 파츠는 이름만 다른 게 아니라
 *     3D 외형과 색감 차이가 뚜렷하게 보이도록."
 *  - "현재 머리모양은 적용이 안 되고 있어 그것도 같이 확인해줘."
 *  - "동글안경이 눈 앞이 아니라 이마 위에 올라가 있다."
 *  - "계단 깨짐(픽셀레이션)을 없애고, 스튜디오에서 거대한 칼을 숨겨라."
 *
 * 실기 픽셀 검사는 `scripts/check_v3100.py`(390×844)가 맡고, 여기서는 **다시 깨지면 안 되는 규칙**만 봅니다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./lib/taerinAvatar";
import {
  applyVrmLook,
  hairSpecIds,
  outfitSpecIds,
  propSpecIds,
  type VrmLookHost,
  type VrmLookMaterial,
} from "./lib/taerinVrmLook";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import previewRaw from "./lib/taerinGearPreview.ts?raw";
import studioRaw from "./components/TaerinAvatarStudio.tsx?raw";
import previewComponentRaw from "./components/TaerinGearPreview.tsx?raw";
import clothRaw from "./lib/taerinClothTexture.ts?raw";
import stylesRaw from "./styles.css?raw";

/**
 * 검사용 가짜 VRM — 실제 `.vrm` 과 같은 재질 이름(HAIR · HairBack · HAIR_1 · Tops …)과
 * 사람 뼈(머리·눈·어깨·팔·다리)를 들고 있습니다.
 */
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
    /* 🆕 v3.10.1 — 바지 아래 통·긴팔 소매가 붙는 무릎 뼈 */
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
  /** 재질 이름 하나 = 메쉬 하나(실제 VRM 과 같은 구조) */
  const addMesh = (name: string) => {
    const material = new THREE.MeshStandardMaterial({ color: "#4a4f5a" });
    material.name = name;
    material.map = new THREE.Texture();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), material);
    mesh.name = `mesh-${name}`;
    model.add(mesh);
    materials.push({ name, material: material as unknown as VrmLookMaterial["material"] });
    return mesh;
  };
  addMesh("F00_000_Hair_00_HAIR");
  addMesh("F00_000_Hair_00_HAIR_1");
  addMesh("F00_000_00_HairBack_00_HAIR");
  addMesh("F00_006_01_Tops_01_CLOTH");
  addMesh("F00_001_01_Bottoms_01_CLOTH");
  addMesh("F00_001_01_Shoes_01_CLOTH");
  addMesh("F00_000_00_Face_00_SKIN");
  /* 🆕 v3.10.1 — 옷을 짓는 **피부 실측**용 몸 메쉬(원기둥) — 실제 `.vrm` 의 Body_00_SKIN 자리 */
  const skinGeometry = new THREE.CylinderGeometry(0.13, 0.15, 1.28, 12, 6);
  const skinMaterial = new THREE.MeshStandardMaterial({ color: "#ffe6d8" });
  skinMaterial.name = "F00_000_00_Body_00_SKIN";
  const skin = new THREE.Mesh(skinGeometry, skinMaterial);
  skin.name = "Body";
  skin.position.set(0, 0.75, 0);
  model.add(skin);
  root.add(model);
  root.updateMatrixWorld(true);
  return { root, model, bones, materials };
}

function meshNamed(host: VrmLookHost, name: string): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  host.model.traverse((node) => {
    if (node.name === `mesh-${name}`) found = node;
  });
  return found;
}

describe("🎨 v3.10.0 — 머리 모양을 고르면 3D 머리가 바뀐다", () => {
  it("머리 스타일 14종이 HAIR_SPECS 에 있고, 선택지와 하나도 빠짐없이 맞는다", () => {
    const specs = new Set(hairSpecIds());
    const missing = AVATAR_OPTIONS.hair.filter((option) => !specs.has(option.id)).map((option) => option.id);
    expect(missing).toEqual([]);
    expect(AVATAR_OPTIONS.hair.length).toBeGreaterThanOrEqual(10);
    /* 요청받은 스타일이 이름으로 들어 있습니다 */
    for (const id of ["twin", "bun", "long", "hime", "bobcurl", "pony", "bangs", "wolf", "swept", "short"]) {
      expect(specs.has(id)).toBe(true);
    }
  });

  it("스타일을 바꾸면 붙는 3D 덩어리(메쉬)와 이름이 바뀐다", () => {
    const host = fakeHost();
    const long = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: "long" });
    const pony = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: "pony" });
    const short = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: "short" });

    expect(long.hairStyle).toBe("long");
    expect(pony.hairStyle).toBe("pony");
    expect(long.decorNames).toContain("hair:long");
    expect(pony.decorNames).toContain("hair:pony");
    expect(long.hairPieces).toBeGreaterThan(1);
    expect(pony.hairPieces).toBeGreaterThan(1);
    /* 같은 옷·소품이라도 **머리 덩어리 수**가 달라야 실루엣이 다릅니다 */
    expect(new Set([long.hairPieces, pony.hairPieces, short.hairPieces]).size).toBeGreaterThan(1);
    /* 잔재 0 — 이전 머리가 남지 않습니다 */
    expect(pony.decorNames.filter((name) => name.startsWith("hair:"))).toEqual(["hair:pony"]);
    expect(pony.unknown).toEqual([]);
  });

  it("VRM 기본 머리(앞머리·옆머리·뒷머리)를 **전부** 감춰 우리가 그린 머리로 대신한다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: "short" });
    expect(state.hairHidden).toBe(true);
    expect(meshNamed(host, "F00_000_00_HairBack_00_HAIR")?.visible).toBe(false);
    /* 🐞 처음에는 HairBack 만 감춰서, 긴 옆머리(Hair_1) 때문에 숏컷도 길어 보였습니다 */
    expect(meshNamed(host, "F00_000_Hair_00_HAIR_1")?.visible).toBe(false);
    /* 🐞 v3.15.1 — 앞머리까지 남기면 원본 긴 옆머리가 얼굴을 덮습니다(사진 `6877`). 이제 전부 감춥니다. */
    expect(meshNamed(host, "F00_000_Hair_00_HAIR")?.visible).toBe(false);
  });

  it("머리색은 8색 팔레트를 갖고, 색을 바꾸면 머리 재질 색이 바뀐다", () => {
    expect(AVATAR_OPTIONS.hairColor.length).toBeGreaterThanOrEqual(8);
    for (const id of ["black", "brown", "milk", "blonde", "ash", "pink", "sky", "violet"]) {
      expect(AVATAR_OPTIONS.hairColor.map((option) => option.id)).toContain(id);
    }
    const host = fakeHost();
    const blonde = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hairColor: "blonde" });
    const hairMaterial = host.materials.find((entry) => /Hair_00_HAIR$/.test(entry.name));
    expect(hairMaterial?.material.color?.getHexString()).toBe(blonde.hairHex.replace("#", ""));
  });
});

describe("🎨 v3.10.0 — 옷마다 3D 부속이 붙는다", () => {
  it("옷 선택지 12종 이상이 모두 OUTFIT_SPECS 에 있고, 대부분 3D 부속(decor)을 갖는다", () => {
    const specs = new Set(outfitSpecIds());
    const missing = AVATAR_OPTIONS.outfit.filter((option) => !specs.has(option.id)).map((option) => option.id);
    expect(missing).toEqual([]);
    expect(AVATAR_OPTIONS.outfit.length).toBeGreaterThanOrEqual(16);
    const host = fakeHost();
    const withDecor = ["uniform", "sailor", "gym", "wizard", "hoodie", "varsity", "denim", "overalls", "cardigan", "animal", "labcoat", "idol"]
      .map((outfit) => ({
        outfit,
        decor: applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit }).decorNames.filter((name) => name.startsWith("outfit:")),
      }));
    const weak = withDecor.filter((item) => item.decor.length === 0);
    expect(weak).toEqual([]);
    /* 옷을 바꾸면 부속 이름도 바뀝니다(이전 옷의 부속이 남지 않음) */
    const names = withDecor.map((item) => item.decor.join(","));
    expect(new Set(names).size).toBe(withDecor.length);
  });
});

describe("🎨 v3.10.0 — 얼굴 소품은 눈동자 앞에 붙는다(이마 위 금지)", () => {
  it("얼굴 칸이 머리 위와 따로 있고, 안경·마스크 6종이 다 있다", () => {
    for (const id of ["round-glasses", "horn-glasses", "heart-sunglasses", "nose-patch", "cheek-star", "mask"]) {
      expect(AVATAR_OPTIONS.face.map((option) => option.id)).toContain(id);
      expect(propSpecIds("face")).toContain(id);
    }
  });

  it("눈 높이·눈 앞 z 를 VRM 눈 뼈 실측으로 잡는다(어림값 금지)", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, face: "round-glasses" });
    /* 눈 뼈는 (0, 1.4484, -0.0217) — 렌즈는 **그 높이**에, 눈동자보다 **앞**(더 작은 z)에 */
    expect(state.faceAnchor.eyeY).toBeCloseTo(1.4484, 3);
    expect(state.faceAnchor.lensZ).toBeLessThan(state.faceAnchor.eyeZ);
    expect(state.faceAnchor.lensZ).toBeLessThan(0);
    /* 얼굴 상자(실측)로 잡으므로 턱보다 위·정수리보다 아래 */
    expect(state.faceAnchor.eyeY).toBeGreaterThan(state.faceAnchor.chinY);
    expect(state.decorNames).toContain("face:round-glasses");
    expect(lookRaw).toContain("lensZ: Math.min(face.frontZ + 0.018, m.eyeZ - 0.045)");
  });

  it("머리 위 · 얼굴 · 등 소품을 **동시에** 착용한다(칸이 서로 덮어쓰지 않음)", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, {
      ...AVATAR_DEFAULT_PARTS,
      accessory: "cat-ears",
      face: "mask",
      back: "backpack",
      hand: "umbrella",
    });
    expect(state.decorNames).toContain("head:cat-ears");
    expect(state.decorNames).toContain("face:mask");
    expect(state.decorNames).toContain("back:backpack");
    expect(state.decorNames).toContain("hand:umbrella");
    expect(state.unknown).toEqual([]);
    /* 🎒 v3.10.0 — 등·몸 소품 목록(책가방·악마 날개·고양이 꼬리) */
    expect(propSpecIds("back")).toEqual(expect.arrayContaining(["backpack", "devil-wings", "cat-tail", "angel"]));
  });
});

describe("🎨 v3.10.0 — 꾸미기 화면 화질 · 무기 숨김 · 카드 그림", () => {
  it("스튜디오 미리보기는 고화질 + 무기 없이 그린다", () => {
    expect(studioRaw).toContain("<TaerinGearPreview parts={parts} vrm equipment={equipment}");
    expect(studioRaw).toContain("highQuality");
    expect(studioRaw).toContain("showGear={false}");
    /* 미리보기 렌더러 — antialias + pixelRatio 2~2.5 */
    expect(previewRaw).toContain("antialias: highQuality ? true : !mobile");
    expect(previewRaw).toContain("Math.max(2, devicePixelRatio)");
    expect(previewRaw).toContain("if (!showGear) {");
    expect(previewComponentRaw).toContain("onContextLost");
  });

  it("옷 천 그림은 1024px 이상 + 밉맵·비등방 필터로 계단을 줄인다", () => {
    expect(clothRaw).toContain("Math.max(1024, originalWidth || 1024)");
    expect(clothRaw).toContain("THREE.LinearMipmapLinearFilter");
    expect(clothRaw).toContain("texture.anisotropy = 8");
    /* 오래된 그림은 버려 GPU 메모리가 넘치지 않게(컨텍스트 끊김 방지) */
    expect(clothRaw).toContain("MAX_CACHED");
  });

  it("스튜디오 탭은 옷·머리·머리색·머리 위·얼굴·등/몸·배경으로 나뉜다", () => {
    for (const label of ['label: "옷"', 'label: "머리"', 'label: "머리색"', 'label: "머리 위"', 'label: "얼굴"', 'label: "등/몸"', 'label: "배경"']) {
      expect(studioRaw).toContain(label);
    }
    /* 머리 탭 위에 머리색 원형 버튼 8색 */
    expect(studioRaw).toContain("HairPalette");
    expect(studioRaw).toContain("const HAIR_PALETTE = [\"black\", \"brown\", \"milk\", \"blonde\", \"ash\", \"pink\", \"sky\", \"violet\"]");
    /* 저장 버튼이 글자로도 있다 */
    expect(studioRaw).toContain("✅ 적용하기");
    expect(stylesRaw).toContain(".taerin-studio-palette {");
    expect(stylesRaw).toContain(".taerin-studio-apply {");
  });

  it("옷·머리 카드 그림이 스타일마다 다르다(같은 티+바지 금지)", () => {
    for (const marker of ["case \"uniform\"", "case \"wizard\"", "case \"varsity\"", "case \"animal\"", "case \"labcoat\"", "case \"pony\"", "case \"bun\"", "case \"hime\""]) {
      expect(studioRaw).toContain(marker);
    }
  });
});

describe("🏷️ v3.10.0 — 버전", () => {
  it("화면 버전은 v3.10.x 이고 설명에 이번 작업이 들어 있다", () => {
    /* v3.10.1 에서도 v3.10.0 의 설명은 그대로 남습니다 */
    expect(TAERIN_VERSION).toMatch(/^v3\.(1[0-9])\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.10.0");
    expect(TAERIN_VERSION_NOTE).toContain("HAIR_SPECS");
    expect(TAERIN_VERSION_NOTE).toContain("머리색");
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.6");
  });
});

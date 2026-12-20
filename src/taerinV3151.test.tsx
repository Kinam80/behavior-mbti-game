// @vitest-environment jsdom
/**
 * ✨ v3.15.1 — 헤어 14종 얼굴 가림 0 · VRM 기본 머리 완전 대체 · 내 캐릭터 9부위 장비
 *
 * 2026-12-17 사용자 제보
 *  - 사진 `6877`: 숏컷을 고르면 앞머리·옆머리가 **얼굴(눈·코·입)을 덮고**, 헤어를 바꿔도
 *    **VRM 원본 머리가 그대로 남아** 덧씌운 것처럼 보였습니다.
 *  - 사진 `6878`: "내 캐릭터" 아래에 **옛 마을 장비**(강철 대검·번개 검·수호자 갑옷·별빛 망토,
 *    ★ 교환소 안내)가 남아 있었고, 미리보기가 아직 **번개 검**을 들고 있었습니다.
 *
 * 실기 픽셀 검사는 `downloads/taerin-v3151/` 스크린샷(390×844 · 남/여 × 14종 × 정면/측면/뒤)이 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**만 봅니다.
 */

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./lib/taerinAvatar";
import { applyVrmLook, type VrmLookHost, type VrmLookMaterial } from "./lib/taerinVrmLook";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import { TaerinGearSummary } from "./components/TaerinDungeonHud";
import { DUNGEON_GEAR, GEAR_SLOTS, addItem, emptyInventory } from "./lib/taerinDungeon";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import avatarRaw from "./components/TaerinAvatar.tsx?raw";
import worldRaw from "./components/TaerinWorld3D.tsx?raw";
import hudRaw from "./components/TaerinDungeonHud.tsx?raw";

/** 실제 `.vrm` 과 같은 재질 이름·사람 뼈를 가진 가짜 모델 */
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
  /* 머리 메쉬는 **머리 높이**에 둡니다 — 원점에 두면 실측(얼굴·두상)이 엉뚱해집니다. */
  const headAt: [number, number, number] = [0, 1.47, -0.012];
  const hairs = [
    addMesh("F00_000_Hair_00_HAIR", 0.108, headAt),
    addMesh("F00_000_Hair_00_HAIR_1", 0.11, headAt),
    addMesh("F00_000_00_HairBack_00_HAIR", 0.11, headAt),
  ];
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
  const host: VrmLookHost & { hairMeshes: THREE.Mesh[] } = { root, model, bones, materials, hairMeshes: hairs };
  return host;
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
    const vector = new THREE.Vector3();
    for (let index = 0; index < attr.count; index += 1) {
      vector.set(attr.getX(index), attr.getY(index), attr.getZ(index));
      points.push(vector.clone());
    }
  });
  return points;
}

describe("✨ v3.15.1 — 버전", () => {
  it("화면 버전이 v3.15.1 이고 설명에 헤어·9부위 장비가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.1");
    expect(TAERIN_VERSION_NOTE).toContain("얼굴 가림 0");
    expect(TAERIN_VERSION_NOTE).toContain("9부위");
  });
});

describe("💇 v3.15.1 — VRM 기본 머리를 완전히 감추고 우리 머리로 대신한다", () => {
  it("14종 **모두** 앞머리(HAIR)·긴 옆머리(HAIR_1)·뒷머리(HairBack)를 숨긴다", () => {
    for (const option of AVATAR_OPTIONS.hair) {
      const host = fakeHost() as VrmLookHost & { hairMeshes: THREE.Mesh[] };
      const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: option.id });
      expect(state.hairHidden).toBe(true);
      for (const mesh of host.hairMeshes) expect(mesh.visible).toBe(false);
      expect(state.unknown).toEqual([]);
    }
  });

  it("감춘 머리 색만 바꾸는 대신, 우리가 그린 머리가 스타일마다 다른 모양으로 붙는다", () => {
    const sizes = new Map<string, { pieces: number; box: THREE.Box3 }>();
    for (const option of AVATAR_OPTIONS.hair) {
      const host = fakeHost();
      const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: option.id });
      const points = hairPoints(host);
      const box = new THREE.Box3().setFromPoints(points);
      sizes.set(option.id, { pieces: state.hairPieces, box });
      expect(points.length).toBeGreaterThan(100);
    }
    /* 스타일마다 높이(긴 머리·단발·숏컷)가 다릅니다 */
    const longBottom = sizes.get("long")!.box.min.y;
    const shortBottom = sizes.get("short")!.box.min.y;
    expect(shortBottom).toBeGreaterThan(longBottom + 0.05);
    /* 그리고 덩어리 수(꼬리·땋은머리·만두)도 다릅니다 */
    expect(new Set([...sizes.values()].map((entry) => entry.pieces)).size).toBeGreaterThan(3);
  });

  it("어떤 스타일도 **정면 얼굴 창**(눈·코·입)을 덮지 않는다", () => {
    for (const option of AVATAR_OPTIONS.hair) {
      const host = fakeHost();
      const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: option.id });
      const measure = state.measure;
      const face = measure.face;
      const top = measure.eyeY + 0.015;
      const bottom = measure.chinY - 0.02;
      const halfW = face.halfWidth * 0.78;
      const front = face.frontZ + 0.004;
      const intruders = hairPoints(host).filter(
        (point) => Math.abs(point.x) <= halfW && point.y >= bottom && point.y <= top && point.z <= front,
      );
      expect({ style: option.id, count: intruders.length }).toEqual({ style: option.id, count: 0 });
    }
  });

  it("뒤통수·목덜미가 드러나지 않는다 — 뒤쪽까지 머리 정점이 있다", () => {
    for (const option of AVATAR_OPTIONS.hair) {
      const host = fakeHost();
      const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, hair: option.id });
      const crown = state.measure.crown;
      const points = hairPoints(host);
      const behind = points.filter(
        (point) => point.z >= crown.backZ * 0.82 && point.y >= state.measure.chinY && point.y <= state.measure.eyeY + 0.06,
      );
      expect({ style: option.id, ok: behind.length > 8 }).toEqual({ style: option.id, ok: true });
    }
  });

  it("덮개·앞머리는 **한 벌의 격자**(hairCap)로 그리고, 앞머리를 따로 붙이지 않는다", () => {
    /* 🐞 v3.15.2 — 껍데기 자체를 스타일별로 짓도록 hairCap + hairCurtain 으로 나눴습니다(한 격자 원칙 유지) */
    expect(lookRaw).toContain("function hairCap(");
    expect(lookRaw).toContain("function hairCurtain(");
    expect(lookRaw).toContain("capPositions");
    /* 앞머리를 따로 붙이던 함수는 없앴습니다(이음선·지글거림의 원인) */
    expect(lookRaw).not.toContain("function fringe(");
  });
});

describe("⚔️ v3.15.1 — 내 캐릭터는 옛 마을 장비 대신 9부위 장비를 보여 준다", () => {
  it("번개 검·강철 대검·수호자 갑옷·별빛 망토·교환소 안내가 화면 코드에서 사라졌다", () => {
    expect(avatarRaw).not.toContain("FALLBACK_GEAR");
    expect(avatarRaw).not.toContain("교환소에서 바꿔요");
    expect(avatarRaw).not.toContain("지금 착용 —");
    expect(avatarRaw).not.toContain("equipGear");
    /* 예전 탭 이름도 "던전 장비" 로 */
    expect(avatarRaw).toContain("⚔️ 던전 장비");
    expect(avatarRaw).toContain("TaerinGearSummary");
  });

  it("아바타 화면 3D 미리보기에는 마을 무기(검)·갑옷을 달지 않는다", () => {
    expect(avatarRaw).toContain("showGear={false}");
    expect(avatarRaw).not.toContain("weaponLook=");
    expect(avatarRaw).not.toContain("armorLook=");
  });

  it("내 아바타 장비 탭과 내 캐릭터 창 모두 9부위 요약을 쓴다", () => {
    expect(avatarRaw).toContain("<TaerinGearSummary inventory={dungeonInv} />");
    expect(worldRaw).toContain("<TaerinGearSummary inventory={profileGear} />");
    expect(worldRaw).toContain("readInventory");
    expect(hudRaw).toContain("export function TaerinGearSummary(");
  });

  it("9부위 칸을 모두 그리고, 미장착은 `미장착` 으로 보여 준다", () => {
    const html = renderToStaticMarkup(<TaerinGearSummary inventory={emptyInventory()} />);
    for (const slot of GEAR_SLOTS) expect(html).toContain(`data-slot="${slot}"`);
    expect((html.match(/미장착/g) ?? []).length).toBeGreaterThanOrEqual(GEAR_SLOTS.length);
    expect(html).toContain("장비 9부위");
    expect(html).not.toContain("번개 검");
  });

  it("장비를 끼면 그 이름·강화 수치·세트가 그대로 보인다", () => {
    const weapon = DUNGEON_GEAR.find((gear) => gear.slot === "weapon");
    expect(weapon).toBeTruthy();
    const inventory = addItem(emptyInventory(), weapon!).inventory;
    const html = renderToStaticMarkup(<TaerinGearSummary inventory={inventory} />);
    expect(html).toContain("1/9 착용");
    expect(html).toContain(String(weapon!.name).slice(0, 2));
    expect(html).toContain("던전 보관함");
  });
});

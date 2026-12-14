/**
 * 🎨 태린이 마을 — VRM 꾸미기 **단일 명세표(선언형) 구조** (v3.9.6).
 *
 * ## 이 파일의 규칙 — 여기만 고치면 전 화면이 따라옵니다
 *
 * 2026-12-14 사용자 지시:
 *   "옷·모자 등 파츠들이 많아지니까 구조를 단순화·최적화해야 돼. 이번에 체육복으로 구조를 확실히
 *    잡으면 전부 적용하고, 앞으로 의상·소품 등 파츠만 넣으면 바로 적용 가능하게.
 *    뒤죽박죽 파츠 온·오프가 걸려 있고 찾지도 못하고 일부만 적용되는 구조를 막아야 해."
 *
 * 그래서 꾸미기 적용은 **오직 한 경로**입니다:
 *
 * ```
 * 마을 · 내 집 · 건물 안 · 사냥터 · 낚시터 · 미리보기
 *        └ mountVrmAvatar()  →  rig.applyLook(parts)  →  applyVrmLook(host, parts)
 *                                                          ├ 1) resetCloth()   ← 이전 옷·그림·소품을 전부 비움(잔재 0)
 *                                                          ├ 2) OUTFIT_SPECS   ← 상의·하의·신발 천(그림) 선언표
 *                                                          └ 3) PROP_SPECS     ← 머리·등·손 소품 선언표
 * ```
 *
 * - **새 옷을 넣을 때**: `AVATAR_OPTIONS.outfit` 에 한 줄 + `OUTFIT_SPECS` 에 한 칸.
 * - **새 모자·소품을 넣을 때**: `AVATAR_OPTIONS.accessory`(또는 back·hand) 에 한 줄 + `PROP_SPECS` 에 한 칸.
 *   `applyVrmLook()` 은 명세표를 **돌면서** 그리므로, 적용 코드는 고칠 곳이 없습니다.
 * - 명세표에 없는 파츠는 **기본값(흰 티·바지)** 으로 떨어집니다 — "일부만 적용되는" 상태가 생기지 않습니다.
 *
 * ## VRM 실물 이름 (추측 금지 — `node scripts/vrm-inspect.mjs` 로 확인)
 * - 머리: `F00_000_Hair_00_HAIR` · `F00_000_Hair_00_HAIR_1` · `F00_000_00_HairBack_00_HAIR`(여),
 *   `M00_000_Hair_00_HAIR`(남)
 * - 상의 `*_006_01_Tops_01_CLOTH` · 하의 `*_001_01_Bottoms_01_CLOTH` · 신발 `*_00*_01_Shoes_01_CLOTH`
 * - 뼈(VRM 0.x humanBones): Hips · Spine · Chest · UpperChest · Neck · Head,
 *   L/R UpperArm·LowerArm·Hand, L/R Foot·ToeBase
 *
 * ## 지켜야 할 선 (다시 깨지 않게)
 * 1. 🐞 **v3.9.6 — 옷은 색이 아니라 `map`(천 그림)을 갈아 끼웁니다.** 예전에는 VRM 에 구워진
 *    후드티 그림 위에 색만 곱해서 체육복을 골라도 남색 후드티로 보였습니다(사진 `6787`).
 *    원본 그림은 `material.userData.origMap` 에 보관하고, 적용할 때마다 `resetCloth()` 로 되돌립니다.
 * 2. 🐞 **v3.9.3 — 몸통 위에 네모 박스를 덧씌우지 않습니다**(사진 `6770`: 초록 네모 상자).
 * 3. 소품은 **얼굴(머리)·등(척추)·손** 뼈에만 붙습니다 — 몸통·허리에는 아무것도 안 붙입니다.
 * 4. 저장은 화면(`TaerinAvatar`)이 [✓]에서 합니다 — 이 파일은 "지금 보이는 조합"만 입힙니다.
 */

import * as THREE from "three";
import { AVATAR_OPTIONS, loadStoredAvatar, type AvatarParts, type AvatarSlot } from "./taerinAvatar";
import { clothTexture, debugQuadrantTexture, shadeHex, type ClothDesign, type ClothKind, type ClothPattern } from "./taerinClothTexture";

/**
 * VRM 인스턴스가 들고 있는 재질 한 벌(이름 → 클론된 재질).
 * 모델에는 `MeshStandardMaterial` 이 아닌 재질(KHR_materials_unlit → MeshBasicMaterial 등)도 섞여 있어
 * `color`/`emissive` 가 없는 재질이 있습니다 — 그래서 **있는 것만** 건드립니다.
 */
export interface VrmLookMaterial {
  name: string;
  material: THREE.Material & {
    color?: THREE.Color;
    emissive?: THREE.Color;
    emissiveIntensity?: number;
    roughness?: number;
    metalness?: number;
    /** 🎨 v3.9.6 — 천 그림을 갈아 끼우는 자리 */
    map?: THREE.Texture | null;
    /** 🐞 v3.9.7 — 옷이 투명해지는 사고를 막기 위해 함께 되둘리는 값 */
    transparent?: boolean;
    opacity?: number;
    depthWrite?: boolean;
    alphaTest?: number;
    needsUpdate?: boolean;
    userData?: Record<string, unknown>;
  };
}

/** 꾸미기를 걸 대상 — `taerinVrm.buildAvatar()` 가 넘겨 줍니다. */
export interface VrmLookHost {
  /** 아바타 전체(씬에 붙는 그룹) */
  root: THREE.Group;
  /** 안쪽 모델 그룹(회전 π 가 걸린 그 자체) */
  model: THREE.Object3D;
  bones: Record<string, THREE.Object3D | undefined>;
  materials: VrmLookMaterial[];
}

/** 옷 종류 — 재질 이름 규칙과 1:1 */
export type ClothSlot = ClothKind;

/** 화면·검사가 읽는 꾸미기 결과 */
export interface VrmLookState {
  hairColor: string;
  hairHex: string;
  outfit: string;
  outfitColor: string;
  /** 실제로 입힌 상의·하의·신발 천 색(검사용 — 옷을 바꾸면 이 값이 바뀝니다) */
  topsHex: string;
  bottomsHex: string;
  shoesHex: string;
  /** 이름 규칙으로 실제 칠한 재질 수(HAIR·Tops·Bottoms·Shoes) — 0 이면 옷이 안 바뀐 것 */
  painted: { hair: number; tops: number; bottoms: number; shoes: number };
  /** 🎨 v3.9.6 — 천 그림(map)을 실제로 갈아 끼웠는지 — 검사용 */
  maps: { tops: boolean; bottoms: boolean; shoes: boolean };
  /** 🐞 v3.9.7 — 입힌 천 그림이 실제로 **불투명한지**(알파 표본 비율 0~1) — 검사용.
   *  0 에 가까우면 옷이 사라진 것이므로 E2E 가 이 값을 봅니다. */
  mapAlpha: { tops: number; bottoms: number; shoes: number };
  /** 🐞 v3.9.7 — 원본 알파 마스크를 실제로 걸었는지(검사·디버그용) */
  masked: { tops: boolean; bottoms: boolean; shoes: boolean };
  /** 🎨 v3.9.6 — 어떤 그림을 입었는지(`tops:sport` 등) — 검사·안내용 */
  designs: { tops: string; bottoms: string; shoes: string };
  /** 실제로 붙은 소품 수 */
  decor: number;
  /** 검사용 — 붙은 소품 이름(`head:ribbon` 등) */
  decorNames: string[];
  /** 명세표에 없어 기본값으로 떨어진 파츠(검사·디버그용 — 정상이면 빈 배열) */
  unknown: string[];
  /** 모델 크기(모델 단위) */
  measure: VrmLookMeasure;
}

export interface VrmLookMeasure {
  height: number;
  topY: number;
  headY: number;
  shoulderY: number;
  chestY: number;
  hipsY: number;
  shoulderSpan: number;
  torsoFront: number;
}

/* ---------------- 색 ---------------- */

function optionColor(slot: AvatarSlot, id: string, fallback: string): string {
  const option = AVATAR_OPTIONS[slot]?.find((item) => item.id === id);
  return option?.color ?? fallback;
}

/** 색을 밝게/어둡게 (0.8 = 조금 어둡게, 1.2 = 밝게) */
export function shade(hex: string, factor: number): string {
  return shadeHex(hex, factor);
}

/** 너무 어두운 색은 살짝 끌어올려 — 체육복 트랙탑이 검정으로 보이지 않게 */
function vivid(hex: string): string {
  const color = new THREE.Color(hex);
  const luma = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  if (luma >= 0.22) return hex;
  return `#${color.lerp(new THREE.Color("#3f86e8"), 0.62).getHexString()}`;
}

/* ---------------- 3D 장식 만들기 도구 ---------------- */

type Vec3 = [number, number, number];

class Decor {
  group = new THREE.Group();
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private count = 0;

  private mat(color: string, metalness = 0.05, opts: { emissive?: string; opacity?: number } = {}) {
    const key = `${color}|${metalness}|${opts.emissive ?? ""}|${opts.opacity ?? 1}`;
    const found = this.mats.get(key);
    if (found) return found;
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.55,
      metalness,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
      side: THREE.DoubleSide,
    });
    if (opts.emissive) {
      material.emissive = new THREE.Color(opts.emissive);
      material.emissiveIntensity = 0.35;
    }
    this.mats.set(key, material);
    return material;
  }

  private add(mesh: THREE.Mesh, pos: Vec3, rot?: Vec3): THREE.Mesh {
    mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = false;
    this.group.add(mesh);
    this.count += 1;
    return mesh;
  }

  box(size: Vec3, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), this.mat(color, 0.05, opts)), pos, rot);
  }

  sphere(radius: number, color: string, pos: Vec3, scale: Vec3 = [1, 1, 1], opts?: { emissive?: string; opacity?: number }) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), this.mat(color, 0.05, opts));
    mesh.scale.set(scale[0], scale[1], scale[2]);
    return this.add(mesh, pos);
  }

  /** 위가 뾰족한 원뿔 — 왕관 가시·고양이 귀·리본 끝 */
  cone(radius: number, height: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(new THREE.Mesh(new THREE.ConeGeometry(radius, height, 10), this.mat(color, 0.05, opts)), pos, rot);
  }

  cyl(rTop: number, rBottom: number, height: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number; segments?: number }) {
    return this.add(
      new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, height, opts?.segments ?? 12, 1, false), this.mat(color, 0.05, opts)),
      pos,
      rot,
    );
  }

  torus(radius: number, tube: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 20), this.mat(color, 0.15, opts)), pos, rot);
  }

  /** 납작한 판(날개·깃) */
  plate(size: Vec3, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), this.mat(color, 0.02, opts)), pos, rot);
  }

  /** 별 — 마법소품·머리띠 장식 */
  star(radius: number, color: string, pos: Vec3, rot?: Vec3) {
    const shape = new THREE.Shape();
    for (let index = 0; index < 10; index += 1) {
      const angle = (Math.PI / 5) * index - Math.PI / 2;
      const radiusAt = index % 2 === 0 ? radius : radius * 0.45;
      const x = Math.cos(angle) * radiusAt;
      const y = Math.sin(angle) * radiusAt;
      if (index === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: radius * 0.3, bevelEnabled: false }), this.mat(color, 0.2, { emissive: color }));
    return this.add(mesh, pos, rot);
  }

  get size(): number {
    return this.count;
  }

  dispose(): void {
    this.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose();
    });
    for (const material of this.mats.values()) material.dispose();
    this.mats.clear();
  }
}

/* ---------------- 뼈 홀더(모델 축으로 정렬) ---------------- */

interface Frame {
  group: THREE.Group;
  bone: THREE.Object3D;
}

/**
 * 뼈에 붙는 홀더.
 *
 * - `origin: "model"` — 홀더의 원점을 **모델 원점(발밑)** 에 둡니다. 머리 장식은
 *   `measure.topY` 같은 **모델 좌표**를 그대로 쓰므로 이게 맞습니다.
 * - `origin: "bone"` — 원점을 **뼈 자체**에 둡니다. 손 소품(우산·가방)은 손을 기준으로 붙입니다.
 *
 * 두 경우 모두 홀더의 축은 **모델 축**(+Y 위 · -Z 앞)이라, 뼈의 축이 모델마다 달라도
 * 장식을 같은 규칙(위/앞/뒤)으로 붙일 수 있습니다. 뼈가 움직이면 장식도 함께 움직입니다.
 */
function frameAt(
  model: THREE.Object3D,
  bone: THREE.Object3D | undefined,
  origin: "model" | "bone" = "model",
): Frame | null {
  if (!bone) return null;
  const group = new THREE.Group();
  bone.add(group);
  bone.updateWorldMatrix(true, false);
  model.updateMatrixWorld(true);
  if (origin === "bone") return { group, bone };

  /* 홀더의 **월드 변환이 모델의 월드 변환과 똑같아지도록** 뼈 기준 로컬 행렬을 계산합니다.
     (위치·회전·배율을 한 번에 맞춥니다. 뼈마다 회전·배율이 달라도 안전합니다.
      예전처럼 회전·배율을 따로 계산하면 머리 뼈에서 장식이 발치로 내려앉았습니다.) */
  const boneWorld = new THREE.Matrix4().copy(bone.matrixWorld);
  const modelWorld = new THREE.Matrix4().copy(model.matrixWorld);
  const local = boneWorld.invert().multiply(modelWorld);
  local.decompose(group.position, group.quaternion, group.scale);
  return { group, bone };
}

function modelLocal(model: THREE.Object3D, bone: THREE.Object3D | undefined): THREE.Vector3 | null {
  if (!bone) return null;
  bone.updateWorldMatrix(true, false);
  const world = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
  return model.worldToLocal(world);
}

function measureModel(host: VrmLookHost): VrmLookMeasure {
  const { model, bones } = host;
  host.root.updateMatrixWorld(true);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  model.traverse((node) => {
    const mesh = node as THREE.Mesh & { isSkinnedMesh?: boolean; computeBoundingBox?: () => void; boundingBox?: THREE.Box3 | null };
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh && typeof mesh.computeBoundingBox === "function") {
      mesh.computeBoundingBox();
      if (mesh.boundingBox) box.union(mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    } else if (mesh.geometry) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (mesh.geometry.boundingBox) box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    }
  });
  // 월드 상자를 모델 좌표로 (모델 회전 π·배율 반영)
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const local = box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-0.35, 0, -0.2), new THREE.Vector3(0.35, 1.55, 0.2)) : box.clone().applyMatrix4(inv);
  const head = modelLocal(model, bones.head);
  const shoulder = modelLocal(model, bones.leftUpperArm);
  const shoulderRight = modelLocal(model, bones.rightUpperArm);
  const chest = modelLocal(model, bones.chest) ?? modelLocal(model, bones.upperChest);
  const hips = modelLocal(model, bones.hips);
  const headY = head?.y ?? local.max.y - 0.2;
  return {
    height: local.max.y - local.min.y,
    topY: local.max.y,
    headY,
    shoulderY: shoulder?.y ?? headY - 0.22,
    chestY: chest?.y ?? headY - 0.32,
    hipsY: hips?.y ?? local.min.y + 0.78,
    shoulderSpan: shoulder && shoulderRight ? Math.abs(shoulderRight.x - shoulder.x) : 0.32,
    /* 몸 앞면(z) — 모델이 -Z 를 보므로 상자의 **가장 앞** 값입니다. */
    torsoFront: local.min.z * 0.94,
  };
}

/* ==================================================================
 * 1) 옷 명세표 — OUTFIT_SPECS
 *    한 칸 = 옷 한 벌. 상의·하의·신발의 **천(그림)** 과 재질감만 선언합니다.
 *    새 옷은 여기에 한 칸 추가하면 `applyVrmLook()` 이 자동으로 입힙니다.
 * ================================================================== */

interface ClothPart {
  /** 천 기본색 — 고른 옷 색을 받아 정합니다 */
  base: (color: string) => string;
  /** 무늬 — plain · sport(체육복) · pleat(주름) · sneaker */
  pattern?: ClothPattern;
  /** 밑단·커프·허리 밴드 색 */
  band?: (color: string) => string;
  /** 목깃 색 */
  collar?: (color: string) => string;
  /** 옆 줄 스트라이프 색(두 줄) */
  stripes?: (color: string) => string[];
  /** 운동화 밑창·포인트 색 */
  accent?: (color: string) => string;
}

interface OutfitSpec {
  /** 재질 거칠기(0 = 거울, 1 = 무광) */
  roughness: number;
  /** 금속 광택 */
  metalness: number;
  tops: ClothPart;
  bottoms: ClothPart;
  shoes: ClothPart;
}

/** 옷 색을 받아 기본 천(흰 티)로 — 명세표에 없는 옷이 떨어지는 자리 */
const TEE_SPEC: OutfitSpec = {
  roughness: 0.78,
  metalness: 0.02,
  tops: { base: () => "#f9fafc", band: () => "#eef1f6", collar: () => "#e9edf4" },
  bottoms: { base: () => "#3d465a", band: () => "#333b4c" },
  shoes: { base: () => "#fdfefe", accent: () => "#dde4ee" },
};

const OUTFIT_SPECS: Record<string, OutfitSpec> = {
  /* 👕 v3.9.6 — 기본 옷: 깔끔한 흰 티 + 단정한 바지 + 흰 운동화 (사용자 확정) */
  tee: TEE_SPEC,
  sailor: {
    // 교복 — 흰 저고리 + 진한 주름 하의
    roughness: 0.48,
    metalness: 0.06,
    tops: { base: () => "#f8f6ef", band: () => "#efece2", collar: (color) => shade(color, 0.52) },
    bottoms: { base: (color) => shade(color, 0.62), band: (color) => shade(color, 0.5), pattern: "pleat" },
    shoes: { base: () => "#3a3448", accent: () => "#2a2536" },
  },
  hoodie: {
    // 후드 — 고른 색 그대로, 무광 면 소재 (그림은 새로 그립니다 — 후드티 그림이 남지 않게)
    roughness: 0.88,
    metalness: 0.02,
    tops: { base: (color) => color, band: (color) => shade(color, 0.86), collar: (color) => shade(color, 0.8) },
    /* 🐞 v3.9.7 — 하의는 상의와 **확실히 다른 톤**으로. 같은 색이면 짧은 하의(치마·반바지)가
       상의 밑단과 붙어 "옷이 사라진" 것처럼 보입니다(2026-12-15 실기 제보). */
    bottoms: { base: (color) => shade(color, 0.5), band: (color) => shade(color, 0.4) },
    shoes: { base: () => "#efe9df", accent: () => "#d8d1c5" },
  },
  cardigan: {
    // 가디건 — 살짝 밝은 상의 + 어두운 하의, 털실 느낌
    roughness: 0.92,
    metalness: 0.01,
    tops: { base: (color) => shade(color, 1.12), band: (color) => shade(color, 1.02), collar: (color) => shade(color, 0.92) },
    bottoms: { base: (color) => shade(color, 0.5), band: (color) => shade(color, 0.42) },
    shoes: { base: () => "#5b4a3a", accent: () => "#463829" },
  },
  denim: {
    // 데님 — 상하의를 같은 청록 계열로
    roughness: 0.8,
    metalness: 0.03,
    tops: { base: (color) => shade(color, 0.96), band: (color) => shade(color, 0.86) },
    bottoms: { base: (color) => shade(color, 0.6), band: (color) => shade(color, 0.5) },
    shoes: { base: () => "#efe9df", accent: () => "#d6cfc2" },
  },
  overalls: {
    // 멜빵 — 흰 셔츠 + 고른 색 바지
    roughness: 0.7,
    metalness: 0.02,
    tops: { base: () => "#f2eee2", band: () => "#e6e1d3", collar: () => "#dcd7c8" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86) },
    shoes: { base: () => "#ffffff", accent: () => "#e4e4e4" },
  },
  dress: {
    // 원피스 — 밝은 상의 + 고른 색 주름 하의
    roughness: 0.55,
    metalness: 0.02,
    tops: { base: () => "#fbf5ea", band: () => "#f2ebdd", collar: () => "#ece3d2" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86), pattern: "pleat" },
    shoes: { base: () => "#f6efe3", accent: () => "#e3d9c9" },
  },
  coat: {
    // 코트 — 상하의를 같은 색 계열로, 살짝 광택 있는 울
    roughness: 0.42,
    metalness: 0.1,
    tops: { base: (color) => color, band: (color) => shade(color, 0.84), collar: (color) => shade(color, 0.7) },
    bottoms: { base: (color) => shade(color, 0.6), band: (color) => shade(color, 0.52) },
    shoes: { base: () => "#3a3448", accent: () => "#2a2536" },
  },
  /* 🏃 체육복 — 산뜻한 트랙탑 + 흰/노란 두 줄 스트라이프 + 체육복 바지 + 운동화 */
  gym: {
    roughness: 0.9,
    metalness: 0.02,
    tops: {
      base: (color) => vivid(color),
      band: (color) => shade(vivid(color), 0.82),
      collar: () => "#ffffff",
      stripes: () => ["#ffffff", "#ffe066"],
      pattern: "sport",
    },
    /* 🐞 v3.9.7 — 체육복 바지는 트랙탑보다 **한참 진한 남색**으로(사진처럼).
       상의와 같은 파랑이면 여자 VRM 의 짧은 하의가 트랙탑 밑단과 이어져 하의가 사라진 것처럼 보였습니다. */
    bottoms: {
      base: (color) => shade(vivid(color), 0.55),
      band: (color) => shade(vivid(color), 0.42),
      stripes: () => ["#ffffff", "#ffe066"],
    },
    shoes: { base: () => "#ffffff", accent: (color) => shade(vivid(color), 0.78) },
  },
  varsity: {
    // 야구 점퍼 — 흰 몸판 + 고른 색 소매
    roughness: 0.62,
    metalness: 0.05,
    tops: {
      base: () => "#eff0f2",
      band: (color) => shade(color, 0.8),
      collar: (color) => shade(color, 0.7),
      stripes: (color) => [shade(color, 0.95), shade(color, 0.8)],
    },
    bottoms: { base: (color) => shade(color, 0.62), band: (color) => shade(color, 0.54) },
    shoes: { base: () => "#ffffff", accent: () => "#e0e4ea" },
  },
  suit: {
    // 정장 — 어두운 상하의에 살짝 광택
    roughness: 0.32,
    metalness: 0.2,
    tops: { base: (color) => shade(color, 0.92), band: (color) => shade(color, 0.84), collar: () => "#ffffff" },
    bottoms: { base: (color) => shade(color, 0.68), band: (color) => shade(color, 0.6) },
    shoes: { base: () => "#2a2632", accent: () => "#1e1a26" },
  },
  princess: {
    // 공주 드레스 — 밝은 상의 + 고른 색 주름 하의, 비단 느낌
    roughness: 0.38,
    metalness: 0.12,
    tops: { base: (color) => shade(color, 1.14), band: (color) => shade(color, 1.04), collar: () => "#ffffff" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.9), pattern: "pleat" },
    shoes: { base: () => "#f8eef6", accent: () => "#e6d6e4" },
  },
  idol: {
    // 아이돌 — 반짝이는 무대 의상
    roughness: 0.3,
    metalness: 0.24,
    tops: { base: (color) => shade(color, 1.02), band: (color) => shade(color, 0.9), collar: () => "#ffffff" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86) },
    shoes: { base: () => "#f5eefc", accent: () => "#e2d6f2" },
  },
  magical: {
    // 마법소녀 — 흰 상의 + 고른 색 주름 하의
    roughness: 0.34,
    metalness: 0.16,
    tops: { base: () => "#fdf8ff", band: (color) => shade(color, 1.1), collar: (color) => shade(color, 1.02) },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.88), pattern: "pleat" },
    shoes: { base: () => "#fdf1ff", accent: () => "#ebd9f2" },
  },
  hanbok: {
    // 개량 한복 — 저고리는 밝게, 치마는 고른 색
    roughness: 0.58,
    metalness: 0.05,
    tops: { base: (color) => shade(color, 1.1), band: (color) => shade(color, 1.0), collar: () => "#fdf8f2" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86), pattern: "pleat" },
    shoes: { base: () => "#f7e9de", accent: () => "#e4d4c6" },
  },
};

/** 스타일 하나의 천 종류를 그림 디자인으로 */
function clothOf(kind: ClothKind, part: ClothPart, color: string): ClothDesign {
  const base = part.base(color);
  return {
    kind,
    pattern: part.pattern ?? (kind === "shoes" ? "sneaker" : "plain"),
    base,
    band: part.band?.(color) ?? shade(base, 0.88),
    collar: part.collar?.(color),
    stripes: part.stripes?.(color),
    accent: part.accent?.(color) ?? shade(base, 0.85),
  };
}

/* ==================================================================
 * 2) 소품 명세표 — PROP_SPECS
 *    한 칸 = 소품 하나. **어느 뼈에 붙일지 + 어떻게 그릴지**만 선언합니다.
 *    새 모자·날개·손 소품은 여기에 한 칸 추가하면 자동으로 붙습니다.
 * ================================================================== */

type PropSlot = "accessory" | "back" | "hand";
type BoneKey = "head" | "spine" | "rightHand" | "leftHand";

interface PropSpec {
  /** 붙일 뼈 */
  bone: BoneKey;
  /** 그림 — 모델 좌표(발밑 원점) 기준 */
  draw: (deco: Decor, measure: VrmLookMeasure) => void;
  /** 손 소품은 손 뼈 축에 눕지 않게 **모델 축으로 세웁니다** */
  align?: boolean;
}

/**
 * 머리 위(정수리) 기준 — 모자·리본을 같은 자리에 올립니다.
 * 홀더 원점이 **모델 원점(발밑)** 이므로 `y` 는 모델 좌표(정수리 높이)입니다.
 */
function headAnchor(measure: VrmLookMeasure): { y: number; radius: number } {
  const radius = Math.max(0.1, (measure.topY - measure.headY) * 0.52);
  return { y: measure.topY - 0.03, radius };
}

/* ---------------- 머리 소품 ---------------- */

const HEAD_PROPS: Record<string, PropSpec> = {
  ribbon: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.sphere(0.022, "#f2789a", [-radius * 0.55, y + 0.01, radius * 0.2], [1, 1, 1]);
      deco.cone(0.04, 0.09, "#f2789a", [-radius * 0.82, y + 0.02, radius * 0.2], [0, 0, 1.25]);
      deco.cone(0.04, 0.09, "#f2789a", [-radius * 0.28, y + 0.02, radius * 0.2], [0, 0, -1.25]);
    },
  },
  glasses: {
    bone: "head",
    draw: (deco, measure) => {
      const head = measure.topY - measure.headY;
      const y = measure.headY + head * 0.42;
      const front = -head * 0.62;
      for (const side of [-1, 1]) {
        deco.torus(0.038, 0.007, "#4a3f3a", [side * 0.045, y, front], [0, 0, 0]);
        deco.box([0.03, 0.006, 0.006], "#4a3f3a", [side * 0.085, y + 0.004, front * 0.78]);
      }
      deco.box([0.026, 0.007, 0.006], "#4a3f3a", [0, y, front]);
    },
  },
  headphones: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.torus(radius * 0.9, 0.014, "#3f3a52", [0, y - radius * 0.35, 0], [0, 0, 0]);
      for (const side of [-1, 1]) {
        deco.cyl(0.045, 0.045, 0.03, "#5a5372", [side * radius * 0.95, y - radius * 0.55, 0], [0, 0, Math.PI / 2]);
      }
    },
  },
  beret: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.sphere(radius * 0.92, "#c94f5a", [0.012, y - 0.045, 0.005], [1.12, 0.5, 1.06]);
      deco.sphere(0.011, "#8f2f38", [0.012, y - 0.005, 0.005], [1, 1.5, 1]);
      deco.plate([radius * 0.42, 0.016, 0.045], "#b9414c", [radius * 0.42, y - 0.075, 0], [0, 0, 0.22]);
    },
  },
  cap: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.sphere(radius, "#4f6f9c", [0, y, 0], [1.05, 0.62, 1.05]);
      deco.plate([radius * 0.95, 0.016, radius * 0.85], "#3d5b84", [0, y - 0.035, -radius * 0.62], [0.1, 0, 0]);
    },
  },
  sunglasses: {
    bone: "head",
    draw: (deco, measure) => {
      const head = measure.topY - measure.headY;
      const y = measure.headY + head * 0.42;
      const front = -head * 0.62;
      for (const side of [-1, 1]) deco.plate([0.06, 0.04, 0.012], "#26222e", [side * 0.046, y, front]);
      deco.box([0.022, 0.007, 0.008], "#26222e", [0, y, front]);
    },
  },
  "flower-crown": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      const colors = ["#ff9ec4", "#ffe08a", "#b7a6f5", "#8fd6c4", "#ffb3a0"];
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2;
        deco.sphere(0.017, colors[index % colors.length], [Math.cos(angle) * radius * 0.95, y - 0.02, Math.sin(angle) * radius * 0.95]);
      }
    },
  },
  beanie: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.sphere(radius, "#e0748a", [0, y - 0.01, 0], [1.05, 0.8, 1.05]);
      deco.torus(radius * 0.98, 0.018, "#c95f75", [0, y - 0.055, 0], [Math.PI / 2, 0, 0]);
      deco.sphere(0.022, "#fff1f4", [0, y + 0.075, 0], [1, 1, 1]);
    },
  },
  crown: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.cyl(radius * 0.72, radius * 0.78, 0.05, "#f2c94c", [0, y + 0.01, 0], [0, 0, 0], { segments: 16 });
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2;
        deco.cone(0.022, 0.06, "#f2c94c", [Math.cos(angle) * radius * 0.7, y + 0.06, Math.sin(angle) * radius * 0.7]);
      }
      for (const side of [-1, 1]) deco.sphere(0.014, "#ff6f91", [side * radius * 0.35, y + 0.02, -radius * 0.6]);
      deco.sphere(0.016, "#7fd0ff", [0, y + 0.02, -radius * 0.78]);
    },
  },
  tiara: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.torus(radius * 0.62, 0.012, "#f5d76e", [0, y + 0.005, 0], [Math.PI / 2 - 0.15, 0, 0]);
      deco.star(0.026, "#ffeaa0", [0, y + 0.04, -radius * 0.55]);
      for (const side of [-1, 1]) deco.sphere(0.012, "#8fd6f5", [side * radius * 0.34, y + 0.02, -radius * 0.42]);
    },
  },
  "star-band": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      deco.torus(radius * 0.95, 0.012, "#f5a7d2", [0, y - 0.02, 0], [Math.PI / 2 - 0.1, 0, 0]);
      for (let index = 0; index < 3; index += 1) {
        const angle = -0.6 + index * 0.6;
        deco.star(0.022, "#ffe9a8", [Math.sin(angle) * radius, y + 0.015, -Math.cos(angle) * radius]);
      }
    },
  },
  "cat-ears": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      for (const side of [-1, 1]) {
        deco.cone(0.05, 0.11, "#3b3340", [side * radius * 0.62, y + 0.045, 0], [0, 0, side * -0.32]);
        deco.cone(0.028, 0.06, "#ffb7cf", [side * radius * 0.62, y + 0.04, -0.008], [0, 0, side * -0.32]);
      }
    },
  },
  "bunny-ears": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius } = headAnchor(measure);
      for (const side of [-1, 1]) {
        deco.sphere(0.03, "#fbeaf1", [side * radius * 0.36, y + 0.13, 0], [0.8, 3.1, 0.6], {});
        deco.sphere(0.018, "#ffc0d6", [side * radius * 0.36, y + 0.13, -0.012], [0.7, 2.6, 0.5], {});
      }
    },
  },
};

/* ---------------- 등 뒤(날개) ---------------- */

const BACK_PROPS: Record<string, PropSpec> = {
  angel: { bone: "spine", draw: (deco, measure) => buildBack(deco, measure, "angel") },
  fairy: { bone: "spine", draw: (deco, measure) => buildBack(deco, measure, "fairy") },
  butterfly: { bone: "spine", draw: (deco, measure) => buildBack(deco, measure, "butterfly") },
};

function buildBack(deco: Decor, measure: VrmLookMeasure, id: string): void {
  const wingY = measure.chestY + 0.05;
  const colors: Record<string, [string, string]> = {
    angel: ["#ffffff", "#eaf3ff"],
    fairy: ["#bfe9ff", "#e8f9ff"],
    butterfly: ["#ffb3d1", "#ffe08a"],
  };
  const [main, edgeColor] = colors[id] ?? colors.angel;
  const big = id === "angel" ? 1 : 0.8;
  for (const side of [-1, 1]) {
    deco.plate([0.02, 0.26 * big, 0.12 * big], main, [side * 0.11, wingY, 0.1], [0.1, side * 0.5, side * 0.18], { opacity: 0.92 });
    deco.plate([0.018, 0.16 * big, 0.09 * big], edgeColor, [side * 0.14, wingY - 0.13 * big, 0.11], [0.1, side * 0.55, side * 0.3], { opacity: 0.9 });
    deco.box([0.012, 0.2 * big, 0.01], edgeColor, [side * 0.1, wingY + 0.02, 0.1], [0, side * 0.5, side * 0.18]);
  }
}

/* ---------------- 손 소품 ---------------- */

const HAND_PROPS: Record<string, PropSpec> = {
  umbrella: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "umbrella") },
  balloon: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "balloon") },
  flower: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "flower") },
  book: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "book") },
  bag: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "bag") },
  wand: { bone: "rightHand", align: true, draw: (deco) => buildHand(deco, "wand") },
};

function buildHand(deco: Decor, id: string): void {
  const y = 0.0;
  if (id === "umbrella") {
    deco.cyl(0.006, 0.006, 0.44, "#8a6a4a", [0, y, 0], [0, 0, 0]);
    deco.cone(0.19, 0.12, "#7fb3e8", [0, y + 0.2, 0], [0, 0, 0]);
    deco.torus(0.19, 0.008, "#5f95c8", [0, y + 0.14, 0], [Math.PI / 2, 0, 0]);
    deco.torus(0.02, 0.007, "#e8b45a", [0, y - 0.24, 0], [Math.PI / 2, 0, 0]);
  } else if (id === "balloon") {
    deco.sphere(0.075, "#ff8fb3", [0, y + 0.2, 0], [1, 1.15, 1]);
    deco.box([0.004, 0.22, 0.004], "#f0e6d2", [0, y + 0.06, 0]);
  } else if (id === "flower") {
    deco.cyl(0.005, 0.005, 0.24, "#5f9a52", [0, y + 0.06, 0], [0, 0, 0]);
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      deco.sphere(0.026, "#ff9ec4", [Math.cos(angle) * 0.028, y + 0.19, Math.sin(angle) * 0.028], [1, 0.6, 1]);
    }
    deco.sphere(0.018, "#ffe08a", [0, y + 0.19, 0]);
  } else if (id === "book") {
    deco.plate([0.12, 0.15, 0.035], "#5f7fbf", [0, y - 0.04, 0], [0.2, 0, 0]);
    deco.plate([0.11, 0.14, 0.03], "#fbf6ea", [0, y - 0.045, 0.002], [0.2, 0, 0]);
    deco.plate([0.02, 0.14, 0.032], "#3f5c96", [0.045, y - 0.04, 0], [0.2, 0, 0]);
  } else if (id === "bag") {
    deco.plate([0.1, 0.09, 0.05], "#c98a5a", [0, y - 0.12, 0.02]);
    deco.torus(0.045, 0.008, "#a86d43", [0, y - 0.06, 0.02], [0, 0, 0]);
    deco.sphere(0.01, "#f2d27a", [0, y - 0.12, -0.02]);
  } else if (id === "wand") {
    deco.cyl(0.006, 0.008, 0.28, "#f3e3ff", [0, y + 0.1, 0], [0, 0, 0]);
    deco.star(0.05, "#ffeaa0", [0, y + 0.27, 0]);
    for (const side of [-1, 1]) deco.sphere(0.016, "#fff6c9", [side * 0.05, y + 0.3, 0], [1, 1, 1], { emissive: "#fff6c9" });
  }
}

/** 슬롯 → 명세표. `applyVrmLook()` 은 이 표만 봅니다. */
const PROP_SPECS: Record<PropSlot, Record<string, PropSpec>> = {
  accessory: HEAD_PROPS,
  back: BACK_PROPS,
  hand: HAND_PROPS,
};

/** 소품 이름 앞에 붙는 이름표 — 검사·디버그가 `head:ribbon` 처럼 읽습니다 */
const PROP_PREFIX: Record<PropSlot, string> = { accessory: "head", back: "back", hand: "hand" };

/* ==================================================================
 * 3) 적용 — Clean Reset & Apply
 * ================================================================== */

interface MountedDecor {
  frames: Frame[];
  decos: Decor[];
}

const mounted = new WeakMap<THREE.Object3D, MountedDecor>();

/** 붙여 둔 소품을 **전부** 뗍니다(이전 파츠가 남지 않게) */
function clearDecor(host: VrmLookHost): void {
  const previous = mounted.get(host.root);
  if (!previous) return;
  for (const frame of previous.frames) frame.group.parent?.remove(frame.group);
  for (const deco of previous.decos) deco.dispose();
  mounted.delete(host.root);
}

/**
 * 재질을 **원래 상태로** 되돌립니다 — 그림(원본 후드티)·색·재질감·발광까지.
 * 적용할 때마다 이걸 먼저 부르므로 "이전 옷이 남는" 상태가 생기지 않습니다.
 */
export function resetCloth(host: VrmLookHost): number {
  let restored = 0;
  for (const entry of host.materials) {
    const material = entry.material;
    const userData = (material.userData ??= {});
    if ("origMap" in userData) material.map = (userData.origMap as THREE.Texture | null) ?? null;
    if ("origColor" in userData) material.color?.set(userData.origColor as string);
    if ("origRoughness" in userData && typeof material.roughness === "number") {
      material.roughness = Number(userData.origRoughness);
    }
    if ("origMetalness" in userData && typeof material.metalness === "number") {
      material.metalness = Number(userData.origMetalness);
    }
    /* 🐞 v3.9.7 — 투명·깊이·알파 컷도 **원래 값으로** 되돌립니다.
       (옷을 바꾸다 transparent/opacity 가 한 번이라도 어긋나면 옷이 비쳐 보이거나 사라집니다.) */
    if ("origTransparent" in userData) material.transparent = Boolean(userData.origTransparent);
    if ("origOpacity" in userData) material.opacity = Number(userData.origOpacity);
    if ("origDepthWrite" in userData) material.depthWrite = Boolean(userData.origDepthWrite);
    if ("origAlphaTest" in userData) material.alphaTest = Number(userData.origAlphaTest);
    if (material.emissive) material.emissiveIntensity = 0.05;
    material.needsUpdate = true;
    restored += 1;
  }
  return restored;
}

/** 원본 그림으로 되돌립니다(기본 옷·검사용) */
export function restoreOriginalCloth(host: VrmLookHost): number {
  return resetCloth(host);
}

/**
 * 천 그림을 재질에 입힙니다 — `color` 는 흰색(그림 그대로 보이게).
 * 원본 그림·색·재질감은 **처음 한 번만** 보관합니다(되돌릴 기준).
 */
function paintCloth(material: VrmLookMaterial["material"], design: ClothDesign, spec: OutfitSpec): { painted: boolean; alpha: number; masked: boolean } {
  const userData = (material.userData ??= {});
  if (!("origMap" in userData)) userData.origMap = material.map ?? null;
  if (!("origColor" in userData)) userData.origColor = `#${material.color?.getHexString() ?? "ffffff"}`;
  if (!("origRoughness" in userData)) userData.origRoughness = material.roughness ?? 1;
  if (!("origMetalness" in userData)) userData.origMetalness = material.metalness ?? 0;
  /* 🐞 v3.9.7 — 투명·깊이·알파 컷의 **원래 값**을 처음 한 번 보관합니다(되돌릴 기준). */
  if (!("origTransparent" in userData)) userData.origTransparent = material.transparent ?? false;
  if (!("origOpacity" in userData)) userData.origOpacity = material.opacity ?? 1;
  if (!("origDepthWrite" in userData)) userData.origDepthWrite = material.depthWrite ?? true;
  if (!("origAlphaTest" in userData)) userData.origAlphaTest = material.alphaTest ?? 0;

  const original = (userData.origMap as THREE.Texture | null | undefined) ?? null;
  /* 🔍 UV 확인용 — `localStorage['taerin:debug:cloth'] = 'quad'` 이면 네 칸(빨강·초록·파랑·노랑)을 입혀
     텍스처 좌표가 몸의 어디에 붙는지 눈으로 봅니다(설계·검사용, 평소엔 꺼져 있습니다). */
  const debugMode = typeof localStorage !== "undefined" ? localStorage.getItem("taerin:debug:cloth") : null;
  const debug =
    debugMode === "quad" || debugMode === "cols" ? debugQuadrantTexture(original, debugMode === "cols" ? "cols" : "quad") : null;
  const texture = debug ?? clothTexture(design, original);
  if (!texture) return { painted: false, alpha: 0, masked: false };
  material.map = texture;
  material.color?.set("#ffffff");
  if (typeof material.roughness === "number") material.roughness = spec.roughness;
  if (typeof material.metalness === "number") material.metalness = spec.metalness;
  if (material.emissive) material.emissiveIntensity = 0.02;
  /* 🐞 v3.9.7 — 옷은 **불투명**하게. (원래 값은 위에서 보관했고 `resetCloth()` 가 되돌립니다.)
     알파 컷(alphaTest)은 그대로 둘게요 — VRM 옷 재질의 구멍(깃·소매 잘림)은 원본 알파를 따라가니까요. */
  material.transparent = false;
  material.opacity = 1;
  material.depthWrite = true;
  material.needsUpdate = true;
  const alpha = Number(texture.userData?.alphaCoverage ?? 1);
  return { painted: true, alpha, masked: Boolean(texture.userData?.masked) };
}

/** 🐞 손 소품을 **모델 축으로** 세웁니다(손 뼈 축이 모델마다 달라 우산이 눕던 문제) */
function alignToModel(group: THREE.Object3D, bone: THREE.Object3D, model: THREE.Object3D): void {
  bone.updateWorldMatrix(true, false);
  model.updateMatrixWorld(true);
  const boneWorld = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorld);
  const modelWorld = new THREE.Quaternion();
  model.getWorldQuaternion(modelWorld);
  group.quaternion.copy(boneWorld.invert().multiply(modelWorld));
}

/**
 * 🎨 파츠를 VRM 에 입힙니다 — **한 번에 하나의 파이프라인**.
 *
 * 1) 이전 옷 그림·소품을 전부 비웁니다(`clearDecor` + `resetCloth`).
 * 2) 재질 이름(HAIR/Tops/Bottoms/Shoes)으로 옷 그림을 입힙니다(OUTFIT_SPECS).
 * 3) 슬롯(accessory/back/hand)마다 PROP_SPECS 한 칸을 찾아 뼈에 붙입니다.
 */
export function applyVrmLook(host: VrmLookHost, parts: AvatarParts): VrmLookState {
  /* 1) 완전 초기화 — 남은 소품을 먼저 떼고(측정 전에!), 옷 재질도 원래대로 */
  clearDecor(host);
  resetCloth(host);
  const measure = measureModel(host);

  const hairHex = optionColor("hairColor", parts.hairColor, "#6b4a35");
  const outfitHex = optionColor("outfitColor", parts.outfitColor, "#2f3d66");
  const unknown: string[] = [];
  const spec = OUTFIT_SPECS[parts.outfit];
  if (!spec) unknown.push(["outfit", String(parts.outfit), "no-spec"].join(":"));
  const outfit = spec ?? TEE_SPEC;

  /* 2) 옷 — 상의·하의·신발의 천 그림 */
  const designs = {
    tops: clothOf("tops", outfit.tops, outfitHex),
    bottoms: clothOf("bottoms", outfit.bottoms, outfitHex),
    shoes: clothOf("shoes", outfit.shoes, outfitHex),
  };
  const painted = { hair: 0, tops: 0, bottoms: 0, shoes: 0 };
  const maps = { tops: false, bottoms: false, shoes: false };
  const mapAlpha = { tops: 1, bottoms: 1, shoes: 1 };
  const masked = { tops: false, bottoms: false, shoes: false };
  /** 한 재질에 칠한 결과를 모읍니다 — 여러 재질이면 **가장 흐린 값**을 남깁니다(검사 기준). */
  const noteCloth = (
    slot: ClothKind,
    result: { painted: boolean; alpha: number; masked: boolean },
  ): void => {
    if (!result.painted) return;
    maps[slot] = true;
    mapAlpha[slot] = Math.min(mapAlpha[slot], result.alpha);
    masked[slot] = masked[slot] || result.masked;
  };
  for (const entry of host.materials) {
    const name = entry.name;
    const material = entry.material;
    if (/HAIR/i.test(name)) {
      material.color?.set(hairHex);
      if (typeof material.roughness === "number") material.roughness = 0.62;
      if (typeof material.metalness === "number") material.metalness = 0.05;
      if (material.emissive) {
        material.emissive.set(hairHex);
        material.emissiveIntensity = 0.06;
      }
      painted.hair += 1;
    } else if (/Tops/i.test(name)) {
      painted.tops += 1;
      noteCloth("tops", paintCloth(material, designs.tops, outfit));
    } else if (/Bottoms/i.test(name)) {
      painted.bottoms += 1;
      noteCloth("bottoms", paintCloth(material, designs.bottoms, outfit));
    } else if (/Shoes/i.test(name)) {
      painted.shoes += 1;
      noteCloth("shoes", paintCloth(material, designs.shoes, outfit));
    }
    // 피부(_SKIN)·얼굴(_FACE)은 모델 그대로 — 얼굴이 어색해지지 않게 건드리지 않습니다.
  }

  /* 3) 소품 — 명세표를 돌면서 붙입니다(새 소품은 표에 한 칸만 추가) */
  const store: MountedDecor = { frames: [], decos: [] };
  const decoNames: string[] = [];
  const frameFor = (name: BoneKey, origin: "model" | "bone" = "model"): Frame | null =>
    frameAt(host.model, host.bones[name], origin);
  const frames = new Map<BoneKey, Frame | null>();

  for (const slot of Object.keys(PROP_SPECS) as PropSlot[]) {
    const id = parts[slot];
    if (!id || id === "none") continue;
    const prop = PROP_SPECS[slot][id];
    if (!prop) {
      unknown.push(`${slot}:${id}`);
      continue;
    }
    const origin = prop.bone === "rightHand" || prop.bone === "leftHand" ? "bone" : "model";
    if (!frames.has(prop.bone)) frames.set(prop.bone, frameFor(prop.bone, origin));
    let frame = frames.get(prop.bone) ?? null;
    /* 손 소품 — 오른손이 없으면 왼손에 */
    if (!frame && (prop.bone === "rightHand" || prop.bone === "leftHand")) {
      const fallback: BoneKey = prop.bone === "rightHand" ? "leftHand" : "rightHand";
      if (!frames.has(fallback)) frames.set(fallback, frameFor(fallback, "bone"));
      frame = frames.get(fallback) ?? null;
    }
    if (!frame) {
      unknown.push(`${slot}:${id}:no-bone`);
      continue;
    }
    const deco = new Decor();
    prop.draw(deco, measure);
    frame.group.add(deco.group);
    if (prop.align || prop.bone === "rightHand" || prop.bone === "leftHand") alignToModel(deco.group, frame.bone, host.model);
    frame.bone.userData.taerinDecor = `${PROP_PREFIX[slot]}:${id}`;
    store.decos.push(deco);
    decoNames.push(`${PROP_PREFIX[slot]}:${id}`);
  }

  for (const frame of frames.values()) {
    if (frame) store.frames.push(frame);
  }
  mounted.set(host.root, store);

  const state: VrmLookState = {
    hairColor: parts.hairColor,
    hairHex,
    outfit: parts.outfit,
    outfitColor: parts.outfitColor,
    topsHex: designs.tops.base,
    bottomsHex: designs.bottoms.base,
    shoesHex: designs.shoes.base,
    painted,
    maps,
    mapAlpha,
    masked,
    designs: {
      tops: `${designs.tops.kind}:${designs.tops.pattern}`,
      bottoms: `${designs.bottoms.kind}:${designs.bottoms.pattern}`,
      shoes: `${designs.shoes.kind}:${designs.shoes.pattern}`,
    },
    decor: decoNames.length,
    decorNames: decoNames,
    unknown,
    measure,
  };
  (host.root.userData as { taerinLook?: VrmLookState }).taerinLook = state;
  return state;
}

export function readVrmLookState(root: THREE.Object3D): VrmLookState | null {
  return (root.userData as { taerinLook?: VrmLookState }).taerinLook ?? null;
}

/** 🎨 v3.9.6 — 꾸미기 카드 썸네일이 쓸 색(상의·하의·스트라이프) */
export function outfitSwatch(outfit: string, colorHex: string): { tops: string; bottoms: string; stripes: string[] } {
  const spec = OUTFIT_SPECS[outfit] ?? TEE_SPEC;
  const tops = clothOf("tops", spec.tops, colorHex);
  const bottoms = clothOf("bottoms", spec.bottoms, colorHex);
  return { tops: tops.base, bottoms: bottoms.base, stripes: tops.stripes ?? [] };
}

/** 명세표에 있는 옷 목록(검사·안내용) */
export function outfitSpecIds(): string[] {
  return Object.keys(OUTFIT_SPECS);
}

/** 명세표에 있는 소품 목록(검사·안내용) */
export function propSpecIds(slot: PropSlot): string[] {
  return Object.keys(PROP_SPECS[slot]);
}

/* ---------------- 지금 저장된 파츠 / 즉시 알림 ---------------- */

/** 기기에 저장된(확정된) 아바타 파츠 — 저장 전 미리보기는 화면이 따로 넘깁니다. */
export function storedLookParts(): AvatarParts {
  return loadStoredAvatar().parts;
}

const lookListeners = new Set<(parts: AvatarParts) => void>();

export function onVrmLookChange(listener: (parts: AvatarParts) => void): () => void {
  lookListeners.add(listener);
  return () => lookListeners.delete(listener);
}

/** [✓ 적용] 으로 확정 저장했을 때 — 이미 떠 있는 모든 VRM 이 새로고침 없이 바로 갈아입습니다. */
export function broadcastVrmLook(parts: AvatarParts): void {
  for (const listener of Array.from(lookListeners)) listener(parts);
}

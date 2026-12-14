/**
 * 🎨 태린이 마을 — VRM 실시간 꾸미기 (v3.9.1 · v3.9.3 개편).
 *
 * 정리: 2026-12-14 사용자 요청
 *   "옷·머리·소품을 눌러도 VRM 아바타가 그대로다. 누르면 실제로 머리색·옷·소품이 바뀌어야 하고,
 *    [✅ 적용하기] 를 눌렀을 때만 저장돼야 한다."
 *
 * ## 무엇을 하나
 * 먼저 `node scripts/vrm-inspect.mjs` 로 두 `.vrm` 의 실제 이름을 확인했습니다(추측 금지).
 * - 머리카락: `F00_000_Hair_00_HAIR` · `F00_000_Hair_00_HAIR_1` · `F00_000_00_HairBack_00_HAIR` (여)
 *   `M00_000_Hair_00_HAIR` (남)
 * - 상의: `F00_006_01_Tops_01_CLOTH` / `M00_006_01_Tops_01_CLOTH`
 * - 하의: `F00_001_01_Bottoms_01_CLOTH` / `M00_001_01_Bottoms_01_CLOTH`
 * - 신발: `F00_001_01_Shoes_01_CLOTH` / `M00_007_01_Shoes_01_CLOTH`
 * - 사람 뼈(VRM 0.x humanBones): `J_Bip_C_Hips · Spine · Chest · UpperChest · Neck · Head`,
 *   `J_Bip_L/R_UpperArm · LowerArm · Hand`, `J_Bip_L/R_Foot · ToeBase`
 * 그래서 **머티리얼 이름 규칙**(HAIR / Tops / Bottoms / Shoes)과 **뼈 이름**(BONE_ALIASES)으로 붙입니다.
 *
 * ## 규칙 (다시 깨지 않게)
 * 1. 색은 그 머티리얼의 **색만** 바꿉니다 — 텍스처(로고·주름)는 그대로 살립니다.
 * 2. 🐞 **v3.9.3 — VRM 몸통 위에 네모 박스를 덧씌우지 않습니다.**
 *    2026-12-14 사진 `6770`: 후드 위에 코트 자락 박스가 떠 "초록 네모 상자"로 보였습니다.
 *    옷 스타일은 **상의·하의·신발의 색 + 재질감(roughness·metalness·glow)** 으로만 구분합니다.
 * 3. 몸에 붙이는 3D 소품은 **얼굴(머리)·등(날개)·손(무기·소품)** 뿐 — 몸통·허리에는 아무것도 안 붙입니다.
 *    소품은 **실제 뼈**에 붙어 걸을 때 같이 움직이고, 뼈의 월드 회전을 읽어 모델 축(+Y 위 · -Z 앞)으로 맞춥니다.
 * 4. 마을·내 집·건물 안·낚시터·미리보기가 모두 `mountVrmAvatar()` 를 쓰므로, 여기 `applyVrmLook()` 를
 *    그 안에서 부르면 **전 화면이 같은 옷**이 됩니다.
 * 5. 적용 전 미리보기(draft)는 `parts` 인자로만 들어옵니다 — 저장은 화면(`TaerinAvatar`)이 [✅ 적용하기]에서 합니다.
 */

import * as THREE from "three";
import { AVATAR_OPTIONS, loadStoredAvatar, type AvatarParts, type AvatarSlot } from "./taerinAvatar";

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

/** 화면·검사가 읽는 꾸미기 결과 */
export interface VrmLookState {
  hairColor: string;
  hairHex: string;
  outfit: string;
  outfitColor: string;
  /** 🐞 v3.9.3 — 실제로 칠한 상의·하의·신발 색(검사용 — 옷을 바꾸면 이 값이 바뀝니다) */
  topsHex: string;
  bottomsHex: string;
  shoesHex: string;
  /** 이름 규칙으로 실제 칠한 재질 수(HAIR·Tops·Bottoms·Shoes) — 0 이면 옷이 안 바뀐 것 */
  painted: { hair: number; tops: number; bottoms: number; shoes: number };
  /** 실제로 붙은 소품·장식 수 */
  decor: number;
  /** 🐞 검사용 — 옷·소품이 정말 붙었는지 이름 목록 */
  decorNames: string[];
  /** 모델 크기(모델 단위) — 배치를 맞추는 데 씁니다 */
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
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString()}`;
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
 * - `origin: "model"` — 홀더의 원점을 **모델 원점(발밑)** 에 둡니다. 옷·머리 장식은
 *   `measure.shoulderY`·`topY` 같은 **모델 좌표**를 그대로 쓰므로 이게 맞습니다.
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
    /* 몸 앞면(z) — 모델이 -Z 를 보므로 상자의 **가장 앞** 값입니다.
       옷이 두꺼운 모델이라 안쪽에 붙이면 몸에 파묻혀 안 보입니다(첫 구현에서 교복 칼라가 안 보였습니다). */
    torsoFront: local.min.z * 0.94,
  };
}

/* ---------------- 옷 스타일 → 색·재질 (몸 위 장식 없음) ---------------- */

/**
 * 옷 스타일 하나가 바꾸는 것 — **상의·하의·신발의 색과 재질감**뿐입니다.
 *
 * 🐞 v3.9.3 — 2026-12-14 사용자 제보(사진 `6770`): VRM 이 이미 입고 있는 후드 위에
 * `BoxGeometry` 네모 판(코트 자락·멜빵·스커트)을 덧씌워, 초록 네모 상자가 몸 앞뒤로 떠 있었습니다.
 * VRM 은 옷이 한 벌 구워져 있어 메쉬를 갈아입힐 수 없으므로, **구워진 옷의 색·재질만** 바꿉니다
 * (교복=매끈한 흰 상의 + 진한 하의, 후드=무광, 정장=살짝 광택 …). 몸통에 겹치는 3D 장식은 0개입니다.
 */
interface OutfitLook {
  /** 상의 색 */
  tops: (color: string) => string;
  /** 하의 색 */
  bottoms: (color: string) => string;
  /** 신발 색 */
  shoes: (color: string) => string;
  /** 재질 거칠기(0 = 거울, 1 = 무광) */
  roughness: number;
  /** 금속 광택 */
  metalness: number;
  /** 옷이 스스로 빛나는 정도(아이돌·마법소녀만) */
  glow?: number;
}

const OUTFIT_STYLES: Record<string, OutfitLook> = {
  sailor: {
    // 교복 — 흰 저고리 + 진한 하의, 매끈한 천
    tops: () => "#f7f4ec",
    bottoms: (color) => shade(color, 0.62),
    shoes: () => "#3a3448",
    roughness: 0.48,
    metalness: 0.06,
  },
  hoodie: {
    // 후드 — 고른 색 그대로, 무광 면 소재
    tops: (color) => color,
    bottoms: (color) => shade(color, 0.72),
    shoes: () => "#efe9df",
    roughness: 0.88,
    metalness: 0.02,
  },
  cardigan: {
    // 가디건 — 살짝 밝은 상의 + 어두운 하의, 털실 느낌
    tops: (color) => shade(color, 1.12),
    bottoms: (color) => shade(color, 0.5),
    shoes: () => "#5b4a3a",
    roughness: 0.92,
    metalness: 0.01,
  },
  denim: {
    // 데님 — 상하의를 같은 청록 계열로, 살짝 거친 질감
    tops: (color) => shade(color, 0.96),
    bottoms: (color) => shade(color, 0.82),
    shoes: () => "#efe9df",
    roughness: 0.8,
    metalness: 0.03,
  },
  overalls: {
    // 멜빵 — 흰 셔츠 + 고른 색 바지
    tops: () => "#f2eee2",
    bottoms: (color) => color,
    shoes: () => "#ffffff",
    roughness: 0.7,
    metalness: 0.02,
  },
  dress: {
    // 원피스 — 상하의를 한 톤으로, 부드러운 천
    tops: () => "#fbf5ea",
    bottoms: (color) => color,
    shoes: () => "#f6efe3",
    roughness: 0.55,
    metalness: 0.02,
  },
  coat: {
    // 코트 — 상하의를 같은 색 계열로, 살짝 광택 있는 울
    tops: (color) => color,
    bottoms: (color) => shade(color, 0.6),
    shoes: () => "#3a3448",
    roughness: 0.42,
    metalness: 0.1,
  },
  gym: {
    // 체육복 — 고른 색 상의 + 진한 하의, 무광
    tops: (color) => color,
    bottoms: (color) => shade(color, 0.55),
    shoes: () => "#ffffff",
    roughness: 0.9,
    metalness: 0.02,
  },
  varsity: {
    // 야구 점퍼 — 흰 몸판 + 고른 색 소매 느낌(하의를 진하게)
    tops: () => "#eff0f2",
    bottoms: (color) => shade(color, 0.62),
    shoes: () => "#ffffff",
    roughness: 0.62,
    metalness: 0.05,
  },
  suit: {
    // 정장 — 어두운 상하의에 살짝 광택
    tops: (color) => shade(color, 0.92),
    bottoms: (color) => shade(color, 0.68),
    shoes: () => "#2a2632",
    roughness: 0.32,
    metalness: 0.2,
  },
  princess: {
    // 공주 드레스 — 밝은 상의 + 고른 색 하의, 비단 느낌
    tops: (color) => shade(color, 1.14),
    bottoms: (color) => color,
    shoes: () => "#f8eef6",
    roughness: 0.38,
    metalness: 0.12,
    glow: 0.06,
  },
  idol: {
    // 아이돌 — 반짝이는 무대 의상
    tops: (color) => shade(color, 1.02),
    bottoms: (color) => color,
    shoes: () => "#f5eefc",
    roughness: 0.3,
    metalness: 0.24,
    glow: 0.1,
  },
  magical: {
    // 마법소녀 — 흰 상의 + 고른 색 하의, 은은한 빛
    tops: () => "#fdf8ff",
    bottoms: (color) => color,
    shoes: () => "#fdf1ff",
    roughness: 0.34,
    metalness: 0.16,
    glow: 0.14,
  },
  hanbok: {
    // 개량 한복 — 저고리는 밝게, 치마는 고른 색, 은은한 천
    tops: (color) => shade(color, 1.1),
    bottoms: (color) => color,
    shoes: () => "#f7e9de",
    roughness: 0.58,
    metalness: 0.05,
  },
};


/* ---------------- 머리 소품 ---------------- */

/**
 * 머리 위(정수리) 기준 위치 — 모자·리본을 같은 자리에 올립니다.
 * 🐞 홀더 원점이 **모델 원점(발밑)** 이므로 `y` 는 모델 좌표(정수리 높이)입니다.
 *   (예전엔 머리 뼈 기준 오프셋(0.25)이라 리본이 발치에 붙었습니다.)
 */
function headAnchor(measure: VrmLookMeasure): { y: number; radius: number } {
  const radius = Math.max(0.1, (measure.topY - measure.headY) * 0.52);
  return { y: measure.topY - 0.03, radius };
}

const HEAD_ITEMS: Record<string, (deco: Decor, measure: VrmLookMeasure) => void> = {
  ribbon: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.sphere(0.022, "#f2789a", [-radius * 0.55, y + 0.01, radius * 0.2], [1, 1, 1]);
    deco.cone(0.04, 0.09, "#f2789a", [-radius * 0.82, y + 0.02, radius * 0.2], [0, 0, 1.25]);
    deco.cone(0.04, 0.09, "#f2789a", [-radius * 0.28, y + 0.02, radius * 0.2], [0, 0, -1.25]);
  },
  glasses: (deco, measure) => {
    const head = measure.topY - measure.headY;
    const y = measure.headY + head * 0.42;
    const front = -head * 0.62;
    for (const side of [-1, 1]) {
      deco.torus(0.038, 0.007, "#4a3f3a", [side * 0.045, y, front], [0, 0, 0]);
      deco.box([0.03, 0.006, 0.006], "#4a3f3a", [side * 0.085, y + 0.004, front * 0.78]);
    }
    deco.box([0.026, 0.007, 0.006], "#4a3f3a", [0, y, front]);
  },
  headphones: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.torus(radius * 0.9, 0.014, "#3f3a52", [0, y - radius * 0.35, 0], [0, 0, 0]);
    for (const side of [-1, 1]) {
      deco.cyl(0.045, 0.045, 0.03, "#5a5372", [side * radius * 0.95, y - radius * 0.55, 0], [0, 0, Math.PI / 2]);
    }
  },
  beret: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.sphere(radius * 0.92, "#c94f5a", [0.012, y - 0.045, 0.005], [1.12, 0.5, 1.06]);
    deco.sphere(0.011, "#8f2f38", [0.012, y - 0.005, 0.005], [1, 1.5, 1]);
    deco.plate([radius * 0.42, 0.016, 0.045], "#b9414c", [radius * 0.42, y - 0.075, 0], [0, 0, 0.22]);
  },
  cap: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.sphere(radius, "#4f6f9c", [0, y, 0], [1.05, 0.62, 1.05]);
    deco.plate([radius * 0.95, 0.016, radius * 0.85], "#3d5b84", [0, y - 0.035, -radius * 0.62], [0.1, 0, 0]);
  },
  sunglasses: (deco, measure) => {
    const head = measure.topY - measure.headY;
    const y = measure.headY + head * 0.42;
    const front = -head * 0.62;
    for (const side of [-1, 1]) {
      deco.plate([0.06, 0.04, 0.012], "#26222e", [side * 0.046, y, front]);
    }
    deco.box([0.022, 0.007, 0.008], "#26222e", [0, y, front]);
  },
  "flower-crown": (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    const colors = ["#ff9ec4", "#ffe08a", "#b7a6f5", "#8fd6c4", "#ffb3a0"];
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2;
      deco.sphere(0.017, colors[index % colors.length], [Math.cos(angle) * radius * 0.95, y - 0.02, Math.sin(angle) * radius * 0.95]);
    }
  },
  beanie: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.sphere(radius, "#e0748a", [0, y - 0.01, 0], [1.05, 0.8, 1.05]);
    deco.torus(radius * 0.98, 0.018, "#c95f75", [0, y - 0.055, 0], [Math.PI / 2, 0, 0]);
    deco.sphere(0.022, "#fff1f4", [0, y + 0.075, 0], [1, 1, 1]);
  },
  crown: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.cyl(radius * 0.72, radius * 0.78, 0.05, "#f2c94c", [0, y + 0.01, 0], [0, 0, 0], { segments: 16 });
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      deco.cone(0.022, 0.06, "#f2c94c", [Math.cos(angle) * radius * 0.7, y + 0.06, Math.sin(angle) * radius * 0.7]);
    }
    for (const side of [-1, 1]) deco.sphere(0.014, "#ff6f91", [side * radius * 0.35, y + 0.02, -radius * 0.6]);
    deco.sphere(0.016, "#7fd0ff", [0, y + 0.02, -radius * 0.78]);
  },
  tiara: (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.torus(radius * 0.62, 0.012, "#f5d76e", [0, y + 0.005, 0], [Math.PI / 2 - 0.15, 0, 0]);
    deco.star(0.026, "#ffeaa0", [0, y + 0.04, -radius * 0.55]);
    for (const side of [-1, 1]) deco.sphere(0.012, "#8fd6f5", [side * radius * 0.34, y + 0.02, -radius * 0.42]);
  },
  "star-band": (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    deco.torus(radius * 0.95, 0.012, "#f5a7d2", [0, y - 0.02, 0], [Math.PI / 2 - 0.1, 0, 0]);
    for (let index = 0; index < 3; index += 1) {
      const angle = -0.6 + index * 0.6;
      deco.star(0.022, "#ffe9a8", [Math.sin(angle) * radius, y + 0.015, -Math.cos(angle) * radius]);
    }
  },
  "cat-ears": (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    for (const side of [-1, 1]) {
      deco.cone(0.05, 0.11, "#3b3340", [side * radius * 0.62, y + 0.045, 0], [0, 0, side * -0.32]);
      deco.cone(0.028, 0.06, "#ffb7cf", [side * radius * 0.62, y + 0.04, -0.008], [0, 0, side * -0.32]);
    }
  },
  "bunny-ears": (deco, measure) => {
    const { y, radius } = headAnchor(measure);
    for (const side of [-1, 1]) {
      deco.sphere(0.03, "#fbeaf1", [side * radius * 0.36, y + 0.13, 0], [0.8, 3.1, 0.6], {});
      deco.sphere(0.018, "#ffc0d6", [side * radius * 0.36, y + 0.13, -0.012], [0.7, 2.6, 0.5], {});
    }
  },
};

/* ---------------- 등 뒤(날개) ---------------- */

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

/* ---------------- 적용 ---------------- */

interface MountedDecor {
  frames: Frame[];
  decos: Decor[];
}

const mounted = new WeakMap<THREE.Object3D, MountedDecor>();

function clearDecor(host: VrmLookHost): void {
  const previous = mounted.get(host.root);
  if (!previous) return;
  for (const frame of previous.frames) frame.group.parent?.remove(frame.group);
  for (const deco of previous.decos) deco.dispose();
  mounted.delete(host.root);
}

/**
 * 🐞 v3.9.3 — 손 소품을 **몸 기준 위(+Y)로 세웁니다.**
 *
 * 손 뼈는 모델마다·자세마다 축이 달라, 그대로 붙이면 우산·풍선·마법봉이 **옆으로 누워** 버립니다
 * (실측: 우산 캐노피가 엉덩이 옆에서 방패처럼 보였습니다).
 * 세상 기준으로 맞추면 몸이 돌 때 소품만 따로 서 있어 어색하므로, **모델 축에 맞춰** 세웁니다
 * (= 머리 장식과 같은 규칙). 손 **위치**는 그대로 두고 **방향만** 바로 세웁니다.
 */
function alignToModel(group: THREE.Object3D, bone: THREE.Object3D, model: THREE.Object3D): void {
  bone.updateWorldMatrix(true, false);
  model.updateMatrixWorld(true);
  const boneWorld = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWorld);
  const modelWorld = new THREE.Quaternion();
  model.getWorldQuaternion(modelWorld);
  group.quaternion.copy(boneWorld.invert().multiply(modelWorld));
}

function attach(frame: Frame | null, deco: Decor, name: string, store: MountedDecor): void {
  if (!frame) return;
  frame.group.add(deco.group);
  frame.bone.userData.taerinDecor = name;
  store.decos.push(deco);
}

/** 🎨 파츠(머리색·옷·소품·날개·손)를 VRM 에 실제로 입힙니다. */
export function applyVrmLook(host: VrmLookHost, parts: AvatarParts): VrmLookState {
  /* 🐞 측정보다 **먼저** 지난 장식을 뗍니다. 남겨 두고 재면 왕관·날개까지 상자에 들어가
     정수리 위치가 점점 높아지고, 장식이 머리 위로 날아갑니다(첫 구현에서 실제로 그랬습니다). */
  clearDecor(host);
  const measure = measureModel(host);
  const hairHex = optionColor("hairColor", parts.hairColor, "#6b4a35");
  const outfitHex = optionColor("outfitColor", parts.outfitColor, "#2f3d66");

  // 1) 재질 색 — 이름 규칙으로 찾습니다(위 문서 참고).
  const paint = (
    material: VrmLookMaterial["material"],
    hex: string,
    look?: OutfitLook,
    glow = 0,
  ): void => {
    material.color?.set(hex);
    /* 🎨 v3.9.3 — 옷 스타일은 **재질감**으로도 구분합니다(교복=매끈 · 후드=무광 · 정장=광택).
       네모 박스를 덧씌우지 않아도 스타일이 눈에 다르게 보입니다. */
    if (look) {
      if (typeof material.roughness === "number") material.roughness = look.roughness;
      if (typeof material.metalness === "number") material.metalness = look.metalness;
    }
    const strength = glow > 0 ? glow : look?.glow ?? 0;
    if (strength > 0 && material.emissive) {
      material.emissive.set(hex);
      material.emissiveIntensity = strength;
    } else if (material.emissive && glow === 0) {
      material.emissiveIntensity = 0.02;
    }
  };
  const style = OUTFIT_STYLES[parts.outfit];
  const topsHex = style ? style.tops(outfitHex) : outfitHex;
  const bottomsHex = style ? style.bottoms(outfitHex) : shade(outfitHex, 0.6);
  const shoesHex = style ? style.shoes(outfitHex) : "#3a3448";
  const painted = { hair: 0, tops: 0, bottoms: 0, shoes: 0 };
  for (const entry of host.materials) {
    const name = entry.name;
    if (/HAIR/i.test(name)) {
      paint(entry.material, hairHex, undefined, 0.06);
      painted.hair += 1;
    } else if (/Tops/i.test(name)) {
      paint(entry.material, topsHex, style);
      painted.tops += 1;
    } else if (/Bottoms/i.test(name)) {
      paint(entry.material, bottomsHex, style);
      painted.bottoms += 1;
    } else if (/Shoes/i.test(name)) {
      paint(entry.material, shoesHex, style);
      painted.shoes += 1;
    }
    // 피부(_SKIN)·얼굴(_FACE)은 모델 그대로 — 얼굴이 어색해지지 않게 건드리지 않습니다.
  }

  /* 2) 몸 위에 두는 장식은 **얼굴·등·손 소품만** — 몸통(가슴·허리)에는 아무것도 덧씌우지 않습니다.
     (2026-12-14 사진 `6770`: 코트 자락·멜빵 박스가 몸 앞뒤로 둥 떠 있었습니다.) */
  const store: MountedDecor = { frames: [], decos: [] };
  const decoNames: string[] = [];
  const bone = (name: string) => frameAt(host.model, host.bones[name]);

  const headFrame = bone("head");
  if (headFrame) store.frames.push(headFrame);
  const chestFrame = bone("upperChest") ?? bone("chest");
  if (chestFrame) store.frames.push(chestFrame);
  const spineFrame = bone("spine");
  if (spineFrame) store.frames.push(spineFrame);
  const hipsFrame = bone("hips");
  if (hipsFrame) store.frames.push(hipsFrame);
  const handFrame = (name: "rightHand" | "leftHand") =>
    frameAt(host.model, host.bones[name], "bone");
  const rightHandFrame = handFrame("rightHand");
  if (rightHandFrame) store.frames.push(rightHandFrame);
  const leftHandFrame = handFrame("leftHand");
  if (leftHandFrame) store.frames.push(leftHandFrame);

  // 옷 스타일 포인트 — 🐞 v3.9.3: 몸통 네모 박스는 없앴습니다(옷은 위 1)의 재질로만).

  // 머리 소품
  const headItem = parts.accessory !== "none" ? HEAD_ITEMS[parts.accessory] : undefined;
  if (headItem && headFrame) {
    const deco = new Decor();
    headItem(deco, measure);
    attach(headFrame, deco, `head:${parts.accessory}`, store);
    decoNames.push(`head:${parts.accessory}`);
  }

  // 등 뒤 날개
  if (parts.back !== "none" && spineFrame) {
    const deco = new Decor();
    buildBack(deco, measure, parts.back);
    attach(spineFrame, deco, `back:${parts.back}`, store);
    decoNames.push(`back:${parts.back}`);
  }

  // 손 소품 — 오른손(없으면 왼손)
  if (parts.hand !== "none") {
    const frame = rightHandFrame ?? leftHandFrame;
    if (frame) {
      const deco = new Decor();
      buildHand(deco, parts.hand);
      attach(frame, deco, `hand:${parts.hand}`, store);
      // 🐞 손 뼈 축에 눕지 않게 세상 기준으로 세웁니다(우산·풍선·마법봉).
      alignToModel(deco.group, frame.bone, host.model);
      decoNames.push(`hand:${parts.hand}`);
    }
  }

  mounted.set(host.root, store);
  const state: VrmLookState = {
    hairColor: parts.hairColor,
    hairHex,
    outfit: parts.outfit,
    outfitColor: parts.outfitColor,
    topsHex,
    bottomsHex,
    shoesHex,
    painted,
    decor: decoNames.length,
    decorNames: decoNames,
    measure,
  };
  (host.root.userData as { taerinLook?: VrmLookState }).taerinLook = state;
  return state;
}

export function readVrmLookState(root: THREE.Object3D): VrmLookState | null {
  return (root.userData as { taerinLook?: VrmLookState }).taerinLook ?? null;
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

/** [✅ 적용하기] 로 확정 저장했을 때 — 이미 떠 있는 모든 VRM 이 새로고침 없이 바로 갈아입습니다. */
export function broadcastVrmLook(parts: AvatarParts): void {
  for (const listener of Array.from(lookListeners)) listener(parts);
}

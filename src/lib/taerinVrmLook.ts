/**
 * 🎨 태린이 마을 — VRM 꾸미기 **단일 명세표(선언형) 구조** (v3.10.0).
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
 * 마을 · 내 집 · 건물 안 · 사냥터 · 낚시터 · 미리보기 · 꾸미기 스튜디오
 *        └ mountVrmAvatar()  →  rig.applyLook(parts)  →  applyVrmLook(host, parts)
 *                                                          ├ 1) clearDecor()   ← 이전 소품·머리·옷 장식을 전부 뗌(잔재 0)
 *                                                          ├ 2) resetCloth()   ← 옷 재질·머리 메쉬를 원래대로
 *                                                          ├ 3) measureModel() ← 얼굴·머리카락 **실측 상자**
 *                                                          ├ 4) HAIR_SPECS     ← 머리 모양 14종(3D 메쉬)
 *                                                          ├ 5) OUTFIT_SPECS   ← 옷 천(그림) + 옷 3D 부속
 *                                                          └ 6) PROP_SPECS     ← 머리 위 · 얼굴 · 등 · 손 소품
 * ```
 *
 * - **새 옷**: `AVATAR_OPTIONS.outfit` 한 줄 + `OUTFIT_SPECS` 한 칸.
 * - **새 머리**: `AVATAR_OPTIONS.hair` 한 줄 + `HAIR_SPECS` 한 칸.
 * - **새 소품**: `AVATAR_OPTIONS.accessory|face|back|hand` 한 줄 + `PROP_SPECS` 한 칸.
 *   `applyVrmLook()` 은 명세표를 **돌면서** 그리므로, 적용 코드는 고칠 곳이 없습니다.
 * - 명세표에 없는 파츠는 **기본값(흰 티·바지)** 으로 떨어집니다 — "일부만 적용되는" 상태가 생기지 않습니다.
 *
 * ## 🐞 v3.10.0 — 라이브 제보 4건 (2026-12-15)
 * 1. **머리 모양을 골라도 3D 머리가 그대로**였다 — `parts.hair`(모양)를 이 파일이 **한 번도 읽지 않았습니다.**
 *    (`hairColor` 만 재질 색으로 칠했음) → `HAIR_SPECS` 로 스타일별 3D 머리 메쉬를 붙이고,
 *    VRM 기본 뒷머리(`HairBack`)는 덮개를 새로 그린 뒤 감춥니다.
 * 2. **안경이 이마 위에 떠 있었다** — 눈 높이를 `(머리 꼭대기 - 머리뼈)` 로 어림잡아 썼습니다.
 *    → VRM `Face` 메쉬 실측 상자 + `leftEye`/`rightEye` 뼈로 **눈동자 높이·코 앞**을 계산합니다.
 * 3. 얼굴·머리 위·등 소품이 서로를 덮어썼다 → 슬롯을 `accessory`(머리 위) · `face`(얼굴) · `back`(등)로 나눴습니다.
 * 4. 무기가 얼굴을 가렸다 → 꾸미기 스튜디오는 미리보기에 `showGear: false` 로 무기·갑옷을 아예 달지 않습니다.
 *
 * ## VRM 실물 이름 (추측 금지 — `node scripts/vrm-inspect.mjs` · `scripts/vrm-boxes.mjs`)
 * - 머리: `F00_000_Hair_00_HAIR` · `F00_000_Hair_00_HAIR_1` · `F00_000_00_HairBack_00_HAIR`(여),
 *   `M00_000_Hair_00_HAIR`(남 — 뒷머리 메쉬가 따로 없습니다)
 * - 상의 `*_006_01_Tops_01_CLOTH` · 하의 `*_001_01_Bottoms_01_CLOTH` · 신발 `*_00*_01_Shoes_01_CLOTH`
 * - 뼈(VRM 0.x humanBones): Hips · Spine · Chest · UpperChest · Neck · Head · Left/RightEye,
 *   L/R UpperArm·LowerArm·Hand, L/R UpperLeg·Foot·ToeBase
 * - 실측(모델 좌표, 여자): 얼굴 y 1.3546~1.5866 · 눈 y 1.4484 · 눈 z -0.0796(홍채 앞) · 머리카락 z -0.11~0.1428
 * - 실측(모델 좌표, 남자): 얼굴 y 1.5057~1.7514 · 눈 y 1.6096 · 눈 z -0.096
 *
 * ## 지켜야 할 선 (다시 깨지 않게)
 * 1. 🐞 **v3.9.6 — 옷은 색이 아니라 `map`(천 그림)을 갈아 끼웁니다.**
 *    원본 그림은 `material.userData.origMap` 에 보관하고, 적용할 때마다 `resetCloth()` 로 되돌립니다.
 * 2. 🐞 **v3.9.3 — 몸통 위에 네모 박스를 덧씌우지 않습니다**(사진 `6770`: 초록 네모 상자).
 * 3. 소품은 **얼굴(머리)·등(척추·허리)·손** 뼈에만 붙습니다 — 몸통·허리에는 장식만 얇게.
 * 4. 🐞 **v3.10.0 — 눈높이는 반드시 실측값**(`m.eyeY`·`m.face`). 어림값으로 잡으면 안경이 이마로 올라갑니다.
 * 5. 저장은 화면(`TaerinAvatar`)이 [✓]에서 합니다 — 이 파일은 "지금 보이는 조합"만 입힙니다.
 */

import * as THREE from "three";
import { AVATAR_OPTIONS, loadStoredAvatar, type AvatarParts, type AvatarSlot } from "./taerinAvatar";
import { clothTexture, debugQuadrantTexture, shadeHex, type ClothDesign, type ClothKind, type ClothPattern } from "./taerinClothTexture";
import {
  bodyBack,
  bodyFront,
  buildGarment,
  loftGeometry,
  measureBodyProfile,
  panelGeometry,
  sliceAt,
  type BodyProfile,
  type BodySlice,
  type GarmentPalette,
  type PanelRing,
  type GarmentSpec,
} from "./taerinVrmGarment";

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
  /** 🆕 v3.10.0 — 지금 고른 머리 **모양**(스타일) */
  hairStyle: string;
  /** 🆕 v3.10.0 — 머리 모양으로 붙인 3D 메쉬 수(스타일이 바뀌면 이 수가 달라집니다) */
  hairPieces: number;
  /** 🆕 v3.10.0 — VRM 기본 뒷머리를 감췄는지 */
  hairHidden: boolean;
  /** 🆕 v3.10.0 — 얼굴 소품을 붙인 높이(실측 눈 높이) — 검사가 "눈 앞인지" 봅니다 */
  faceAnchor: { eyeY: number; eyeZ: number; lensZ: number; chinY: number };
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
  /** 🐞 v3.9.7 — 입힌 천 그림이 실제로 **불투명한지**(알파 표본 비율 0~1) — 검사용. */
  mapAlpha: { tops: number; bottoms: number; shoes: number };
  /** 🐞 v3.9.7 — 원본 알파 마스크를 실제로 걸었는지(검사·디버그용) */
  masked: { tops: boolean; bottoms: boolean; shoes: boolean };
  /** 🎨 v3.9.6 — 어떤 그림을 입었는지(`tops:sport` 등) — 검사·안내용 */
  designs: { tops: string; bottoms: string; shoes: string };
  /** 🆕 v3.10.1 — VRM 기본 후드티·바지를 감췄는지(후드 잔상 금지) + 감춘 메쉬 이름 */
  hiddenBase: string[];
  /** 🆕 v3.10.1 — 새로 지은 3D 의상 조각 이름(`garment:top-lower` …) — 검사용 */
  garmentNames: string[];
  /** 🆕 v3.10.1 — 옷 모양(명세표) — 검사용 */
  garment: GarmentSpec | null;
  /** 실제로 붙은 소품 수 */
  decor: number;
  /** 검사용 — 붙은 소품 이름(`head:ribbon` · `face:mask` · `back:angel` · `hair:pony` 등) */
  decorNames: string[];
  /** 명세표에 없어 기본값으로 떨어진 파츠(검사·디버그용 — 정상이면 빈 배열) */
  unknown: string[];
  /** 모델 크기(모델 단위) */
  measure: VrmLookMeasure;
}

/** 상자 하나(모델 좌표) */
export interface VrmBox {
  topY: number;
  bottomY: number;
  frontZ: number;
  backZ: number;
  centerZ: number;
  halfWidth: number;
  height: number;
  depth: number;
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
  /** 🆕 v3.10.0 — 등 뒤(z) — 망토·책가방·꼬리를 붙이는 기준 */
  torsoBack: number;
  /** 🆕 v3.10.0 — 목 높이 · 목 반지름 */
  neckY: number;
  neckRadius: number;
  /** 🆕 v3.10.0 — 얼굴 상자(Face 메쉬 실측) — 눈·코·볼 위치의 기준 */
  face: VrmBox;
  /** 🆕 v3.10.0 — 머리카락 상자 실측 */
  hair: VrmBox;
  /**
   * 🆕 v3.15.0 — **두상(머리통) 상자 실측** — 얼굴 + 귀 위쪽 피부(Body)를 합친 상자입니다.
   *
   * 🐞 2026-12-16 사용자 사진(`6863`): 캐릭터가 뒤돌으면 **뒤통수가 피부로 드러나 대머리**처럼 보였습니다.
   * 원인은 덮개가 `face`(얼굴 메쉬) 상자만 보고 그려져, 여자 VRM 의 뒤통수(모델 z +0.116)보다
   * 4.4cm 안쪽(z +0.072)에서 끝난 것입니다. 이제 두상 상자로 뒤통수까지 덮습니다.
   */
  crown: VrmBox;
  /** 🆕 v3.10.0 — 눈 높이·앞(z)·좌우 간격 — `leftEye`/`rightEye` 뼈 실측 */
  eyeY: number;
  eyeZ: number;
  eyeGap: number;
  /** 🆕 v3.10.0 — 귀 높이 · 턱 높이 */
  earY: number;
  chinY: number;
  /** 🆕 v3.10.0 — 뼈 위치(모델 좌표) — 옷 부속·소품을 붙이는 자리 */
  points: {
    head: [number, number, number];
    neck: [number, number, number];
    chest: [number, number, number];
    hips: [number, number, number];
    shoulderL: [number, number, number];
    shoulderR: [number, number, number];
    elbowL: [number, number, number];
    elbowR: [number, number, number];
    /** 🆕 v3.10.1 — 손목·무릎 — 소매·바지 통을 **실제 뼈 위치**에 이어 붙이는 자리 */
    wristL: [number, number, number];
    wristR: [number, number, number];
    kneeL: [number, number, number];
    kneeR: [number, number, number];
    legL: [number, number, number];
    legR: [number, number, number];
  };
  /** 🆕 v3.10.1 — 옷 아래 **피부 실측**(몸통·다리 단면·팔 두께) — 3D 의상을 짓는 기준 */
  body: BodyProfile;
  /** 🆕 v3.10.1 — 허리·힙·발목 높이(옷 기장 계산) */
  waistY: number;
  ankleY: number;
  /** 어깨 반폭 */
  bodyHalfWidth: number;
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

/**
 * 🎨 v3.10.0 — 곡선을 부드럽게.
 *
 * 2026-12-15 제보: "안경·왕관·날개 끝이 각지고 계단처럼 깨져 보인다."
 * 지오메트리 분할(segment)이 낮으면(10~20) 원·곡선이 다각형으로 보입니다.
 * 그래서 이 파일이 만드는 모든 곡면은 **32~48 분할**로 그립니다(폰에서도 개수는 수십 개라 가볍습니다).
 */
const SEG = {
  sphere: [32, 24] as const,
  torus: [18, 48] as const,
  cylinder: 32,
  cone: 28,
  /** 별(Extrude) 둥근 테두리 */
  curve: 24,
};

class Decor {
  group = new THREE.Group();
  /** 🆕 v3.10.1 — 이 장식의 이름(`garment:sleeve-left` …) — 메쉬 이름으로 남겨 검사·디버그가 찾습니다 */
  label = "";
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
    mesh.name = this.label ? `${this.label}#${this.count}` : mesh.name;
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
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, SEG.sphere[0], SEG.sphere[1]), this.mat(color, 0.05, opts));
    mesh.scale.set(scale[0], scale[1], scale[2]);
    return this.add(mesh, pos);
  }

  /** 타원체 — 머리카락 덩어리·볼·마스크처럼 부드러운 곡면(반지름 1 을 size 로 늘립니다) */
  ellipsoid(color: string, pos: Vec3, size: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, SEG.sphere[0], SEG.sphere[1]), this.mat(color, 0.05, opts));
    mesh.scale.set(size[0], size[1], size[2]);
    return this.add(mesh, pos, rot);
  }

  /** 위가 뾰족한 원뿔 — 왕관 가시·고양이 귀·리본 끝 */
  cone(radius: number, height: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(
      new THREE.Mesh(new THREE.ConeGeometry(radius, height, SEG.cone), this.mat(color, 0.05, opts)),
      pos,
      rot,
    );
  }

  cyl(rTop: number, rBottom: number, height: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number; segments?: number }) {
    return this.add(
      new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBottom, height, opts?.segments ?? SEG.cylinder, 1, false),
        this.mat(color, 0.05, opts),
      ),
      pos,
      rot,
    );
  }

  torus(radius: number, tube: number, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(
      new THREE.Mesh(new THREE.TorusGeometry(radius, tube, SEG.torus[0], SEG.torus[1]), this.mat(color, 0.15, opts)),
      pos,
      rot,
    );
  }

  /** 납작한 판(날개·깃·옷자락) */
  plate(size: Vec3, color: string, pos: Vec3, rot?: Vec3, opts?: { emissive?: string; opacity?: number }) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), this.mat(color, 0.02, opts)), pos, rot);
  }

  /**
   * 🆕 v3.10.1 — **직접 만든 기하**(옷 통·소매)를 그대로 붙입니다.
   * 좌표가 이미 모델 좌표라 위치는 0 — `taerinVrmGarment` 가 실측 단면으로 만든 조각을 답니다.
   */
  raw(geometry: THREE.BufferGeometry, color: string, opts?: { opacity?: number }) {
    return this.add(new THREE.Mesh(geometry, this.mat(color, 0.03, opts)), [0, 0, 0]);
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
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: radius * 0.3, bevelEnabled: false, curveSegments: SEG.curve }),
      this.mat(color, 0.2, { emissive: color }),
    );
    return this.add(mesh, pos, rot);
  }

  /** 두 점을 잇는 둥근 막대(팔 소매·끈) — 원기둥을 두 점 사이로 눕힙니다 */
  limb(from: Vec3, to: Vec3, radius: number, color: string, opts?: { opacity?: number }) {
    const a = new THREE.Vector3(from[0], from[1], from[2]);
    const b = new THREE.Vector3(to[0], to[1], to[2]);
    const direction = b.clone().sub(a);
    const length = direction.length();
    if (length < 1e-5) return null;
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, SEG.curve, SEG.sphere[0]), this.mat(color, 0.05, opts));
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    this.group.add(mesh);
    this.count += 1;
    return mesh;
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
     (위치·회전·배율을 한 번에 맞춥니다. 뼈마다 회전·배율이 달라도 안전합니다.)
     🐞 v3.10.1 — **분해(decompose) 금지**: VRM 뼈 사슬에는 비균일 배율이 섞여 있어
     행렬에 *기울임(shear)* 이 들어갑니다. 분해하면 그 성분이 사라져 소매가 몸을 가로질러
     늘어났습니다(2026-12-15 실측: 소매 상자가몸 폭 0.5m). 행렬을 **그대로** 씁니다. */
  const boneWorld = new THREE.Matrix4().copy(bone.matrixWorld);
  const modelWorld = new THREE.Matrix4().copy(model.matrixWorld);
  const local = boneWorld.invert().multiply(modelWorld);
  group.matrixAutoUpdate = false;
  group.matrix.copy(local);
  group.matrixWorldNeedsUpdate = true;
  return { group, bone };
}

function modelLocal(model: THREE.Object3D, bone: THREE.Object3D | undefined): THREE.Vector3 | null {
  if (!bone) return null;
  bone.updateWorldMatrix(true, false);
  const world = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
  return model.worldToLocal(world);
}

function vec3(value: THREE.Vector3 | null, fallback: Vec3): Vec3 {
  if (!value) return fallback;
  return [value.x, value.y, value.z];
}

/* ---------------- 실측 상자(얼굴·머리카락) ---------------- */

function materialNames(mesh: THREE.Mesh): string[] {
  const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
  const list = Array.isArray(material) ? material : material ? [material] : [];
  return list.map((entry) => String((entry as THREE.Material & { name?: string }).name ?? ""));
}

/**
 * 이 메쉬가 **실제로 쓰는 정점**의 상자(모델 좌표).
 *
 * VRoid `.vrm` 은 몸·옷·머리카락이 **한 정점 버퍼**를 나눠 쓰기 때문에(인덱스만 다름)
 * `geometry.boundingBox` 는 전신 크기가 나옵니다. 그래서 인덱스를 따라가며 정점을 골라 상자를 만듭니다.
 */
function usedVertexBox(mesh: THREE.Mesh): THREE.Box3 | null {
  const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
  if (!geometry) return null;
  const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!position) return null;
  const index = geometry.getIndex?.() ?? null;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  if (index) {
    for (let at = 0; at < index.count; at += 1) {
      point.fromBufferAttribute(position, index.getX(at));
      box.expandByPoint(point);
    }
  } else {
    for (let at = 0; at < position.count; at += 1) {
      point.fromBufferAttribute(position, at);
      box.expandByPoint(point);
    }
  }
  if (box.isEmpty()) return null;
  return box;
}

/**
 * 🆕 v3.15.0 — 이 메쉬가 실제로 쓰는 정점 중 **모델 y 가 `minY` 위인 것만**의 상자.
 *
 * 뒤통수는 `Body_00_SKIN`(전신 피부) 메쉬에만 들어 있어, 상자 전체를 쓰면 발끝까지 잡힙니다.
 * 귀 위쪽 정점만 골라 **머리통**만 재기 위한 도구입니다.
 */
function usedVertexHeadBox(mesh: THREE.Mesh, toModel: THREE.Matrix4, minY: number): THREE.Box3 | null {
  const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
  if (!geometry) return null;
  const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!position) return null;
  const index = geometry.getIndex?.() ?? null;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  const visit = (at: number) => {
    point.fromBufferAttribute(position, at).applyMatrix4(toModel);
    if (point.y >= minY) box.expandByPoint(point);
  };
  if (index) {
    for (let at = 0; at < index.count; at += 1) visit(index.getX(at));
  } else {
    for (let at = 0; at < position.count; at += 1) visit(at);
  }
  if (box.isEmpty()) return null;
  return box;
}

interface PartBoxes {
  face: THREE.Box3 | null;
  hair: THREE.Box3 | null;
  hairBack: THREE.Box3 | null;
  /** 🆕 v3.15.0 — 두상(얼굴 + 귀 위쪽 피부) 상자 — 뒤통수 덮개 기준 */
  crown: THREE.Box3 | null;
}

/** 실측 상자는 기하학이라 한 번만 재면 됩니다(파츠를 바꿀 때마다 다시 재지 않게) */
const boxCache = new WeakMap<THREE.Object3D, PartBoxes>();

function measurePartBoxes(model: THREE.Object3D): PartBoxes {
  const cached = boxCache.get(model);
  if (cached) return cached;
  const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
  model.updateMatrixWorld(true);
  const boxes: PartBoxes = { face: null, hair: null, hairBack: null, crown: null };
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const names = materialNames(mesh);
    if (!names.length) return;
    const face = names.some((name) => /_FACE|FaceMouth|EyeIris|EyeWhite/i.test(name));
    const hairBack = names.some((name) => /HairBack/i.test(name));
    /* 🐞 v3.10.0 — **감출 뒷머리·긴 옆머리(`HAIR_1`)** 는 머리 상자에서 뺍니다.
       넣으면 모자가 5cm 위에 떠 보입니다(2026-12-15 눈으로 확인). 앞머리만 기준입니다. */
    const hiddenHair = names.some((name) => /HairBack/i.test(name) || /HAIR_\d+$/i.test(name));
    const hair = names.some((name) => /HAIR/i.test(name)) && !hiddenHair;
    if (!face && !hair && !hairBack) return;
    const local = usedVertexBox(mesh);
    if (!local) return;
    local.applyMatrix4(new THREE.Matrix4().copy(mesh.matrixWorld).premultiply(inverse));
    if (face) boxes.face = boxes.face ? boxes.face.union(local) : local;
    if (hairBack) boxes.hairBack = boxes.hairBack ? boxes.hairBack.union(local) : local;
    else if (hair) boxes.hair = boxes.hair ? boxes.hair.union(local) : local;
  });
  /* 🆕 v3.15.0 — 두상 상자: 얼굴 상자 + **귀 위쪽 피부**(Body) 정점. 뒤통수는 피부 메쉬에만 있어
     얼굴 상자로는 절대 잡히지 않습니다(그래서 뒤통수가 대머리로 보였습니다). */
  const headCutY = boxes.face ? boxes.face.min.y + (boxes.face.max.y - boxes.face.min.y) * 0.45 : Number.NEGATIVE_INFINITY;
  let crown: THREE.Box3 | null = boxes.face ? boxes.face.clone() : null;
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!materialNames(mesh).some((name) => /_SKIN/i.test(name))) return;
    const headBox = usedVertexHeadBox(mesh, new THREE.Matrix4().copy(mesh.matrixWorld).premultiply(inverse), headCutY);
    if (!headBox) return;
    crown = crown ? crown.union(headBox) : headBox;
  });
  boxes.crown = crown;
  boxCache.set(model, boxes);
  return boxes;
}

function toBox(source: THREE.Box3 | null, fallback: { topY: number; bottomY: number; halfWidth: number; frontZ: number; backZ: number }): VrmBox {
  const box = source ?? null;
  const topY = box ? box.max.y : fallback.topY;
  const bottomY = box ? box.min.y : fallback.bottomY;
  const halfWidth = box ? Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) : fallback.halfWidth;
  const frontZ = box ? Math.min(box.min.z, box.max.z) : fallback.frontZ;
  const backZ = box ? Math.max(box.min.z, box.max.z) : fallback.backZ;
  return {
    topY,
    bottomY,
    frontZ,
    backZ,
    centerZ: (frontZ + backZ) / 2,
    halfWidth,
    height: Math.max(0.001, topY - bottomY),
    depth: Math.max(0.001, backZ - frontZ),
  };
}

/** 🌟 새 머리·얼굴 기준 — 이 한 곳에서만 잽니다 */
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
  const neck = modelLocal(model, bones.neck);
  const shoulder = modelLocal(model, bones.leftUpperArm);
  const shoulderRight = modelLocal(model, bones.rightUpperArm);
  const chest = modelLocal(model, bones.chest) ?? modelLocal(model, bones.upperChest);
  const hips = modelLocal(model, bones.hips);
  const headY = head?.y ?? local.max.y - 0.2;
  const topY = local.max.y;

  /* 얼굴·머리카락은 **실측**합니다(어림값으로 잡으면 안경이 이마로 올라갑니다). */
  const parts = measurePartBoxes(model);
  const face = toBox(parts.face, {
    topY: headY + 0.2,
    bottomY: headY - 0.12,
    halfWidth: 0.095,
    frontZ: -0.11,
    backZ: 0.02,
  });
  const hair = toBox(parts.hair ?? parts.hairBack, {
    topY: face.topY + 0.07,
    bottomY: face.bottomY - 0.03,
    halfWidth: face.halfWidth * 1.15,
    frontZ: face.frontZ - 0.01,
    backZ: face.backZ + 0.12,
  });
  /* 🆕 v3.15.0 — 두상(머리통) 상자 — 얼굴 + 뒤통수(귀 위쪽 피부). 뒤통수 덮개의 기준입니다. */
  const crown = toBox(parts.crown ?? parts.face, {
    topY: face.topY + 0.02,
    bottomY: face.bottomY + face.height * 0.2,
    halfWidth: face.halfWidth * 1.02,
    frontZ: face.centerZ,
    backZ: face.backZ + 0.09,
  });

  /* 눈 — `leftEye`/`rightEye` 뼈 실측(VRM humanBones 에 있습니다) */
  const eyeL = modelLocal(model, bones.leftEye);
  const eyeR = modelLocal(model, bones.rightEye);
  const eyeY = eyeL && eyeR ? (eyeL.y + eyeR.y) / 2 : face.bottomY + face.height * 0.41;
  const eyeZ = eyeL && eyeR ? (eyeL.z + eyeR.z) / 2 : face.frontZ + 0.05;
  const eyeGap = eyeL && eyeR ? Math.abs(eyeR.x - eyeL.x) : face.halfWidth * 0.36;

  const shoulderY = shoulder?.y ?? headY - 0.22;
  const chestY = chest?.y ?? headY - 0.32;
  const hipsY = hips?.y ?? local.min.y + 0.78;
  const neckY = neck?.y ?? headY - 0.09;

  /* 🆕 v3.10.1 — **옷 아래 피부**를 재서 옷을 지을 단면을 뽑습니다(후드티 메쉬는 이미 감춘 뒤). */
  const body = measureBodyProfile(model, {
    hipsY,
    neckY,
    shoulderY,
    chestY,
    ankleY: local.min.y + 0.05,
    /* 다리 뼈 높이 — 사타구니(바지 위통 경계)를 정확히 잡습니다 */
    legY: modelLocal(model, bones.leftUpperLeg)?.y ?? modelLocal(model, bones.rightUpperLeg)?.y,
    /* 어깨 관절 — 팔 두께를 재는 기준 */
    shoulderX: Math.abs(shoulder?.x ?? -0.108),
  });

  /* 몸 앞·뒤면 — 옷 통이 피부보다 `0.014` 밖에 있으므로, 장식은 그 **바깥**에 붙입니다. */
  const chestSlice = sliceAt(body.torso, chestY) ?? null;
  const torsoFront = body.vertices > 0 && chestSlice ? bodyFront(body, chestY) - 0.004 : local.min.z * 0.94;
  const torsoBack = body.vertices > 0 && chestSlice ? bodyBack(body, chestY) + 0.004 : local.max.z * 0.9;

  return {
    height: local.max.y - local.min.y,
    topY,
    headY,
    shoulderY,
    chestY,
    hipsY,
    shoulderSpan: shoulder && shoulderRight ? Math.abs(shoulderRight.x - shoulder.x) : 0.32,
    /* 몸 앞면(z) — 모델이 -Z 를 보므로 **피부 앞면**이 기준입니다(예전엔 옷·머리 상자라 장식이 떴습니다). */
    torsoFront,
    torsoBack,
    neckY,
    neckRadius: face.halfWidth * 0.42,
    face,
    hair,
    crown,
    eyeY,
    eyeZ,
    eyeGap,
    earY: face.bottomY + face.height * 0.42,
    chinY: face.bottomY,
    points: {
      head: vec3(head, [0, headY, 0]),
      neck: vec3(neck, [0, headY - 0.09, 0]),
      chest: vec3(chest, [0, headY - 0.3, 0]),
      hips: vec3(hips, [0, local.min.y + 0.78, 0]),
      shoulderL: vec3(shoulder, [-0.11, headY - 0.11, 0]),
      shoulderR: vec3(shoulderRight, [0.11, headY - 0.11, 0]),
      elbowL: vec3(modelLocal(model, bones.leftLowerArm), [-0.16, headY - 0.2, 0]),
      elbowR: vec3(modelLocal(model, bones.rightLowerArm), [0.16, headY - 0.2, 0]),
      wristL: vec3(modelLocal(model, bones.leftHand), [-0.3, headY - 0.25, 0]),
      wristR: vec3(modelLocal(model, bones.rightHand), [0.3, headY - 0.25, 0]),
      kneeL: vec3(modelLocal(model, bones.leftLowerLeg), [-0.08, (local.min.y + hipsY) / 2, 0]),
      kneeR: vec3(modelLocal(model, bones.rightLowerLeg), [0.08, (local.min.y + hipsY) / 2, 0]),
      legL: vec3(modelLocal(model, bones.leftUpperLeg), [-0.08, local.min.y + 0.78, 0]),
      legR: vec3(modelLocal(model, bones.rightUpperLeg), [0.08, local.min.y + 0.78, 0]),
    },
    body,
    waistY: hipsY + 0.06,
    ankleY: body.ankleY,
    bodyHalfWidth: shoulder && shoulderRight ? Math.abs(shoulderRight.x - shoulder.x) * 0.5 : 0.11,
  };
}

/* ==================================================================
 * 1) 머리 모양 명세표 — HAIR_SPECS (🐞 v3.10.0 신규)
 *    한 칸 = 머리 스타일 하나. 3D 머리 메쉬를 그립니다.
 *    VRM 기본 머리(앞머리)는 그대로 두고, **뒷머리(HairBack)는 감춘 뒤** 우리가 덮개를 그립니다.
 * ================================================================== */

interface HairSpec {
  /** VRM 기본 뒷머리(`HairBack`)를 감출지 — 여자 VRM 만 해당(남자는 메쉬가 하나) */
  hideBack?: boolean;
  /** 3D 머리 그리기 — 좌표는 **모델 좌표(발밑 원점)** */
  draw: (deco: Decor, m: VrmLookMeasure, color: string) => void;
}

/* ------------------------------------------------------------------ *
 * v3.15.1 — 머리 껍데기(정수리·뒤통수·옆)의 기준
 *
 * 2026-12-17 사용자 제보(사진 `6877`): 숏컷을 고르면 **머리카락이 눈·코·입을 덮고**,
 * 헤어를 바꿔도 VRM 원본 머리가 그대로 남아 덧씌운 것처럼 보였습니다.
 *
 * 원인 두 가지를 실측으로 확인했습니다.
 *  ① VRM 기본 앞머리(`..._HAIR`)를 남겨 두어, 그 **긴 옆머리**가 얼굴 옆을 덮고 있었습니다.
 *  ② 우리가 그린 덮개(`skull`)가 정면을 **±24°만** 열어 두어, 그 가장자리가 볼·눈 바깥을
 *     세로로 가로질렀습니다(사진의 검은 판 두 장).
 *
 * 그래서 v3.15.1 은 **VRM 기본 머리를 앞·뒤·옆 전부 감추고**, 우리가 정수리·뒤통수·옆머리·
 * 앞머리를 **한 벌로** 그립니다. 정면 얼굴 창(눈·코·입)은 어떤 스타일도 침범하지 않습니다.
 * ------------------------------------------------------------------ */

/** 정수리 맨 위(모델 y) — 두상 상자보다 살짝 위(머리카락 두께) */
function hairTopY(m: VrmLookMeasure): number {
  return Math.max(m.crown.topY, m.face.topY) + 0.012;
}

/** 이마 경계(헤어라인) — 눈보다 위. 이 선 위쪽은 머리카락이 덮어도 됩니다. */
function hairLineY(m: VrmLookMeasure): number {
  return m.eyeY + m.face.height * 0.38;
}

/** 머리카락 폭(반지름) — 두상보다 살짝 큼 */
function hairHalfW(m: VrmLookMeasure): number {
  return Math.max(m.crown.halfWidth, m.face.halfWidth) * 1.045;
}

/** 머리카락 뒤쪽 깊이(반지름) — 뒤통수(z +0.116)를 확실히 넘깁니다 */
function hairDepth(m: VrmLookMeasure): number {
  return Math.max(0.05, m.crown.backZ - m.crown.centerZ) * 1.06;
}

interface HairShellOpts {
  /** 전체 크기 배율(1 = 보통) */
  grow?: number;
  /** 뒤통수 커튼이 내려가는 끝(모델 y) — 기본 턱 아래 */
  nape?: number;
  /** 아래로 갈수록 퍼지는 정도(1 = 그대로, 1.2 = 아래가 20% 넓음) */
  flare?: number;
  /** 물결 — 뒤 커튼의 좌우를 높이마다 흔듭니다(물결 웨이브) */
  wave?: number;
  /** 앞머리 — 정수리 덮개가 **이마까지 이어져 내려오는 길이**(모델 m) */
  fringe?: number;
  /** 앞머리 모양 — 일자 · 옆으로 넘김 · 두꺼운 덮머 · 히메(넓은 일자) */
  fringeStyle?: "straight" | "side" | "heavy" | "blunt" | "none";
  /** 앞머리가 옆으로 퍼지는 정도 — 클수록 옆에서 빨리 짧아짐(0.7 = 넓은 일자) */
  fringeWrap?: number;
  /** 옆으로 넘기는 방향(-1 왼쪽 · 1 오른쪽) */
  sweep?: -1 | 1;
}

/**
 * **머리 껍데기** — ① 정수리 돔(헤어라인까지 360°) ② 뒤통수·옆 커튼(뒤 136°만).
 *
 * 정면(얼굴)은 두 조각 모두 비웁니다. 커튼은 각도 `open = 1.95rad(112°)`씩 앞을 열어
 * **귀 뒤쪽부터** 덮으므로 볼·눈·코를 절대 가로지르지 않습니다.
 */
function hairShell(deco: Decor, m: VrmLookMeasure, color: string, opts: HairShellOpts = {}): void {
  const grow = opts.grow ?? 1;
  const top = hairTopY(m);
  const line = hairLineY(m);
  const halfW = hairHalfW(m) * grow;
  const depth = hairDepth(m) * grow;
  const cz = m.crown.centerZ;

  /* ① 정수리 덮개 + 앞머리 — **한 장의 격자**입니다.
     (예전에는 덮개와 앞머리를 따로 그려, 두 판이 이마에서 겹치며 지글거리고 이음선이 보였습니다)
     - 각도 θ: 정면(-π/2)에서 시작해 한 바퀴
     - 아래 끝: 정면은 **이마(눈 위)까지** 내려오고, 옆으로 갈수록 헤어라인으로 올라갑니다
     - 반지름: 헤어라인 위는 둥근 두상, 아래(앞머리)는 그 폭을 그대로 이어 내립니다 */
  const fringeDrop = Math.max(0, opts.fringe ?? 0);
  const fringeStyle = opts.fringeStyle ?? "straight";
  const sweep = opts.sweep ?? 1;
  const floorY = m.eyeY + m.face.height * 0.10;
  const earTop = Math.min(line - 0.01, m.earY + 0.03);
  const wrap = Math.max(0, opts.fringeWrap ?? 1);
  const cols = 64;
  const rowsN = 6;
  const capPositions: number[] = [];
  const capUvs: number[] = [];
  const capIndices: number[] = [];
  for (let column = 0; column <= cols; column += 1) {
    const theta = -Math.PI / 2 + (Math.PI * 2 * column) / cols;
    const front = Math.max(0, Math.cos(theta + Math.PI / 2));
    let drop = fringeDrop * Math.pow(front, wrap);
    if (fringeStyle === "side") drop *= 0.55 + 0.45 * (Math.cos(theta) * sweep * 0.5 + 0.5);
    else if (fringeStyle === "heavy") drop *= 0.96 + 0.04 * front;
    else if (fringeStyle === "blunt") drop *= 0.92 + 0.08 * front;
    /* 앞은 이마(눈 위)까지, 옆·뒤는 귀 위까지 — **한 높이**로 이어져 이마 경계선이 머리 중간에
       가로줄처럼 남지 않습니다. */
    const bottomY = Math.max(floorY, Math.min(line - drop, earTop - 0.005));
    const sinT = Math.sin(theta);
    for (let row = 0; row <= rowsN; row += 1) {
      const v = row / rowsN;
      const y = top - (top - bottomY) * v;
      const t = Math.min(1, (top - y) / Math.max(0.001, top - line));
      const k = Math.sqrt(Math.max(0.05, 1 - (1 - t) * (1 - t)));
      /* 이마 아래(앞머리)는 **얼굴 단면(타원)** 을 따라 12mm 앞으로 — 두상 타원만 쓰면
         옆으로 갈수록 판이 얼굴 **속**으로 들어가 이마가 삐져나옵니다(2026-12-17 확대 확인). */
      const below = Math.max(0, Math.min(1, ((line - y) / Math.max(0.001, fringeDrop || 0.001)) * 1.15));
      const zCap = cz + depth * k * sinT;
      const zFace = m.face.centerZ - (m.face.centerZ - m.face.frontZ) * Math.max(0, 1 - Math.cos(theta) * Math.cos(theta)) ** 0.5 - 0.022;
      const z = zCap + (zFace - zCap) * below * front;
      capPositions.push(halfW * k * Math.cos(theta), y, z);
      capUvs.push(column / cols, v);
    }
  }
  /* 정점은 **열(각도) 우선**으로 쌓았습니다 — 인덱스도 같은 순서로 이어야 합니다.
     (행 우선으로 이었더니 삼각형이 이웃 열의 엉뚱한 정점과 붙어 앞머리 끝이 톱니처럼 찢어졌습니다) */
  for (let row = 0; row < rowsN; row += 1) {
    for (let column = 0; column < cols; column += 1) {
      const a = column * (rowsN + 1) + row;
      const b = (column + 1) * (rowsN + 1) + row;
      const c = a + 1;
      const d = b + 1;
      capIndices.push(a, b, c, b, d, c);
    }
  }
  const capGeometry = new THREE.BufferGeometry();
  capGeometry.setAttribute("position", new THREE.Float32BufferAttribute(capPositions, 3));
  capGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(capUvs, 2));
  capGeometry.setIndex(capIndices);
  capGeometry.computeVertexNormals();
  deco.raw(capGeometry, color);

  /* ② 옆·뒤 커튼 — **두 겹**입니다.
     ① 관자놀이 띠: 헤어라인 → 귀 위까지 넓게(앞 49°씩만 열어 옆얼굴을 덮음)
     ② 뒤통수 커튼: 귀 위 → 목덜미까지 뒤쪽만(앞 77°씩 열어 볼·눈과 무관) */
  const nape = Math.min(opts.nape ?? m.chinY, line - 0.02);
  const flare = opts.flare ?? 1;
  const wave = opts.wave ?? 0;
  const at = (y: number, spread: number, swing: number): BodySlice => ({
    y,
    cx: 0,
    cz: cz + 0.004 * spread + (wave ? Math.cos(spread * Math.PI * 2.4) * wave * 0.6 : 0),
    rx: halfW * (1 + (flare - 1) * spread) + swing * 0.4,
    rz: depth * (1 + (flare - 1) * spread),
  });

  /* ② 뒤통수 커튼 — 귀 위에서 목덜미(또는 스타일별 끝)까지 */
  const curtain: BodySlice[] = [];
  const rows = 4;
  const capBottom = Math.max(floorY, Math.min(line, earTop - 0.005));
  for (let index = 0; index <= rows; index += 1) {
    const t = index / rows;
    const y = capBottom - (capBottom - nape) * t;
    const spread = 0.06 + 0.94 * t;
    curtain.push(at(y, spread, wave ? Math.sin(t * Math.PI * 2.4) * wave : 0));
  }
  const open = 1.35;
  deco.raw(
    loftGeometry(curtain, {
      segments: 22,
      angleFrom: -Math.PI / 2 + open,
      angleTo: Math.PI * 1.5 - open,
    }),
    color,
  );
}

/**
 * 머리 **뒤통수 z** — 꼬리·땋은머리·묶은머리를 반드시 머리 뒤에 붙이게 하는 기준.
 */
function hairBehind(m: VrmLookMeasure): number {
  return Math.max(m.crown.backZ, m.face.backZ + m.face.depth * 0.45);
}

/**
 * 옆으로 흐르는 머리 한 줄기 — **귀 옆**(얼굴 바깥)에만 붙습니다.
 * x 는 얼굴 반폭보다 바깥(`halfWidth * 1.02`)이라 눈·볼을 덮지 않습니다.
 */
function sideLock(deco: Decor, m: VrmLookMeasure, color: string, side: -1 | 1, bottom: number, width = 0.36): void {
  const top = m.earY + 0.03;
  const height = Math.max(0.05, top - bottom);
  const x = side * m.face.halfWidth * 1.07;
  const z = m.face.centerZ + 0.028;
  /* 얇은 세로 띠 — 두께(x)는 1cm 남짓, 폭(z)은 4cm. 공처럼 보이던 것을 판에 가깝게. */
  deco.ellipsoid(color, [x, top - height / 2, z], [m.face.halfWidth * width * 0.3, height / 2, 0.042]);
  deco.ellipsoid(color, [x + side * 0.003, bottom, z - 0.004], [m.face.halfWidth * width * 0.26, height * 0.14, 0.034]);
}

/** 묶은 머리 한 줌 — 위(묶은 곳)에서 아래로 떨어지는 타원 */
function tail(deco: Decor, color: string, at: Vec3, radius: number, length: number, tilt = 0): void {
  deco.ellipsoid(color, [at[0], at[1] - length / 2, at[2]], [radius, length / 2, radius * 0.9], [tilt, 0, 0]);
}

const HAIR_SPECS: Record<string, HairSpec> = {
  /* 긴 생머리 — 뒤로 길게 떨어지는 머리 + 단정한 앞머리 + 양옆 한 줄기 */
  long: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chestY + 0.03, flare: 1.16, fringe: 0.062 });
      sideLock(deco, m, color, -1, m.chestY + 0.04, 0.34);
      sideLock(deco, m, color, 1, m.chestY + 0.04, 0.34);
    },
  },
  /* 물결 웨이브 — 뒤 커튼이 물결로 흔들리고 옆머리에 마디가 있습니다 */
  wave: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chestY - 0.02, flare: 1.2, wave: 0.012, fringe: 0.06, fringeStyle: "side" });
      for (const side of [-1, 1] as const) {
        for (let index = 0; index < 3; index += 1) {
          const y = m.earY - 0.02 - index * 0.085;
          const z = m.face.centerZ + 0.03 + (index % 2 === 0 ? 0.008 : 0.026);
          deco.ellipsoid(color, [side * (m.face.halfWidth * 1.03 + (index % 2 === 0 ? 0.004 : 0.012)), y, z], [
            m.face.halfWidth * 0.2,
            0.05,
            0.038,
          ]);
        }
      }
      tail(deco, color, [0, m.chestY + 0.02, hairBehind(m) * 1.02], m.hair.halfWidth * 0.9, 0.16);
    },
  },
  /* 양갈래 트윈테일 — 양옆으로 묶은 두 줌 + 리본 */
  twin: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY - 0.02, flare: 0.96, fringe: 0.06 });
      for (const side of [-1, 1] as const) {
        const x = side * (m.face.halfWidth * 1.26);
        deco.ellipsoid("#f2789a", [x - side * 0.02, m.earY + 0.022, m.face.centerZ + 0.05], [0.02, 0.014, 0.01], [0, 0, side * 0.4]);
        deco.ellipsoid("#f2789a", [x + side * 0.02, m.earY + 0.022, m.face.centerZ + 0.05], [0.02, 0.014, 0.01], [0, 0, side * -0.4]);
        deco.ellipsoid("#e05f85", [x, m.earY + 0.022, m.face.centerZ + 0.052], [0.01, 0.01, 0.01]);
        deco.ellipsoid(color, [x + side * 0.035, m.earY - 0.12, m.face.centerZ + 0.04], [
          m.face.halfWidth * 0.4,
          0.13,
          m.face.halfWidth * 0.38,
        ], [0.06, 0, side * -0.12]);
        deco.ellipsoid(color, [x + side * 0.05, m.earY - 0.25, m.face.centerZ + 0.045], [
          m.face.halfWidth * 0.25,
          0.08,
          m.face.halfWidth * 0.25,
        ]);
      }
    },
  },
  /* 포니테일 — 정수리에서 하나로 묶어 뒤로 길게 */
  pony: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY - 0.02, flare: 0.96, fringe: 0.058, fringeStyle: "side" });
      deco.torus(m.face.halfWidth * 0.28, 0.011, "#f2789a", [0, hairTopY(m) - 0.06, m.crown.centerZ + 0.04], [Math.PI / 2 - 0.3, 0, 0]);
      deco.ellipsoid(color, [0, hairTopY(m) - 0.19, hairBehind(m) * 0.98], [
        m.face.halfWidth * 0.58,
        0.16,
        m.face.halfWidth * 0.5,
      ], [0.15, 0, 0]);
      tail(deco, color, [0, hairTopY(m) - 0.32, hairBehind(m) * 1.05], m.face.halfWidth * 0.4, hairTopY(m) - 0.32 - m.chestY + 0.02, 0.1);
    },
  },
  /* 단발 — 턱 아래에서 딱 끝나는 짧은 머리 */
  bob: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY, flare: 1.02, fringe: 0.062, fringeStyle: "blunt", fringeWrap: 0.8 });
      for (const side of [-1, 1] as const) sideLock(deco, m, color, side, m.chinY + 0.01, 0.38);
    },
  },
  /* 단발 C컬 — 단발 끝이 안쪽으로 말리는 모양 */
  bobcurl: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY + 0.01, flare: 1.0, fringe: 0.062, fringeStyle: "blunt", fringeWrap: 0.8 });
      for (const side of [-1, 1] as const) {
        sideLock(deco, m, color, side, m.chinY + 0.02, 0.4);
        deco.ellipsoid(color, [side * m.face.halfWidth * 0.98, m.chinY + 0.012, m.face.centerZ + 0.045], [
          m.face.halfWidth * 0.22,
          0.03,
          0.036,
        ]);
      }
    },
  },
  /* 뒤로 땋은 머리 — 마디가 이어지는 땋은 머리 */
  braid: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY - 0.02, flare: 0.94, fringe: 0.058 });
      const top = m.earY - 0.02;
      for (let index = 0; index < 6; index += 1) {
        const y = top - index * 0.062;
        deco.ellipsoid(color, [index % 2 === 0 ? -0.014 : 0.014, y, hairBehind(m) * 0.98], [
          m.face.halfWidth * 0.28 * (1 - index * 0.06),
          0.038,
          0.032,
        ]);
      }
      deco.ellipsoid("#f2789a", [0, top - 0.38, hairBehind(m) * 0.98], [0.024, 0.012, 0.024]);
      deco.ellipsoid(color, [0, top - 0.44, hairBehind(m) * 0.98], [0.022, 0.045, 0.022]);
    },
  },
  /* 숏컷 — 짧고 동글동글, 이마가 드러나는 짧은 앞머리 */
  short: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { grow: 0.98, nape: m.chinY + 0.02, flare: 0.98, fringe: 0.042, fringeWrap: 1.3 });
    },
  },
  /* 댄디 컷 — 옆으로 넘긴 짧은 머리 */
  dandy: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { grow: 0.98, nape: m.chinY + 0.02, flare: 0.97, fringe: 0.05, fringeStyle: "side", sweep: -1 });
    },
  },
  /* 가르마 펌 — 한쪽으로 볼륨을 크게 올린 가르마 */
  swept: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY + 0.01, flare: 1.0, fringe: 0.052, fringeStyle: "side", sweep: 1 });
      /* 가르마 쪽 볼륨 — 정수리 **안쪽**에 살짝만(밖으로 튀어나오면 모자처럼 보입니다) */
      deco.ellipsoid(color, [-m.face.halfWidth * 0.3, hairLineY(m) + 0.03, m.crown.centerZ - 0.02], [
        m.face.halfWidth * 0.42,
        0.03,
        m.face.depth * 0.3,
      ], [0, 0, 0.18]);
    },
  },
  /* 울프 컷 — 층이 진 긴 머리(목덜미로 뾰족한 결) */
  wolf: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.shoulderY - 0.02, flare: 1.06, fringe: 0.058, fringeStyle: "side" });
      /* 층진 결 — 목덜미로 갈수록 짧아지는 **얇은 층**을 뒤쪽에 겹칩니다(귀 앞은 건드리지 않음) */
      for (const side of [-1, 1] as const) {
        for (let index = 0; index < 3; index += 1) {
          const top = m.earY - 0.02 - index * 0.07;
          deco.ellipsoid(color, [
            side * (m.face.halfWidth * (0.78 - index * 0.06)),
            top - 0.075,
            hairBehind(m) * (0.7 + index * 0.08),
          ], [m.face.halfWidth * 0.3, 0.085, 0.03]);
        }
      }
    },
  },
  /* 히메컷 — 단정한 생머리 + 턱선에서 자른 옆머리 + 일자 앞머리 */
  hime: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chestY + 0.01, flare: 1.06, fringe: 0.064, fringeStyle: "blunt", fringeWrap: 0.7 });
      for (const side of [-1, 1] as const) sideLock(deco, m, color, side, m.chinY + 0.005, 0.44);
    },
  },
  /* 뿌까 만두머리 — 정수리 양쪽에 동그란 만두 두 개 */
  bun: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.chinY, flare: 0.95, fringe: 0.056 });
      for (const side of [-1, 1] as const) {
        deco.ellipsoid(color, [side * m.face.halfWidth * 0.62, hairTopY(m) + 0.016, m.face.centerZ + 0.015], [
          m.face.halfWidth * 0.3,
          m.face.halfWidth * 0.28,
          m.face.halfWidth * 0.28,
        ]);
        deco.ellipsoid("#f2c94c", [side * m.face.halfWidth * 0.62, hairTopY(m) - 0.012, m.face.centerZ + 0.015], [m.face.halfWidth * 0.17, 0.01, m.face.halfWidth * 0.17]);
      }
    },
  },
  /* 앞머리 덮머 — 이마를 덮는 두꺼운 앞머리(그래도 눈은 덮지 않습니다) */
  bangs: {
    draw: (deco, m, color) => {
      hairShell(deco, m, color, { nape: m.shoulderY + 0.02, flare: 1.04, fringe: 0.072, fringeStyle: "heavy", fringeWrap: 0.8 });
      for (const side of [-1, 1] as const) sideLock(deco, m, color, side, m.chinY - 0.02, 0.3);
    },
  },
};

/* ==================================================================
 * 2) 옷 명세표 — OUTFIT_SPECS
 *    한 칸 = 옷 한 벌. 상의·하의·신발의 **천(그림)** 과 3D 부속(깃·넥타이·망토…)만 선언합니다.
 *    새 옷은 여기에 한 칸 추가하면 `applyVrmLook()` 이 자동으로 입힙니다.
 * ================================================================== */

interface ClothPart {
  /** 천 기본색 — 고른 옷 색을 받아 정합니다 */
  base: (color: string) => string;
  /** 무늬 — plain · sport(체육복) · pleat(주름) · sneaker · check(체크) */
  pattern?: ClothPattern;
  /** 밑단·커프·허리 밴드 색 */
  band?: (color: string) => string;
  /** 목깃 색 */
  collar?: (color: string) => string;
  /** 옆 줄 스트라이프 색 */
  stripes?: (color: string) => string[];
  /** 운동화 밑창·포인트 색 */
  accent?: (color: string) => string;
}

/** 옷에 붙는 3D 부속 하나 — 어느 뼈에, 어떻게 그릴지 */
interface OutfitDecor {
  bone: BoneKey;
  draw: (deco: Decor, m: VrmLookMeasure, color: string) => void;
}

interface OutfitSpec {
  /** 재질 거칠기(0 = 거울, 1 = 무광) */
  roughness: number;
  /** 금속 광택 */
  metalness: number;
  tops: ClothPart;
  bottoms: ClothPart;
  shoes: ClothPart;
  /**
   * 🆕 v3.10.1 — 옷의 **3D 모양**(소매·기장·바지/치마·망토·후드).
   * 이 칸이 없으면 옷이 입혀지지 않으므로 **필수**입니다(반쪽 적용 금지).
   */
  garment: GarmentSpec;
  /** 🆕 v3.10.1 — 소매만 다른 색(야구 점퍼 배색처럼 몸판과 다른 소매) */
  sleeveColor?: (color: string) => string;
  /** 🆕 v3.10.0 — 옷의 3D 부속(넥타이·리본·망토·후드·멜빵·가운 자락…) */
  decor?: OutfitDecor[];
}

/** 옷 색을 받아 기본 천(흰 티)로 — 명세표에 없는 옷이 떨어지는 자리 */
const TEE_SPEC: OutfitSpec = {
  roughness: 0.78,
  metalness: 0.02,
  tops: { base: () => "#f9fafc", band: () => "#eef1f6", collar: () => "#e9edf4" },
  bottoms: { base: () => "#3d465a", band: () => "#333b4c" },
  shoes: { base: () => "#fdfefe", accent: () => "#dde4ee" },
  garment: { sleeve: "short", length: "hip", bottom: "pants" },
};

/* ---------------- 옷 부속 그리기 도구 ---------------- */

/**
 * 🐞 v3.10.1 — 옷 부속은 **피부 실측 표면**(`m.torsoFront`)에 붙입니다.
 * 예전엔 옷·머리까지 포함한 모델 상자를 기준으로 잡아, 부속이 몸 밖에 떠 보였습니다.
 */

/** 목깃 둘레 — **목 뼈 자리**에 얇은 띠(어깨 폭이 아니라 목 폭) */
function collarRing(deco: Decor, m: VrmLookMeasure, color: string, radius = 1.25): void {
  deco.torus(m.neckRadius * radius, 0.008, color, [0, neckTopY(m) - 0.012, m.face.centerZ * 0.3], [Math.PI / 2 - 0.05, 0, 0]);
}

/**
 * 🆕 v3.10.2 — 옷깃·앞섶이 앉는 **목구멍 높이**.
 * v3.10.1 은 `m.neckY - 0.02`(목 뼈 아래 = 어깨 한가운데)에 붙여, 깃이 가슴 가운데에 떠 있었습니다.
 * 목 뼈는 몸속에 있어 실제 목구멍보다 낮습니다 — 그만큼 올려 잡습니다.
 */
function neckTopY(m: VrmLookMeasure): number {
  return m.neckY + 0.022;
}

/**
 * 🆕 v3.10.2 — **몸 곡면을 따라 휘는 앞섶 판**.
 * 납작한 `plate` 는 가슴 가운데에만 닿고 옆으로 갈수록 몸 밖으로 떠 보였습니다
 * (`montage-required.png` 의 흰 셔츠). 몸통 실측 단면을 잘라 만든 곡면이라 몸에 붙습니다.
 *
 * @param centerAngle 가운데 각도(라디안) — -π/2 가 정면(-Z)
 * @param span 각도 폭(라디안)
 */
function frontPanel(
  deco: Decor,
  m: VrmLookMeasure,
  color: string,
  top: number,
  height: number,
  centerAngle: number,
  span: number,
  /** 몸 표면에서 띄울 거리(옷 통 0.018 보다 밖) */
  lift = 0.006,
): void {
  const body = m.body;
  const rings: BodySlice[] = [];
  const steps = 3;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const y = top - height * t;
    const slice = sliceAt(body.torso, y);
    if (!slice) continue;
    rings.push({ y, cx: slice.cx, cz: slice.cz, rx: slice.rx + lift + 0.014, rz: slice.rz + lift + 0.014 });
  }
  if (rings.length < 2) return;
  deco.raw(
    loftGeometry(rings, {
      segments: 10,
      angleFrom: centerAngle - span / 2,
      angleTo: centerAngle + span / 2,
    }),
    color,
  );
}

/**
 * 🆕 v3.10.2 — **V 자로 모이는 앞섶 두 장**(브이넥 카디건·가운).
 * 링마다 각도 폭을 좁혀 아래에서 만나게 그립니다 — 납작한 판 두 장을 얹으면
 * 가슴 위에서 판자처럼 떠 보였습니다(2026-12-15 눈으로 확인).
 *
 * @param gapTop 위(목구멍)에서 두 장 사이가 벌어진 폭(라디안)
 * @param gapBottom 아래에서 벌어진 폭(0 이면 만납니다)
 */
function frontV(
  deco: Decor,
  m: VrmLookMeasure,
  color: string,
  top: number,
  height: number,
  gapTop: number,
  gapBottom: number,
  lift = 0.012,
): void {
  const body = m.body;
  const front = -Math.PI / 2;
  const outerTop = 1.15;
  const outerBottom = 1.25;
  for (const side of [-1, 1] as const) {
    const rings: PanelRing[] = [];
    const steps = 3;
    for (let index = 0; index <= steps; index += 1) {
      const t = index / steps;
      const y = top - height * t;
      const slice = sliceAt(body.torso, y);
      if (!slice) continue;
      const inner = gapTop + (gapBottom - gapTop) * t;
      const outer = outerTop + (outerBottom - outerTop) * t;
      const from = front + side * inner / 2;
      const to = front + side * outer;
      rings.push({
        y,
        cx: slice.cx,
        cz: slice.cz,
        rx: slice.rx + lift + 0.014,
        rz: slice.rz + lift + 0.014,
        from: Math.min(from, to),
        to: Math.max(from, to),
      });
    }
    if (rings.length >= 2) deco.raw(panelGeometry(rings, 10), color);
  }
}

/** 넥타이 — 목구멍 아래에서 가슴까지 **얇게** 내려오는 천(몸 곡면에 붙게) */
function necktie(deco: Decor, m: VrmLookMeasure, color: string, length = 0.15): void {
  const front = m.torsoFront - 0.01;
  const top = neckTopY(m) - 0.014;
  deco.box([0.024, 0.022, 0.008], color, [0, top, front]);
  deco.box([0.02, length, 0.006], color, [0, top - length / 2 - 0.009, front], [0.03, 0, 0]);
  deco.box([0.024, 0.016, 0.006], color, [0, top - length - 0.014, front]);
}

/** 리본 — 목 아래 리본(교복·아이돌) */
function chestRibbon(deco: Decor, m: VrmLookMeasure, color: string): void {
  const front = m.torsoFront - 0.012;
  const y = neckTopY(m) - 0.026;
  deco.sphere(0.011, color, [0, y, front]);
  for (const side of [-1, 1] as const) {
    deco.cone(0.024, 0.05, color, [side * 0.03, y, front], [0, 0, side * 1.35]);
  }
  deco.box([0.014, 0.046, 0.007], color, [-0.011, y - 0.042, front], [0, 0, 0.2]);
  deco.box([0.014, 0.046, 0.007], color, [0.011, y - 0.042, front], [0, 0, -0.2]);
}

/**
 * 👔 셔츠 앞섶 — 가슴 한가운데 **몸을 감싸는 판** + 목구멍 양옆의 작은 깃.
 * (v3.10.1: 납작한 상자 두 장이 가슴 밖에 떠서 목깃이 크게 벌어져 보였습니다)
 */
function shirtFront(deco: Decor, m: VrmLookMeasure, color: string, width = 0.3, height = 0.15): void {
  const top = neckTopY(m) - 0.004;
  const span = Math.min(0.62, Math.max(0.28, width * 1.0));
  frontPanel(deco, m, color, top, height, -Math.PI / 2, span, 0.007);
  /* 깃 — 목구멍 **바로 아래**에 작게, 안쪽으로 꺾어(크게 하면 나비 모양이 됩니다) */
  const front = m.torsoFront - 0.012;
  for (const side of [-1, 1] as const) {
    deco.plate([m.bodyHalfWidth * 0.14, 0.02, 0.005], color, [
      side * m.bodyHalfWidth * 0.075,
      top - 0.004,
      front,
    ], [0.08, 0, side * 0.32]);
  }
}

/**
 * 옷깃 — 가슴에서 **안쪽으로 모이는 두 장의 V 깃**(자켓·가운·정장).
 * 납작한 판 대신 몸 곡면을 따라 휘는 판 두 장이라 겨드랑이 쪽으로 뜨지 않습니다.
 */
function lapels(deco: Decor, m: VrmLookMeasure, color: string, spread = 0.3): void {
  const top = neckTopY(m) - 0.016;
  const height = 0.13;
  const center = 0.2 + spread * 0.32;
  for (const side of [-1, 1] as const) {
    frontPanel(deco, m, color, top, height, -Math.PI / 2 + side * center, 0.44, 0.013);
  }
}

/** 단추 — 가슴 한가운데 세로 한 줄 */
function buttonRow(deco: Decor, m: VrmLookMeasure, color: string, count = 3, radius = 0.008): void {
  const front = m.torsoFront - 0.019;
  const top = neckTopY(m) - 0.06;
  for (let index = 0; index < count; index += 1) {
    deco.sphere(radius, color, [0, top - index * 0.045, front]);
  }
}

const OUTFIT_SPECS: Record<string, OutfitSpec> = {
  /* 👕 v3.9.6 — 기본 옷: 깔끔한 흰 티 + 단정한 바지 + 흰 운동화 (사용자 확정) */
  tee: {
    ...TEE_SPEC,
    decor: [
      {
        /* 목깃만 — 흰 티의 실루엣은 그대로 */
        bone: "chest",
        draw: (deco, m) => collarRing(deco, m, "#e9edf4", 1.15),
      },
    ],
  },
  /* 🎓 한국식 교복 — 블레이저 + 넥타이 */
  uniform: {
    roughness: 0.42,
    metalness: 0.08,
    tops: { base: (color) => shade(color, 1.02), band: (color) => shade(color, 0.92), collar: (color) => shade(color, 0.7) },
    bottoms: { base: (color) => shade(color, 0.58), band: (color) => shade(color, 0.48), pattern: "pleat" },
    shoes: { base: () => "#332f3c", accent: () => "#221f2b" },
    garment: { sleeve: "long", length: "hip", bottom: "skirt", skirtLength: 0.2, skirtFlare: 1.5 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 흰 셔츠 + V 깃 + 넥타이 + 금색 단추 */
          shirtFront(deco, m, "#f7f8fb", 0.5, 0.125);
          lapels(deco, m, shade(color, 0.9));
          collarRing(deco, m, "#f7f8fb", 1.1);
          necktie(deco, m, "#b03648", 0.14);
          buttonRow(deco, m, "#e8c15a", 3);
        },
      },
    ],
  },
  /* 👚 하복 교복 — 반팔 흰 셔츠 + 체크 치마 + 리본 */
  sailor: {
    roughness: 0.48,
    metalness: 0.06,
    tops: { base: () => "#fbfaf5", band: () => "#f2f0e6", collar: (color) => shade(color, 0.52), pattern: "plain" },
    bottoms: { base: (color) => shade(color, 0.7), band: (color) => shade(color, 0.56), pattern: "check" },
    shoes: { base: () => "#3a3448", accent: () => "#2a2536" },
    garment: { sleeve: "short", length: "waist", bottom: "skirt", skirtLength: 0.22, skirtFlare: 1.6 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 세일러 깃 — 등 뒤 네모 깃 + 앞으로 내려온 두 장 + 가슴 리본 */
          deco.plate([m.bodyHalfWidth * 2.2, 0.08, 0.016], shade(color, 0.6), [0, m.neckY - 0.03, m.torsoBack - 0.01]);
          for (const side of [-1, 1] as const) {
            deco.plate([m.bodyHalfWidth * 0.66, 0.11, 0.012], shade(color, 0.6), [
              side * m.bodyHalfWidth * 0.46,
              m.neckY - 0.075,
              m.torsoFront - 0.006,
            ], [0, 0, side * 0.34]);
          }
          chestRibbon(deco, m, shade(color, 0.5));
        },
      },
    ],
  },
  /* 🏃 삼선 체육복 — 산뜻한 트랙탑 + 지퍼 + 체육복 바지 */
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
    bottoms: {
      base: (color) => shade(vivid(color), 0.4),
      band: (color) => shade(vivid(color), 0.3),
      stripes: () => ["#ffffff", "#ffe066"],
    },
    shoes: { base: () => "#ffffff", accent: (color) => shade(vivid(color), 0.78) },
    garment: { sleeve: "long", length: "hip", fit: "loose", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m) => {
          /* 지퍼 — 목에서 가슴까지 세로 한 줄 + 손잡이 */
          deco.box([0.012, 0.2, 0.012], "#ffffff", [0, m.neckY - 0.11, m.torsoFront - 0.008]);
          deco.box([0.018, 0.03, 0.016], "#f2c94c", [0, m.neckY - 0.075, m.torsoFront - 0.014]);
          /* 가슴 왼쪽 삼선 마크 */
          for (let index = 0; index < 3; index += 1) {
            deco.box([0.03, 0.006, 0.006], ["#ffffff", "#ffe066", "#ffffff"][index], [
              m.bodyHalfWidth * 0.55,
              m.chestY + 0.1 - index * 0.014,
              m.torsoFront - 0.01,
            ]);
          }
        },
      },
    ],
  },
  /* 🧙 마법학교 망토 — 별빛 깃 + 뒤로 떨어지는 3D 망토 */
  wizard: {
    roughness: 0.36,
    metalness: 0.14,
    tops: { base: (color) => shade(color, 0.86), band: (color) => shade(color, 0.74), collar: () => "#f2c94c" },
    bottoms: { base: (color) => shade(color, 0.5), band: (color) => shade(color, 0.42), pattern: "pleat" },
    shoes: { base: () => "#2f2a3c", accent: () => "#201c2b" },
    garment: { sleeve: "long", length: "thigh", bottom: "pants", capeLength: 0.5, capeFlare: 1.3 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m) => {
          /* 망토 걸이(어깨 금색 단추) + 가슴 별 휘장 */
          for (const side of [-1, 1] as const) {
            deco.sphere(0.014, "#f2c94c", [side * m.bodyHalfWidth * 0.86, m.neckY - 0.05, m.torsoFront - 0.006]);
          }
          deco.star(0.026, "#ffe9a8", [0, m.chestY + 0.07, m.torsoFront - 0.012]);
          collarRing(deco, m, "#f2c94c", 1.3);
        },
      },
    ],
  },
  /* 🧥 오버핏 후드 + 카고바지 — 후드·끈·주머니 */
  hoodie: {
    roughness: 0.88,
    metalness: 0.02,
    tops: { base: (color) => color, band: (color) => shade(color, 0.86), collar: (color) => shade(color, 0.8) },
    bottoms: { base: (color) => shade(color, 0.5), band: (color) => shade(color, 0.4) },
    shoes: { base: () => "#efe9df", accent: () => "#d8d1c5" },
    garment: { sleeve: "long", length: "hip", fit: "loose", bottom: "pants", hood: true },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 후드 끈 두 줄 + 캥거루 주머니 */
          for (const side of [-1, 1] as const) {
            deco.box([0.008, 0.09, 0.008], "#f4f1e8", [side * 0.026, m.neckY - 0.075, m.torsoFront - 0.006], [0.06, 0, side * 0.05]);
            deco.sphere(0.009, "#d9d3c4", [side * 0.028, m.neckY - 0.125, m.torsoFront - 0.008]);
          }
          deco.plate([m.bodyHalfWidth * 1.5, 0.075, 0.014], shade(color, 0.88), [0, m.chestY - 0.045, m.torsoFront - 0.004]);
        },
      },
    ],
  },
  /* ⚾ 야구 점퍼 — 배색 소매 + 가슴 와펜 */
  varsity: {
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
    garment: { sleeve: "long", length: "hip", bottom: "pants" },
    /* 소매는 몸판과 다른 색(배색) — 야구 점퍼의 핵심 */
    sleeveColor: (color) => shade(color, 1.02),
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 가슴 와펜 + 시보리 목·밑단 띠 */
          deco.sphere(0.024, "#e0b64a", [-m.bodyHalfWidth * 0.5, m.chestY + 0.07, m.torsoFront - 0.012], [1, 1, 0.4]);
          deco.torus(m.neckRadius * 1.2, 0.012, shade(color, 0.86), [0, m.neckY + 0.005, 0], [Math.PI / 2, 0, 0]);
          deco.plate([m.bodyHalfWidth * 1.9, 0.014, 0.014], shade(color, 0.86), [0, m.chestY - 0.13, m.torsoFront + 0.01]);
        },
      },
    ],
  },
  /* 👖 청자켓 코디 — 데님 질감 + 스티치 + 흰 이너 */
  denim: {
    roughness: 0.8,
    metalness: 0.03,
    tops: { base: (color) => shade(color, 0.96), band: (color) => shade(color, 0.86), collar: (color) => shade(color, 0.78) },
    bottoms: { base: (color) => shade(color, 0.6), band: (color) => shade(color, 0.5) },
    shoes: { base: () => "#efe9df", accent: () => "#d6cfc2" },
    garment: { sleeve: "long", length: "hip", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 흰 이너 + 깃 + 단추 + 스티치(밝은 실) */
          shirtFront(deco, m, "#fbfbfd", 0.3, 0.16);
          lapels(deco, m, shade(color, 0.74));
          for (let index = 0; index < 4; index += 1) {
            deco.sphere(0.006, "#d9c48c", [0, m.chestY + 0.07 - index * 0.043, m.torsoFront - 0.018]);
          }
        },
      },
    ],
  },
  /* 👖 멜빵 바지 — 어깨끈 + 버클 + 가슴 판 */
  overalls: {
    roughness: 0.7,
    metalness: 0.02,
    tops: { base: () => "#f2eee2", band: () => "#e6e1d3", collar: () => "#dcd7c8" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86) },
    shoes: { base: () => "#ffffff", accent: () => "#e4e4e4" },
    garment: { sleeve: "short", length: "waist", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          const front = m.torsoFront - 0.008;
          /* 가슴 판(비브) */
          deco.plate([m.bodyHalfWidth * 0.78, 0.14, 0.012], shade(color, 1.04), [0, m.chestY - 0.005, front]);
          /* 어깨끈 두 줄 — 어깨에서 가슴 판으로 */
          for (const side of [-1, 1] as const) {
            const shoulder = side < 0 ? m.points.shoulderL : m.points.shoulderR;
            deco.limb(
              [shoulder[0] * 0.55, m.neckY - 0.01, front - 0.004],
              [side * m.bodyHalfWidth * 0.3, m.chestY + 0.06, front + 0.002],
              0.01,
              shade(color, 0.92),
            );
            deco.box([0.022, 0.018, 0.012], "#e8c15a", [side * m.bodyHalfWidth * 0.3, m.chestY + 0.055, front + 0.008]);
          }
          deco.box([0.045, 0.04, 0.008], shade(color, 0.9), [0, m.chestY - 0.045, front + 0.008]);
        },
      },
    ],
  },
  /* 🧶 가디건 + 치마 — V넥 + 단추 + 플리츠 */
  cardigan: {
    roughness: 0.92,
    metalness: 0.01,
    tops: { base: (color) => shade(color, 1.12), band: (color) => shade(color, 1.02), collar: (color) => shade(color, 0.92) },
    bottoms: { base: (color) => shade(color, 0.5), band: (color) => shade(color, 0.42) },
    shoes: { base: () => "#5b4a3a", accent: () => "#463829" },
    garment: { sleeve: "long", length: "hip", bottom: "skirt", skirtLength: 0.23, skirtFlare: 1.45 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* V넥 — 흰 이너 + **V 로 모이는 앞섶 두 장** + 단추 4개 */
          shirtFront(deco, m, "#fdfbf7", 0.3, 0.16);
          frontV(deco, m, shade(color, 1.06), neckTopY(m) - 0.028, 0.24, 0.62, 0.06, 0.013);
          for (let index = 0; index < 4; index += 1) {
            deco.sphere(0.0075, "#f4e3c8", [0, m.chestY + 0.05 - index * 0.045, m.torsoFront - 0.018]);
          }
        },
      },
    ],
  },
  /* 🦖 동물 잠옷 — 후드 귀 + 배색 배 + 꼬리 */
  animal: {
    roughness: 0.94,
    metalness: 0.01,
    tops: { base: (color) => shade(color, 1.06), band: (color) => shade(color, 0.9), collar: (color) => shade(color, 0.94) },
    bottoms: { base: (color) => shade(color, 0.86), band: (color) => shade(color, 0.74) },
    shoes: { base: () => "#fff6f0", accent: () => "#ecd9cf" },
    garment: { sleeve: "long", length: "hip", fit: "loose", bottom: "pants", hood: true },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 배색 배(동글동글한 배) + 지퍼 줄 */
          deco.ellipsoid("#fff3e4", [0, m.chestY - 0.06, m.torsoFront - 0.006], [m.bodyHalfWidth * 0.52, 0.075, 0.016]);
          deco.box([0.008, 0.16, 0.008], shade(color, 0.8), [0, m.chestY + 0.06, m.torsoFront - 0.014]);
        },
      },
      {
        bone: "head",
        draw: (deco, m, color) => {
          /* 🐞 v3.10.1 — 후드는 **얼굴 테두리를 감싸는 고리** + 뒤통수 덮개로 그립니다.
             예전엔 정수리에 납작한 고리를 얹어 머리띠처럼 보였습니다(2026-12-15 눈으로 확인). */
          const faceY = (m.face.topY + m.face.bottomY) / 2;
          deco.torus(m.face.halfWidth * 1.2, 0.026, shade(color, 1.04), [0, faceY + 0.005, m.face.centerZ + 0.012], [0, 0, 0]);
          deco.ellipsoid(shade(color, 0.94), [0, faceY + 0.03, m.face.centerZ + 0.1], [m.face.halfWidth * 1.22, m.face.height * 0.62, 0.075]);
          for (const side of [-1, 1] as const) {
            deco.cone(0.032, 0.075, shade(color, 0.86), [side * m.face.halfWidth * 0.7, m.face.topY + 0.075, m.face.centerZ + 0.06], [0.18, 0, side * -0.26]);
            deco.sphere(0.02, "#ffd9c4", [side * m.face.halfWidth * 0.7, m.face.topY + 0.068, m.face.centerZ + 0.05]);
          }
        },
      },
      {
        bone: "hips",
        draw: (deco, m, color) => {
          /* 꼬리 — 뒤로 살짝 올라간 통통한 꼬리 */
          const back = m.torsoBack + 0.02;
          deco.ellipsoid(shade(color, 0.9), [0, m.hipsY - 0.02, back], [0.035, 0.06, 0.05]);
          deco.ellipsoid(shade(color, 0.86), [0, m.hipsY + 0.03, back + 0.05], [0.028, 0.05, 0.045], [0.5, 0, 0]);
        },
      },
    ],
  },
  /* 🥼 연구원 가운 — 롱 가운 + 명찰 + 넥타이 */
  labcoat: {
    roughness: 0.66,
    metalness: 0.03,
    tops: { base: () => "#fbfcfe", band: () => "#eef2f8", collar: () => "#ffffff" },
    bottoms: { base: (color) => shade(color, 0.66), band: (color) => shade(color, 0.56) },
    shoes: { base: () => "#f2f4f8", accent: () => "#dbe0e8" },
    garment: { sleeve: "long", length: "thigh", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m) => {
          /* 가운 앞섶 + 두 장 깃 + 명찰 + 넥타이 — 흰 가운 위에서도 보이게 살짝 회색 */
          shirtFront(deco, m, "#e9eff9", 0.26, 0.3);
          lapels(deco, m, "#dfe7f3", 0.36);
          deco.box([0.05, 0.024, 0.006], "#ffffff", [m.bodyHalfWidth * 0.5, m.chestY + 0.02, m.torsoFront - 0.02]);
          deco.box([0.036, 0.006, 0.004], "#3f6fbf", [m.bodyHalfWidth * 0.5, m.chestY + 0.022, m.torsoFront - 0.023]);
          necktie(deco, m, "#2b3c63", 0.12);
        },
      },
    ],
  },
  /* 🎤 아이돌 무대 의상 — 골드 견장 + 스파클 + 리본 */
  idol: {
    roughness: 0.3,
    metalness: 0.24,
    tops: { base: (color) => shade(color, 1.02), band: (color) => shade(color, 0.9), collar: () => "#ffffff" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86) },
    shoes: { base: () => "#f5eefc", accent: () => "#e2d6f2" },
    garment: { sleeve: "puff", length: "waist", bottom: "skirt", skirtLength: 0.16, skirtFlare: 1.7 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m) => {
          /* 금색 견장 + 별 장식 + 리본 */
          for (const side of [-1, 1] as const) {
            deco.plate([0.05, 0.016, 0.026], "#f2c94c", [side * m.bodyHalfWidth * 0.82, m.neckY - 0.045, m.torsoFront - 0.004], [0, 0, side * 0.12]);
            deco.star(0.016, "#ffe9a8", [side * m.bodyHalfWidth * 0.6, m.chestY + 0.09, m.torsoFront - 0.012]);
          }
          deco.star(0.022, "#ffe9a8", [0, m.chestY + 0.05, m.torsoFront - 0.012]);
          chestRibbon(deco, m, "#f2c94c");
        },
      },
      {
        bone: "hips",
        draw: (deco, m) => {
          deco.torus(m.bodyHalfWidth * 0.92, 0.01, "#f2c94c", [0, m.hipsY + 0.05, 0], [Math.PI / 2, 0, 0]);
        },
      },
    ],
  },
  /* 👗 원피스 — 밝은 상의 + 퍼지는 치마 */
  dress: {
    roughness: 0.55,
    metalness: 0.02,
    tops: { base: (color) => shade(color, 1.18), band: () => "#fdf8ef", collar: () => "#fdf8ef" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86), pattern: "pleat" },
    shoes: { base: () => "#f6efe3", accent: () => "#e3d9c9" },
    garment: { sleeve: "none", length: "waist", bottom: "none", skirtLength: 0.32, skirtFlare: 1.9 },
    decor: [
      { bone: "chest", draw: (deco, m, color) => chestRibbon(deco, m, shade(color, 0.9)) },
    ],
  },
  /* 🧥 코트 — 상하의 같은 색 + 긴 자락 */
  coat: {
    roughness: 0.42,
    metalness: 0.1,
    tops: { base: (color) => color, band: (color) => shade(color, 0.84), collar: (color) => shade(color, 0.7) },
    bottoms: { base: (color) => shade(color, 0.6), band: (color) => shade(color, 0.52) },
    shoes: { base: () => "#3a3448", accent: () => "#2a2536" },
    garment: { sleeve: "long", length: "thigh", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 큰 깃 + 허리끈 + 단추 */
          lapels(deco, m, shade(color, 0.78), 0.5);
          deco.plate([m.bodyHalfWidth * 1.9, 0.02, 0.014], shade(color, 0.66), [0, m.hipsY + 0.12, m.torsoFront - 0.002]);
          for (let index = 0; index < 2; index += 1) {
            deco.sphere(0.008, "#d8c48c", [0, m.chestY + 0.06 - index * 0.05, m.torsoFront - 0.014]);
          }
        },
      },
    ],
  },
  /* 👔 작은 정장 — 깃 + 넥타이 */
  suit: {
    roughness: 0.32,
    metalness: 0.2,
    tops: { base: (color) => shade(color, 0.92), band: (color) => shade(color, 0.84), collar: () => "#ffffff" },
    bottoms: { base: (color) => shade(color, 0.68), band: (color) => shade(color, 0.6) },
    shoes: { base: () => "#2a2632", accent: () => "#1e1a26" },
    garment: { sleeve: "long", length: "hip", bottom: "pants" },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          shirtFront(deco, m, "#ffffff", 0.28, 0.15);
          lapels(deco, m, shade(color, 0.8), 0.42);
          necktie(deco, m, shade(color, 0.6), 0.13);
        },
      },
    ],
  },
  /* 👑 공주 드레스 — 넓게 퍼지는 드레스 + 리본 */
  princess: {
    roughness: 0.38,
    metalness: 0.12,
    tops: { base: (color) => shade(color, 1.14), band: (color) => shade(color, 1.04), collar: () => "#ffffff" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.9), pattern: "pleat" },
    shoes: { base: () => "#f8eef6", accent: () => "#e6d6e4" },
    garment: { sleeve: "puff", length: "waist", bottom: "none", skirtLength: 0.38, skirtFlare: 2.1 },
    decor: [
      { bone: "chest", draw: (deco, m, color) => chestRibbon(deco, m, shade(color, 0.86)) },
      {
        bone: "hips",
        draw: (deco, m, color) => {
          /* 허리 장식 — 드레스 허리에 얹는 리본 띠 */
          deco.ellipsoid(shade(color, 1.1), [0, m.hipsY + 0.06, m.torsoFront - 0.004], [m.bodyHalfWidth * 0.9, 0.045, 0.024]);
        },
      },
    ],
  },
  /* 🌟 별빛 마법소녀 — 리본 + 스커트 + 스파클 */
  magical: {
    roughness: 0.34,
    metalness: 0.16,
    tops: { base: () => "#fdf8ff", band: (color) => shade(color, 1.1), collar: (color) => shade(color, 1.02) },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.88), pattern: "pleat" },
    shoes: { base: () => "#fdf1ff", accent: () => "#ebd9f2" },
    garment: { sleeve: "puff", length: "waist", bottom: "skirt", skirtLength: 0.26, skirtFlare: 1.8 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          chestRibbon(deco, m, shade(color, 0.8));
          deco.star(0.018, "#fff2c0", [0, m.chestY + 0.11, m.torsoFront - 0.012]);
        },
      },
    ],
  },
  /* 🌸 개량 한복 — 저고리 + 치마 */
  hanbok: {
    roughness: 0.58,
    metalness: 0.05,
    tops: { base: (color) => shade(color, 1.1), band: (color) => shade(color, 1.0), collar: () => "#fdf8f2" },
    bottoms: { base: (color) => color, band: (color) => shade(color, 0.86), pattern: "pleat" },
    shoes: { base: () => "#f7e9de", accent: () => "#e4d4c6" },
    garment: { sleeve: "long", length: "waist", bottom: "skirt", skirtLength: 0.36, skirtFlare: 1.9 },
    decor: [
      {
        bone: "chest",
        draw: (deco, m, color) => {
          /* 저고리 고름 — 가슴 앞 리본끈 */
          deco.box([0.03, 0.11, 0.012], "#fdf8f2", [0.02, m.chestY + 0.06, m.torsoFront - 0.012]);
          deco.torus(0.02, 0.008, shade(color, 0.78), [0.02, m.chestY + 0.12, m.torsoFront - 0.016], [0, 0, 0]);
        },
      },
    ],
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

/** 옷 천 색 → 3D 의상 색 팔레트 — 옷 색(`outfitColor`)이 3D 의상에 반영되는 한 길잡이 */
function garmentPalette(
  designs: { tops: ClothDesign; bottoms: ClothDesign; shoes?: ClothDesign },
  sleeve?: (color: string) => string,
  colorHex?: string,
): GarmentPalette {
  const shoes = designs.shoes;
  return {
    top: designs.tops.base,
    topBand: designs.tops.band ?? shadeHex(designs.tops.base, 0.88),
    topCollar: designs.tops.collar ?? shadeHex(designs.tops.base, 0.95),
    bottom: designs.bottoms.base,
    bottomBand: designs.bottoms.band ?? shadeHex(designs.bottoms.base, 0.85),
    sleeve: sleeve && colorHex ? sleeve(colorHex) : designs.tops.base,
    /* 🆕 v3.10.2 — 신발 갑피·밑창 색(옷 톤: 교복은 어두운 로퍼, 체육복은 흰 스니커즈) */
    shoes: shoes?.base ?? shadeHex(designs.bottoms.base, 0.62),
    shoeSole: shoes?.accent ?? shadeHex(shoes?.base ?? designs.bottoms.base, 0.7),
  };
}

/* ==================================================================
 * 3) 소품 명세표 — PROP_SPECS
 *    한 칸 = 소품 하나. **어느 뼈에 붙일지 + 어떻게 그릴지**만 선언합니다.
 * ================================================================== */

type PropSlot = "accessory" | "face" | "back" | "hand";
type BoneKey =
  | "head"
  | "neck"
  | "chest"
  | "spine"
  | "hips"
  /* 🆕 v3.10.2 — 신발은 발 뼈에 붙입니다(`Shoes` 메쉬가 없는 모델) */
  | "leftFoot"
  | "rightFoot"
  | "leftUpperArm"
  | "rightUpperArm"
  | "leftLowerArm"
  | "rightLowerArm"
  | "leftUpperLeg"
  | "rightUpperLeg"
  | "rightHand"
  | "leftHand";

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
 * `y` 는 **머리카락 꼭대기**(실측)라, 모자가 머리에 파묻히지 않습니다.
 */
function headAnchor(measure: VrmLookMeasure): { y: number; radius: number; halfWidth: number } {
  const radius = Math.max(0.1, measure.face.halfWidth * 1.05);
  return { y: measure.hair.topY, radius, halfWidth: measure.face.halfWidth };
}

/**
 * 🐞 v3.10.0 — **눈 앞 좌표**(실측).
 *
 * 제보 사진 `6831`: 동글안경이 눈이 아니라 **이마 위에 떠 있었습니다**.
 * 원인 — 눈 높이를 `(머리카락 꼭대기 - 머리뼈) × 0.42` 로 어림잡았고, 앞(z)도 `-0.62×머리높이` 로
 * 실제 얼굴보다 5cm 앞에 두었습니다. 이제 VRM `Face` 상자 + `leftEye`/`rightEye` 뼈 실측을 씁니다.
 */
function faceAnchor(m: VrmLookMeasure) {
  const face = m.face;
  return {
    eyeY: m.eyeY,
    /** 렌즈 앞면 z — 눈동자 앞이지만 코끝보다는 뒤 */
    lensZ: Math.min(face.frontZ + 0.018, m.eyeZ - 0.045),
    lensX: Math.max(m.eyeGap * 0.5 + 0.012, face.halfWidth * 0.33),
    lensR: face.height * 0.145,
    noseY: m.eyeY - face.height * 0.13,
    mouthY: m.eyeY - face.height * 0.28,
    cheekY: m.eyeY - face.height * 0.19,
    cheekX: face.halfWidth * 0.56,
    frontZ: face.frontZ,
  };
}

/* ---------------- 머리 위 소품 (accessory) ---------------- */

const HEAD_PROPS: Record<string, PropSpec> = {
  ribbon: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      const x = -halfWidth * 0.62;
      deco.sphere(0.014, "#f2789a", [x, y - 0.01, -halfWidth * 0.35]);
      deco.cone(0.026, 0.062, "#f2789a", [x - 0.028, y - 0.005, -halfWidth * 0.35], [0, 0, 1.3]);
      deco.cone(0.026, 0.062, "#f2789a", [x + 0.028, y - 0.005, -halfWidth * 0.35], [0, 0, -1.3]);
    },
  },
  "cat-ears": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      for (const side of [-1, 1] as const) {
        deco.cone(0.032, 0.075, "#3b3340", [side * halfWidth * 0.66, y + 0.03, 0], [0, 0, side * -0.3]);
        deco.cone(0.018, 0.042, "#ffb7cf", [side * halfWidth * 0.66, y + 0.028, -0.008], [0, 0, side * -0.3]);
      }
      /* 머리띠 — 이마가 아니라 정수리 쪽에 */
      deco.torus(halfWidth * 0.92, 0.01, "#3b3340", [0, y - halfWidth * 0.22, 0], [Math.PI / 2 - 0.1, 0, 0]);
    },
  },
  "bunny-ears": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      for (const side of [-1, 1] as const) {
        deco.ellipsoid("#fbeaf1", [side * halfWidth * 0.34, y + 0.055, 0], [halfWidth * 0.22, 0.085, halfWidth * 0.15], [0, 0, side * 0.14]);
        deco.ellipsoid("#ffc0d6", [side * halfWidth * 0.34, y + 0.055, -0.012], [halfWidth * 0.14, 0.066, halfWidth * 0.09], [0, 0, side * 0.14]);
      }
    },
  },
  halo: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.torus(halfWidth * 0.62, 0.014, "#ffe9a8", [0, y + 0.055, 0], [Math.PI / 2 - 0.28, 0, 0], { emissive: "#ffe9a8" });
    },
  },
  "devil-horns": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      for (const side of [-1, 1] as const) {
        deco.cone(0.026, 0.07, "#b53a4a", [side * halfWidth * 0.58, y + 0.02, -halfWidth * 0.1], [0.1, 0, side * -0.45]);
        deco.cone(0.016, 0.05, "#e0707f", [side * halfWidth * 0.62, y + 0.055, -halfWidth * 0.16], [0.2, 0, side * -0.6]);
      }
    },
  },
  cap: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      const color = "#4f6f9c";
      /* 둥근 모자 몸통 + 앞챙 */
      deco.ellipsoid(color, [0, y - halfWidth * 0.18, 0], [halfWidth * 1.12, halfWidth * 0.62, halfWidth * 1.14]);
      deco.plate([halfWidth * 1.7, 0.014, halfWidth * 1.05], "#3d5b84", [0, y - halfWidth * 0.55, -halfWidth * 0.95], [0.16, 0, 0]);
      deco.sphere(0.008, "#e8eef7", [0, y + halfWidth * 0.4, 0]);
    },
  },
  beanie: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.ellipsoid("#e0748a", [0, y - halfWidth * 0.2, 0], [halfWidth * 1.1, halfWidth * 0.66, halfWidth * 1.12]);
      deco.torus(halfWidth * 1.02, 0.015, "#c95f75", [0, y - halfWidth * 0.52, 0], [Math.PI / 2, 0, 0]);
      deco.sphere(0.022, "#fff1f4", [0, y + halfWidth * 0.42, 0]);
    },
  },
  headphones: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.torus(halfWidth * 1.06, 0.012, "#3f3a52", [0, y - halfWidth * 0.52, 0], [0, 0, 0]);
      for (const side of [-1, 1] as const) {
        deco.cyl(0.036, 0.036, 0.024, "#5a5372", [side * halfWidth * 1.16, y - halfWidth * 0.56, 0.004], [0, 0, Math.PI / 2]);
        deco.cyl(0.022, 0.022, 0.026, "#8a82a8", [side * halfWidth * 1.2, y - halfWidth * 0.56, 0.004], [0, 0, Math.PI / 2]);
      }
    },
  },
  sprout: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.cyl(0.005, 0.006, 0.05, "#5f9a52", [halfWidth * 0.2, y + 0.02, 0]);
      for (const side of [-1, 1] as const) {
        deco.ellipsoid("#7fc46a", [halfWidth * 0.2 + side * 0.026, y + 0.05, 0], [0.026, 0.012, 0.018], [0, 0, side * 0.4]);
      }
    },
  },
  crown: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.cyl(halfWidth * 0.62, halfWidth * 0.66, 0.028, "#f2c94c", [0, y + 0.012, 0], undefined, { segments: 32 });
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2;
        deco.cone(0.012, 0.036, "#f2c94c", [Math.sin(angle) * halfWidth * 0.6, y + 0.042, Math.cos(angle) * halfWidth * 0.6]);
      }
      deco.sphere(0.008, "#ff6f91", [0, y + 0.016, -halfWidth * 0.64]);
    },
  },
  beret: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, radius, halfWidth } = headAnchor(measure);
      deco.ellipsoid("#c94f5a", [0.008, y - 0.03, 0.004], [halfWidth * 1.22, radius * 0.42, halfWidth * 1.16], [0, 0, 0.1]);
      deco.sphere(0.009, "#8f2f38", [0.008, y + radius * 0.36, 0.004], [1, 1.4, 1]);
      deco.plate([halfWidth * 0.42, 0.01, 0.04], "#b9414c", [halfWidth * 0.5, y - 0.055, -halfWidth * 0.2], [0, 0, 0.24]);
    },
  },
  "flower-crown": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      const colors = ["#ff9ec4", "#ffe08a", "#b7a6f5", "#8fd6c4", "#ffb3a0"];
      deco.torus(halfWidth * 0.98, 0.008, "#7fae6a", [0, y - halfWidth * 0.42, 0], [Math.PI / 2 - 0.12, 0, 0]);
      for (let index = 0; index < 10; index += 1) {
        const angle = (index / 10) * Math.PI * 2;
        deco.sphere(0.012, colors[index % colors.length], [
          Math.sin(angle) * halfWidth * 0.98,
          y - halfWidth * 0.42 + Math.cos(angle * 2) * 0.006,
          Math.cos(angle) * halfWidth * 0.98,
        ]);
      }
    },
  },
  "star-band": {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.torus(halfWidth * 0.99, 0.008, "#f5a7d2", [0, y - halfWidth * 0.4, 0], [Math.PI / 2 - 0.1, 0, 0]);
      for (let index = 0; index < 3; index += 1) {
        const angle = -0.6 + index * 0.6;
        deco.star(0.013, "#ffe9a8", [Math.sin(angle) * halfWidth * 0.98, y - halfWidth * 0.36, -Math.cos(angle) * halfWidth * 0.98]);
      }
    },
  },
  tiara: {
    bone: "head",
    draw: (deco, measure) => {
      const { y, halfWidth } = headAnchor(measure);
      deco.torus(halfWidth * 0.74, 0.009, "#f5d76e", [0, y - 0.03, 0], [Math.PI / 2 - 0.18, 0, 0]);
      deco.star(0.02, "#ffeaa0", [0, y + 0.005, -halfWidth * 0.74]);
      for (const side of [-1, 1] as const) {
        deco.sphere(0.008, "#8fd6f5", [side * halfWidth * 0.4, y - 0.018, -halfWidth * 0.64]);
      }
    },
  },
};

/* ---------------- 얼굴 소품 (face) — 눈·코·볼 실측 좌표 ---------------- */

const FACE_PROPS: Record<string, PropSpec> = {
  "round-glasses": {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      for (const side of [-1, 1] as const) {
        deco.torus(a.lensR, 0.0055, "#4a3f3a", [side * a.lensX, a.eyeY, a.lensZ], [0, 0, 0]);
        /* 안경 다리 — 귀 쪽으로 */
        deco.box([0.014, 0.006, m.face.depth * 0.55], "#4a3f3a", [side * (a.lensX + a.lensR * 0.95), a.eyeY + 0.004, a.lensZ + m.face.depth * 0.3]);
      }
      deco.box([a.lensX * 2 - a.lensR * 1.7, 0.005, 0.005], "#4a3f3a", [0, a.eyeY, a.lensZ]);
    },
  },
  "horn-glasses": {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      for (const side of [-1, 1] as const) {
        deco.torus(a.lensR * 0.96, 0.011, "#2f2a30", [side * a.lensX, a.eyeY, a.lensZ], [0, 0, 0]);
        /* 뿔테 — 위쪽 뿔 */
        deco.cone(0.008, 0.022, "#2f2a30", [side * (a.lensX + a.lensR * 0.7), a.eyeY + a.lensR * 0.95, a.lensZ], [0, 0, side * 0.5]);
        deco.box([0.014, 0.007, m.face.depth * 0.55], "#2f2a30", [side * (a.lensX + a.lensR * 0.95), a.eyeY + 0.004, a.lensZ + m.face.depth * 0.3]);
      }
      deco.box([a.lensX * 2 - a.lensR * 1.7, 0.007, 0.006], "#2f2a30", [0, a.eyeY, a.lensZ]);
    },
  },
  "heart-sunglasses": {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      for (const side of [-1, 1] as const) {
        /* 하트 렌즈 — 동글동글한 두 덩이 + 아래 뾰족 */
        deco.ellipsoid("#2a2430", [side * a.lensX - a.lensR * 0.34, a.eyeY + a.lensR * 0.18, a.lensZ], [a.lensR * 0.6, a.lensR * 0.55, 0.012], undefined, { opacity: 0.86 });
        deco.ellipsoid("#2a2430", [side * a.lensX + a.lensR * 0.34, a.eyeY + a.lensR * 0.18, a.lensZ], [a.lensR * 0.6, a.lensR * 0.55, 0.012], undefined, { opacity: 0.86 });
        deco.cone(a.lensR * 0.52, a.lensR * 0.8, "#2a2430", [side * a.lensX, a.eyeY - a.lensR * 0.45, a.lensZ], [Math.PI, 0, 0], { opacity: 0.86 });
        deco.box([0.012, 0.006, m.face.depth * 0.5], "#2a2430", [side * (a.lensX + a.lensR * 1.0), a.eyeY + 0.004, a.lensZ + m.face.depth * 0.28]);
      }
      deco.box([a.lensX * 2 - a.lensR * 1.9, 0.006, 0.006], "#2a2430", [0, a.eyeY + a.lensR * 0.25, a.lensZ]);
    },
  },
  "nose-patch": {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      const z = a.frontZ - 0.004;
      deco.box([m.face.halfWidth * 0.34, m.face.height * 0.09, 0.012], "#f2d2b8", [0, a.noseY, z + 0.006], [0.12, 0, 0]);
      deco.box([m.face.halfWidth * 0.2, 0.0035, 0.002], "#d9b195", [0, a.noseY + 0.008, z + 0.013]);
      deco.box([0.0035, m.face.height * 0.05, 0.002], "#d9b195", [0, a.noseY, z + 0.013]);
    },
  },
  "cheek-star": {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      for (const side of [-1, 1] as const) {
        const z = m.face.frontZ * 0.74;
        deco.star(0.014, "#ff8fb3", [side * a.cheekX, a.cheekY, z]);
        deco.ellipsoid("#ffc2d4", [side * a.cheekX, a.cheekY - 0.012, z + 0.004], [0.014, 0.008, 0.004], undefined, { opacity: 0.9 });
      }
    },
  },
  mask: {
    bone: "head",
    draw: (deco, m) => {
      const a = faceAnchor(m);
      const top = a.noseY + m.face.height * 0.06;
      const bottom = a.mouthY - m.face.height * 0.08;
      const center = (top + bottom) / 2;
      deco.ellipsoid("#2b2830", [0, center, m.face.frontZ + 0.012], [m.face.halfWidth * 0.9, (top - bottom) * 0.6, 0.038]);
      deco.ellipsoid("#2b2830", [0, top - 0.006, m.face.frontZ + 0.008], [m.face.halfWidth * 0.8, m.face.height * 0.055, 0.028]);
      for (const side of [-1, 1] as const) {
        deco.box([0.008, 0.006, m.face.depth * 0.4], "#3a3644", [side * m.face.halfWidth * 0.86, center + 0.01, m.face.centerZ + 0.01]);
      }
    },
  },
};

/* ---------------- 등 뒤(날개·책가방·꼬리) ---------------- */

const BACK_PROPS: Record<string, PropSpec> = {
  angel: { bone: "chest", draw: (deco, measure) => buildBack(deco, measure, "angel") },
  fairy: { bone: "chest", draw: (deco, measure) => buildBack(deco, measure, "fairy") },
  butterfly: { bone: "chest", draw: (deco, measure) => buildBack(deco, measure, "butterfly") },
  "devil-wings": { bone: "chest", draw: (deco, measure) => buildBack(deco, measure, "devil") },
  backpack: {
    bone: "chest",
    draw: (deco, m) => {
      const back = m.torsoBack + 0.02;
      const y = m.chestY + 0.05;
      deco.box([m.bodyHalfWidth * 1.35, 0.18, 0.075], "#4a6fa5", [0, y, back]);
      deco.box([m.bodyHalfWidth * 1.35, 0.04, 0.08], "#3a5a8a", [0, y + 0.08, back]);
      deco.box([m.bodyHalfWidth * 1.05, 0.055, 0.02], "#6b8fc4", [0, y - 0.035, back + 0.04]);
      deco.box([0.028, 0.018, 0.014], "#e8c15a", [0, y - 0.035, back + 0.05]);
      /* 어깨끈 */
      for (const side of [-1, 1] as const) {
        const shoulder = side < 0 ? m.points.shoulderL : m.points.shoulderR;
        deco.limb(
          [shoulder[0] * 0.6, m.shoulderY + 0.01, m.torsoFront + 0.02],
          [side * m.bodyHalfWidth * 0.72, m.chestY + 0.01, back - 0.02],
          0.012,
          "#3a5a8a",
        );
      }
    },
  },
  "cat-tail": {
    bone: "hips",
    draw: (deco, m) => {
      const back = m.torsoBack + 0.03;
      const base = m.hipsY - 0.02;
      for (let index = 0; index < 5; index += 1) {
        const lift = Math.sin((index / 4) * Math.PI * 0.85) * 0.11;
        deco.ellipsoid("#3b3340", [0, base + lift, back + index * 0.038], [0.022 - index * 0.0015, 0.024, 0.024]);
      }
    },
  },
};

function buildBack(deco: Decor, measure: VrmLookMeasure, id: string): void {
  const wingY = measure.chestY + 0.09;
  const back = measure.torsoBack + 0.035;
  const colors: Record<string, [string, string]> = {
    angel: ["#ffffff", "#eaf3ff"],
    fairy: ["#bfe9ff", "#e8f9ff"],
    butterfly: ["#ffb3d1", "#ffe08a"],
    devil: ["#3a2530", "#7a3a4a"],
  };
  const [main, edgeColor] = colors[id] ?? colors.angel;
  const big = id === "angel" ? 1.1 : id === "devil" ? 1.05 : 0.85;
  const span = Math.max(measure.bodyHalfWidth * 1.4, 0.13);
  for (const side of [-1, 1] as const) {
    /* 위 날개 */
    deco.ellipsoid(main, [side * span, wingY + 0.07 * big, back], [0.05 * big, 0.13 * big, 0.022 * big], [0, side * 0.5, side * 0.35], { opacity: 0.95 });
    /* 아래 날개 */
    deco.ellipsoid(edgeColor, [side * (span + 0.03 * big), wingY - 0.09 * big, back + 0.005], [0.042 * big, 0.09 * big, 0.02 * big], [0, side * 0.55, side * 0.2], { opacity: 0.92 });
    /* 뼈대 선 */
    deco.box([0.008, 0.2 * big, 0.008], edgeColor, [side * (span - 0.01), wingY + 0.01, back + 0.01], [0, side * 0.5, side * 0.18]);
  }
}

/* ---------------- 손 소품 (hand) ---------------- */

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
    deco.ellipsoid("#ff8fb3", [0, y + 0.2, 0], [0.075, 0.086, 0.075]);
    deco.box([0.004, 0.22, 0.004], "#f0e6d2", [0, y + 0.06, 0]);
  } else if (id === "flower") {
    deco.cyl(0.005, 0.005, 0.24, "#5f9a52", [0, y + 0.06, 0], [0, 0, 0]);
    for (let index = 0; index < 6; index += 1) {
      const angle = (index / 6) * Math.PI * 2;
      deco.ellipsoid("#ff9ec4", [Math.cos(angle) * 0.028, y + 0.19, Math.sin(angle) * 0.028], [0.018, 0.011, 0.018]);
    }
    deco.sphere(0.015, "#ffe08a", [0, y + 0.19, 0]);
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
    deco.star(0.04, "#ffeaa0", [0, y + 0.27, 0]);
    for (const side of [-1, 1] as const) deco.sphere(0.014, "#fff6c9", [side * 0.05, y + 0.3, 0], [1, 1, 1], { emissive: "#fff6c9" });
  }
}

/** 슬롯 → 명세표. `applyVrmLook()` 은 이 표만 봅니다. */
const PROP_SPECS: Record<PropSlot, Record<string, PropSpec>> = {
  accessory: HEAD_PROPS,
  face: FACE_PROPS,
  back: BACK_PROPS,
  hand: HAND_PROPS,
};

/** 소품 이름 앞에 붙는 이름표 — 검사·디버그가 `head:ribbon` 처럼 읽습니다 */
const PROP_PREFIX: Record<PropSlot, string> = { accessory: "head", face: "face", back: "back", hand: "hand" };

/* ==================================================================
 * 4) 적용 — Clean Reset & Apply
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
  if (!("origTransparent" in userData)) userData.origTransparent = material.transparent ?? false;
  if (!("origOpacity" in userData)) userData.origOpacity = material.opacity ?? 1;
  if (!("origDepthWrite" in userData)) userData.origDepthWrite = material.depthWrite ?? true;
  if (!("origAlphaTest" in userData)) userData.origAlphaTest = material.alphaTest ?? 0;

  const original = (userData.origMap as THREE.Texture | null | undefined) ?? null;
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
  material.transparent = false;
  material.opacity = 1;
  material.depthWrite = true;
  /**
   * 🐞 v3.10.2 — 남자 VRM 이 **맨발**로 보이던 원인.
   * `M00_007_01_Shoes_01_CLOTH` 재질은 원본의 `alphaTest = 0.5` 를 그대로 들고 있는데,
   * 우리가 칠한 천 그림의 알파는 원본 마스크를 따라 **0.5 미만**이 되어(마스크가 반투명),
   * 알파 컷에 전부 지워졌습니다. 그림 자체는 불투명하므로 컷 기준을 낮춥니다.
   * (2026-12-15 눈으로 확인: alphaTest=0 으로 두자 신발이 그대로 나타남)
   */
  material.alphaTest = 0.02;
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
 * VRM 기본 **머리카락 메쉬 전부**(앞머리·긴 옆머리·뒷머리)를 감춥니다 — 우리가 그린 머리로 대신합니다.
 *
 * 🐞 v3.10.0 — 처음에는 `HairBack` 만 감췄는데, 여자 VRM 의 `F00_000_Hair_00_HAIR_1` 이
 * **긴 옆머리(정점 4천 개, y 1.33~1.66)** 라서 어떤 스타일을 골라도 긴 머리가 남아 있었습니다.
 *
 * 🐞 v3.15.1 — 2026-12-17 사용자 사진(`6877`): 앞머리(`..._00_HAIR`)까지 남겨 두니 여자 VRM 의
 * **긴 앞 옆머리**가 얼굴 양옆을 덮고, 숏컷을 골라도 원본 긴 머리 위에 우리 머리가 겹쳐 보였습니다.
 * 이제 `HAIR` 이 붙은 메쉬는 **하나도 남기지 않고** 감춘 뒤, 정수리·뒤통수·옆머리·앞머리를
 * `HAIR_SPECS` 가 처음부터 끝까지 그립니다(남자 VRM 은 머리 메쉬가 `M00_000_Hair_00_HAIR` 하나뿐).
 */
function hideDefaultHair(host: VrmLookHost): number {
  let hidden = 0;
  const meshes: THREE.Object3D[] = [];
  host.model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (materialNames(mesh).some((name) => /HAIR/i.test(name))) meshes.push(mesh);
  });
  for (const mesh of meshes) {
    mesh.visible = false;
    hidden += 1;
  }
  return hidden;
}

/**
 * 🐞 v3.10.1 — VRM 기본 **후드티(`Tops_01_CLOTH`)·바지(`Bottoms_01_CLOTH`)** 메쉬를 감춥니다.
 *
 * 제보 #19371: "옷 선택 시 3D 의상이 제대로 갈아입혀지지 않고 기존 후드/바지 위에 조각이 엉뚱하게 뜬다."
 * 원인은 이 메쉬들이 **모자가 달린 두꺼운 후드티**라서, 천 그림만 바꿔서는 실루엣이 절대 바뀌지 않았던 것입니다.
 * 신발(`Shoes_01_CLOTH`)은 그대로 둡니다 — 발 모양은 옷과 무관하고, 옷 색이 신발에도 반영됩니다.
 */
function hideBaseCloth(host: VrmLookHost): string[] {
  const hidden: string[] = [];
  host.model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const names = materialNames(mesh);
    if (!names.some((name) => /Tops_01_CLOTH|Bottoms_01_CLOTH/i.test(name))) return;
    mesh.visible = false;
    hidden.push(names.join("+"));
  });
  return hidden;
}

/**
 * 🆕 v3.10.2 — 지금 **보이는 `Shoes` 메쉬 수**.
 *
 * 남자 VRM 제보: "맨발로 보인다". 실은 `M00_007_01_Shoes_01_CLOTH` 메쉬가 있는데,
 * 천 그림(map)의 알파가 0.5 미만이라 `alphaTest = 0.5` 가 전부 지워 버린 것이었습니다
 * (2026-12-15 눈으로 확인: alphaTest 를 끄니 신발이 그대로 나타남).
 * 그래서 신발은 ① 알파 컷을 고쳐 보이게 하고, ② 정말 메쉬가 없는 모델만 발 실측으로 짓습니다.
 */
function visibleShoeMeshes(host: VrmLookHost): number {
  let count = 0;
  host.model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    if (materialNames(mesh).some((name) => /Shoes/i.test(name))) count += 1;
  });
  return count;
}

/**
 * 🎨 파츠를 VRM 에 입힙니다 — **한 번에 하나의 파이프라인**.
 *
 * 1) 이전 옷 그림·소품을 전부 비웁니다(`clearDecor` + `resetCloth`).
 * 2) 실측(얼굴·머리·눈)을 읽습니다.
 * 3) 재질 이름(HAIR/Tops/Bottoms/Shoes)으로 옷 그림을 입힙니다(OUTFIT_SPECS).
 * 4) 머리 모양(HAIR_SPECS) · 옷 부속(OUTFIT_SPECS.decor) · 소품(PROP_SPECS)을 뼈에 붙입니다.
 */
export function applyVrmLook(host: VrmLookHost, parts: AvatarParts): VrmLookState {
  /* 1) 완전 초기화 — 남은 소품을 먼저 떼고(측정 전에!), 옷 재질도 원래대로 */
  clearDecor(host);
  resetCloth(host);
  /* 🐞 v3.10.1 — 제보 #19371: 기본 **후드티·바지 메쉬**를 그대로 두고 그림만 갈아 끼워
     어떤 옷을 골라도 후드 실루엣이 남았습니다. 이제 옷을 지을 때는 이 메쉬를 감춥니다. */
  const hiddenBase = hideBaseCloth(host);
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
  const noteCloth = (slot: ClothKind, result: { painted: boolean; alpha: number; masked: boolean }): void => {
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

  /* 3) 뼈 홀더 — 한 뼈에 여러 장식이 붙어도 홀더는 하나 */
  const store: MountedDecor = { frames: [], decos: [] };
  const decoNames: string[] = [];
  const frames = new Map<string, Frame | null>();
  const frameFor = (name: BoneKey, origin: "model" | "bone" = "model"): Frame | null => {
    const key = `${name}:${origin}`;
    if (!frames.has(key)) frames.set(key, frameAt(host.model, host.bones[name], origin));
    return frames.get(key) ?? null;
  };

  /** 장식 하나를 뼈에 붙입니다 — 그리기 실패가 다른 파츠를 막지 않게 따로 감쌉니다. */
  const attach = (bone: BoneKey, label: string, draw: (deco: Decor) => void): boolean => {
    const origin = bone === "rightHand" || bone === "leftHand" ? "bone" : "model";
    const frame = frameFor(bone, origin);
    if (!frame) {
      unknown.push(`${label}:no-bone`);
      return false;
    }
    const deco = new Decor();
    deco.label = label;
    draw(deco);
    if (deco.size === 0) {
      deco.dispose();
      return false;
    }
    frame.group.add(deco.group);
    if (origin === "bone") alignToModel(deco.group, frame.bone, host.model);
    frame.bone.userData.taerinDecor = label;
    store.decos.push(deco);
    decoNames.push(label);
    return true;
  };

  /* 4) 머리 모양 — 🐞 v3.10.0: `parts.hair` 를 **처음으로** 3D 에 반영합니다 */
  const hairSpec = HAIR_SPECS[parts.hair];
  if (!hairSpec) unknown.push(`hair:${parts.hair}`);
  const hiddenBack = hairSpec?.hideBack === false ? 0 : hideDefaultHair(host);
  let hairPieces = 0;
  if (hairSpec) {
    attach("head", `hair:${parts.hair}`, (deco) => {
      hairSpec.draw(deco, measure, hairHex);
      hairPieces = deco.size;
    });
  }

  /* 5) 옷의 3D 부속 — 넥타이·망토·후드·멜빵·가운 자락 … */
  for (const [index, decor] of (outfit.decor ?? []).entries()) {
    attach(decor.bone, `outfit:${parts.outfit}:${index}`, (deco) => decor.draw(deco, measure, outfitHex));
  }

  /* 4-2) 🆕 v3.10.1 — **진짜 3D 의상**: 감춘 후드티 대신 피부 실측에 맞춘 옷 통·소매·바지·치마
     옷 모양은 OUTFIT_SPECS 의 `garment` 한 칸이 정하고, 색은 같은 칸의 천 색을 그대로 씁니다. */
  const garmentNames: string[] = [];
  const palette = garmentPalette(designs, outfit.sleeveColor, outfitHex);
  /* 🆕 v3.10.2 — 신발: 이미 보이는 `Shoes` 메쉬가 있으면 그대로 두고, 없을 때만 발 실측으로 짓습니다 */
  const shoeMeshes = visibleShoeMeshes(host);
  const garment = { ...garmentForGender(outfit.garment, parts.gender, parts.outfit) };
  if (shoeMeshes > 0 && garment.shoes !== "none") garment.shoes = "none";
  const pieces = buildGarment(garment, measure.body, palette, {
    neckY: measure.neckY,
    hipsY: measure.hipsY,
    chestY: measure.chestY,
    shoulderY: measure.shoulderY,
    padding: 0.014,
    arms: {
      left: {
        shoulder: measure.points.shoulderL,
        elbow: measure.points.elbowL,
        wrist: measure.points.wristL,
      },
      right: {
        shoulder: measure.points.shoulderR,
        elbow: measure.points.elbowR,
        wrist: measure.points.wristR,
      },
    },
  });
  for (const piece of pieces) {
    const ok = attach(piece.bone as BoneKey, piece.name, (deco) => {
      deco.raw(piece.geometry, piece.color, { opacity: piece.opacity });
    });
    if (ok) garmentNames.push(piece.name);
    else piece.geometry.dispose();
  }
  if (!pieces.length) unknown.push(`garment:${parts.outfit}:empty`);

  /* 6) 소품 — 명세표를 돌면서 붙입니다(새 소품은 표에 한 칸만 추가) */
  for (const slot of Object.keys(PROP_SPECS) as PropSlot[]) {
    const id = parts[slot];
    if (!id || id === "none") continue;
    const prop = PROP_SPECS[slot][id];
    if (!prop) {
      unknown.push(`${slot}:${id}`);
      continue;
    }
    const ok = attach(prop.bone, `${PROP_PREFIX[slot]}:${id}`, (deco) => {
      prop.draw(deco, measure);
      if (prop.align) {
        const bone = host.bones[prop.bone];
        if (bone) alignToModel(deco.group, bone, host.model);
      }
    });
    if (!ok) unknown.push(`${slot}:${id}:empty`);
  }

  for (const frame of frames.values()) {
    if (frame) store.frames.push(frame);
  }
  mounted.set(host.root, store);

  const state: VrmLookState = {
    hairColor: parts.hairColor,
    hairHex,
    hairStyle: parts.hair,
    hairPieces,
    hairHidden: hiddenBack > 0,
    faceAnchor: {
      eyeY: Number(measure.eyeY.toFixed(4)),
      eyeZ: Number(measure.eyeZ.toFixed(4)),
      lensZ: Number(faceAnchor(measure).lensZ.toFixed(4)),
      chinY: Number(measure.chinY.toFixed(4)),
    },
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
    hiddenBase,
    garmentNames,
    garment: outfit.garment,
    decor: decoNames.length,
    decorNames: decoNames,
    unknown,
    measure,
  };
  (host.root.userData as { taerinLook?: VrmLookState }).taerinLook = state;
  /* 🧪 검사(E2E)·디버그 — 지금 입힌 호스트를 창에 남깁니다.
     검사 스크립트가 "어떤 메쉬가 보이는지·어디에 있는지"를 직접 확인할 수 있게. */
  if (typeof window !== "undefined") {
    (window as unknown as { __taerinLookHosts?: VrmLookHost[] }).__taerinLookHosts = [host];
  }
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

/** 옷 하나의 3D 부속 설명(스튜디오 카드 그림이 참고) */
export function outfitDetail(outfit: string): { decor: number; styles: string[] } {
  const spec = OUTFIT_SPECS[outfit] ?? TEE_SPEC;
  return { decor: (spec.decor ?? []).length, styles: (spec.decor ?? []).map((entry) => entry.bone) };
}

/**
 * 🆕 v3.10.1 — **남자 아바타가 교복·가디건 같은 '치마' 옷을 고르면 바지로** 입습니다.
 * (원피스·공주 드레스처럼 일부러 고른 드레스는 그대로 — 옷 자체가 드레스입니다.)
 */
export function garmentForGender(spec: GarmentSpec, gender: string, outfit: string): GarmentSpec {
  if (gender !== "boy" || spec.bottom !== "skirt") return spec;
  if (outfit === "dress" || outfit === "princess" || outfit === "magical") return spec;
  return { ...spec, bottom: "pants" };
}

/** 명세표에 있는 옷 목록(검사·안내용) */
export function outfitSpecIds(): string[] {
  return Object.keys(OUTFIT_SPECS);
}

/** 🆕 v3.10.1 — 옷 하나의 **3D 모양**(소매·기장·바지/치마·망토) — 검사·카드 그림이 읽습니다 */
export function garmentOf(outfit: string): GarmentSpec {
  return (OUTFIT_SPECS[outfit] ?? TEE_SPEC).garment;
}

/** 명세표에 있는 소품 목록(검사·안내용) */
export function propSpecIds(slot: PropSlot): string[] {
  return Object.keys(PROP_SPECS[slot]);
}

/** 명세표에 있는 머리 모양 목록(검사·안내용) */
export function hairSpecIds(): string[] {
  return Object.keys(HAIR_SPECS);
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

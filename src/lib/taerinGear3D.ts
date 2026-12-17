/**
 * ⚔️ v3.16.1 — **던전 장비의 3D 외형** (무기 · 방어구 4부위 · 장신구 없음).
 *
 * ## v3.14.0 까지
 * 몸을 재어(`BodyFit`) 파츠를 **몸 좌표(발밑 0)에 고정**해서 `figure.root` 에 붙였습니다.
 * 높이는 맞았지만 ① 각진 상자라 "갑옷을 씌워 놓은" 느낌이고
 * ② 걷거나 팔을 들면 **뼈는 움직이는데 갑옷은 그 자리에 멈춰** 다리·발이 밖으로 빠져나왔습니다.
 *
 * ## v3.16.1 — 2026-12-17 권기남 님 제보
 *  - "착용 장비와 VRM 발/팔/다리가 따로 놀며 발이 삐져나온다" (`#20869` 실기 영상)
 *  - "지금 갑옷도 그냥 박스 씌워 놓은 것 같잖아. 딱 달라붙는 게 아니고." (`#20869`)
 *
 * 그래서 두 가지를 함께 바꿨습니다.
 *  1. **뼈에 붙입니다(`bindGearToBones`)** — 흉갑은 `chest`, 견갑은 좌우 `upperArm`,
 *     허벅지·정강이 보호대는 `upperLeg`·`lowerLeg`, 부츠는 `foot`, 장갑은 `hand`·`lowerArm`.
 *     파츠는 **붙인 순간의 뼈 자세를 기준으로** 매 프레임 뼈 행렬을 따라갑니다(`syncGearBones`).
 *     그래서 걷기·공격·점프 어느 순간에도 몸과 갑옷이 **한 덩어리**로 움직입니다.
 *  2. **몸에 밀착되는 곡면으로 다시 그립니다** — 각진 상자 대신 **테이퍼 원기둥·캡슐**로,
 *     반지름은 VRM 스킨 정점에서 **실측한 팔다리 두께**(`measureLimbRadii`)에 여유(2~10%)만 더해
 *     딱 맞춥니다. 견갑은 어깨 관절을 덮는 반구, 부츠는 발을 감싸는 캡슐+발목 커프입니다.
 *
 * 좌표 규칙 — 모든 파츠는 **몸 좌표(발밑 0, `figure.root` 기준)** 로 만들어지고,
 * 묶음(그룹)마다 `userData.bindBone` 에 붙일 뼈 이름을 적어 둡니다.
 */

import * as THREE from "three";
import type { GearLook, GearSlot } from "./taerinDungeon";

/** 무기 모양 — tier 로 정해집니다(1 검 · 2 도끼 · 3 창 · 4 대검 · 5+ 성검) */
export type DungeonWeaponShape = "sword" | "axe" | "spear" | "greatsword" | "holy";

export function weaponShapeOf(tier: number): DungeonWeaponShape {
  if (tier <= 1) return "sword";
  if (tier === 2) return "axe";
  if (tier === 3) return "spear";
  if (tier === 4) return "greatsword";
  return "holy";
}

/** 방어구 모양 — 1~2 가죽 · 3 비늘 · 4 망토 · 5+ 판금 */
export type DungeonArmorShape = "leather" | "scale" | "cape" | "plate";

export function armorShapeOf(tier: number): DungeonArmorShape {
  if (tier <= 2) return "leather";
  if (tier === 3) return "scale";
  if (tier === 4) return "cape";
  return "plate";
}

/** 강화 단계가 주는 빛의 세기(0~1) — `+10` 부터 눈에 띄고 `+50` 은 확실히 빛납니다. */
export function glowStrength(level: number): number {
  return Math.min(1, Math.max(0, level) / 50);
}

/* ------------------------------------------------------------------ *\
 * 몸 재기 — 파츠를 얹을 기준점
\* ------------------------------------------------------------------ */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 한 뼈에서 잰 치수 — 반지름(원기둥 둘레)·가로·세로·길이 */
export interface LimbMeasure {
  /** 뼈 축에서 가장 먼 정점까지(원 둘레 반지름) */
  r: number;
  /** 좌우(몸 기준 x) 최대 거리 */
  rx: number;
  /** 앞뒤(z) 최대 거리 */
  rz: number;
  /** 뼈 길이(부모 뼈 → 자식 뼈) */
  length: number;
}

/** 뼈 이름 → 몸 좌표(발밑 0) · 뼈 이름 → 실측 두께 */
export interface RigFit {
  pos: Record<string, Vec3>;
  radius: Record<string, LimbMeasure>;
  /**
   * 🧍 v3.16.1 — **옷 표면까지 포함한** 실측값(스킨 정점 그대로).
   * 흉갑·골반 띠는 아바타가 입은 옷(교복 재킷·치마) **바깥**을 덮어야 보이므로,
   * 사람 비율로 자른 `radius` 와 달리 이 값은 자르지 않고 그대로 씁니다.
   */
  cloth?: Record<string, LimbMeasure>;
}

/**
 * 아바타 **로컬 좌표(발밑 = 0)** 로 잰 몸 치수.
 * 화면(3D)이 VRM 뼈에서 재어 넘기고, 뼈를 못 읽으면 `DEFAULT_FIT`(인형 비율)로 채웁니다.
 */
export interface BodyFit {
  /** 머리끝 높이 */
  height: number;
  /** 어깨 관절 높이·반폭 */
  shoulderY: number;
  shoulderHalfW: number;
  /** 가슴(흉갑 중심) 높이·반폭·반두께 */
  chestY: number;
  chestHalfW: number;
  chestHalfD: number;
  /** 명치(흉갑 아래) · 허리 */
  waistY: number;
  /** 골반 높이·반폭 */
  hipY: number;
  hipHalfW: number;
  /** 무릎·발목 높이, 발끝 앞쪽(z) */
  kneeY: number;
  ankleY: number;
  footZ: number;
  /** 양손 위치(아바타 로컬) */
  handL: Vec3;
  handR: Vec3;
  /** 어느 쪽에서 쟀는지 — 검사·디버그용 */
  source: "vrm" | "doll";
  /** 🧍 v3.16.1 — 뼈 위치·실측 두께(파츠를 뼈에 밀착시키는 데 씁니다) */
  rig: RigFit;
}

/** 인형(로폴리) 기본 뼈 위치 — VRM 뼈를 못 읽었을 때의 자리 */
export function dollRig(fit: Omit<BodyFit, "rig">): RigFit {
  const { hipY, chestY, shoulderY, kneeY, ankleY, height, shoulderHalfW, hipHalfW, footZ } = fit;
  const armX = Math.max(0.1, shoulderHalfW * 0.84);
  const handY = shoulderY - (shoulderY - hipY) * 0.42;
  return {
    pos: {
      hips: { x: 0, y: hipY, z: 0 },
      spine: { x: 0, y: hipY + (chestY - hipY) * 0.45, z: 0 },
      chest: { x: 0, y: chestY, z: 0 },
      neck: { x: 0, y: shoulderY, z: 0 },
      head: { x: 0, y: height - height * 0.07, z: 0 },
      leftShoulder: { x: -shoulderHalfW * 0.42, y: shoulderY, z: 0 },
      rightShoulder: { x: shoulderHalfW * 0.42, y: shoulderY, z: 0 },
      leftUpperArm: { x: -armX, y: shoulderY, z: 0 },
      rightUpperArm: { x: armX, y: shoulderY, z: 0 },
      leftLowerArm: { x: -armX * 1.08, y: (shoulderY + handY) / 2, z: 0.01 },
      rightLowerArm: { x: armX * 1.08, y: (shoulderY + handY) / 2, z: 0.01 },
      leftHand: { x: -armX, y: handY, z: 0.02 },
      rightHand: { x: armX, y: handY, z: 0.02 },
      leftUpperLeg: { x: -hipHalfW, y: hipY, z: 0 },
      rightUpperLeg: { x: hipHalfW, y: hipY, z: 0 },
      leftLowerLeg: { x: -hipHalfW, y: kneeY, z: 0 },
      rightLowerLeg: { x: hipHalfW, y: kneeY, z: 0 },
      leftFoot: { x: -hipHalfW, y: ankleY, z: 0 },
      rightFoot: { x: hipHalfW, y: ankleY, z: 0 },
      leftToes: { x: -hipHalfW, y: ankleY * 0.45, z: footZ + 0.1 },
      rightToes: { x: hipHalfW, y: ankleY * 0.45, z: footZ + 0.1 },
    },
    radius: {
      hips: { r: hipHalfW * 1.55, rx: hipHalfW * 1.55, rz: hipHalfW * 1.2, length: 0.1 },
      chest: { r: shoulderHalfW * 0.78, rx: shoulderHalfW * 0.78, rz: shoulderHalfW * 0.52, length: 0.2 },
      leftUpperArm: { r: shoulderHalfW * 0.3, rx: shoulderHalfW * 0.3, rz: shoulderHalfW * 0.3, length: 0.24 },
      rightUpperArm: { r: shoulderHalfW * 0.3, rx: shoulderHalfW * 0.3, rz: shoulderHalfW * 0.3, length: 0.24 },
      leftLowerArm: { r: shoulderHalfW * 0.26, rx: shoulderHalfW * 0.26, rz: shoulderHalfW * 0.26, length: 0.22 },
      rightLowerArm: { r: shoulderHalfW * 0.26, rx: shoulderHalfW * 0.26, rz: shoulderHalfW * 0.26, length: 0.22 },
      leftHand: { r: shoulderHalfW * 0.24, rx: shoulderHalfW * 0.24, rz: shoulderHalfW * 0.24, length: 0.08 },
      rightHand: { r: shoulderHalfW * 0.24, rx: shoulderHalfW * 0.24, rz: shoulderHalfW * 0.24, length: 0.08 },
      leftUpperLeg: { r: hipHalfW * 0.95, rx: hipHalfW * 0.95, rz: hipHalfW * 0.95, length: hipY - kneeY },
      rightUpperLeg: { r: hipHalfW * 0.95, rx: hipHalfW * 0.95, rz: hipHalfW * 0.95, length: hipY - kneeY },
      leftLowerLeg: { r: hipHalfW * 0.72, rx: hipHalfW * 0.72, rz: hipHalfW * 0.72, length: kneeY - ankleY },
      rightLowerLeg: { r: hipHalfW * 0.72, rx: hipHalfW * 0.72, rz: hipHalfW * 0.72, length: kneeY - ankleY },
      leftFoot: { r: hipHalfW * 0.6, rx: hipHalfW * 0.62, rz: 0.11, length: 0.12 },
      rightFoot: { r: hipHalfW * 0.6, rx: hipHalfW * 0.62, rz: 0.11, length: 0.12 },
    },
  };
}

/**
 * 로폴리 인형(`buildAvatarFigure`)의 실제 비율 — 뼈를 못 읽었을 때의 기본값.
 * 인형은 어깨 0.97m·골반 0.62m·키 약 1.52m 로 만들어집니다.
 */
const DOLL_BASE = {
  height: 1.52,
  shoulderY: 0.97,
  shoulderHalfW: 0.27,
  chestY: 0.86,
  chestHalfW: 0.2,
  chestHalfD: 0.19,
  waistY: 0.72,
  hipY: 0.62,
  hipHalfW: 0.1,
  kneeY: 0.36,
  ankleY: 0.07,
  footZ: 0.035,
  handL: { x: -0.27, y: 0.63, z: 0.02 },
  handR: { x: 0.27, y: 0.63, z: 0.02 },
  source: "doll" as const,
};

export const DOLL_FIT: BodyFit = { ...DOLL_BASE, rig: dollRig(DOLL_BASE) };

/** 뼈에서 잰 값(일부만 있어도 됨) — 나머지는 비율로 채웁니다 */
export interface FitAnchors {
  height?: number;
  shoulderY?: number;
  shoulderHalfW?: number;
  chestY?: number;
  chestHalfW?: number;
  chestHalfD?: number;
  waistY?: number;
  hipY?: number;
  hipHalfW?: number;
  kneeY?: number;
  ankleY?: number;
  footZ?: number;
  handL?: Vec3 | null;
  handR?: Vec3 | null;
  /** 🧍 v3.16.1 — 뼈 위치·실측 두께(있으면 파츠가 뼈에 딱 붙습니다) */
  rig?: RigFit | null;
}

const num = (value: number | undefined, fallback: number): number =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : fallback;

/**
 * 뼈에서 잰 값 → `BodyFit`. 사람 비율(키의 0.62 = 어깨, 0.42 = 골반 …)로 빈칸을 채웁니다.
 * VRM 이 뼈 일부를 안 주는 경우에도 파츠가 몸에 붙도록 하기 위한 보정입니다.
 */
export function measureBodyFit(anchors: FitAnchors): BodyFit {
  const height = num(anchors.height, DOLL_BASE.height);
  const shoulderY = num(anchors.shoulderY, height * 0.635);
  const hipY = num(anchors.hipY, height * 0.41);
  const shoulderHalfW = num(anchors.shoulderHalfW, height * 0.18);
  const chestY = num(anchors.chestY, shoulderY - (shoulderY - hipY) * 0.28);
  const chestHalfW = num(anchors.chestHalfW, shoulderHalfW * 1.04);
  const chestHalfD = num(anchors.chestHalfD, chestHalfW * 0.66);
  const waistY = num(anchors.waistY, hipY + (shoulderY - hipY) * 0.22);
  const hipHalfW = num(anchors.hipHalfW, shoulderHalfW * 0.5);
  const kneeY = num(anchors.kneeY, hipY * 0.55);
  const ankleY = num(anchors.ankleY, height * 0.05);
  const footZ = num(anchors.footZ, height * 0.024);
  const base: Omit<BodyFit, "rig"> = {
    height,
    shoulderY,
    shoulderHalfW,
    chestY,
    chestHalfW,
    chestHalfD,
    waistY,
    hipY,
    hipHalfW,
    kneeY,
    ankleY,
    footZ,
    handL: anchors.handL ?? { x: -shoulderHalfW, y: shoulderY - (shoulderY - hipY) * 0.42, z: 0.02 },
    handR: anchors.handR ?? { x: shoulderHalfW, y: shoulderY - (shoulderY - hipY) * 0.42, z: 0.02 },
    source: anchors.height ? "vrm" : "doll",
  };
  /* 뼈 위치가 오면 그대로, 없으면 인형 비율로 채운 뼈대를 만듭니다(파츠는 항상 뼈 기준으로 그립니다). */
  const fallback = dollRig(base);
  const rig: RigFit = anchors.rig
    ? {
        pos: { ...fallback.pos, ...cleanPos(anchors.rig.pos) },
        radius: { ...fallback.radius, ...fitRadiiTo(height, anchors.rig.radius) },
        cloth: { ...(anchors.rig.cloth ?? {}) },
      }
    : fallback;
  /* 손 위치는 **화면이 잰 값(handL/handR)이 우선**, 없으면 뼈 위치, 그것도 없으면 비율 값. */
  const handL = anchors.handL ?? (rig.pos.leftHand ? { ...rig.pos.leftHand } : base.handL);
  const handR = anchors.handR ?? (rig.pos.rightHand ? { ...rig.pos.rightHand } : base.handR);
  return {
    ...base,
    handL,
    handR,
    rig: {
      pos: { ...rig.pos, leftHand: handL, rightHand: handR },
      radius: rig.radius,
      /* 옷(3D 의상) 바깥 실측 — 흉갑·골반 띠가 옷 밖을 덮는 데 씁니다. */
      cloth: rig.cloth,
    },
  };
}

/** NaN·0 짜리 뼈 좌표는 버립니다(측정 실패가 파츠를 0 으로 끌고 가지 않게). */
function cleanPos(input: Record<string, Vec3>): Record<string, Vec3> {
  const out: Record<string, Vec3> = {};
  for (const [name, p] of Object.entries(input)) {
    if (!p) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    out[name] = { x: p.x, y: p.y, z: p.z };
  }
  return out;
}

/**
 * 🧍 실측 반지름을 **사람 비율 창** 안으로 다듬습니다.
 *
 * 스킨 정점에는 옷(교복 치마·소매)과 겹친 부분이 섞여 있어, 그대로 쓰면
 * 허벅지가 14cm·팔이 7cm 로 잡혀 갑옷이 통처럼 부풉니다(2026-12-17 실기 확인).
 * 그래서 키(height)에 대한 사람 비율 범위로 자릅니다 — 실측이 창 안이면 그대로(밀착),
 * 밖이면 창 끝으로(옷이 섞인 값에 끌려가지 않게).
 */
function fitRadiiTo(height: number, radius: Record<string, LimbMeasure>): Record<string, LimbMeasure> {
  const h = Math.max(0.8, height);
  const windows: Record<string, [number, number]> = {
    hips: [h * 0.058, h * 0.078],
    spine: [h * 0.046, h * 0.062],
    /* 가슴 — 아바타가 입고 있는 옷(교복 재킷) **바깥**을 덮어야 갑옷이 보입니다.
       스킨 정점에는 옷 표면이 함께 잡히므로, 그 값을 살리되 사람 몸통 범위로 자릅니다. */
    chest: [h * 0.052, h * 0.085],
    leftUpperArm: [h * 0.018, h * 0.026],
    rightUpperArm: [h * 0.018, h * 0.026],
    leftLowerArm: [h * 0.016, h * 0.023],
    rightLowerArm: [h * 0.016, h * 0.023],
    leftHand: [h * 0.014, h * 0.02],
    rightHand: [h * 0.014, h * 0.02],
    leftUpperLeg: [h * 0.03, h * 0.04],
    rightUpperLeg: [h * 0.03, h * 0.04],
    leftLowerLeg: [h * 0.022, h * 0.03],
    rightLowerLeg: [h * 0.022, h * 0.03],
    leftFoot: [h * 0.024, h * 0.036],
    rightFoot: [h * 0.024, h * 0.036],
  };
  const out: Record<string, LimbMeasure> = {};
  for (const [name, measure] of Object.entries(radius)) {
    const win = windows[name];
    if (!win || !measure) {
      out[name] = measure;
      continue;
    }
    const [lo, hi] = win;
    const cut = (value: number, fallback: number): number => {
      const safe = Number.isFinite(value) && value > 0 ? value : fallback;
      return Number(Math.min(hi, Math.max(lo, safe)).toFixed(4));
    };
    out[name] = {
      r: cut(measure.r, (lo + hi) / 2),
      rx: cut(measure.rx, (lo + hi) / 2),
      rz: cut(measure.rz, (lo + hi) / 2),
      length: measure.length,
    };
  }
  return out;
}

/** 파츠 좌표 요약 — 검사(E2E)가 "가슴에 붙었나"를 숫자로 확인합니다. */
export interface PartAnchor {
  slot: GearSlot;
  /** 파츠 묶음의 y 범위 */
  minY: number;
  maxY: number;
  /** 몸 기준으로 본 상대 위치(0 = 발밑) */
  centerY: number;
}

/* ------------------------------------------------------------------ *\
 * 그리기 도우미
\* ------------------------------------------------------------------ */

function armorMaterial(color: string, glow = 0, extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color, ...extra });
  if (glow > 0) material.emissive = new THREE.Color(color).multiplyScalar(0.18 + glow * 0.4);
  return material;
}

function bonePos(fit: BodyFit, name: string, fallback: Vec3): THREE.Vector3 {
  const p = fit.rig?.pos?.[name] ?? fallback;
  return new THREE.Vector3(p.x, p.y, p.z);
}

/** 그 뼈의 실측 반지름 — 없으면 비율 값 */
function boneRadius(fit: BodyFit, name: string, fallback: number): number {
  const m = fit.rig?.radius?.[name];
  const value = m?.r ?? fallback;
  return Math.max(0.012, Number.isFinite(value) && value > 0 ? value : fallback);
}

function boneDepth(fit: BodyFit, name: string, fallback: number): number {
  const m = fit.rig?.radius?.[name];
  const value = m?.rz ?? fallback;
  return Math.max(0.012, Number.isFinite(value) && value > 0 ? value : fallback);
}

/** 모양별 두께 여유 — 가죽은 얇게, 판금은 조금 두껍게(그래도 밀착) */
function shapePadding(shape: DungeonArmorShape): number {
  /* 🧍 v3.16.1 — 옷 바깥을 이미 실측해 두었으므로 여유는 **몇 mm** 만 둡니다(통처럼 부풀지 않게). */
  if (shape === "leather") return 1.01;
  if (shape === "scale") return 1.02;
  if (shape === "cape") return 1.03;
  return 1.04;
}

/**
 * 팔다리를 감싸는 **테이퍼 원기둥** — p0(아래 뼈) → p1(위 뼈) 축을 따라 앉습니다.
 * 묶음의 원점은 두 뼈의 가운데이고, 그룹 회전이 뼈 방향을 따라갑니다.
 */
function sleeve(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  rBottom: number,
  rTop: number,
  material: THREE.Material,
  segments = 14,
): THREE.Group {
  const group = new THREE.Group();
  const dir = p1.clone().sub(p0);
  const length = Math.max(0.03, dir.length());
  group.position.copy(p0).add(p1).multiplyScalar(0.5);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, length, segments, 1, false), material);
  group.add(mesh);
  group.userData.length = length;
  return group;
}

/** 둥근 고리(테두리) — 뼈 축과 수직으로 앉습니다(회전 무관). */
function band(radius: number, tube: number, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 16), material);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

function gemMesh(color: string, size: number, strength: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.IcosahedronGeometry(size, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 + strength * 0.45 }),
  );
}

/* ------------------------------------------------------------------ *\
 * 무기 — 손에 쥐는 그룹(칼날이 로컬 +Y)
\* ------------------------------------------------------------------ */

function add(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  color: string,
  position: { x?: number; y?: number; z?: number } = {},
  rotation: { x?: number; y?: number; z?: number } = {},
  glow = 0,
): THREE.Mesh {
  const material = new THREE.MeshLambertMaterial({ color });
  if (glow > 0) material.emissive = new THREE.Color(color).multiplyScalar(0.2 + glow * 0.42);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  mesh.rotation.set(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0);
  group.add(mesh);
  return mesh;
}

function gem(group: THREE.Group, color: string, position: { x?: number; y?: number; z?: number }, size = 0.03, strength = 0): THREE.Mesh {
  const mesh = gemMesh(color, size, strength);
  mesh.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  group.add(mesh);
  return mesh;
}

/**
 * 무기 하나 — 손에 쥐는 그룹(칼날이 로컬 +Y).
 * `taerinField3D` 가 이 그룹을 손(팔 로컬 -0.34)에 쥐여 주고, VRM 에서는 손뼈에 붙여
 * **바깥·앞 대각선**을 향하게 돌립니다(`WEAPON_AIM`).
 */
export function buildDungeonWeapon(look: GearLook): THREE.Group {
  const group = new THREE.Group();
  const shape = weaponShapeOf(look.tier);
  const grip = "#3c2f24";
  const gold = "#e8c96a";
  const glow = glowStrength(look.level) + (look.tier >= 8 ? 0.35 : 0);
  const steel = look.color;

  if (shape === "sword") {
    add(group, new THREE.CylinderGeometry(0.022, 0.028, 0.15, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.032, 8, 6), gold, { y: -0.06 });
    add(group, new THREE.BoxGeometry(0.18, 0.03, 0.05), gold, { y: 0.1 });
    add(group, new THREE.BoxGeometry(0.068, 0.4, 0.024), steel, { y: 0.33 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.045, 0.13, 4), steel, { y: 0.6 }, {}, glow);
    gem(group, look.glow, { y: 0.1 }, 0.026, glow);
  } else if (shape === "axe") {
    add(group, new THREE.CylinderGeometry(0.02, 0.024, 0.58, 8), "#6b4b2e", { y: 0.22 });
    const head = new THREE.Shape();
    head.moveTo(0, 0);
    head.lineTo(0.18, 0.11);
    head.lineTo(0.22, -0.02);
    head.lineTo(0.18, -0.15);
    head.lineTo(0, -0.06);
    head.lineTo(0, 0);
    add(group, new THREE.ExtrudeGeometry(head, { depth: 0.028, bevelEnabled: false }), steel, { y: 0.46, x: 0.01 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.09, 0.08, 0.045), gold, { y: 0.46 });
    gem(group, look.glow, { y: 0.38 }, 0.028, glow);
  } else if (shape === "spear") {
    add(group, new THREE.CylinderGeometry(0.018, 0.02, 0.86, 8), "#5a3f2a", { y: 0.28 });
    add(group, new THREE.ConeGeometry(0.055, 0.24, 4), steel, { y: 0.83 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.18, 0.024, 0.028), gold, { y: 0.71 });
    add(group, new THREE.ConeGeometry(0.028, 0.13, 4), steel, { x: -0.08, y: 0.7 }, { z: 0.5 }, glow);
    add(group, new THREE.ConeGeometry(0.028, 0.13, 4), steel, { x: 0.08, y: 0.7 }, { z: -0.5 }, glow);
    gem(group, look.glow, { y: 0.71 }, 0.028, glow);
  } else if (shape === "greatsword") {
    add(group, new THREE.CylinderGeometry(0.028, 0.032, 0.18, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.04, 8, 6), gold, { y: -0.07 });
    add(group, new THREE.BoxGeometry(0.3, 0.045, 0.065), gold, { y: 0.14 });
    add(group, new THREE.BoxGeometry(0.13, 0.7, 0.038), steel, { y: 0.5 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.036, 0.64, 0.048), look.glow, { x: -0.028, y: 0.5 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.075, 0.2, 4), steel, { y: 0.95 }, {}, glow);
    gem(group, look.glow, { y: 0.14 }, 0.034, glow);
  } else {
    /* 성검 — 날개 가드 + 빛나는 보석(1광~4광·신화의 위엄) */
    add(group, new THREE.CylinderGeometry(0.03, 0.034, 0.2, 8), "#2f2540", { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.042, 8, 6), look.glow, { y: -0.08 });
    add(group, new THREE.BoxGeometry(0.36, 0.05, 0.07), gold, { y: 0.15 });
    for (const side of [-1, 1]) {
      add(group, new THREE.ConeGeometry(0.045, 0.18, 4), look.color, { x: side * 0.18, y: 0.22 }, { z: side * 0.7 }, glow);
    }
    add(group, new THREE.BoxGeometry(0.14, 0.72, 0.042), steel, { y: 0.52 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.038, 0.66, 0.05), look.glow, { y: 0.52 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.08, 0.22, 4), steel, { y: 0.98 }, {}, glow);
    gem(group, look.glow, { y: 0.15 }, 0.042, Math.min(1, glow + 0.3));
  }
  group.userData.shape = shape;
  group.userData.tier = look.tier;
  group.userData.level = look.level;
  return group;
}

/**
 * 🗡️ 손에서 칼이 향하는 **월드 방향** — 몸 밖·앞 대각선.
 *
 * 2026-12-16 제보: "손에 든 검이 몸통과 갑옷 안쪽으로 파묻혀 겹친다."
 * 예전에는 위(+Y)에 앞으로 0.32 만 더해 칼이 몸 앞을 수직으로 지나갔습니다.
 * 이제 **손 쪽 바깥(outward)** 으로도 기울여 칼날이 몸에서 떨어집니다.
 *
 * @param yaw      캐릭터가 보는 방향(월드 Y회전)
 * @param sideSign 손이 몸의 어느 쪽인지(-1 왼쪽 · +1 오른쪽)
 * @param raised   0 = 서 있음, 1 = 휘두르는 중(앞으로 더 눕습니다)
 */
export function weaponAim(yaw: number, sideSign = 1, raised = 0): Vec3 {
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const outward = new THREE.Vector3(Math.cos(yaw) * sideSign, 0, -Math.sin(yaw) * sideSign);
  /* ⚔️ v3.16.1 — `raised` 0 = 서 있을 때(칼끝 위), 1 = 내려친 뒤(칼끝 앞·아래).
     예전에는 1 이어도 위(+0.47)를 유지해, 머리 위로 들 때 칼이 옆으로 누워 보였습니다. */
  const aim = new THREE.Vector3(0, 1, 0)
    .multiplyScalar(0.82 - raised * 1.42)
    .add(forward.multiplyScalar(0.42 + raised * 0.52))
    .add(outward.multiplyScalar(0.34));
  aim.normalize();
  return { x: aim.x, y: aim.y, z: aim.z };
}

/* ------------------------------------------------------------------ *\
 * 방어구 4부위 — 실측 두께에 밀착, 뼈에 붙입니다
\* ------------------------------------------------------------------ */

/**
 * **상의** — 가슴을 감싸는 테이퍼 흉갑 + 어깨 반구 견갑 + 등 망토.
 *
 * 각진 상자 대신 **가슴 둘레를 따라 휘는 원기둥(가슴 넓이·두께 비율)** 으로 그려
 * 옷처럼 몸에 붙습니다. 견갑은 어깨 관절(`upperArm`)을 덮는 반구입니다.
 */
export function buildTopArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const shape = armorShapeOf(look.tier);
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.25 : 0);
  const base = look.color;
  const trim = look.glow;
  const pad = shapePadding(shape);
  /* 윗단은 어깨 **관절 아래**로 살짝 낮춥니다 — 어깨 높이까지 올리면 옆에서 양동이처럼 보였습니다. */
  /* 윗단은 **겨드랑이 높이** — 어깨까지 올리면 목을 감싸 '양동이'처럼 보였습니다. */
  const torsoTop = fit.shoulderY - (fit.shoulderY - fit.waistY) * 0.26;
  const torsoBottom = Math.max(fit.hipY + 0.02, fit.waistY - (fit.shoulderY - fit.waistY) * 0.08);
  const torsoH = Math.max(0.16, torsoTop - torsoBottom);
  /* 흉갑은 **입고 있는 옷(교복 재킷) 바깥**을 덮어야 눈에 보입니다.
     옷 표면까지 잰 값(`cloth`)에 2~3% 여유를 두고, 사람 몸통 한계로만 자릅니다. */
  const clothChest = fit.rig?.cloth?.chest;
  const chestR = Math.max(
    boneRadius(fit, "chest", fit.chestHalfW * 0.82),
    Math.min(fit.height * 0.115, (clothChest?.r ?? 0) * 1.03),
  );
  const chestD = Math.max(
    boneDepth(fit, "chest", fit.chestHalfD * 0.95),
    Math.min(fit.height * 0.1, (clothChest?.rz ?? 0) * 1.03),
  );
  const depthRatio = Math.min(1.5, Math.max(0.55, chestD / Math.max(0.02, chestR)));

  const torso = new THREE.Group();
  torso.position.set(0, (torsoTop + torsoBottom) / 2, 0);
  torso.userData.bindBone = "chest";
  torso.name = "top-cuirass";

  /* 위는 살짝 조이고(어깨선), 아래로 갈수록 허리를 따라 좁아지는 테이퍼 — 통이 아니라 갑주 실루엣 */
  const rTop = chestR * 0.92 * pad;
  const rBottom = chestR * 0.82 * pad;
  const shell = new THREE.Mesh(
    /* 위를 열어(openEnded) 목·어깨 사이로 뚜껑이 보이지 않게 */
    new THREE.CylinderGeometry(rTop, rBottom, torsoH, 20, 1, true),
    armorMaterial(base, glow * 0.55, { side: THREE.DoubleSide }),
  );
  shell.scale.z = depthRatio;
  torso.add(shell);

  /* 윗단 테두리 — 얇은 테로 마감(넓은 고리는 목을 감싸 양동이처럼 보였습니다) */
  const collar = band(rTop * 0.99, Math.max(0.006, rTop * 0.035), armorMaterial(trim, glow));
  collar.scale.z = depthRatio;
  collar.position.y = torsoH / 2 - 0.006;
  torso.add(collar);

  /* 허리띠 — 명치 아래를 조여 '상자'가 아니라 '갑주'로 */
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(rBottom * 1.03, rBottom * 0.97, torsoH * 0.14, 20, 1, false),
    armorMaterial(trim, glow * 0.9),
  );
  belt.scale.z = depthRatio;
  belt.position.y = -torsoH / 2 + torsoH * 0.07;
  torso.add(belt);

  /* 가슴 능선 — 앞면 곡선을 따라 얇게 */
  const ridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(Math.max(0.008, chestR * 0.05), torsoH * 0.52, 4, 8),
    armorMaterial(trim, glow * 0.6),
  );
  ridge.position.set(0, torsoH * 0.02, rTop * depthRatio * 0.98);
  torso.add(ridge);

  /* 비늘 갑옷 — 가슴에 비늘 띠 두 줄(밋밋하지 않게) */
  if (shape === "scale") {
    for (const step of [0.18, -0.06]) {
      const stripe = band(rTop * (1 - step * 0.12) * 0.99, Math.max(0.006, rTop * 0.03), armorMaterial(trim, glow * 0.7));
      stripe.scale.z = depthRatio;
      stripe.position.y = torsoH * step;
      torso.add(stripe);
    }
  }

  /* 판금 — 어깨에서 허리로 이어지는 옆판(몸 옆면을 따라) */
  if (shape === "plate") {
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(
        new THREE.CapsuleGeometry(Math.max(0.01, rTop * 0.06), torsoH * 0.5, 4, 8),
        armorMaterial(base, glow * 0.35),
      );
      plate.position.set(side * rTop * 0.88, torsoH * 0.04, 0);
      torso.add(plate);
    }
  }

  /* 가슴 보석 — 등급 표시 */
  const jewel = gemMesh(trim, Math.min(0.034, chestR * 0.32), Math.min(1, glow + 0.2));
  jewel.position.set(0, torsoH * 0.12, rTop * depthRatio * 1.02);
  torso.add(jewel);
  group.add(torso);

  /* 견갑 — 어깨 관절을 덮는 반구. 걷거나 칼을 들어도 어깨에 붙어 있습니다. */
  for (const side of [-1, 1] as const) {
    const bone = side < 0 ? "leftUpperArm" : "rightUpperArm";
    const joint = bonePos(fit, bone, { x: side * fit.shoulderHalfW, y: fit.shoulderY, z: 0 });
    const armR = Math.max(boneRadius(fit, bone, fit.shoulderHalfW * 0.34), (fit.rig?.cloth?.[bone]?.r ?? 0) * 0.92);
    const padR = Math.max(0.05, armR * (shape === "plate" ? 1.22 : 1.12));
    const pauldron = new THREE.Group();
    pauldron.name = "top-pauldron";
    pauldron.position.set(joint.x, joint.y + padR * 0.08, joint.z);
    pauldron.userData.bindBone = bone;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(padR, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      armorMaterial(base, glow * 0.5),
    );
    dome.rotation.z = -side * 0.3;
    dome.scale.set(1, 0.86, 1.04);
    pauldron.add(dome);
    const rim = band(padR * 0.9, Math.max(0.007, padR * 0.1), armorMaterial(trim, glow));
    rim.position.y = -padR * 0.2;
    pauldron.add(rim);
    group.add(pauldron);
  }

  /* 망토 — 등 뒤(-Z)에서 어깨→허리, 등 곡면을 따라 살짝 휘어 앞으로 튀지 않게 */
  if (shape === "cape" || shape === "plate") {
    const capeH = (fit.shoulderY - fit.hipY) * 1.5;
    const width = Math.max(0.14, chestR * 2.4);
    const capeGeo = new THREE.PlaneGeometry(width, capeH, 6, 8);
    const position = capeGeo.attributes.position as THREE.BufferAttribute;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const y = position.getY(index);
      const down = Math.max(0, (capeH / 2 - y) / capeH);
      const curve = (x / Math.max(0.001, width / 2)) ** 2;
      position.setX(index, x * (1 + down * 0.18));
      /* 등 곡선을 따라 가운데가 몸 쪽으로, 아래로 갈수록 살짝 떨어지게 */
      position.setZ(index, position.getZ(index) - curve * 0.05 - down * down * 0.08);
    }
    position.needsUpdate = true;
    capeGeo.computeVertexNormals();
    const cape = new THREE.Mesh(
      capeGeo,
      armorMaterial(new THREE.Color(base).multiplyScalar(0.62).getStyle(), glow * 0.35, {
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
      }),
    );
    cape.name = "dungeon-cape";
    cape.position.set(0, fit.shoulderY - capeH * 0.46, -(chestR * 0.92 + 0.02));
    cape.rotation.x = -0.08;
    cape.userData.bindBone = "chest";
    group.add(cape);
  }

  group.name = `dungeon-top:${look.baseId}:+${look.level}`;
  group.userData.slot = "top";
  group.userData.shape = shape;
  group.userData.level = look.level;
  group.userData.anchor = { minY: fit.waistY, maxY: fit.shoulderY, centerY: fit.chestY };
  group.userData.cape = (() => {
    const cape = group.children.find((child) => child.name === "dungeon-cape") as THREE.Mesh | undefined;
    if (!cape) return null;
    const material = cape.material as THREE.MeshLambertMaterial;
    return {
      color: `#${material.color.getHexString()}`,
      z: Number(cape.position.z.toFixed(3)),
      width: Number(((cape.geometry as THREE.PlaneGeometry).parameters.width ?? 0).toFixed(3)),
      height: Number(((cape.geometry as THREE.PlaneGeometry).parameters.height ?? 0).toFixed(3)),
    };
  })();
  return group;
}

/**
 * **하의** — 골반 띠 + 허벅지를 감싸는 테이퍼 각반 + 정강이 보호대 + 무릎 받침.
 *
 * 허벅지 각반은 `upperLeg`, 정강이·무릎은 `lowerLeg` 뼈에 붙어 **다리와 함께** 움직입니다
 * (예전에는 몸 좌표에 고정돼 걸을 때 다리가 보호대 밖으로 나왔습니다).
 */
export function buildBottomArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const shape = armorShapeOf(look.tier);
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  const pad = shapePadding(shape);
  const clothHips = fit.rig?.cloth?.hips;
  const hipR = Math.max(
    fit.hipHalfW * 1.15,
    boneRadius(fit, "hips", fit.hipHalfW * 1.3),
    Math.min(fit.height * 0.1, (clothHips?.r ?? 0) * 1.02),
  );
  const hipD = Math.max(
    fit.chestHalfD * 0.72,
    boneDepth(fit, "hips", fit.hipHalfW * 1.1),
    Math.min(fit.height * 0.09, (clothHips?.rz ?? 0) * 1.02),
  );

  /* 골반 띠 — 허리 아래를 한 바퀴 감습니다 */
  const pelvis = new THREE.Group();
  pelvis.name = "bottom-pelvis";
  pelvis.position.set(0, fit.hipY + 0.005, 0);
  pelvis.userData.bindBone = "hips";
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(hipR * pad, hipR * 1.02 * pad, 0.05, 18, 1, false),
    armorMaterial(base, glow * 0.5),
  );
  belt.scale.z = Math.min(1.3, Math.max(0.6, hipD / Math.max(0.02, hipR)));
  pelvis.add(belt);
  /* 얇은 테 두 줄 — 넓은 흰 띠는 '피부가 보이는 것'처럼 읽혀 색을 본 색으로 */
  for (const level of [0.024, -0.024]) {
    const line = band(hipR * 1.0 * pad, Math.max(0.005, hipR * 0.05), armorMaterial(trim, glow));
    line.position.y = level;
    line.scale.z = belt.scale.z;
    pelvis.add(line);
  }
  if (shape === "plate") {
    /* 판금 — 골반 아래로 짧게 떨어지는 각반(살짝 퍼지는 테이퍼) */
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(hipR * 1.0 * pad, hipR * 1.16 * pad, 0.13, 18, 1, true),
      armorMaterial(base, glow * 0.4, { side: THREE.DoubleSide }),
    );
    skirt.scale.z = belt.scale.z;
    skirt.position.y = -0.088;
    pelvis.add(skirt);
  }
  group.add(pelvis);

  for (const side of [-1, 1] as const) {
    const hipBone = side < 0 ? "leftUpperLeg" : "rightUpperLeg";
    const kneeBone = side < 0 ? "leftLowerLeg" : "rightLowerLeg";
    const footBone = side < 0 ? "leftFoot" : "rightFoot";
    const hipP = bonePos(fit, hipBone, { x: side * fit.hipHalfW, y: fit.hipY, z: 0 });
    const kneeP = bonePos(fit, kneeBone, { x: side * fit.hipHalfW, y: fit.kneeY, z: 0 });
    const ankleP = bonePos(fit, footBone, { x: side * fit.hipHalfW, y: fit.ankleY, z: 0 });
    const thighR = boneRadius(fit, hipBone, fit.hipHalfW * 0.9);
    const shinR = boneRadius(fit, kneeBone, fit.hipHalfW * 0.68);

    /* 허벅지 각반 — 골반 바로 아래 ~ 무릎 위 */
    const thighTop = hipP.clone().lerp(kneeP, 0.05);
    const thighBottom = hipP.clone().lerp(kneeP, 0.96);
    const thigh = sleeve(
      thighTop,
      thighBottom,
      thighR * 1.0 * pad,
      thighR * 1.08 * pad,
      armorMaterial(base, glow * 0.5),
    );
    thigh.name = `bottom-thigh:${side < 0 ? "l" : "r"}`;
    thigh.userData.bindBone = hipBone;
    const thighBand = band(thighR * 1.02 * pad, Math.max(0.006, thighR * 0.1), armorMaterial(trim, glow));
    thighBand.position.y = (thigh.userData.length as number) * -0.28;
    thigh.add(thighBand);
    /* 끝단 테두리 — 각반 아래로 피부가 드러나 '틈'으로 보이지 않게 */
    const thighLip = new THREE.Mesh(
      new THREE.CylinderGeometry(thighR * 0.99 * pad, thighR * 0.93 * pad, thighR * 0.28, 14, 1, false),
      armorMaterial(base, glow * 0.4),
    );
    thighLip.position.y = (thigh.userData.length as number) * -0.44;
    thigh.add(thighLip);
    group.add(thigh);

    if (shape !== "leather") {
      /* 정강이 보호대 — 무릎 아래 ~ 발목 위 */
      const shinTop = kneeP.clone().lerp(ankleP, 0.02);
      const shinBottom = kneeP.clone().lerp(ankleP, 1.0);
      const shin = sleeve(
        shinTop,
        shinBottom,
        shinR * 1.06 * pad,
        shinR * 1.0 * pad,
        armorMaterial(base, glow * 0.45),
      );
      shin.name = `bottom-shin:${side < 0 ? "l" : "r"}`;
      shin.userData.bindBone = kneeBone;
      const shinBand = band(shinR * 1.04 * pad, Math.max(0.005, shinR * 0.09), armorMaterial(trim, glow));
      shinBand.position.y = (shin.userData.length as number) * -0.3;
      shin.add(shinBand);
      group.add(shin);

      /* 무릎 받침 — 정강이 그룹 맨 위(무릎뼈 자리)에 작은 반구 */
      const knee = new THREE.Mesh(
        new THREE.SphereGeometry(shinR * 1.28 * pad, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.72),
        armorMaterial(base, glow * 0.45),
      );
      knee.name = `bottom-knee:${side < 0 ? "l" : "r"}`;
      knee.position.y = (shin.userData.length as number) / 2 - shinR * 0.05;
      knee.userData.bindBone = kneeBone;
      knee.userData.slot = "bottom";
      group.add(knee);
      const kneeRing = band(shinR * 1.2 * pad, Math.max(0.005, shinR * 0.08), armorMaterial(trim, glow));
      kneeRing.position.copy(knee.position);
      kneeRing.position.y -= shinR * 0.1;
      kneeRing.userData.bindBone = kneeBone;
      group.add(kneeRing);
    }
  }

  group.name = `dungeon-bottom:${look.baseId}:+${look.level}`;
  group.userData.slot = "bottom";
  group.userData.shape = shape;
  group.userData.level = look.level;
  group.userData.anchor = { minY: fit.kneeY, maxY: fit.hipY + 0.02, centerY: (fit.hipY + fit.kneeY) / 2 };
  return group;
}

/** **장갑(한 손)** — 손등 건틀릿 + 팔목 커프. VRM 은 손뼈에 직접, 인형은 잰 손 좌표에 붙입니다. */
export function buildGloveHand(look: GearLook, fit: BodyFit, side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  /* 손 실측 두께에 맞춰 — 큰 상자 대신 손을 감싸는 캡슐 */
  const handName = side < 0 ? "leftHand" : "rightHand";
  const sleeveName = side < 0 ? "leftLowerArm" : "rightLowerArm";
  const handR = Math.max(
    boneRadius(fit, handName, Math.max(0.03, fit.height * 0.031)),
    (fit.rig?.cloth?.[sleeveName]?.r ?? 0) * 0.72,
  );
  const size = Math.max(0.038, Math.min(0.072, Math.max(handR * 1.4, (fit.rig?.cloth?.[sleeveName]?.r ?? 0) * 0.78)));
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(size * 0.92, size * 1.1, 4, 10), armorMaterial(base, glow * 0.5));
  palm.rotation.x = Math.PI / 2;
  palm.scale.set(1.05, 1, 0.82);
  group.add(palm);
  /* 손등 판 — 몸 바깥쪽 */
  const back = new THREE.Mesh(new THREE.CapsuleGeometry(size * 0.5, size * 0.9, 4, 8), armorMaterial(trim, glow));
  back.position.set(side * size * 0.55, size * 0.2, size * 0.1);
  back.rotation.x = Math.PI / 2;
  group.add(back);
  /* 팔목 커프 — 손목 쪽(원기둥) */
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.86, size * 0.94, size * 0.9, 12), armorMaterial(base, glow * 0.4));
  cuff.position.y = size * 1.25;
  group.add(cuff);
  const cuffRing = band(size * 0.88, Math.max(0.005, size * 0.1), armorMaterial(trim, glow));
  cuffRing.position.y = size * 1.6;
  group.add(cuffRing);
  /* 손가락 마디 — 건틀릿 느낌 */
  for (let finger = 0; finger < 3; finger += 1) {
    const knuckle = new THREE.Mesh(
      new THREE.CapsuleGeometry(size * 0.22, size * 0.3, 3, 6),
      armorMaterial(trim, glow * 0.5),
    );
    knuckle.position.set((finger - 1) * size * 0.42, -size * 0.1, size * 0.8);
    knuckle.rotation.x = Math.PI / 2;
    group.add(knuckle);
  }
  group.name = `dungeon-glove:${look.baseId}:+${look.level}:${side > 0 ? "r" : "l"}`;
  group.userData.slot = "gloves";
  group.userData.level = look.level;
  return group;
}

/** **장갑** — 양손 건틀릿(손 위치는 실제 손뼈에서 잰 값) + 팔목 커프(아래팔 뼈에 붙임) */
export function buildGlovesArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const trim = look.glow;
  for (const side of [-1, 1] as const) {
    const hand = side < 0 ? fit.handL : fit.handR;
    const glove = buildGloveHand(look, fit, side);
    glove.position.set(hand.x, hand.y, hand.z);
    glove.userData.bindBone = side < 0 ? "leftHand" : "rightHand";
    group.add(glove);

    /* 팔목 커프 — 손목 위(아래팔 끝)에 붙어 손목과 함께 움직입니다 */
    const fore = bonePos(fit, side < 0 ? "leftLowerArm" : "rightLowerArm", {
      x: hand.x * 1.05,
      y: hand.y + Math.max(0.04, fit.height * 0.04),
      z: hand.z,
    });
    const wristR = boneRadius(fit, side < 0 ? "leftLowerArm" : "rightLowerArm", Math.max(0.03, fit.height * 0.03));
    const cuff = sleeve(
      fore,
      new THREE.Vector3(hand.x, hand.y, hand.z),
      wristR * 1.16,
      wristR * 1.05,
      armorMaterial(trim, glow * 0.6),
      12,
    );
    cuff.name = `dungeon-wrist:${side < 0 ? "l" : "r"}`;
    cuff.userData.bindBone = side < 0 ? "leftLowerArm" : "rightLowerArm";
    group.add(cuff);
  }
  group.name = `dungeon-gloves:${look.baseId}:+${look.level}`;
  group.userData.slot = "gloves";
  group.userData.level = look.level;
  group.userData.anchor = {
    minY: Math.min(fit.handL.y, fit.handR.y) - 0.05,
    maxY: Math.max(fit.handL.y, fit.handR.y) + 0.06,
    centerY: (fit.handL.y + fit.handR.y) / 2,
  };
  return group;
}

/**
 * **신발** — 발을 감싸는 둥근 부츠(발 뼈) + 발목 커프·발끝 캡.
 *
 * 각진 상자 대신 발 길이·높이를 실측해 **캡슐**로 감싸므로, 걸을 때 발이 갑옷 밖으로
 * 삐져나오지 않습니다(발 뼈에 붙어 함께 돕니다).
 */
export function buildShoesArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  const pad = shapePadding(armorShapeOf(look.tier));

  for (const side of [-1, 1] as const) {
    const footBone = side < 0 ? "leftFoot" : "rightFoot";
    const toeBone = side < 0 ? "leftToes" : "rightToes";
    const shinBone = side < 0 ? "leftLowerLeg" : "rightLowerLeg";
    const foot = bonePos(fit, footBone, { x: side * fit.hipHalfW, y: fit.ankleY, z: fit.footZ });
    const toe = bonePos(fit, toeBone, { x: foot.x, y: fit.ankleY * 0.45, z: fit.footZ + 0.1 });
    const footM = fit.rig?.radius?.[footBone];
    const footW = Math.max(0.052, (footM?.rx ?? fit.hipHalfW * 0.62) * 1.25);
    const footH = Math.max(0.048, (footM?.r ?? fit.height * 0.042) * 1.15);
    const forward = toe.clone().sub(foot);
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, 1);
    /* 발뼈→발끝뼈 거리의 1.55배 — 발 전체를 덮되 신발이 길쭉해지지 않게 */
    const length = Math.min(0.22, Math.max(0.11, forward.length() * 1.55));
    forward.normalize();

    /* 발 — 캡슐을 앞쪽으로 눕혀 발등을 덮습니다(발 뼈에 붙임) */
    const boot = new THREE.Group();
    boot.name = `boot:${side < 0 ? "l" : "r"}`;
    boot.position.set(foot.x, 0, foot.z);
    boot.userData.bindBone = footBone;
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(footH * 0.62 * pad, Math.max(0.02, length - footH * 1.1), 6, 12),
      armorMaterial(base, glow * 0.45),
    );
    body.rotation.x = Math.PI / 2;
    body.position.set(0, footH * 0.62, length * 0.22);
    body.scale.set(1, 1, 0.92);
    boot.add(body);
    /* 발끝 캡 */
    const toeCap = new THREE.Mesh(
      new THREE.SphereGeometry(footH * 0.6 * pad, 12, 8),
      armorMaterial(trim, glow),
    );
    toeCap.position.set(0, footH * 0.6, length * 0.45);
    toeCap.scale.set(1, 0.9, 1.15);
    boot.add(toeCap);
    /* 뒤꿈치 */
    const heel = new THREE.Mesh(new THREE.SphereGeometry(footH * 0.58 * pad, 10, 8), armorMaterial(base, glow * 0.4));
    heel.position.set(0, footH * 0.56, -length * 0.06);
    heel.scale.set(0.95, 0.95, 0.8);
    boot.add(heel);
    /* 발등 띠 */
    const strap = band(footH * 0.66 * pad, Math.max(0.005, footH * 0.09), armorMaterial(trim, glow * 0.8));
    strap.position.set(0, footH * 0.72, length * 0.08);
    strap.rotation.x = Math.PI / 2.6;
    boot.add(strap);
    group.add(boot);

    /* 발목 커프 — 정강이 끝(아래 다리 뼈)에 붙어 발목을 감쌉니다 */
    const shinEnd = bonePos(fit, shinBone, { x: foot.x, y: fit.ankleY + 0.08, z: foot.z });
    const ankle = new THREE.Group();
    ankle.name = `boot-ankle:${side < 0 ? "l" : "r"}`;
    ankle.position.copy(shinEnd).lerp(foot, 0.35);
    ankle.userData.bindBone = shinBone;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(footW * 0.9, footW * 1.02, 0.105, 14, 1, false),
      armorMaterial(base, glow * 0.35),
    );
    collar.scale.z = 1.1;
    ankle.add(collar);
    const cuffRing = band(footW * 0.9, Math.max(0.005, footW * 0.1), armorMaterial(trim, glow));
    cuffRing.position.y = 0.045;
    ankle.add(cuffRing);
    group.add(ankle);

    /* 정강이 앞판 대신 — 발목 위 얇은 보호 띠(둥글게) */
    const greave = new THREE.Group();
    greave.name = `boot-greave:${side < 0 ? "l" : "r"}`;
    greave.position.copy(shinEnd).lerp(foot, 0.05);
    greave.userData.bindBone = shinBone;
    const shinR = boneRadius(fit, shinBone, footW * 0.55);
    const shinBand = band(shinR * 1.1 * pad, Math.max(0.006, shinR * 0.12), armorMaterial(trim, glow * 0.7));
    greave.add(shinBand);
    group.add(greave);
  }

  group.name = `dungeon-shoes:${look.baseId}:+${look.level}`;
  group.userData.slot = "shoes";
  group.userData.level = look.level;
  group.userData.anchor = { minY: 0, maxY: Math.max(fit.ankleY + 0.16, fit.height * 0.14), centerY: fit.ankleY };
  return group;
}

/** 4부위를 한 번에 — 화면이 부위별로 붙이고 뗍니다 */
export function buildBodyParts(
  slot: Exclude<GearSlot, "weapon" | "ring" | "bracelet" | "necklace" | "earring">,
  look: GearLook,
  fit: BodyFit,
): THREE.Group {
  if (slot === "top") return buildTopArmor(look, fit);
  if (slot === "bottom") return buildBottomArmor(look, fit);
  if (slot === "gloves") return buildGlovesArmor(look, fit);
  return buildShoesArmor(look, fit);
}

/** 예전 이름(상의 하나) — v3.13.0 검사·미리보기와의 호환용. */
export function buildDungeonArmor(look: GearLook): THREE.Group {
  return buildTopArmor(look, DOLL_FIT);
}

/* ------------------------------------------------------------------ *\
 * 🧍 v3.16.1 — 파츠를 **뼈에 붙입니다**
\* ------------------------------------------------------------------ */

/** 붙일 뼈를 찾는 함수 — 화면이 VRM 뼈(또는 인형 팔·다리)를 넘깁니다. */
export type BoneLookup = (name: string) => THREE.Object3D | null;

/** 파츠 묶음에 적어 두는 붙임 정보 */
export interface BoneBind {
  bone: THREE.Object3D;
  /** 붙인 순간의 뼈 행렬(몸 좌표 기준)의 역행렬 */
  inverse: THREE.Matrix4;
  /** 붙인 순간의 파츠 로컬 행렬 */
  rest: THREE.Matrix4;
}

/**
 * 파츠 그룹의 모든 자식(묶음)을 `userData.bindBone` 이름의 뼈에 붙입니다.
 *
 * 계산 — 붙인 순간의 뼈 행렬 `B0 = root⁻¹ · bone` 를 저장해 두고, 매 프레임
 * `파츠 = (root⁻¹ · bone) · B0⁻¹ · rest` 로 다시 계산합니다. 그래서 뼈가 어떤 축으로
 * 돌아도(어깨를 들거나 무릎을 굽혀도) 파츠가 **몸의 일부처럼** 따라갑니다.
 *
 * @returns 붙인 묶음 수(검사·디버그용)
 */
export function bindGearToBones(group: THREE.Object3D, boneOf: BoneLookup, root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  let bound = 0;
  group.traverse((child) => {
    const name = child.userData?.bindBone as string | undefined;
    if (!name || child.userData.boneBind) return;
    const bone = boneOf(name);
    if (!bone) return;
    bone.updateWorldMatrix(true, false);
    const at = new THREE.Matrix4().copy(rootInv).multiply(bone.matrixWorld);
    child.userData.boneBind = {
      bone,
      inverse: at.clone().invert(),
      rest: child.matrix.clone(),
    } satisfies BoneBind;
    /* 매 프레임 직접 행렬을 넣으므로 자동 갱신을 끕니다. */
    child.matrixAutoUpdate = false;
    bound += 1;
  });
  return bound;
}

/**
 * 붙인 파츠를 지금 뼈 자세에 맞춰 다시 놓습니다 — **VRM `update()` 뒤에** 부르세요.
 * (뼈 행렬이 갱신된 뒤에 계산해야 한 프레임도 어긋나지 않습니다.)
 */
export function syncGearBones(group: THREE.Object3D, root: THREE.Object3D): void {
  const bind = findBinds(group);
  if (!bind.length) return;
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const now = new THREE.Matrix4();
  for (const child of bind) {
    const info = child.userData.boneBind as BoneBind;
    now.copy(rootInv).multiply(info.bone.matrixWorld).multiply(info.inverse).multiply(info.rest);
    child.matrix.copy(now);
    child.matrixWorldNeedsUpdate = true;
  }
}

/** 붙인 묶음만 모읍니다(매 프레임 전체 순회를 줄이려고 한 번만 찾습니다). */
function findBinds(group: THREE.Object3D): THREE.Object3D[] {
  const cached = group.userData.boundChildren as THREE.Object3D[] | undefined;
  if (cached && cached.length) {
    /* 붙인 오브젝트가 화면에서 떨어졌으면 다시 찾습니다. */
    if (cached.every((child) => child.userData.boneBind)) return cached;
  }
  const list: THREE.Object3D[] = [];
  group.traverse((child) => {
    if (child.userData?.boneBind) list.push(child);
  });
  group.userData.boundChildren = list;
  return list;
}

/** 붙인 뼈 이름 목록 — 실기 검사(E2E)가 "무릎 보호대가 다리 뼈에 붙었나"를 확인합니다. */
export function boundBoneNames(group: THREE.Object3D): string[] {
  const names: string[] = [];
  group.traverse((child) => {
    if (child.userData?.boneBind) names.push(String(child.userData.bindBone ?? ""));
  });
  return names;
}

/**
 * 🧍 v3.16.1 — 아바타가 **입고 있는 옷(3D 의상)** 의 바깥 크기를 잽니다.
 *
 * `taerinVrmGarment` 가 만든 조각은 이름이 `garment:top-upper`·`garment:skirt` 처럼 정해져 있습니다.
 * 흉갑·골반 띠는 이 옷 **바깥**을 덮어야 눈에 보이므로(안쪽이면 옷이 갑옷을 가립니다),
 * 조각들의 실제 경계를 재어 `cloth` 로 넘깁니다.
 */
export function measureClothFit(avatarRoot: THREE.Object3D | null, root: THREE.Object3D): Record<string, LimbMeasure> {
  const out: Record<string, LimbMeasure> = {};
  if (!avatarRoot) return out;
  const cached = avatarRoot.userData.clothFit as Record<string, LimbMeasure> | undefined;
  if (cached && Object.keys(cached).length) return cached;
  try {
    avatarRoot.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const groups: Record<string, { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number }> = {};
    const box = new THREE.Box3();
    const corner = new THREE.Vector3();
    avatarRoot.traverse((node) => {
      const name = String(node.name ?? "");
      if (!name.startsWith("garment:")) return;
      const key = /skirt|waist|hip/.test(name) ? "hips" : /top|yoke|collar|hood/.test(name) ? "chest" : "";
      if (!key) return;
      const mesh = node as THREE.Mesh;
      if (!mesh.geometry || !(mesh as THREE.Mesh).isMesh) return;
      try {
        box.setFromObject(mesh);
      } catch {
        return;
      }
      if (box.isEmpty()) return;
      const bucket = (groups[key] ??= { minX: 9, maxX: -9, minZ: 9, maxZ: -9, minY: 9, maxY: -9 });
      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) {
            corner.set(x, y, z).applyMatrix4(rootInv);
            bucket.minX = Math.min(bucket.minX, corner.x);
            bucket.maxX = Math.max(bucket.maxX, corner.x);
            bucket.minZ = Math.min(bucket.minZ, corner.z);
            bucket.maxZ = Math.max(bucket.maxZ, corner.z);
            bucket.minY = Math.min(bucket.minY, corner.y);
            bucket.maxY = Math.max(bucket.maxY, corner.y);
          }
        }
      }
    });
    for (const [key, bucket] of Object.entries(groups)) {
      if (bucket.maxX < bucket.minX) continue;
      const rx = Math.max(Math.abs(bucket.minX), Math.abs(bucket.maxX));
      const rz = Math.max(Math.abs(bucket.minZ), Math.abs(bucket.maxZ));
      out[key] = {
        r: Number(Math.max(rx, rz).toFixed(4)),
        rx: Number(rx.toFixed(4)),
        rz: Number(rz.toFixed(4)),
        length: Number((bucket.maxY - bucket.minY).toFixed(4)),
      };
    }
    avatarRoot.userData.clothFit = out;
  } catch {
    /* 옷 조각을 못 읽어도 비율 값으로 그립니다 */
  }
  return out;
}

/**
 * 🧍 VRM 스킨 정점에서 **팔다리 두께를 실측**합니다.
 *
 * 뼈마다 그 뼈가 지배하는 정점(스킨 가중치 최대)을 모아, 뼈 축에서 가장 먼 거리를 잽니다.
 * 이 값으로 원기둥 반지름을 잡으면 "박스 씌운" 갑옷이 아니라 **몸에 붙는** 갑옷이 됩니다.
 * 한 번 잰 값은 `avatarRoot.userData.limbRadii` 에 남겨 다시 재지 않습니다.
 */
export function measureLimbRadii(
  avatarRoot: THREE.Object3D | null,
  boneOf: BoneLookup,
  root: THREE.Object3D,
): Record<string, LimbMeasure> {
  if (!avatarRoot) return {};
  const cached = avatarRoot.userData.limbRadii as Record<string, LimbMeasure> | undefined;
  if (cached && Object.keys(cached).length) return cached;
  const pairs: [string, string][] = [
    ["hips", "spine"],
    ["spine", "chest"],
    ["chest", "neck"],
    ["leftUpperArm", "leftLowerArm"],
    ["rightUpperArm", "rightLowerArm"],
    ["leftLowerArm", "leftHand"],
    ["rightLowerArm", "rightHand"],
    ["leftHand", "leftLowerArm"],
    ["rightHand", "rightLowerArm"],
    ["leftUpperLeg", "leftLowerLeg"],
    ["rightUpperLeg", "rightLowerLeg"],
    ["leftLowerLeg", "leftFoot"],
    ["rightLowerLeg", "rightFoot"],
    ["leftFoot", "leftToes"],
    ["rightFoot", "rightToes"],
  ];
  const result: Record<string, LimbMeasure> = {};
  try {
    avatarRoot.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const meshes: THREE.SkinnedMesh[] = [];
    avatarRoot.traverse((node) => {
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(node as THREE.SkinnedMesh);
    });
    if (!meshes.length) return result;
    /* 정점마다 지배 뼈를 한 번만 계산해 둡니다(뼈 15개 × 정점 수 반복을 줄임). */
    const dominant: { mesh: THREE.SkinnedMesh; index: Int32Array }[] = [];
    for (const mesh of meshes) {
      const geo = mesh.geometry;
      const skinIndex = geo.getAttribute("skinIndex");
      const skinWeight = geo.getAttribute("skinWeight");
      if (!skinIndex || !skinWeight) continue;
      const total = geo.getAttribute("position")?.count ?? 0;
      const table = new Int32Array(total);
      for (let i = 0; i < total; i += 1) {
        let best = 0;
        let bestIndex = -1;
        for (let k = 0; k < 4; k += 1) {
          const w = skinWeight.getComponent(i, k);
          if (w > best) {
            best = w;
            bestIndex = skinIndex.getComponent(i, k);
          }
        }
        table[i] = bestIndex;
      }
      dominant.push({ mesh, index: table });
    }
    const point = new THREE.Vector3();
    for (const [name, childName] of pairs) {
      const bone = boneOf(name);
      const child = boneOf(childName);
      if (!bone || !child) continue;
      const p0 = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(rootInv);
      const p1 = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld).applyMatrix4(rootInv);
      const axis = p1.clone().sub(p0);
      const length = axis.length();
      if (length < 1e-4) continue;
      axis.normalize();
      const radii: number[] = [];
      let maxX = 0;
      let maxZ = 0;
      for (const entry of dominant) {
        const skeleton = entry.mesh.skeleton;
        if (!skeleton) continue;
        const boneIndex = skeleton.bones.indexOf(bone as THREE.Bone);
        if (boneIndex < 0) continue;
        const position = entry.mesh.geometry.getAttribute("position");
        if (!position) continue;
        for (let i = 0; i < entry.index.length; i += 1) {
          if (entry.index[i] !== boneIndex) continue;
          point.fromBufferAttribute(position, i);
          entry.mesh.applyBoneTransform(i, point);
          point.applyMatrix4(entry.mesh.matrixWorld).applyMatrix4(rootInv);
          const rel = point.clone().sub(p0);
          const along = rel.dot(axis);
          if (along < length * 0.12 || along > length * 0.88) continue;
          const radial = rel.sub(axis.clone().multiplyScalar(along));
          radii.push(Math.hypot(radial.x, radial.y, radial.z));
          maxX = Math.max(maxX, Math.abs(radial.x));
          maxZ = Math.max(maxZ, Math.abs(radial.z));
        }
      }
      if (!radii.length) continue;
      radii.sort((a, b) => a - b);
      /* 75% 지점 — 옷자락·머리카락 같은 튀는 정점에 갑옷이 커지지 않게 */
      const pick = radii[Math.min(radii.length - 1, Math.floor(radii.length * 0.75))];
      result[name] = {
        r: Number(pick.toFixed(4)),
        rx: Number(maxX.toFixed(4)),
        rz: Number(maxZ.toFixed(4)),
        length: Number(length.toFixed(4)),
      };
    }
    avatarRoot.userData.limbRadii = result;
  } catch {
    /* 측정 실패 — 비율 값(DOLL_FIT)으로 그려도 갑옷은 붙습니다. */
  }
  return result;
}

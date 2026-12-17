/**
 * 🧍 태린이 마을 — VRoid `.vrm` 고퀄 3D 아바타 (v3.7.0 · v3.9.0 대개편).
 *
 * 태린이 직접 만든 여자·남자 VRM(`public/avatars/taerin-girl.vrm`·`taerin-boy.vrm`)을
 * Three.js 씬에 비동기로 불러옵니다.
 *
 * - `@pixiv/three-vrm` 없이 **VRM 0.x 사람 뼈(humanBones)** 를 직접 읽어 움직입니다
 *   (three r171 과 라이브러리 버전 충돌이 없고, 번들도 가볍습니다).
 * - 걷기·앉기·눕기·포옹·도구를 **뼈 회전**으로 연결합니다.
 *
 * ## 🐞 v3.9.0 — 2026-12-14 사용자 제보 3건 수정
 * 1. **발이 길(바닥) 밑으로 묻히던 문제**
 *    모델의 크기를 키에 맞춘 **뒤** 스킨이 적용된 실제 경계(`SkinnedMesh.computeBoundingBox`)를
 *    다시 재서, 발바닥(`box.min.y`)이 정확히 인형의 `y = 0` 에 닿게 맞춥니다.
 *    (예전에는 배율 1 기준 상자에 배율을 곱해, 모델에 이미 들어 있던 배율만큼 어긋났습니다.)
 *    바닥 높이(돌길 0.12 · 차도 0.18 · 잔디 0.02)는 씬이 `배치` 하고, 여기서는 발밑만 0 으로 맞춥니다.
 * 2. **칼을 역수로 쥐던 문제** — VRM 손 뼈의 축은 로폴리 인형 손과 다릅니다. 각도를 추측하지 않고
 *    **손 뼈의 월드 회전**을 읽어, 칼날(로컬 +Y)이 위·앞을 향하도록 `aimInHand()` 로 맞춥니다.
 * 3. **구형 인형이 잠깐 보였다 VRM 으로 바뀌던 문제** — 12~14MB 파일을 화면마다 새로 받지 않고
 *    **한 번 받은 템플릿을 복제(`SkeletonUtils.clone`)** 해 바로 세웁니다. 앱 진입 때 `preloadVrm()` 으로
 *    미리 받아 두면 입장 첫 프레임부터 VRM 이 서고, 인형은 **로드가 실패했을 때만** 보입니다.
 *    (그림자·이름표는 그대로 — 몸만 감춥니다.)
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { REST_VALUES, type PoseValues } from "./taerinPoses";
import type { AvatarParts } from "./taerinAvatar";
import { armRaiseDegrees } from "./taerinSwing";
import { VRM_BONE_SIGN, gaitBones, gaitPose, idlePose, type GaitPose } from "./taerinGait";
import {
  applyVrmLook,
  onVrmLookChange,
  readVrmLookState,
  storedLookParts,
  type VrmLookMaterial,
  type VrmLookState,
} from "./taerinVrmLook";

/* 🧍 v3.8.1 — 12~14MB `.vrm` 을 화면을 옮길 때마다 네트워크에서 다시 받지 않습니다.
   (아바타 창 ↔ 무기 탭 ↔ 마을을 오가도 같은 파일은 한 번만 받고, 파싱·복제만 새로 합니다.) */
THREE.Cache.enabled = true;

export type VrmGender = "girl" | "boy";

export const VRM_URLS: Record<VrmGender, string> = {
  // Vite base 가 "./" 이라 문서 기준 상대 경로로 불러옵니다.
  girl: "avatars/taerin-girl.vrm",
  boy: "avatars/taerin-boy.vrm",
};

/** 발바닥이 바닥면과 딱 붙어 z-파이팅(반짝임)이 생기지 않을 만큼만 띄웁니다(m). */
export const VRM_FOOT_CLEARANCE = 0.004;

export interface VrmAvatar {
  root: THREE.Group;
  /** 🎨 v3.9.1 — 안쪽 모델 그룹(회전 π). 꾸미기 홀더를 모델 축으로 맞추는 데 씁니다. */
  model: THREE.Object3D;
  /** 🎨 v3.9.1 — 이 인스턴스가 복제해 들고 있는 재질들(이름으로 머리·상의·하의·신발을 찾습니다) */
  materials: VrmLookMaterial[];
  /** 🎨 v3.9.1 — 머리색·옷·소품·날개·손 소품을 실제로 입힙니다. */
  applyLook: (parts: AvatarParts) => VrmLookState;
  /** 지금 입힌 상태(검사용) */
  look: () => VrmLookState | null;
  /** 모델 키를 마을 인형(≈1.55m)에 맞춘 배율 */
  scale: number;
  /** 뼈 이름 → Object3D */
  bones: Record<string, THREE.Object3D | undefined>;
  /** 오른손 — 무기·도구를 쥐게 합니다 */
  rightHand: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  /** 발 경계 — 검사(발이 바닥에 닿는지)에 씁니다 */
  foot: () => { minY: number; leftFootY: number | null; rightFootY: number | null; height: number };
  /** 🞞 v3.9.0 — 모델이 보는 방향(발목→발끝, 월드 XZ 단위벡터). 인형 이동 방향과 같아야 정상 */
  facing: () => { x: number; z: number } | null;
  /** 🞞 v3.9.1 — 두 손의 월드 좌표(걷기 때 양팔이 앞뒤로 교차하는지 검사) */
  hands: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  /**
   * ⚔️ v3.9.3 — 지금 두 팔이 몸 앞(+)/뒤(-)로 **몇 도** 올라가 있는지.
   * 검사(E2E)가 휘두르기 때 `rightUpperArm` 이 +65° → -35° 로 움직이는지 재는 데 씁니다.
   */
  armRaise: () => { left: number; right: number } | null;
  /** 디스포즈 */
  dispose: () => void;
  /** 매 프레임 — 걷기·자세 */
  update: (input: VrmAnimInput) => void;
  /** 🚶 v3.16.1 — 지금 걷기 자세(무릎·팔꿈치 굽힘·골반) — 실기 검사에서 숫자로 확인합니다 */
  gait: () => GaitPose & { weight: number; phase: number; run?: number };
}

export interface VrmAnimInput {
  /** 팔·다리 흔들기(-1~1) */
  swing: number;
  /** 걷는 중인지 */
  walking: boolean;
  /**
   * 🚶 v3.16.1 — 다리 위상(라디안). 화면이 **이동 거리로 쌓은** 값을 넘깁니다.
   * 넘기지 않으면 리그가 스스로 조금씩 쌓아(다른 화면 호환) 걷습니다.
   */
  walkPhase?: number;
  /** 🚶 v3.16.1 — 걷기 세기 0~1 (화면이 이미 부드럽게 만든 값). 없으면 1 */
  walkWeight?: number;
  /** 🏃 v3.17.0 — 달리기 혼합값 0(걷기)~1(달리기). 없으면 걷기 */
  run?: number;
  /** 서 있는 시간(초) */
  idle: number;
  /** 자세 값(서기 = 0) */
  pose: PoseValues;
  /** 자세 보간 0~1 */
  poseWeight: number;
  /** 🎣 낚싯대를 든 자세 — raise 0~1(팔을 앞으로), reel(릴 감는 흔들림), left(반대팔) */
  rod?: { raise: number; reel?: number; left?: number };
  /**
   * ⚔️ v3.9.1 — 한 번의 몸동작(사냥터 휘두르기·내려찍기·낚시 당기기).
   * 각도는 **몸의 좌우축 기준**(+ 앞으로 들기)입니다 — 팔을 내린 뒤에도 실제로 앞뒤로 움직입니다.
   */
  action?: {
    /** 오른팔(도구를 든 팔) — + 앞으로 들기, - 뒤로 */
    armX?: number;
    /** 오른팔을 몸 밖으로 벌리기 */
    armZ?: number;
    /** ⚔️ v3.9.3 — 오른팔꿈치 굽힘(라디안, + 굽힘) — 내려칠 때 펴집니다 */
    elbow?: number;
    /** ⚔️ v3.9.3 — 오른어깨를 함께 올리기(라디안) */
    shoulder?: number;
    /** 왼팔 */
    leftArm?: number;
    /** ⚔️ v3.9.7 — 검을 쥔 손목 돌림(라디안) — 칼날이 호를 따라 넘어갑니다 */
    wrist?: number;
    /** 몸통 앞으로 숙이기 */
    bodyPitch?: number;
    /** 몸통 돌리기 */
    bodyYaw?: number;
    /** 🆕 v3.17.0 — 무릎 굽힘(라디안, 사람 기준 + = 굽힘) — 내려찍을 때 무게를 받습니다 */
    knee?: number;
    /** 🆕 v3.17.0 — 골반이 내려앉는 높이(미터) */
    crouch?: number;
    /** 🆕 v3.17.0 — 몸이 앞으로 실리는 거리(미터) */
    lunge?: number;
  };
}

const BONE_ALIASES: Record<string, string> = {
  hips: "hips",
  spine: "spine",
  chest: "chest",
  upperChest: "upperChest",
  neck: "neck",
  head: "head",
  /* 🆕 v3.10.0 — 눈 뼈: 안경·마스크를 **눈높이 실측**으로 붙이는 데 씁니다(제보 `6831`). */
  leftEye: "leftEye",
  rightEye: "rightEye",
  leftShoulder: "leftShoulder",
  leftUpperArm: "leftUpperArm",
  leftLowerArm: "leftLowerArm",
  leftHand: "leftHand",
  rightShoulder: "rightShoulder",
  rightUpperArm: "rightUpperArm",
  rightLowerArm: "rightLowerArm",
  rightHand: "rightHand",
  leftUpperLeg: "leftUpperLeg",
  leftLowerLeg: "leftLowerLeg",
  leftFoot: "leftFoot",
  /** 🞞 v3.9.0 — 발끝 뼈: 발목→발끝 방향이 곷 모델이 보는 **정면**입니다(검사에 씁니다) */
  leftToes: "leftToes",
  rightUpperLeg: "rightUpperLeg",
  rightLowerLeg: "rightLowerLeg",
  rightFoot: "rightFoot",
  rightToes: "rightToes",
};

/**
 * T포즈로 뻗은 팔(어깨→팔꿈치 방향)을 몸 옆으로 내린 방향으로 돌리는 회전.
 *
 * 2026-12-13 사용자 지적: "왜 양팔을 벌리고 있느냐(T포즈), 자연스럽게 팔을 내려야지."
 * VRM 0.x 모델은 팔을 수평으로 뻗은 T포즈로 저장돼 있어, 기본 회전만으로는 팔이
 * 위로 치솟은 채 서 있습니다. 모델마다 좌표계 부호가 달라 추측하지 않고,
 * **실제 뼈 위치에서 읽은 방향**을 아래(살짝 바깥)로 돌립니다.
 *
 * @param restDir 어깨 → 팔꿈치 방향(모델 월드 좌표, 정규화 전)
 * @param outward 몸에서 바깥으로 벌어지는 정도(0.26 ≈ 15도) — 너무 0 이면 팔이 몸을 뚫습니다
 */
export function armDownRotation(restDir: THREE.Vector3, outward = 0.26): THREE.Quaternion | null {
  const from = restDir.clone();
  if (from.lengthSq() < 1e-8) return null;
  from.normalize();
  // 어깨에서 본 바깥쪽 — 왼팔은 +X, 오른팔은 -X (모델마다 뒤집혀 있어도 이 부호를 따라갑니다)
  const sideSign = from.x >= 0 ? 1 : -1;
  const target = new THREE.Vector3(sideSign * Math.abs(outward), -1, 0).normalize();
  return new THREE.Quaternion().setFromUnitVectors(from, target);
}

/* ---------------- 🞞 v3.9.1 — 걷기 때 양팔 각도 ---------------- */

/**
 * 걷기 때 두 팔의 각도(**몸의 좌우축 기준**, + 앞 · 0 옆 · - 뒤).
 *
 * 왼다리가 앞으로 나가면 **오른팔이 앞**, 왼팔은 뒤로 갑니다(사람이 걷는 방식).
 * `update()` 는 이 값을 어깨 뼈에 **월드 좌우축 회전**으로 겁니다 —
 * 로컬 X축은 팔을 내린 뒤 팔을 따라 늘어선 축(비틀림)이라 예전에는 팔이 안 흔들렸습니다.
 */
export function armSwingAngles(swing: number): { left: number; right: number } {
  return { left: -swing * 0.5, right: swing * 0.5 };
}

/** 몸의 좌우축으로 `angle` 만큼 도는 회전(검사·재사용용) */
export function lateralRotation(angle: number, axis: THREE.Vector3 = new THREE.Vector3(1, 0, 0)): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(axis, angle);
}

/* ---------------- 🐞 v3.9.0 — 손에 쥔 물건을 정방향으로 ---------------- */

const Y_UP = new THREE.Vector3(0, 1, 0);

/**
 * 손에 쥔 물건(칼·낚싯대)을 **월드 기준 정방향**으로 돌려 줍니다.
 *
 * 로폴리 인형의 손(`figure.arms[1]`)은 모델을 만들 때 정한 축이라 `rotation.x = 1.42` 같은
 * 고정 각도가 통했지만, VRM 손 뼈는 모델마다 축이 다릅니다(그래서 칼이 등 뒤로 돌아갔습니다).
 * 그래서 각도를 추측하지 않고:
 *  1) 손 뼈의 **월드 회전**을 읽고,
 *  2) 물건의 로컬 +Y(칼날·낚싯대)가 월드 `aim` 을 향하는 회전을 만든 뒤,
 *  3) 손 뼈 기준 **로컬 회전**으로 바꿔 답니다. (`local = handWorld⁻¹ * target`)
 *
 * @param object 손에 붙은 물건(로컬 +Y 가 칼날·막대 방향)
 * @param hand   쥐고 있는 손 뼈
 * @param aim    칼날이 향할 **월드** 방향(정규화 전) — 보통 위 + 살짝 앞
 */
export function aimInHand(object: THREE.Object3D, hand: THREE.Object3D, aim: THREE.Vector3): void {
  hand.updateWorldMatrix(true, false);
  const handWorld = new THREE.Quaternion();
  hand.getWorldQuaternion(handWorld);
  const direction = aim.clone();
  if (direction.lengthSq() < 1e-8) direction.copy(Y_UP);
  const target = new THREE.Quaternion().setFromUnitVectors(Y_UP, direction.normalize());
  // handWorld * local = target  →  local = handWorld⁻¹ * target
  object.quaternion.copy(handWorld.invert().multiply(target));
}

/* ---------------- 모델 경계 재기(발바닥·키) ---------------- */

/**
 * 지금 **자세(스킨)** 그대로의 경계 상자.
 * VRM 은 `SkinnedMesh` 라 기하학 상자만 보면 발끝이 실제와 다릅니다.
 * `computeBoundingBox()` 가 뼈 변형을 반영하므로 그것을 씁니다.
 */
export function measureSkinnedBounds(object: THREE.Object3D): THREE.Box3 {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const piece = new THREE.Box3();
  object.traverse((node) => {
    const mesh = node as THREE.Mesh & {
      isSkinnedMesh?: boolean;
      computeBoundingBox?: () => void;
      boundingBox?: THREE.Box3 | null;
    };
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh && typeof mesh.computeBoundingBox === "function") {
      mesh.computeBoundingBox();
      const bounds = mesh.boundingBox ?? null;
      if (!bounds) return;
      piece.copy(bounds).applyMatrix4(mesh.matrixWorld);
    } else {
      const geometry = mesh.geometry;
      if (!geometry) return;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (!geometry.boundingBox) return;
      piece.copy(geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    }
    box.union(piece);
  });
  return box;
}

/* ---------------- 템플릿(한 번만 받고 복제) ---------------- */

interface VrmTemplate {
  /** 복제 원본 — 절대 씬에 붙이지 않습니다. */
  scene: THREE.Object3D;
  /** humanBone 키 → 원본 그래프의 자식 인덱스 경로(이름이 바뀌어도 찾을 수 있게) */
  bonePaths: Record<string, number[]>;
}

const templates = new Map<VrmGender, Promise<VrmTemplate>>();

function childPath(root: THREE.Object3D, target: THREE.Object3D): number[] | null {
  const path: number[] = [];
  let node: THREE.Object3D | null = target;
  while (node && node !== root) {
    const parent: THREE.Object3D | null = node.parent;
    if (!parent) return null;
    path.unshift(parent.children.indexOf(node));
    node = parent;
  }
  return node === root ? path : null;
}

function resolvePath(root: THREE.Object3D, path: number[]): THREE.Object3D | null {
  let node: THREE.Object3D | null = root;
  for (const index of path) {
    node = node?.children[index] ?? null;
    if (!node) return null;
  }
  return node;
}

function loadTemplate(gender: VrmGender): Promise<VrmTemplate> {
  const cached = templates.get(gender);
  if (cached) return cached;
  const task = (async (): Promise<VrmTemplate> => {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(VRM_URLS[gender]);
    const json = (gltf.parser as unknown as { json: Record<string, unknown> }).json;
    const extensions = (json.extensions ?? {}) as Record<string, unknown>;
    const vrm = (extensions.VRM ?? {}) as {
      humanoid?: { humanBones?: { bone?: string; node?: number }[] };
    };
    const humanBones = vrm.humanoid?.humanBones ?? [];
    const associations = (gltf.parser as unknown as {
      associations?: Map<THREE.Object3D, { nodes?: number }>;
    }).associations;

    const nodeToObject = new Map<number, THREE.Object3D>();
    associations?.forEach((value, object) => {
      if (typeof value?.nodes === "number") nodeToObject.set(value.nodes, object);
    });

    const scene = gltf.scene;
    const bonePaths: Record<string, number[]> = {};
    for (const entry of humanBones) {
      const name = String(entry.bone ?? "");
      const index = typeof entry.node === "number" ? entry.node : -1;
      const key = BONE_ALIASES[name];
      if (!key || index < 0) continue;
      const object = nodeToObject.get(index);
      if (!object) continue;
      const path = childPath(scene, object);
      if (path) bonePaths[key] = path;
    }
    return { scene, bonePaths };
  })();
  // 실패하면 다음 화면에서 다시 시도할 수 있게 지웁니다.
  task.catch(() => templates.delete(gender));
  templates.set(gender, task);
  return task;
}

/**
 * 🧍 v3.9.0 — 마을에 들어가기 **전에** VRM 을 미리 받아 둡니다(앱 진입 때 부릅니다).
 * 12~14MB 를 먼저 받아 두면 입장 첫 프레임부터 VRM 이 서고, 구형 인형이 보이지 않습니다.
 * 실패해도 조용히 넘어갑니다(그때는 입장할 때 다시 시도).
 */
export function preloadVrm(gender: VrmGender): Promise<void> {
  return loadTemplate(gender).then(
    () => undefined,
    () => undefined,
  );
}

/** 이미 받아 둔 VRM 이 있는지(검사·안내용) */
export function vrmTemplateReady(gender: VrmGender): boolean {
  return templates.has(gender);
}

/* ---------------- 아바타 만들기 ---------------- */

function buildAvatar(template: VrmTemplate, targetHeight: number): VrmAvatar {
  const root = new THREE.Group();
  const model = cloneSkinned(template.scene);

  /* 🞞 v3.9.0 — 2026-12-14 사용자 제보: "앞으로 걷는데 화면(카메라) 쪽을 보고 뒤로 걷는다".
   * VRM 0.x 모델은 **-Z** 를 정면으로 저장되어 있는데(three-vrm 도 rotateVRM0 로 돌립니다),
   * 로폴리 인형(`buildAvatarFigure`)은 **+Z** 를 정면으로 만듭니다.
   * 그대로 붙이면 몸이 180도 돌아가, 진행 방향으로 rotation.y 를 줘도 반대(카메라 쪽)를 보며
   * 뒤로 걸어갑니다. 그래서 모델을 한 번 돌려 **인형과 같은 +Z 정면**으로 맞춥니다.
   * (칼이 등 뒤로 가던 것도 이 180도 차이의 여파입니다 — 손 방향은 월드 기준으로 쥐므로 같이 바로잡힙니다.) */
  model.rotation.y = Math.PI;

  /* 재질은 인스턴스마다 복제합니다 — 템플릿 재질을 화면을 닫을 때 dispose 하면
     다음 화면의 복제본까지 검게 죽습니다. 텍스처는 템플릿과 함께 씁니다.
     🎨 v3.9.1 — 복제한 재질을 **이름과 함께** 모아 둡니다. VRM 재질 이름에 `HAIR`·`Tops`·`Bottoms`·`Shoes`
     가 들어 있어, 색을 바꿀 곳을 이름으로 정확히 찾습니다(scripts/vrm-inspect.mjs 로 확인). */
  const materials: VrmLookMaterial[] = [];
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const material = mesh.material;
    const entries = Array.isArray(material) ? material : material ? [material] : [];
    const copies = entries.map((entry) => {
      const copy = entry.clone();
      copy.side = THREE.FrontSide;
      const standard = copy as THREE.MeshStandardMaterial;
      if (standard.emissive) standard.emissiveIntensity = 0.05;
      /* 🎨 v3.10.0 — 피부·얼굴·머리 텍스처도 계단 없이 또렷하게(밉맵 + 비등방 필터).
         제보 `6831`: 아바타 외곽이 도트처럼 깨져 보였습니다. */
      for (const key of ["map", "normalMap", "emissiveMap"] as const) {
        const texture = (copy as unknown as Record<string, THREE.Texture | null>)[key];
        if (!texture) continue;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = 8;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
      }
      materials.push({
        name: String(copy.name ?? ""),
        material: copy as unknown as VrmLookMaterial["material"],
      });
      return copy;
    });
    if (Array.isArray(material)) mesh.material = copies;
    else if (material && copies[0]) mesh.material = copies[0];
  });
  root.add(model);

  const bones: Record<string, THREE.Object3D | undefined> = {};
  for (const [key, path] of Object.entries(template.bonePaths)) {
    const bone = resolvePath(model, path);
    if (bone) bones[key] = bone;
  }

  /* 🐞 v3.9.0 — 키 맞추기: 배율을 **먼저** 걸고 실제 경계를 다시 잰 뒤 발바닥을 y=0 에.
     (예전: 배율 1 상자 × 배율 → 모델에 이미 들어 있던 배율만큼 발이 묻혔습니다.) */
  const rawBox = measureSkinnedBounds(model);
  const rawHeight = rawBox.isEmpty() ? 1 : Math.max(0.01, rawBox.max.y - rawBox.min.y);
  const scale = targetHeight / rawHeight;
  model.scale.setScalar(scale);
  model.position.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const posed = measureSkinnedBounds(model);
  const footDrop = posed.isEmpty() ? 0 : posed.min.y;
  model.position.y = -footDrop + VRM_FOOT_CLEARANCE;
  root.updateMatrixWorld(true);

  const base = new Map<THREE.Object3D, THREE.Quaternion>();
  const basePos = new Map<THREE.Object3D, THREE.Vector3>();
  for (const key of Object.values(BONE_ALIASES)) {
    const bone = bones[key];
    if (!bone) continue;
    base.set(bone, bone.quaternion.clone());
    basePos.set(bone, bone.position.clone());
  }

  /**
   * 월드 축 회전(delta)을 그 뼈의 **부모 기준 로컬 회전**으로 바꿔 기본 회전에 곱합니다.
   * worldQ' = delta * worldQ = (parent * local) → local' = parent⁻¹ * delta * parent * local
   */
  const applyWorldSpin = (bone: THREE.Object3D, delta: THREE.Quaternion): void => {
    const origin = base.get(bone);
    if (!origin) return;
    const parentQ = new THREE.Quaternion();
    if (bone.parent) bone.parent.getWorldQuaternion(parentQ);
    const localDelta = parentQ.clone().invert().multiply(delta).multiply(parentQ);
    base.set(bone, localDelta.multiply(origin.clone()));
  };

  const worldPos = new THREE.Vector3();
  const boneWorld = (bone: THREE.Object3D | undefined): THREE.Vector3 | null => {
    if (!bone) return null;
    return worldPos.setFromMatrixPosition(bone.matrixWorld).clone();
  };

  /**
   * 🧍 T포즈 해제 — 양팔을 몸 옆으로 내리고 팔꿈치를 살짝 굽힙니다.
   * 걷기·도구·자세 애니메이션은 이 **내린 기본 회전**을 기준점(base)으로 흔들립니다.
   */
  const lowerArms = (): void => {
    model.updateMatrixWorld(true);
    for (const [upper, lower] of [
      ["leftUpperArm", "leftLowerArm"],
      ["rightUpperArm", "rightLowerArm"],
    ] as const) {
      const shoulder = bones[upper];
      const elbow = bones[lower];
      if (!shoulder || !elbow) continue;
      const p0 = boneWorld(shoulder);
      const p1 = boneWorld(elbow);
      if (!p0 || !p1) continue;
      const spin = armDownRotation(p1.sub(p0));
      if (!spin) continue;
      applyWorldSpin(shoulder, spin);
    }
    // 팔꿈치 — 내려온 아래팔을 아래로 조금 더(약 10도) 굽혀 손이 허벅지 옆에 오게 합니다.
    model.updateMatrixWorld(true);
    for (const [upper, lower, hand] of [
      ["leftUpperArm", "leftLowerArm", "leftHand"],
      ["rightUpperArm", "rightLowerArm", "rightHand"],
    ] as const) {
      const elbow = bones[lower];
      const wrist = bones[hand] ?? null;
      if (!elbow || !wrist) continue;
      const p0 = boneWorld(elbow);
      const p1 = boneWorld(wrist);
      if (!p0 || !p1) continue;
      const from = p1.sub(p0).normalize();
      const sideSign = from.x >= 0 ? 1 : -1;
      const target = from.clone().lerp(new THREE.Vector3(sideSign * 0.2, -1, 0).normalize(), 0.22);
      const spin = new THREE.Quaternion().setFromUnitVectors(from, target.normalize());
      applyWorldSpin(elbow, spin);
      void upper;
    }
    model.updateMatrixWorld(true);
  };
  lowerArms();

  const unit = 1 / scale;
  const euler = new THREE.Euler();
  const spin = new THREE.Quaternion();
  const set = (
    name: string,
    x: number,
    y = 0,
    z = 0,
    weight = 1,
  ) => {
    const bone = bones[name];
    const origin = bone ? base.get(bone) : undefined;
    if (!bone || !origin) return;
    euler.set(x * weight, y * weight, z * weight, "XYZ");
    spin.setFromEuler(euler);
    bone.quaternion.copy(origin).multiply(spin);
  };

  /* ---------------- 🞞 v3.9.1 — 몸의 좌우축 기준 회전 ---------------- */

  /**
   * 2026-12-14 사용자 제보: "다리는 걷는데 팔은 안 움직인다."
   *
   * 원인 — 팔을 내린(`lowerArms`) 뒤에는 `leftUpperArm` 의 **로컬 X축이 팔을 따라 늘어선 축**이 됩니다.
   * 그래서 `rotation.x` 로 흔들면 앞뒤로 도는 게 아니라 팔을 **비틀기만** 합니다(T포즈일 때는 우연히 맞았습니다).
   * 해결 — 어깨를 **몸의 좌우축(월드)** 기준으로 돌립니다. 왼팔·오른팔이 같은 축을 쓰므로
   * 왼다리·오른팔이 함께 나가고 반대쪽 팔은 뒤로 갑니다.
   */
  const lateralAxis = new THREE.Vector3();
  const bodyWorldQ = new THREE.Quaternion();
  const parentWorldQ = new THREE.Quaternion();
  const spinQ = new THREE.Quaternion();
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  /** 지금 이 모델의 **좌우축**(월드) — 몸이 돌아가 있어도 함께 돕니다. */
  function lateral(): THREE.Vector3 {
    model.getWorldQuaternion(bodyWorldQ);
    return lateralAxis.set(1, 0, 0).applyQuaternion(bodyWorldQ).normalize();
  }

  /** 뼈를 `axis`(월드) 기준 `angle` 만큼 돌립니다(기본 자세 `base` 에서). */
  function spinWorld(name: string, axis: THREE.Vector3, angle: number, localZ = 0): void {
    const bone = bones[name];
    const origin = bone ? base.get(bone) : undefined;
    if (!bone || !origin) return;
    if (!bone.parent || Math.abs(angle) < 1e-6) {
      bone.quaternion.copy(origin);
      return;
    }
    bone.parent.getWorldQuaternion(parentWorldQ);
    spinQ.setFromAxisAngle(axis, angle);
    /* 🐞 v3.9.3 — 월드 축 회전은 **왼쪽**에 곱해야 합니다.
       P·local' = S·P·local  →  local' = (P⁻¹·S·P)·local
       예전에는 origin 에 **오른쪽**으로 곱해(origin·(P⁻¹SP)) 뼈의 로컬 축에서 돌아가,
       휘두르기를 65° 줘도 팔이 **비틀리기만** 하고 2° 밖에 안 움직였습니다(사진 `6773` 실측). */
    bone.quaternion.copy(parentWorldQ.clone().invert().multiply(spinQ).multiply(parentWorldQ).multiply(origin));
    if (localZ) bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z_AXIS, localZ));
  }

  /* 🚶 v3.16.1 — 걷기 섞기 상태. 화면이 넘긴 세기를 한 번 더 부드럽게 만들고,
     위상이 없으면 스스로 조금씩 쌓습니다(마을·집·낚시터처럼 값을 안 넘기는 화면도 걷게). */
  let walkBlend = 0;
  let fallbackPhase = 0;
  let lastGait: GaitPose = gaitPose(0, 0);
  let lastPhase = 0;
  /** 🏃 v3.17.0 — 지금 적용된 달리기 혼합값(검사용) */
  let lastRun = 0;

  function update(input: VrmAnimInput): void {
    const { walking, idle, pose, poseWeight } = input;
    const breathe = Math.sin(idle * 1.5) * 0.012;
    const w = Math.min(1, poseWeight);
    const side = lateral();

    /* 🚶 v3.16.2 — **한 곡선 보행**(`taerinGait`). 무릎·발목·팔꿈치·골반·어깨 교차 회전을 함께 그립니다.
       각도는 사람 기준이고, 뼈 로컬 부호는 `gaitBones()` 가 실측표(`VRM_BONE_SIGN`)로 곱해 줍니다.
       → 무릎은 **0 이하**로만 들어가므로 앞으로 꺾이는(과신전) 일이 없습니다. */
    const targetWeight = walking ? Math.min(1, Math.max(0, input.walkWeight ?? 1)) : 0;
    walkBlend += (targetWeight - walkBlend) * 0.22;
    if (walkBlend < 0.003) walkBlend = 0;
    const phase = input.walkPhase ?? (fallbackPhase += walking ? 0.16 : 0);
    lastPhase = phase;
    /* 🏃 v3.17.0 — 달리기 혼합(0 = 걷기). 상체 숙임·팔꿈치·앞무릎이 자세에 함께 반영됩니다. */
    const runNow = Math.min(1, Math.max(0, input.run ?? 0));
    lastRun = runNow;
    const gait = gaitPose(phase, walkBlend, runNow);
    lastGait = gait;
    const bones3 = gaitBones(gait);
    const calm = idlePose(idle, 1 - walkBlend);

    /* 다리 — 넓적다리(앞뒤) + **무릎 굽힘(뒤로만)** + 발목. */
    set("leftUpperLeg", bones3.upperLegL, 0, 0);
    set("rightUpperLeg", bones3.upperLegR, 0, 0);
    set("leftLowerLeg", bones3.lowerLegL, 0, 0);
    set("rightLowerLeg", bones3.lowerLegR, 0, 0);
    set("leftFoot", bones3.footL, 0, 0);
    set("rightFoot", bones3.footR, 0, 0);
    /* 팔 — 몸의 좌우축 기준 앞뒤 스윙. 왼다리가 나가면 오른팔이 나갑니다. */
    spinWorld("leftUpperArm", side, gait.armL, -0.04);
    spinWorld("rightUpperArm", side, gait.armR, 0.04);
    /* 팔꿈치는 걷기 내내 **조금 굽힌 채** 앞뒤로 따라갑니다(일자 팔 = 로봇). */
    spinWorld("leftLowerArm", side, gait.elbowL + 0.03 * (1 - walkBlend));
    spinWorld("rightLowerArm", side, gait.elbowR + 0.03 * (1 - walkBlend));
    if (gait.shoulderLift) {
      spinWorld("leftShoulder", side, gait.shoulderLift * 0.5);
      spinWorld("rightShoulder", side, -gait.shoulderLift * 0.5);
    }
    /* 골반 — 위아래 바운스·좌우 기울기·비틀기, 어깨는 반대로 비틉니다. */
    const hipsBone = bones.hips;
    const hipsOrigin = hipsBone ? basePos.get(hipsBone) : undefined;
    if (hipsBone && hipsOrigin && w < 0.001) {
      hipsBone.position.set(
        hipsOrigin.x,
        hipsOrigin.y + (gait.hipsY + calm.hipsY) * unit,
        hipsOrigin.z,
      );
      set("hips", calm.chestPitch * 0.6, gait.hipsYaw, gait.hipsRoll + calm.hipsRoll);
    }
    /* 🧍 몸통 — 아주 살짝 **앞으로**(뒤로 젖히지 않음). 비틀기는 골반과 반대. */
    set("spine", bones3.spine, gait.chestYaw * 0.45, 0);
    set("chest", bones3.chest + breathe + calm.chestPitch, gait.chestYaw * 0.55, 0);

    /* 🎣 낚싯대 — 오른팔을 앞으로 들고, 왼팔은 살짝 받칩니다(낚시터·도구 든 자세). */
    if (input.rod) {
      const raise = Math.max(0, Math.min(1.2, input.rod.raise));
      const reel = input.rod.reel ?? 0;
      const left = input.rod.left ?? 0.2;
      spinWorld("rightUpperArm", side, 1.05 * raise + reel, 0.1 * raise);
      spinWorld("rightLowerArm", side, 0.5 * raise);
      spinWorld("leftUpperArm", side, 0.4 * left, -0.12 * left);
      spinWorld("leftLowerArm", side, 0.28 * left);
    }

    /* ⚔️ v3.9.1 — 사냥터·호수·마을의 한 번 동작(휘두르기·내려찍기·낚시 당기기).
       v3.9.3 — 어깨·팔꿈치도 함께 움직여 **위로 들었다가 아래로 베는** 한 곡선을 그립니다. */
    if (input.action) {
      const action = input.action;
      const armX = action.armX ?? 0;
      spinWorld("rightUpperArm", side, armX, action.armZ ?? 0);
      spinWorld("rightShoulder", side, action.shoulder ?? 0);
      spinWorld("rightLowerArm", side, action.elbow ?? armX * 0.35);
      /* ⚔️ v3.9.7 — 손목까지 돌려 칼끝이 호를 그리게 합니다(손만 굳어 있으면 칼이 안 움직여 보입니다). */
      if (action.wrist) spinWorld("rightHand", side, action.wrist * 0.6);
      spinWorld("leftUpperArm", side, action.leftArm ?? 0);
      if (action.bodyPitch) {
        /* ⚔️ v3.17.0 — 상체 숙임은 보행과 **같은 실측 부호표**(`VRM_BONE_SIGN.torso`, v3.16.2)를 씁니다.
           사람 기준 + = 앞으로 숙임 → 로컬 X 에는 −(torso = -1). 추측한 부호를 쓰지 않습니다. */
        set("spine", action.bodyPitch * 0.6 * VRM_BONE_SIGN.torso, 0, 0);
        set("chest", action.bodyPitch * 0.4 * VRM_BONE_SIGN.torso, 0, 0);
      }
      if (action.bodyYaw) {
        /* 🆕 v3.17.0 — 어깨만 돌리지 말고 **골반도 함께** 돌려야 체중이 실립니다. */
        spinWorld("hips", Y_AXIS, action.bodyYaw * 0.5);
        spinWorld("chest", Y_AXIS, action.bodyYaw);
      }
      /* 🆕 v3.17.0 — 내려찍을 때 무릎이 **뒤로** 굽습니다(부호는 `VRM_BONE_SIGN.lowerLeg` 실측값). */
      if (action.knee) {
        set("leftLowerLeg", action.knee * VRM_BONE_SIGN.lowerLeg, 0, 0);
        set("rightLowerLeg", action.knee * VRM_BONE_SIGN.lowerLeg, 0, 0);
        set("leftUpperLeg", -action.knee * 0.28 * VRM_BONE_SIGN.upperLeg, 0, 0);
        set("rightUpperLeg", -action.knee * 0.28 * VRM_BONE_SIGN.upperLeg, 0, 0);
      }
    }

    // 🪑 공용 자세 — 서기 값(0)과 그 자세 값을 섞어 뼈에 겁니다(0.7초에 걸쳐 부드럽게).
    if (w > 0.001) {
      /* 🪑 v3.16.2 — 앉기 자세도 **무릎이 뒤로** 굽습니다.
         `pose.legX` 는 사람 기준 `- = 앞` 이고 뼈 로컬은 `+ = 앞` 이라 부호를 뒤집고,
         무릎 굽힘은 `lowerLeg` 실측 부호(−)로 넣습니다(예전엔 +66° 로 앞으로 꺾였습니다). */
      set("leftUpperLeg", pose.legX * VRM_BONE_SIGN.upperLeg, 0, 0, w);
      set("rightUpperLeg", pose.legX * 0.94 * VRM_BONE_SIGN.upperLeg, 0, 0, w);
      set("leftLowerLeg", Math.max(0, -pose.legX) * 0.85 * VRM_BONE_SIGN.lowerLeg, 0, 0, w);
      set("rightLowerLeg", Math.max(0, -pose.legX) * 0.85 * VRM_BONE_SIGN.lowerLeg, 0, 0, w);
      set("leftUpperArm", pose.armX, 0, -pose.armZ, w);
      set("rightUpperArm", pose.armX, 0, pose.armZ, w);
      set("leftLowerArm", pose.armX * 0.4, 0, 0, w);
      set("rightLowerArm", pose.armX * 0.4, 0, 0, w);
      set("spine", pose.bodyPitch * 0.6, 0, 0, w);
      set("chest", pose.bodyPitch * 0.4, 0, 0, w);
      const hips = bones.hips;
      const origin = hips ? basePos.get(hips) : undefined;
      if (hips && origin) {
        hips.position.set(
          origin.x,
          origin.y + (pose.bodyY + pose.rootY) * unit * w,
          origin.z + pose.bodyZ * unit * w,
        );
        set("hips", pose.bodyPitch, 0, pose.bodyRoll, w);
      }
    } else {
      const hips = bones.hips;
      const origin = hips ? basePos.get(hips) : undefined;
      if (hips && origin) {
        hips.position.copy(origin);
        const original = base.get(hips);
        if (original) hips.quaternion.copy(original);
      }
    }

    /* 🆕 v3.17.0 — 전신 칼질: 골반이 **내려앉고**(crouch) 몸이 **앞으로 실립니다**(lunge).
       자세 블록이 골반을 제자리로 돌려놓은 **뒤**에 더해야 값이 살아남습니다. */
    if (input.action && ((input.action.crouch ?? 0) > 0.0005 || Math.abs(input.action.lunge ?? 0) > 0.0005)) {
      const hips = bones.hips;
      const origin = hips ? basePos.get(hips) : undefined;
      if (hips && origin) {
        /* 모델 정면은 **-Z** (v3.9.0 규칙) — 앞으로 실리면 z 가 줄어듭니다. */
        hips.position.set(
          origin.x,
          origin.y - Math.max(0, input.action.crouch ?? 0) * unit,
          origin.z - (input.action.lunge ?? 0) * unit,
        );
      }
    }
  }

  /**
   * 🞞 v3.9.0 — 모델이 보는 방향(발목 → 발끝, 월드 XZ 단위벡터).
   * `figure.root` 가 보는 쪽(이동 방향)과 같아야 앞으로 걸어갑니다.
   * ⚔️ v3.9.3 — 팔 각도(armRaise)도 같은 방향을 기준으로 재도록 함수로 빼 두었습니다.
   */
  function facingVec(): { x: number; z: number } | null {
    const out = new THREE.Vector3();
    let counted = 0;
    for (const [foot, toe] of [
      [bones.leftFoot, bones.leftToes],
      [bones.rightFoot, bones.rightToes],
    ] as const) {
      if (!foot || !toe) continue;
      const a = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
      const b = new THREE.Vector3().setFromMatrixPosition(toe.matrixWorld);
      out.add(b.sub(a));
      counted += 1;
    }
    if (!counted) return null;
    out.y = 0;
    if (out.lengthSq() < 1e-8) return null;
    out.normalize();
    return { x: out.x, z: out.z };
  }

  return {
    root,
    model,
    materials,
    scale,
    bones,
    /* 🎨 v3.9.1 — 머리색·옷색·옷스타일 장식·소품을 실제 VRM 에 입힙니다. */
    applyLook: (parts: AvatarParts) => applyVrmLook({ root, model, bones, materials }, parts),
    look: () => readVrmLookState(root),
    rightHand: bones.rightHand ?? null,
    leftHand: bones.leftHand ?? null,
    foot: () => {
      const bounds = measureSkinnedBounds(root);
      const left = bones.leftFoot ? new THREE.Vector3().setFromMatrixPosition(bones.leftFoot.matrixWorld).y : null;
      const right = bones.rightFoot ? new THREE.Vector3().setFromMatrixPosition(bones.rightFoot.matrixWorld).y : null;
      return {
        minY: bounds.isEmpty() ? 0 : Number(bounds.min.y.toFixed(4)),
        leftFootY: left === null ? null : Number(left.toFixed(4)),
        rightFootY: right === null ? null : Number(right.toFixed(4)),
        height: bounds.isEmpty() ? 0 : Number((bounds.max.y - bounds.min.y).toFixed(3)),
      };
    },
    hands: () => {
      const left = bones.leftHand;
      const right = bones.rightHand;
      if (!left || !right) return null;
      left.updateWorldMatrix(true, false);
      right.updateWorldMatrix(true, false);
      const a = new THREE.Vector3().setFromMatrixPosition(left.matrixWorld);
      const b = new THREE.Vector3().setFromMatrixPosition(right.matrixWorld);
      return {
        left: { x: Number(a.x.toFixed(3)), y: Number(a.y.toFixed(3)), z: Number(a.z.toFixed(3)) },
        right: { x: Number(b.x.toFixed(3)), y: Number(b.y.toFixed(3)), z: Number(b.z.toFixed(3)) },
      };
    },
    armRaise: () => {
      const face = facingVec();
      if (!face) return null;
      const raiseOf = (upper: THREE.Object3D | undefined, lower: THREE.Object3D | undefined): number => {
        if (!upper || !lower) return 0;
        upper.updateWorldMatrix(true, false);
        lower.updateWorldMatrix(true, false);
        const p0 = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld);
        const p1 = new THREE.Vector3().setFromMatrixPosition(lower.matrixWorld);
        const d = p1.sub(p0);
        return armRaiseDegrees({ x: d.x, y: d.y, z: d.z }, face);
      };
      return {
        left: raiseOf(bones.leftUpperArm, bones.leftLowerArm),
        right: raiseOf(bones.rightUpperArm, bones.rightLowerArm),
      };
    },
    facing: () => {
      const face = facingVec();
      if (!face) return null;
      return { x: Number(face.x.toFixed(3)), z: Number(face.z.toFixed(3)) };
    },
    /* 🚶 v3.16.1 — 지금 걷기 자세(무릎·팔꿈치 굽힘·골반) — 실기에서 숫자로 확인합니다. */
    gait: () => ({
      ...lastGait,
      weight: Number(walkBlend.toFixed(3)),
      phase: Number(lastPhase.toFixed(3)),
      run: Number(lastRun.toFixed(3)),
    }),
    update,
    dispose(): void {
      /* 🐞 v3.9.0 — 기하·텍스처는 템플릿과 함께 사는 공용 자원이라 지우지 않습니다.
         (지우면 다음 화면의 복제본이 깨집니다.) 인스턴스 재질만 닫습니다. */
      root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
          entry.dispose();
        }
      });
      root.clear();
    },
  };
}

/** VRM 0.x 파일을 읽어 사람 뼈를 찾습니다(템플릿을 복제해 한 사람을 만듭니다). */
export async function loadVrmAvatar(
  url: string,
  options: { targetHeight?: number } = {},
): Promise<VrmAvatar> {
  const targetHeight = options.targetHeight ?? 1.55;
  const gender: VrmGender = url === VRM_URLS.boy ? "boy" : "girl";
  const template = await loadTemplate(gender);
  return buildAvatar(template, targetHeight);
}

/** 기기에 남긴 "VRM 아바타 쓰기" 설정 — 기본 켜짐 */
const VRM_KEY = "taerin:avatar:vrm";

/**
 * 🎨 VRM 아바타 크기 배율 (v3.8.0).
 *
 * 2026-12-13 사용자 요청 — "VRM 아바타가 조금 작아 보인다, 편집기에서 크기를 직접 키워 볼 수 있게."
 * 기본은 1.1배(전보다 조금 더 존재감 있게), 편집기에서 0.8~1.6 사이로 조절합니다.
 */
export const VRM_SCALE_MIN = 0.8;
export const VRM_SCALE_MAX = 1.6;
export const VRM_SCALE_DEFAULT = 1.1;
const VRM_SCALE_KEY = "taerin:editor:vrmScale";

export function readVrmScale(): number {
  try {
    const raw = Number(localStorage.getItem(VRM_SCALE_KEY));
    if (!Number.isFinite(raw) || raw <= 0) return VRM_SCALE_DEFAULT;
    return Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, raw));
  } catch {
    return VRM_SCALE_DEFAULT;
  }
}

/** 화면(씬)들이 VRM 크기 변경을 바로 받도록 하는 구독 */
const scaleListeners = new Set<(value: number) => void>();

export function onVrmScaleChange(listener: (value: number) => void): () => void {
  scaleListeners.add(listener);
  return () => scaleListeners.delete(listener);
}

/** 🎨 편집 바에서 크기를 바꾸면 지금 떠 있는 모든 VRM 이 즉시 따라갑니다. */
export function broadcastVrmScale(value: number): void {
  saveVrmScale(value);
  for (const listener of Array.from(scaleListeners)) listener(readVrmScale());
}

export function saveVrmScale(value: number): void {
  try {
    const next = Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, value));
    localStorage.setItem(VRM_SCALE_KEY, String(Math.round(next * 100) / 100));
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 */
  }
}

/**
 * 🧍 v3.9.6 — VRM 아바타는 **유일한 기본 아바타**입니다 (2026-12-14 사용자 확정).
 *
 * 예전에는 `🧍 VRM 켜짐/꺼짐` 토글(`taerin:avatar:vrm`)이 있어서, 끄면 로폴리(블록형) 인형이
 * 기본으로 나오는 사람도 있었고 마을·내 집·사냥터·낚시터가 서로 다른 몸을 쓸 수 있었습니다.
 * 이제 토글은 없앴고, 이 함수는 **항상 true** 입니다(다른 화면 코드를 그대로 두기 위해 이름만 남깁니다).
 * 블록형 인형(`buildAvatarFigure`)은 VRM 로드가 **실패했을 때만** 대신 보입니다.
 */
export function readVrmEnabled(): boolean {
  return true;
}

/** 예전 토글의 흔적을 지웁니다 — 저장된 "꺼짐" 값이 남아 있어도 무시합니다(이제 항상 켜짐). */
export function clearVrmEnabledSetting(): void {
  try {
    localStorage.removeItem(VRM_KEY);
  } catch {
    /* 저장소를 못 쓰면 그냥 넘어갑니다 */
  }
}

/** @deprecated v3.9.6 — VRM 은 항상 켜짐입니다. 저장만 하지 않고 넘어갑니다. */
export function saveVrmEnabled(_on: boolean): void {
  clearVrmEnabledSetting();
}

/**
 * 🧍 VRM 아바타를 화면(씬)의 캐릭터 자리에 붙이는 공통 리그 (v3.8.0 · v3.9.0).
 *
 * 마을·내 집·건물 내부·낚시터·아바타 미리보기가 **같은 VRM 한 사람**을 쓰도록,
 * 로더와 붙이는 방식을 한곳에 모았습니다.
 *
 * v3.9.0 — 미리 받아 둔 템플릿을 **복제해 바로** 세웁니다(구형 인형이 먼저 보이지 않음).
 * 화면은 VRM 이 켜져 있으면 처음부터 인형 몸을 감추고(`visible=false`),
 * `onFail`(로드 실패·15초 지연) 때만 인형을 다시 보이게 하면 됩니다.
 */
export interface VrmRig {
  ready: () => boolean;
  /** 🧑‍🤝‍🧑 v3.16.0 — 이 리그가 붙인 VRM 그룹(씬에서 치울 때 소품 정리용) */
  root: () => THREE.Object3D | null;
  scale: () => number;
  setScale: (mult: number) => void;
  update: (input: VrmAnimInput) => void;
  rightHand: () => THREE.Object3D | null;
  leftHand: () => THREE.Object3D | null;
  /** ⚔️ v3.14.0 — 뼈 이름 → 오브젝트(방어구 파츠를 몸 실제 높이에 붙이려고 잽니다) */
  bones: () => Record<string, THREE.Object3D | undefined>;
  /** 몸통(갑옷·소품을 붙일 곳) */
  chest: () => THREE.Object3D | null;
  /** 🧍 팔 방향(어깨→팔꿈치, 월드 좌표 단위벡터) — T포즈인지 검사(E2E)에 씁니다 */
  arms: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  /** 🐞 v3.9.0 — 손에 쥔 물건을 정방향(로컬 +Y → aim)으로 */
  aimInHand: (object: THREE.Object3D, aim: THREE.Vector3) => void;
  /** 🞞 v3.9.0 — 모델이 보는 방향(월드 XZ) — 이동 방향과 같은지 검사합니다 */
  facing: () => { x: number; z: number } | null;
  /** 🞞 v3.9.1 — 두 손의 월드 좌표(걷기 때 양팔이 앞뒤로 교차하는지 검사) */
  hands: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  /** ⚔️ v3.9.3 — 두 팔이 몸 앞(+)/뒤(-)로 몇 도 올라가 있는지(휘두르기 검사) */
  armRaise: () => { left: number; right: number } | null;
  /** 🐞 v3.9.0 — 발 경계(발이 바닥에 닿는지 검사) */
  foot: () => { minY: number; leftFootY: number | null; rightFootY: number | null; height: number } | null;
  /** 🚶 v3.16.1 — 지금 걷기 자세(무릎·팔꿈치·골반) — 실기 검사용 */
  gait: () => (GaitPose & { weight: number; phase: number; run?: number }) | null;
  /** 🎨 v3.9.1 — 이 자리에 서 있는 VRM 에 파츠(머리색·옷·소품)를 바로 입힙니다(미리보기용). */
  applyLook: (parts: AvatarParts) => void;
  /** 🎨 v3.9.1 — 지금 입힌 꾸미기 상태(검사용) */
  look: () => VrmLookState | null;
  dispose: () => void;
}

/** VRM 로드가 이만큼 늦어지면 인형(또는 2D 그림)을 다시 보여 줍니다 — 빈 화면 금지 */
export const VRM_FAIL_MS = 15000;

export function mountVrmAvatar(options: {
  /** 캐릭터의 root(걷기·자세를 따라 움직이는 그룹) — VRM 을 여기에 붙입니다. */
  parent: THREE.Object3D;
  /**
   * 🧑‍🤝‍🧑 v3.16.0 — **다른 사람의 아바타**면 `false`.
   *
   * 기본(`true`)은 "내 옷장이 바뀌면 이 VRM 도 갈아입는다"입니다. 그런데 친구 아바타에
   * 이 규칙을 그대로 두면 내가 옷을 바꿀 때 **친구들도 내 옷으로 갈아입는** 사고가 납니다
   * (2026-12-17 v3.16.0 — 마을 친구·던전 파티원 VRM).
   */
  lookFollow?: boolean;
  gender: VrmGender;
  /** 크기 배율(기본 = 기기 설정값) */
  scale?: number;
  /** 로딩 지연(ms) — templates 가 이미 있으면 0 이 좋습니다 */
  delayMs?: number;
  /** 모델이 바라보는 방향 보정(라디안) — 미리보기처럼 정면을 보여야 하는 화면에서 씁니다 */
  spin?: number;
  /** 로드가 끝났을 때 — 손에 소품을 붙이는 데 씁니다(인형은 이미 감춰 두었습니다). */
  onReady?: (rig: VrmRig) => void;
  /** 🧍 로드가 **실패**했을 때(또는 15초 지연) — 인형/2D 그림을 다시 보여 줍니다. */
  onFail?: () => void;
  /** 🎨 v3.9.1 — 이 자리에 입힐 파츠(미리보기의 draft). 없으면 기기에 저장된 아바타를 입습니다. */
  parts?: AvatarParts;
  /** 키 기준(m) — 기본 1.55(인형과 같은 키). 친구·파티원도 같은 값을 씁니다. */
  targetHeight?: number;
}): VrmRig {
  let avatar: VrmAvatar | null = null;
  let mult = options.scale ?? readVrmScale();
  let disposed = false;

  /* 편집기에서 크기를 바꾸면 새로고침 없이 이 아바타도 따라 커지고 작아집니다. */
  const offScale = onVrmScaleChange((value) => {
    mult = Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, value));
    applyScale();
  });

  /* 🎨 v3.9.1 — 다른 화면에서 [✅ 적용하기] 로 확정 저장하면, 이미 떠 있는 이 아바타도 바로 갈아입습니다.
     🧑‍🤝‍🧑 v3.16.0 — 친구 아바타(`lookFollow: false`)는 **내 옷장을 따라오지 않습니다**. */
  const offLook =
    options.lookFollow === false
      ? () => undefined
      : onVrmLookChange((parts) => {
          avatar?.applyLook(parts);
        });

  const applyScale = (): void => {
    if (avatar) avatar.root.scale.setScalar(mult);
  };

  const rig: VrmRig = {
    ready: () => Boolean(avatar),
    root: () => avatar?.root ?? null,
    scale: () => mult,
    setScale: (next: number) => {
      if (!Number.isFinite(next) || next <= 0) return;
      mult = Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, next));
      applyScale();
    },
    update: (input: VrmAnimInput) => avatar?.update(input),
    rightHand: () => avatar?.rightHand ?? null,
    leftHand: () => avatar?.leftHand ?? null,
    bones: () => avatar?.bones ?? {},
    chest: () => avatar?.bones.chest ?? avatar?.bones.spine ?? null,
    arms: () => {
      const left = avatar?.bones.leftUpperArm;
      const leftElbow = avatar?.bones.leftLowerArm;
      const right = avatar?.bones.rightUpperArm;
      const rightElbow = avatar?.bones.rightLowerArm;
      if (!left || !leftElbow || !right || !rightElbow) return null;
      const dir = (a: THREE.Object3D, b: THREE.Object3D) => {
        const p0 = new THREE.Vector3().setFromMatrixPosition(a.matrixWorld);
        const p1 = new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
        return p1.sub(p0).normalize();
      };
      const l = dir(left, leftElbow);
      const r = dir(right, rightElbow);
      return {
        left: { x: l.x, y: l.y, z: l.z },
        right: { x: r.x, y: r.y, z: r.z },
      };
    },
    aimInHand: (object: THREE.Object3D, aim: THREE.Vector3) => {
      const hand = avatar?.rightHand ?? null;
      if (!hand) return;
      aimInHand(object, hand, aim);
    },
    facing: () => avatar?.facing() ?? null,
    armRaise: () => avatar?.armRaise() ?? null,
    foot: () => avatar?.foot() ?? null,
    gait: () => avatar?.gait() ?? null,
    hands: () => avatar?.hands() ?? null,
    applyLook: (parts: AvatarParts) => {
      avatar?.applyLook(parts);
    },
    look: () => avatar?.look() ?? null,
    dispose: () => {
      disposed = true;
      offScale();
      offLook();
      window.clearTimeout(watchdog);
      if (avatar) {
        options.parent.remove(avatar.root);
        avatar.dispose();
        avatar = null;
      }
    },
  };

  /* 로드가 오래 걸리면 빈 화면 대신 인형을 보여 줍니다(성공하면 그때 VRM 이 서고 인형은 다시 숨김). */
  const watchdog = window.setTimeout(() => {
    if (disposed || avatar) return;
    options.onFail?.();
  }, VRM_FAIL_MS);

  window.setTimeout(() => {
    if (disposed) return;
    loadTemplate(options.gender)
      .then((template) => {
        if (disposed) return;
        window.clearTimeout(watchdog);
        avatar = buildAvatar(template, options.targetHeight ?? 1.55);
        if (options.spin) avatar.root.rotation.y = options.spin;
        applyScale();
        options.parent.add(avatar.root);
        // 서 있는 자세로 한 번 세워 둡니다 — 손 뼈의 방향을 읽어 칼을 정방향으로 쥘 수 있게.
        avatar.update({ swing: 0, walking: false, idle: 0, pose: REST_VALUES, poseWeight: 0 });
        avatar.root.updateMatrixWorld(true);
        /* 🎨 v3.9.1 — **첫 프레임부터** 고른 머리색·옷·소품을 입고 섭니다(예전엔 모델에 구워진 옷 그대로).
           미리보기는 draft 파츠를, 마을·내 집·건물 안·낚시터는 기기에 저장된(확정) 파츠를 입습니다. */
        try {
          avatar.applyLook(options.parts ?? storedLookParts());
        } catch (error) {
          /* 꾸미기 실패로 아바타가 사라지면 안 됩니다 — 맨 모습으로 계속 섭니다. */
          console.warn("[taerin] VRM 꾸미기 실패", error);
        }
        options.onReady?.(rig);
      })
      .catch(() => {
        /* 로드 실패 — 화면이 빈 채로 남지 않게 인형/2D 그림을 보여 달라고 알립니다. */
        if (disposed) return;
        window.clearTimeout(watchdog);
        options.onFail?.();
      });
  }, options.delayMs ?? 0);

  return rig;
}

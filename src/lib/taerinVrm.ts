/**
 * 🧍 태린이 마을 — VRoid `.vrm` 고퀄 3D 아바타 (v3.7.0).
 *
 * 태린이 직접 만든 여자·남자 VRM(`public/avatars/taerin-girl.vrm`·`taerin-boy.vrm`)을
 * Three.js 씬에 비동기로 불러옵니다.
 *
 * - `@pixiv/three-vrm` 없이 **VRM 0.x 사람 뼈(humanBones)** 를 직접 읽어 움직입니다
 *   (three r171 과 라이브러리 버전 충돌이 없고, 번들도 가볍습니다).
 * - 걷기·앉기·눕기·포옹·도구를 **뼈 회전**으로 연결합니다.
 * - 로딩 중에는 기존 로폴리 인형이 그대로 보여 화면이 멈추지 않습니다(로드 실패 시 그대로 유지).
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { PoseValues } from "./taerinPoses";

/* 🧍 v3.8.1 — 12~14MB `.vrm` 을 화면을 옮길 때마다 네트워크에서 다시 받지 않습니다.
   (아바타 창 ↔ 무기 탭 ↔ 마을을 오가도 같은 파일은 한 번만 받고, 파싱만 새로 합니다.) */
THREE.Cache.enabled = true;

export type VrmGender = "girl" | "boy";

export const VRM_URLS: Record<VrmGender, string> = {
  // Vite base 가 "./" 이라 문서 기준 상대 경로로 불러옵니다.
  girl: "avatars/taerin-girl.vrm",
  boy: "avatars/taerin-boy.vrm",
};

export interface VrmAvatar {
  root: THREE.Group;
  /** 모델 키를 마을 인형(≈1.55m)에 맞춘 배율 */
  scale: number;
  /** 뼈 이름 → Object3D */
  bones: Record<string, THREE.Object3D | undefined>;
  /** 오른손 — 무기·도구를 쥐게 합니다 */
  rightHand: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  /** 디스포즈 */
  dispose: () => void;
  /** 매 프레임 — 걷기·자세 */
  update: (input: VrmAnimInput) => void;
}

export interface VrmAnimInput {
  /** 팔·다리 흔들기(-1~1) */
  swing: number;
  /** 걷는 중인지 */
  walking: boolean;
  /** 서 있는 시간(초) */
  idle: number;
  /** 자세 값(서기 = 0) */
  pose: PoseValues;
  /** 자세 보간 0~1 */
  poseWeight: number;
  /** 🎣 낚싯대를 든 자세 — raise 0~1(팔을 앞으로), reel(릴 감는 흔들림), left(반대팔) */
  rod?: { raise: number; reel?: number; left?: number };
}

const BONE_ALIASES: Record<string, string> = {
  hips: "hips",
  spine: "spine",
  chest: "chest",
  upperChest: "upperChest",
  neck: "neck",
  head: "head",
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
  rightUpperLeg: "rightUpperLeg",
  rightLowerLeg: "rightLowerLeg",
  rightFoot: "rightFoot",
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

/** VRM 0.x 파일을 읽어 사람 뼈를 찾습니다. */
export async function loadVrmAvatar(
  url: string,
  options: { targetHeight?: number } = {},
): Promise<VrmAvatar> {
  const targetHeight = options.targetHeight ?? 1.55;
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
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

  const bones: Record<string, THREE.Object3D | undefined> = {};
  for (const entry of humanBones) {
    const name = String(entry.bone ?? "");
    const node = typeof entry.node === "number" ? entry.node : -1;
    if (!name || node < 0) continue;
    const object = nodeToObject.get(node);
    if (!object) continue;
    const key = BONE_ALIASES[name];
    if (key) bones[key] = object;
  }

  const root = new THREE.Group();
  const model = gltf.scene;
  // 그림자 대신 밝은 조명만 — VRM 기본 재질을 그대로 살립니다.
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
      entry.side = THREE.FrontSide;
      const standard = entry as THREE.MeshStandardMaterial;
      if (standard.emissive) standard.emissiveIntensity = 0.05;
    }
  });
  root.add(model);

  // 키 맞추기 — VRM 은 보통 발밑이 원점입니다.
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(0.01, size.y);
  const scale = targetHeight / height;
  model.scale.setScalar(scale);
  model.position.y -= box.min.y * scale;
  model.updateMatrixWorld(true);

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

  function update(input: VrmAnimInput): void {
    const { swing, walking, idle, pose, poseWeight } = input;
    const breathe = Math.sin(idle * 1.5) * 0.012;
    const w = Math.min(1, poseWeight);

    // 서기·걷기
    const legSwing = walking ? swing * 0.62 : 0;
    const armSwing = walking ? -swing * 0.42 : 0;
    set("leftUpperLeg", legSwing, 0, 0);
    set("rightUpperLeg", -legSwing, 0, 0);
    set("leftLowerLeg", walking ? Math.max(0, -legSwing) * 0.9 : 0, 0, 0);
    set("rightLowerLeg", walking ? Math.max(0, legSwing) * 0.9 : 0, 0, 0);
    // 기본 회전(base)이 이미 팔을 내려 두었으므로, 여기서는 흔들림만 더합니다.
    set("leftUpperArm", armSwing, 0, -0.04);
    set("rightUpperArm", -armSwing, 0, 0.04);
    set("leftLowerArm", walking ? -0.1 : -0.04, 0, 0);
    set("rightLowerArm", walking ? -0.1 : -0.04, 0, 0);
    set("spine", walking ? 0.03 : 0, 0, 0);
    set("chest", breathe, 0, 0);

    /* 🎣 낚싯대 — 오른팔을 앞으로 들고, 왼팔은 살짝 받칩니다(낚시터·도구 든 자세). */
    if (input.rod) {
      const raise = Math.max(0, Math.min(1.2, input.rod.raise));
      const reel = input.rod.reel ?? 0;
      const left = input.rod.left ?? 0.2;
      set("rightUpperArm", -1.05 * raise + reel, 0, 0.1 * raise);
      set("rightLowerArm", -0.55 * raise, 0, 0);
      set("leftUpperArm", -0.45 * left, 0, -0.12 * left);
      set("leftLowerArm", -0.3 * left, 0, 0);
    }

    // 🪑 공용 자세 — 서기 값(0)과 그 자세 값을 섞어 뼈에 겁니다(0.7초에 걸쳐 부드럽게).
    if (w > 0.001) {
      set("leftUpperLeg", pose.legX, 0, 0, w);
      set("rightUpperLeg", pose.legX * 0.94, 0, 0, w);
      set("leftLowerLeg", Math.max(0, -pose.legX) * 0.85, 0, 0, w);
      set("rightLowerLeg", Math.max(0, -pose.legX) * 0.85, 0, 0, w);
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
  }

  return {
    root,
    scale,
    bones,
    rightHand: bones.rightHand ?? null,
    leftHand: bones.leftHand ?? null,
    update,
    dispose(): void {
      root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
          // 🧍 v3.8.1 — 재질만 지우면 VRM 텍스처가 GPU 에 남아, 화면을 오갈수록 메모리가 쌓입니다.
          const textured = entry as THREE.MeshStandardMaterial;
          textured.map?.dispose();
          textured.normalMap?.dispose();
          textured.emissiveMap?.dispose();
          entry.dispose();
        }
      });
      root.clear();
    },
  };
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

export function readVrmEnabled(): boolean {
  try {
    const raw = localStorage.getItem(VRM_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export function saveVrmEnabled(on: boolean): void {
  try {
    localStorage.setItem(VRM_KEY, on ? "1" : "0");
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 */
  }
}

/**
 * 🧍 VRM 아바타를 화면(씬)의 캐릭터 자리에 붙이는 공통 리그 (v3.8.0).
 *
 * 마을·내 집·건물 내부·낚시터·아바타 미리보기가 **같은 VRM 한 사람**을 쓰도록,
 * 로더와 붙이는 방식을 한곳에 모았습니다. 로드 전·실패 때는 기존 로폴리 인형이
 * 그대로 보여 화면이 멈추지 않고, 로드가 끝나면 인형 몸을 감춥니다.
 */
export interface VrmRig {
  ready: () => boolean;
  scale: () => number;
  setScale: (mult: number) => void;
  update: (input: VrmAnimInput) => void;
  rightHand: () => THREE.Object3D | null;
  leftHand: () => THREE.Object3D | null;
  /** 몸통(갑옷·소품을 붙일 곳) */
  chest: () => THREE.Object3D | null;
  /** 🧍 팔 방향(어깨→팔꿈치, 월드 좌표 단위벡터) — T포즈인지 검사(E2E)에 씁니다 */
  arms: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  dispose: () => void;
}

export function mountVrmAvatar(options: {
  /** 캐릭터의 root(걷기·자세를 따라 움직이는 그룹) — VRM 을 여기에 붙입니다. */
  parent: THREE.Object3D;
  gender: VrmGender;
  /** 크기 배율(기본 = 기기 설정값) */
  scale?: number;
  /** 로딩 지연(ms) — 화면이 먼저 뜨고 아바타가 바뀌게 */
  delayMs?: number;
  /** 모델이 바라보는 방향 보정(라디안) — 미리보기처럼 정면을 보여야 하는 화면에서 씁니다 */
  spin?: number;
  /** 로드가 끝났을 때 — 인형 몸을 감추고 손에 소품을 붙이는 데 씁니다. */
  onReady?: (rig: VrmRig) => void;
  /** 🧍 v3.8.1 — 로드가 **실패**했을 때 — 화면이 빈 채로 남지 않게 로폴리 인형을 그대로 보여 줍니다. */
  onFail?: () => void;
}): VrmRig {
  let avatar: VrmAvatar | null = null;
  let mult = options.scale ?? readVrmScale();
  let disposed = false;

  /* 편집기에서 크기를 바꾸면 새로고침 없이 이 아바타도 따라 커지고 작아집니다. */
  const offScale = onVrmScaleChange((value) => {
    mult = Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, value));
    applyScale();
  });

  const applyScale = (): void => {
    if (avatar) avatar.root.scale.setScalar(mult);
  };

  const rig: VrmRig = {
    ready: () => Boolean(avatar),
    scale: () => mult,
    setScale: (next: number) => {
      if (!Number.isFinite(next) || next <= 0) return;
      mult = Math.min(VRM_SCALE_MAX, Math.max(VRM_SCALE_MIN, next));
      applyScale();
    },
    update: (input: VrmAnimInput) => avatar?.update(input),
    rightHand: () => avatar?.rightHand ?? null,
    leftHand: () => avatar?.leftHand ?? null,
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
    dispose: () => {
      disposed = true;
      offScale();
      if (avatar) {
        options.parent.remove(avatar.root);
        avatar.dispose();
        avatar = null;
      }
    },
  };

  window.setTimeout(() => {
    if (disposed) return;
    loadVrmAvatar(VRM_URLS[options.gender])
      .then((loaded) => {
        if (disposed) {
          loaded.dispose();
          return;
        }
        avatar = loaded;
        if (options.spin) loaded.root.rotation.y = options.spin;
        applyScale();
        options.parent.add(loaded.root);
        options.onReady?.(rig);
      })
      .catch(() => {
        /* 로드 실패 — 로폴리 인형이 그대로 보입니다(화면이 비지 않게 알려 줍니다). */
        if (disposed) return;
        options.onFail?.();
      });
  }, options.delayMs ?? 400);

  return rig;
}

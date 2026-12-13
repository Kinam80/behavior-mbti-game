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
    set("leftUpperArm", armSwing, 0, -0.12);
    set("rightUpperArm", -armSwing, 0, 0.12);
    set("leftLowerArm", walking ? -0.12 : -0.06, 0, 0);
    set("rightLowerArm", walking ? -0.12 : -0.06, 0, 0);
    set("spine", walking ? 0.03 : 0, 0, 0);
    set("chest", breathe, 0, 0);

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
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      root.clear();
    },
  };
}

/** 기기에 남긴 "VRM 아바타 쓰기" 설정 — 기본 켜짐 */
const VRM_KEY = "taerin:avatar:vrm";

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

/**
 * 🚶 v3.16.2 — **걷기 부호**를 `.vrm` 실측으로 못 박습니다.
 *
 * 2026-12-18 권기남 님 제보(`#20902`, 폰으로 찍은 걷기 영상 `attachments/2026-12-18/6939-*.mp4`):
 *  - "앞다리가 뻗을 때 종아리(무릎)가 뒤로 굽지 않고 **앞·위로 꺾여 발차기하듯** 들린다"
 *  - "상체가 앞으로 실리지 않고 **뒤로 젖혀진** 느낌이다"
 *
 * 원인은 v3.16.1 이 VRM 뼈 로컬 X축의 **부호를 추측**한 것(`+무릎 = 굽힘`, `+척추 = 숙임`)이었습니다.
 * 그래서 이 검사는 **글자가 아니라 실제 모델 파일**(`public/avatars/taerin-{boy,girl}.vrm`)의
 * rest 뼈대를 열어 "그 축이 사람 기준 어느 쪽인지"를 재고, `VRM_BONE_SIGN` 과 맞는지 확인합니다.
 * 모델을 다른 `.vrm` 으로 바꿔 축이 뒤집히면 여기서 먼저 깨집니다.
 */

import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { VRM_BONE_SIGN, gaitBones, gaitPose, type GaitPose } from "./lib/taerinGait";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

import { readSource as read } from "./testSource";
const vrmSource = read("./lib/taerinVrm.ts");
const field3dSource = read("./lib/taerinField3D.ts");
const interiorSource = read("./lib/taerinInterior3D.ts");
const worldSource = read("./lib/taerinWorld.ts");

/** 바이트 파일 읽기(테스트 환경에 Buffer 타입이 없어 latin1 문자열로) */
const binary = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("latin1");
const exists = (path: string): boolean => {
  try {
    readFileSync(new URL(path, import.meta.url));
    return true;
  } catch {
    return false;
  }
};
const byteAt = (raw: string, i: number) => raw.charCodeAt(i) & 0xff;
const u32le = (raw: string, i: number) =>
  (byteAt(raw, i) | (byteAt(raw, i + 1) << 8) | (byteAt(raw, i + 2) << 16) | (byteAt(raw, i + 3) << 24)) >>> 0;

const checklistDoc = readFileSync(new URL("../docs/TAERIN_WORLD_CHECKLIST.md", import.meta.url)).toString("utf8");

/* ---------------- 실제 `.vrm` 뼈대를 재는 도구 ---------------- */

type Bone = "upperLeg" | "lowerLeg" | "foot" | "spine" | "chest";

interface Glb {
  json: {
    nodes: { translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }[];
    extensions: { VRM: { humanoid: { humanBones: { bone: string; node: number }[] } } };
  };
  parentOf: Map<number, number>;
  boneNode: Map<string, number>;
}

const parsed = new Map<"boy" | "girl", Glb>();

/** `.vrm`(GLB) → 뼈대 정보. 12MB 파일이라 한 번만 읽고 캐시합니다. */
function loadVrm(gender: "boy" | "girl"): Glb {
  const cached = parsed.get(gender);
  if (cached) return cached;
  const raw = binary(`../public/avatars/taerin-${gender}.vrm`);
  const jsonLen = u32le(raw, 12);
  const chunk = raw.slice(20, 20 + jsonLen);
  const bytes = new Uint8Array(chunk.length);
  for (let i = 0; i < chunk.length; i += 1) bytes[i] = chunk.charCodeAt(i) & 0xff;
  const json = JSON.parse(new TextDecoder("utf-8").decode(bytes));
  const boneNode = new Map<string, number>(
    json.extensions.VRM.humanoid.humanBones.map((b: { bone: string; node: number }) => [b.bone, b.node] as [string, number]),
  );
  const parentOf = new Map<number, number>();
  json.nodes.forEach((node: { children?: number[] }, i: number) => {
    for (const child of node.children ?? []) parentOf.set(child, i);
  });
  const entry = { json, parentOf, boneNode };
  parsed.set(gender, entry);
  return entry;
}

/** 뼈 로컬 X축으로 +0.3rad 돌렸을 때 뼈대 끝이 **앞(+)/위(+)** 로 얼마나 가는지 */
function probe(gender: "boy" | "girl", bone: Bone): { forward: number; up: number } {
  const { json, parentOf, boneNode } = loadVrm(gender);
  const cache = new Map<number, THREE.Matrix4>();
  const worldOf = (index: number): THREE.Matrix4 => {
    const hit = cache.get(index);
    if (hit) return hit;
    const node = json.nodes[index] as {
      translation?: number[];
      rotation?: number[];
      scale?: number[];
    };
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(node.translation ?? [0, 0, 0]),
      node.rotation ? new THREE.Quaternion().fromArray(node.rotation) : new THREE.Quaternion(),
      new THREE.Vector3().fromArray(node.scale ?? [1, 1, 1]),
    );
    const parent = parentOf.get(index);
    const world = parent === undefined ? local : worldOf(parent).clone().multiply(local);
    cache.set(index, world);
    return world;
  };
  const at = (name: string): THREE.Vector3 | null => {
    const index = boneNode.get(name);
    if (index === undefined) return null;
    return new THREE.Vector3().setFromMatrixPosition(worldOf(index));
  };
  const quatOf = (name: string): THREE.Quaternion => {
    const index = boneNode.get(name)!;
    return new THREE.Quaternion().setFromRotationMatrix(worldOf(index));
  };

  /* 모델이 보는 방향 — 발목 → 발끝 */
  const facing = at("leftToes")!.sub(at("leftFoot")!).setY(0).normalize();

  const root: Record<Bone, [string, string]> = {
    upperLeg: ["leftUpperLeg", "leftLowerLeg"],
    lowerLeg: ["leftLowerLeg", "leftFoot"],
    foot: ["leftFoot", "leftToes"],
    spine: ["spine", "chest"],
    chest: ["chest", "neck"],
  };
  const [from, to] = root[bone];
  const origin = at(from)!;
  const rest = at(to)!.sub(origin);
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(quatOf(from)).normalize();
  const moved = rest.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(axis, 0.3));
  const delta = moved.sub(rest);
  return { forward: delta.dot(facing), up: delta.dot(new THREE.Vector3(0, 1, 0)) };
}

const PHASES = Array.from({ length: 36 }, (_, i) => (i / 36) * Math.PI * 2);
const posesAt = (weight: number): GaitPose[] => PHASES.map((p) => gaitPose(p, weight));

describe("🏷️ v3.16.2 — 버전", () => {
  it("화면 버전이 v3.16.2 이고 설명에 무릎·상체·실측이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.2");
    expect(TAERIN_VERSION_NOTE).toContain("v3.16.2");
    expect(TAERIN_VERSION_NOTE).toContain("무릎");
    expect(TAERIN_VERSION_NOTE).toContain("앞으로");
    expect(TAERIN_VERSION_NOTE).toContain("VRM_BONE_SIGN");
    expect(TAERIN_VERSION_NOTE).toContain("v3.16.1");
  });
});

describe("🧭 VRM_BONE_SIGN — 실제 .vrm 뼈대에서 잰 부호", () => {
  for (const gender of ["boy", "girl"] as const) {
    it(`${gender}: 무릎 로컬 +X 는 정강이를 앞으로 → 굽힘은 −`, () => {
      const knee = probe(gender, "lowerLeg");
      expect(knee.forward).toBeGreaterThan(0.02);
      expect(VRM_BONE_SIGN.lowerLeg).toBe(-1);
      const thigh = probe(gender, "upperLeg");
      expect(thigh.forward).toBeGreaterThan(0.02);
      expect(VRM_BONE_SIGN.upperLeg).toBe(1);
    });

    it(`${gender}: 몸통 로컬 +X 는 상체를 뒤로 → 숙임은 −`, () => {
      const spine = probe(gender, "spine");
      const chest = probe(gender, "chest");
      expect(spine.forward).toBeLessThan(0);
      expect(chest.forward).toBeLessThan(0);
      expect(VRM_BONE_SIGN.torso).toBe(-1);
    });

    it(`${gender}: 발 로컬 +X 는 발끝 들기 → 들기는 +`, () => {
      const foot = probe(gender, "foot");
      expect(foot.up).toBeGreaterThan(0.01);
      expect(VRM_BONE_SIGN.foot).toBe(1);
    });
  }
});

describe("🦵 무릎 — 절대 앞으로 꺾이지 않는다", () => {
  it("뼈에 들어가는 lowerLeg 값은 언제나 0 이하 (앞으로 꺾임 = 과신전 = 없음)", () => {
    for (const weight of [0.25, 0.6, 1]) {
      for (const pose of posesAt(weight)) {
        const bones = gaitBones(pose);
        expect(bones.lowerLegL).toBeLessThanOrEqual(0);
        expect(bones.lowerLegR).toBeLessThanOrEqual(0);
      }
    }
  });

  it("걷는 동안 무릎은 실제로 **뒤로** 굽는다(완전 일자 다리 아님)", () => {
    const bones = posesAt(1).map((pose) => gaitBones(pose));
    const deepestL = Math.min(...bones.map((b) => b.lowerLegL));
    const deepestR = Math.min(...bones.map((b) => b.lowerLegR));
    expect(deepestL).toBeLessThan(-0.3);
    expect(deepestR).toBeLessThan(-0.3);
    /* 행진처럼 무릎을 너무 높이 들지 않습니다(최대 50° 안팎) */
    expect(deepestL).toBeGreaterThan(-0.95);
    expect(deepestR).toBeGreaterThan(-0.95);
  });

  it("서 있을 때(weight 0)는 무릎이 거의 펴진다", () => {
    const bones = gaitBones(gaitPose(1.3, 0));
    expect(Math.abs(bones.lowerLegL)).toBeLessThan(0.01);
    expect(Math.abs(bones.lowerLegR)).toBeLessThan(0.01);
  });
});

describe("🧍 상체 — 뒤로 젖히지 않고 살짝 앞으로", () => {
  it("spine·chest 값은 언제나 0 이하(로컬 +X = 뒤로) — 앞으로 숙임만 나온다", () => {
    for (const weight of [0.3, 1]) {
      for (const pose of posesAt(weight)) {
        const bones = gaitBones(pose);
        expect(bones.spine).toBeLessThanOrEqual(0);
        expect(bones.chest).toBeLessThanOrEqual(0);
      }
    }
  });

  it("걷는 동안 몸통은 2~3° 앞으로 — 너무 숙이지도 않는다", () => {
    const bones = posesAt(1).map((pose) => gaitBones(pose));
    const lean = bones.map((b) => (Math.abs(b.spine) * 180) / Math.PI);
    expect(Math.min(...lean)).toBeGreaterThan(2.5);
    expect(Math.max(...lean)).toBeLessThan(3.5);
    /* 가슴은 척추보다 덜 숙여 목이 꺾이지 않습니다 */
    for (const b of bones) expect(Math.abs(b.chest)).toBeLessThan(Math.abs(b.spine));
  });

  it("가슴 돌림이 골반 돌림과 반대다(걷기 교차 회전)", () => {
    for (const pose of posesAt(1)) {
      expect(Math.sign(pose.chestYaw)).toBe(-Math.sign(pose.hipsYaw));
    }
  });
});

describe("👣 보폭·발목 — 사람 걸음 곡선", () => {
  it("발목은 스윙 중간에 발끝을 들고, 발끝을 떼는 순간엔 발끝이 아래로", () => {
    const midSwing = gaitPose(0, 1); // 왼발이 몸 아래를 지나 앞으로
    const toeOff = gaitPose((Math.PI * 3) / 2, 1); // 왼발이 가장 뒤 = 발끝 떼는 순간
    expect(midSwing.ankleL).toBeGreaterThan(0.05);
    expect(toeOff.ankleL).toBeLessThan(-0.02);
  });

  it("무릎 최대 굽힘은 **발끝을 뗀 뒤**(스윙 한복판 아님) — 행진처럼 들지 않는다", () => {
    const kneeAt = (p: number) => gaitPose(p, 1).kneeL;
    const peak = PHASES.reduce((best, p) => (kneeAt(p) > kneeAt(best) ? p : best), 0);
    /* 가장 뒤(3π/2=4.712) 와 몸 아래(0·2π) 사이, 몸 아래에 더 가까운 구간 */
    expect(peak).toBeGreaterThan(4.7);
    expect(peak).toBeLessThan(2 * Math.PI);
    /* 뒤꿈치가 닿는 순간(π/2)에는 거의 펴져 있습니다 */
    expect(kneeAt(Math.PI / 2)).toBeLessThan(0.2);
  });

  it("사냥터·건물 안 보행도 **속도에 맞는 보폭**을 쓴다(고정 0.62m 아님)", () => {
    expect(field3dSource).toContain("strideForSpeed(WALK_SPEED)");
    expect(field3dSource).not.toContain("Math.PI / 0.62");
    expect(interiorSource).toContain("strideForSpeed(3.4)");
  });
});

describe("🔌 화면 연결", () => {
  it("VRM 은 `gaitBones()` 가 준 부호 보정 각도를 뼈에 넣는다", () => {
    expect(vrmSource).toContain("gaitBones(gait)");
    expect(vrmSource).toContain('set("leftLowerLeg", bones3.lowerLegL, 0, 0)');
    expect(vrmSource).toContain('set("spine", bones3.spine,');
    expect(vrmSource).toContain('set("chest", bones3.chest + breathe');
  });

  it("앉기 자세도 무릎이 뒤로 굽는다(부호 역전 없음)", () => {
    expect(vrmSource).toContain('set("leftLowerLeg", Math.max(0, -pose.legX) * 0.85 * VRM_BONE_SIGN.lowerLeg, 0, 0, w)');
    expect(vrmSource).toContain('set("leftUpperLeg", pose.legX * VRM_BONE_SIGN.upperLeg, 0, 0, w)');
  });

  it("라이브에서 걷기 각도를 숫자로 확인할 수 있는 손잡이가 있다", () => {
    expect(worldSource).toContain("vrmGait: () => vrm?.gait() ?? null");
  });

  it("보행 스틱 그림·실측 스크립트가 저장소에 있다(다음에 또 재어 볼 수 있게)", () => {
    expect(exists("../scripts/measure-gait-axes.mjs")).toBe(true);
    expect(exists("../scripts/gait-preview.mts")).toBe(true);
    expect(exists("../scripts/gait-stick.py")).toBe(true);
  });

  it("오답노트(체크리스트)에 '측면 연속 프레임' 규칙이 남아 있다", () => {
    expect(checklistDoc).toContain("v3.16.2");
    expect(checklistDoc).toContain("측면");
    expect(checklistDoc).toContain("lowerLeg");
  });
});

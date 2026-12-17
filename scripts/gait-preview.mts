/**
 * 🚶 v3.16.2 — 보행 자세를 **실제 VRM 뼈대 위에서** 재어 봅니다(화면 없이).
 *
 * 왜: v3.16.1 은 무릎이 앞으로 꺾여도 알 수 없었습니다(정면 사진만 봤음).
 * 이 스크립트는 `public/avatars/taerin-boy.vrm` 의 rest 뼈대에 `taerinGait` 의 각도를
 * 실제 렌더러와 **같은 방식**(부모 → 뼈 로컬 회전)으로 걸어, 관절 위치·무릎 방향·
 * 발 높이·보폭을 숫자로 내고, 옆모습 좌표를 JSON 으로 씁니다(PNG 는 `scripts/gait-stick.py`).
 *
 * 실행: node_modules/.bin/vite-node scripts/gait-preview.mts [boy|girl]
 */
import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { gaitBones, gaitPose } from "../src/lib/taerinGait";

const gender = (process.argv[2] ?? "boy") as "boy" | "girl";
const file = `public/avatars/taerin-${gender}.vrm`;
const out = process.argv[3] ?? "/workspace/downloads/taerin-v3162/gait-preview.json";

const buf = fs.readFileSync(file);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
const nodes: any[] = json.nodes;

const boneNode = new Map<string, number>(
  json.extensions.VRM.humanoid.humanBones.map((b: any) => [b.bone, b.node]),
);
const parentOf = new Map<number, number>();
nodes.forEach((node, i) => {
  for (const child of node.children ?? []) parentOf.set(child, i);
});

/** 노드의 rest 로컬 행렬 */
function restMatrix(index: number): THREE.Matrix4 {
  const node = nodes[index];
  const m = new THREE.Matrix4();
  if (node.matrix) return m.fromArray(node.matrix);
  const t = new THREE.Vector3().fromArray(node.translation ?? [0, 0, 0]);
  const r = node.rotation ? new THREE.Quaternion().fromArray(node.rotation) : new THREE.Quaternion();
  const s = new THREE.Vector3().fromArray(node.scale ?? [1, 1, 1]);
  return m.compose(t, r, s);
}

/** 이름 → 뼈 노드 인덱스 (humanBones 별칭) */
const idx = (bone: string): number | null => boneNode.get(bone) ?? null;

/** 한 프레임 — 회전은 `bone` 로컬(rest 뒤에 곱함), hips 위치 이동 포함 */
function poseFrame(spin: Map<number, THREE.Quaternion>, hipsShiftY: number) {
  const world = new Map<number, THREE.Matrix4>();
  const compute = (index: number): THREE.Matrix4 => {
    const cached = world.get(index);
    if (cached) return cached;
    const local = restMatrix(index);
    const q = spin.get(index);
    if (q) local.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
    if (index === idx("hips")) local.elements[13] += hipsShiftY;
    const parent = parentOf.get(index);
    const m = parent === undefined ? local : compute(parent).clone().multiply(local);
    world.set(index, m);
    return m;
  };
  nodes.forEach((_, i) => compute(i));
  const joint = (bone: string): THREE.Vector3 | null => {
    const index = idx(bone);
    if (index === null) return null;
    return new THREE.Vector3().setFromMatrixPosition(compute(index));
  };
  return { joint };
}

const eulerQ = (x: number, y: number, z: number): THREE.Quaternion =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "XYZ"));

const forward = new THREE.Vector3(0, 0, -1); // 모델이 보는 쪽(발목→발끝 실측)
const up = new THREE.Vector3(0, 1, 0);

/** 무릎이 **뒤로** 굽은 각(도) — + 뒤(정상), − 앞(과신전) */
function kneeBackDeg(hip: THREE.Vector3, knee: THREE.Vector3, ankle: THREE.Vector3): number {
  const t = knee.clone().sub(hip).normalize();
  const s = ankle.clone().sub(knee).normalize();
  const to2 = (v: THREE.Vector3) => new THREE.Vector2(v.dot(forward), v.dot(up));
  const t2 = to2(t);
  const s2 = to2(s);
  const cross = t2.x * s2.y - t2.y * s2.x;
  const dot = t2.dot(s2);
  return (-Math.atan2(cross, dot) * 180) / Math.PI;
}

const SAMPLES = 12;
const frames: any[] = [];
let worstKneeBack = 99;
let footMinY = 99;
let footMaxY = -99;
let stepForward = -99;
let stepBack = 99;

for (let i = 0; i < SAMPLES; i += 1) {
  const phase = (i / SAMPLES) * Math.PI * 2;
  const gait = gaitPose(phase, 1);
  const bones = gaitBones(gait);
  const spin = new Map<number, THREE.Quaternion>();
  const put = (bone: string, x: number, y = 0, z = 0) => {
    const index = idx(bone);
    if (index !== null) spin.set(index, eulerQ(x, y, z));
  };
  put("hips", 0, gait.hipsYaw, gait.hipsRoll);
  put("spine", bones.spine, gait.chestYaw * 0.45, 0);
  put("chest", bones.chest, gait.chestYaw * 0.55, 0);
  put("leftUpperLeg", bones.upperLegL);
  put("rightUpperLeg", bones.upperLegR);
  put("leftLowerLeg", bones.lowerLegL);
  put("rightLowerLeg", bones.lowerLegR);
  put("leftFoot", bones.footL);
  put("rightFoot", bones.footR);

  const { joint } = poseFrame(spin, gait.hipsY);
  const hipL = joint("leftUpperLeg")!;
  const kneeL = joint("leftLowerLeg")!;
  const ankleL = joint("leftFoot")!;
  const toeL = joint("leftToes") ?? ankleL;
  const hipR = joint("rightUpperLeg")!;
  const kneeR = joint("rightLowerLeg")!;
  const ankleR = joint("rightFoot")!;
  const toeR = joint("rightToes") ?? ankleR;

  const backL = kneeBackDeg(hipL, kneeL, ankleL);
  const backR = kneeBackDeg(hipR, kneeR, ankleR);
  worstKneeBack = Math.min(worstKneeBack, backL, backR);
  for (const p of [ankleL, toeL, ankleR, toeR]) {
    footMinY = Math.min(footMinY, p.y);
    footMaxY = Math.max(footMaxY, p.y);
  }
  const fwdL = ankleL.dot(forward);
  const fwdR = ankleR.dot(forward);
  stepForward = Math.max(stepForward, fwdL, fwdR);
  stepBack = Math.min(stepBack, fwdL, fwdR);

  /** 옆모습 좌표(화면 x = 앞쪽, y = 위) */
  const side = (p: THREE.Vector3) => [Number(p.dot(forward).toFixed(4)), Number(p.y.toFixed(4))];
  const spineJoint = joint("spine");
  const chestJoint = joint("chest");
  const neckJoint = joint("neck") ?? joint("chest");
  const headJoint = joint("head");

  frames.push({
    phase: Number(phase.toFixed(3)),
    kneeBackL: Number(backL.toFixed(1)),
    kneeBackR: Number(backR.toFixed(1)),
    bones,
    joints: {
      hips: side(joint("hips")!),
      spine: spineJoint ? side(spineJoint) : null,
      chest: chestJoint ? side(chestJoint) : null,
      neck: neckJoint ? side(neckJoint) : null,
      head: headJoint ? side(headJoint) : null,
      hipL: side(hipL),
      kneeL: side(kneeL),
      ankleL: side(ankleL),
      toeL: side(toeL),
      hipR: side(hipR),
      kneeR: side(kneeR),
      ankleR: side(ankleR),
      toeR: side(toeR),
      shoulderL: side(joint("leftUpperArm")!),
      elbowL: side(joint("leftLowerArm")!),
      handL: side(joint("leftHand")!),
      shoulderR: side(joint("rightUpperArm")!),
      elbowR: side(joint("rightLowerArm")!),
      handR: side(joint("rightHand")!),
    },
    arms: { armL: Number(gait.armL.toFixed(3)), armR: Number(gait.armR.toFixed(3)), elbowL: Number(gait.elbowL.toFixed(3)), elbowR: Number(gait.elbowR.toFixed(3)) },
  });
}

const span = stepForward - stepBack;
/* 딛는 구간(뒤꿈치 닿음 p=π/2 → 발끝 뗌 p=3π/2)에 발이 몸 뒤로 지나간 거리 = 한 걸음 보폭 */
const stanceSpan =
  frames.find((f) => Math.abs(f.phase - Math.PI / 2) < 0.01).joints.ankleL[0] -
  frames.find((f) => Math.abs(f.phase - (Math.PI * 3) / 2) < 0.01).joints.ankleL[0];
console.log(`\n=== ${gender} — 걷기 한 주기(12프레임) ===`);
for (const f of frames) {
  const j = f.joints;
  console.log(
    `p=${String(f.phase).padEnd(5)} 무릎뒤굽힘 L=${String(f.kneeBackL).padStart(6)}° R=${String(f.kneeBackR).padStart(6)}° | ` +
      `발목높이 L=${j.ankleL[1].toFixed(3)} R=${j.ankleR[1].toFixed(3)} | 앞뒤 L=${j.ankleL[0].toFixed(3)} R=${j.ankleR[0].toFixed(3)}`,
  );
}
console.log(`\n무릎이 가장 앞으로 꺾인 값(작을수록 위험, 0 이상이면 정상): ${worstKneeBack.toFixed(1)}°`);
console.log(`발(발목·발끝) 높이 범위: ${footMinY.toFixed(3)} ~ ${footMaxY.toFixed(3)} m`);
console.log(`발 앞뒤 도달 범위: ${stepBack.toFixed(3)} ~ ${stepForward.toFixed(3)} m (발이 그리는 폭 ≈ ${span.toFixed(3)} m)`);
console.log(`딛는 동안 발이 뒤로 지나간 거리(실제 한 걸음) ≈ ${stanceSpan.toFixed(3)} m`);
/* 몸통 기울기 — 골반 → 머리 (척추·가슴 회전이 모두 담깁니다) */
const leanOf = (frame: (typeof frames)[number]) => {
  const j = frame.joints;
  const dy = Math.max(0.001, j.head[1] - j.hips[1]);
  return (Math.atan((j.head[0] - j.hips[0]) / dy) * 180) / Math.PI;
};
const leans = frames.map(leanOf);
console.log(
  `몸통 기울기(골반→머리) = ${Math.min(...leans).toFixed(1)}° ~ ${Math.max(...leans).toFixed(1)}° ` +
    `(>0 앞으로 / <0 뒤로 — 뒤로 젖힌 값이 나오면 결함)`,
);

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ gender, frames, worstKneeBack, footMinY, footMaxY, span }, null, 1));
console.log(`\n옆모습 좌표 → ${out}`);

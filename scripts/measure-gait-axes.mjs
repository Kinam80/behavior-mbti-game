/**
 * 🚶 v3.16.2 — VRM 뼈의 **실제 회전축 부호**를 GLB 파일에서 직접 잽니다.
 *
 * 왜: `set("leftLowerLeg", +각)` 이 무릎을 **뒤로** 굽히는지 **앞으로** 꺾는지
 * 화면 없이 확인할 수 없어서(정면 사진만 보고 넘겼던 것이 v3.16.1 결함의 원인),
 * rest 자세의 월드 변환에서 뼈 로컬 X축과 다리 방향을 재어 부호를 정합니다.
 *
 * 실행: node scripts/measure-gait-axes.mjs [boy|girl]
 */
import fs from "node:fs";
import * as THREE from "three";

const gender = process.argv[2] ?? "boy";
const file = `public/avatars/taerin-${gender}.vrm`;
const buf = fs.readFileSync(file);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));

const humanBones = json.extensions.VRM.humanoid.humanBones;
const boneNode = new Map(humanBones.map((b) => [b.bone, b.node]));

/* 부모 → 자식 */
const parentOf = new Map();
json.nodes.forEach((node, i) => {
  for (const child of node.children ?? []) parentOf.set(child, i);
});

/** 노드의 월드(씬) 행렬 — rest TRS 그대로 */
const worldMatrix = new Map();
function worldOf(index) {
  if (worldMatrix.has(index)) return worldMatrix.get(index);
  const node = json.nodes[index];
  const m = new THREE.Matrix4();
  const t = new THREE.Vector3().fromArray(node.translation ?? [0, 0, 0]);
  const r = node.rotation ? new THREE.Quaternion().fromArray(node.rotation) : new THREE.Quaternion();
  const s = new THREE.Vector3().fromArray(node.scale ?? [1, 1, 1]);
  m.compose(t, r, s);
  const parent = parentOf.get(index);
  if (parent !== undefined) m.premultiply(worldOf(parent));
  worldMatrix.set(index, m);
  return m;
}

const nodeWorld = (bone) => {
  const index = boneNode.get(bone);
  if (index === undefined) return null;
  return {
    index,
    pos: new THREE.Vector3().setFromMatrixPosition(worldOf(index)),
    quat: new THREE.Quaternion().setFromRotationMatrix(worldOf(index)),
  };
};

const dir = (a, b) => {
  const A = nodeWorld(a);
  const B = nodeWorld(b);
  if (!A || !B) return null;
  return B.pos.clone().sub(A.pos).normalize();
};

/**
 * `bone` 을 **로컬 X축**으로 +0.3rad 돌렸을 때, 그 자식 쪽(뼈대 끝)이
 * 몸의 앞(+)/뒤(-) 방향으로 얼마나 움직이는지 잽니다.
 */
function probe(bone, endBone, label) {
  const B = nodeWorld(bone);
  const E = nodeWorld(endBone);
  if (!B || !E) return null;
  const rest = E.pos.clone().sub(B.pos);
  const axisWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(B.quat).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(axisWorld, 0.3);
  const moved = rest.clone().applyQuaternion(q);
  const delta = moved.clone().sub(rest);
  const facing = facingVector();
  const up = new THREE.Vector3(0, 1, 0);
  console.log(
    `${label.padEnd(22)} axis(+X world)=(${axisWorld.toArray().map((v) => v.toFixed(2)).join(",")}) ` +
      `forward=${delta.dot(facing).toFixed(3)} up=${delta.dot(up).toFixed(3)} ` +
      `|axis|=(${axisWorld.length().toFixed(2)})`,
  );
  return { forward: delta.dot(facing), up: delta.dot(up) };
}

/** 몸이 보는 방향 — 발목 → 발끝 */
function facingVector() {
  const ankle = nodeWorld("leftFoot");
  const toe = nodeWorld("leftToes");
  if (!ankle || !toe) return new THREE.Vector3(0, 0, 1);
  return toe.pos.clone().sub(ankle.pos).setY(0).normalize();
}

console.log(`\n=== ${gender} (${file}) ===`);
const facing = facingVector();
console.log(`facing(발목→발끝) = (${facing.toArray().map((v) => v.toFixed(3)).join(",")})`);
console.log(`hips pos = (${nodeWorld("hips")?.pos.toArray().map((v) => v.toFixed(3)).join(",")})`);

console.log("\n[다리] +0.3rad 를 걸었을 때 뼈대 끝이 앞(+)으로 가는가?");
probe("leftUpperLeg", "leftLowerLeg", "leftUpperLeg +X");
probe("leftLowerLeg", "leftFoot", "leftLowerLeg +X");
probe("leftFoot", "leftToes", "leftFoot +X");
probe("rightUpperLeg", "rightLowerLeg", "rightUpperLeg +X");
probe("rightLowerLeg", "rightFoot", "rightLowerLeg +X");

console.log("\n[몸통] +0.3rad 를 걸었을 때 위쪽 뼈대가 앞(+)으로 가는가?");
probe("hips", "spine", "hips +X");
probe("spine", "chest", "spine +X");
probe("chest", "neck", "chest +X");

console.log("\n[팔] +0.3rad (월드 좌우축 아님·로컬 X) — 참고");
probe("leftUpperArm", "leftLowerArm", "leftUpperArm +X");
probe("leftLowerArm", "leftHand", "leftLowerArm +X");

/* 뼈 로컬 X축이 월드 어느 축인지 (VRM0 는 팔이 내려가 있지 않고 T포즈) */
for (const bone of ["leftUpperLeg", "leftLowerLeg", "leftFoot", "spine", "chest"]) {
  const B = nodeWorld(bone);
  if (!B) continue;
  const x = new THREE.Vector3(1, 0, 0).applyQuaternion(B.quat);
  const y = new THREE.Vector3(0, 1, 0).applyQuaternion(B.quat);
  console.log(
    `${bone.padEnd(14)} localX→(${x.toArray().map((v) => v.toFixed(2)).join(",")}) ` +
      `localY→(${y.toArray().map((v) => v.toFixed(2)).join(",")})`,
  );
}

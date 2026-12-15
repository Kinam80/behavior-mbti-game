/**
 * 🧍 v3.10.0 — `.vrm` 의 **머리·얼굴·몸** 상자를 GLB JSON 접근자(POSITION min/max)로 읽습니다.
 *
 *   node scripts/vrm-boxes.mjs
 *
 * VRoid 는 바인드 포즈 그대로 정점을 구워 두므로 접근자 min/max 가 곧 모델 좌표 상자입니다.
 * 머리카락 스타일·얼굴 소품을 **추측하지 않고** 이 숫자에 맞춰 붙이는 데 씁니다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readGlbJson(path) {
  const buffer = readFileSync(path);
  let offset = 12;
  while (offset < buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (type === 0x4e4f534a) return JSON.parse(buffer.slice(start, start + length).toString("utf8"));
    offset = start + length;
  }
  throw new Error("JSON 청크 없음: " + path);
}

function union(target, box) {
  if (!box) return target;
  if (!target) return { min: [...box.min], max: [...box.max] };
  for (let index = 0; index < 3; index += 1) {
    target.min[index] = Math.min(target.min[index], box.min[index]);
    target.max[index] = Math.max(target.max[index], box.max[index]);
  }
  return target;
}

const round = (value) => Number(value.toFixed(4));

for (const name of ["taerin-girl.vrm", "taerin-boy.vrm"]) {
  const json = readGlbJson(resolve("public/avatars", name));
  const meshes = json.meshes ?? [];
  const materials = json.materials ?? [];
  const accessors = json.accessors ?? [];
  const nodes = json.nodes ?? [];

  const groups = { hair: null, hairBack: null, face: null, body: null, tops: null, bottoms: null, shoes: null };
  const perMaterial = [];

  nodes.forEach((node) => {
    if (typeof node.mesh !== "number") return;
    const mesh = meshes[node.mesh];
    for (const primitive of mesh.primitives ?? []) {
      const material = materials[primitive.material] ?? {};
      const label = String(material.name ?? "");
      const accessor = accessors[primitive.attributes?.POSITION];
      if (!accessor?.min || !accessor?.max) continue;
      const box = { min: accessor.min.map(Number), max: accessor.max.map(Number) };
      perMaterial.push({ label, node: node.name, box });
      if (/HairBack/i.test(label)) groups.hairBack = union(groups.hairBack, box);
      else if (/HAIR/i.test(label)) groups.hair = union(groups.hair, box);
      else if (/_FACE|Face/i.test(label)) groups.face = union(groups.face, box);
      else if (/Body_00_SKIN/i.test(label)) groups.body = union(groups.body, box);
      else if (/Tops/i.test(label)) groups.tops = union(groups.tops, box);
      else if (/Bottoms/i.test(label)) groups.bottoms = union(groups.bottoms, box);
      else if (/Shoes/i.test(label)) groups.shoes = union(groups.shoes, box);
    }
  });

  console.log(`\n=== ${name} ===`);
  for (const [key, box] of Object.entries(groups)) {
    if (!box) {
      console.log(`- ${key}: 없음`);
      continue;
    }
    const size = [box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]].map(round);
    console.log(
      `- ${key}: min(${box.min.map(round).join(", ")}) max(${box.max.map(round).join(", ")}) size(${size.join(", ")}) mid(${((box.min[0] + box.max[0]) / 2).toFixed(4)}, ${((box.min[1] + box.max[1]) / 2).toFixed(4)}, ${((box.min[2] + box.max[2]) / 2).toFixed(4)})`,
    );
  }

  /* 사람 뼈의 모델 좌표(부모 변환 누적) */
  const vrm = json.extensions?.VRM ?? {};
  const parents = new Map();
  nodes.forEach((node, index) => (node.children ?? []).forEach((child) => parents.set(child, index)));
  const worldOf = (index) => {
    const chain = [];
    let cursor = index;
    while (typeof cursor === "number") {
      chain.unshift(cursor);
      cursor = parents.get(cursor);
    }
    const out = [0, 0, 0];
    const apply = (node) => {
      const t = node.translation ?? [0, 0, 0];
      const r = node.rotation ?? [0, 0, 0, 1];
      const s = node.scale ?? [1, 1, 1];
      /* 회전은 대부분 단위행렬이지만, 있으면 적용합니다(쿼터니언) */
      let [x, y, z] = [out[0] * s[0], out[1] * s[1], out[2] * s[2]];
      const [qx, qy, qz, qw] = r;
      const ix = qw * x + qy * z - qz * y;
      const iy = qw * y + qz * x - qx * z;
      const iz = qw * z + qx * y - qy * x;
      const iw = -qx * x - qy * y - qz * z;
      x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
      y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
      z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
      out[0] = x + t[0];
      out[1] = y + t[1];
      out[2] = z + t[2];
    };
    chain.forEach((indexInChain) => apply(nodes[indexInChain]));
    return out.map(round);
  };
  const wanted = ["head", "neck", "chest", "upperChest", "spine", "hips", "leftUpperArm", "rightUpperArm", "leftLowerArm", "rightLowerArm", "leftUpperLeg", "rightUpperLeg"];
  const byBone = {};
  for (const entry of vrm.humanoid?.humanBones ?? []) byBone[entry.bone] = entry.node;
  console.log(
    "- bones:",
    wanted
      .filter((bone) => typeof byBone[bone] === "number")
      .map((bone) => `${bone}(${worldOf(byBone[bone]).join(", ")})`)
      .join(" · "),
  );
}

/**
 * 🧍 v3.9.1 — VRM 파일의 실제 노드/메쉬/머티리얼/사람 뼈 이름을 확인하는 검사 스크립트.
 *
 * `node scripts/vrm-inspect.mjs` — public/avatars/*.vrm 을 GLB 컨테이너로 읽어
 * JSON 청크만 해석합니다(three 없이, 네트워크 없이).
 *
 * 옷·머리·소품을 VRM 재질/뼈에 실제로 입히려면 이름을 추측하지 않고 이 목록을 보고 붙입니다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readGlbJson(path) {
  const buffer = readFileSync(path);
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error("GLB 가 아닙니다: " + path);
  const version = buffer.readUInt32LE(4);
  let offset = 12;
  while (offset < buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (type === 0x4e4f534a) {
      return { version, json: JSON.parse(buffer.slice(start, start + length).toString("utf8")) };
    }
    offset = start + length;
  }
  throw new Error("JSON 청크를 찾지 못했습니다: " + path);
}

for (const name of ["taerin-girl.vrm", "taerin-boy.vrm"]) {
  const path = resolve("public/avatars", name);
  const { version, json } = readGlbJson(path);
  const nodes = json.nodes ?? [];
  const meshes = json.meshes ?? [];
  const materials = json.materials ?? [];
  const vrm = json.extensions?.VRM ?? {};
  const spec = json.extensions?.VRMC_vrm ?? {};
  const humanBones = vrm.humanoid?.humanBones ?? [];
  const bones = humanBones.map((entry) => `${entry.bone}=${nodes[entry.node]?.name ?? "?"}`);
  console.log(`\n=== ${name} (glb v${version}) ===`);
  console.log("generator:", json.asset?.generator, "| VRM ext:", Object.keys(json.extensions ?? {}).join(","));
  console.log("meta:", JSON.stringify(vrm.meta ?? spec.meta ?? {}));
  console.log(`nodes ${nodes.length} / meshes ${meshes.length} / materials ${materials.length}`);
  console.log("\n-- nodes (이름 | mesh | children) --");
  nodes.forEach((node, index) => {
    const mesh = typeof node.mesh === "number" ? `mesh:${node.mesh}(${meshes[node.mesh]?.name ?? ""})` : "";
    const skin = typeof node.skin === "number" ? `skin:${node.skin}` : "";
    console.log(`${String(index).padStart(3)} ${node.name ?? "(무명)"} ${mesh} ${skin}`);
  });
  console.log("\n-- materials --");
  materials.forEach((material, index) => {
    const pbr = material.pbrMetallicRoughness ?? {};
    const base = pbr.baseColorFactor ? pbr.baseColorFactor.map((v) => Number(v.toFixed(3))).join(",") : "-";
    console.log(
      `${String(index).padStart(2)} ${material.name ?? "(무명)"} | base ${base} | tex ${pbr.baseColorTexture ? "O" : "-"} | alpha ${material.alphaMode ?? "OPAQUE"}`,
    );
  });
  console.log("\n-- mesh primitives → material --");
  meshes.forEach((mesh, index) => {
    const used = (mesh.primitives ?? []).map((primitive) => {
      const material = materials[primitive.material];
      return `${primitive.material}:${material?.name ?? "-"}`;
    });
    console.log(`${index} ${mesh.name ?? ""} → ${used.join(", ")}`);
  });
  console.log("\n-- humanBones --");
  console.log(bones.join(", "));
}

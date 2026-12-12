/**
 * 🗡️ 필드 손 도구 — 칼·곡괭이·도끼·낚싯대가 실제로 만들어지는지 확인합니다.
 *
 * 화면(WebGL) 없이 Three 의 장면 그래프만 확인합니다 — jsdom 에서도 됩니다.
 * 규칙: 그립이 원점, 날·머리는 +y 위쪽, `hand` 는 빈 그룹(맨손).
 */

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TOOL_TILT, buildFieldTool } from "./taerinFieldTools";

function boxOf(group: THREE.Group): THREE.Box3 {
  return new THREE.Box3().setFromObject(group);
}

describe("필드 손 도구 3D", () => {
  it("네 가지 도구와 맨손을 만들 수 있다 — 각각 다른 모양", () => {
    const sizes = new Map<string, number>();
    for (const kind of ["sword", "pickaxe", "axe", "rod", "hand"] as const) {
      const tool = buildFieldTool(kind);
      expect(tool.userData.tool).toBe(kind);
      expect(tool.name).toBe(`taerin-tool:${kind}`);
      let meshes = 0;
      tool.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes += 1;
      });
      if (kind === "hand") {
        expect(meshes).toBe(0);
        continue;
      }
      expect(meshes, kind).toBeGreaterThan(0);
      sizes.set(kind, Math.round(boxOf(tool).getSize(new THREE.Vector3()).y * 100));
    }
    // 낚싯대가 가장 길고, 칼·곡괭이·도끼는 손 하나 크기 안팎
    expect(sizes.get("rod")!).toBeGreaterThan(sizes.get("sword")!);
    for (const kind of ["sword", "pickaxe", "axe"] as const) {
      expect(sizes.get(kind)!).toBeGreaterThan(30);
      expect(sizes.get(kind)!).toBeLessThan(90);
    }
  });

  it("도구는 그립(0)에서 위로 자라고, 손에서 **앞(+z)** 으로 기울어진다(역수 그립 금지)", () => {
    for (const kind of ["sword", "pickaxe", "axe", "rod"] as const) {
      const tool = buildFieldTool(kind);
      const box = boxOf(tool);
      // 손이 쥐는 자리가 원점 근처 — 아래로는 조금만 내려갑니다(폼멜·손잡이 끝)
      expect(box.min.y, kind).toBeGreaterThan(-0.12);
      expect(box.max.y, kind).toBeGreaterThan(0.3);
      /*
       * 2026-12-13 사용자 피드백: "칼을 역수로 쥐고 때린다 — 칼날이 정면을 향하게".
       * 모델은 +y 로 자라므로, 팔(아래로 늘어진)에 붙일 때 rotation.x 를 90° 가까이 주어야
       * 날이 **앞(+z)** 을 향합니다. 예전 -0.16 은 뒤로 눕힌 역수 그립이었습니다.
       */
      expect(TOOL_TILT[kind], kind).toBeGreaterThan(1);
      expect(TOOL_TILT[kind], kind).toBeLessThan(Math.PI / 2);
    }
    expect(TOOL_TILT.hand).toBe(0);
  });

  it("손에서 날이 앞(+z)을 향한다 — 90° 돌렸을 때 검끝이 몸 앞쪽", () => {
    const tool = buildFieldTool("sword");
    tool.rotation.x = TOOL_TILT.sword;
    tool.updateMatrixWorld(true);
    const tip = new THREE.Vector3(0, 0.64, 0).applyEuler(tool.rotation);
    expect(tip.z).toBeGreaterThan(0.5);
    expect(tip.y).toBeLessThan(0.3);
  });

  it("도구마다 색이 구워진 재질 하나로 합쳐진다(그리기 호출 1회)", () => {
    for (const kind of ["sword", "pickaxe", "axe", "rod"] as const) {
      const tool = buildFieldTool(kind);
      const meshes: THREE.Mesh[] = [];
      tool.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child);
      });
      for (const mesh of meshes) {
        expect(Array.isArray(mesh.material)).toBe(false);
        const material = mesh.material as THREE.Material;
        expect(material).toBeInstanceOf(THREE.MeshLambertMaterial);
        expect(mesh.geometry.getAttribute("color")).toBeDefined();
      }
      // 컬링을 끄면 손에서 휘두를 때 날이 사라지지 않습니다
      expect(meshes.every((mesh) => mesh.frustumCulled === false)).toBe(true);
    }
  });
});

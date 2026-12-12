/**
 * 🧭 길 안내 — 목표 핀과 바닥 화살표가 **내 자리와 목표 사이**에 놓이는지.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createGuide } from "./taerinGuide3D";

describe("길 안내", () => {
  it("목표가 없으면 아무것도 보이지 않는다", () => {
    const guide = createGuide();
    expect(guide.group.visible).toBe(false);
    guide.update(0.016, { x: 0, z: 0 });
    expect(guide.group.visible).toBe(false);
    guide.dispose();
  });

  it("목표를 켜면 핀이 서고 화살표가 목표 쪽으로 놓인다", () => {
    const guide = createGuide();
    guide.set({ x: 0, z: -12 });
    guide.update(0.2, { x: 0, z: 0 });
    expect(guide.group.visible).toBe(true);
    const arrows = guide.group.children.filter(
      (child): child is THREE.Mesh => child instanceof THREE.Mesh && child.visible,
    );
    expect(arrows.length).toBeGreaterThan(0);
    for (const arrow of arrows) {
      // 시작점(0,0)과 목표(0,-12) 사이에 있어야 합니다.
      expect(arrow.position.z).toBeLessThan(0);
      expect(arrow.position.z).toBeGreaterThan(-12);
      expect(Math.abs(arrow.position.x)).toBeLessThan(0.01);
    }
    guide.dispose();
  });

  it("목표에 가까워지면 화살표가 사라지고 도착으로 본다", () => {
    const guide = createGuide();
    guide.set({ x: 0, z: -1.2 });
    guide.update(0.2, { x: 0, z: 0 });
    expect(guide.arrived({ x: 0, z: 0 })).toBe(true);
    const visible = guide.group.children.filter(
      (child): child is THREE.Mesh => child instanceof THREE.Mesh && child.visible,
    );
    expect(visible).toHaveLength(0);
    guide.dispose();
  });

  it("거리는 내 자리에서 목표까지의 직선 거리", () => {
    const guide = createGuide();
    guide.set({ x: 3, z: 4 });
    expect(guide.distance({ x: 0, z: 0 })).toBeCloseTo(5, 5);
    guide.set(null);
    expect(guide.distance({ x: 0, z: 0 })).toBe(Number.POSITIVE_INFINITY);
    guide.dispose();
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./taerinAvatar";
import {
  UMBRELLA_COLORS,
  buildAvatarFigure,
  buildKid,
  makeUmbrella,
  umbrellaColorFor,
} from "./taerinWorldArt";

/**
 * 🌂 3D 우산 — 비가 오면 인형들이 머리 위로 펴고, 갤 때는 접혀 있어야 합니다.
 * 손 소품(우산·풍선·꽃·동화책)도 인형 손에 그대로 붙는지 확인합니다.
 */

const parts = (over: Record<string, string>) => ({ ...AVATAR_DEFAULT_PARTS, ...over });

function meshCount(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) count += 1;
  });
  return count;
}

describe("3D 우산", () => {
  it("지붕·살대·손잡이를 가진 우산을 만든다", () => {
    const umbrella = makeUmbrella("#ffd166");
    expect(meshCount(umbrella)).toBeGreaterThan(4);
    // 지붕은 머리 위(1.5칸)보다 높이 있습니다
    const box = new THREE.Box3().setFromObject(umbrella);
    expect(box.max.y).toBeGreaterThan(1.9);
    expect(box.min.y).toBeLessThan(0.8);
  });

  it("투명 우산은 비치는 재질로 만든다", () => {
    const clear = makeUmbrella("#eaf8ff", { clear: true });
    let transparent = 0;
    clear.traverse((node) => {
      const material = (node as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined;
      if (material?.transparent) transparent += 1;
    });
    expect(transparent).toBeGreaterThan(0);
  });

  it("우산 색은 캐릭터마다 정해져 있고 같은 아바타는 늘 같다", () => {
    const girl = parts({ outfitColor: "pink" });
    expect(UMBRELLA_COLORS).toContain(umbrellaColorFor(girl) as (typeof UMBRELLA_COLORS)[number]);
    expect(umbrellaColorFor(girl)).toBe(umbrellaColorFor({ ...girl }));
  });

  it("인형은 우산을 접은 채로 만들고, 우산 소품을 고르면 펴 든다", () => {
    const plain = buildAvatarFigure(parts({ hand: "none" }), false);
    expect(plain.umbrella.visible).toBe(false);

    const withProp = buildAvatarFigure(parts({ hand: "umbrella" }), false);
    expect(withProp.umbrella.visible).toBe(true);
  });

  it("길을 걷는 아이도 접힌 우산을 들고 있다", () => {
    const kid = buildKid("#ffd166", "#4a3f3a", "#ffd6bf", "#ff9ec4");
    expect(kid.umbrella.visible).toBe(false);
    expect(meshCount(kid.umbrella)).toBeGreaterThan(4);
  });

  it("모든 손 소품이 인형에 붙는다", () => {
    for (const option of AVATAR_OPTIONS.hand) {
      const figure = buildAvatarFigure(parts({ hand: option.id }), false);
      expect(meshCount(figure.root)).toBeGreaterThan(10);
    }
  });
});

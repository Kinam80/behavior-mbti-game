// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  AVATAR_DEFAULT_PARTS,
  AVATAR_OPTIONS,
  guessGender,
  randomAvatar,
  sanitizeAvatar,
  withGender,
} from "./taerinAvatar";
import { buildAvatarFigure } from "./taerinWorldArt";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TaerinAvatarArt } from "../components/TaerinAvatarArt";
import { WORLD_PLACES, clampWalk, doorStepFor, mapPercent, VILLAGE_FAR_Z, VILLAGE_NEAR_Z } from "./taerinWorldPlaces";

/**
 * 🧑‍🎨 남녀 아바타 — 꾸미기에서 고른 성별·머리·옷·색·소품이 3D 인형에 그대로 입혀지는지.
 */

function colorsOf(root: THREE.Object3D): Set<string> {
  const found = new Set<string>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    const material = mesh.material as THREE.MeshLambertMaterial | undefined;
    if (material && material.color) found.add(material.color.getHexString());
  });
  return found;
}

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) count += 1;
  });
  return count;
}

const parts = (over: Record<string, string>) => ({ ...AVATAR_DEFAULT_PARTS, ...over });

describe("성별 아바타", () => {
  it("여자에서 남자로 바꾸면 기본 머리·옷이 함께 바뀐다 (원본은 그대로)", () => {
    const girl = { ...AVATAR_DEFAULT_PARTS };
    const boy = withGender(girl, "boy");
    expect(boy.gender).toBe("boy");
    expect(boy.hair).toBe("short");
    // 👕 v3.9.6 — 기본 아바타는 여자·남자 모두 **흰 티 + 바지**(사용자 확정)
    expect(boy.outfit).toBe("tee");
    expect(girl.gender).toBe("girl");
    expect(girl.hair).toBe("long");
  });

  it("직접 고른 머리·옷은 성별을 바꿔도 덮어쓰지 않는다", () => {
    const custom = parts({ hair: "twin", outfit: "dress" });
    const boy = withGender(custom, "boy");
    expect(boy.hair).toBe("twin");
    expect(boy.outfit).toBe("dress");
    expect(boy.gender).toBe("boy");
  });

  it("성별이 없던 예전 아바타는 머리 모양으로 성별을 읽는다", () => {
    const legacy = { ...AVATAR_DEFAULT_PARTS, gender: undefined } as unknown as Record<string, unknown>;
    expect(guessGender(legacy)).toBe("girl");
    expect(guessGender({ ...legacy, hair: "short" } as never)).toBe("boy");
    expect(sanitizeAvatar(legacy).parts.gender).toBe("girl");
    expect(sanitizeAvatar({ ...legacy, hair: "short" }).parts.gender).toBe("boy");
  });

  it("랜덤 아바타도 여자·남자 중 하나를 고른다", () => {
    for (let i = 0; i < 20; i += 1) {
      expect(["girl", "boy"]).toContain(randomAvatar().parts.gender);
    }
  });

  it("성별 선택지는 화면 맨 앞에 있다", () => {
    expect(AVATAR_OPTIONS.gender.map((option) => option.id)).toEqual(["girl", "boy"]);
    expect(AVATAR_OPTIONS.gender.map((option) => option.label)).toEqual(["여자", "남자"]);
  });
});

describe("3D 인형에 아바타가 그대로 입혀진다", () => {
  const hairs = AVATAR_OPTIONS.hair.map((option) => option.id);
  const outfits = AVATAR_OPTIONS.outfit.map((option) => option.id);
  const accessories = AVATAR_OPTIONS.accessory.map((option) => option.id);

  it("모든 머리·옷·소품이 3D 로 만들어진다 (여자·남자 모두)", () => {
    // 파츠를 하나씩 갈아 끼워 본다 — 조합 전체(수천 개)를 다 만들면 느려서 파츠별로 확인합니다.
    for (const gender of ["girl", "boy"] as const) {
      for (const hair of hairs) {
        const figure = buildAvatarFigure(parts({ gender, hair }), false);
        expect(countMeshes(figure.root)).toBeGreaterThan(8);
        expect(figure.legs).toHaveLength(2);
        expect(figure.arms).toHaveLength(2);
      }
      for (const outfit of outfits) {
        const figure = buildAvatarFigure(parts({ gender, outfit }), false);
        expect(countMeshes(figure.root)).toBeGreaterThan(8);
        expect(figure.legs).toHaveLength(2);
      }
      for (const accessory of accessories) {
        const figure = buildAvatarFigure(parts({ gender, accessory }), false);
        expect(countMeshes(figure.root)).toBeGreaterThan(8);
      }
      for (const back of AVATAR_OPTIONS.back.map((option) => option.id)) {
        const figure = buildAvatarFigure(parts({ gender, back }), false);
        expect(countMeshes(figure.root)).toBeGreaterThan(8);
      }
      for (const hand of AVATAR_OPTIONS.hand.map((option) => option.id)) {
        const figure = buildAvatarFigure(parts({ gender, hand }), false);
        expect(countMeshes(figure.root)).toBeGreaterThan(8);
      }
    }
  });

  it("고른 머리색·옷색이 실제 재질 색으로 들어간다", () => {
    const figure = buildAvatarFigure(
      parts({ gender: "girl", hairColor: "silver", outfitColor: "red" }),
      false,
    );
    const colors = colorsOf(figure.root);
    expect(colors.has("cfd3dd")).toBe(true); // 은발
    expect(colors.has("e05a5e")).toBe(true); // 빨강 옷
  });

  it("성별에 따라 어깨 폭이 다르다 (남자 쪽이 조금 넓다)", () => {
    const girl = buildAvatarFigure(parts({ gender: "girl" }), false);
    const boy = buildAvatarFigure(parts({ gender: "boy" }), false);
    const girlShoulder = Math.abs(girl.arms[0].position.x);
    const boyShoulder = Math.abs(boy.arms[0].position.x);
    expect(boyShoulder).toBeGreaterThan(girlShoulder);
  });

  it("교복은 여자면 치마, 남자면 바지로 그려진다", () => {
    const girl = buildAvatarFigure(parts({ gender: "girl", outfit: "sailor" }), false);
    const boy = buildAvatarFigure(parts({ gender: "boy", outfit: "sailor" }), false);
    expect(countMeshes(girl.root)).toBeGreaterThan(countMeshes(boy.root));
  });

  it("왕관·한복 같은 태린 전용 파츠도 3D 에 나온다", () => {
    const plain = buildAvatarFigure(parts({ accessory: "none", outfit: "dress" }), false);
    const princess = buildAvatarFigure(parts({ accessory: "crown", outfit: "hanbok" }), false);
    expect(countMeshes(princess.root)).toBeGreaterThan(countMeshes(plain.root));
    const colors = colorsOf(princess.root);
    expect(colors.has("ffd166")).toBe(true); // 왕관 금색
  });
});


describe("남자 아바타 외모 (2026-12-10 피드백)", () => {
  const legColors = (gender: "girl" | "boy", outfit: string): Set<string> => {
    const figure = buildAvatarFigure(parts({ gender, outfit }), false);
    const found = new Set<string>();
    for (const leg of figure.legs) {
      leg.traverse((node) => {
        const mesh = node as THREE.Mesh;
        const material = mesh.material as THREE.MeshLambertMaterial | undefined;
        if (material && material.color) found.add(material.color.getHexString());
      });
    }
    return found;
  };

  it("3D 남자 얼굴에는 분홍 볼터치가 없고 여자에게만 있다", () => {
    const girl = colorsOf(buildAvatarFigure(parts({ gender: "girl" }), false).root);
    const boy = colorsOf(buildAvatarFigure(parts({ gender: "boy" }), false).root);
    expect(girl.has("ff9db0")).toBe(true);
    expect(boy.has("ff9db0")).toBe(false);
  });

  it("3D 남자 바지는 다리 끝까지 덮인다 — 원피스(남자)도 맨다리가 아니다", () => {
    const boy = legColors("boy", "dress");
    const girl = legColors("girl", "dress");
    expect(girl.has("ffd6bf")).toBe(true); // 여자 원피스는 다리가 보인다
    expect(boy.has("ffd6bf")).toBe(false); // 남자는 피부가 드러나지 않는다
    expect(boy.size).toBeGreaterThan(0);
  });

  it("남자에게 어울리는 머리(숏컷·가르마 펌)를 고를 수 있다", () => {
    expect(AVATAR_OPTIONS.hair.map((option) => option.id)).toContain("swept");
    for (const hair of ["short", "swept"]) {
      const figure = buildAvatarFigure(parts({ gender: "boy", hair }), false);
      expect(countMeshes(figure.root)).toBeGreaterThan(12);
    }
  });

  it("2D 남자 얼굴 — 분홍 볼터치 없이 굵은 눈썹", () => {
    const boy = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "boy" }), decorative: true }),
    );
    const girl = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "girl" }), decorative: true }),
    );
    expect(boy).not.toContain("#ff9fb3");
    expect(girl).toContain("#ff9fb3");
    expect(boy).toContain('stroke-width="2.7"'); // 굵은 눈썹
  });

  it("2D 남자 후드티 — 맨다리 대신 긴 바지를 그린다", () => {
    const boy = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "boy", outfit: "hoodie" }), decorative: true }),
    );
    expect(boy).toContain("#4b5b7a"); // 청바지
    const girl = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "girl", outfit: "hoodie" }), decorative: true }),
    );
    expect(girl).not.toContain("#4b5b7a");
  });

  it("2D 숏컷은 민머리가 아니라 앞머리·옆머리가 있는 모양", () => {
    const short = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "boy", hair: "short" }), decorative: true }),
    );
    const swept = renderToStaticMarkup(
      createElement(TaerinAvatarArt, { parts: parts({ gender: "boy", hair: "swept" }), decorative: true }),
    );
    expect(short).not.toBe(swept);
    expect(short.length).toBeGreaterThan(1500);
  });
});

describe("마을 지도 좌표", () => {
  it("지도는 위가 먼 쪽, 아래가 가까운 쪽이다", () => {
    const near = mapPercent(0, VILLAGE_NEAR_Z).top;
    const far = mapPercent(0, VILLAGE_FAR_Z).top;
    expect(far).toBeLessThan(near);
    expect(near).toBeGreaterThan(80);
    expect(far).toBeLessThan(20);
  });

  it("왼쪽이 -x, 오른쪽이 +x", () => {
    expect(mapPercent(-5, 0).left).toBeLessThan(mapPercent(5, 0).left);
  });

  it("건물 앞에 서는 자리는 문 앞이고, 걸을 수 있는 범위 안이다", () => {
    for (const place of WORLD_PLACES) {
      const step = doorStepFor(place);
      expect(step).toEqual(clampWalk(step.x, step.z));
      // 2026-12-10 오픈월드: 건물 문 앞으로 직접 걸어갈 수 있습니다.
      if (place.blocker) {
        expect(Math.abs(step.x - place.x)).toBeLessThan(place.blocker.hw + 1);
        expect(Math.abs(step.z - place.z)).toBeLessThan(place.blocker.hd + 2);
        expect(step.z).toBeGreaterThan(place.z);
      }
    }
  });
});

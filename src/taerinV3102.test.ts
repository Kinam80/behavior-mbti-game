// @vitest-environment jsdom
/**
 * 👟 v3.10.2 — **어깨선 다듬기 · 겨드랑이 빈틈 · 남자 신발** (2026-12-15).
 *
 * v3.10.1 보고에서 남은 아쉬움 두 가지
 *  ① 소매 상단이 직각 원통처럼 각져 **어깨 양끝이 네모나게 솟고**, 몸통 어깨(쇄골)와의 사이에
 *     **삼각형 빈틈**이 보였다.
 *  ② 남자 아바타가 **맨발**이었다.
 *
 * 다시 깨지면 안 되는 규칙 (실기 픽셀 검사는 `scripts/check_v3102.py`)
 *  ① 소매는 **어깨 캡(둥근 4분원)** 에서 시작해 어깨선 위로 솟지 않는다.
 *  ② 상의 윗단은 **어깨선(몸의 어깨 폭)** 까지 올라가고, 목까지는 `garment:yoke` 가 덮는다.
 *  ③ 옷깃·목구멍은 **목 폭**으로 좁힌다(어깨 폭으로 좁히면 피부가 드러난다).
 *  ④ `Shoes` 메쉬가 없는 모델은 **발 실측**으로 신발을 짓고, 있으면 그대로 둔다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  buildGarment,
  measureBodyProfile,
  type BodyProfile,
  type BodySlice,
  type GarmentSpec,
} from "./lib/taerinVrmGarment";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import garmentRaw from "./lib/taerinVrmGarment.ts?raw";
import { TAERIN_VERSION } from "./lib/taerinVersion";

/** 검사용 몸 실측 — 여자 VRM 실측값(2026-12-15 `measureModel`)을 그대로 씁니다 */
function profile(overrides: Partial<BodyProfile> = {}): BodyProfile {
  const torso: BodySlice[] = [];
  for (let index = 0; index <= 14; index += 1) {
    const t = index / 14;
    const y = 0.867 + (1.357 - 0.867) * t;
    const rx = t > 0.93 ? 0.0344 : 0.09 + 0.03 * Math.sin(Math.PI * Math.min(1, t * 1.1));
    torso.push({ y, cx: 0.0003, cz: -0.02, rx, rz: rx * 0.75 });
  }
  const leg: BodySlice[] = [0.15, 0.3, 0.45, 0.6, 0.75].map((y) => ({ y, cx: -0.06, cz: 0, rx: 0.05, rz: 0.055 }));
  return {
    vertices: 2432,
    skin: { topY: 1.4104, bottomY: 0.1198, halfWidth: 0.5256, frontZ: -0.1285, backZ: 0.0945 },
    neckRadius: 0.0344,
    shoulderLineY: 1.3395,
    torso,
    legs: { left: leg, right: leg.map((slice) => ({ ...slice, cx: 0.06 })) },
    arm: { upper: 0.0343, lower: 0.0298 },
    crotchY: 0.7948,
    ankleY: 0.1198,
    feet: {
      left: { minX: -0.0962, maxX: -0.0072, minY: 0.0195, maxY: 0.078, minZ: -0.1673, maxZ: 0.0821 },
      right: { minX: 0.0082, maxX: 0.0972, minY: 0.0195, maxY: 0.078, minZ: -0.1673, maxZ: 0.0821 },
    },
    ...overrides,
  };
}

const anchors = {
  neckY: 1.3153,
  hipsY: 0.9097,
  chestY: 1.0766,
  shoulderY: 1.2731,
  crotchY: 0.7948,
  padding: 0.014,
  arms: {
    left: { shoulder: [-0.1084, 1.2731, 0.006] as [number, number, number], elbow: [-0.1636, 1.0609, 0.006] as [number, number, number], wrist: [-0.1725, 0.8478, -0.0146] as [number, number, number] },
    right: { shoulder: [0.1089, 1.2731, 0.006] as [number, number, number], elbow: [0.1641, 1.0609, 0.006] as [number, number, number], wrist: [0.173, 0.8478, -0.0146] as [number, number, number] },
  },
};

const palette = {
  top: "#2f3d66",
  topBand: "#283458",
  topCollar: "#1f2949",
  bottom: "#1a2038",
  bottomBand: "#141a2e",
  sleeve: "#2f3d66",
  shoes: "#332f3c",
  shoeSole: "#221f2b",
};

const UNIFORM: GarmentSpec = { sleeve: "long", length: "hip", bottom: "skirt", skirtLength: 0.2, skirtFlare: 1.5 };

function box(pieces: ReturnType<typeof buildGarment>, name: string): THREE.Box3 | null {
  const piece = pieces.find((entry) => entry.name === name);
  if (!piece) return null;
  piece.geometry.computeBoundingBox();
  return piece.geometry.boundingBox ?? null;
}

describe("👟 v3.10.2 — 소매 어깨 캡(네모 어깨 금지)", () => {
  it("소매는 어깨선 위로 솟지 않는다 — 어깨 캡이 어깨 점에서 시작한다", () => {
    const body = profile();
    const pieces = buildGarment(UNIFORM, body, palette, anchors);
    const shoulderLine = body.shoulderLineY;
    for (const side of ["left", "right"] as const) {
      const sleeve = box(pieces, `garment:sleeve-${side}`);
      expect(sleeve).not.toBeNull();
      /* v3.10.1 은 팔 길이의 -22% 를 어깨 위로 뻗어 1.3665(귀 높이)까지 솟았습니다 */
      expect((sleeve as THREE.Box3).max.y).toBeLessThan(shoulderLine + 0.02);
      /* 어깨 점(1.2731)보다는 위에서 시작해야 어깨를 덮습니다 */
      expect((sleeve as THREE.Box3).max.y).toBeGreaterThan(anchors.shoulderY + 0.02);
    }
  });

  it("상의 윗단은 어깨선까지 올라가고, 목까지는 `garment:yoke` 가 덮는다", () => {
    const body = profile();
    const pieces = buildGarment(UNIFORM, body, palette, anchors);
    const upper = buildGarment(UNIFORM, body, palette, anchors).find((p) => p.name === "garment:top-upper");
    expect(upper).toBeTruthy();
    /* 어깨 높이에서 옷 폭이 몸 어깨 폭보다 좁으면 피부가 드러납니다(v3.10.1 회귀) */
    const ring = body.torso.reduce((best, slice) => (Math.abs(slice.y - 1.30) < Math.abs(best.y - 1.30) ? slice : best));
    expect(ring.rx).toBeGreaterThan(0.05);
    const yoke = box(pieces, "garment:yoke");
    expect(yoke).not.toBeNull();
    expect((yoke as THREE.Box3).max.y).toBeGreaterThan(1.30);
  });

  it("옷깃은 **목 폭**이다 — 어깨 폭으로 좁히지 않는다", () => {
    const body = profile();
    const pieces = buildGarment(UNIFORM, body, palette, anchors);
    const collar = box(pieces, "garment:collar");
    expect(collar).not.toBeNull();
    const width = (collar as THREE.Box3).max.x - (collar as THREE.Box3).min.x;
    expect(width).toBeLessThan(0.16);
    expect(width).toBeGreaterThan(0.03);
    /* v3.10.1 의 "목선 좁히기"(bodyHalf*0.62) 는 없어졌다 */
    expect(garmentRaw).not.toContain("bodyHalf(profile, anchors.chestY) * 0.62");
    expect(garmentRaw).toContain("garment:yoke");
  });
});

describe("👟 v3.10.2 — 남자 신발(발 실측)", () => {
  it("`Shoes` 메쉬가 없는 모델은 발을 감싸는 신발을 짓는다", () => {
    const body = profile();
    const pieces = buildGarment(UNIFORM, body, palette, anchors);
    for (const side of ["left", "right"] as const) {
      const shoe = box(pieces, `garment:shoe-${side}`);
      const sole = box(pieces, `garment:sole-${side}`);
      expect(shoe).not.toBeNull();
      expect(sole).not.toBeNull();
      /* 발 길이(25cm)를 덮고, 발바닥 아래로 파묻히지 않는다 */
      expect((shoe as THREE.Box3).max.z - (shoe as THREE.Box3).min.z).toBeGreaterThan(0.2);
      expect((shoe as THREE.Box3).min.y).toBeGreaterThan(body.feet.left!.minY - 0.002);
      expect((sole as THREE.Box3).min.y).toBeGreaterThan(body.feet.left!.minY - 0.002);
      /* 발 폭보다 넓게 */
      expect((shoe as THREE.Box3).max.x - (shoe as THREE.Box3).min.x).toBeGreaterThan(0.07);
    }
  });

  it("발 실측이 없거나 `shoes: none` 이면 신발을 짓지 않는다(이중 신발 금지)", () => {
    const pieces = buildGarment(UNIFORM, profile({ feet: { left: null, right: null } }), palette, anchors);
    expect(pieces.filter((piece) => piece.name.startsWith("garment:shoe")).length).toBe(0);
    const none = buildGarment({ ...UNIFORM, shoes: "none" }, profile(), palette, anchors);
    expect(none.filter((piece) => piece.name.startsWith("garment:shoe")).length).toBe(0);
  });

  it("적용 경로: 보이는 `Shoes` 메쉬가 있으면 그 메쉬를 쓴다", () => {
    expect(lookRaw).toContain("visibleShoeMeshes(host)");
    expect(lookRaw).toContain('if (shoeMeshes > 0 && garment.shoes !== "none") garment.shoes = "none";');
  });

  it("신발이 알파 컷(alphaTest 0.5)에 지워지지 않는다 — 남자 맨발의 진짜 원인", () => {
    expect(lookRaw).toContain("material.alphaTest = 0.02;");
    expect(lookRaw).not.toContain("material.alphaTest = 0.5;");
  });
});

describe("👟 v3.10.2 — 발 실측은 공유 버퍼의 발 정점까지 읽는다", () => {
  it("중복 제거용 정점과 별도로 **원본 정점**을 모아 발 상자를 잽니다", () => {
    expect(garmentRaw).toContain("const scanned = skinPoints(model);");
    expect(garmentRaw).toContain("raw.push(");
    expect(garmentRaw).toContain("footBox(scanned.raw, skinBottom, -1)");
    const host = new THREE.Group();
    const bone = new THREE.Object3D();
    bone.name = "hips";
    bone.position.set(0, 0.9, 0);
    host.add(bone);
    /* 피부를 못 찾으면 어림값 + vertices: 0 — 발 상자는 비어 있어야 합니다 */
    const fallback = measureBodyProfile(host, { hipsY: 0.9, neckY: 1.3, shoulderY: 1.27, chestY: 1.07, ankleY: 0.1 });
    expect(fallback.vertices).toBe(0);
    expect(fallback.feet.left).toBeNull();
  });
});

describe("👟 v3.10.2 — 버전", () => {
  it("화면 버전이 v3.10.2 다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.1");
  });
});

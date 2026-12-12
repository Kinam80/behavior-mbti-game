/**
 * 🗡️ 태린이 필드 — 아바타 오른손에 드는 **로폴리 3D 도구 4종**(칼·곡괭이·도끼·낚싯대).
 *
 * 2026-12-12 사용자 피드백: "공격할 때 칼을 들고 때리고, 채굴할 때 곡괭이 내리찍고,
 * 나무 벨 때 도끼로 찍고, 낚시할 때 낚싯대 쓰는 실제 3D 손 도구가 있어야 한다."
 *
 * 규칙
 * - 그립(손이 쥐는 곳)이 **원점(0,0,0)**, 날·머리는 **+y 위쪽**으로 자랍니다.
 *   그래야 `figure.arms[1]`(오른팔, 손이 -0.34)에 그대로 붙여 팔을 돌리면 도구가 같이 휩니다.
 * - 외부 모델 없이 기본 도형만 씁니다(마을·필드와 같은 약속).
 * - `hand` 는 **빈 그룹**(맨손) — 덤불·상자처럼 손으로 여는 노드에 씁니다.
 * - 재질은 `mergeParts` 로 정점 색을 구워 **메시 1개**로 합칩니다(도구당 draw call 1).
 */

import * as THREE from "three";
import type { FieldToolKind } from "./taerinFieldAction";
import { box, cone, cyl, mergeParts, part } from "./taerinWorldArt";

/**
 * 손에서 도구가 기울어지는 각도(라디안).
 *
 * 2026-12-13 사용자 피드백: "칼을 역수로 쥐고 때린다 — 칼날이 정면을 향하게".
 * 도구는 그립(원점)에서 **+y** 로 자라고, 팔은 어깨에서 **아래(-y)** 로 늘어져 있습니다.
 * 그래서 rotation.x 를 90° 가까이 주면 +y 축이 **앞(+z)** 으로 돌아가 칼날이 정면을 향합니다.
 * (예전 -0.16 은 칼을 뒤로 눕혀 역수 그립으로 보였습니다.)
 */
export const TOOL_TILT: Record<FieldToolKind, number> = {
  sword: 1.42,
  pickaxe: 1.3,
  axe: 1.28,
  rod: 1.12,
  hand: 0,
};

/**
 * 도구를 몸 바깥으로 살짝 벌리는 각도 — 카메라가 등 뒤에 있어도 날이 몸에 가리지 않게.
 * (2026-12-12: 팔을 내리고 있으면 칼이 몸통 실루엣에 묻혀 안 보였습니다.)
 */
export const TOOL_ROLL: Record<FieldToolKind, number> = {
  sword: -0.3,
  pickaxe: -0.32,
  axe: -0.32,
  rod: -0.18,
  hand: 0,
};

const WOOD = "#8a5a34";
const WOOD_LIGHT = "#c8a97c";
const STEEL = "#c8d0da";
const STEEL_DARK = "#8d95a1";
const GOLD = "#d9b44a";

function buildSword(): THREE.Group {
  const group = new THREE.Group();
  group.add(
    mergeParts(
      [
        cyl(0.026, 0.03, 0.14, "#4a3a2c", { y: 0.02 }, 8),
        part(new THREE.SphereGeometry(0.034, 8, 6), GOLD, { y: -0.055 }),
        box(0.21, 0.032, 0.055, GOLD, { y: 0.1 }),
        box(0.07, 0.44, 0.026, STEEL, { y: 0.35 }),
        // 날의 밝은 선 — 각도에 따라 칼이 번쩍여 보입니다
        box(0.024, 0.42, 0.03, "#f4f8ff", { x: -0.018, y: 0.35 }),
        cone(0.049, 0.13, STEEL, { y: 0.635 }, 4),
      ],
      { flat: true },
    ),
  );
  return group;
}

function buildPickaxe(): THREE.Group {
  const group = new THREE.Group();
  group.add(
    mergeParts(
      [
        cyl(0.024, 0.028, 0.62, WOOD, { y: 0.29 }, 7),
        cyl(0.034, 0.034, 0.05, STEEL_DARK, { y: 0.55 }, 7),
        // 한쪽은 뾰족한 곡괭이, 반대쪽은 납작한 날
        box(0.26, 0.085, 0.085, STEEL, { x: -0.17, y: 0.62, rz: 0.44 }),
        cone(0.05, 0.12, "#e8eef7", { x: -0.31, y: 0.68, rz: -1.13 }, 4),
        box(0.2, 0.1, 0.09, STEEL_DARK, { x: 0.16, y: 0.6, rz: -0.5 }),
        box(0.11, 0.16, 0.09, STEEL, { y: 0.61 }),
      ],
      { flat: true },
    ),
  );
  return group;
}

function buildAxe(): THREE.Group {
  const group = new THREE.Group();
  group.add(
    mergeParts(
      [
        cyl(0.024, 0.028, 0.56, WOOD, { y: 0.26 }, 7),
        box(0.1, 0.18, 0.1, STEEL_DARK, { x: 0.03, y: 0.5 }),
        // 도끼 날 — 옆으로 뻗은 쐐기
        cone(0.15, 0.22, STEEL, { x: 0.19, y: 0.5, rz: -Math.PI / 2 }, 4),
        box(0.13, 0.26, 0.03, "#eef3fa", { x: 0.26, y: 0.5 }),
        box(0.05, 0.1, 0.06, WOOD_LIGHT, { x: 0.03, y: 0.66 }),
      ],
      { flat: true },
    ),
  );
  return group;
}

function buildRod(): THREE.Group {
  const group = new THREE.Group();
  group.add(
    mergeParts(
      [
        cyl(0.028, 0.032, 0.26, WOOD, { y: 0.1 }, 8),
        cyl(0.032, 0.032, 0.03, GOLD, { y: 0.22 }, 8),
        part(new THREE.CylinderGeometry(0.055, 0.055, 0.028, 10), GOLD, { y: 0.19, z: 0.06, rz: Math.PI / 2 }),
        // 낚싯대 — 살짝 앞으로 기울어 뻗은 긴 대
        cyl(0.008, 0.016, 0.9, WOOD_LIGHT, { x: -0.045, y: 0.75, rz: 0.1 }, 6),
        cyl(0.006, 0.009, 0.36, "#f0e6d2", { x: -0.135, y: 1.32, rz: 0.1 }, 5),
      ],
      { flat: true },
    ),
  );
  // 낚싯줄 + 찌 — 대 끝에서 아래로 가볍게 늘어집니다
  group.add(
    mergeParts(
      [
        box(0.006, 0.34, 0.006, "#f2f6ff", { x: -0.155, y: 1.16, z: 0.005 }),
        part(new THREE.SphereGeometry(0.036, 8, 6), "#e05b74", { x: -0.155, y: 0.98 }),
        part(new THREE.SphereGeometry(0.024, 8, 6), "#ffffff", { x: -0.155, y: 1.0 }),
      ],
      { flat: true },
    ),
  );
  group.scale.setScalar(0.86);
  return group;
}

/**
 * 도구 하나를 만듭니다. `hand` 는 아무것도 없는 빈 그룹(맨손).
 * 만든 그룹의 `userData.tool` 에 종류를 적어 두어 테스트·디버깅이 쉽습니다.
 */
export function buildFieldTool(kind: FieldToolKind): THREE.Group {
  const group =
    kind === "sword"
      ? buildSword()
      : kind === "pickaxe"
        ? buildPickaxe()
        : kind === "axe"
          ? buildAxe()
          : kind === "rod"
            ? buildRod()
            : new THREE.Group();
  group.name = `taerin-tool:${kind}`;
  group.userData.tool = kind;
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) child.frustumCulled = false;
  });
  return group;
}

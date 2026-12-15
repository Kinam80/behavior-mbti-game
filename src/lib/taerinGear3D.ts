/**
 * ⚔️ v3.13.0 — **던전 장비의 3D 외형** (무기 · 방어구).
 *
 * 2026-12-16 권기남 님 제보: "던전 보관함에서 무기나 방어구를 착용해도 기존 의상만 보이고
 * 착용한 장비 외형이 아바타에 전혀 나타나지 않는다."
 *
 * 원인 — 사냥터·던전 3D 는 **검은별 교환소 장비**(`weaponLook(recallEquipment())`)만 알고 있었고,
 * 던전 보관함의 무기·방어구는 숫자(공격·방어)로만 더해져 **손과 몸에는 아무것도 안 붙었습니다.**
 *
 * 규칙
 * - 무기: 등급(tier)마다 **모양이 다릅니다** — 검 → 도끼 → 창 → 대검 → 성검(+1강·2강·1광~4광은 성검의 빛).
 *   색·광채는 그 장비의 `color`·`glow`, 강화 단계가 높을수록 칼날이 길고 빛이 강해집니다.
 * - 방어구: 흉갑 · 견갑(어깨) · 망토(등) · 허리·허벅지 보호대를 **몸 위에 덧입힙니다**.
 *   재질 색은 장비 색, 테두리는 glow 색 — 등급이 높을수록 두껍고 화려합니다.
 * - **전투 방(사냥터·파티 던전)에서만** 붙습니다. 마을·채집·꾸미기 스튜디오는 원래 의상 그대로
 *   (`TaerinField` 가 `weaponGear`·`armorGear` 를 전투 방에서만 넘깁니다).
 */

import * as THREE from "three";
import type { GearLook } from "./taerinDungeon";

/** 무기 모양 — tier 로 정해집니다(1 검 · 2 도끼 · 3 창 · 4 대검 · 5+ 성검) */
export type DungeonWeaponShape = "sword" | "axe" | "spear" | "greatsword" | "holy";

export function weaponShapeOf(tier: number): DungeonWeaponShape {
  if (tier <= 1) return "sword";
  if (tier === 2) return "axe";
  if (tier === 3) return "spear";
  if (tier === 4) return "greatsword";
  return "holy";
}

/** 방어구 모양 — 1~2 가죽 · 3 비늘 · 4 망토 · 5+ 판금 */
export type DungeonArmorShape = "leather" | "scale" | "cape" | "plate";

export function armorShapeOf(tier: number): DungeonArmorShape {
  if (tier <= 2) return "leather";
  if (tier === 3) return "scale";
  if (tier === 4) return "cape";
  return "plate";
}

/** 강화 단계가 주는 빛의 세기(0~1) — `+10` 부터 눈에 띄고 `+50` 은 확실히 빛납니다. */
export function glowStrength(level: number): number {
  return Math.min(1, Math.max(0, level) / 50);
}

function metal(color: string, glow = 0): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color });
  if (glow > 0) material.emissive = new THREE.Color(color).multiplyScalar(0.25 + glow * 0.5);
  return material;
}

function add(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  color: string,
  position: { x?: number; y?: number; z?: number } = {},
  rotation: { x?: number; y?: number; z?: number } = {},
  glow = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, metal(color, glow));
  mesh.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  mesh.rotation.set(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0);
  group.add(mesh);
  return mesh;
}

/** 빛나는 보석 — 등급(1광~4광)과 강화 단계의 빛 */
function gem(group: THREE.Group, color: string, y: number, size = 0.05, strength = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(size, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 + strength * 0.45 }),
  );
  mesh.position.set(0, y, 0);
  group.add(mesh);
  return mesh;
}

/**
 * 던전 무기 하나 — 손에 쥐는 그룹(칼날이 로컬 +Y).
 * `taerinField3D` 가 이 그룹을 손(팔 로컬 -0.34)에 쥐여 줍니다.
 */
export function buildDungeonWeapon(look: GearLook): THREE.Group {
  const group = new THREE.Group();
  const shape = weaponShapeOf(look.tier);
  const grip = "#3c2f24";
  const gold = "#e8c96a";
  const glow = glowStrength(look.level) + (look.tier >= 8 ? 0.35 : 0);
  const steel = look.color;

  if (shape === "sword") {
    add(group, new THREE.CylinderGeometry(0.024, 0.03, 0.16, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.034, 8, 6), gold, { y: -0.07 });
    add(group, new THREE.BoxGeometry(0.2, 0.032, 0.055), gold, { y: 0.11 });
    add(group, new THREE.BoxGeometry(0.075, 0.44, 0.026), steel, { y: 0.36 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.05, 0.14, 4), steel, { y: 0.65 }, {}, glow);
    gem(group, look.glow, 0.11, 0.028, glow);
  } else if (shape === "axe") {
    add(group, new THREE.CylinderGeometry(0.022, 0.026, 0.62, 8), "#6b4b2e", { y: 0.24 });
    /* 도끼 머리 — 한쪽 날이 큰 반달 */
    const head = new THREE.Shape();
    head.moveTo(0, 0);
    head.lineTo(0.2, 0.12);
    head.lineTo(0.24, -0.02);
    head.lineTo(0.2, -0.16);
    head.lineTo(0, -0.06);
    head.lineTo(0, 0);
    add(
      group,
      new THREE.ExtrudeGeometry(head, { depth: 0.03, bevelEnabled: false }),
      steel,
      { y: 0.5, x: 0.01 },
      {},
      glow,
    );
    add(group, new THREE.BoxGeometry(0.1, 0.09, 0.05), gold, { y: 0.5 });
    gem(group, look.glow, 0.42, 0.03, glow);
  } else if (shape === "spear") {
    add(group, new THREE.CylinderGeometry(0.02, 0.022, 0.92, 8), "#5a3f2a", { y: 0.3 });
    add(group, new THREE.ConeGeometry(0.06, 0.26, 4), steel, { y: 0.88 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.2, 0.026, 0.03), gold, { y: 0.76 });
    /* 양옆 갈고리 — 창의 위엄 */
    add(group, new THREE.ConeGeometry(0.03, 0.14, 4), steel, { x: -0.09, y: 0.74 }, { z: 0.5 }, glow);
    add(group, new THREE.ConeGeometry(0.03, 0.14, 4), steel, { x: 0.09, y: 0.74 }, { z: -0.5 }, glow);
    gem(group, look.glow, 0.76, 0.03, glow);
  } else if (shape === "greatsword") {
    add(group, new THREE.CylinderGeometry(0.03, 0.034, 0.2, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.042, 8, 6), gold, { y: -0.08 });
    add(group, new THREE.BoxGeometry(0.34, 0.05, 0.07), gold, { y: 0.15 });
    add(group, new THREE.BoxGeometry(0.14, 0.74, 0.04), steel, { y: 0.53 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.04, 0.68, 0.05), look.glow, { x: -0.03, y: 0.53 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.08, 0.22, 4), steel, { y: 1.0 }, {}, glow);
    gem(group, look.glow, 0.15, 0.036, glow);
  } else {
    /* 성검 — 대검보다 길고, 날개 모양 가드 + 빛나는 보석(1광~4광의 위엄) */
    add(group, new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8), "#2f2540", { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.046, 8, 6), look.glow, { y: -0.09 });
    add(group, new THREE.BoxGeometry(0.4, 0.055, 0.075), gold, { y: 0.16 });
    for (const side of [-1, 1]) {
      add(group, new THREE.ConeGeometry(0.05, 0.2, 4), look.color, { x: side * 0.2, y: 0.24 }, { z: side * 0.7 }, glow);
    }
    add(group, new THREE.BoxGeometry(0.16, 0.86, 0.045), steel, { y: 0.6 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.045, 0.8, 0.055), look.glow, { y: 0.6 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.09, 0.26, 4), steel, { y: 1.14 }, {}, glow);
    gem(group, look.glow, 0.16, 0.045, Math.min(1, glow + 0.3));
    /* 날을 따라 흐르는 빛줄기 — 등급이 높을수록 길게 */
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.5 + glow * 0.5, 0.02),
      new THREE.MeshBasicMaterial({ color: look.glow, transparent: true, opacity: 0.35 + glow * 0.4 }),
    );
    ribbon.position.set(0.06, 0.66, 0.03);
    group.add(ribbon);
  }
  group.userData.shape = shape;
  group.userData.tier = look.tier;
  group.userData.level = look.level;
  return group;
}

/**
 * 던전 방어구 하나 — 몸통(`figure.body` · VRM `chest`)에 덧입히는 그룹.
 * 흉갑 · 견갑 · 망토 · 허리/허벅지 보호대가 한 번에 붙습니다.
 */
export function buildDungeonArmor(look: GearLook): THREE.Group {
  const group = new THREE.Group();
  const shape = armorShapeOf(look.tier);
  const glow = glowStrength(look.level) + (look.tier >= 8 ? 0.3 : 0);
  const base = look.color;
  const trim = look.glow;
  /* 🧍 사람 비율(키 1.7m · 어깨 0.45m)에 맞춘 치수 — 2026-12-16 실기에서 이전 치수가
     2배 커 보여(어깨 패드가 사람 어깨의 두 배) 다시 잡았습니다. */
  const thick = shape === "plate" ? 1.12 : shape === "scale" ? 1.04 : 0.94;

  /* 흉갑 — 가슴(옷 밖으로 확실히 보이게 앞으로 살짝 내밉니다) */
  add(group, new THREE.BoxGeometry(0.34 * thick, 0.4, 0.24), base, { y: 1.16, z: 0.04 }, {}, glow * 0.8);
  /* 가슴 테두리(빛) — 목 아래 */
  add(group, new THREE.BoxGeometry(0.36 * thick, 0.05, 0.26), trim, { y: 1.36, z: 0.03 }, {}, glow);
  /* 가슴 가운데 능선 — 밋밋한 상자로 보이지 않게(실기 2026-12-16) */
  add(group, new THREE.BoxGeometry(0.05, 0.38, 0.02), trim, { y: 1.16, z: 0.17 }, {}, glow * 0.6);
  /* 견갑 — 양어깨 */
  const padSize = shape === "plate" ? 0.115 : shape === "scale" ? 0.1 : 0.085;
  for (const side of [-1, 1]) {
    add(
      group,
      new THREE.SphereGeometry(padSize, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      base,
      { x: side * 0.22 * thick, y: 1.33 },
      { z: side * 0.25 },
      glow * 0.7,
    );
  }
  /* 팔 보호대 — 아래팔 */
  if (shape === "plate" || shape === "scale") {
    for (const side of [-1, 1]) {
      add(group, new THREE.BoxGeometry(0.075, 0.16, 0.085), base, { x: side * 0.24, y: 0.98 }, {}, glow * 0.6);
    }
  }
  /* 허리·허벅지 보호대 */
  add(group, new THREE.BoxGeometry(0.32 * thick, 0.07, 0.22), trim, { y: 0.92, z: 0.02 }, {}, glow);
  for (const side of [-1, 1]) {
    add(group, new THREE.BoxGeometry(0.1, 0.18, 0.1), base, { x: side * 0.09, y: 0.76, z: 0.03 }, {}, glow * 0.6);
  }
  /* 판금은 허리 아래 **치마 판**까지 — 갑옷이 확실히 '입은' 것으로 보입니다. */
  if (shape === "plate") {
    add(group, new THREE.BoxGeometry(0.34, 0.2, 0.22), base, { y: 0.84, z: 0.02 }, {}, glow * 0.5);
  }
  /* 망토 — 어깨에서 등 뒤로 */
  if (shape === "cape" || shape === "plate") {
    const cape = new THREE.Mesh(
      new THREE.PlaneGeometry(shape === "plate" ? 0.5 : 0.44, shape === "plate" ? 0.8 : 0.66, 1, 3),
      new THREE.MeshLambertMaterial({
        color: new THREE.Color(base).multiplyScalar(0.82).getStyle(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        emissive: new THREE.Color(trim).multiplyScalar(0.18 + glow * 0.25),
      }),
    );
    cape.position.set(0, 0.98, -0.16);
    cape.rotation.x = 0.12;
    cape.name = "dungeon-cape";
    group.add(cape);
  }
  /* 가슴 보석 — 등급 표시 */
  gem(group, trim, 1.2, 0.035 + glow * 0.015, Math.min(1, glow + 0.2)).position.z = 0.18;
  group.name = `dungeon-armor:${look.baseId}:+${look.level}`;
  group.userData.shape = shape;
  group.userData.level = look.level;
  return group;
}

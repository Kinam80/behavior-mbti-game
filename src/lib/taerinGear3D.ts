/**
 * ⚔️ v3.14.0 — **던전 장비의 3D 외형** (무기 · 방어구 4부위 · 장신구 없음).
 *
 * 2026-12-16 권기남 님 제보(#19681)
 *  - "파츠 정렬이 문제" — 분홍 흉갑이 허리까지 처지고, 견갑이 팔꿈치에 붙고, 망토가 앞으로 튀어나오고,
 *    손의 검이 몸통·갑옷 안쪽에 파묻혀 보였습니다.
 *
 * 원인 — 예전 갑옷은 **키 1.7m 사람을 가정한 고정 좌표**(가슴 y=1.16, 어깨 y=1.33)를 썼습니다.
 * 그런데 VRM 아바타는 모델마다 키·어깨 위치가 다르고(태린 아바타는 더 작은 모델을 1.55m 로 키운 것),
 * 실제 뼈 위치와 맞지 않아 파츠가 몸 밖으로 밀려났습니다.
 *
 * 그래서 v3.14.0 은 **몸을 먼저 재고(`BodyFit`) 그 위에 파츠를 얹습니다.**
 *  - `measureBodyFit` — VRM 뼈(chest·upperChest·shoulder·hips·upperLeg·lowerLeg·hand·foot)에서
 *    실제 높이·폭을 재어 `BodyFit` 을 만듭니다(뼈가 없으면 인형 비율로 채웁니다).
 *  - 파츠는 모두 **몸 좌표(발밑 0)** 로 만들어 `figure.root` 에 그대로 붙입니다(배율 변환 없음).
 *  - **상의**: 가슴~명치 흉갑 + 실제 어깨 관절 위 견갑 + 등 뒤(뒤쪽 -Z) 망토.
 *  - **하의**: 골반~허벅지·정강이 보호대, **장갑**: 양손 손등·팔목 건틀릿, **신발**: 양발 부츠.
 *  - **무기**: 칼날이 몸 바깥·앞 대각선을 향하도록 손에서 회전 오프셋을 줍니다(몸통과 겹치지 않게).
 *  - **전투 방(사냥터·파티 던전)에서만** 붙습니다. 마을·채집·꾸미기 스튜디오는 원래 의상 그대로.
 */

import * as THREE from "three";
import type { GearLook, GearSlot } from "./taerinDungeon";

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

/* ------------------------------------------------------------------ *\
 * 몸 재기 — 파츠를 얹을 기준점
\* ------------------------------------------------------------------ */

/**
 * 아바타 **로컬 좌표(발밑 = 0)** 로 잰 몸 치수.
 * 화면(3D)이 VRM 뼈에서 재어 넘기고, 뼈를 못 읽으면 `DEFAULT_FIT`(인형 비율)로 채웁니다.
 */
export interface BodyFit {
  /** 머리끝 높이 */
  height: number;
  /** 어깨 관절 높이·반폭 */
  shoulderY: number;
  shoulderHalfW: number;
  /** 가슴(흉갑 중심) 높이·반폭·반두께 */
  chestY: number;
  chestHalfW: number;
  chestHalfD: number;
  /** 명치(흉갑 아래) · 허리 */
  waistY: number;
  /** 골반 높이·반폭 */
  hipY: number;
  hipHalfW: number;
  /** 무릎·발목 높이, 발끝 앞쪽(z) */
  kneeY: number;
  ankleY: number;
  footZ: number;
  /** 양손 위치(아바타 로컬) */
  handL: { x: number; y: number; z: number };
  handR: { x: number; y: number; z: number };
  /** 어느 쪽에서 쟀는지 — 검사·디버그용 */
  source: "vrm" | "doll";
}

/**
 * 로폴리 인형(`buildAvatarFigure`)의 실제 비율 — 뼈를 못 읽었을 때의 기본값.
 * 인형은 어깨 0.97m·골반 0.62m·키 약 1.52m 로 만들어집니다.
 */
export const DOLL_FIT: BodyFit = {
  height: 1.52,
  shoulderY: 0.97,
  shoulderHalfW: 0.27,
  chestY: 0.86,
  chestHalfW: 0.2,
  chestHalfD: 0.19,
  waistY: 0.72,
  hipY: 0.62,
  hipHalfW: 0.1,
  kneeY: 0.36,
  ankleY: 0.07,
  footZ: 0.035,
  handL: { x: -0.27, y: 0.63, z: 0.02 },
  handR: { x: 0.27, y: 0.63, z: 0.02 },
  source: "doll",
};

/** 뼈에서 잰 값(일부만 있어도 됨) — 나머지는 비율로 채웁니다 */
export interface FitAnchors {
  height?: number;
  shoulderY?: number;
  shoulderHalfW?: number;
  chestY?: number;
  chestHalfW?: number;
  chestHalfD?: number;
  waistY?: number;
  hipY?: number;
  hipHalfW?: number;
  kneeY?: number;
  ankleY?: number;
  footZ?: number;
  handL?: { x: number; y: number; z: number } | null;
  handR?: { x: number; y: number; z: number } | null;
}

const num = (value: number | undefined, fallback: number): number =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : fallback;

/**
 * 뼈에서 잰 값 → `BodyFit`. 사람 비율(키의 0.62 = 어깨, 0.42 = 골반 …)로 빈칸을 채웁니다.
 * VRM 이 뼈 일부를 안 주는 경우에도 파츠가 몸에 붙도록 하기 위한 보정입니다.
 */
export function measureBodyFit(anchors: FitAnchors): BodyFit {
  const height = num(anchors.height, DOLL_FIT.height);
  const shoulderY = num(anchors.shoulderY, height * 0.635);
  const hipY = num(anchors.hipY, height * 0.41);
  const shoulderHalfW = num(anchors.shoulderHalfW, height * 0.18);
  const chestY = num(anchors.chestY, shoulderY - (shoulderY - hipY) * 0.28);
  const chestHalfW = num(anchors.chestHalfW, shoulderHalfW * 1.04);
  const chestHalfD = num(anchors.chestHalfD, chestHalfW * 0.66);
  const waistY = num(anchors.waistY, hipY + (shoulderY - hipY) * 0.22);
  const hipHalfW = num(anchors.hipHalfW, shoulderHalfW * 0.5);
  const kneeY = num(anchors.kneeY, hipY * 0.55);
  const ankleY = num(anchors.ankleY, height * 0.05);
  const footZ = num(anchors.footZ, height * 0.024);
  return {
    height,
    shoulderY,
    shoulderHalfW,
    chestY,
    chestHalfW,
    chestHalfD,
    waistY,
    hipY,
    hipHalfW,
    kneeY,
    ankleY,
    footZ,
    handL: anchors.handL ?? { x: -shoulderHalfW, y: shoulderY - (shoulderY - hipY) * 0.42, z: 0.02 },
    handR: anchors.handR ?? { x: shoulderHalfW, y: shoulderY - (shoulderY - hipY) * 0.42, z: 0.02 },
    source: anchors.height ? "vrm" : "doll",
  };
}

/** 파츠 좌표 요약 — 검사(E2E)가 "가슴에 붙었나"를 숫자로 확인합니다. */
export interface PartAnchor {
  slot: GearSlot;
  /** 파츠 묶음의 y 범위 */
  minY: number;
  maxY: number;
  /** 몸 기준으로 본 상대 위치(0 = 발밑) */
  centerY: number;
}

function add(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  color: string,
  position: { x?: number; y?: number; z?: number } = {},
  rotation: { x?: number; y?: number; z?: number } = {},
  glow = 0,
): THREE.Mesh {
  const material = new THREE.MeshLambertMaterial({ color });
  if (glow > 0) material.emissive = new THREE.Color(color).multiplyScalar(0.2 + glow * 0.42);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  mesh.rotation.set(rotation.x ?? 0, rotation.y ?? 0, rotation.z ?? 0);
  group.add(mesh);
  return mesh;
}

/** 빛나는 보석 — 등급(1광~4광)·강화 단계의 빛 */
function gem(group: THREE.Group, color: string, position: { x?: number; y?: number; z?: number }, size = 0.03, strength = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(size, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 + strength * 0.45 }),
  );
  mesh.position.set(position.x ?? 0, position.y ?? 0, position.z ?? 0);
  group.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------------ *\
 * 무기 — 손에 쥐는 그룹(칼날이 로컬 +Y)
\* ------------------------------------------------------------------ */

/**
 * 무기 하나 — 손에 쥐는 그룹(칼날이 로컬 +Y).
 * `taerinField3D` 가 이 그룹을 손(팔 로컬 -0.34)에 쥐여 주고, VRM 에서는 손뼈에 붙여
 * **바깥·앞 대각선**을 향하게 돌립니다(`WEAPON_AIM`).
 */
export function buildDungeonWeapon(look: GearLook): THREE.Group {
  const group = new THREE.Group();
  const shape = weaponShapeOf(look.tier);
  const grip = "#3c2f24";
  const gold = "#e8c96a";
  const glow = glowStrength(look.level) + (look.tier >= 8 ? 0.35 : 0);
  const steel = look.color;

  if (shape === "sword") {
    add(group, new THREE.CylinderGeometry(0.022, 0.028, 0.15, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.032, 8, 6), gold, { y: -0.06 });
    add(group, new THREE.BoxGeometry(0.18, 0.03, 0.05), gold, { y: 0.1 });
    add(group, new THREE.BoxGeometry(0.068, 0.4, 0.024), steel, { y: 0.33 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.045, 0.13, 4), steel, { y: 0.6 }, {}, glow);
    gem(group, look.glow, { y: 0.1 }, 0.026, glow);
  } else if (shape === "axe") {
    add(group, new THREE.CylinderGeometry(0.02, 0.024, 0.58, 8), "#6b4b2e", { y: 0.22 });
    const head = new THREE.Shape();
    head.moveTo(0, 0);
    head.lineTo(0.18, 0.11);
    head.lineTo(0.22, -0.02);
    head.lineTo(0.18, -0.15);
    head.lineTo(0, -0.06);
    head.lineTo(0, 0);
    add(group, new THREE.ExtrudeGeometry(head, { depth: 0.028, bevelEnabled: false }), steel, { y: 0.46, x: 0.01 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.09, 0.08, 0.045), gold, { y: 0.46 });
    gem(group, look.glow, { y: 0.38 }, 0.028, glow);
  } else if (shape === "spear") {
    add(group, new THREE.CylinderGeometry(0.018, 0.02, 0.86, 8), "#5a3f2a", { y: 0.28 });
    add(group, new THREE.ConeGeometry(0.055, 0.24, 4), steel, { y: 0.83 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.18, 0.024, 0.028), gold, { y: 0.71 });
    add(group, new THREE.ConeGeometry(0.028, 0.13, 4), steel, { x: -0.08, y: 0.7 }, { z: 0.5 }, glow);
    add(group, new THREE.ConeGeometry(0.028, 0.13, 4), steel, { x: 0.08, y: 0.7 }, { z: -0.5 }, glow);
    gem(group, look.glow, { y: 0.71 }, 0.028, glow);
  } else if (shape === "greatsword") {
    add(group, new THREE.CylinderGeometry(0.028, 0.032, 0.18, 8), grip, { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.04, 8, 6), gold, { y: -0.07 });
    add(group, new THREE.BoxGeometry(0.3, 0.045, 0.065), gold, { y: 0.14 });
    add(group, new THREE.BoxGeometry(0.13, 0.7, 0.038), steel, { y: 0.5 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.036, 0.64, 0.048), look.glow, { x: -0.028, y: 0.5 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.075, 0.2, 4), steel, { y: 0.95 }, {}, glow);
    gem(group, look.glow, { y: 0.14 }, 0.034, glow);
  } else {
    /* 성검 — 날개 가드 + 빛나는 보석(1광~4광·신화의 위엄) */
    add(group, new THREE.CylinderGeometry(0.03, 0.034, 0.2, 8), "#2f2540", { y: 0.02 });
    add(group, new THREE.SphereGeometry(0.042, 8, 6), look.glow, { y: -0.08 });
    add(group, new THREE.BoxGeometry(0.36, 0.05, 0.07), gold, { y: 0.15 });
    for (const side of [-1, 1]) {
      add(group, new THREE.ConeGeometry(0.045, 0.18, 4), look.color, { x: side * 0.18, y: 0.22 }, { z: side * 0.7 }, glow);
    }
    add(group, new THREE.BoxGeometry(0.14, 0.72, 0.042), steel, { y: 0.52 }, {}, glow);
    add(group, new THREE.BoxGeometry(0.038, 0.66, 0.05), look.glow, { y: 0.52 }, {}, glow);
    add(group, new THREE.ConeGeometry(0.08, 0.22, 4), steel, { y: 0.98 }, {}, glow);
    gem(group, look.glow, { y: 0.15 }, 0.042, Math.min(1, glow + 0.3));
  }
  group.userData.shape = shape;
  group.userData.tier = look.tier;
  group.userData.level = look.level;
  return group;
}

/**
 * 🗡️ 손에서 칼이 향하는 **월드 방향** — 몸 밖·앞 대각선.
 *
 * 2026-12-16 제보: "손에 든 검이 몸통과 갑옷 안쪽으로 파묻혀 겹친다."
 * 예전에는 위(+Y)에 앞으로 0.32 만 더해 칼이 몸 앞을 수직으로 지나갔습니다.
 * 이제 **손 쪽 바깥(outward)** 으로도 기울여 칼날이 몸에서 떨어집니다.
 *
 * @param yaw      캐릭터가 보는 방향(월드 Y회전)
 * @param sideSign 손이 몸의 어느 쪽인지(-1 왼쪽 · +1 오른쪽)
 * @param raised   0 = 서 있음, 1 = 휘두르는 중(앞으로 더 눕습니다)
 */
export function weaponAim(yaw: number, sideSign = 1, raised = 0): { x: number; y: number; z: number } {
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const outward = new THREE.Vector3(Math.cos(yaw) * sideSign, 0, -Math.sin(yaw) * sideSign);
  const aim = new THREE.Vector3(0, 1, 0)
    .multiplyScalar(0.82 - raised * 0.35)
    .add(forward.multiplyScalar(0.42 + raised * 0.5))
    .add(outward.multiplyScalar(0.34));
  aim.normalize();
  return { x: aim.x, y: aim.y, z: aim.z };
}

/* ------------------------------------------------------------------ *\
 * 방어구 4부위 — 몸을 재서 그 위에 얹습니다
\* ------------------------------------------------------------------ */

/**
 * **상의** — 가슴~명치 흉갑 + 실제 어깨 관절 위 견갑 + 등 뒤 망토.
 * (예전: 가슴 y 고정 1.16 · 어깨 1.33 → 허리·팔꿈치에 붙었습니다)
 */
export function buildTopArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const shape = armorShapeOf(look.tier);
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.25 : 0);
  const base = look.color;
  const trim = look.glow;
  const torsoH = Math.max(0.2, (fit.shoulderY - fit.waistY) * 0.94);
  const halfW = fit.chestHalfW * 1.02;
  const halfD = fit.chestHalfD * 1.04;
  const thick = shape === "plate" ? 1.1 : shape === "scale" ? 1.04 : 0.96;

  /* 흉갑 — 몸통을 감싸는 상자(앞뒤 대칭). 중심을 몸 축에 두어 '붕 뜬 판'이 아니게. */
  add(group, new THREE.BoxGeometry(halfW * 2 * thick, torsoH, halfD * 2 * thick), base, { y: fit.chestY - torsoH * 0.02 }, {}, glow * 0.7);
  /* 옆구리 판 — 상자 하나가 '네모 상자'로 보이지 않게 어깨 아래를 덮습니다 */
  for (const side of [-1, 1]) {
    add(
      group,
      new THREE.BoxGeometry(halfW * 0.4, torsoH * 0.62, halfD * 1.7),
      base,
      { x: side * halfW * thick * 0.86, y: fit.chestY - torsoH * 0.15 },
      {},
      glow * 0.45,
    );
  }
  /* 목선 테두리 — 어깨 바로 아래 */
  add(group, new THREE.BoxGeometry(halfW * 2.05 * thick, torsoH * 0.1, halfD * 2.05 * thick), trim, { y: fit.chestY + torsoH * 0.42 }, {}, glow);
  /* 가슴 가운데 능선 — 밋밋한 상자로 보이지 않게 */
  add(group, new THREE.BoxGeometry(halfW * 0.14, torsoH * 0.86, 0.02), trim, { y: fit.chestY - torsoH * 0.04, z: halfD * thick + 0.008 }, {}, glow * 0.6);
  /* 어깨 견갑 — **실제 어깨 관절 높이**에, 어깨 바깥쪽으로 */
  const padR = Math.min(0.12, fit.shoulderHalfW * 0.52) * (shape === "plate" ? 1.1 : 1);
  for (const side of [-1, 1]) {
    const pad = add(
      group,
      new THREE.SphereGeometry(padR, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      base,
      { x: side * (fit.shoulderHalfW * 0.92), y: fit.shoulderY + padR * 0.12 },
      { z: side * 0.22 },
      glow * 0.6,
    );
    pad.name = "top-pauldron";
    /* 견갑 테두리 */
    add(group, new THREE.TorusGeometry(padR * 0.94, padR * 0.12, 6, 12), trim, { x: side * (fit.shoulderHalfW * 0.92), y: fit.shoulderY - padR * 0.92 }, { x: Math.PI / 2 }, glow);
  }
  /* 허리띠 — 명치 아래 */
  add(group, new THREE.BoxGeometry(halfW * 2.02 * thick, torsoH * 0.12, halfD * 2.02 * thick), trim, { y: fit.waistY }, {}, glow);
  /* 판금은 허리 아래 치마 판까지 */
  if (shape === "plate") {
    add(group, new THREE.BoxGeometry(halfW * 1.9, (fit.waistY - fit.hipY) * 1.1, halfD * 1.9), base, { y: (fit.waistY + fit.hipY) / 2 }, {}, glow * 0.45);
  }
  /* 망토 — **등 뒤(-Z)** 에서 어깨→허리, 살짝 뒤로 기울여 앞으로 튀지 않게 */
  if (shape === "cape" || shape === "plate") {
    const capeH = (fit.shoulderY - fit.hipY) * 1.7;
    const capeGeo = new THREE.PlaneGeometry(fit.shoulderHalfW * 3.2, capeH, 4, 6);
    /* 천처럼 — 아래로 갈수록 살짝 넓어지고(펄럭임) 등에서 떨어집니다. 판때기 금지. */
    const position = capeGeo.attributes.position as THREE.BufferAttribute;
    for (let index = 0; index < position.count; index += 1) {
      const x = position.getX(index);
      const y = position.getY(index);
      const down = Math.max(0, (capeH / 2 - y) / capeH);
      position.setX(index, x * (1 + down * 0.2));
      position.setZ(index, position.getZ(index) - down * down * 0.16);
    }
    position.needsUpdate = true;
    capeGeo.computeVertexNormals();
    const cape = new THREE.Mesh(
      capeGeo,
      new THREE.MeshLambertMaterial({
        color: new THREE.Color(base).multiplyScalar(0.35).getStyle(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.96,
        emissive: new THREE.Color(trim).multiplyScalar(0.12 + glow * 0.2),
      }),
    );
    cape.position.set(0, fit.shoulderY - capeH * 0.44, -(halfD * thick + 0.05));
    cape.rotation.x = -0.1;
    cape.name = "dungeon-cape";
    group.add(cape);
    /* 망토 걸이(어깨 고리) — 어깨에서 망토가 시작되는 자리 */
    for (const side of [-1, 1]) {
      add(group, new THREE.SphereGeometry(0.028, 8, 6), trim, { x: side * fit.shoulderHalfW * 0.52, y: fit.shoulderY - 0.01, z: -(halfD * thick * 0.7) }, {}, glow);
    }
  }
  /* 가슴 보석 — 등급 표시 */
  gem(group, trim, { y: fit.chestY + torsoH * 0.18, z: halfD * thick + 0.03 }, Math.min(0.05, fit.chestHalfW * 0.16), Math.min(1, glow + 0.2));
  group.name = `dungeon-top:${look.baseId}:+${look.level}`;
  group.userData.slot = "top";
  group.userData.shape = shape;
  group.userData.level = look.level;
  group.userData.anchor = { minY: fit.waistY, maxY: fit.shoulderY, centerY: fit.chestY };
  group.userData.cape = (() => {
    const cape = group.children.find((child) => child.name === "dungeon-cape") as THREE.Mesh | undefined;
    if (!cape) return null;
    const material = cape.material as THREE.MeshLambertMaterial;
    return {
      color: `#${material.color.getHexString()}`,
      z: Number(cape.position.z.toFixed(3)),
      width: Number(((cape.geometry as THREE.PlaneGeometry).parameters.width ?? 0).toFixed(3)),
      height: Number(((cape.geometry as THREE.PlaneGeometry).parameters.height ?? 0).toFixed(3)),
    };
  })();
  return group;
}

/** **하의** — 골반~허벅지 보호대 + 정강이 보호대 */
export function buildBottomArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const shape = armorShapeOf(look.tier);
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  const thighTop = fit.hipY;
  const thighBottom = Math.max(fit.kneeY + 0.04, fit.hipY * 0.58);
  const thighH = Math.max(0.08, thighTop - thighBottom);
  /* 골반 띠 — 허리 아래 */
  add(group, new THREE.BoxGeometry(fit.hipHalfW * 2.6, 0.06, fit.chestHalfD * 2), trim, { y: fit.hipY + 0.01 }, {}, glow);
  for (const side of [-1, 1]) {
    /* 허벅지 보호대 */
    add(
      group,
      new THREE.BoxGeometry(fit.hipHalfW * 0.95, thighH, fit.chestHalfD * 1.5),
      base,
      { x: side * fit.hipHalfW * 1.15, y: (thighTop + thighBottom) / 2, z: 0.005 },
      {},
      glow * 0.55,
    );
    /* 정강이 보호대 */
    if (shape !== "leather") {
      const shinH = Math.max(0.1, fit.kneeY - fit.ankleY - 0.02);
      add(
        group,
        new THREE.BoxGeometry(fit.hipHalfW * 0.92, shinH, fit.chestHalfD * 1.35),
        base,
        { x: side * fit.hipHalfW * 1.1, y: (fit.kneeY + fit.ankleY) / 2, z: 0.01 },
        {},
        glow * 0.5,
      );
      add(
        group,
        new THREE.BoxGeometry(fit.hipHalfW * 0.84, 0.035, fit.chestHalfD * 1.3),
        trim,
        { x: side * fit.hipHalfW * 1.1, y: fit.kneeY - 0.01 },
        {},
        glow,
      );
    }
    /* 무릎 보호대 */
    add(group, new THREE.SphereGeometry(fit.hipHalfW * 0.42, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), trim, { x: side * fit.hipHalfW * 1.12, y: fit.kneeY }, {}, glow * 0.7);
  }
  group.name = `dungeon-bottom:${look.baseId}:+${look.level}`;
  group.userData.slot = "bottom";
  group.userData.shape = shape;
  group.userData.level = look.level;
  group.userData.anchor = { minY: fit.kneeY, maxY: fit.hipY, centerY: (fit.hipY + fit.kneeY) / 2 };
  return group;
}

/** **장갑(한 손)** — 손등 건틀릿 + 팔목 커프. VRM 은 손뼈에 직접, 인형은 잰 손 좌표에 붙입니다. */
export function buildGloveHand(look: GearLook, fit: BodyFit, side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  const size = Math.max(0.058, fit.height * 0.046);
  add(group, new THREE.BoxGeometry(size * 1.2, size * 1.35, size * 1.6), base, {}, {}, glow * 0.55);
  /* 손등 판 — 몸 바깥쪽 */
  add(group, new THREE.BoxGeometry(size * 0.5, size * 0.55, size * 1.2), trim, { x: side * size * 0.62 }, {}, glow);
  /* 팔목 커프 — 손목 쪽 */
  add(group, new THREE.CylinderGeometry(size * 0.86, size * 0.96, size * 0.7, 10), base, { y: size * 1.15 }, {}, glow * 0.4);
  /* 손가락 마디 — 건틀릿 느낌 */
  for (let finger = 0; finger < 3; finger += 1) {
    add(
      group,
      new THREE.BoxGeometry(size * 0.28, size * 0.3, size * 0.44),
      trim,
      { x: (finger - 1) * size * 0.34, y: -size * 0.18, z: size * 0.85 },
      {},
      glow * 0.5,
    );
  }
  group.name = `dungeon-glove:${look.baseId}:+${look.level}:${side > 0 ? "r" : "l"}`;
  group.userData.slot = "gloves";
  group.userData.level = look.level;
  return group;
}

/** **장갑** — 양손 손등 건틀릿 + 팔목 보호대(손 위치는 실제 손뼈에서 잰 값) */
export function buildGlovesArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const trim = look.glow;
  const size = Math.max(0.058, fit.height * 0.046);
  for (const hand of [fit.handL, fit.handR]) {
    const side: -1 | 1 = hand.x >= 0 ? 1 : -1;
    const glove = buildGloveHand(look, fit, side);
    glove.position.set(hand.x, hand.y, hand.z);
    group.add(glove);
    /* 손목 연결 띠 — 손과 몸 사이 */
    add(group, new THREE.BoxGeometry(size * 0.7, size * 0.7, size * 0.7), trim, { x: hand.x, y: hand.y + size * 1.6, z: hand.z }, {}, glow * 0.5);
  }
  group.name = `dungeon-gloves:${look.baseId}:+${look.level}`;
  group.userData.slot = "gloves";
  group.userData.level = look.level;
  group.userData.anchor = {
    minY: Math.min(fit.handL.y, fit.handR.y) - size,
    maxY: Math.max(fit.handL.y, fit.handR.y) + size * 1.6,
    centerY: (fit.handL.y + fit.handR.y) / 2,
  };
  return group;
}

/** **신발** — 양발·발목 부츠/그리브 */
export function buildShoesArmor(look: GearLook, fit: BodyFit): THREE.Group {
  const group = new THREE.Group();
  const glow = glowStrength(look.level) + (look.tier >= 16 ? 0.2 : 0);
  const base = look.color;
  const trim = look.glow;
  const footW = Math.max(0.09, fit.hipHalfW * 1.02);
  const footH = Math.max(0.085, fit.height * 0.058);
  const footL = Math.max(0.18, fit.height * 0.145);
  for (const side of [-1, 1]) {
    const x = side * fit.hipHalfW * 1.05;
    /* 발 — 앞쪽(+Z)으로 긴 상자 */
    add(group, new THREE.BoxGeometry(footW, footH, footL), base, { x, y: footH / 2 + 0.004, z: fit.footZ + footL * 0.12 }, {}, glow * 0.5);
    /* 발끝 캡 */
    add(group, new THREE.BoxGeometry(footW * 0.92, footH * 0.8, footL * 0.22), trim, { x, y: footH * 0.42, z: fit.footZ + footL * 0.62 }, {}, glow);
    /* 발목 그리브 */
    add(group, new THREE.BoxGeometry(footW * 1.02, footH * 1.5, footW * 1.05), base, { x, y: footH + footH * 0.6, z: fit.footZ }, {}, glow * 0.4);
    /* 정강이 앞판 */
    add(group, new THREE.BoxGeometry(footW * 0.8, footH * 2.1, 0.022), trim, { x, y: footH * 2.1, z: fit.footZ + footW * 0.55 }, {}, glow * 0.6);
  }
  group.name = `dungeon-shoes:${look.baseId}:+${look.level}`;
  group.userData.slot = "shoes";
  group.userData.level = look.level;
  group.userData.anchor = { minY: 0, maxY: fit.ankleY + footH * 3, centerY: fit.ankleY };
  return group;
}

/** 4부위를 한 번에 — 화면이 부위별로 붙이고 뗍니다 */
export function buildBodyParts(
  slot: Exclude<GearSlot, "weapon" | "ring" | "bracelet" | "necklace" | "earring">,
  look: GearLook,
  fit: BodyFit,
): THREE.Group {
  if (slot === "top") return buildTopArmor(look, fit);
  if (slot === "bottom") return buildBottomArmor(look, fit);
  if (slot === "gloves") return buildGlovesArmor(look, fit);
  return buildShoesArmor(look, fit);
}

/**
 * 예전 이름(상의 하나) — v3.13.0 검사·미리보기와의 호환용.
 * 인형 기본 비율(`DOLL_FIT`)로 상의를 만듭니다.
 */
export function buildDungeonArmor(look: GearLook): THREE.Group {
  return buildTopArmor(look, DOLL_FIT);
}

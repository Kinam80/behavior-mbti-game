/**
 * 🦸 태린이 마을 4단계 — 동네 주민 히어로 5종의 **3D 몸과 필살기 모션**.
 *
 * 마을(`taerinWorld.ts`)에 얹는 한 겹입니다. 외부 모델(.glb) 없이 기본 도형만 씁니다.
 *
 * - 다섯 사람은 평소 **자기 건물 앞에 서서** 마을을 지켜봅니다(모자·망토·무기가 다 다릅니다).
 * - 습격 중에 각성하면 **마을 길로 달려 나와**(달리기 자세) 고유 필살기를 펼칩니다.
 *   충격파 · 별빛 레이저 · 결계 돔 · 무지개 폭풍 · 불꽃 망치 — 각각 다른 Three.js 이펙트.
 * - 필살기는 `damage(x, z, radius, amount)` 로 방어 엔진의 몬스터를 실제로 때립니다.
 * - 끝나면 자기 자리로 돌아가고, 다시 쿨타임이 흐릅니다.
 *
 * 규칙: `docs/TAERIN_WORLD_CHECKLIST.md` 0번 — 새 기능은 UI 글자로 끝내지 않고
 *       NPC 의 실제 3D 동작·무기 모션까지 구현합니다.
 */

import * as THREE from "three";
import { ball, blobShadow, box, cone, cyl, mergeParts, part } from "./taerinWorldArt";
import { FALLBACK_HEROES, HERO_ORDER, type Hero, type HeroSkillKind } from "./taerinHeroes";

export interface HeroStandSpot {
  x: number;
  z: number;
  /** 바라보는 방향(라디안) */
  ry: number;
}

/**
 * 평소 서 있는 자리 — 각자 맡은 건물 앞이되 **차도(z 8.7~16.9)·건물 충돌 상자 밖**입니다.
 * (`taerinWorldPlaces.test.ts` 의 배치 규칙과 같은 자리)
 */
export const HERO_SPOTS: Record<string, HeroStandSpot> = {
  captain_han: { x: -5.2, z: -5.4, ry: 0.25 },
  teacher_min: { x: 10.2, z: -7.6, ry: -Math.PI / 2 },
  librarian_seo: { x: -9.2, z: -7.4, ry: Math.PI / 2 },
  painter_chae: { x: -9.3, z: 4.0, ry: Math.PI / 2 },
  smith_kang: { x: 8.6, z: -35.8, ry: -Math.PI / 2 },
};

export type HeroEvent =
  | { kind: "awaken"; hero: string; name: string; quote: string; skill: string; skillEmoji: string }
  | { kind: "strike"; hero: string; name: string; skill: string; kills: number; x: number; z: number }
  | { kind: "back"; hero: string; name: string };

export interface HeroLayerOptions {
  scene: THREE.Scene;
  reducedMotion?: boolean;
  onEvent?: (event: HeroEvent) => void;
  /** 방어 엔진의 몬스터를 실제로 때립니다 — 쓰러뜨린 수를 돌려줍니다. */
  damage?: (x: number, z: number, radius: number, amount: number) => number;
}

export interface HeroLayer {
  group: THREE.Group;
  /** 영입한 히어로만 마을에 세웁니다. */
  setUnlocked: (ids: string[]) => void;
  /** 각성 — 자기 자리에서 길로 달려 나갑니다. 이미 나가 있으면 false */
  summon: (heroId: string) => boolean;
  /** 히어로가 움직이는 중인지(달리기·필살기·복귀) */
  active: () => boolean;
  /** 지금 자리(검사·미니맵) */
  spots: () => { id: string; name: string; x: number; z: number; state: string }[];
  /** 화면에 살아 있는 필살기 이펙트 수(검사용) */
  effects: () => number;
  stateOf: (heroId: string) => string;
  frame: (dt: number, player: { x: number; z: number }) => void;
  dispose: () => void;
}

/* ------------------------------------------------------------------ *
 * 몸 만들기 — 모자·망토·무기가 사람마다 다릅니다
 * ------------------------------------------------------------------ */

const SKIN = "#f0c9a6";
const BOOT = "#33302c";

interface HeroFigure {
  group: THREE.Group;
  body: THREE.Group;
  arm: THREE.Group;
  head: THREE.Group;
  weapon: THREE.Group | null;
}

function legs(color: string): THREE.Mesh {
  return mergeParts(
    [
      box(0.12, 0.34, 0.13, color, { x: -0.1, y: 0.2 }),
      box(0.12, 0.34, 0.13, color, { x: 0.1, y: 0.2 }),
      box(0.14, 0.09, 0.2, BOOT, { x: -0.1, y: 0.045, z: 0.03 }),
      box(0.14, 0.09, 0.2, BOOT, { x: 0.1, y: 0.045, z: 0.03 }),
    ],
    { flat: true },
  );
}

function armGroup(color: string, side: -1 | 1): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(side * 0.26, 1.16, 0);
  arm.add(
    mergeParts(
      [
        box(0.11, 0.3, 0.11, color, { y: -0.12 }),
        ball(0.065, SKIN, { y: -0.3 }),
      ],
      { flat: true },
    ),
  );
  return arm;
}

function buildCaptain(): HeroFigure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(legs("#2b3a58"));
  body.add(
    mergeParts(
      [
        cyl(0.17, 0.21, 0.52, "#2f5fa8", { y: 0.82 }),
        box(0.4, 0.08, 0.26, "#22304a", { y: 0.62 }), // 허리띠
        box(0.44, 0.1, 0.28, "#28457c", { y: 1.1 }), // 어깨
        box(0.08, 0.06, 0.03, "#ffd166", { y: 0.9, z: 0.2 }), // 휘장
      ],
      { flat: true },
    ),
  );
  const head = new THREE.Group();
  head.position.y = 1.36;
  head.add(mergeParts([ball(0.19, SKIN, { y: 0.06 })], { flat: true }));
  head.add(
    mergeParts(
      [
        cyl(0.2, 0.2, 0.08, "#22304a", { y: 0.2 }), // 모자 테
        cyl(0.17, 0.19, 0.14, "#2b3a58", { y: 0.3 }), // 모자 꼭대기
        box(0.3, 0.04, 0.16, "#141b28", { y: 0.16, z: 0.16 }), // 챙
        box(0.07, 0.07, 0.02, "#ffd166", { y: 0.28, z: 0.19 }), // 모자 휘장
      ],
      { flat: true },
    ),
  );
  head.add(mergeParts([
    ball(0.028, "#2b2b33", { x: -0.07, y: 0.08, z: 0.17 }),
    ball(0.028, "#2b2b33", { x: 0.07, y: 0.08, z: 0.17 }),
  ]));
  body.add(head);
  const arm = armGroup("#2f5fa8", 1);
  arm.rotation.x = -0.15;
  body.add(arm);
  const leftArm = armGroup("#2f5fa8", -1);
  leftArm.rotation.x = -0.2;
  body.add(leftArm);
  // 큰 방패 — 왼팔 앞
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.3, 0.06);
  weapon.add(
    mergeParts(
      [
        cyl(0.3, 0.3, 0.06, "#5d7bb5", { rx: Math.PI / 2 }, 14),
        cyl(0.34, 0.34, 0.03, "#dfe6f2", { z: -0.03, rx: Math.PI / 2 }, 14),
        ball(0.08, "#ffd166", { z: 0.05 }),
        box(0.05, 0.36, 0.03, "#ffd166", { z: 0.05 }),
        box(0.36, 0.05, 0.03, "#ffd166", { z: 0.05 }),
      ],
      { flat: true },
    ),
  );
  arm.add(weapon);
  group.add(blobShadow(0.36, 0.6));
  group.userData.body = body;
  group.userData.arm = arm;
  group.userData.head = head;
  group.userData.weapon = weapon;
  return { group, body, arm, head, weapon };
}

function buildTeacher(): HeroFigure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(legs("#4a3d63"));
  body.add(
    mergeParts(
      [
        box(0.34, 0.5, 0.22, "#6a5acd", { y: 0.84 }), // 카디건
        box(0.18, 0.46, 0.06, "#efe6ff", { y: 0.84, z: 0.12 }), // 블라우스
        box(0.3, 0.1, 0.24, "#57499c", { y: 0.6 }),
        part(new THREE.PlaneGeometry(0.36, 0.66), "#5c4baf", { y: 0.74, z: -0.16, rx: 0.08 }), // 긴 카디건 자락
      ],
      { flat: true },
    ),
  );
  const head = new THREE.Group();
  head.position.y = 1.36;
  head.add(mergeParts([ball(0.185, SKIN, { y: 0.06 })], { flat: true }));
  head.add(
    mergeParts(
      [
        ball(0.2, "#3a2b28", { y: 0.09, z: -0.03 }), // 머리
        ball(0.1, "#3a2b28", { y: 0.2, z: -0.14 }), // 묶은 머리
        box(0.09, 0.05, 0.02, "#2b2b33", { x: -0.075, y: 0.07, z: 0.17 }), // 안경
        box(0.09, 0.05, 0.02, "#2b2b33", { x: 0.075, y: 0.07, z: 0.17 }),
        box(0.04, 0.015, 0.02, "#2b2b33", { y: 0.07, z: 0.17 }),
      ],
      { flat: true },
    ),
  );
  head.add(mergeParts([
    ball(0.022, "#2b2b33", { x: -0.075, y: 0.075, z: 0.18 }),
    ball(0.022, "#2b2b33", { x: 0.075, y: 0.075, z: 0.18 }),
  ]));
  body.add(head);
  const arm = armGroup("#6a5acd", 1);
  body.add(arm);
  body.add(armGroup("#6a5acd", -1));
  // 별빛 분필 — 오른손
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.3, 0.05);
  weapon.add(
    mergeParts(
      [
        cyl(0.028, 0.028, 0.34, "#ffffff", { y: 0.14 }, 8),
        ball(0.06, "#fff3a8", { y: 0.34 }),
        part(new THREE.OctahedronGeometry(0.055, 0), "#ffe066", { y: 0.46 }),
      ],
      { flat: true },
    ),
  );
  arm.add(weapon);
  group.add(blobShadow(0.36, 0.6));
  group.userData.body = body;
  group.userData.arm = arm;
  group.userData.head = head;
  group.userData.weapon = weapon;
  return { group, body, arm, head, weapon };
}

function buildLibrarian(): HeroFigure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(legs("#2e4a3d"));
  body.add(
    mergeParts(
      [
        cyl(0.2, 0.3, 0.66, "#3f7a63", { y: 0.78 }), // 긴 로브
        box(0.34, 0.1, 0.26, "#2f5a49", { y: 1.06 }),
        box(0.06, 0.44, 0.02, "#c9a2ff", { y: 0.84, z: 0.19 }), // 로브 장식
      ],
      { flat: true },
    ),
  );
  const head = new THREE.Group();
  head.position.y = 1.36;
  head.add(mergeParts([ball(0.18, SKIN, { y: 0.06 })], { flat: true }));
  head.add(
    mergeParts(
      [
        part(new THREE.ConeGeometry(0.24, 0.36, 8), "#2f5a49", { y: 0.24 }), // 후드
        ball(0.17, "#3d2f2a", { y: 0.07, z: -0.04 }),
        cyl(0.16, 0.18, 0.06, "#2f5a49", { y: 0.16 }), // 후드 테
        box(0.1, 0.055, 0.02, "#62d0ff", { x: -0.075, y: 0.06, z: 0.17 }), // 둥근 안경
        box(0.1, 0.055, 0.02, "#62d0ff", { x: 0.075, y: 0.06, z: 0.17 }),
      ],
      { flat: true },
    ),
  );
  body.add(head);
  const arm = armGroup("#3f7a63", 1);
  body.add(arm);
  const leftArm = armGroup("#3f7a63", -1);
  leftArm.rotation.x = -0.5;
  body.add(leftArm);
  // 펼친 마법서 — 왼팔 앞
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.42, 0.14);
  weapon.add(
    mergeParts(
      [
        box(0.2, 0.26, 0.03, "#6a4a2f", { x: -0.1, rz: 0.16, z: 0.02 }),
        box(0.2, 0.26, 0.03, "#6a4a2f", { x: 0.1, rz: -0.16, z: 0.02 }),
        box(0.17, 0.23, 0.01, "#fff6dc", { x: -0.1, y: 0.005, rz: 0.16, z: 0.04 }),
        box(0.17, 0.23, 0.01, "#fff6dc", { x: 0.1, y: 0.005, rz: -0.16, z: 0.04 }),
      ],
      { flat: true },
    ),
  );
  arm.add(weapon);
  group.add(blobShadow(0.36, 0.6));
  group.userData.body = body;
  group.userData.arm = arm;
  group.userData.head = head;
  group.userData.weapon = weapon;
  return { group, body, arm, head, weapon };
}

function buildPainter(): HeroFigure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(legs("#3b3550"));
  body.add(
    mergeParts(
      [
        box(0.36, 0.4, 0.24, "#f3e6d8", { y: 0.88 }), // 셔츠
        box(0.3, 0.3, 0.04, "#e0668c", { y: 0.76, z: 0.13 }), // 앞치마
        box(0.34, 0.09, 0.25, "#c9506f", { y: 0.62 }),
        box(0.05, 0.05, 0.02, "#7fe3ff", { x: -0.09, y: 0.82, z: 0.16 }), // 물감 자국
        box(0.04, 0.04, 0.02, "#ffe066", { x: 0.08, y: 0.7, z: 0.16 }),
        box(0.05, 0.05, 0.02, "#8ef0b0", { x: 0.02, y: 0.9, z: 0.16 }),
      ],
      { flat: true },
    ),
  );
  const head = new THREE.Group();
  head.position.y = 1.36;
  head.add(mergeParts([ball(0.185, SKIN, { y: 0.06 })], { flat: true }));
  head.add(
    mergeParts(
      [
        ball(0.19, "#6b4a3a", { y: 0.11, z: -0.02 }), // 짧은 머리
        cyl(0.22, 0.22, 0.04, "#e0668c", { y: 0.22, rx: 0.08 }), // 베레모
        ball(0.05, "#c9506f", { y: 0.27, x: 0.04 }), // 베레모 꼭지
        ball(0.026, "#2b2b33", { x: -0.07, y: 0.07, z: 0.17 }),
        ball(0.026, "#2b2b33", { x: 0.07, y: 0.07, z: 0.17 }),
      ],
      { flat: true },
    ),
  );
  body.add(head);
  const arm = armGroup("#f3e6d8", 1);
  body.add(arm);
  body.add(armGroup("#f3e6d8", -1));
  // 큰 붓 — 오른손, 끝에 물감
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.3, 0.05);
  weapon.add(
    mergeParts(
      [
        cyl(0.026, 0.03, 0.4, "#a8794f", { y: 0.17 }, 8),
        cyl(0.035, 0.026, 0.1, "#c8d0da", { y: 0.42 }, 8),
        cone(0.055, 0.14, "#e0668c", { y: 0.52 }),
        ball(0.05, "#7fe3ff", { y: 0.48, x: 0.05 }),
      ],
      { flat: true },
    ),
  );
  arm.add(weapon);
  group.add(blobShadow(0.36, 0.6));
  group.userData.body = body;
  group.userData.arm = arm;
  group.userData.head = head;
  group.userData.weapon = weapon;
  return { group, body, arm, head, weapon };
}

function buildSmith(): HeroFigure {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  body.add(legs("#3a2f28"));
  body.add(
    mergeParts(
      [
        box(0.44, 0.54, 0.3, "#8a5a3b", { y: 0.84 }), // 넓은 몸
        box(0.32, 0.42, 0.04, "#6b4326", { y: 0.8, z: 0.15 }), // 가죽 앞치마
        box(0.46, 0.1, 0.3, "#4a3324", { y: 0.6 }),
        box(0.1, 0.05, 0.03, "#c8d0da", { y: 1.06, z: 0.2 }), // 작업실 표
      ],
      { flat: true },
    ),
  );
  const head = new THREE.Group();
  head.position.y = 1.36;
  head.add(mergeParts([ball(0.19, "#e2ab7f", { y: 0.06 })], { flat: true }));
  head.add(
    mergeParts(
      [
        cyl(0.2, 0.2, 0.07, "#c0392b", { y: 0.19 }), // 머리띠
        box(0.06, 0.12, 0.02, "#c0392b", { y: 0.12, z: -0.18 }), // 띠 끝
        box(0.2, 0.12, 0.05, "#5a4030", { y: -0.03, z: 0.16 }), // 수염
        ball(0.024, "#2b2b33", { x: -0.07, y: 0.08, z: 0.17 }),
        ball(0.024, "#2b2b33", { x: 0.07, y: 0.08, z: 0.17 }),
      ],
      { flat: true },
    ),
  );
  body.add(head);
  const arm = armGroup("#8a5a3b", 1);
  body.add(arm);
  body.add(armGroup("#8a5a3b", -1));
  // 큰 망치 — 오른손
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.3, 0.04);
  weapon.add(
    mergeParts(
      [
        cyl(0.035, 0.04, 0.62, "#8a6a4a", { y: 0.2 }, 8),
        box(0.34, 0.18, 0.18, "#5b6675", { y: 0.5 }),
        box(0.36, 0.06, 0.2, "#8b98aa", { y: 0.58 }),
        box(0.05, 0.05, 0.02, "#ffb347", { y: 0.5, z: 0.1 }), // 달궈진 자국
      ],
      { flat: true },
    ),
  );
  arm.add(weapon);
  group.add(blobShadow(0.4, 0.6));
  group.userData.body = body;
  group.userData.arm = arm;
  group.userData.head = head;
  group.userData.weapon = weapon;
  return { group, body, arm, head, weapon };
}

/** 히어로 한 명의 3D 몸 — 모자·망토·무기가 서로 다릅니다. */
export function buildHero(look: string): THREE.Group {
  let figure: HeroFigure;
  switch (look) {
    case "teacher":
      figure = buildTeacher();
      break;
    case "librarian":
      figure = buildLibrarian();
      break;
    case "painter":
      figure = buildPainter();
      break;
    case "smith":
      figure = buildSmith();
      break;
    default:
      figure = buildCaptain();
      break;
  }
  figure.group.userData.look = look;
  figure.group.userData.body = figure.body;
  figure.group.userData.arm = figure.arm;
  figure.group.userData.head = figure.head;
  figure.group.userData.weapon = figure.weapon;
  return figure.group;
}

/* ------------------------------------------------------------------ *
 * 필살기 이펙트 — 종류마다 다른 모양
 * ------------------------------------------------------------------ */

interface Effect {
  group: THREE.Group;
  t: number;
  dur: number;
  update: (k: number) => void;
  dispose: () => void;
}

function disposeTree(node: THREE.Object3D): void {
  node.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const material = child.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material.dispose();
    }
  });
}

function flatRing(color: string, inner: number, outer: number, opacity = 0.75): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 28),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.08;
  return mesh;
}

function makeEffect(kind: HeroSkillKind, color: string, accent: string): Effect {
  const group = new THREE.Group();
  const disposers: (() => void)[] = [];
  const keep = (mesh: THREE.Mesh) => {
    group.add(mesh);
  };

  if (kind === "shockwave") {
    const rings = [0, 1, 2].map((index) => {
      const ring = flatRing(index === 0 ? "#ffe9a8" : color, 0.4 + index * 0.12, 0.62 + index * 0.12, 0.85 - index * 0.2);
      ring.position.y = 0.08 + index * 0.01;
      keep(ring);
      return ring;
    });
    const shards: THREE.Mesh[] = [];
    for (let index = 0; index < 10; index += 1) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.09, 0),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9 }),
      );
      const angle = (index / 10) * Math.PI * 2;
      shard.position.set(Math.cos(angle) * 0.5, 0.3, Math.sin(angle) * 0.5);
      shard.userData.angle = angle;
      keep(shard);
      shards.push(shard);
    }
    return {
      group,
      t: 0,
      dur: 1.55,
      update: (k: number) => {
        rings.forEach((ring, index) => {
          const scale = 0.6 + (k * (index === 0 ? 7.2 : 5.4 - index * 0.8)) / 1;
          ring.scale.setScalar(Math.max(0.01, scale));
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (0.85 - index * 0.22) * (1 - k));
        });
        for (const shard of shards) {
          const angle = Number(shard.userData.angle ?? 0);
          const radius = 0.5 + k * 5.4;
          shard.position.set(Math.cos(angle) * radius, 0.3 + Math.sin(k * Math.PI) * 1.1, Math.sin(angle) * radius);
          shard.rotation.y += 0.2;
          (shard.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
        }
      },
      dispose: () => disposers.forEach((run) => run()),
    };
  }

  if (kind === "laser") {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
    );
    beam.position.set(0, 0.9, -5.6);
    keep(beam);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 12),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95 }),
    );
    core.position.set(0, 0.9, -5.6);
    keep(core);
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 12, 8),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.9 }),
    );
    flash.position.set(0, 0.9, -11.2);
    keep(flash);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.3, 0),
      new THREE.MeshBasicMaterial({ color: "#fff8c8", transparent: true }),
    );
    star.position.set(0, 0.9, -11.2);
    keep(star);
    return {
      group,
      t: 0,
      dur: 1.3,
      update: (k: number) => {
        const grow = Math.min(1, k * 3.2);
        beam.scale.set(1 - k * 0.4, Math.max(0.05, 1 - k * 0.7), grow);
        core.scale.copy(beam.scale);
        beam.position.z = -5.6 * grow;
        core.position.z = -5.6 * grow;
        (beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
        (core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.95 * (1 - k));
        flash.scale.setScalar(0.6 + Math.sin(k * Math.PI) * 2.4);
        (flash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k));
        star.rotation.z += 0.25;
        star.rotation.x += 0.12;
        star.scale.setScalar(0.7 + Math.sin(k * Math.PI) * 1.6);
        (star.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - k));
      },
      dispose: () => disposers.forEach((run) => run()),
    };
  }

  if (kind === "barrier") {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    keep(dome);
    const runes: THREE.Mesh[] = [];
    for (let index = 0; index < 4; index += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.035, 6, 26),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8 }),
      );
      ring.position.y = 0.4 + index * 0.35;
      ring.rotation.x = Math.PI / 2;
      ring.userData.spin = index % 2 === 0 ? 1 : -1;
      keep(ring);
      runes.push(ring);
    }
    const glyph = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }),
    );
    glyph.position.y = 1.8;
    keep(glyph);
    return {
      group,
      t: 0,
      dur: 1.6,
      update: (k: number) => {
        const grow = Math.min(1, k * 3.4);
        dome.scale.setScalar(6.0 * grow);
        (dome.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.3 * (1 - k * 1.15));
        runes.forEach((ring, index) => {
          ring.scale.setScalar(Math.max(0.2, 6.0 * grow));
          ring.position.y = (0.4 + index * 0.75) * (1 - k * 0.5);
          ring.rotation.z += Number(ring.userData.spin ?? 1) * 0.16;
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k));
        });
        glyph.position.y = 1.8 + k * 1.2;
        glyph.rotation.y += 0.18;
        glyph.scale.setScalar(1 - k * 0.6);
        (glyph.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
      },
      dispose: () => disposers.forEach((run) => run()),
    };
  }

  if (kind === "rainbow") {
    const colors = ["#ff6b6b", "#ffb347", "#ffe066", "#8ef0b0", "#7fe3ff", "#7b8cff", "#c9a2ff"];
    const rings = colors.map((entry, index) => {
      const ring = flatRing(entry, 0.9, 1.15, 0.85);
      ring.position.y = 0.1 + index * 0.02;
      ring.userData.delay = index * 0.05;
      keep(ring);
      return ring;
    });
    const shards: THREE.Mesh[] = [];
    for (let index = 0; index < 14; index += 1) {
      const shard = new THREE.Mesh(
        new THREE.TetrahedronGeometry(0.13, 0),
        new THREE.MeshBasicMaterial({ color: colors[index % colors.length] ?? color, transparent: true }),
      );
      const angle = (index / 14) * Math.PI * 2;
      shard.position.set(Math.cos(angle) * 1.2, 0.7, Math.sin(angle) * 1.2);
      keep(shard);
      shards.push(shard);
    }
    return {
      group,
      t: 0,
      dur: 1.5,
      update: (k: number) => {
        rings.forEach((ring) => {
          const delay = Number(ring.userData.delay ?? 0);
          const local = Math.max(0, Math.min(1, (k - delay) / (1 - delay || 1)));
          ring.scale.setScalar(Math.max(0.01, 0.4 + local * 8.4));
          (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - local));
        });
        for (const shard of shards) {
          shard.position.y = 0.7 + Math.sin(k * Math.PI) * 2.0;
          shard.rotation.x += 0.22;
          shard.rotation.z += 0.16;
          (shard.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k);
        }
      },
      dispose: () => disposers.forEach((run) => run()),
    };
  }

  // hammer — 불꽃 기둥
  const ring = flatRing("#ffb347", 0.6, 0.95, 0.9);
  keep(ring);
  const flames: THREE.Mesh[] = [];
  for (let index = 0; index < 7; index += 1) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 1.6, 6),
      new THREE.MeshBasicMaterial({ color: index % 2 === 0 ? "#ffb347" : "#ff6b3d", transparent: true, opacity: 0.85 }),
    );
    const angle = (index / 7) * Math.PI * 2;
    flame.position.set(Math.cos(angle) * 1.5, 0.4, Math.sin(angle) * 1.5);
    flame.userData.angle = angle;
    keep(flame);
    flames.push(flame);
  }
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 12, 8),
    new THREE.MeshBasicMaterial({ color: "#fff3a8", transparent: true, opacity: 0.9 }),
  );
  core.position.y = 0.9;
  keep(core);
  return {
    group,
    t: 0,
    dur: 1.5,
    update: (k: number) => {
      ring.scale.setScalar(0.8 + k * 6.0);
      (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
      core.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 1.9);
      (core.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - k));
      for (const flame of flames) {
        const angle = Number(flame.userData.angle ?? 0);
        const radius = 1.5 + k * 4.2;
        flame.position.set(Math.cos(angle) * radius, 0.5 + Math.sin(k * Math.PI) * 1.6, Math.sin(angle) * radius);
        flame.scale.setScalar(1 - k * 0.45);
        (flame.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - k));
      }
    },
    dispose: () => disposers.forEach((run) => run()),
  };
}

/* ------------------------------------------------------------------ *
 * 히어로 겹 — 자리·달리기·필살기·복귀
 * ------------------------------------------------------------------ */

interface Actor {
  hero: Hero;
  group: THREE.Group;
  body: THREE.Group;
  arm: THREE.Group | null;
  home: HeroStandSpot;
  state: "home" | "run" | "skill" | "return";
  t: number;
  x: number;
  z: number;
  heading: number;
  target: { x: number; z: number } | null;
  struck: boolean;
  effect: Effect | null;
  idle: number;
}

const RUN_SPEED = 9.5;
const BACK_SPEED = 6.5;
const SKILL_DURATION = 1.55;
const STRIKE_AT = 0.52;

export function createHeroLayer(options: HeroLayerOptions): HeroLayer {
  const { scene, reducedMotion = false } = options;
  const emit = options.onEvent ?? (() => undefined);
  const damageAt = options.damage ?? (() => 0);

  const group = new THREE.Group();
  group.name = "taerin-heroes";
  scene.add(group);

  const actors = new Map<string, Actor>();
  let playerPos = { x: 0, z: 0 };

  function addHero(hero: Hero): void {
    if (actors.has(hero.id)) return;
    const spot = HERO_SPOTS[hero.id] ?? { x: 0, z: -8, ry: 0 };
    const figure = buildHero(hero.look);
    figure.position.set(spot.x, 0, spot.z);
    figure.rotation.y = spot.ry;
    group.add(figure);
    actors.set(hero.id, {
      hero,
      group: figure,
      body: figure.userData.body as THREE.Group,
      arm: (figure.userData.arm as THREE.Group | null) ?? null,
      home: spot,
      state: "home",
      t: 0,
      x: spot.x,
      z: spot.z,
      heading: spot.ry,
      target: null,
      struck: false,
      effect: null,
      idle: Math.random() * Math.PI * 2,
    });
  }

  function removeHero(heroId: string): void {
    const actor = actors.get(heroId);
    if (!actor) return;
    if (actor.effect) {
      group.remove(actor.effect.group);
      disposeTree(actor.effect.group);
      actor.effect = null;
    }
    group.remove(actor.group);
    disposeTree(actor.group);
    actors.delete(heroId);
  }

  function setUnlocked(ids: string[]): void {
    const wanted = new Set(ids);
    for (const id of [...actors.keys()]) {
      if (!wanted.has(id)) removeHero(id);
    }
    // 카탈로그 순서대로 — 서버가 준 id 중 아는 것만
    for (const id of HEROES_LOOK_ORDER) {
      if (!wanted.has(id)) continue;
      const actor = actors.get(id);
      if (actor) continue;
      const hero = HERO_BY_ID.get(id);
      if (hero) addHero(hero);
    }
  }

  function summon(heroId: string): boolean {
    const actor = actors.get(heroId);
    if (!actor || actor.state !== "home") return false;
    const tx = Math.max(-3.2, Math.min(3.2, playerPos.x + 1.6));
    const tz = Math.max(-11.5, Math.min(6.5, playerPos.z - 3.8));
    actor.target = { x: tx, z: tz };
    actor.state = "run";
    actor.t = 0;
    actor.struck = false;
    emit({
      kind: "awaken",
      hero: actor.hero.id,
      name: actor.hero.name,
      quote: actor.hero.quote,
      skill: actor.hero.skill.name,
      skillEmoji: actor.hero.skill.emoji,
    });
    return true;
  }

  function spawnEffect(actor: Actor, x: number, z: number): void {
    const skill = actor.hero.skill;
    const effect = makeEffect(skill.kind, skill.color, actor.hero.accent);
    // 길은 살짝 높습니다(도로 상자 위 0.18m) — 이펙트가 길에 묻히지 않게 조금 띄웁니다.
    effect.group.position.set(x, 0.22, z);
    group.add(effect.group);
    actor.effect = effect;
  }

  function updatePose(actor: Actor, dt: number): void {
    const arm = actor.arm;
    const skill = actor.hero.skill;
    if (actor.state === "home") {
      actor.idle += dt;
      actor.body.position.y = Math.sin(actor.idle * 1.8) * 0.03;
      actor.body.rotation.y = Math.sin(actor.idle * 0.6) * 0.1;
      if (arm) {
        arm.rotation.x = -0.08 + Math.sin(actor.idle * 1.6) * 0.05;
        arm.rotation.z = 0;
      }
      return;
    }
    if (actor.state === "run" || actor.state === "return") {
      const speed = actor.state === "run" ? RUN_SPEED : BACK_SPEED;
      actor.t += dt;
      const bob = Math.abs(Math.sin(actor.t * speed * 1.6)) * 0.09;
      actor.body.position.y = bob;
      actor.body.rotation.x = actor.state === "run" ? 0.22 : 0.1;
      actor.body.rotation.y = Math.sin(actor.t * speed * 1.6) * 0.16;
      if (arm) {
        arm.rotation.x = -0.9 - Math.sin(actor.t * 9) * 0.5;
        arm.rotation.z = 0.1;
      }
      return;
    }
    // skill — 무기별 모션
    actor.t += dt;
    actor.body.position.y = Math.sin(Math.min(1, actor.t / 0.25) * Math.PI) * 0.12;
    const phase = Math.min(1, actor.t / 0.5);
    if (!arm) return;
    if (skill.kind === "shockwave") {
      // 방패를 앞으로 내밀고 어깨로 부딪힙니다
      arm.rotation.x = -1.5 + Math.sin(phase * Math.PI) * 0.4;
      arm.rotation.z = 0.3;
      actor.body.rotation.y = -0.4 * Math.sin(phase * Math.PI);
      actor.body.rotation.x = 0.3 * Math.sin(phase * Math.PI);
    } else if (skill.kind === "laser") {
      // 분필을 높이 들었다가 앞으로 뻗습니다
      arm.rotation.x = -2.3 + phase * 2.0;
      arm.rotation.z = -0.25;
      actor.body.rotation.x = -0.08;
    } else if (skill.kind === "barrier") {
      // 마법서를 들어 올립니다
      arm.rotation.x = -2.1 + Math.sin(phase * Math.PI) * 0.2;
      arm.rotation.z = 0.35;
      actor.body.rotation.x = -0.12;
      actor.body.rotation.y = Math.sin(actor.t * 4) * 0.08;
    } else if (skill.kind === "rainbow") {
      // 붓을 크게 휘두릅니다
      arm.rotation.x = -1.0;
      arm.rotation.z = -0.4 - Math.sin(phase * Math.PI) * 1.5;
      actor.body.rotation.y = Math.sin(phase * Math.PI * 2) * 0.5;
    } else {
      // 망치를 머리 위로 올렸다 내리칩니다
      if (phase < 0.6) {
        arm.rotation.x = -0.4 - (phase / 0.6) * 2.2;
      } else {
        const k = (phase - 0.6) / 0.4;
        arm.rotation.x = -2.6 + k * 3.1;
        actor.body.rotation.x = k * 0.34;
      }
      arm.rotation.z = -0.1;
    }
  }

  function frame(dt: number, player: { x: number; z: number }): void {
    playerPos = { x: player.x, z: player.z };
    for (const actor of actors.values()) {
      if (actor.state === "run" && actor.target) {
        const dx = actor.target.x - actor.x;
        const dz = actor.target.z - actor.z;
        const distance = Math.hypot(dx, dz);
        actor.heading = Math.atan2(dx, dz);
        if (distance < 0.4) {
          actor.x = actor.target.x;
          actor.z = actor.target.z;
          actor.state = "skill";
          actor.t = 0;
          actor.heading = Math.PI; // 몬스터가 오는 쪽(-z)을 봅니다
        } else {
          const step = Math.min(distance, RUN_SPEED * dt);
          actor.x += (dx / distance) * step;
          actor.z += (dz / distance) * step;
        }
      } else if (actor.state === "skill") {
        if (!actor.struck && actor.t >= STRIKE_AT) {
          actor.struck = true;
          const skill = actor.hero.skill;
          // 필살기 중심은 히어로 앞쪽 — 몬스터가 몰려오는 자리
          const cx = actor.x;
          const cz = actor.z - 1.6;
          if (!reducedMotion) spawnEffect(actor, cx, cz);
          const kills = damageAt(cx, cz, skill.radius, skill.damage);
          emit({
            kind: "strike",
            hero: actor.hero.id,
            name: actor.hero.name,
            skill: skill.name,
            kills,
            x: cx,
            z: cz,
          });
        }
        if (actor.t >= SKILL_DURATION) {
          actor.state = "return";
          actor.t = 0;
          actor.heading = actor.home.ry;
          emit({ kind: "back", hero: actor.hero.id, name: actor.hero.name });
        }
      } else if (actor.state === "return") {
        const dx = actor.home.x - actor.x;
        const dz = actor.home.z - actor.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 0.3) {
          actor.x = actor.home.x;
          actor.z = actor.home.z;
          actor.state = "home";
          actor.heading = actor.home.ry;
          actor.body.rotation.x = 0;
          actor.body.rotation.y = 0;
        } else {
          const step = Math.min(distance, BACK_SPEED * dt);
          actor.heading = Math.atan2(dx, dz);
          actor.x += (dx / distance) * step;
          actor.z += (dz / distance) * step;
        }
      }
      updatePose(actor, dt);
      actor.group.position.set(actor.x, 0, actor.z);
      actor.group.rotation.y = actor.heading;
      if (actor.effect) {
        actor.effect.t += dt;
        const k = Math.min(1, actor.effect.t / actor.effect.dur);
        actor.effect.update(k);
        if (k >= 1) {
          group.remove(actor.effect.group);
          disposeTree(actor.effect.group);
          actor.effect = null;
        }
      }
    }
  }

  function dispose(): void {
    for (const id of [...actors.keys()]) removeHero(id);
    scene.remove(group);
    disposeTree(group);
  }

  return {
    group,
    setUnlocked,
    summon,
    active: () => [...actors.values()].some((actor) => actor.state !== "home"),
    spots: () =>
      [...actors.values()].map((actor) => ({
        id: actor.hero.id,
        name: actor.hero.name,
        x: actor.x,
        z: actor.z,
        state: actor.state,
      })),
    stateOf: (heroId: string) => actors.get(heroId)?.state ?? "away",
    effects: () => [...actors.values()].filter((actor) => actor.effect !== null).length,
    frame,
    dispose,
  };
}

/* ------------------------------------------------------------------ *
 * 카탈로그 — 화면 lib(`taerinHeroes.ts`)과 같은 5명
 * ------------------------------------------------------------------ */

const HERO_BY_ID = new Map<string, Hero>(FALLBACK_HEROES.map((hero) => [hero.id, hero]));
const HEROES_LOOK_ORDER: readonly string[] = HERO_ORDER;

export function heroLooks(): string[] {
  return FALLBACK_HEROES.map((hero) => hero.look);
}

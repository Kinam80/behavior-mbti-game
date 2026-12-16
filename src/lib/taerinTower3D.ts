/**
 * 🏰 태린이 마을 v3.15.0 — **방어 타워 3D 겹**.
 *
 * 2026-12-16 사용자 확정 사양(#20032)
 * - 마을에 **방어 타워 한 개**가 늘 서 있고(레벨 1~5 로 모습이 바뀝니다), 옆에 **경찰 NPC**가 지킵니다.
 * - 마을 습격은 **몬스터 5마리 · 60초**. 몬스터는 **타워 근처에서 태어나 타워 둘레로 모입니다**
 *   (엉뚱한 곳에서 헤매지 않습니다).
 * - 타워는 1.0초마다 가장 가까운 몬스터에게 **투사체를 실제로 쏘고**, 맞은 몬스터의 HP 가 줄며,
 *   HP 가 0이 되면 쓰러집니다. 처치 수는 화면이 받아 `🏰 타워가 막은 마릿수` 로 보여 줍니다.
 *
 * 규칙(밸런스)은 `taerinTower.ts` 한 곳에 있습니다 — 이 파일은 그리는 일만 합니다.
 */

import * as THREE from "three";
import { ball, blobShadow, box, cyl, mergeParts } from "./taerinWorldArt";
import { buildPoliceFigure, buildWaveMonster } from "./taerinDefense3D";
import { makeEmojiSprite } from "./taerinCombat3D";
import {
  POLICE_SPOT,
  RAID_MONSTER_COUNT,
  RAID_MONSTER_HP,
  RAID_MONSTER_SPEED,
  RAID_RING,
  RAID_SECONDS,
  RAID_SPAWNS,
  TOWER_SPOT,
  towerSpec,
  type TowerLevelSpec,
} from "./taerinTower";

/** 습격에 나오는 몬스터 5종(자리 순서대로) — 모양만 다르고 HP 는 같습니다 */
export const RAID_LOOKS = ["slime", "bat", "boar", "wolf", "mushroom"] as const;
export const RAID_NAMES = ["그림자 슬라임", "어둠 박쥐", "가시 멧돼지", "유령 늑대", "포자 버섯"] as const;

export type TowerEvent =
  | { kind: "raid-start"; monsters: number; seconds: number; level: number }
  | { kind: "fire"; level: number }
  | {
      kind: "damage";
      name: string;
      damage: number;
      hp: number;
      maxHp: number;
      x: number;
      z: number;
    }
  | { kind: "kill"; name: string; x: number; z: number; kills: number; shots: number }
  | { kind: "raid-end"; kills: number; escaped: number; total: number };

export interface TowerMonsterSpot {
  name: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  dead: boolean;
}

export interface TowerLayer {
  group: THREE.Group;
  /** 단계가 바뀌면 타워 모습을 다시 짓습니다(1~5) */
  setLevel: (level: number) => void;
  level: () => number;
  /** 습격 시작 — 이미 습격 중이면 false */
  startRaid: (level?: number) => boolean;
  /** 습격을 즉시 정리(몬스터·투사체 제거) */
  stopRaid: () => void;
  frame: (dt: number) => void;
  active: () => boolean;
  kills: () => number;
  shots: () => number;
  alive: () => number;
  total: () => number;
  /** 습격 남은 시간(초) */
  remaining: () => number;
  spots: () => TowerMonsterSpot[];
  /** 타워 자리 — 화면이 "가까이 왔는지" 재는 데 씁니다 */
  base: () => { x: number; z: number };
  /** 타워 꼭대기(피격·발사 연출 확인용) */
  top: () => { x: number; y: number; z: number };
  /** 방어 유닛 목록(검사용) — 타워 1기 + 경찰 NPC 1명 */
  units: () => { kind: "tower" | "police"; x: number; z: number; level: number }[];
  /** 이 타워 겹이 만들어진 시각(검사용 — 3D 장면이 다시 만들어졌는지 확인) */
  createdAt: () => number;
  dispose: () => void;
}

interface MonsterEntry {
  index: number;
  name: string;
  group: THREE.Group;
  body: THREE.Group;
  shadow: THREE.Mesh;
  hp: number;
  maxHp: number;
  x: number;
  z: number;
  phase: number;
  dead: boolean;
  dying: number;
  flash: number;
}

interface Shot {
  mesh: THREE.Mesh;
  active: boolean;
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: MonsterEntry | null;
  t: number;
  dur: number;
  damage: number;
}

export interface TowerLayerOptions {
  scene: THREE.Scene;
  reducedMotion?: boolean;
  onEvent?: (event: TowerEvent) => void;
  /** 처음 단계(기본 1) */
  level?: number;
}

/** 타워 높이(단계별) — 멀리서도 보이게 단계마다 조금씩 높아집니다 */
const TOWER_HEIGHT = [2.8, 3.2, 3.6, 4.0, 4.4];

export function createTowerLayer(options: TowerLayerOptions): TowerLayer {
  const { scene, reducedMotion = false } = options;
  const emit = options.onEvent ?? (() => undefined);

  const group = new THREE.Group();
  group.name = "taerin-tower";
  scene.add(group);

  let currentLevel = Math.max(1, Math.min(5, Math.round(options.level ?? 1)));
  const createdAt = Date.now();
  let towerNode: THREE.Group | null = null;
  let head: THREE.Group | null = null;
  let muzzle: THREE.Object3D | null = null;
  let badge: THREE.Sprite | null = null;
  let lamp: THREE.Mesh | null = null;
  let recoil = 0;
  let aimYaw = Math.PI;

  /* ---------------- 경찰 NPC (늘 서 있음 · 싸우지 않음) ---------------- */
  const police = buildPoliceFigure(0);
  police.name = "taerin-tower-police";
  police.position.set(POLICE_SPOT.x, 0, POLICE_SPOT.z);
  police.rotation.y = Math.PI * 0.62;
  police.userData.hit = { kind: "tower" };
  group.add(police);
  const policeShadow = blobShadow(0.4, 0.55);
  policeShadow.position.set(POLICE_SPOT.x, 0.16, POLICE_SPOT.z);
  group.add(policeShadow);

  /* ---------------- 타워 짓기(단계별) ---------------- */
  function disposeTree(node: THREE.Object3D): void {
    node.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material?.dispose();
    });
  }

  function buildTower(spec: TowerLevelSpec): void {
    if (towerNode) {
      group.remove(towerNode);
      disposeTree(towerNode);
      towerNode = null;
    }
    const node = new THREE.Group();
    node.name = "taerin-tower-body";
    node.userData.hit = { kind: "tower" };
    const height = TOWER_HEIGHT[spec.level - 1] ?? 2.4;

    /* 바닥 — 돌 받침 + 흙 */
    node.add(
      mergeParts(
        [
          cyl(1.24, 1.38, 0.12, "#8d8a80", { y: 0.06 }, 16),
          cyl(0.94, 1.0, 0.16, "#a8a49a", { y: 0.18 }, 16),
        ],
        { flat: true },
      ),
    );
    /* 몸통 — 단계마다 색·모양이 다르지만, 어느 단계든 **망루처럼** 보이게 짓습니다 */
    if (spec.level <= 1) {
      /* 나무 망루 — 네 기둥 + 두 층 판자 + 대각 버팀목 + 난간 */
      const posts: ReturnType<typeof box>[] = [];
      for (const [px, pz] of [
        [-0.56, -0.56],
        [0.56, -0.56],
        [-0.56, 0.56],
        [0.56, 0.56],
      ] as const) {
        posts.push(box(0.16, height, 0.16, spec.body, { x: px, y: height / 2 + 0.2, z: pz }));
        /* 대각 버팀목 — 기둥이 쓰러지지 않게 */
        posts.push(box(0.08, 1.1, 0.08, spec.accent, {
          x: px * 0.72,
          y: height * 0.34,
          z: pz,
          rz: px > 0 ? -0.36 : 0.36,
        }));
      }
      posts.push(box(1.36, 0.12, 1.36, spec.accent, { y: height * 0.55 }));
      posts.push(box(1.52, 0.14, 1.52, spec.body, { y: height + 0.1 }));
      /* 난간 — 위층을 감싸는 네 줄 */
      for (const [rx, rz, w, d] of [
        [0, -0.72, 1.5, 0.07],
        [0, 0.72, 1.5, 0.07],
        [-0.72, 0, 0.07, 1.5],
        [0.72, 0, 0.07, 1.5],
      ] as const) {
        posts.push(box(w, 0.1, d, spec.accent, { x: rx, y: height + 0.44, z: rz }));
        posts.push(box(w, 0.1, d, spec.accent, { x: rx, y: height + 0.24, z: rz }));
      }
      node.add(mergeParts(posts, { flat: true }));
    } else if (spec.level <= 3) {
      /* 돌·철 탑 — 통짜 몸통 + 창 + 난간 */
      node.add(
        mergeParts(
          [
            cyl(0.6, 0.78, height - 0.5, spec.body, { y: (height - 0.5) / 2 + 0.26 }, 14),
            cyl(0.98, 1.0, 0.16, spec.accent, { y: height + 0.06 }, 14),
            box(0.24, 0.46, 0.08, "#2b3350", { y: height * 0.62, z: 0.66 }),
            box(0.24, 0.46, 0.08, "#2b3350", { y: height * 0.62, z: -0.66 }),
            box(0.08, 0.46, 0.24, "#2b3350", { x: 0.66, y: height * 0.62 }),
            box(0.08, 0.46, 0.24, "#2b3350", { x: -0.66, y: height * 0.62 }),
          ],
          { flat: true },
        ),
      );
      for (const [rx, rz, w, d] of [
        [0, -0.86, 1.8, 0.07],
        [0, 0.86, 1.8, 0.07],
        [-0.86, 0, 0.07, 1.8],
        [0.86, 0, 0.07, 1.8],
      ] as const) {
        node.add(mergeParts([box(w, 0.1, d, spec.accent, { x: rx, y: height + 0.4, z: rz })], { flat: true }));
      }
    } else {
      /* 번개·별빛 탑 — 뾰족한 몸통 + 빛나는 고리 + 난간 */
      node.add(
        mergeParts(
          [
            cyl(0.54, 0.86, height - 0.6, spec.body, { y: (height - 0.6) / 2 + 0.28 }, 14),
            cyl(1.02, 1.02, 0.14, spec.accent, { y: height + 0.08 }, 14),
          ],
          { flat: true },
        ),
      );
      for (const ringY of [height * 0.42, height * 0.66]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.055, 10, 28),
          new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0.85 }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ringY;
        ring.name = "taerin-tower-ring";
        node.add(ring);
      }
    }
    /* 사다리 — 사람이 오르는 망루처럼 보이게 */
    node.add(
      mergeParts(
        [
          box(0.06, height - 0.3, 0.06, "#6b5334", { x: -0.18, y: (height - 0.3) / 2 + 0.24, z: 0.8 }),
          box(0.06, height - 0.3, 0.06, "#6b5334", { x: 0.18, y: (height - 0.3) / 2 + 0.24, z: 0.8 }),
          ...Array.from({ length: 6 }, (_, step) =>
            box(0.4, 0.05, 0.05, "#8a6f4f", { y: 0.5 + step * ((height - 0.6) / 6), z: 0.8 }),
          ),
        ],
        { flat: true },
      ),
    );

    /* 머리(조준·발사) — 위에 얹혀 좌우로 돕니다 */
    const headGroup = new THREE.Group();
    headGroup.name = "taerin-tower-head";
    headGroup.position.y = height + 0.42;
    headGroup.add(
      mergeParts(
        [
          cyl(0.34, 0.42, 0.28, spec.accent, { y: 0 }, 12),
          box(0.44, 0.34, 0.52, spec.body, { y: 0.24 }),
        ],
        { flat: true },
      ),
    );
    /* 포신 — -Z(몬스터가 오는 쪽)를 향합니다 */
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.12, 0.62, 12),
      new THREE.MeshStandardMaterial({ color: spec.body, roughness: 0.5, metalness: 0.4 }),
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.26, -0.5);
    headGroup.add(barrel);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.26, -0.84);
    headGroup.add(tip);
    /* 단계 표시 — 머리 위 작은 별(켜진 개수 = 단계) */
    const stars: ReturnType<typeof ball>[] = [];
    for (let index = 0; index < 5; index += 1) {
      const lit = index < spec.level;
      stars.push(
        ball(0.075, lit ? "#ffe066" : "#5a5a6a", {
          x: -0.4 + index * 0.2,
          y: 0.56,
          z: 0.02,
        }),
      );
    }
    headGroup.add(mergeParts(stars));
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      new THREE.MeshBasicMaterial({ color: spec.accent, transparent: true, opacity: 0.9 }),
    );
    glow.position.set(0, 0.26, -0.86);
    glow.name = "taerin-tower-glow";
    headGroup.add(glow);

    node.add(headGroup);
    head = headGroup;
    muzzle = tip;
    lamp = glow;

    /* 깃발 — 멀리서도 "저게 방어 타워" 라고 알아보게 */
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8),
      new THREE.MeshStandardMaterial({ color: "#8f8677", roughness: 0.6 }),
    );
    pole.position.set(0.52, height + 0.95, 0);
    node.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.36),
      new THREE.MeshBasicMaterial({ color: spec.accent, side: THREE.DoubleSide }),
    );
    flag.position.set(0.85, height + 1.32, 0);
    flag.name = "taerin-tower-flag";
    node.add(flag);

    /* 이름표 — 🏰 + 단계 (멀리서도 보이게) */
    if (badge) {
      node.remove(badge);
      badge = null;
    }
    badge = makeEmojiSprite("🏰", 0.62, 96);
    badge.position.set(0, height + 1.75, 0);
    node.add(badge);

    const light = new THREE.PointLight(new THREE.Color(spec.accent), spec.level >= 4 ? 0.9 : 0.35, 6);
    light.position.set(0, height + 0.6, 0);
    node.add(light);

    node.position.set(TOWER_SPOT.x, 0, TOWER_SPOT.z);
    node.rotation.y = Math.PI; // 길(＋z 쪽에서 오는 사람)을 봅니다
    group.add(node);
    towerNode = node;
    aimYaw = Math.PI;
  }

  const towerShadow = blobShadow(1.5, 0.5);
  towerShadow.position.set(TOWER_SPOT.x, 0.16, TOWER_SPOT.z);
  group.add(towerShadow);

  /* ---------------- 투사체 풀 ---------------- */
  const projectiles: Shot[] = [];
  for (let index = 0; index < 10; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true }),
    );
    mesh.visible = false;
    group.add(mesh);
    projectiles.push({
      mesh,
      active: false,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      target: null,
      t: 0,
      dur: 0.22,
      damage: 1,
    });
  }

  /* ---------------- 습격 상태 ---------------- */
  const monsters: MonsterEntry[] = [];
  let raidActive = false;
  let raidLeft = 0;
  let kills = 0;
  let shots = 0;
  let cool = 0.6;

  function clearMonsters(): void {
    for (const entry of monsters) {
      group.remove(entry.group);
      disposeTree(entry.group);
    }
    monsters.length = 0;
    for (const shot of projectiles) {
      shot.active = false;
      shot.mesh.visible = false;
    }
  }

  function startRaid(level?: number): boolean {
    if (raidActive) return false;
    if (typeof level === "number" && level >= 1 && level <= 5) setLevel(level);
    clearMonsters();
    raidActive = true;
    raidLeft = RAID_SECONDS;
    kills = 0;
    shots = 0;
    cool = 0.4;
    const spec = towerSpec(currentLevel);
    for (let index = 0; index < RAID_MONSTER_COUNT; index += 1) {
      const name = RAID_NAMES[index] ?? `몬스터 ${index + 1}`;
      const look = RAID_LOOKS[index] ?? "slime";
      const node = buildWaveMonster(look);
      node.name = `taerin-raid-monster-${index}`;
      const body = (node.userData.body as THREE.Group | undefined) ?? node;
      const spawn = RAID_SPAWNS[index] ?? { x: 0, z: -8 };
      node.position.set(spawn.x, 0, spawn.z);
      group.add(node);
      const shadow = blobShadow(0.34, 0.5);
      shadow.position.set(spawn.x, 0.15, spawn.z);
      group.add(shadow);
      monsters.push({
        index,
        name,
        group: node,
        body,
        shadow,
        hp: RAID_MONSTER_HP,
        maxHp: RAID_MONSTER_HP,
        x: spawn.x,
        z: spawn.z,
        phase: Math.random() * Math.PI * 2,
        dead: false,
        dying: 0,
        flash: 0,
      });
    }
    emit({ kind: "raid-start", monsters: RAID_MONSTER_COUNT, seconds: RAID_SECONDS, level: spec.level });
    return true;
  }

  function stopRaid(): void {
    clearMonsters();
    raidActive = false;
    raidLeft = 0;
  }

  /** 살아 있는 몬스터 중 사거리 안에서 가장 가까운 하나 */
  function pickTarget(spec: TowerLevelSpec): MonsterEntry | null {
    let best: { distance: number; entry: MonsterEntry } | null = null;
    for (const entry of monsters) {
      if (entry.dead) continue;
      const distance = Math.hypot(entry.x - TOWER_SPOT.x, entry.z - TOWER_SPOT.z);
      if (distance > spec.range) continue;
      if (!best || distance < best.distance) best = { distance, entry };
    }
    return best?.entry ?? null;
  }

  function fireAt(target: MonsterEntry, spec: TowerLevelSpec): void {
    const shot = projectiles.find((entry) => !entry.active) ?? projectiles[0];
    if (!shot) return;
    const from = muzzle
      ? muzzle.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(TOWER_SPOT.x, TOWER_HEIGHT[currentLevel - 1] + 0.6, TOWER_SPOT.z);
    shot.active = true;
    shot.mesh.visible = true;
    (shot.mesh.material as THREE.MeshBasicMaterial).color.set(spec.accent);
    shot.from.copy(from);
    shot.to.set(target.x, 0.78, target.z);
    shot.target = target;
    shot.t = 0;
    shot.damage = spec.damage;
    shot.mesh.position.copy(from);
    shots += 1;
    recoil = 1;
    emit({ kind: "fire", level: spec.level });
  }

  function hitMonster(entry: MonsterEntry, damage: number): void {
    if (entry.dead) return;
    entry.hp = Math.max(0, entry.hp - damage);
    entry.flash = 1;
    if (entry.hp <= 0) {
      entry.dead = true;
      entry.dying = 0.001;
      kills += 1;
      emit({ kind: "kill", name: entry.name, x: entry.x, z: entry.z, kills, shots });
    } else {
      emit({
        kind: "damage",
        name: entry.name,
        damage,
        hp: entry.hp,
        maxHp: entry.maxHp,
        x: entry.x,
        z: entry.z,
      });
    }
  }

  function endRaid(): void {
    const escaped = monsters.filter((entry) => !entry.dead).length;
    raidActive = false;
    raidLeft = 0;
    emit({ kind: "raid-end", kills, escaped, total: RAID_MONSTER_COUNT });
  }

  function frame(dt: number): void {
    const spec = towerSpec(currentLevel);
    const step = Math.min(0.05, Math.max(0, dt));

    /* 🚓 경찰 NPC — 제자리에서 가볍게 숨쉬듯 */
    police.position.y = Math.sin(performance.now() / 900) * 0.02;

    /* 몬스터 — 타워 둘레 자리로 걸어가 머뭅니다 */
    for (const entry of monsters) {
      if (entry.dead) {
        if (entry.dying > 0) {
          entry.dying += step;
          entry.group.rotation.z = Math.min(Math.PI / 2, entry.dying * 4);
          entry.group.position.y = Math.max(-0.6, -entry.dying * 0.9);
          entry.shadow.visible = false;
          if (entry.dying > 0.8) {
            entry.group.visible = false;
          }
        }
        continue;
      }
      const target = RAID_RING[entry.index] ?? RAID_RING[0]!;
      const dx = target.x - entry.x;
      const dz = target.z - entry.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.05) {
        const move = Math.min(distance, RAID_MONSTER_SPEED * step);
        entry.x += (dx / distance) * move;
        entry.z += (dz / distance) * move;
      }
      entry.group.position.x = entry.x;
      entry.group.position.z = entry.z;
      entry.phase += step * 4;
      entry.body.position.y = Math.abs(Math.sin(entry.phase)) * 0.07;
      /* 타워를 바라봅니다 */
      entry.group.rotation.y = Math.atan2(TOWER_SPOT.x - entry.x, TOWER_SPOT.z - entry.z);
      entry.shadow.position.set(entry.x, 0.15, entry.z);
      if (entry.flash > 0) {
        entry.flash = Math.max(0, entry.flash - step * 4);
        const scale = reducedMotion ? 1 : 1 + entry.flash * 0.08;
        entry.group.scale.setScalar(scale);
      } else {
        entry.group.scale.setScalar(1);
      }
    }

    /* 발사 — 1.0초마다 사거리 안 가장 가까운 몬스터 */
    if (raidActive) {
      raidLeft = Math.max(0, raidLeft - step);
      cool -= step;
      const target = pickTarget(spec);
      if (target) {
        if (head) {
          const want = Math.atan2(target.x - TOWER_SPOT.x, target.z - TOWER_SPOT.z) + Math.PI;
          let delta = want - aimYaw;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          aimYaw += delta * Math.min(1, step * 6);
          head.rotation.y = aimYaw;
        }
        if (cool <= 0) {
          cool = spec.interval;
          fireAt(target, spec);
        }
      } else if (cool <= 0) {
        cool = 0.2;
      }
    }

    entryLoop: for (const shot of projectiles) {
      if (!shot.active) continue;
      shot.t += step;
      const t = Math.min(1, shot.t / shot.dur);
      shot.mesh.position.lerpVectors(shot.from, shot.to, t);
      if (t >= 1) {
        shot.active = false;
        shot.mesh.visible = false;
        if (shot.target && !shot.target.dead) hitMonster(shot.target, shot.damage);
        if (monsters.every((entry) => entry.dead) && raidActive) {
          endRaid();
          break entryLoop;
        }
      }
    }

    /* 포신 반동·빛 — 발사할 때만 */
    if (recoil > 0) {
      recoil = Math.max(0, recoil - step * 6);
      if (head) head.position.z = recoil * 0.06;
    }
    if (lamp) {
      const material = lamp.material as THREE.MeshBasicMaterial;
      material.opacity = reducedMotion ? 0.8 : 0.55 + Math.abs(Math.sin(performance.now() / 320)) * 0.45;
    }

    if (raidActive && raidLeft <= 0) endRaid();
  }

  function setLevel(level: number): void {
    const next = Math.max(1, Math.min(5, Math.round(Number(level) || 1)));
    if (next === currentLevel && towerNode) return;
    currentLevel = next;
    buildTower(towerSpec(next));
    if (badge) badge.userData.level = next;
  }

  buildTower(towerSpec(currentLevel));

  return {
    group,
    setLevel,
    level: () => currentLevel,
    startRaid,
    stopRaid,
    frame,
    active: () => raidActive,
    kills: () => kills,
    shots: () => shots,
    alive: () => monsters.filter((entry) => !entry.dead).length,
    total: () => RAID_MONSTER_COUNT,
    remaining: () => raidLeft,
    spots: () =>
      monsters.map((entry) => ({
        name: entry.name,
        x: entry.x,
        z: entry.z,
        hp: entry.hp,
        maxHp: entry.maxHp,
        dead: entry.dead,
      })),
    base: () => ({ x: TOWER_SPOT.x, z: TOWER_SPOT.z }),
    top: () => ({ x: TOWER_SPOT.x, y: TOWER_HEIGHT[currentLevel - 1] + 1.2, z: TOWER_SPOT.z }),
    units: () => [
      { kind: "tower", x: TOWER_SPOT.x, z: TOWER_SPOT.z, level: currentLevel },
      { kind: "police", x: POLICE_SPOT.x, z: POLICE_SPOT.z, level: 1 },
    ],
    createdAt: () => createdAt,
    dispose: () => {
      clearMonsters();
      if (towerNode) disposeTree(towerNode);
      scene.remove(group);
      disposeTree(group);
    },
  };
}

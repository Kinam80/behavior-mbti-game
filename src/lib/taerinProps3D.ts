/**
 * 🎨 편집용 3D 소품 (v3.8.0) — 마을에 직접 놓아 보는 나무·벤치·가로등·꽃밭·몬스터·광석.
 *
 * 마을의 정적 소품(taerinWorldArt)은 정점 색을 구워 한 메시로 합쳐 그리므로
 * 하나씩 옮기고 돌릴 수 없습니다. 편집기에서 놓는 소품은 **각자 하나의 그룹**으로 만들어
 * 자리·회전·크기를 실시간으로 바꿀 수 있게 합니다.
 */

import * as THREE from "three";

export type WorldPropKind = "tree" | "bench" | "lamp" | "flower" | "monster" | "ore" | "gather";

export interface WorldPropDef {
  kind: WorldPropKind;
  label: string;
  emoji: string;
  /** 땅에 놓았을 때 차지하는 반지름(m) — 미리보기·겹침 안내 */
  radius: number;
}

export const WORLD_PROP_DEFS: WorldPropDef[] = [
  { kind: "tree", label: "나무", emoji: "🌳", radius: 1.1 },
  { kind: "bench", label: "벤치", emoji: "🪑", radius: 0.9 },
  { kind: "lamp", label: "가로등", emoji: "🏮", radius: 0.5 },
  { kind: "flower", label: "꽃밭", emoji: "🌸", radius: 0.9 },
  { kind: "monster", label: "몬스터 스폰", emoji: "👾", radius: 0.8 },
  { kind: "ore", label: "광석 노드", emoji: "⛏️", radius: 0.8 },
  { kind: "gather", label: "채집 나무", emoji: "🌲", radius: 1.1 },
];

export function propDef(kind: WorldPropKind): WorldPropDef {
  return WORLD_PROP_DEFS.find((entry) => entry.kind === kind) ?? WORLD_PROP_DEFS[0];
}

const LEAF_TONES = ["#8fc06a", "#7bb85e", "#a8cf74", "#6fae5a"];

function mat(color: string, options: { emissive?: string; emissiveIntensity?: number } = {}): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    emissive: options.emissive ?? "#000000",
    emissiveIntensity: options.emissiveIntensity ?? 0,
  });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const piece = new THREE.Mesh(geometry, material);
  return piece;
}

function buildTree(fruit = false): THREE.Group {
  const group = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 7), mat("#b08a63"));
  trunk.position.y = 0.75;
  group.add(trunk);
  const crown = mesh(new THREE.SphereGeometry(0.95, 9, 7), mat(LEAF_TONES[0]));
  crown.position.y = 2.0;
  crown.scale.set(1, 0.92, 1);
  group.add(crown);
  const side = mesh(new THREE.SphereGeometry(0.62, 8, 6), mat(LEAF_TONES[1]));
  side.position.set(0.5, 2.25, -0.22);
  group.add(side);
  const side2 = mesh(new THREE.SphereGeometry(0.52, 8, 6), mat(LEAF_TONES[2]));
  side2.position.set(-0.46, 2.15, 0.26);
  group.add(side2);
  if (fruit) {
    for (const [x, y, z] of [
      [0.36, 1.82, 0.42],
      [-0.4, 2.06, -0.34],
      [0.1, 2.4, 0.5],
      [-0.18, 1.7, -0.55],
    ] as const) {
      const fruitBall = mesh(new THREE.SphereGeometry(0.11, 7, 5), mat("#ef5b6b", { emissive: "#7a1622", emissiveIntensity: 0.25 }));
      fruitBall.position.set(x, y, z);
      group.add(fruitBall);
    }
  }
  return group;
}

function buildBench(): THREE.Group {
  const group = new THREE.Group();
  const seat = mesh(new THREE.BoxGeometry(1.5, 0.14, 0.52), mat("#c89a6b"));
  seat.position.y = 0.48;
  group.add(seat);
  const back = mesh(new THREE.BoxGeometry(1.5, 0.46, 0.12), mat("#c89a6b"));
  back.position.set(0, 0.72, -0.22);
  group.add(back);
  for (const side of [-0.6, 0.6]) {
    const leg = mesh(new THREE.BoxGeometry(0.12, 0.48, 0.46), mat("#8f6d4c"));
    leg.position.set(side, 0.24, 0);
    group.add(leg);
  }
  return group;
}

function buildLamp(): THREE.Group {
  const group = new THREE.Group();
  const post = mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.5, 7), mat("#6d6f86"));
  post.position.y = 1.25;
  group.add(post);
  const cap = mesh(new THREE.BoxGeometry(0.34, 0.09, 0.34), mat("#5a5c72"));
  cap.position.y = 2.55;
  group.add(cap);
  const glow = mesh(new THREE.SphereGeometry(0.17, 8, 6), mat("#fff0b8", { emissive: "#ffdf8a", emissiveIntensity: 0.9 }));
  glow.position.y = 2.58;
  group.add(glow);
  return group;
}

function buildFlowerBed(): THREE.Group {
  const group = new THREE.Group();
  const soil = mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.12, 14), mat("#9c7a58"));
  soil.position.y = 0.06;
  group.add(soil);
  const petals = ["#ffb3c8", "#ffd6e2", "#fff3b0", "#c9b6ff", "#ffffff", "#ffc9a3"];
  const spots: [number, number][] = [
    [-0.42, -0.3],
    [0.36, -0.38],
    [0.05, 0.06],
    [-0.3, 0.4],
    [0.44, 0.3],
  ];
  spots.forEach(([x, z], index) => {
    const stem = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 5), mat("#7dbb63"));
    stem.position.set(x, 0.33, z);
    group.add(stem);
    const head = mesh(new THREE.SphereGeometry(0.12, 7, 5), mat(petals[index % petals.length]));
    head.position.set(x, 0.55, z);
    group.add(head);
    const core = mesh(new THREE.SphereGeometry(0.05, 6, 4), mat("#ffe08a"));
    core.position.set(x, 0.58, z);
    group.add(core);
  });
  return group;
}

function buildMonsterSpawn(): THREE.Group {
  const group = new THREE.Group();
  const ring = mesh(
    new THREE.TorusGeometry(0.62, 0.08, 6, 22),
    mat("#8b5cf6", { emissive: "#4c1d95", emissiveIntensity: 0.7 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  const body = mesh(new THREE.SphereGeometry(0.42, 9, 7), mat("#7c4dff", { emissive: "#2e1065", emissiveIntensity: 0.35 }));
  body.position.y = 0.62;
  body.scale.set(1, 0.9, 1);
  group.add(body);
  const eye = mesh(new THREE.SphereGeometry(0.1, 7, 5), mat("#ffe066", { emissive: "#ffd43b", emissiveIntensity: 0.8 }));
  eye.position.set(0.16, 0.7, 0.36);
  group.add(eye);
  for (const side of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.1, 0.26, 6), mat("#e5e0ff"));
    horn.position.set(side * 0.2, 0.98, 0);
    horn.rotation.z = -side * 0.28;
    group.add(horn);
  }
  return group;
}

function buildOre(): THREE.Group {
  const group = new THREE.Group();
  const rock = mesh(new THREE.IcosahedronGeometry(0.62, 0), mat("#8d8fa3"));
  rock.position.y = 0.48;
  rock.scale.set(1.05, 0.82, 1);
  group.add(rock);
  const spots: [number, number, number][] = [
    [0.16, 0.86, 0.1],
    [-0.22, 0.7, 0.24],
    [0.02, 0.62, -0.36],
  ];
  for (const [x, y, z] of spots) {
    const crystal = mesh(new THREE.ConeGeometry(0.14, 0.36, 5), mat("#7fe3ff", { emissive: "#1f7fa8", emissiveIntensity: 0.6 }));
    crystal.position.set(x, y, z);
    group.add(crystal);
  }
  return group;
}

export function buildEditorProp(kind: WorldPropKind): THREE.Group {
  switch (kind) {
    case "bench":
      return buildBench();
    case "lamp":
      return buildLamp();
    case "flower":
      return buildFlowerBed();
    case "monster":
      return buildMonsterSpawn();
    case "ore":
      return buildOre();
    case "gather":
      return buildTree(true);
    default:
      return buildTree();
  }
}

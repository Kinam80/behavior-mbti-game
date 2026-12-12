/**
 * 🌲 태린이 마을 외곽 — 3D 필드 엔진(숲·돌산·유적).
 *
 * 마을(taerinWorld.ts)과 같은 약속을 씁니다.
 * - 외부 모델(GLB) 없이 기본 도형만, 카메라는 캐릭터 뒤쪽 위에서 360도 회전·핀치 줌.
 * - 노드(나무·광맥·낚시터·상자)에 다가가면 반짝이고, 몬스터는 제자리 근처를 어슬렁거립니다.
 * - `setCooldowns` 로 서버가 알려 준 남은 초를 받아 **다시 캘 수 없는 노드/숨은 몬스터**를 흐리게 그립니다.
 * - `setGuide` 로 목표 핀과 바닥 화살표(공용 `taerinGuide3D`)를 켭니다.
 */

import * as THREE from "three";
import type { AvatarParts } from "./taerinAvatar";
import type { CraftZone, FieldMonster, FieldNode } from "./taerinCraft";
import { FIELD_BOUNDS, FIELD_GATE, FIELD_SPAWN } from "./taerinCraftData";
import { createGuide, type Guide3D } from "./taerinGuide3D";
import {
  blobShadow,
  box,
  buildAvatarFigure,
  cone,
  cyl,
  makeDistantHills,
  makeSky,
  makeStars,
  paintSky,
  part,
  mergeParts,
  type Figure,
} from "./taerinWorldArt";

export type FieldHit =
  | { kind: "node"; node: FieldNode }
  | { kind: "monster"; monster: FieldMonster }
  | { kind: "player" }
  | { kind: "gate" };

export interface NearInfo {
  kind: "node" | "monster";
  id: string;
  name: string;
  emoji: string;
  distance: number;
  readyIn: number;
}

export interface TaerinField {
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setMoveIntent: (right: number, forward: number) => void;
  orbit: (dx: number, dy: number) => void;
  resetOrbit: () => void;
  zoomBy: (factor: number) => void;
  playerPose: () => { x: number; z: number; heading: number; walking: boolean };
  walkTo: (x: number, z: number) => void;
  hitTest: (ndcX: number, ndcY: number) => FieldHit | null;
  near: () => NearInfo | null;
  setCooldowns: (map: Record<string, number>) => void;
  setGuide: (target: { x: number; z: number } | null) => void;
  guideDistance: () => number;
  guideArrived: () => boolean;
  attack: (monsterId: string) => void;
  /** 마을 문에 닿았는지 — 화면이 마을로 돌려보냅니다 */
  atGate: () => boolean;
  dispose: () => void;
}

export interface FieldOptions {
  canvas: HTMLCanvasElement;
  zone: CraftZone;
  avatar: AvatarParts;
  reducedMotion?: boolean;
  startAt?: { x: number; z: number } | null;
  onContextLost?: () => void;
}

const ORBIT_DEFAULT_PITCH = 0.37;
const ORBIT_MIN_PITCH = 0.08;
const ORBIT_MAX_PITCH = 1.12;
const ORBIT_DIST = { portrait: 19.0, wide: 17.5 };
const CAMERA_LOOK_HEIGHT = 1.45;
const CAMERA_LEAD = 4.2;
const WALK_SPEED = 4.6;
const NEAR_NODE = 2.6;
const NEAR_MONSTER = 3.4;

function clampField(x: number, z: number): { x: number; z: number } {
  return {
    x: Math.min(FIELD_BOUNDS.maxX, Math.max(FIELD_BOUNDS.minX, x)),
    z: Math.min(FIELD_BOUNDS.maxZ, Math.max(FIELD_BOUNDS.minZ, z)),
  };
}

/** 캔버스에 이모지를 그려 3D 스프라이트로 — 노드·몬스터 위의 작은 이름표. */
function makeEmojiSprite(text: string, size = 0.72): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.font = "64px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 48, 52);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  return sprite;
}

function oreColor(node: FieldNode): string {
  const first = node.drops[0]?.item ?? "stone";
  const table: Record<string, string> = {
    "iron-ore": "#8d5a4a",
    "copper-ore": "#d9843c",
    quartz: "#bfe7ff",
    "gold-ore": "#ffcf4d",
    scrap: "#8a7d6b",
    "magic-crystal": "#b388ff",
    stone: "#9a958c",
    log: "#8a5a34",
    fish: "#7fc8f0",
    fiber: "#7fbb62",
    berry: "#e05b74",
  };
  return table[first] ?? "#9a958c";
}

function buildNodeProp(node: FieldNode): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.055, 6, 32),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  group.userData.ring = ring;

  if (node.tool === "axe") {
    group.add(mergeParts([cyl(0.24, 0.32, 1.5, "#8a5a34", { y: 0.75 }, 8)], { flat: true }));
    group.add(
      mergeParts(
        [
          cone(1.15, 1.5, "#4f9a52", { y: 2.1 }, 9),
          cone(0.92, 1.25, "#67b96a", { y: 2.75 }, 9),
          cone(0.62, 1.0, "#8ed58a", { y: 3.3 }, 9),
        ],
        { flat: true },
      ),
    );
    group.add(blobShadow(0.9, 0.8));
  } else if (node.tool === "rod") {
    // 낚시터 — 작은 나무 부두 + 물결 링 + 찌
    group.add(
      mergeParts(
        [
          box(1.6, 0.12, 0.8, "#b98a5c", { y: 0.12 }),
          box(0.12, 0.5, 0.12, "#8a5a34", { x: -0.7, y: 0.3, z: -0.3 }),
          box(0.12, 0.5, 0.12, "#8a5a34", { x: 0.7, y: 0.3, z: -0.3 }),
          box(0.06, 0.9, 0.06, "#d8c39a", { x: 0.6, y: 0.6, z: 0.25 }),
        ],
        { flat: true },
      ),
    );
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 32),
      new THREE.MeshBasicMaterial({ color: "#bfe7ff", transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(0, 0.02, 0.9);
    group.add(ripple);
    group.userData.ripple = ripple;
  } else if (node.tool === "hand") {
    // 덤불·상자 — 초록 덤불 또는 나무 상자
    if (node.id.includes("chest")) {
      group.add(
        mergeParts(
          [
            box(1.1, 0.7, 0.8, "#9d6b3f", { y: 0.35 }),
            box(1.16, 0.18, 0.86, "#c08a52", { y: 0.78 }),
            box(0.16, 0.24, 0.06, "#ffcf4d", { y: 0.5, z: 0.42 }),
          ],
          { flat: true },
        ),
      );
    } else {
      group.add(
        mergeParts(
          [
            part(new THREE.SphereGeometry(0.62, 10, 8), "#5a9e4c", { y: 0.5, x: -0.35 }),
            part(new THREE.SphereGeometry(0.55, 10, 8), "#6fb85b", { y: 0.62, x: 0.32, z: 0.12 }),
            part(new THREE.SphereGeometry(0.42, 10, 8), "#8ed58a", { y: 0.82, x: 0.02, z: -0.28 }),
            part(new THREE.SphereGeometry(0.1, 6, 6), "#ff8fa3", { y: 0.9, x: -0.42, z: 0.3 }),
            part(new THREE.SphereGeometry(0.09, 6, 6), "#ffd166", { y: 1.0, x: 0.3, z: 0.02 }),
          ],
          { flat: true },
        ),
      );
    }
    group.add(blobShadow(0.7, 0.55));
  } else {
    // 광맥·바위·수정 — 결정 덩어리
    const color = oreColor(node);
    const pieces: ReturnType<typeof part>[] = [];
    const spots = [
      [-0.45, 0.42, 0.1, 0.62],
      [0.3, 0.5, -0.18, 0.74],
      [0.02, 0.86, 0.24, 0.52],
      [-0.18, 0.3, 0.5, 0.5],
    ];
    for (const [x, y, z, radius] of spots) {
      pieces.push(
        part(new THREE.DodecahedronGeometry(radius, 0), color, {
          x: x as number,
          y: y as number,
          z: z as number,
          ry: (x as number) * 2,
          sx: 1,
          sy: 1.2,
        }),
      );
    }
    pieces.push(part(new THREE.DodecahedronGeometry(0.55, 0), "#7d786f", { y: 0.2, z: -0.3 }));
    group.add(mergeParts(pieces, { flat: true }));
    // 반짝이는 조각
    const sparkle = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      new THREE.MeshBasicMaterial({ color: "#fff6c9" }),
    );
    sparkle.position.set(0.4, 1.35, 0.1);
    group.add(sparkle);
    group.userData.sparkle = sparkle;
    group.add(blobShadow(0.95, 0.8));
  }
  const label = makeEmojiSprite(node.emoji, 0.78);
  label.position.set(0, node.tool === "axe" ? 3.9 : 1.9, 0);
  group.add(label);
  group.userData.label = label;
  return group;
}

function buildMonster(look: string): THREE.Group {
  const group = new THREE.Group();
  switch (look) {
    case "slime": {
      group.add(mergeParts([part(new THREE.SphereGeometry(0.62, 12, 10), "#7fd86a", { y: 0.5, sy: 0.8 })], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.12, 8, 8), "#ffffff", { y: 0.62, x: -0.2, z: 0.5 }),
        part(new THREE.SphereGeometry(0.12, 8, 8), "#ffffff", { y: 0.62, x: 0.2, z: 0.5 }),
        part(new THREE.SphereGeometry(0.055, 6, 6), "#243018", { y: 0.62, x: -0.2, z: 0.6 }),
        part(new THREE.SphereGeometry(0.055, 6, 6), "#243018", { y: 0.62, x: 0.2, z: 0.6 }),
      ]));
      break;
    }
    case "squirrel": {
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.38, 10, 8), "#b98052", { y: 0.55, sy: 1.15 }),
        part(new THREE.SphereGeometry(0.28, 10, 8), "#d6a06a", { y: 0.95, z: 0.16 }),
        cone(0.18, 0.5, "#b98052", { y: 1.18, x: -0.16, z: 0.1 }),
        cone(0.18, 0.5, "#b98052", { y: 1.18, x: 0.16, z: 0.1 }),
        part(new THREE.SphereGeometry(0.3, 10, 8), "#c98f5c", { y: 0.95, z: -0.42, sy: 1.5 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#2a1c12", { y: 0.99, x: -0.1, z: 0.36 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#2a1c12", { y: 0.99, x: 0.1, z: 0.36 }),
      ], { flat: true }));
      break;
    }
    case "golem": {
      group.add(mergeParts([
        box(0.86, 0.8, 0.66, "#8f8b83", { y: 0.75 }),
        box(0.56, 0.5, 0.5, "#a5a199", { y: 1.4 }),
        box(0.26, 0.24, 0.26, "#6f6b63", { y: 0.32, x: -0.36 }),
        box(0.26, 0.24, 0.26, "#6f6b63", { y: 0.32, x: 0.36 }),
        box(0.2, 0.6, 0.2, "#7d7a72", { y: 0.9, x: -0.58 }),
        box(0.2, 0.6, 0.2, "#7d7a72", { y: 0.9, x: 0.58 }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.07, 6, 6), "#9ff5ff", { y: 1.45, x: -0.13, z: 0.26 }),
        part(new THREE.SphereGeometry(0.07, 6, 6), "#9ff5ff", { y: 1.45, x: 0.13, z: 0.26 }),
      ]));
      break;
    }
    case "bat": {
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.34, 10, 8), "#4b4459", { y: 1.1 }),
        cone(0.16, 0.34, "#4b4459", { y: 1.4, x: -0.16 }),
        cone(0.16, 0.34, "#4b4459", { y: 1.4, x: 0.16 }),
        part(new THREE.ConeGeometry(0.5, 0.12, 3), "#6a5f7f", { x: -0.6, y: 1.15, rz: Math.PI / 2 }),
        part(new THREE.ConeGeometry(0.5, 0.12, 3), "#6a5f7f", { x: 0.6, y: 1.15, rz: -Math.PI / 2 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#ffd166", { y: 1.14, x: -0.1, z: 0.3 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#ffd166", { y: 1.14, x: 0.1, z: 0.3 }),
      ], { flat: true }));
      break;
    }
    case "guardian": {
      group.add(mergeParts([
        box(0.7, 0.9, 0.55, "#7c6b9c", { y: 0.95 }),
        box(0.5, 0.44, 0.46, "#9a86bd", { y: 1.6 }),
        box(0.72, 0.14, 0.14, "#d8c7f0", { y: 1.86 }),
        part(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), "#c9b6e8", { x: -0.62, y: 1.05, rz: Math.PI / 2 }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.07, 6, 6), "#ffd166", { y: 1.62, x: -0.11, z: 0.24 }),
        part(new THREE.SphereGeometry(0.07, 6, 6), "#ffd166", { y: 1.62, x: 0.11, z: 0.24 }),
      ]));
      break;
    }
    default: {
      // spark — 번개 정령
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.4, 1),
        new THREE.MeshBasicMaterial({ color: "#ffe066" }),
      );
      core.position.y = 1.15;
      group.add(core);
      group.add(mergeParts([
        cone(0.16, 0.5, "#fff3a8", { y: 1.15, x: -0.5, rz: 0.9 }),
        cone(0.16, 0.5, "#fff3a8", { y: 1.15, x: 0.5, rz: -0.9 }),
        cone(0.12, 0.4, "#fff3a8", { y: 1.55, rz: 0.1 }),
      ]));
      group.userData.core = core;
      break;
    }
  }
  group.add(blobShadow(0.55, 0.6));
  return group;
}

export function createTaerinField(options: FieldOptions): TaerinField {
  const { canvas, zone, avatar, reducedMotion = false } = options;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: ratio < 1.5, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(ratio);
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 844, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(zone.sky);
  scene.fog = new THREE.Fog(zone.sky, 26, 62);

  const aspectOf = (width: number, height: number) => width / Math.max(1, height);
  const fovFor = (aspect: number) => (aspect < 0.75 ? 72 : 60);
  const startAspect = aspectOf(canvas.clientWidth || 390, canvas.clientHeight || 844);
  const camera = new THREE.PerspectiveCamera(fovFor(startAspect), startAspect, 0.1, 220);

  const orbit = { yaw: 0, pitch: ORBIT_DEFAULT_PITCH };
  const baseDist = () => (startAspect < 0.75 ? ORBIT_DIST.portrait : ORBIT_DIST.wide);
  let orbitDist = baseDist();
  let orbitDistTarget = orbitDist;
  let zoomFactor = 1;

  const spawn = clampField(options.startAt?.x ?? FIELD_SPAWN.x, options.startAt?.z ?? FIELD_SPAWN.z);
  const player = {
    x: spawn.x,
    z: spawn.z,
    vx: 0,
    vz: 0,
    heading: Math.PI,
    phase: 0,
    swing: 0,
    target: null as { x: number; z: number } | null,
    intent: new THREE.Vector2(),
  };
  const lookTarget = new THREE.Vector3(player.x, CAMERA_LOOK_HEIGHT, player.z - CAMERA_LEAD);
  camera.position.set(
    lookTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    lookTarget.y + Math.sin(orbit.pitch) * orbitDist,
    lookTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
  );
  camera.lookAt(lookTarget);

  /* ---------------- 빛·하늘·땅 ---------------- */
  scene.add(new THREE.HemisphereLight(0xf4fbff, 0x7a8a6a, 1.15));
  scene.add(new THREE.AmbientLight(0xffffff, 0.05));
  const sun = new THREE.DirectionalLight(0xfff4df, 1.2);
  sun.position.set(8, 15, 9);
  scene.add(sun);

  const sky = makeSky();
  paintSky(sky, zone.sky, "#ffffff");
  scene.add(sky);
  if (zone.id === "ruins") scene.add(makeStars(160));
  scene.add(makeDistantHills());

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(24, 48),
    new THREE.MeshLambertMaterial({ color: zone.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // 가운데 흙길 — 걷기 좋은 길
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 18),
    new THREE.MeshLambertMaterial({ color: zone.id === "mountain" ? "#a08b72" : zone.id === "ruins" ? "#8e7fae" : "#c9b58a" }),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.012, 1);
  scene.add(path);

  /* ---------------- 필드 장식 ---------------- */
  const decor = new THREE.Group();
  scene.add(decor);
  const treeSpots: [number, number, number][] = [
    [-10.5, -7.5, 1.2], [-9.4, 2.0, 1.0], [-8.6, 6.6, 0.9], [-10.2, -1.5, 1.1],
    [10.6, -6.4, 1.1], [9.8, 1.4, 1.0], [10.4, 5.8, 0.95], [-6.2, 8.6, 0.85],
    [7.4, 8.2, 0.9], [11.2, -10.0, 1.0], [-11.0, -10.4, 1.0],
  ];
  if (zone.id === "forest") {
    for (const [x, z, scale] of treeSpots) {
      const tree = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.6 * scale, "#8a5a34", { y: 0.8 * scale }, 8),
          cone(1.05 * scale, 1.7 * scale, "#4f9a52", { y: 2.0 * scale }, 9),
          cone(0.82 * scale, 1.4 * scale, "#6fba69", { y: 2.7 * scale }, 9),
        ],
        { flat: true },
      );
      tree.position.set(x, 0, z);
      decor.add(tree);
    }
    // 호수 — 낚시 노드 곁의 넓은 물
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(3.0, 40),
      new THREE.MeshLambertMaterial({ color: "#6fc7e8", transparent: true, opacity: 0.92 }),
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(6.4, 0.02, 6.2);
    decor.add(lake);
    const shore = new THREE.Mesh(
      new THREE.RingGeometry(3.0, 3.45, 40),
      new THREE.MeshLambertMaterial({ color: "#d9cda2" }),
    );
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(6.4, 0.016, 6.2);
    decor.add(shore);
    for (let index = 0; index < 26; index += 1) {
      const angle = index * 2.399;
      const radius = 3 + (index % 7) * 1.2;
      const flowers = mergeParts(
        [
          part(new THREE.SphereGeometry(0.1, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], { y: 0.12 }),
        ],
        { flat: true },
      );
      flowers.position.set(6.4 + Math.cos(angle) * radius, 0, 6.2 + Math.sin(angle) * radius * 0.8);
      decor.add(flowers);
    }
  } else if (zone.id === "mountain") {
    const cliffs: [number, number, number][] = [
      [-10.0, -8.0, 2.6], [-8.0, -10.0, 2.0], [9.6, -9.0, 2.4], [11.0, -5.0, 1.8],
      [-11.2, 3.5, 1.6], [10.8, 6.5, 1.7], [-5.5, 9.6, 1.3], [6.0, 9.8, 1.4],
    ];
    for (const [x, z, scale] of cliffs) {
      const rock = mergeParts(
        [
          part(new THREE.DodecahedronGeometry(1.5 * scale, 0), "#8f8b83", { y: 0.9 * scale, sx: 1.15, sy: 1.0 }),
          part(new THREE.DodecahedronGeometry(0.9 * scale, 0), "#a8a49a", { x: 0.6 * scale, y: 0.4 * scale, z: 0.5 * scale }),
        ],
        { flat: true },
      );
      rock.position.set(x, 0, z);
      decor.add(rock);
    }
    // 광산 입구
    const mine = new THREE.Group();
    mine.add(mergeParts([
      box(0.5, 2.2, 0.6, "#6f5b47", { x: -1.3, y: 1.1 }),
      box(0.5, 2.2, 0.6, "#6f5b47", { x: 1.3, y: 1.1 }),
      box(3.2, 0.45, 0.7, "#6f5b47", { y: 2.35 }),
      box(2.4, 1.9, 0.2, "#2f2a26", { y: 0.95, z: -0.2 }),
    ], { flat: true }));
    mine.position.set(4.5, 0, -9.8);
    decor.add(mine);
    for (let index = 0; index < 16; index += 1) {
      const angle = index * 2.1;
      const stone = mergeParts([part(new THREE.DodecahedronGeometry(0.18 + (index % 3) * 0.06, 0), "#a8a49a", { y: 0.1 })], { flat: true });
      stone.position.set(Math.cos(angle) * (4 + (index % 5) * 1.5), 0, Math.sin(angle) * 4 + 1);
      decor.add(stone);
    }
  } else {
    // 유적 — 부서진 기둥과 아치, 마법진
    const pillars: [number, number, number][] = [
      [-9.5, -7.5, 2.4], [-8.2, -3.4, 1.6], [9.2, -7.0, 2.2], [10.4, -2.6, 1.5],
      [-10.6, 4.2, 1.8], [10.0, 4.8, 1.9], [-5.2, 9.4, 1.2], [6.6, 9.2, 1.3],
    ];
    for (const [x, z, height] of pillars) {
      const pillar = mergeParts(
        [
          cyl(0.42, 0.5, height, "#cfc4e2", { y: height / 2 }, 10),
          box(1.2, 0.24, 1.2, "#b9abd2", { y: height + 0.1 }),
          box(1.3, 0.2, 1.3, "#b9abd2", { y: 0.1 }),
        ],
        { flat: true },
      );
      pillar.position.set(x, 0, z);
      pillar.rotation.z = (x > 0 ? -1 : 1) * 0.02;
      decor.add(pillar);
    }
    const rune = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.6, 6),
      new THREE.MeshBasicMaterial({ color: "#c9a7ff", transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    rune.rotation.x = -Math.PI / 2;
    rune.position.set(0, 0.03, 0.4);
    decor.add(rune);
    const arch = mergeParts(
      [
        box(0.6, 2.6, 0.8, "#cfc4e2", { x: -1.8, y: 1.3 }),
        box(0.6, 2.6, 0.8, "#cfc4e2", { x: 1.8, y: 1.3 }),
        box(4.2, 0.6, 0.8, "#b9abd2", { y: 2.85 }),
      ],
      { flat: true },
    );
    arch.position.set(0, 0, -9.6);
    decor.add(arch);
    for (let index = 0; index < 10; index += 1) {
      const angle = index * 2.6;
      const crystal = mergeParts(
        [part(new THREE.OctahedronGeometry(0.22 + (index % 3) * 0.05), "#b388ff", { y: 0.24 })],
        { glow: true },
      );
      crystal.position.set(Math.cos(angle) * (4.5 + (index % 4)), 0, Math.sin(angle) * 4.5 + 1);
      decor.add(crystal);
    }
  }

  // 울타리 — 걸을 수 있는 범위를 눈으로 알 수 있게
  const fence = new THREE.Group();
  const posts: number[][] = [];
  for (let x = FIELD_BOUNDS.minX; x <= FIELD_BOUNDS.maxX; x += 2.4) {
    posts.push([x, FIELD_BOUNDS.minZ]);
    posts.push([x, FIELD_BOUNDS.maxZ]);
  }
  for (let z = FIELD_BOUNDS.minZ; z <= FIELD_BOUNDS.maxZ; z += 2.4) {
    posts.push([FIELD_BOUNDS.minX, z]);
    posts.push([FIELD_BOUNDS.maxX, z]);
  }
  for (const [x, z] of posts) {
    const post = mergeParts([cyl(0.1, 0.12, 0.8, "#8a6a4a", { y: 0.4 }, 6)], { flat: true });
    post.position.set(x, 0, z);
    fence.add(post);
  }
  // 가로대 두 줄 — 기둥만 있으면 울타리로 보이지 않습니다.
  const spanX = FIELD_BOUNDS.maxX - FIELD_BOUNDS.minX;
  const spanZ = FIELD_BOUNDS.maxZ - FIELD_BOUNDS.minZ;
  for (const height of [0.38, 0.68]) {
    for (const z of [FIELD_BOUNDS.minZ, FIELD_BOUNDS.maxZ]) {
      fence.add(mergeParts([box(spanX, 0.06, 0.06, "#a8835c", { x: 0, y: height, z }, )], { flat: true }));
    }
    for (const x of [FIELD_BOUNDS.minX, FIELD_BOUNDS.maxX]) {
      fence.add(mergeParts([box(0.06, 0.06, spanZ, "#a8835c", { x, y: height, z: 0 })], { flat: true }));
    }
  }
  decor.add(fence);

  /* ------------- 구역마다 작은 소품을 흩뿌립니다(길·노드·문 앞은 비웁니다) ------------- */
  const occupied: { x: number; z: number; r: number }[] = [
    ...zone.nodes.map((node) => ({ x: node.x, z: node.z, r: 1.8 })),
    ...zone.monsters.map((monster) => ({ x: monster.x, z: monster.z, r: 1.6 })),
    { x: FIELD_GATE.x, z: FIELD_GATE.z, r: 2.4 },
    { x: FIELD_SPAWN.x, z: FIELD_SPAWN.z, r: 1.6 },
  ];
  let seed = zone.id.length * 977 + 31;
  const nextRandom = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const freeSpot = (): { x: number; z: number } | null => {
    for (let tries = 0; tries < 12; tries += 1) {
      const x = -11 + nextRandom() * 22;
      const z = -9.6 + nextRandom() * 19;
      // 가운데 흙길은 비워 둡니다.
      if (Math.abs(x) < 2.7 && z > -7 && z < 9) continue;
      let ok = true;
      for (const spot of occupied) {
        if (Math.hypot(x - spot.x, z - spot.z) < spot.r) {
          ok = false;
          break;
        }
      }
      if (ok) return { x, z };
    }
    return null;
  };
  const scatter = (count: number, build: (index: number) => THREE.Object3D) => {
    for (let index = 0; index < count; index += 1) {
      const spot = freeSpot();
      if (!spot) continue;
      const prop = build(index);
      prop.position.set(spot.x, 0, spot.z);
      prop.rotation.y = nextRandom() * Math.PI * 2;
      decor.add(prop);
    }
  };
  if (zone.id === "forest") {
    scatter(22, () =>
      mergeParts(
        [
          part(new THREE.ConeGeometry(0.12, 0.55, 5), "#5fae55", { y: 0.26, x: -0.08 }),
          part(new THREE.ConeGeometry(0.12, 0.62, 5), "#6fbe62", { y: 0.3, x: 0.1, ry: 0.4 }),
        ],
        { flat: true },
      ),
    );
    scatter(10, (index) =>
      mergeParts(
        [
          part(new THREE.SphereGeometry(0.16, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], {
            y: 0.16,
          }),
          cyl(0.02, 0.02, 0.24, "#4f8f3f", { y: 0.1 }, 4),
        ],
        { flat: true },
      ),
    );
    scatter(7, (index) =>
      mergeParts(
        [
          cyl(0.16, 0.18, 0.9, "#8a5a34", { y: 0.18, rz: Math.PI / 2 }, 7),
          part(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 7), "#a87b52", {
            x: index % 2 ? 0.42 : -0.42,
            y: 0.2,
            z: 0.02,
            rz: Math.PI / 2,
          }),
        ],
        { flat: true },
      ),
    );
    scatter(8, () =>
      mergeParts(
        [
          part(new THREE.SphereGeometry(0.2, 7, 6), "#e05b74", { y: 0.06, sx: 1.3, sy: 0.45 }),
          part(new THREE.SphereGeometry(0.12, 6, 5), "#ffffff", { x: 0.16, y: 0.09, sx: 1.2, sy: 0.4 }),
        ],
        { flat: true },
      ),
    );
  } else if (zone.id === "mountain") {
    scatter(20, (index) =>
      mergeParts(
        [
          part(new THREE.DodecahedronGeometry(0.22 + (index % 3) * 0.08, 0), "#8f8b83", { y: 0.14 }),
          part(new THREE.DodecahedronGeometry(0.12, 0), "#b3aea4", { x: 0.2, y: 0.08 }),
        ],
        { flat: true },
      ),
    );
    scatter(6, () =>
      mergeParts(
        [
          cyl(0.28, 0.3, 0.7, "#8a5a34", { y: 0.35 }, 8),
          cyl(0.3, 0.3, 0.08, "#6f4a2c", { y: 0.7 }, 8),
          cyl(0.3, 0.3, 0.08, "#6f4a2c", { y: 0.25 }, 8),
        ],
        { flat: true },
      ),
    );
    scatter(5, () =>
      mergeParts(
        [
          box(0.9, 0.34, 0.55, "#7b6a58", { y: 0.28 }),
          box(0.7, 0.2, 0.4, "#9c8a72", { y: 0.5 }),
          part(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8), "#3f3a33", {
            x: -0.26,
            y: 0.14,
            z: 0.28,
            rz: Math.PI / 2,
          }),
          part(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8), "#3f3a33", {
            x: 0.26,
            y: 0.14,
            z: 0.28,
            rz: Math.PI / 2,
          }),
        ],
        { flat: true },
      ),
    );
  } else {
    scatter(14, (index) =>
      mergeParts(
        [
          box(0.7 + (index % 3) * 0.2, 0.28, 0.4, "#cfc4e2", { y: 0.14, rz: 0.06 }),
          box(0.3, 0.2, 0.3, "#b9abd2", { x: 0.3, y: 0.3 }),
        ],
        { flat: true },
      ),
    );
    scatter(10, (index) =>
      mergeParts(
        [part(new THREE.OctahedronGeometry(0.16 + (index % 3) * 0.04), "#b388ff", { y: 0.18 })],
        { glow: true },
      ),
    );
    scatter(6, () =>
      mergeParts(
        [
          cyl(0.3, 0.34, 0.9, "#d8cdea", { y: 0.45, rz: 0.5 }, 8),
          cyl(0.3, 0.34, 0.9, "#c2b3d8", { y: 0.3, z: 0.5, rz: 1.2 }, 8),
        ],
        { flat: true },
      ),
    );
  }

  /* ------------- 울타리 바깥 — 빈 들판이 아니라 숲/바위/기둥이 이어지게 ------------- */
  const outer = new THREE.Group();
  for (let index = 0; index < 22; index += 1) {
    const angle = (index / 22) * Math.PI * 2 + 0.3;
    const radius = 14.5 + ((index * 37) % 50) / 10;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.8;
    let prop: THREE.Object3D;
    if (zone.id === "forest") {
      const scale = 0.8 + ((index * 13) % 40) / 100;
      prop = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.5 * scale, "#7d5230", { y: 0.75 * scale }, 7),
          cone(1.0 * scale, 1.6 * scale, "#458a48", { y: 1.9 * scale }, 8),
          cone(0.78 * scale, 1.3 * scale, "#5aa855", { y: 2.6 * scale }, 8),
        ],
        { flat: true },
      );
    } else if (zone.id === "mountain") {
      const scale = 0.9 + ((index * 17) % 50) / 100;
      prop = mergeParts(
        [
          part(new THREE.DodecahedronGeometry(1.3 * scale, 0), "#7d7a72", { y: 0.9 * scale, sy: 1.1 }),
          part(new THREE.DodecahedronGeometry(0.8 * scale, 0), "#948f86", {
            x: 0.7 * scale,
            y: 0.5 * scale,
            z: 0.4 * scale,
          }),
        ],
        { flat: true },
      );
    } else {
      prop = mergeParts(
        [
          cyl(0.34, 0.4, 2.0, "#b8a9d0", { y: 1.0 }, 8),
          box(0.95, 0.2, 0.95, "#a494bf", { y: 2.05 }),
        ],
        { flat: true },
      );
    }
    prop.position.set(x, 0, z);
    prop.rotation.y = angle;
    outer.add(prop);
  }
  decor.add(outer);

  /* ---------------- 마을로 가는 문 ---------------- */
  const gate = new THREE.Group();
  gate.add(mergeParts([
    box(0.5, 2.6, 0.6, "#b98a5c", { x: -1.9, y: 1.3 }),
    box(0.5, 2.6, 0.6, "#b98a5c", { x: 1.9, y: 1.3 }),
    box(4.6, 0.5, 0.7, "#a87b52", { y: 2.85 }),
  ], { flat: true }));
  gate.position.set(FIELD_GATE.x, 0, FIELD_GATE.z);
  scene.add(gate);
  const gateLabel = makeEmojiSprite("🏘️", 0.9);
  gateLabel.position.set(FIELD_GATE.x, 3.7, FIELD_GATE.z);
  scene.add(gateLabel);

  /* ---------------- 노드·몬스터 ---------------- */
  interface NodeEntry {
    node: FieldNode;
    group: THREE.Group;
    readyIn: number;
  }
  const nodeEntries: NodeEntry[] = [];
  for (const node of zone.nodes) {
    const group = buildNodeProp(node);
    group.position.set(node.x, 0, node.z);
    group.userData.hit = { kind: "node", node } satisfies FieldHit;
    scene.add(group);
    nodeEntries.push({ node, group, readyIn: 0 });
  }

  interface MonsterEntry {
    monster: FieldMonster;
    group: THREE.Group;
    readyIn: number;
    home: { x: number; z: number };
    phase: number;
    hitAt: number;
  }
  const monsterEntries: MonsterEntry[] = [];
  for (const monster of zone.monsters) {
    const group = buildMonster(monster.look);
    group.position.set(monster.x, 0, monster.z);
    group.userData.hit = { kind: "monster", monster } satisfies FieldHit;
    const label = makeEmojiSprite(monster.emoji, 0.6);
    label.position.y = 2.15;
    group.add(label);
    scene.add(group);
    monsterEntries.push({
      monster,
      group,
      readyIn: 0,
      home: { x: monster.x, z: monster.z },
      phase: Math.random() * Math.PI * 2,
      hitAt: -10,
    });
  }

  /* ---------------- 내 캐릭터 ---------------- */
  const figure: Figure = buildAvatarFigure(avatar, false);
  figure.root.position.set(player.x, 0, player.z);
  figure.root.rotation.y = player.heading;
  figure.root.userData.hit = { kind: "player" } satisfies FieldHit;
  scene.add(figure.root);
  gate.userData.hit = { kind: "gate" } satisfies FieldHit;

  /* ---------------- 길 안내 ---------------- */
  const guide: Guide3D = createGuide();
  scene.add(guide.group);

  /* ---------------- 입력·충돌 ---------------- */
  const blockers = nodeEntries.map((entry) => ({ x: entry.node.x, z: entry.node.z, r: 1.0 }));

  function slideStep(wantX: number, wantZ: number): { x: number; z: number } {
    const bounds = clampField(wantX, wantZ);
    let nextX = bounds.x;
    let nextZ = bounds.z;
    for (const blocker of blockers) {
      const dx = nextX - blocker.x;
      const dz = nextZ - blocker.z;
      const distance = Math.hypot(dx, dz);
      const min = blocker.r + 0.36;
      if (distance < min && distance > 0.0001) {
        nextX = blocker.x + (dx / distance) * min;
        nextZ = blocker.z + (dz / distance) * min;
      }
    }
    // 문 기둥
    for (const side of [-1.9, 1.9]) {
      const dx = nextX - (FIELD_GATE.x + side);
      const dz = nextZ - FIELD_GATE.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.75 && distance > 0.0001) {
        nextX = FIELD_GATE.x + side + (dx / distance) * 0.75;
        nextZ = FIELD_GATE.z + (dz / distance) * 0.75;
      }
    }
    return { x: nextX, z: nextZ };
  }

  let elapsed = 0;
  const walkPose = { legLX: 0, legRX: 0, armLX: 0, armRX: 0 };

  function turnToward(current: number, target: number, k: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * k;
  }

  function updatePlayer(dt: number): void {
    let wantX = 0;
    let wantZ = 0;
    if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.16) player.target = null;
      else {
        const ease = Math.min(1, distance / 0.9);
        wantX = (dx / distance) * WALK_SPEED * ease;
        wantZ = (dz / distance) * WALK_SPEED * ease;
      }
    } else if (player.intent.lengthSq() > 0.004) {
      const { yaw } = orbit;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const magnitude = Math.min(1, player.intent.length());
      const right = player.intent.x / Math.max(0.0001, player.intent.length());
      const forward = player.intent.y / Math.max(0.0001, player.intent.length());
      wantX = (right * cos - forward * sin) * WALK_SPEED * magnitude;
      wantZ = (-right * sin - forward * cos) * WALK_SPEED * magnitude;
    }
    const ease = 1 - Math.exp(-5.5 * dt);
    player.vx += (wantX - player.vx) * ease;
    player.vz += (wantZ - player.vz) * ease;
    if (Math.abs(player.vx) < 0.004) player.vx = 0;
    if (Math.abs(player.vz) < 0.004) player.vz = 0;

    const speed = Math.hypot(player.vx, player.vz);
    let moved = 0;
    if (speed > 0.001) {
      const next = slideStep(player.x + player.vx * dt, player.z + player.vz * dt);
      moved = Math.hypot(next.x - player.x, next.z - player.z);
      player.x = next.x;
      player.z = next.z;
      if (moved > 0.0004) {
        player.heading = turnToward(player.heading, Math.atan2(player.vx, player.vz), 1 - Math.exp(-9 * dt));
      }
    }
    const targetSwing = reducedMotion ? 0 : Math.min(1, speed / WALK_SPEED + 0.08);
    player.swing += (targetSwing - player.swing) * Math.min(1, dt * 7);
    player.phase += moved * (Math.PI / 0.62);
    const swing = Math.sin(player.phase) * 0.62 * player.swing;
    figure.legs[0].rotation.x = swing;
    figure.legs[1].rotation.x = -swing;
    figure.arms[0].rotation.x = -swing * 0.62;
    figure.arms[1].rotation.x = swing * 0.62;
    walkPose.legLX = swing;
    walkPose.legRX = -swing;
    walkPose.armLX = -swing * 0.62;
    walkPose.armRX = swing * 0.62;
    figure.body.position.y =
      Math.abs(Math.sin(player.phase)) * 0.028 * player.swing +
      (player.swing < 0.2 ? Math.sin(elapsed * 1.3) * 0.008 : 0);
    figure.root.position.set(player.x, 0, player.z);
    figure.root.rotation.y = player.heading;
  }

  function updateCamera(dt: number): void {
    const k = 1 - Math.exp(-4.2 * dt);
    orbitDist += (orbitDistTarget - orbitDist) * (1 - Math.exp(-9 * dt));
    const lead = CAMERA_LEAD * Math.min(1, zoomFactor);
    const follow = new THREE.Vector3(
      player.x - Math.sin(orbit.yaw) * lead,
      CAMERA_LOOK_HEIGHT,
      player.z - Math.cos(orbit.yaw) * lead,
    );
    const eye = new THREE.Vector3(
      follow.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
      follow.y + Math.sin(orbit.pitch) * orbitDist,
      follow.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    );
    camera.position.lerp(eye, k);
    lookTarget.lerp(follow, k);
    camera.lookAt(lookTarget);
    camera.position.y += Math.sin(player.phase) * 0.012 * player.swing;
  }

  function updateDecor(dt: number): void {
    for (const entry of nodeEntries) {
      const ring = entry.group.userData.ring as THREE.Mesh | undefined;
      const sparkle = entry.group.userData.sparkle as THREE.Mesh | undefined;
      const ripple = entry.group.userData.ripple as THREE.Mesh | undefined;
      const ready = entry.readyIn <= 0;
      if (ring) {
        const material = ring.material as THREE.MeshBasicMaterial;
        material.color.set(ready ? "#ffffff" : "#8d8d8d");
        material.opacity = ready ? 0.35 + Math.sin(elapsed * 2 + entry.node.x) * 0.16 : 0.14;
      }
      if (sparkle) {
        sparkle.rotation.y += dt * 1.6;
        sparkle.position.y = 1.35 + Math.sin(elapsed * 2 + entry.node.x) * 0.08;
        sparkle.visible = ready;
      }
      if (ripple) {
        const scale = 0.9 + ((elapsed * 0.5) % 1) * 0.5;
        ripple.scale.setScalar(scale);
        (ripple.material as THREE.MeshBasicMaterial).opacity = ready ? 0.5 - ((elapsed * 0.5) % 1) * 0.35 : 0.12;
      }
      entry.group.scale.y = ready ? 1 : 0.92;
    }
    for (const entry of monsterEntries) {
      const group = entry.group;
      const ready = entry.readyIn <= 0;
      group.visible = ready;
      if (!ready) continue;
      entry.phase += dt * 0.9;
      const radius = 1.6;
      const x = entry.home.x + Math.cos(entry.phase) * radius;
      const z = entry.home.z + Math.sin(entry.phase * 0.8) * radius;
      group.position.set(x, Math.abs(Math.sin(entry.phase * 2.2)) * (entry.monster.look === "bat" ? 0.35 : 0.12), z);
      group.rotation.y = Math.atan2(entry.home.x - x, entry.home.z - z);
      const core = group.userData.core as THREE.Mesh | undefined;
      if (core) core.rotation.y += dt * 2.4;
      const sinceHit = elapsed - entry.hitAt;
      if (sinceHit >= 0 && sinceHit < 0.35) {
        group.scale.set(1 + Math.sin(sinceHit * 40) * 0.12, 0.7, 1 + Math.sin(sinceHit * 40) * 0.12);
      } else {
        group.scale.set(1, 1, 1);
      }
    }
  }

  function near(): NearInfo | null {
    let best: NearInfo | null = null;
    for (const entry of nodeEntries) {
      const distance = Math.hypot(entry.node.x - player.x, entry.node.z - player.z);
      if (distance <= NEAR_NODE && (!best || distance < best.distance)) {
        best = {
          kind: "node",
          id: entry.node.id,
          name: entry.node.name,
          emoji: entry.node.emoji,
          distance,
          readyIn: entry.readyIn,
        };
      }
    }
    for (const entry of monsterEntries) {
      const position = entry.group.position;
      const distance = Math.hypot(position.x - player.x, position.z - player.z);
      if (distance <= NEAR_MONSTER && (!best || distance < best.distance)) {
        best = {
          kind: "monster",
          id: entry.monster.id,
          name: entry.monster.name,
          emoji: entry.monster.emoji,
          distance,
          readyIn: entry.readyIn,
        };
      }
    }
    return best;
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  return {
    frame(dt) {
      elapsed += dt;
      updatePlayer(dt);
      updateCamera(dt);
      updateDecor(dt);
      guide.update(dt, { x: player.x, z: player.z });
      renderer.render(scene, camera);
    },
    resize(width, height) {
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.fov = fovFor(camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      orbitDistTarget = baseDist() * zoomFactor;
    },
    setMoveIntent(right, forward) {
      player.intent.set(right, forward);
      if (Math.abs(right) + Math.abs(forward) > 0.01) player.target = null;
    },
    orbit(dx, dy) {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = Math.min(ORBIT_MAX_PITCH, Math.max(ORBIT_MIN_PITCH, orbit.pitch + dy * 0.0045));
    },
    resetOrbit() {
      orbit.yaw = 0;
      orbit.pitch = ORBIT_DEFAULT_PITCH;
      zoomFactor = 1;
      orbitDistTarget = baseDist();
    },
    zoomBy(factor) {
      zoomFactor = Math.min(1.6, Math.max(0.4, zoomFactor * factor));
      orbitDistTarget = baseDist() * zoomFactor;
    },
    playerPose: () => ({ x: player.x, z: player.z, heading: player.heading, walking: player.swing > 0.15 }),
    walkTo(x, z) {
      player.target = clampField(x, z);
    },
    hitTest(ndcX, ndcY) {
      pointer.set(ndcX, ndcY);
      raycaster.setFromCamera(pointer, camera);
      const objects: THREE.Object3D[] = [figure.root, gate];
      for (const entry of nodeEntries) objects.push(entry.group);
      for (const entry of monsterEntries) if (entry.readyIn <= 0) objects.push(entry.group);
      const hits = raycaster.intersectObjects(objects, true);
      for (const hit of hits) {
        let object: THREE.Object3D | null = hit.object;
        while (object) {
          const data = object.userData?.hit as FieldHit | undefined;
          if (data) return data;
          object = object.parent;
        }
      }
      return null;
    },
    near,
    setCooldowns(map) {
      for (const entry of nodeEntries) entry.readyIn = Math.max(0, Math.round(map[`node:${entry.node.id}`] ?? 0));
      for (const entry of monsterEntries) {
        entry.readyIn = Math.max(0, Math.round(map[`monster:${entry.monster.id}`] ?? 0));
      }
    },
    setGuide(target) {
      guide.set(target ? { x: target.x, z: target.z } : null);
    },
    guideDistance: () => guide.distance({ x: player.x, z: player.z }),
    guideArrived: () => guide.arrived({ x: player.x, z: player.z }),
    attack(monsterId) {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === monsterId);
      if (entry) entry.hitAt = elapsed;
      figure.arms[0].rotation.x = -2.0;
    },
    atGate() {
      return Math.hypot(player.x - FIELD_GATE.x, player.z - FIELD_GATE.z) < 1.6;
    },
    dispose() {
      guide.dispose();
      renderer.dispose();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) {
          node.geometry?.dispose?.();
          const material = node.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
          else material?.dispose?.();
        }
      });
    },
  };
}

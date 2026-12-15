/**
 * 🧱 태린이 지도 3D — 마을을 이루는 조각들.
 *
 * 외부 GLB 를 받지 않고 **Three.js 기본 도형만** 이어 붙여 만듭니다(폰에서 가볍게 돌도록).
 * - 정적인 것(길·건물·나무·꽃)은 색을 정점 색으로 구워 **한 메시로 합칩니다**(draw call 절약).
 * - 움직이는 것(내 캐릭터·동물·자동차·구름)만 따로 두고 `update` 에서 살짝 흔듭니다.
 * - 좌표 규칙은 `taerinWorldPlaces.ts` 를 그대로 따릅니다(z 가 작을수록 지도 위쪽).
 */

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AvatarParts } from "./taerinAvatar";
import {
  ARCH_GATE,
  CURB_X,
  PATH_HALF,
  PATH_WIDTH,
  ROAD_HALF_DEPTH,
  SIDEWALK_DEPTH,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  WORLD_FENCE,
  WORLD_PLACES,
  doorPaths,
} from "./taerinWorldPlaces";
import {
  BENCH_SPOTS,
  BUSH_SPOTS,
  LAMP_SPOTS,
  ROCK_SPOTS,
  TREE_SPOTS,
  isDoorApproachClear,
  makeRandom,
} from "./taerinWorldDecor";

// 나무 자리는 `taerinWorldDecor` 가 문 앞 오솔길을 피해서 계산합니다(걷기 충돌도 같은 목록).
export { TREE_SPOTS };

/* ------------------------------------------------------------------ *
 * 1. 색을 구워 한 덩어리로 합치는 도구
 * ------------------------------------------------------------------ */

export interface Part {
  geo: THREE.BufferGeometry;
  color: string;
}

export interface Transform {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

/** 도형 하나에 위치·회전·크기를 적어 둡니다(나중에 한 번에 합칩니다). */
export function part(geo: THREE.BufferGeometry, color: string, t: Transform = {}): Part {
  _pos.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
  _euler.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
  _quat.setFromEuler(_euler);
  _scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
  _matrix.compose(_pos, _quat, _scale);
  geo.applyMatrix4(_matrix);
  return { geo, color };
}

export function box(w: number, h: number, d: number, color: string, t?: Transform): Part {
  return part(new THREE.BoxGeometry(w, h, d), color, t);
}

export function ball(r: number, color: string, t?: Transform, seg = 12): Part {
  return part(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))), color, t);
}

export function cyl(rt: number, rb: number, h: number, color: string, t?: Transform, seg = 10): Part {
  return part(new THREE.CylinderGeometry(rt, rb, h, seg), color, t);
}

export function cone(r: number, h: number, color: string, t?: Transform, seg = 8): Part {
  return part(new THREE.ConeGeometry(r, h, seg), color, t);
}

/** 지붕 — 용마루가 z 축을 따라가는 삼각기둥(박공지붕) */
export function gableRoof(width: number, depth: number, height: number): THREE.BufferGeometry {
  const w = width / 2;
  const d = depth / 2;
  const h = height;
  const vertices = [
    // 앞쪽 삼각형 (+z)
    -w, 0, d, w, 0, d, 0, h, d,
    // 뒤쪽 삼각형 (-z)
    w, 0, -d, -w, 0, -d, 0, h, -d,
    // 왼쪽 경사
    -w, 0, d, 0, h, d, 0, h, -d,
    -w, 0, d, 0, h, -d, -w, 0, -d,
    // 오른쪽 경사
    w, 0, d, w, 0, -d, 0, h, -d,
    w, 0, d, 0, h, -d, 0, h, d,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 조각들을 **정점 색이 구워진 메시 하나**로 합칩니다.
 * `glow: true` 면 빛나는 재질(불 켜진 창·가로등·별)이 됩니다.
 */
export function mergeParts(parts: Part[], opts: { flat?: boolean; glow?: boolean } = {}): THREE.Mesh {
  const geometries = parts.map(({ geo, color }) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    const c = new THREE.Color(color);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const merged =
    geometries.length === 1 ? geometries[0] : (mergeGeometries(geometries, false) ?? geometries[0]);
  const material = opts.glow
    ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: opts.flat !== false });
  const mesh = new THREE.Mesh(merged, material);
  mesh.frustumCulled = true;
  return mesh;
}

/* ------------------------------------------------------------------ *
 * 2. 재질·그림자
 * ------------------------------------------------------------------ */

const materialCache = new Map<string, THREE.MeshLambertMaterial>();
/** 같은 색은 같은 재질을 씁니다(프로그램·메모리 절약) */
function lambert(color: string, flat = false): THREE.MeshLambertMaterial {
  const key = `${color}:${flat ? 1 : 0}`;
  const cached = materialCache.get(key);
  if (cached) return cached;
  const made = new THREE.MeshLambertMaterial({ color, flatShading: flat });
  materialCache.set(key, made);
  return made;
}

let shadowTexture: THREE.Texture | null = null;
function softShadowTexture(): THREE.Texture {
  if (shadowTexture) return shadowTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, "rgba(46, 58, 82, 0.42)");
    gradient.addColorStop(0.55, "rgba(46, 58, 82, 0.2)");
    gradient.addColorStop(1, "rgba(46, 58, 82, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}

/** 발밑에 까는 동그란 그림자 — 진짜 그림자 맵 대신 씁니다(훨씬 가볍습니다). */
export function blobShadow(radius: number, opacity = 1): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: softShadowTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.14;
  mesh.renderOrder = 1;
  return mesh;
}

/* ------------------------------------------------------------------ *
 * 3. 하늘·땅·길
 * ------------------------------------------------------------------ */

const SKY_RADIUS = 220;

/**
 * 하늘 색을 다시 칠합니다 — 24시간 하늘(새벽·낮·노을·밤)이 시간에 따라 바뀝니다.
 * 꼭대기는 `top`, 지평선은 `bottom` 색입니다.
 */
function paintSkyGeometry(geometry: THREE.BufferGeometry, top: string, bottom: string): void {
  const position = geometry.attributes.position;
  if (!position) return;
  let attribute = geometry.attributes.color as THREE.BufferAttribute | undefined;
  if (!attribute || attribute.count !== position.count) {
    attribute = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
    geometry.setAttribute("color", attribute);
  }
  const topColor = new THREE.Color(top);
  const bottomColor = new THREE.Color(bottom);
  const mixed = new THREE.Color();
  const colors = attribute.array as Float32Array;
  for (let i = 0; i < position.count; i += 1) {
    const normalized = position.getY(i) / SKY_RADIUS; // -1 ~ 1
    // 화면에 보이는 하늘 띠(지평선~위쪽) 안에서 색이 확실히 넘어가도록 좁게 잡습니다.
    const k = THREE.MathUtils.clamp((normalized + 0.02) / 0.34, 0, 1);
    mixed.copy(bottomColor).lerp(topColor, k);
    colors[i * 3] = mixed.r;
    colors[i * 3 + 1] = mixed.g;
    colors[i * 3 + 2] = mixed.b;
  }
  attribute.needsUpdate = true;
}

export function makeSky(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(SKY_RADIUS, 26, 16);
  paintSkyGeometry(geometry, "#5fb2f0", "#e9f7ff");
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
}

/** 지금 시각의 하늘색으로 다시 칠하기 (장면이 만든 하늘 메시에) */
export function paintSky(sky: THREE.Mesh, top: string, bottom: string): void {
  paintSkyGeometry(sky.geometry, top, bottom);
}

let starTexture: THREE.Texture | null = null;
/** 별 하나를 동그랗고 부드러운 점으로 그리는 작은 그림 */
function softDotTexture(): THREE.Texture {
  if (starTexture) return starTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.45, "rgba(255, 255, 255, 0.85)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  }
  starTexture = new THREE.CanvasTexture(canvas);
  return starTexture;
}

/** 밤하늘 별 — 밤에만 천천히 나타납니다. */
export function makeStars(count = 300): THREE.Points {
  const positions = new Float32Array(count * 3);
  const random = makeRandom(4242);
  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    // 화면에 보이는 지평선 위 띠에 별이 고르게 퍼지도록 낮은 쪽을 넉넉히 둡니다.
    const up = 0.03 + Math.pow(random(), 2.4) * 0.85;
    const radius = 188 + random() * 20;
    const flat = Math.sqrt(1 - up * up);
    positions[i * 3] = Math.cos(angle) * flat * radius;
    positions[i * 3 + 1] = up * radius;
    positions[i * 3 + 2] = Math.sin(angle) * flat * radius;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: "#ffffff",
    map: softDotTexture(),
    size: 3.6,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

/** 해와 달 — 하루 동안 하늘을 가로질러 오릅니다. */
export interface Celestial {
  group: THREE.Group;
  sun: THREE.Mesh;
  moon: THREE.Mesh;
}

export function makeCelestial(): Celestial {
  const group = new THREE.Group();
  const halo = (radius: number, color: string) =>
    new THREE.Mesh(
      new THREE.SphereGeometry(radius, 12, 10),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(7, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#ffe6a8", transparent: true, opacity: 1, fog: false }),
  );
  sun.add(halo(13, "#ffe9b0"));
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#eaf0ff", transparent: true, opacity: 1, fog: false }),
  );
  moon.add(halo(9, "#c9d6ff"));
  group.add(sun, moon);
  return { group, sun, moon };
}

/**
 * 밤에 켜지는 **건물 창문 불빛** — 각 건물 앞면(+z, 길 쪽)에 따뜻한 사각 불빛을 붙입니다.
 * 낮에는 투명(0)이고, 해가 지면 서서히 켜집니다.
 */
export function makeNightWindows(): THREE.Mesh {
  const parts: Part[] = [];
  for (const place of WORLD_PLACES) {
    const blocker = place.blocker;
    if (!blocker) continue;
    const frontZ = place.z + blocker.oz + blocker.hd + 0.07;
    const centerX = place.x + blocker.ox;
    const span = Math.min(2.6, Math.max(0.9, blocker.hw * 1.2));
    const count = span > 1.7 ? 3 : span > 1.1 ? 2 : 1;
    for (let index = 0; index < count; index += 1) {
      const ratio = count === 1 ? 0.5 : index / (count - 1);
      const x = centerX - span / 2 + span * ratio;
      parts.push(part(new THREE.PlaneGeometry(0.44, 0.56), "#ffce7d", { x, y: 1.62, z: frontZ }));
      if (blocker.hd > 2.2) {
        parts.push(part(new THREE.PlaneGeometry(0.36, 0.46), "#ffdf9e", { x, y: 2.62, z: frontZ }));
      }
    }
  }
  const mesh = mergeParts(parts, { glow: true });
  const material = mesh.material as THREE.MeshBasicMaterial;
  material.transparent = true;
  material.opacity = 0;
  material.depthWrite = false;
  material.blending = THREE.AdditiveBlending;
  mesh.visible = false;
  return mesh;
}

/** 가로등 불빛 무리 — 밤에만 켜집니다. */
export function makeLampHalos(): THREE.Mesh {
  const parts: Part[] = [];
  for (const [x, z] of LAMP_SPOTS) {
    parts.push(ball(0.46, "#ffe6a0", { x, y: 2.58, z }, 8));
    parts.push(ball(0.24, "#fff6d8", { x, y: 2.58, z }, 7));
  }
  const mesh = mergeParts(parts, { glow: true });
  const material = mesh.material as THREE.MeshBasicMaterial;
  material.transparent = true;
  material.opacity = 0;
  material.depthWrite = false;
  material.blending = THREE.AdditiveBlending;
  mesh.visible = false;
  return mesh;
}

/** 보슬보슬 내리는 비 — 짧은 선분 다발. `taerinWorld` 가 내리게 합니다. */
export function makeRain(count = 460): THREE.LineSegments {
  const positions = new Float32Array(count * 2 * 3);
  const random = makeRandom(909);
  for (let i = 0; i < count; i += 1) {
    const x = (random() - 0.5) * 34;
    const y = random() * 18;
    const z = (random() - 0.5) * 34;
    positions[i * 6] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    positions[i * 6 + 3] = x + 0.05;
    positions[i * 6 + 4] = y - 0.62;
    positions[i * 6 + 5] = z;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: "#d6e6ff",
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;
  return lines;
}

/** 먼 산·언덕 — 안개에 잠겨 지평선을 가립니다. */
export function makeDistantHills(): THREE.Mesh {
  const parts: Part[] = [];
  const spots: [number, number, number, number, string][] = [
    [-64, -104, 40, 14, "#a8c9d8"],
    [18, -112, 52, 18, "#b6d3de"],
    [86, -92, 38, 12, "#a3c6d5"],
    [-118, -80, 34, 11, "#b2d0db"],
    [132, -128, 46, 15, "#b9d5e0"],
  ];
  for (const [x, z, r, h, color] of spots) {
    parts.push(ball(r, color, { x, y: -r * 0.45, z, sy: h / r }, 10));
  }
  return mergeParts(parts, { flat: true });
}

/** 땅 — 잔디 한 장 + 색이 다른 잔디 얼룩 몇 개 */
export function makeGround(): THREE.Group {
  const group = new THREE.Group();
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(280, 280), lambert("#a2d68c"));
  lawn.rotation.x = -Math.PI / 2;
  group.add(lawn);

  // 넓어진 마을만큼 잔디 얼룩도 넓게 뿌립니다 — 큰 판 위에 옅은 톤을 겹쳐 깊이를 줍니다.
  const patches: Part[] = [];
  const random = makeRandom(7);
  const tones = ["#9bd086", "#abdc95", "#97cb80", "#a6d98f"];
  for (let i = 0; i < 64; i += 1) {
    const x = (random() - 0.5) * 96;
    const z = VILLAGE_NEAR_Z + 4 - random() * 108;
    const radius = 2.4 + random() * 5.2;
    patches.push(
      part(new THREE.CircleGeometry(radius, 9), tones[i % tones.length], {
        x,
        y: 0.02,
        z,
        rx: -Math.PI / 2,
      }),
    );
  }
  group.add(mergeParts(patches, { flat: false }));
  return group;
}

/** 가운데 돌길 — 판석을 한 장씩 놓고 살짝씩 어긋나게 (폭은 PATH_WIDTH) */
export function makePath(): THREE.Group {
  const group = new THREE.Group();
  const slabs: Part[] = [];
  const random = makeRandom(21);
  const tones = ["#cfd2da", "#c6cad3", "#d6d9e0", "#cacdd7"];
  let index = 0;
  for (let z = VILLAGE_NEAR_Z + 0.4; z > VILLAGE_FAR_Z; z -= 1.42) {
    const width = PATH_WIDTH + (random() - 0.5) * 0.22;
    slabs.push(
      box(width, 0.14, 1.44, tones[index % tones.length], {
        x: (random() - 0.5) * 0.12,
        y: 0.05,
        z,
        ry: (random() - 0.5) * 0.018,
      }),
    );
    index += 1;
  }

  // 길 가운데로 이어지는 옅은 안내석 — 넓은 길에서도 걸어갈 방향이 보이게
  for (let z = VILLAGE_NEAR_Z - 1; z > VILLAGE_FAR_Z + 1; z -= 4.2) {
    slabs.push(
      part(new THREE.CircleGeometry(0.26, 10), "#dfe3ea", {
        x: (random() - 0.5) * 0.08,
        y: 0.13,
        z,
        rx: -Math.PI / 2,
      }),
    );
    slabs.push(
      part(new THREE.CircleGeometry(0.15, 9), "#eef1f6", {
        y: 0.135,
        z: z + 0.6,
        rx: -Math.PI / 2,
      }),
    );
  }

  // 길 가장자리 돌 — 턱을 만들어 길이 도드라지게
  for (let z = VILLAGE_NEAR_Z + 0.2; z > VILLAGE_FAR_Z; z -= 2.2) {
    for (const side of [-1, 1] as const) {
      slabs.push(
        box(0.56, 0.2, 1.9, "#b9bcc9", {
          x: side * (CURB_X + 0.06),
          y: 0.03,
          z,
          ry: (random() - 0.5) * 0.05,
        }),
      );
    }
  }
  group.add(mergeParts(slabs, { flat: true }));
  return group;
}

/** 길을 가로지르는 횡단보도·차도·인도·신호등 */
export function makeCrossing(z: number): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const roadWidth = 150;

  // 인도 — 차도 양옆으로 밝은 보도 블록(건물은 이 인도 바깥에만 섭니다)
  for (const side of [-1, 1] as const) {
    const walkZ = z + side * (ROAD_HALF_DEPTH + SIDEWALK_DEPTH / 2);
    parts.push(box(roadWidth, 0.12, SIDEWALK_DEPTH, "#d9dce4", { y: 0.05, z: walkZ }));
    parts.push(
      box(roadWidth, 0.03, 0.14, "#f2f4f8", {
        y: 0.12,
        z: walkZ - (side * SIDEWALK_DEPTH) / 2,
      }),
    );
  }

  // 차도 — 돌길 판석보다 살짝 위에 깔아, 횡단보도 자리가 깔끔한 아스팔트로 보이게
  parts.push(box(roadWidth, 0.16, ROAD_HALF_DEPTH * 2, "#8f95a3", { y: 0.1, z }));
  for (const side of [-1, 1] as const) {
    parts.push(
      box(roadWidth, 0.02, 0.16, "#f4f6fa", {
        y: 0.19,
        z: z + side * (ROAD_HALF_DEPTH - 0.24),
      }),
    );
  }
  // 차선(중앙 점선)
  for (let x = -roadWidth / 2 + 2; x <= roadWidth / 2 - 2; x += 3) {
    parts.push(box(1.35, 0.02, 0.12, "#ffe9a8", { x, y: 0.19, z }));
  }
  // 횡단보도 줄무늬 — 길을 따라 걷는 방향 (길 폭만큼 넓게)
  for (let i = 0; i < 10; i += 1) {
    parts.push(box(PATH_WIDTH - 0.3, 0.02, 0.34, "#ffffff", { y: 0.2, z: z - 2.2 + i * 0.46 }));
  }
  // 신호등 두 그루 — 차도가 아니라 인도 위에 (불빛은 buildCrossingSignals 가 따로 켭니다)
  for (const side of [-1, 1] as const) {
    const x = side * (PATH_HALF + 1.0);
    const poleZ = z + ROAD_HALF_DEPTH + SIDEWALK_DEPTH - 0.55;
    parts.push(cyl(0.08, 0.09, 2.6, "#6f7486", { x, y: 1.35, z: poleZ }, 8));
    parts.push(box(0.34, 0.82, 0.3, "#5d6274", { x, y: 2.55, z: poleZ }));
  }
  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/**
 * 횡단보도 신호등 불빛 — 보행자가 건널 때는 빨간불, 차만 다닐 때는 초록불.
 * 기둥·상자는 makeCrossing 이 세우고, 여기서는 불빛 세 개만 켜고 끕니다.
 */
export interface CrossingSignals {
  group: THREE.Group;
  /** 보행자가 건너는 중이면 true — 차는 빨간불에서 섭니다 */
  setWaiting: (waiting: boolean) => void;
}

export function buildCrossingSignals(z: number): CrossingSignals {
  const group = new THREE.Group();
  const lamps: { mesh: THREE.Mesh; kind: "red" | "amber" | "green" }[] = [];
  const geometry = new THREE.SphereGeometry(0.1, 10, 8);
  for (const side of [-1, 1] as const) {
    const x = side * (PATH_HALF + 1.0);
    const poleZ = z + ROAD_HALF_DEPTH + SIDEWALK_DEPTH - 0.55;
    const spots: { kind: "red" | "amber" | "green"; y: number }[] = [
      { kind: "red", y: 2.81 },
      { kind: "amber", y: 2.55 },
      { kind: "green", y: 2.29 },
    ];
    for (const spot of spots) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#3a3f52" }));
      mesh.position.set(x, spot.y, poleZ + 0.18);
      group.add(mesh);
      lamps.push({ mesh, kind: spot.kind });
    }
  }
  const LIT = { red: "#ff5566", amber: "#ffd166", green: "#4be1a0" } as const;
  const DIM = { red: "#5a2f38", amber: "#5a4a2a", green: "#235244" } as const;
  const setWaiting = (waiting: boolean) => {
    for (const lamp of lamps) {
      const lit = lamp.kind === "red" ? waiting : lamp.kind === "green" ? !waiting : false;
      const material = lamp.mesh.material as THREE.MeshBasicMaterial;
      material.color.set(lit ? LIT[lamp.kind] : DIM[lamp.kind]);
    }
  };
  setWaiting(false);
  return { group, setWaiting };
}

/* ------------------------------------------------------------------ *
 * 4. 길가 장식 — 나무·꽃·풀·가로등·벤치·돌
 * ------------------------------------------------------------------ */

const LEAVES = ["#f08a5d", "#ef9a5a", "#f6b93b", "#e76f51", "#8fc06a", "#7bb85e"];

export function makeTrees(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  TREE_SPOTS.forEach(([x, z, tone], index) => {
    const random = makeRandom(101 + index * 7);
    const height = 2.0 + random() * 1.4;
    const trunk = 0.17 + random() * 0.06;
    parts.push(cyl(trunk * 0.8, trunk, height * 0.62, "#b08a63", { x, y: height * 0.31, z }, 7));
    const leaf = LEAVES[(tone + index) % LEAVES.length];
    const leaf2 = LEAVES[(tone + index + 3) % LEAVES.length];
    parts.push(ball(1.0 + random() * 0.3, leaf, { x, y: height * 0.78, z, sy: 0.92 }, 9));
    parts.push(ball(0.66, leaf2, { x: x + 0.48, y: height * 0.94, z: z - 0.2 }, 8));
    parts.push(ball(0.54, leaf2, { x: x - 0.44, y: height * 0.88, z: z + 0.26 }, 8));
  });

  // 길가 덤불 — 길 가장자리에 낮게 (문 앞 오솔길은 비켜 섭니다)
  for (const [x, z] of BUSH_SPOTS) {
    const random = makeRandom(Math.round((x + 20) * 31 + (z + 60) * 7));
    parts.push(ball(0.55 + random() * 0.22, "#7fbe69", { x, y: 0.36, z, sy: 0.72 }, 8));
    parts.push(ball(0.4, "#8fce77", { x: x + 0.38, y: 0.32, z: z + 0.22, sy: 0.7 }, 8));
  }
  group.add(mergeParts(parts, { flat: true }));
  return group;
}

export function makeFlowers(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const random = makeRandom(77);
  const petals = ["#ffb3c8", "#ffd6e2", "#fff3b0", "#c9b6ff", "#ffffff", "#ffc9a3"];
  const onRoad = (z: number) => z > 9.4 && z < 16.2;
  let i = 0;
  for (let z = VILLAGE_NEAR_Z + 1; z > VILLAGE_FAR_Z; z -= 0.86) {
    if (onRoad(z)) continue;
    for (const side of [-1, 1] as const) {
      if (random() > 0.5) continue;
      const x = side * (CURB_X + 0.35 + random() * 2.4);
      if (!isDoorApproachClear(x, z, { pathHalf: 1.0, yardRadius: 1.2 })) continue;
      const h = 0.2 + random() * 0.18;
      parts.push(cyl(0.014, 0.018, h, "#7dbb63", { x, y: h / 2, z }, 5));
      parts.push(ball(0.08 + random() * 0.04, petals[i % petals.length], { x, y: h + 0.03, z }, 6));
      parts.push(ball(0.034, "#ffe08a", { x, y: h + 0.05, z }, 5));
      i += 1;
    }
  }
  // 길가 풀
  for (let z = VILLAGE_NEAR_Z + 1.4; z > VILLAGE_FAR_Z; z -= 1.5) {
    if (onRoad(z)) continue;
    for (const side of [-1, 1] as const) {
      if (random() > 0.62) continue;
      const x = side * (CURB_X + 0.3 + random() * 2.8);
      if (!isDoorApproachClear(x, z, { pathHalf: 0.9, yardRadius: 1.1 })) continue;
      for (let k = 0; k < 3; k += 1) {
        parts.push(
          cone(0.05, 0.24 + random() * 0.14, "#86c66b", {
            x: x + (random() - 0.5) * 0.2,
            y: 0.13,
            z: z + (random() - 0.5) * 0.22,
            rz: (random() - 0.5) * 0.3,
          }, 4),
        );
      }
    }
  }
  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/** 가로등 — 기둥은 어두운 메시, 불빛은 따로(발광) */
export function makeLamps(): THREE.Group {
  const group = new THREE.Group();
  const posts: Part[] = [];
  const glows: Part[] = [];
  for (const [x, z] of LAMP_SPOTS) {
    posts.push(cyl(0.06, 0.07, 2.5, "#6d6f86", { x, y: 1.25, z }, 7));
    posts.push(box(0.34, 0.09, 0.34, "#5a5c72", { x, y: 2.55, z }));
    glows.push(ball(0.15, "#fff0b8", { x, y: 2.58, z }, 8));
  }
  group.add(mergeParts(posts, { flat: true }));
  group.add(mergeParts(glows, { glow: true }));
  return group;
}

export function makeFurniture(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  // 벤치 — 길가에 여유롭게 (문 앞 오솔길은 비켜 섭니다)
  for (const [x, z, ry] of BENCH_SPOTS) {
    parts.push(box(1.5, 0.14, 0.52, "#c89a6b", { x, y: 0.48, z, ry }));
    parts.push(box(1.5, 0.46, 0.12, "#c89a6b", { x, y: 0.72, z: z - 0.22, ry }));
    parts.push(box(0.12, 0.48, 0.12, "#8f6d4c", { x: x - 0.6, y: 0.24, z, ry }));
    parts.push(box(0.12, 0.48, 0.12, "#8f6d4c", { x: x + 0.6, y: 0.24, z, ry }));
  }

  // 길 끝 — 아직 길을 놓는 중인 차단막 (길 폭만큼)
  for (const side of [-1, 1] as const) {
    parts.push(box(0.16, 1.3, 0.16, "#9a9daa", { x: side * (PATH_HALF - 0.2), y: 0.65, z: VILLAGE_FAR_Z }));
  }
  const boards = Math.round((PATH_WIDTH - 0.8) / 0.56);
  for (let i = 0; i < boards; i += 1) {
    parts.push(
      box(0.56, 0.38, 0.1, i % 2 === 0 ? "#ff8b3d" : "#ffffff", {
        x: -(PATH_WIDTH / 2) + 0.4 + i * 0.56 + 0.28,
        y: 1.05,
        z: VILLAGE_FAR_Z,
      }),
    );
  }
  parts.push(box(1.4, 0.62, 0.1, "#ffd166", { x: 0, y: 0.55, z: VILLAGE_FAR_Z }));

  // 길가 돌
  for (const [x, z, radius] of ROCK_SPOTS) {
    parts.push(ball(radius, "#c3c6d1", { x, y: 0.07, z, sy: 0.6 }, 6));
  }

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/* ------------------------------------------------------------------ *
 * 4-b. 오픈월드 — 울타리 · 건물 진입로 · 입구 환영 아치문
 * ------------------------------------------------------------------ */

/** 마을을 두르는 낮은 나무 울타리 (왼쪽·오른쪽·위쪽 끝) */
export function makeFence(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const { x, farZ, nearZ, height } = WORLD_FENCE;
  const postColor = "#b98f61";
  const railColor = "#cfae83";

  const run = (ax: number, az: number, bx: number, bz: number) => {
    const length = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.round(length / 2.4));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const px = ax + (bx - ax) * t;
      const pz = az + (bz - az) * t;
      parts.push(box(0.16, height, 0.16, postColor, { x: px, y: height / 2, z: pz }));
      parts.push(ball(0.1, "#f6e7cf", { x: px, y: height + 0.03, z: pz }, 6));
      if (i === count) continue;
      const t2 = (i + 1) / count;
      const qx = ax + (bx - ax) * t2;
      const qz = az + (bz - az) * t2;
      const seg = Math.hypot(qx - px, qz - pz);
      const angle = Math.atan2(qx - px, qz - pz);
      for (const y of [height * 0.7, height * 0.36]) {
        parts.push(
          box(0.07, 0.1, seg * 0.99, railColor, { x: (px + qx) / 2, y, z: (pz + qz) / 2, ry: angle }),
        );
      }
    }
  };

  run(-x, farZ, -x, nearZ);
  run(x, farZ, x, nearZ);
  run(-x, farZ, x, farZ);
  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/** 돌길에서 각 건물 문 앞으로 이어지는 작은 오솔길 (발돌 한 장씩) */
export function makeDoorPaths(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const random = makeRandom(515);
  const tones = ["#d3d6de", "#c8ccd5", "#dde0e7"];
  let index = 0;

  for (const path of doorPaths()) {
    const dx = path.end.x - path.start.x;
    const dz = path.end.z - path.start.z;
    const length = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.round(length / 0.8));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      parts.push(
        part(new THREE.CircleGeometry(0.34 + random() * 0.07, 7), tones[index % tones.length], {
          x: path.start.x + dx * t + (random() - 0.5) * 0.12,
          y: 0.065,
          z: path.start.z + dz * t + (random() - 0.5) * 0.12,
          rx: -Math.PI / 2,
          rz: random() * Math.PI,
        }),
      );
      index += 1;
    }
    // 문 앞에는 조금 넓은 디딤돌
    parts.push(
      part(new THREE.CircleGeometry(0.62, 9), "#dfe2e9", {
        x: path.end.x,
        y: 0.07,
        z: path.end.z + 0.25,
        rx: -Math.PI / 2,
      }),
    );
  }

  group.add(mergeParts(parts, { flat: false }));
  return group;
}

/** 현판 그림 — 글씨가 또렷하게 보이도록 캔버스에 그려 붙입니다. */
function signTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#5d3d28");
    grad.addColorStop(1, "#3d2718");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = "#e8c37a";
    ctx.lineWidth = 10;
    ctx.strokeRect(15, 15, 994, 226);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 제목은 현판 폭에 맞춰 글자 크기를 줄여 가며 한 줄로 꽉 채웁니다.
    const family = "'Noto Sans KR', 'Malgun Gothic', 'Apple SD Gothic Neo', system-ui, sans-serif";
    let size = 104;
    do {
      ctx.font = `900 ${size}px ${family}`;
      if (ctx.measureText(title).width <= 900 || size <= 44) break;
      size -= 4;
    } while (size > 44);
    ctx.fillStyle = "#ffeab2";
    ctx.shadowColor = "rgba(255, 214, 130, 0.45)";
    ctx.shadowBlur = 14;
    ctx.fillText(title, 512, subtitle ? 104 : 128);
    ctx.shadowBlur = 0;

    if (subtitle) {
      ctx.fillStyle = "#f3dcaa";
      let sub = 38;
      do {
        ctx.font = `700 ${sub}px ${family}`;
        if (ctx.measureText(subtitle).width <= 880 || sub <= 22) break;
        sub -= 2;
      } while (sub > 22);
      ctx.fillText(subtitle, 512, 196);
    }
  }
  return texture;
}

/**
 * 입구 환영 아치문 — 첫 화면에서 내 캐릭터가 바로 정면으로 마주하고,
 * 그 아래를 지나 마을로 걸어 들어갑니다.
 * 일주문처럼 두 기둥 + 지붕 + 현판으로 짜고, 꽃·별·리본을 달았습니다.
 */
export function buildArchGate(
  title: string = ARCH_GATE.title,
  subtitle: string = ARCH_GATE.subtitle,
): { group: THREE.Group; plaque: THREE.Mesh } {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const { span, postHeight, signY } = ARCH_GATE;
  const wood = "#c99a6d";
  const woodDark = "#a97c53";
  const roofTile = "#b07a58";
  const ribbon = "#ef8a92";
  const petal = ["#ffb3c8", "#fff3b0", "#b7a6f5", "#8fd6c4"];

  for (const [index, side] of ([-1, 1] as const).entries()) {
    const x = side * span;
    // 돌 받침 + 나무 기둥
    parts.push(box(0.92, 0.22, 0.92, "#b8b3c4", { x, y: 0.11, z: 0 }));
    parts.push(cyl(0.26, 0.32, postHeight, wood, { x, y: postHeight / 2 + 0.1, z: 0 }, 8));
    parts.push(cyl(0.36, 0.4, 0.18, woodDark, { x, y: 0.32, z: 0 }, 8));
    // 기둥 끝 꽃
    parts.push(ball(0.2, petal[index % petal.length], { x, y: postHeight + 0.08, z: 0.02 }, 8));
    parts.push(ball(0.09, "#ffe08a", { x, y: postHeight + 0.08, z: 0.19 }, 6));
    // 기둥을 감는 리본
    for (let i = 0; i < 2; i += 1) {
      const y = 1.25 + i * 0.95;
      parts.push(box(0.42, 0.1, 0.42, ribbon, { x, y, z: 0, ry: 0.5 + i * 0.8 }));
      parts.push(ball(0.075, "#fff3b0", { x: x + side * 0.2, y: y + 0.04, z: 0.2 }, 6));
    }
  }

  // 지붕 — 얕은 맞배지붕 두 장 + 용마루
  const roofY = postHeight + 0.22;
  for (const side of [-1, 1] as const) {
    parts.push(
      box(span * 2 + 0.9, 0.16, 0.9, roofTile, {
        y: roofY,
        z: side * 0.44,
        rx: side * 0.3,
      }),
    );
  }
  parts.push(box(span * 2 + 1.0, 0.14, 0.22, "#8a5e44", { y: roofY + 0.19, z: 0 }));
  for (let i = -4; i <= 4; i += 1) {
    parts.push(ball(0.09, petal[(i + 7) % petal.length], { x: i * 1.15, y: roofY + 0.28, z: 0.06 }, 6));
  }

  // 현판 받침(나무 테) — 지붕 아래에 매답니다. 글씨 판은 따로 붙입니다
  parts.push(box(4.72, 1.24, 0.22, "#6d4a33", { y: signY, z: 0.02 }));
  parts.push(box(4.84, 0.1, 0.28, "#e8c37a", { y: signY + 0.63, z: 0.02 }));
  parts.push(box(4.84, 0.1, 0.28, "#e8c37a", { y: signY - 0.63, z: 0.02 }));
  // 현판을 다는 두 줄
  for (const side of [-1, 1] as const) {
    parts.push(box(0.06, roofY - signY - 0.5, 0.06, "#57475a", { x: side * 1.6, y: (roofY + signY + 0.5) / 2, z: 0.06 }));
  }

  group.add(mergeParts(parts, { flat: true }));

  // 길 시작점 앞에 세웁니다 — 첫 화면에서 캐릭터가 정면으로 마주합니다.
  group.position.z = ARCH_GATE.z;

  // 또렷한 글씨 현판 (빛을 받지 않게 해서 어떤 화면에서도 선명하게)
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(4.5, 1.12),
    new THREE.MeshBasicMaterial({ map: signTexture(title, subtitle) }),
  );
  plaque.position.set(0, signY, 0.14);
  group.add(plaque);

  return { group, plaque };
}

/** 현판 글자를 바꿉니다 — 주인이 새 이름을 저장하면 그 자리에서 바로 다시 그립니다. */
export function paintSign(plaque: THREE.Mesh, title: string, subtitle: string): void {
  const material = plaque.material as THREE.MeshBasicMaterial;
  const previous = material.map;
  material.map = signTexture(title, subtitle);
  material.needsUpdate = true;
  previous?.dispose();
}

/* ------------------------------------------------------------------ *
 * 5. 건물 — 구역마다 모양이 다릅니다
 * ------------------------------------------------------------------ */

interface HouseOptions {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wall: string;
  roof: string;
  door?: string;
  window?: string;
}

function addHouse(parts: Part[], options: HouseOptions): void {
  const { x, z, w, d, h, wall, roof } = options;
  parts.push(box(w, h, d, wall, { x, y: h / 2, z }));
  parts.push(part(gableRoof(w + 0.36, d + 0.36, h * 0.52), roof, { x, y: h, z }));
  parts.push(box(0.46, 0.86, 0.08, options.door ?? "#8a6a52", { x, y: 0.43, z: z + d / 2 + 0.02 }));
  const windowColor = options.window ?? "#bfe4ff";
  for (const offset of [-w * 0.28, w * 0.28]) {
    parts.push(box(0.44, 0.44, 0.08, windowColor, { x: x + offset, y: h * 0.62, z: z + d / 2 + 0.02 }));
    parts.push(box(0.52, 0.06, 0.06, "#ffffff", { x: x + offset, y: h * 0.62 - 0.26, z: z + d / 2 + 0.03 }));
  }
  parts.push(box(0.24, 0.6, 0.24, "#d9c1a8", { x: x + w * 0.3, y: h + 0.5, z: z - d * 0.2 }));
}

function buildColorTown(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  // 무지개 — 색깔 마을 위로 살짝
  const arcs: [number, string][] = [
    [3.5, "#ff9aa2"],
    [3.0, "#ffd166"],
    [2.5, "#8fd6c4"],
    [2.0, "#b7a6f5"],
  ];
  for (const [radius, color] of arcs) {
    parts.push(
      part(new THREE.TorusGeometry(radius, 0.14, 6, 18, Math.PI), color, {
        x: 0.2,
        y: 1.1,
        z: -1.5,
      }),
    );
  }

  addHouse(parts, { x: -1.5, z: 0.3, w: 2.2, d: 2.0, h: 1.7, wall: "#ffd6e2", roof: "#ef8a92", door: "#e07a86" });
  addHouse(parts, { x: 1.4, z: -0.8, w: 2.0, d: 1.9, h: 1.95, wall: "#cdeee2", roof: "#59b9a6", door: "#3f9a88" });
  addHouse(parts, { x: 1.7, z: 1.5, w: 1.6, d: 1.7, h: 1.4, wall: "#e2d8ff", roof: "#8f7ae0", door: "#7159c9" });

  // 물감 팻말 — 나무 판에 색 동그라미
  parts.push(box(0.1, 1.1, 0.1, "#a97c53", { x: -2.5, y: 0.55, z: 2.0 }));
  parts.push(box(1.25, 0.62, 0.1, "#f6e7cf", { x: -2.5, y: 1.12, z: 2.0 }));
  const dots = ["#ff8fa3", "#ffcf5c", "#6cc3b0", "#8fa7f2"];
  dots.forEach((color, index) => {
    parts.push(ball(0.11, color, { x: -2.86 + index * 0.24, y: 1.12, z: 2.06 }, 8));
  });

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

function buildLounge(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 둥근 몸통 + 뾰족 지붕
  parts.push(cyl(1.55, 1.65, 2.1, "#fff1de", { y: 1.05 }, 12));
  parts.push(cyl(1.75, 1.75, 0.22, "#f4e0c6", { y: 0.11 }, 12));
  parts.push(cone(2.15, 1.35, "#ef8a92", { y: 2.78 }, 12));
  parts.push(ball(0.16, "#ffd166", { y: 3.5 }, 8));

  // 문과 둥근 창
  parts.push(box(0.62, 1.05, 0.14, "#8a6a52", { y: 0.55, z: 1.6 }));
  parts.push(box(0.78, 0.12, 0.18, "#f6e7cf", { y: 1.12, z: 1.6 }));
  glow.push(cyl(0.42, 0.42, 0.12, "#d9f0ff", { x: 0, y: 1.72, z: 1.5, rx: Math.PI / 2 }, 12));
  parts.push(cyl(0.48, 0.48, 0.1, "#ffffff", { x: 0, y: 1.72, z: 1.44, rx: Math.PI / 2 }, 12));

  // 차양(줄무늬)
  for (let i = 0; i < 6; i += 1) {
    parts.push(
      box(0.28, 0.08, 0.7, i % 2 === 0 ? "#ef8a92" : "#fff6e8", {
        x: -0.7 + i * 0.28,
        y: 1.4,
        z: 1.78,
        rx: -0.32,
      }),
    );
  }

  // 밖에 놓인 소파·탁자·음료
  parts.push(box(1.05, 0.34, 0.62, "#8fb8e8", { x: -1.9, y: 0.34, z: 1.1, ry: 0.3 }));
  parts.push(box(1.05, 0.42, 0.16, "#7aa6dd", { x: -1.9, y: 0.62, z: 0.83, ry: 0.3 }));
  parts.push(box(0.16, 0.42, 0.62, "#7aa6dd", { x: -2.4, y: 0.5, z: 1.26, ry: 0.3 }));
  parts.push(box(0.16, 0.42, 0.62, "#7aa6dd", { x: -1.4, y: 0.5, z: 0.92, ry: 0.3 }));
  parts.push(cyl(0.34, 0.34, 0.08, "#e9c49a", { x: -1.9, y: 0.36, z: 2.0 }, 10));
  parts.push(cyl(0.04, 0.05, 0.32, "#b0895f", { x: -1.9, y: 0.16, z: 2.0 }, 6));
  parts.push(cyl(0.07, 0.06, 0.16, "#ffb3c8", { x: -2.05, y: 0.46, z: 1.98 }, 8));
  parts.push(cyl(0.07, 0.06, 0.16, "#9be0c9", { x: -1.75, y: 0.46, z: 2.02 }, 8));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildSchool(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 본관
  parts.push(box(4.6, 2.5, 2.5, "#fff3d6", { y: 1.25 }));
  parts.push(box(4.8, 0.18, 2.7, "#f0dfc0", { y: 2.55 }));
  parts.push(part(gableRoof(4.9, 2.85, 1.05), "#e2726b", { y: 2.6 }));

  // 창문 두 줄
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const x = -1.55 + col * 1.05;
      const y = 0.75 + row * 0.85;
      glow.push(box(0.56, 0.52, 0.06, "#cdeaff", { x, y, z: 1.26 }));
      parts.push(box(0.64, 0.6, 0.05, "#ffffff", { x, y, z: 1.24 }));
    }
  }

  // 현관
  parts.push(box(1.15, 1.25, 0.2, "#c96f5f", { y: 0.63, z: 1.28 }));
  parts.push(box(1.35, 0.16, 0.5, "#f6e7cf", { y: 1.3, z: 1.4 }));
  parts.push(box(1.5, 0.12, 0.7, "#dfd3bd", { y: 0.06, z: 1.55 }));

  // 시계탑
  parts.push(box(0.9, 1.1, 0.9, "#fff3d6", { x: 0.9, y: 3.55, z: -0.2 }));
  parts.push(part(gableRoof(1.15, 1.15, 0.5), "#e2726b", { x: 0.9, y: 4.1, z: -0.2 }));
  glow.push(cyl(0.28, 0.28, 0.06, "#ffffff", { x: 0.9, y: 3.62, z: 0.26, rx: Math.PI / 2 }, 14));
  parts.push(box(0.06, 0.18, 0.04, "#4a4356", { x: 0.9, y: 3.66, z: 0.3 }));
  parts.push(box(0.13, 0.05, 0.04, "#4a4356", { x: 0.95, y: 3.62, z: 0.3 }));

  // 깃대와 종
  parts.push(cyl(0.05, 0.06, 2.6, "#cfd4de", { x: -2.05, y: 1.3, z: 0.6 }, 7));
  parts.push(box(0.9, 0.5, 0.05, "#8fd6c4", { x: -1.58, y: 2.35, z: 0.6 }));
  parts.push(ball(0.12, "#ffd166", { x: 1.62, y: 2.9, z: 0.9 }, 8));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildStudy(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  parts.push(box(3.9, 2.6, 2.3, "#dfe8ff", { y: 1.3 }));
  parts.push(box(4.05, 0.16, 2.45, "#c3d0ea", { y: 2.62 }));
  parts.push(box(4.05, 0.42, 0.14, "#b3c1df", { y: 2.85, z: 1.18 }));
  parts.push(box(4.05, 0.42, 0.14, "#b3c1df", { y: 2.85, z: -1.18 }));

  // 큰 창
  glow.push(box(1.5, 1.3, 0.06, "#e8f6ff", { x: -0.55, y: 1.45, z: 1.16 }));
  parts.push(box(1.66, 1.46, 0.05, "#ffffff", { x: -0.55, y: 1.45, z: 1.14 }));
  parts.push(box(0.07, 1.3, 0.09, "#b3c1df", { x: -0.55, y: 1.45, z: 1.19 }));
  parts.push(box(1.5, 0.07, 0.09, "#b3c1df", { x: -0.55, y: 1.45, z: 1.19 }));

  // 문
  parts.push(box(0.72, 1.2, 0.14, "#8e9dc0", { x: 1.05, y: 0.6, z: 1.16 }));
  parts.push(ball(0.05, "#f6e7cf", { x: 1.28, y: 0.66, z: 1.26 }, 6));

  // 지붕 위 책 더미
  const books: [number, number, number, string][] = [
    [1.3, 0.16, 0.9, "#ef8a92"],
    [1.2, 0.14, 0.84, "#6cc3b0"],
    [1.1, 0.14, 0.78, "#ffd166"],
    [0.95, 0.12, 0.7, "#8fa7f2"],
  ];
  let bookY = 2.7;
  books.forEach(([w, h, d, color], index) => {
    parts.push(box(w, h, d, color, { x: -0.9, y: bookY + h / 2, z: -0.1, ry: index * 0.12 - 0.1 }));
    bookY += h;
  });

  // 밖에 둔 독서대와 화분
  parts.push(box(0.7, 0.08, 0.5, "#c9a273", { x: -2.6, y: 0.5, z: 1.2, rx: -0.25 }));
  parts.push(box(0.08, 0.5, 0.08, "#a97c53", { x: -2.85, y: 0.25, z: 1.2 }));
  parts.push(box(0.08, 0.5, 0.08, "#a97c53", { x: -2.35, y: 0.25, z: 1.2 }));
  parts.push(cyl(0.24, 0.18, 0.34, "#d98f74", { x: 2.0, y: 0.17, z: 1.5 }, 9));
  parts.push(ball(0.3, "#8fce77", { x: 2.0, y: 0.45, z: 1.5 }, 8));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildAvatarShop(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  parts.push(box(2.6, 2.0, 1.9, "#ffe6ef", { y: 1.0 }));
  parts.push(part(gableRoof(2.9, 2.2, 0.7), "#f2a0bd", { y: 2.0 }));

  // 줄무늬 차양
  for (let i = 0; i < 7; i += 1) {
    parts.push(
      box(0.26, 0.07, 0.62, i % 2 === 0 ? "#ff9dc0" : "#ffffff", {
        x: -0.78 + i * 0.26,
        y: 1.62,
        z: 1.16,
        rx: -0.34,
      }),
    );
  }

  // 문과 창
  parts.push(box(0.6, 1.1, 0.1, "#c98aa4", { y: 0.55, z: 0.97 }));
  glow.push(box(0.7, 0.6, 0.06, "#ffeef6", { x: 0.78, y: 1.15, z: 0.97 }));
  parts.push(box(0.8, 0.7, 0.05, "#ffffff", { x: 0.78, y: 1.15, z: 0.95 }));

  // 거울·모자 걸이·옷걸이
  parts.push(cyl(0.4, 0.4, 0.06, "#f2c2d3", { x: -1.75, y: 1.15, z: 0.7, rx: Math.PI / 2 }, 14));
  glow.push(cyl(0.33, 0.33, 0.05, "#e6f5ff", { x: -1.75, y: 1.15, z: 0.74, rx: Math.PI / 2 }, 14));
  parts.push(box(0.07, 1.6, 0.07, "#a97c53", { x: -1.75, y: 0.8, z: 0.52 }));
  parts.push(cyl(0.24, 0.24, 0.04, "#a97c53", { x: -1.75, y: 0.06, z: 0.7 }, 10));

  parts.push(box(0.08, 1.7, 0.08, "#b98d63", { x: 1.7, y: 0.85, z: 0.8 }));
  for (let i = 0; i < 3; i += 1) {
    parts.push(ball(0.14, ["#ffd166", "#8fd6c4", "#b7a6f5"][i], { x: 1.7, y: 1.7 - i * 0.06, z: 0.8 }, 8));
  }
  // 옷 두 벌 (마네킹 대신 걸린 옷)
  parts.push(box(0.34, 0.5, 0.12, "#8fd6c4", { x: 1.7, y: 1.15, z: 0.8, ry: 0.3 }));
  parts.push(box(0.34, 0.5, 0.12, "#b7a6f5", { x: 1.7, y: 0.62, z: 0.8, ry: -0.2 }));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

/**
 * 🔨 공동 작업실(공방) — 마을 길가에서 채집 재료로 가구·전자제품을 만들 건물.
 *
 * 집 안은 '쉬는 곳'으로 두고, 만드는 일은 이 건물에서 하도록 2026-12-12 에 옮겼습니다.
 * 지금은 외형·간판만 서 있고, 안쪽 제작 UI 는 2단계 채집과 함께 열립니다.
 */
/** 🕹️ 오락실 (v3.6.0) — 네온 간판과 큰 화면, 바깥 조이스틱·의자 */
function buildArcade(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 남보라 몸체·앞차양
  parts.push(box(3.0, 2.2, 2.0, "#2d2a52", { y: 1.1 }));
  parts.push(box(3.2, 0.26, 2.2, "#1e1c3a", { y: 0.13 }));
  parts.push(box(3.2, 0.18, 0.5, "#39346b", { y: 2.2, z: 1.0 }));
  // 네온 테두리
  glow.push(box(3.04, 0.08, 2.04, "#59e6ff", { y: 2.28 }));
  glow.push(box(0.1, 1.9, 0.06, "#ff6fd8", { x: -1.5, y: 1.1, z: 1.02 }));
  glow.push(box(0.1, 1.9, 0.06, "#ff6fd8", { x: 1.5, y: 1.1, z: 1.02 }));
  // 큰 화면 — 안쪽이 환하게
  parts.push(box(1.5, 0.95, 0.08, "#141226", { y: 1.5, z: 1.02 }));
  glow.push(box(1.34, 0.8, 0.05, "#7ff3ff", { y: 1.5, z: 1.07 }));
  // 화면 속 픽셀 — 노란 점 세 개
  for (const [px, py] of [[-0.42, 1.62], [-0.12, 1.62], [0.18, 1.62]]) {
    parts.push(box(0.14, 0.14, 0.04, "#ffe066", { x: px, y: py, z: 1.1 }));
  }
  // 간판 — 🕹️ 대신 동그란 조이스틱 그림
  parts.push(box(1.5, 0.52, 0.08, "#f7f4ea", { y: 2.6, z: 1.08 }));
  parts.push(ball(0.18, "#e3456b", { x: -0.38, y: 2.62, z: 1.14 }, 9));
  parts.push(box(0.08, 0.3, 0.08, "#3a3550", { x: -0.38, y: 2.4, z: 1.14 }));
  parts.push(box(0.44, 0.12, 0.06, "#59e6ff", { x: 0.3, y: 2.62, z: 1.14 }));
  parts.push(box(0.44, 0.12, 0.06, "#ffb44d", { x: 0.3, y: 2.44, z: 1.14 }));
  // 문 — 열린 입구
  parts.push(box(0.82, 1.15, 0.1, "#17152c", { x: 0.86, y: 0.6, z: 1.02 }));
  glow.push(box(0.66, 0.95, 0.05, "#ffe9a8", { x: 0.86, y: 0.62, z: 1.06 }));
  // 바깥 오락기·의자
  parts.push(box(0.7, 1.0, 0.5, "#3b3570", { x: -1.9, y: 0.5, z: 1.3 }));
  glow.push(box(0.5, 0.34, 0.04, "#7ff3ff", { x: -1.9, y: 0.78, z: 1.56 }));
  parts.push(ball(0.09, "#e3456b", { x: -2.0, y: 0.6, z: 1.58 }, 8));
  parts.push(box(0.5, 0.1, 0.4, "#2a2750", { x: -1.9, y: 0.28, z: 1.85 }));
  // 줄지어 선 전구
  for (let index = 0; index < 6; index += 1) {
    glow.push(ball(0.07, index % 2 ? "#ffe066" : "#ff6fd8", { x: -1.4 + index * 0.56, y: 2.26, z: 1.12 }, 7));
  }

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

/** ⚒️ 강화소(대장간) (v3.6.0) — 돌벽·화덕 불빛·모루·망치·연기 */

function buildWorkshop(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 나무 기둥·벽
  parts.push(box(2.9, 2.1, 2.0, "#d9ac7c", { y: 1.05 }));
  parts.push(box(3.0, 0.22, 2.1, "#b98d63", { y: 0.11 }));
  // 박공지붕(기와 대신 나무 널)
  parts.push(part(gableRoof(3.2, 2.3, 0.85), "#8f6b4c", { y: 2.1 }));
  // 벽 기둥 네 개
  for (const x of [-1.4, 1.4]) {
    for (const z of [-0.92, 0.92]) {
      parts.push(box(0.16, 2.1, 0.16, "#a87b52", { x, y: 1.05, z }));
    }
  }
  // 큰 창 — 안이 환하게 보이게
  glow.push(box(1.0, 0.7, 0.06, "#ffeec2", { x: -0.7, y: 1.35, z: 1.02 }));
  parts.push(box(1.14, 0.84, 0.05, "#fdf3e2", { x: -0.7, y: 1.35, z: 0.99 }));
  parts.push(box(0.06, 0.84, 0.08, "#a87b52", { x: -0.7, y: 1.35, z: 1.04 }));
  // 문 — 열린 작업실
  parts.push(box(0.78, 1.2, 0.1, "#7a573a", { x: 0.72, y: 0.62, z: 1.01 }));
  glow.push(box(0.62, 0.9, 0.05, "#ffd9a0", { x: 0.72, y: 0.72, z: 1.05 }));
  // 간판 — 망치와 톱
  parts.push(box(1.3, 0.5, 0.08, "#fdf3e2", { y: 2.32, z: 1.08 }));
  parts.push(box(1.2, 0.1, 0.04, "#a87b52", { y: 2.32, z: 1.12 }));
  parts.push(box(0.09, 0.55, 0.06, "#8a6a4f", { x: -0.28, y: 2.3, z: 1.14, rz: 0.7 }));
  parts.push(box(0.22, 0.16, 0.08, "#6c7b8a", { x: -0.44, y: 2.48, z: 1.14, rz: 0.7 }));
  parts.push(box(0.5, 0.12, 0.05, "#c7a06f", { x: 0.24, y: 2.28, z: 1.14, rz: -0.2 }));
  // 야외 작업대 — 널과 망치
  parts.push(box(1.5, 0.12, 0.6, "#c99a6b", { x: -1.6, y: 0.62, z: 1.5 }));
  for (const x of [-2.25, -0.95]) {
    parts.push(box(0.1, 0.6, 0.1, "#a87b52", { x, y: 0.3, z: 1.5 }));
  }
  parts.push(box(0.9, 0.08, 0.2, "#e0c39b", { x: -1.65, y: 0.72, z: 1.5, ry: 0.3 }));
  parts.push(box(0.06, 0.34, 0.06, "#8a6a4f", { x: -1.1, y: 0.84, z: 1.42, rz: 0.5 }));
  // 굴뚝과 연기
  parts.push(box(0.28, 0.7, 0.28, "#b98d63", { x: 0.95, y: 2.6, z: -0.5 }));
  parts.push(ball(0.16, "#f3f3f3", { x: 1.0, y: 3.08, z: -0.5 }, 8));
  parts.push(ball(0.2, "#f8f8f8", { x: 1.2, y: 3.4, z: -0.5 }, 8));
  // 나무 판자 더미
  for (let i = 0; i < 3; i += 1) {
    parts.push(box(0.7, 0.08, 0.3, i % 2 ? "#d8b184" : "#c7a06f", { x: 1.75, y: 0.08 + i * 0.09, z: 1.2, ry: 0.15 * i }));
  }

  group.add(mergeParts(parts, { flat: true }));
  if (glow.length) group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildHill(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  // 동글동글한 언덕
  parts.push(ball(4.4, "#9ed17f", { y: -0.9, sy: 0.55 }, 14));
  parts.push(ball(2.6, "#acd98c", { x: 0.6, y: 0.5, z: 0.9, sy: 0.5 }, 12));

  // 언덕을 감아 오르는 돌계단
  const steps: [number, number, number, number][] = [
    [-0.9, 0.34, 2.9, 1.1],
    [-0.2, 0.62, 2.2, 0.9],
    [0.5, 0.9, 1.5, 0.8],
    [0.1, 1.16, 0.8, 0.7],
    [-0.5, 1.42, 0.2, 0.6],
  ];
  for (const [x, y, z, w] of steps) {
    parts.push(box(w, 0.12, 0.5, "#d8dbe4", { x, y, z, ry: 0.25 }));
  }

  // 꼭대기 깃발
  parts.push(cyl(0.05, 0.06, 1.5, "#c9ccd8", { x: -0.7, y: 1.9, z: -0.2 }, 7));
  parts.push(box(0.7, 0.4, 0.04, "#ef8a92", { x: -0.95, y: 2.45, z: -0.2 }));
  parts.push(ball(0.1, "#ffd166", { x: -0.7, y: 2.68, z: -0.2 }, 8));

  // 아래쪽 나무 팻말
  parts.push(box(0.1, 0.9, 0.1, "#a97c53", { x: 1.2, y: 0.45, z: 3.2 }));
  parts.push(box(1.0, 0.5, 0.1, "#f6e7cf", { x: 1.2, y: 1.0, z: 3.2, ry: -0.2 }));

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/* 🎣 2026-12-13 v3.7.0 — 마을 끝 3D 호수 낚시터. 가운데 나무 데크로 호수를 건너갑니다. */
function buildLake(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 물 — 가운데 데크를 비워 두고 좌우로 넓게.
  for (const side of [-1, 1]) {
    parts.push(box(6.4, 0.08, 11.5, "#4fa6d8", { x: side * 4.6, y: 0.02 }));
    parts.push(box(6.0, 0.05, 11.0, "#7fd0ea", { x: side * 4.6, y: 0.05 }));
  }
  // 잔물결
  for (const [x, z] of [[-5.4, -3.2], [-3.2, 1.4], [4.4, -1.2], [6.2, 2.6], [-6.4, 3.6]] as const) {
    glow.push(box(1.2, 0.02, 0.12, "#d7f5ff", { x, y: 0.09, z, ry: 0.2 }));
  }
  // 나무 데크 — 길과 이어지는 가운데 다리
  parts.push(box(2.7, 0.14, 12.0, "#b98552", { y: 0.1 }));
  for (let i = -5; i <= 5; i += 1) {
    parts.push(box(2.8, 0.03, 0.16, "#8f633c", { y: 0.18, z: i * 1.02 }));
  }
  for (const z of [-5.4, 5.4]) {
    for (const x of [-1.3, 1.3]) {
      parts.push(cyl(0.09, 0.11, 0.9, "#7a5232", { x, y: 0.45, z }, 6));
    }
  }
  // 난간
  for (const side of [-1, 1]) {
    parts.push(box(0.08, 0.08, 11.4, "#8f633c", { x: side * 1.34, y: 0.8 }));
  }
  // 작은 나룻배
  parts.push(box(2.0, 0.28, 0.9, "#c98d55", { x: 4.3, y: 0.18, z: -4.6, ry: 0.4 }));
  parts.push(box(0.08, 0.08, 2.2, "#8a6a4f", { x: 3.5, y: 0.5, z: -4.2, rz: 1.1 }));
  // 갈대·수련
  for (const [x, z] of [[-7.2, -4.2], [-6.6, 3.8], [6.9, -3.6], [7.4, 4.2]] as const) {
    parts.push(cyl(0.04, 0.05, 1.0, "#7faa4f", { x, y: 0.55, z }, 5));
    parts.push(ball(0.11, "#a98a4f", { x, y: 1.08, z }, 6));
  }
  for (const [x, z] of [[-3.6, 2.2], [3.4, 3.0]] as const) {
    parts.push(cyl(0.32, 0.32, 0.05, "#5fae7a", { x, y: 0.1, z }, 10));
  }
  // 낚시터 표지판·의자
  parts.push(box(0.12, 1.6, 0.12, "#8a6a4f", { x: -2.4, y: 0.8, z: 5.0 }));
  parts.push(box(2.3, 0.7, 0.12, "#f6e7cf", { x: -2.4, y: 1.45, z: 5.0 }));
  parts.push(box(0.5, 0.1, 0.5, "#a87b52", { x: 2.4, y: 0.5, z: 4.4 }));
  parts.push(box(0.5, 0.5, 0.1, "#a87b52", { x: 2.4, y: 0.75, z: 4.15 }));

  group.add(mergeParts(parts, { flat: true }));
  if (glow.length) group.add(mergeParts(glow, { glow: true }));
  return group;
}

/**
 * 🏞️ v3.11.0 — 마을 밖으로 나가는 **두 방의 문**.
 *  - `buildHuntGate()` ⚔️ 사냥터 방: 통나무 문·해골 팻말·발톱 자국
 *  - `buildGatherGate()` 🌾 채집·낚시 방: 나무 울타리 문·낫·낚싯대·열매 바구니
 * (두 문 모두 마을 사람이 세운 '문'처럼 보이게 같은 크기·같은 높이로 맞춥니다.)
 */
function buildHuntGate(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];
  // 바닥 흙길
  parts.push(cyl(2.0, 2.0, 0.08, "#b9a184", { y: 0.04 }, 12));
  // 기둥 두 개
  for (const x of [-1.7, 1.7]) {
    parts.push(cyl(0.28, 0.34, 3.0, "#7a5232", { x, y: 1.5 }, 8));
    parts.push(cyl(0.36, 0.36, 0.2, "#5f3f26", { x, y: 0.1 }, 8));
  }
  // 윗들보 + 해골
  parts.push(box(4.4, 0.42, 0.5, "#8a5f3a", { y: 3.0 }));
  parts.push(ball(0.34, "#f2ead9", { y: 3.36 }, 8));
  parts.push(box(0.5, 0.16, 0.3, "#f2ead9", { y: 3.16 }));
  glow.push(box(0.1, 0.1, 0.06, "#2f2a26", { x: -0.12, y: 3.4, z: 0.28 }));
  glow.push(box(0.1, 0.1, 0.06, "#2f2a26", { x: 0.12, y: 3.4, z: 0.28 }));
  // 문짝 — 반쯤 열린 나무 판
  for (let i = 0; i < 4; i += 1) {
    parts.push(box(0.24, 2.2, 0.1, i % 2 ? "#8a5f3a" : "#7a5232", { x: -1.2 + i * 0.24, y: 1.2, z: -0.12, rz: 0.01 }));
  }
  // 발톱 자국
  for (const [x, y] of [[0.9, 1.9], [1.25, 1.55], [1.6, 1.2]] as const) {
    parts.push(box(0.1, 0.5, 0.06, "#c9b8a0", { x, y, z: 0.22, rz: -0.2 }));
  }
  // 팻말
  parts.push(box(0.1, 1.2, 0.1, "#7a5232", { x: 2.5, y: 0.6, z: -0.6 }));
  parts.push(box(1.5, 0.7, 0.09, "#f4d06f", { x: 2.5, y: 1.15, z: -0.6 }));
  group.add(mergeParts(parts, { flat: true }));
  if (glow.length) group.add(mergeParts(glow, { glow: false }));
  return group;
}

function buildGatherGate(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];
  // 바닥
  parts.push(cyl(2.0, 2.0, 0.08, "#bcd49a", { y: 0.04 }, 12));
  // 울타리 기둥·가로대
  for (const x of [-1.8, 1.8]) {
    parts.push(cyl(0.16, 0.2, 1.9, "#a8835c", { x, y: 0.95 }, 7));
  }
  for (const y of [0.62, 1.28]) {
    parts.push(box(4.2, 0.12, 0.14, "#c09a6a", { y, z: 0.02 }));
  }
  // 넝쿨·잎
  for (const [x, y] of [[-1.8, 1.6], [-1.2, 1.95], [-0.2, 2.0], [0.9, 1.95], [1.8, 1.62]] as const) {
    parts.push(ball(0.24, "#5fae55", { x, y }, 7));
    parts.push(ball(0.14, "#7fd06a", { x: x + 0.18, y: y + 0.12 }, 6));
  }
  // 낚싯대 걸이
  parts.push(cyl(0.05, 0.05, 2.6, "#d8c39a", { x: 1.45, y: 1.4, rz: 0.16 }, 5));
  parts.push(cyl(0.05, 0.05, 0.5, "#bfa97f", { x: 1.68, y: 2.6, rz: 0.9 }, 5));
  // 열매 바구니
  parts.push(cyl(0.46, 0.38, 0.42, "#c08a52", { x: -2.5, y: 0.21, z: 0.7 }, 9));
  for (const [dx, dz] of [[-0.14, 0], [0.12, 0.08], [0, -0.14]] as const) {
    parts.push(ball(0.13, "#e05b74", { x: -2.5 + dx, y: 0.46, z: 0.7 + dz }, 6));
  }
  // 도끼 그루터기
  parts.push(cyl(0.34, 0.4, 0.4, "#8a5a34", { x: 2.3, y: 0.2, z: 0.9 }, 8));
  parts.push(box(0.06, 0.5, 0.06, "#a8835c", { x: 2.42, y: 0.6, z: 0.9, rz: -0.4 }));
  parts.push(box(0.24, 0.16, 0.06, "#cfd6e0", { x: 2.3, y: 0.82, z: 0.9, rz: -0.4 }));
  // 팻말
  parts.push(box(0.1, 1.2, 0.1, "#a8835c", { x: -2.5, y: 0.6, z: -0.6 }));
  parts.push(box(1.5, 0.7, 0.09, "#f2f6d8", { x: -2.5, y: 1.15, z: -0.6 }));
  // 물그릇(강가 느낌)
  glow.push(cyl(0.5, 0.5, 0.04, "#7fd0ea", { x: 0, y: 0.09, z: 1.5 }, 12));
  group.add(mergeParts(parts, { flat: true }));
  if (glow.length) group.add(mergeParts(glow, { glow: true }));
  return group;
}

/**
 * 🏰 v3.12.0 — 파티 던전 문 — 마을 길 **맨 끝 가운데**에 서는 큰 돌문.
 * 두꺼운 돌기둥·아치·쇠창살·보랏빛 횃불로 "여기서부터 던전"이 한눈에 보입니다.
 */
function buildDungeonGate(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];
  // 바닥 돌판
  parts.push(cyl(3.4, 3.4, 0.12, "#6a6188", { y: 0.06 }, 18));
  // 문 안쪽 어두운 벽 — 뚫린 입구
  parts.push(box(3.8, 4.2, 0.35, "#141020", { y: 2.1, z: -0.4 }));
  // 기둥 두 개 — 밝은 돌이라 숲 배경에서도 문이 보입니다
  for (const x of [-2.7, 2.7]) {
    parts.push(box(1.1, 4.4, 1.1, "#9a8cb8", { x, y: 2.2 }));
    parts.push(box(1.35, 0.4, 1.35, "#b3a6cf", { x, y: 0.2 }));
    parts.push(box(1.35, 0.36, 1.35, "#b3a6cf", { x, y: 4.42 }));
  }
  // 아치 들보
  parts.push(box(6.6, 0.7, 1.2, "#a294c0", { y: 4.95 }));
  parts.push(box(4.9, 0.4, 1.0, "#8b7dab", { y: 5.4 }));
  // 금빛 문장 — 해골 대신 왕관 모양
  parts.push(box(1.5, 0.22, 0.18, "#ffd166", { y: 5.62, z: 0.14 }));
  for (const x of [-0.55, 0, 0.55]) {
    parts.push(cone(0.16, 0.5, "#ffd166", { x, y: 5.95, z: 0.14 }));
  }
  // 문 안쪽 보랏빛 빛
  glow.push(box(3.4, 1.6, 0.06, "#7c4dff", { y: 0.85, z: -0.18 }));
  // 보랏빛 횃불 — 문 양옆에서 크게 타오릅니다
  for (const x of [-3.4, 3.4]) {
    parts.push(cyl(0.28, 0.22, 0.5, "#3a3150", { x, y: 1.85 }, 8));
    glow.push(part(new THREE.OctahedronGeometry(0.34), "#b388ff", { x, y: 2.35 }));
  }
  // 바닥 마법진
  glow.push(cyl(1.8, 1.8, 0.03, "#8b5cf6", { y: 0.13 }, 20));
  group.add(mergeParts(parts, { flat: true }));
  if (glow.length) group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildConstruction(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  // 흙바닥
  parts.push(cyl(1.9, 1.9, 0.1, "#c9a27a", { y: 0.05 }, 12));
  parts.push(ball(0.6, "#bf9668", { x: 0.8, y: 0.16, z: -0.4, sy: 0.4 }, 8));

  // 차단막 — 주황·흰 줄
  for (let i = 0; i < 8; i += 1) {
    parts.push(box(0.42, 0.34, 0.06, i % 2 === 0 ? "#ff8b3d" : "#ffffff", { x: -1.75 + i * 0.42, y: 0.86, z: 1.35 }));
  }
  for (const x of [-1.85, 1.85]) {
    parts.push(box(0.1, 1.1, 0.1, "#9a9daa", { x, y: 0.55, z: 1.35 }));
  }

  // 라바콘
  for (const [x, z] of [[-1.2, 0.4], [0.1, 0.9], [1.35, 0.3]] as const) {
    parts.push(cone(0.17, 0.5, "#ff7a45", { x, y: 0.25, z }, 8));
    parts.push(cyl(0.2, 0.22, 0.06, "#ffffff", { x, y: 0.06, z }, 8));
    parts.push(cyl(0.12, 0.13, 0.07, "#ffffff", { x, y: 0.32, z }, 8));
  }

  // 공사 중 팻말
  parts.push(box(0.1, 1.1, 0.1, "#a97c53", { x: -0.6, y: 0.55, z: 1.7 }));
  parts.push(box(0.1, 1.1, 0.1, "#a97c53", { x: 0.6, y: 0.55, z: 1.7 }));
  parts.push(box(1.35, 0.7, 0.08, "#f4d06f", { x: 0, y: 1.05, z: 1.7 }));
  for (let i = 0; i < 4; i += 1) {
    parts.push(box(0.28, 0.1, 0.1, "#3d3a44", { x: -0.45 + i * 0.3, y: 1.2, z: 1.72 }));
  }

  // 비계
  for (const x of [-1.2, 0.9]) {
    parts.push(box(0.08, 1.9, 0.08, "#b6bac6", { x, y: 0.95, z: -1.1 }));
  }
  parts.push(box(2.2, 0.08, 0.08, "#b6bac6", { x: -0.15, y: 1.85, z: -1.1 }));
  parts.push(box(2.2, 0.08, 0.08, "#b6bac6", { x: -0.15, y: 1.05, z: -1.1 }));

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/* ---- 기존 MBTI 테스트가 사는 건물들 ---- */

function buildMindLab(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  parts.push(box(3.3, 2.15, 2.1, "#fff6ea", { y: 1.08 }));
  parts.push(part(gableRoof(3.6, 2.4, 0.95), "#7fd6c0", { y: 2.15 }));
  parts.push(box(3.5, 0.14, 2.3, "#f2e6d2", { y: 0.07 }));

  // 둥근 창(현관 홀)
  parts.push(cyl(0.5, 0.5, 0.1, "#ffffff", { x: 0.05, y: 1.32, z: 1.06, rx: Math.PI / 2 }, 16));
  glow.push(cyl(0.42, 0.42, 0.08, "#d6f5ff", { x: 0.05, y: 1.32, z: 1.1, rx: Math.PI / 2 }, 16));

  // 문과 꽃 상자
  parts.push(box(0.62, 1.02, 0.12, "#8a6a52", { x: -1.0, y: 0.51, z: 1.06 }));
  parts.push(ball(0.045, "#ffd166", { x: -0.88, y: 0.55, z: 1.15 }, 6));
  parts.push(box(1.15, 0.2, 0.32, "#d9b18c", { x: 0.05, y: 0.82, z: 1.12 }));
  ["#ffb3c8", "#ffd166", "#c9b6ff"].forEach((color, index) => {
    parts.push(ball(0.09, color, { x: -0.28 + index * 0.3, y: 0.96, z: 1.14 }, 7));
  });

  // 지붕 위 하트 — 마음을 읽는 연구소
  parts.push(cyl(0.045, 0.05, 0.9, "#cfd4de", { x: 0.9, y: 2.9, z: -0.2 }, 6));
  parts.push(ball(0.17, "#ff9db4", { x: 0.79, y: 3.34, z: -0.2 }, 9));
  parts.push(ball(0.17, "#ff9db4", { x: 1.01, y: 3.34, z: -0.2 }, 9));
  parts.push(cone(0.3, 0.4, "#ff9db4", { x: 0.9, y: 3.09, z: -0.2, rz: Math.PI }, 7));

  // 안내 원판
  parts.push(cyl(0.26, 0.26, 0.06, "#ffffff", { x: -1.15, y: 1.62, z: 1.08, rx: Math.PI / 2 }, 14));
  parts.push(ball(0.09, "#7fd6c0", { x: -1.15, y: 1.62, z: 1.13 }, 8));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildDeepLab(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  parts.push(box(3.2, 2.35, 2.15, "#46527f", { y: 1.18 }));
  parts.push(box(3.35, 0.16, 2.3, "#5a679a", { y: 2.42 }));
  parts.push(part(new THREE.SphereGeometry(1.05, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2), "#6f7fbf", { y: 2.45, sx: 1.35, sy: 0.85 }));

  // 계단과 문
  for (let i = 0; i < 3; i += 1) {
    parts.push(box(1.35, 0.12, 0.28 + i * 0.28, "#7d87a8", { y: 0.06 + i * 0.1, z: 1.2 - i * 0.14 }));
  }
  parts.push(box(0.72, 1.2, 0.12, "#2f3a63", { x: 0.2, y: 0.72, z: 1.06 }));
  glow.push(box(0.5, 0.9, 0.06, "#bfe0ff", { x: 0.2, y: 0.74, z: 1.13 }));

  // 창문 — 밤에도 켜져 있는 연구실
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      glow.push(box(0.36, 0.3, 0.05, row === 0 ? "#cdeaff" : "#ffe9a8", { x: -1.05 + col * 0.52, y: 1.85 - row * 0.55, z: 1.08 }));
    }
  }

  // 안테나와 망원경
  parts.push(cyl(0.035, 0.045, 1.25, "#cfd4de", { x: 1.0, y: 3.3, z: -0.2 }, 6));
  glow.push(ball(0.1, "#9ff5e0", { x: 1.0, y: 3.96, z: -0.2 }, 8));
  parts.push(cyl(0.34, 0.4, 0.22, "#5a679a", { x: -1.1, y: 3.02, z: 0.4 }, 9));
  parts.push(cyl(0.11, 0.13, 0.92, "#cfd4de", { x: -1.1, y: 3.28, z: 0.72, rx: -0.9 }, 8));
  parts.push(cyl(0.16, 0.13, 0.16, "#9fa8c8", { x: -1.1, y: 3.62, z: 1.08, rx: -0.9 }, 8));
  glow.push(cyl(0.12, 0.12, 0.04, "#bfe0ff", { x: -1.1, y: 3.68, z: 1.12, rx: -0.9 }, 8));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

function buildAnimalPark(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  // 헛간
  parts.push(box(3.0, 1.9, 2.0, "#e0816d", { y: 0.95 }));
  parts.push(part(gableRoof(3.3, 2.35, 0.95), "#c25a4f", { y: 1.9 }));
  parts.push(box(1.1, 1.25, 0.1, "#fff4e2", { x: -0.1, y: 0.63, z: 1.02 }));
  parts.push(box(0.09, 1.2, 0.12, "#c25a4f", { x: -0.1, y: 0.63, z: 1.06, rz: 0.68 }));
  parts.push(box(0.09, 1.2, 0.12, "#c25a4f", { x: -0.1, y: 0.63, z: 1.06, rz: -0.68 }));
  parts.push(box(0.5, 0.4, 0.08, "#ffe9a8", { x: 1.0, y: 1.35, z: 1.03 }));
  parts.push(box(0.5, 0.4, 0.08, "#ffe9a8", { x: -1.15, y: 1.35, z: 1.03 }));

  // 울타리
  for (let i = 0; i <= 8; i += 1) {
    parts.push(box(0.08, 0.5, 0.08, "#f0dcc0", { x: -2.4 + i * 0.6, y: 0.25, z: 1.7 }));
  }
  parts.push(box(4.9, 0.08, 0.06, "#f7e7cf", { y: 0.4, z: 1.7 }));
  parts.push(box(4.9, 0.06, 0.06, "#f7e7cf", { y: 0.2, z: 1.7 }));

  // 미끄럼틀
  parts.push(box(0.56, 0.1, 1.5, "#8fd6c4", { x: 1.9, y: 0.82, z: 1.9, rx: 0.5 }));
  parts.push(box(0.08, 1.0, 0.08, "#ffffff", { x: 1.68, y: 0.5, z: 2.5 }));
  parts.push(box(0.08, 1.0, 0.08, "#ffffff", { x: 2.12, y: 0.5, z: 2.5 }));

  // 연못과 오리
  parts.push(part(new THREE.CircleGeometry(0.8, 14), "#9fd8f0", { x: -2.4, y: 0.03, z: 2.3, rx: -Math.PI / 2 }));
  parts.push(ball(0.12, "#ffd166", { x: -2.3, y: 0.16, z: 2.2 }, 8));
  parts.push(cone(0.05, 0.12, "#ff9f43", { x: -2.16, y: 0.16, z: 2.2, rz: -Math.PI / 2 }, 6));

  // 건초 더미
  parts.push(cyl(0.3, 0.3, 0.5, "#e9c96a", { x: -1.7, y: 0.3, z: 0.4, rz: Math.PI / 2 }, 9));

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

function buildMzClub(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  parts.push(box(2.9, 2.1, 2.1, "#ffe3f1", { y: 1.05 }));
  parts.push(box(2.55, 0.85, 1.85, "#d9ccff", { y: 2.5 }));
  parts.push(box(3.05, 0.14, 2.2, "#ffffff", { y: 2.05 }));
  parts.push(box(2.7, 0.12, 2.0, "#ffffff", { y: 2.95 }));

  // 네온 간판
  glow.push(box(2.0, 0.1, 0.08, "#ff7ac2", { y: 2.62, z: 0.94 }));
  glow.push(box(2.0, 0.1, 0.08, "#7ad8ff", { y: 2.44, z: 0.94 }));
  glow.push(box(0.1, 0.36, 0.08, "#ffe066", { x: -0.95, y: 2.53, z: 0.94 }));
  glow.push(box(0.1, 0.36, 0.08, "#ffe066", { x: 0.95, y: 2.53, z: 0.94 }));

  // 큰 창과 문
  glow.push(box(1.5, 1.05, 0.06, "#fff2fb", { x: -0.35, y: 1.3, z: 1.06 }));
  parts.push(box(1.62, 1.15, 0.05, "#ffffff", { x: -0.35, y: 1.3, z: 1.03 }));
  parts.push(box(0.6, 1.2, 0.12, "#c98ab0", { x: 1.1, y: 0.6, z: 1.06 }));

  // 줄무늬 차양
  for (let i = 0; i < 7; i += 1) {
    parts.push(box(0.24, 0.07, 0.56, i % 2 === 0 ? "#ff9dc0" : "#ffffff", { x: -0.78 + i * 0.26, y: 1.82, z: 1.18, rx: -0.34 }));
  }

  // 야외 테이블과 의자
  parts.push(cyl(0.38, 0.38, 0.08, "#f6e7cf", { x: -2.2, y: 0.62, z: 1.6 }, 12));
  parts.push(cyl(0.045, 0.06, 0.6, "#b0895f", { x: -2.2, y: 0.31, z: 1.6 }, 7));
  for (const side of [-1, 1] as const) {
    parts.push(box(0.32, 0.06, 0.32, "#8fd6c4", { x: -2.2 + side * 0.62, y: 0.34, z: 1.6 }));
    parts.push(box(0.06, 0.3, 0.32, "#8fd6c4", { x: -2.2 + side * 0.76, y: 0.18, z: 1.6 }));
  }
  parts.push(cyl(0.09, 0.07, 0.22, "#ffb3c8", { x: -2.34, y: 0.78, z: 1.58 }, 8));
  parts.push(cyl(0.09, 0.07, 0.22, "#9be0c9", { x: -2.06, y: 0.78, z: 1.62 }, 8));

  // 스케이트 램프
  parts.push(box(1.0, 0.1, 1.2, "#b7a6f5", { x: 2.1, y: 0.36, z: 1.9, rx: 0.42 }));
  parts.push(box(0.08, 0.5, 0.08, "#a08ff0", { x: 1.62, y: 0.25, z: 2.4 }));

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

/** 입구 안내판 — 누르면 동네 전체 목록이 열립니다. */
/**
 * 🏠 내 집 — 길 위에서 각자 돌아갈 집. 문 앞에 서면 내 방(마이홈)이 열립니다.
 * 따뜻한 불빛 창문·굴뚝 연기·우편함·화분·현관 매트로 "사는 집"처럼 보이게 했습니다.
 */
function buildHome(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];

  // 몸통 + 박공지붕
  parts.push(box(3.2, 2.4, 2.8, "#ffe9d2", { y: 1.2 }));
  parts.push(part(gableRoof(3.62, 3.18, 1.35), "#e98a7a", { y: 2.4 }));
  parts.push(box(3.4, 0.12, 3.0, "#f6d8bd", { y: 2.36 }));

  // 굴뚝 + 연기
  parts.push(box(0.42, 0.95, 0.42, "#c98f74", { x: 0.95, y: 3.05, z: -0.55 }));
  parts.push(box(0.5, 0.12, 0.5, "#b57a60", { x: 0.95, y: 3.55, z: -0.55 }));
  parts.push(ball(0.17, "#ffffff", { x: 0.95, y: 3.85, z: -0.55 }, 10));
  parts.push(ball(0.13, "#ffffff", { x: 1.1, y: 4.12, z: -0.62 }, 10));
  parts.push(ball(0.1, "#ffffff", { x: 0.86, y: 4.34, z: -0.5 }, 10));

  // 문 + 차양 + 현관 매트 + 계단
  parts.push(box(0.78, 1.3, 0.12, "#a9714b", { x: -0.05, y: 0.65, z: 1.42 }));
  parts.push(box(0.92, 0.1, 0.14, "#8a5a3c", { x: -0.05, y: 1.32, z: 1.43 }));
  parts.push(box(0.1, 0.1, 0.06, "#ffd166", { x: 0.26, y: 0.7, z: 1.49 }));
  parts.push(box(1.15, 0.12, 0.62, "#d98f7f", { x: -0.05, y: 1.62, z: 1.68, rx: -0.25 }));
  parts.push(box(1.05, 0.08, 0.5, "#cbb49a", { x: -0.05, y: 0.04, z: 1.62 }));
  parts.push(box(1.35, 0.1, 0.7, "#e7c9a8", { x: -0.05, y: 0.09, z: 1.9 }));

  // 불 켜진 창문 두 개 + 커튼
  for (const x of [-1.05, 1.02]) {
    parts.push(box(0.62, 0.62, 0.08, "#ffffff", { x, y: 1.55, z: 1.42 }));
    glow.push(box(0.5, 0.5, 0.09, "#ffe6a3", { x, y: 1.55, z: 1.43 }));
    parts.push(box(0.06, 0.5, 0.1, "#ffffff", { x, y: 1.55, z: 1.44 }));
    parts.push(box(0.5, 0.06, 0.1, "#ffffff", { x, y: 1.55, z: 1.44 }));
    parts.push(box(0.78, 0.1, 0.2, "#f6e2c8", { x, y: 1.18, z: 1.44 }));
  }

  // 문 위 별 현판
  parts.push(box(1.5, 0.34, 0.08, "#fff6e8", { x: -0.05, y: 2.02, z: 1.45 }));
  parts.push(box(1.56, 0.06, 0.1, "#d98f7f", { x: -0.05, y: 2.2, z: 1.45 }));
  for (let index = 0; index < 5; index += 1) {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / 5;
    parts.push(
      ball(0.055, "#ffcf5c", {
        x: -0.05 + Math.cos(angle) * 0.09,
        y: 2.02 + Math.sin(angle) * 0.09,
        z: 1.5,
      }, 6),
    );
  }

  // 우편함 · 화분 · 화단
  parts.push(box(0.1, 0.42, 0.1, "#8a6a52", { x: -1.45, y: 0.21, z: 1.55 }));
  parts.push(box(0.3, 0.24, 0.4, "#7fb6d9", { x: -1.45, y: 0.52, z: 1.55 }));
  parts.push(cyl(0.16, 0.12, 0.26, "#d98f6a", { x: 1.42, y: 0.13, z: 1.55 }, 8));
  parts.push(ball(0.19, "#7fbf8a", { x: 1.42, y: 0.36, z: 1.55 }, 8));
  parts.push(ball(0.07, "#ffb3c8", { x: 1.36, y: 0.46, z: 1.58 }, 6));
  for (let index = 0; index < 5; index += 1) {
    parts.push(
      ball(0.13, index % 2 === 0 ? "#8fd6c4" : "#a8d98a", {
        x: -1.5 + index * 0.16,
        y: 0.16,
        z: -1.5,
      }, 7),
    );
  }

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  return group;
}

export function buildSignpost(): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];

  for (const side of [-1, 1] as const) {
    parts.push(box(0.12, 2.25, 0.12, "#a97c53", { x: side * 0.78, y: 1.12, z: 0 }));
  }
  parts.push(box(1.92, 1.25, 0.12, "#f6e7cf", { y: 1.6, z: 0.04 }));
  parts.push(box(2.06, 0.12, 0.16, "#b98d63", { y: 2.26, z: 0.04 }));
  parts.push(box(2.06, 0.12, 0.16, "#b98d63", { y: 0.97, z: 0.04 }));
  parts.push(box(0.1, 1.3, 0.16, "#b98d63", { x: -0.99, y: 1.6, z: 0.04 }));
  parts.push(box(0.1, 1.3, 0.16, "#b98d63", { x: 0.99, y: 1.6, z: 0.04 }));

  // 작은 지붕
  parts.push(part(gableRoof(2.2, 0.5, 0.32), "#ef8a92", { y: 2.32, z: 0.02 }));

  // 안내판 위의 작은 마을 지도 — 길 하나에 색 점들
  parts.push(box(0.2, 0.95, 0.04, "#e4d3b6", { x: 0, y: 1.6, z: 0.11 }));
  const dots: [number, number, string][] = [
    [-0.45, 1.9, "#7fd6c0"],
    [0.45, 1.75, "#ff9dc0"],
    [-0.45, 1.45, "#ffd166"],
    [0.45, 1.3, "#8fa7f2"],
  ];
  for (const [x, y, color] of dots) {
    parts.push(box(0.34, 0.2, 0.04, color, { x, y, z: 0.11 }));
  }

  // 오른쪽을 가리키는 화살표
  parts.push(box(0.42, 0.1, 0.05, "#8f6a48", { x: 0.5, y: 1.05, z: 0.12 }));
  parts.push(cone(0.11, 0.2, "#8f6a48", { x: 0.76, y: 1.05, z: 0.12, rz: -Math.PI / 2 }, 4));

  group.add(mergeParts(parts, { flat: true }));
  return group;
}

/** 구역 하나를 만듭니다. (side 에 맞춰 길 쪽으로 돌려 세웁니다) */
export function buildPlace(
  id: string,
  side: "left" | "right",
): { group: THREE.Group; anchorY: number } {
  let group: THREE.Group;
  let anchorY = 3.6;
  switch (id) {
    case "sign":
      group = buildSignpost();
      anchorY = 3.1;
      group.rotation.y = 0;
      return { group, anchorY };
    case "light":
      group = buildMindLab();
      anchorY = 3.9;
      break;
    case "deep":
      group = buildDeepLab();
      anchorY = 4.4;
      break;
    case "kids":
      group = buildAnimalPark();
      anchorY = 3.9;
      break;
    case "mz":
      group = buildMzClub();
      anchorY = 3.5;
      break;
    case "color":
      group = buildColorTown();
      anchorY = 4.4;
      break;
    case "lounge":
      group = buildLounge();
      anchorY = 3.7;
      break;
    case "school":
      group = buildSchool();
      anchorY = 5.0;
      break;
    case "study":
      group = buildStudy();
      anchorY = 3.9;
      break;
    case "avatar":
      group = buildAvatarShop();
      anchorY = 3.3;
      break;
    case "hill":
      group = buildHill();
      anchorY = 3.4;
      break;
    case "home":
      group = buildHome();
      anchorY = 4.4;
      break;
    case "craft":
      group = buildWorkshop();
      anchorY = 3.4;
      break;
    case "arcade":
      group = buildArcade();
      anchorY = 3.6;
      break;
    case "shop":
      // 🛒 v3.7.0 — 강화소 자리에 마을 상점. 밝은 진열창이 있는 가게.
      group = buildArcade();
      anchorY = 3.6;
      break;
    case "hunt":
      group = buildHuntGate();
      anchorY = 3.4;
      break;
    case "gather":
      group = buildGatherGate();
      anchorY = 2.6;
      break;
    case "dungeon":
      group = buildDungeonGate();
      anchorY = 5.9;
      break;
    /* 옛 호수 낚시터 문 모양 — id `lake` 가 남아 있는 저장 데이터·검사용으로 남겨 둡니다. */
    case "lake":
      group = buildLake();
      anchorY = 3.1;
      break;
    default:
      group = buildConstruction();
      anchorY = 2.7;
      break;
  }
  /* 🏰 v3.12.0 — 길 끝 **가운데**에 서는 던전 문은 길을 정면으로 봅니다(옆 건물은 길 쪽으로 90°). */
  group.rotation.y = id === "dungeon" ? 0 : side === "right" ? -Math.PI / 2 : Math.PI / 2;
  return { group, anchorY };
}

/* ------------------------------------------------------------------ *
 * 6. 구름·자동차
 * ------------------------------------------------------------------ */

export interface BuiltCloud {
  group: THREE.Group;
  anchor: THREE.Object3D;
  update: (t: number) => void;
}

export function buildCloud(x: number, y: number, z: number, seed: number): BuiltCloud {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const random = makeRandom(seed);
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 0.85],
    [0.8, -0.1, 0.1, 0.62],
    [-0.8, -0.08, -0.05, 0.6],
    [0.2, 0.35, -0.1, 0.55],
  ];
  for (const [px, py, pz, r] of puffs) {
    parts.push(ball(r, "#ffffff", { x: px, y: py, z: pz, sy: 0.85 }, 9));
  }
  parts.push(ball(0.18, "#eaf4ff", { x: 1.25, y: -0.15, z: 0.05 }, 7));
  parts.push(ball(0.14, "#eaf4ff", { x: -1.25, y: -0.1, z: 0 }, 7));
  group.add(mergeParts(parts, { flat: true }));
  group.position.set(x, y, z);
  const anchor = new THREE.Object3D();
  anchor.position.set(0, 1.0, 0);
  group.add(anchor);
  const phase = random() * Math.PI * 2;
  const baseY = y;
  return {
    group,
    anchor,
    update: (t) => {
      group.position.y = baseY + Math.sin(t * 0.6 + phase) * 0.22;
      group.rotation.y = Math.sin(t * 0.2 + phase) * 0.08;
    },
  };
}

export type CarKind = "sedan" | "bus" | "truck";

export function buildCar(kind: CarKind): THREE.Group {
  const group = new THREE.Group();
  const parts: Part[] = [];
  const glow: Part[] = [];
  const wheels: [number, number][] = [
    [-0.95, 0.28],
    [0.95, 0.28],
    [-0.95, -0.28],
    [0.95, -0.28],
  ];

  if (kind === "sedan") {
    parts.push(box(2.5, 0.42, 1.2, "#f7a0b8", { y: 0.52 }));
    parts.push(box(1.35, 0.42, 1.08, "#ffc0d1", { y: 0.86, z: -0.02 }));
    glow.push(box(0.42, 0.3, 0.98, "#eaf5ff", { x: 0.35, y: 0.88, z: 0 }));
    glow.push(box(0.06, 0.16, 0.16, "#ffe9a8", { x: 1.26, y: 0.55, z: 0.4 }));
    glow.push(box(0.06, 0.16, 0.16, "#ffe9a8", { x: 1.26, y: 0.55, z: -0.4 }));
  } else if (kind === "bus") {
    parts.push(box(3.4, 0.95, 1.35, "#ffd166", { y: 0.85 }));
    parts.push(box(3.44, 0.18, 1.37, "#ffe3a1", { y: 1.28 }));
    for (let i = 0; i < 4; i += 1) {
      glow.push(box(0.52, 0.36, 0.06, "#eaf5ff", { x: -1.1 + i * 0.72, y: 0.98, z: 0.7 }));
    }
    parts.push(box(0.28, 0.62, 1.3, "#f3c14f", { x: 1.72, y: 0.8 }));
    glow.push(box(0.08, 0.2, 0.2, "#ffe9a8", { x: 1.86, y: 0.6, z: 0.42 }));
  } else {
    parts.push(box(1.9, 0.5, 1.25, "#8ed8bd", { y: 0.6, z: -0.25 }));
    parts.push(box(1.75, 0.62, 1.2, "#a9e5cf", { y: 0.98, z: -0.25 }));
    parts.push(box(0.95, 0.75, 1.15, "#78c9ac", { x: 1.4, y: 0.68 }));
    glow.push(box(0.36, 0.3, 0.9, "#eaf5ff", { x: 1.42, y: 0.86, z: 0 }));
    glow.push(box(0.06, 0.16, 0.16, "#ffe9a8", { x: 1.9, y: 0.55, z: 0.4 }));
  }

  for (const [x, z] of wheels) {
    parts.push(cyl(0.26, 0.26, 0.16, "#4f4a63", { x, y: 0.26, z, rx: Math.PI / 2 }, 10));
    parts.push(cyl(0.1, 0.1, 0.18, "#d9d6e6", { x, y: 0.26, z, rx: Math.PI / 2 }, 8));
  }

  group.add(mergeParts(parts, { flat: true }));
  group.add(mergeParts(glow, { glow: true }));
  const shadow = blobShadow(1.5, 0.75);
  shadow.position.set(0, 0.15, 0);
  group.add(shadow);
  return group;
}

/* ------------------------------------------------------------------ *
 * 7. 내 캐릭터 — 저장한 아바타(머리·옷·색)를 3D 로 옮깁니다
 * ------------------------------------------------------------------ */

export interface Figure {
  root: THREE.Group;
  body: THREE.Group;
  legs: [THREE.Group, THREE.Group];
  arms: [THREE.Group, THREE.Group];
  headTop: THREE.Object3D;
  star: THREE.Mesh | null;
  /** 펴면 머리 위를 덮는 3D 우산 — 비가 올 때 켜고, 갤 때 접습니다 */
  umbrella: THREE.Group;
}

/** 우산 색 — 캐릭터마다 노랑·파랑·분홍·민트·보라로 다르게 */
export const UMBRELLA_COLORS = ["#ffd166", "#6fbcf0", "#ff9ec4", "#7fd8c0", "#b7a6f5", "#ffb27a"] as const;

/** 아바타가 고른 옷·머리 색에서 우산 색을 정합니다(같은 아바타는 늘 같은 우산). */
export function umbrellaColorFor(parts: AvatarParts): string {
  const seed = `${parts.outfitColor}|${parts.outfit}|${parts.hairColor}`;
  let sum = 0;
  for (let index = 0; index < seed.length; index += 1) sum += seed.charCodeAt(index);
  return UMBRELLA_COLORS[sum % UMBRELLA_COLORS.length];
}

/**
 * 🌂 귀여운 3D 우산 — 지붕 돔(8쪽 천) + 살대 + 꼬부라진 손잡이.
 *
 * - 사람 인형(키 1.5칸)의 손 높이(0.62)에서 머리 위(2.1)까지 올라갑니다.
 * - `clear: true` 면 비닐 우산처럼 비치는 투명 우산이 됩니다.
 * - 인형의 `body` 에 붙여 두고 날씨에 따라 `visible` 만 바꿉니다.
 */
export function makeUmbrella(
  color: string,
  opts: { clear?: boolean; scale?: number } = {},
): THREE.Group {
  const clear = opts.clear === true;
  const scale = opts.scale ?? 1;
  const group = new THREE.Group();

  const R = 0.56;
  const canopyY = 1.84;
  const alternate = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.42).getStyle();
  const parts: Part[] = [];
  // 8쪽으로 나눈 둥근 지붕 — 두 색을 번갈아 부드러운 줄무늬를 냅니다.
  for (let panel = 0; panel < 8; panel += 1) {
    parts.push(
      part(
        new THREE.SphereGeometry(R, 6, 4, (panel * Math.PI) / 4, Math.PI / 4, 0, Math.PI * 0.47),
        panel % 2 === 0 ? color : alternate,
        { y: canopyY, sy: 0.62 },
      ),
    );
  }
  // 지붕 가장자리 테두리
  parts.push(
    part(new THREE.TorusGeometry(R * 0.995, 0.018, 5, 24), "#fffdf7", {
      y: canopyY + 0.015,
      rx: Math.PI / 2,
    }),
  );
  const canopy = mergeParts(parts, { flat: true });
  if (clear) {
    const material = canopy.material as THREE.MeshLambertMaterial;
    material.transparent = true;
    material.opacity = 0.42;
    material.depthWrite = false;
    material.side = THREE.DoubleSide;
  }
  canopy.renderOrder = clear ? 2 : 0;
  group.add(canopy);

  // 꼭대기 꼭지 — 공 하나와 짧은 대
  const tipStick = mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 6), "#8f7a63");
  tipStick.position.y = canopyY + R * 0.62 + 0.05;
  group.add(tipStick);
  const tipBall = mesh(new THREE.SphereGeometry(0.032, 8, 6), clear ? "#f4fbff" : color);
  tipBall.position.y = canopyY + R * 0.62 + 0.14;
  group.add(tipBall);

  // 살대 — 손 높이에서 지붕까지
  const poleTop = canopyY - 0.02;
  const poleBottom = 0.66;
  const pole = mesh(new THREE.CylinderGeometry(0.016, 0.016, poleTop - poleBottom, 8), "#9a8468");
  pole.position.y = (poleTop + poleBottom) / 2;
  group.add(pole);

  // 꼬부라진 손잡이 (J 자)
  const hook = mesh(new THREE.TorusGeometry(0.075, 0.019, 6, 12, Math.PI), "#7c5a44");
  hook.position.set(0, poleBottom - 0.02, 0);
  hook.rotation.z = Math.PI;
  group.add(hook);
  const grip = mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.09, 8), "#7c5a44");
  grip.position.set(0, poleBottom + 0.04, 0);
  group.add(grip);

  // 지붕을 살짝 머리 쪽으로 기울여 쓴 것처럼
  canopy.position.x = -0.07;
  group.rotation.z = -0.06;
  if (scale !== 1) group.scale.setScalar(scale);
  return group;
}

const AVATAR_COLORS: Record<string, Record<string, string>> = {
  skin: { light: "#ffe6d8", peach: "#ffd6bf", tan: "#d9a06f", deep: "#8f5a3c" },
  hairColor: {
    black: "#2e2836",
    brown: "#6b4a35",
    caramel: "#b07a48",
    ash: "#8f7f76",
    pink: "#e98fb6",
    mint: "#7ec9bb",
    silver: "#cfd3dd",
    violet: "#a98cdd",
  },
  outfitColor: {
    navy: "#2f3d66",
    cream: "#f6efdf",
    mint: "#8fd6c4",
    pink: "#ffb3c8",
    lavender: "#b7a6f5",
    sky: "#8fc7ee",
    red: "#e05a5e",
    butter: "#ffe28e",
    rose: "#f47e9d",
    black: "#3a3644",
  },
};

function colorOf(slot: "skin" | "hairColor" | "outfitColor", id: string, fallback: string): string {
  return AVATAR_COLORS[slot]?.[id] ?? fallback;
}

function mesh(geo: THREE.BufferGeometry, color: string, flat = false): THREE.Mesh {
  return new THREE.Mesh(geo, lambert(color, flat));
}

/** 팔·다리 — 캡슐 하나. 관절(그룹)을 돌리면 자연스럽게 흔들립니다. */
function addLimb(
  parent: THREE.Object3D,
  color: string,
  radius: number,
  length: number,
  offsetY: number,
): THREE.Mesh {
  const limb = mesh(new THREE.CapsuleGeometry(radius, length, 4, 8), color);
  limb.position.y = offsetY;
  parent.add(limb);
  return limb;
}

const EYE_INK = "#3b3450";
const MOUTH_PINK = "#cf6a74";

/** 치마(여자)로 그리는 옷 — 나머지는 바지 */
function skirtOutfit(parts: AvatarParts): boolean {
  if (parts.gender === "boy") return false;
  return (
    parts.outfit === "dress" ||
    parts.outfit === "sailor" ||
    parts.outfit === "hanbok" ||
    parts.outfit === "princess" ||
    parts.outfit === "idol" ||
    parts.outfit === "magical"
  );
}

/** 팔에 옷소매가 길게 덮이는 옷 */
function longSleeve(outfit: string): boolean {
  return (
    outfit === "hoodie" ||
    outfit === "gym" ||
    outfit === "coat" ||
    outfit === "cardigan" ||
    outfit === "denim" ||
    outfit === "overalls" ||
    outfit === "idol" ||
    outfit === "magical"
  );
}

/**
 * 내 캐릭터 — 아바타 꾸미기에서 고른 **성별·머리·옷·색·소품**을 그대로 입힌 3D 인형.
 *
 * 2026-12-10: "아바타가 못생겼다 · 남자를 구분해 달라"는 피드백으로 다시 만들었습니다.
 * - 머리가 몸의 절반쯤 되는 **아기자기한 비율**(전체 1.5칸)로 줄여 넓은 길이 더 시원하게 보입니다.
 * - 큰 눈(흰자·홍채·반짝임)·볼터치·미소를 넣어 얼굴을 귀엽게.
 * - 머리 6종·옷 6종·소품 6종을 **빠짐없이** 3D 로 옮깁니다(예전에는 짧은 머리·체육복·
 *   안경이 빠져 있었습니다).
 * - 성별에 따라 어깨 폭·속눈썹, 그리고 교복·한복의 치마/바지가 달라집니다.
 */
export function buildAvatarFigure(parts: AvatarParts, star: boolean): Figure {
  const skin = colorOf("skin", parts.skin, "#ffd6bf");
  const hair = colorOf("hairColor", parts.hairColor, "#6b4a35");
  const outfit = colorOf("outfitColor", parts.outfitColor, "#2f3d66");
  const girl = parts.gender !== "boy";
  // 🛒 v3.7.0 — 상점 옷은 기존 후드·코트 모양으로(색은 그대로).
  const outfitId = parts.outfit === "varsity" ? "hoodie" : parts.outfit === "suit" ? "coat" : parts.outfit;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(blobShadow(0.42, 0.85));

  /* ---------------- 다리 ---------------- */
  const hipY = 0.62;
  const legA = new THREE.Group();
  const legB = new THREE.Group();
  legA.position.set(-0.095, hipY, 0);
  legB.position.set(0.095, hipY, 0);
  const trouserColor =
    outfitId === "gym"
      ? "#4a4f6b"
      : outfitId === "coat"
        ? "#3a3644"
        : outfitId === "denim" || outfitId === "overalls"
          ? "#4a6187"
          : outfitId === "hoodie"
            ? "#4b5b7a"
            : "#4a4f6b";
  const legColor = skirtOutfit(parts) ? skin : trouserColor;
  for (const [index, leg] of [legA, legB].entries()) {
    addLimb(leg, legColor, 0.075, 0.3, -0.24);
    // 긴 바지는 무릎 아래까지 덮어 줍니다
    if (!skirtOutfit(parts) && outfitId !== "gym") {
      const pants = mesh(new THREE.CapsuleGeometry(0.082, 0.26, 4, 8), trouserColor);
      pants.position.set(0, -0.16, 0);
      leg.add(pants);
    }
    if (outfitId === "gym") {
      const stripe = mesh(new THREE.BoxGeometry(0.016, 0.2, 0.016), "#ffffff");
      stripe.position.set(index === 0 ? 0.065 : -0.065, -0.2, 0.05);
      leg.add(stripe);
    }
    const shoe = mesh(new THREE.BoxGeometry(0.15, 0.095, 0.23), "#4a4460");
    shoe.position.set(0, -0.545, 0.035);
    leg.add(shoe);
    const sole = mesh(new THREE.BoxGeometry(0.155, 0.026, 0.235), "#cfd2da");
    sole.position.set(0, -0.585, 0.035);
    leg.add(sole);
  }
  body.add(legA, legB);

  /* ---------------- 몸통 ---------------- */
  const shoulder = girl ? 0.255 : 0.285;
  const torso = mesh(new THREE.CapsuleGeometry(girl ? 0.2 : 0.22, 0.2, 5, 12), outfit);
  torso.position.y = 0.82;
  torso.scale.set(1, 1, 0.86);
  body.add(torso);
  // 목
  const neck = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.1, 8), skin);
  neck.position.y = 1.04;
  body.add(neck);

  /* ---------------- 팔 ---------------- */
  const armA = new THREE.Group();
  const armB = new THREE.Group();
  armA.position.set(-shoulder, 0.97, -0.01);
  armB.position.set(shoulder, 0.97, -0.01);
  const sleeve = longSleeve(outfitId) ? outfit : skin;
  const puffSleeve = girl && (outfitId === "sailor" || outfitId === "dress");
  for (const arm of [armA, armB]) {
    if (puffSleeve) {
      const puff = mesh(new THREE.SphereGeometry(0.082, 10, 8), "#fbf8ef");
      puff.position.y = -0.035;
      puff.scale.set(1, 0.9, 1);
      arm.add(puff);
    }
    addLimb(arm, sleeve, 0.064, 0.17, -0.18);
    if (longSleeve(outfitId)) {
      // 손목부터 손만 살색
      const cuff = mesh(new THREE.SphereGeometry(0.062, 8, 6), skin);
      cuff.position.y = -0.28;
      arm.add(cuff);
    }
    const hand = mesh(new THREE.SphereGeometry(0.068, 8, 6), skin);
    hand.position.y = -0.345;
    hand.scale.set(1, 0.95, 1);
    arm.add(hand);
  }
  body.add(armA, armB);

  /* ---------------- 옷 모양 ---------------- */
  if (outfitId === "dress" && girl) {
    const skirt = mesh(new THREE.ConeGeometry(0.36, 0.42, 14), outfit);
    skirt.position.y = 0.6;
    body.add(skirt);
    const trim = mesh(new THREE.TorusGeometry(0.34, 0.022, 5, 16), "#fffdf7");
    trim.position.y = 0.4;
    trim.rotation.x = Math.PI / 2;
    body.add(trim);
    for (const [x, y] of [[-0.1, 0.5], [0.12, 0.55], [0.02, 0.65]] as const) {
      const dot = mesh(new THREE.SphereGeometry(0.022, 6, 5), "#fffdf7");
      dot.position.set(x, y, 0.28 - Math.abs(x) * 0.3);
      body.add(dot);
    }
    const bow = mesh(new THREE.SphereGeometry(0.05, 8, 6), "#fffdf7");
    bow.position.set(0, 0.94, 0.18);
    body.add(bow);
  } else if (outfitId === "sailor") {
    const collar = mesh(new THREE.BoxGeometry(0.4, 0.11, 0.26), "#fbf8ef");
    collar.position.set(0, 0.94, 0.02);
    body.add(collar);
    const flapL = mesh(new THREE.BoxGeometry(0.15, 0.12, 0.04), "#fbf8ef");
    flapL.position.set(-0.12, 0.88, 0.18);
    flapL.rotation.z = 0.4;
    body.add(flapL);
    const flapR = flapL.clone();
    flapR.position.x = 0.12;
    flapR.rotation.z = -0.4;
    body.add(flapR);
    const tie = mesh(new THREE.ConeGeometry(0.055, 0.11, 4), "#e05a5e");
    tie.position.set(0, 0.86, 0.21);
    tie.rotation.x = Math.PI;
    body.add(tie);
    if (skirtOutfit(parts)) {
      const skirt = mesh(new THREE.ConeGeometry(0.33, 0.32, 14), outfit);
      skirt.position.y = 0.56;
      body.add(skirt);
      const hem = mesh(new THREE.TorusGeometry(0.325, 0.016, 5, 18), "#eef1f6");
      hem.position.y = 0.43;
      hem.rotation.x = Math.PI / 2;
      body.add(hem);
      for (let i = 0; i < 6; i += 1) {
        const pleat = mesh(new THREE.BoxGeometry(0.018, 0.2, 0.018), "#ffffff");
        const angle = (i / 6) * Math.PI * 2;
        pleat.position.set(Math.sin(angle) * 0.255, 0.53, Math.cos(angle) * 0.255);
        pleat.rotation.y = angle;
        pleat.material = lambert(outfit === "#f6efdf" ? "#e6ddc8" : "#ffffff");
        body.add(pleat);
      }
    }
  } else if (outfitId === "hoodie") {
    const hood = mesh(new THREE.SphereGeometry(0.19, 12, 9), outfit);
    hood.position.set(0, 0.98, -0.12);
    hood.scale.set(1.05, 0.85, 0.8);
    body.add(hood);
    const pocket = mesh(new THREE.BoxGeometry(0.24, 0.11, 0.05), outfit);
    pocket.position.set(0, 0.72, 0.17);
    body.add(pocket);
    for (const side of [-1, 1] as const) {
      const string = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), "#ffffff");
      string.position.set(side * 0.04, 0.86, 0.18);
      body.add(string);
    }
  } else if (outfitId === "gym") {
    const stripe = mesh(new THREE.BoxGeometry(0.42, 0.035, 0.34), "#ffffff");
    stripe.position.y = 0.88;
    body.add(stripe);
    const zip = mesh(new THREE.BoxGeometry(0.016, 0.24, 0.02), "#ffffff");
    zip.position.set(0, 0.82, 0.2);
    body.add(zip);
  } else if (outfitId === "coat") {
    const skirt = mesh(new THREE.CylinderGeometry(0.22, 0.29, 0.36, 12), outfit);
    skirt.position.y = 0.58;
    body.add(skirt);
    const collar = mesh(new THREE.BoxGeometry(0.34, 0.12, 0.14), outfit);
    collar.position.set(0, 0.95, 0.08);
    body.add(collar);
    const belt = mesh(new THREE.BoxGeometry(0.4, 0.05, 0.32), "#3a3644");
    belt.position.y = 0.72;
    body.add(belt);
    for (const [x, y] of [[0.07, 0.87], [0.07, 0.79]] as const) {
      const button = mesh(new THREE.SphereGeometry(0.018, 6, 5), "#ffe9a8");
      button.position.set(x, y, 0.19);
      body.add(button);
    }
  } else if (outfitId === "cardigan") {
    // 프레피 가디건 — 흰 셔츠 + 리본 타이 + 앞여밈 단추
    const shirt = mesh(new THREE.CapsuleGeometry(0.19, 0.2, 5, 12), "#fdfbf4");
    shirt.position.y = 0.84;
    shirt.scale.set(1, 1, 0.86);
    body.add(shirt);
    const tie = mesh(new THREE.BoxGeometry(0.05, 0.11, 0.02), "#c0453f");
    tie.position.set(0, 0.9, 0.19);
    tie.rotation.z = Math.PI;
    body.add(tie);
    for (const side of [-1, 1] as const) {
      const panel = mesh(new THREE.BoxGeometry(0.13, 0.3, 0.18), outfit);
      panel.position.set(side * 0.11, 0.84, 0.06);
      panel.rotation.z = side * 0.06;
      body.add(panel);
    }
    for (const y of [0.92, 0.84, 0.76]) {
      const button = mesh(new THREE.SphereGeometry(0.017, 6, 5), "#ffce4f");
      button.position.set(0.09, y, 0.17);
      body.add(button);
    }
    if (skirtOutfit(parts)) {
      const skirt = mesh(new THREE.ConeGeometry(0.35, 0.34, 16), outfit);
      skirt.position.y = 0.56;
      body.add(skirt);
      for (let i = 0; i < 8; i += 1) {
        const pleat = mesh(new THREE.BoxGeometry(0.016, 0.2, 0.016), "#ffffff");
        const angle = (i / 8) * Math.PI * 2;
        pleat.position.set(Math.sin(angle) * 0.27, 0.53, Math.cos(angle) * 0.27);
        pleat.rotation.y = angle;
        body.add(pleat);
      }
    }
  } else if (outfitId === "denim") {
    // 데님 자켓 — 흰 티 + 깃 · 주머니 · 금속 단추 · 스티치
    const tee = mesh(new THREE.CapsuleGeometry(0.185, 0.19, 5, 12), "#fdfbf4");
    tee.position.y = 0.84;
    tee.scale.set(1, 1, 0.86);
    body.add(tee);
    for (const side of [-1, 1] as const) {
      const panel = mesh(new THREE.BoxGeometry(0.15, 0.32, 0.2), outfit);
      panel.position.set(side * 0.12, 0.84, 0.04);
      body.add(panel);
      const pocket = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.02), "#5a74a0");
      pocket.position.set(side * 0.12, 0.86, 0.17);
      body.add(pocket);
    }
    const collar = mesh(new THREE.BoxGeometry(0.32, 0.06, 0.16), "#3f5680");
    collar.position.set(0, 0.99, 0.06);
    body.add(collar);
    for (const y of [0.92, 0.82, 0.72]) {
      const rivet = mesh(new THREE.SphereGeometry(0.014, 6, 5), "#d9b355");
      rivet.position.set(0, y, 0.19);
      body.add(rivet);
    }
  } else if (outfitId === "overalls") {
    // 멜빵 — 셔츠 위 앞판 · 어깨 끈 · 금속 버클
    const shirt = mesh(new THREE.CapsuleGeometry(0.19, 0.2, 5, 12), "#fdf7ee");
    shirt.position.y = 0.86;
    shirt.scale.set(1, 1, 0.86);
    body.add(shirt);
    const bib = mesh(new THREE.BoxGeometry(0.26, 0.2, 0.2), outfit);
    bib.position.set(0, 0.78, 0.08);
    body.add(bib);
    for (const side of [-1, 1] as const) {
      const strap = mesh(new THREE.BoxGeometry(0.045, 0.24, 0.05), "#3f5680");
      strap.position.set(side * 0.1, 0.94, 0.12);
      strap.rotation.z = side * 0.06;
      body.add(strap);
      const buckle = mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), "#ffce4f");
      buckle.position.set(side * 0.1, 0.87, 0.19);
      body.add(buckle);
    }
    const pocket = mesh(new THREE.BoxGeometry(0.1, 0.07, 0.02), "#5a74a0");
    pocket.position.set(0, 0.76, 0.19);
    body.add(pocket);
  } else if (outfitId === "princess") {
    // 공주 드레스 — 세 겹 종 모양 스커트 + 진주 + 오프숄더 퍼프
    const skirt = mesh(new THREE.ConeGeometry(0.46, 0.44, 20), outfit);
    skirt.position.y = 0.58;
    skirt.scale.set(1, 1, 0.92);
    body.add(skirt);
    for (const [radius, y] of [[0.42, 0.44], [0.34, 0.58], [0.26, 0.72]] as const) {
      const tier = mesh(new THREE.TorusGeometry(radius, 0.026, 6, 20), "#fffdf7");
      tier.position.y = y;
      tier.rotation.x = Math.PI / 2;
      body.add(tier);
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const pearl = mesh(new THREE.SphereGeometry(0.02, 6, 5), "#fffdf7");
        pearl.position.set(Math.sin(angle) * radius, y + 0.015, Math.cos(angle) * radius * 0.92);
        body.add(pearl);
      }
    }
    const bodice = mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.22, 14), "#ffdbe6");
    bodice.position.y = 0.92;
    body.add(bodice);
    for (const side of [-1, 1] as const) {
      const puff = mesh(new THREE.SphereGeometry(0.11, 12, 9), "#ffe6ee");
      puff.position.set(side * 0.235, 0.98, 0.02);
      puff.scale.set(1, 0.9, 1);
      body.add(puff);
      const pearl = mesh(new THREE.SphereGeometry(0.018, 6, 5), "#fffdf7");
      pearl.position.set(side * 0.3, 1.03, 0.04);
      body.add(pearl);
    }
    const bow = mesh(new THREE.SphereGeometry(0.05, 8, 6), "#ff9fbe");
    bow.position.set(0, 0.81, 0.19);
    body.add(bow);
    const gem = mesh(new THREE.OctahedronGeometry(0.05), "#8fe0ff");
    gem.position.set(0, 0.9, 0.2);
    body.add(gem);
  } else if (outfitId === "idol") {
    // 아이돌 무대 의상 — 크롭 재킷 + 주름 미니스커트 + 별 장식 + 무대 부츠
    const top = mesh(new THREE.CylinderGeometry(0.185, 0.19, 0.16, 14), "#fdfbff");
    top.position.y = 0.95;
    body.add(top);
    for (const side of [-1, 1] as const) {
      const jacket = mesh(new THREE.BoxGeometry(0.12, 0.2, 0.18), outfit);
      jacket.position.set(side * 0.13, 0.94, 0.05);
      body.add(jacket);
    }
    const skirt = mesh(new THREE.ConeGeometry(0.32, 0.2, 18), outfit);
    skirt.position.y = 0.72;
    body.add(skirt);
    for (let i = 0; i < 10; i += 1) {
      const pleat = mesh(new THREE.BoxGeometry(0.012, 0.16, 0.012), "#ffffff");
      const angle = (i / 10) * Math.PI * 2;
      pleat.position.set(Math.sin(angle) * 0.25, 0.7, Math.cos(angle) * 0.25);
      pleat.rotation.y = angle;
      body.add(pleat);
    }
    const chain = mesh(new THREE.TorusGeometry(0.2, 0.012, 5, 18), "#ffd166");
    chain.position.y = 0.8;
    chain.rotation.x = Math.PI / 2;
    body.add(chain);
    for (const side of [-1, 1] as const) {
      const star = mesh(new THREE.OctahedronGeometry(0.035), "#ffd166");
      star.position.set(side * 0.3, 1.05, 0.09);
      body.add(star);
      const boot = mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.2, 10), "#f8f6ef");
      boot.position.set(side * 0.1, 0.2, 0.01);
      body.add(boot);
    }
    const chain2 = mesh(new THREE.TorusGeometry(0.135, 0.01, 5, 14, Math.PI), "#ffd166");
    chain2.position.set(0, 1.0, 0.14);
    body.add(chain2);
  } else if (outfitId === "magical") {
    // 별빛 마법소녀 — 세일러 상체 + 큰 리본 + 층 스커트 + 별 브로치
    for (const [radius, y, color] of [
      [0.4, 0.5, outfit],
      [0.33, 0.62, "#ffffff"],
      [0.27, 0.74, outfit],
    ] as const) {
      const tier = mesh(new THREE.ConeGeometry(radius, 0.16, 18), color);
      tier.position.y = y;
      tier.scale.set(1, 1, 0.94);
      body.add(tier);
    }
    const bodice = mesh(new THREE.CylinderGeometry(0.185, 0.2, 0.2, 14), "#fdfbff");
    bodice.position.y = 0.9;
    body.add(bodice);
    const collar = mesh(new THREE.BoxGeometry(0.34, 0.09, 0.2), outfit);
    collar.position.set(0, 1.0, 0.03);
    body.add(collar);
    for (const side of [-1, 1] as const) {
      const wing = mesh(new THREE.ConeGeometry(0.09, 0.13, 5), "#ff9ab8");
      wing.position.set(side * 0.055, 0.92, 0.19);
      wing.rotation.z = side * Math.PI * 0.5;
      body.add(wing);
    }
    const brooch = mesh(new THREE.OctahedronGeometry(0.035), "#ffd166");
    brooch.position.set(0, 1.0, 0.2);
    body.add(brooch);
    for (const side of [-1, 1] as const) {
      const cuff = mesh(new THREE.TorusGeometry(0.062, 0.02, 5, 12), "#fffdf7");
      cuff.position.set(side * 0.285, 0.74, 0.02);
      cuff.rotation.y = Math.PI / 2;
      body.add(cuff);
      const boot = mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.18, 10), "#ffd166");
      boot.position.set(side * 0.1, 0.21, 0.01);
      body.add(boot);
    }
  } else if (outfitId === "hanbok") {
    const jeogori = mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.22, 12), "#fff1f5");
    jeogori.position.y = 0.9;
    body.add(jeogori);
    const collar = mesh(new THREE.BoxGeometry(0.32, 0.07, 0.16), "#ffffff");
    collar.position.set(0, 0.96, 0.06);
    body.add(collar);
    const goreum = mesh(new THREE.BoxGeometry(0.03, 0.22, 0.02), "#e05a8a");
    goreum.position.set(0.06, 0.82, 0.2);
    body.add(goreum);
    if (skirtOutfit(parts)) {
      const chima = mesh(new THREE.ConeGeometry(0.4, 0.5, 16), outfit);
      chima.position.y = 0.56;
      body.add(chima);
      const hem = mesh(new THREE.TorusGeometry(0.38, 0.028, 5, 18), "#fff1f5");
      hem.position.y = 0.32;
      hem.rotation.x = Math.PI / 2;
      body.add(hem);
    } else {
      const baji = mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.36, 12), outfit);
      baji.position.y = 0.56;
      body.add(baji);
    }
  }

  /* ---------------- 머리 ---------------- */
  const head = new THREE.Group();
  head.position.y = 1.24;
  body.add(head);

  const skull = mesh(new THREE.SphereGeometry(0.3, 18, 14), skin);
  skull.scale.set(girl ? 1 : 1.03, 1.02, 1);
  head.add(skull);

  // 귀
  for (const side of [-1, 1] as const) {
    const ear = mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    ear.position.set(side * 0.292, -0.01, 0.01);
    ear.scale.set(0.7, 1, 0.9);
    head.add(ear);
  }

  /* ---------------- 얼굴 (초롱초롱) ---------------- */
  for (const side of [-1, 1] as const) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.092, 0.028, 0.258);

    const sclera = mesh(new THREE.SphereGeometry(0.074, 12, 10), "#ffffff");
    sclera.scale.set(girl ? 0.92 : 0.88, girl ? 1.0 : 0.9, 0.38);
    eye.add(sclera);

    const iris = mesh(new THREE.SphereGeometry(0.055, 12, 10), EYE_INK);
    iris.position.set(0, -0.004, 0.022);
    iris.scale.set(girl ? 0.95 : 0.9, girl ? 1.0 : 0.92, 0.45);
    eye.add(iris);

    const shine = mesh(new THREE.SphereGeometry(girl ? 0.024 : 0.018, 8, 6), "#ffffff");
    shine.position.set(side * -0.018, girl ? 0.024 : 0.018, 0.05);
    eye.add(shine);
    if (girl) {
      const shine2 = mesh(new THREE.SphereGeometry(0.012, 6, 5), "#ffffff");
      shine2.position.set(side * 0.022, -0.024, 0.048);
      eye.add(shine2);

      // 속눈썹은 여자만 — 남자는 깔끔하고 씩씩한 눈매
      const lash = mesh(new THREE.BoxGeometry(0.17, 0.014, 0.02), EYE_INK);
      lash.position.set(side * 0.004, 0.088, 0.008);
      lash.rotation.z = side * -0.16;
      eye.add(lash);
    } else {
      // 남자는 눈꺼풀 선을 하나 그어 또렷한 눈매를 만듭니다.
      const lid = mesh(new THREE.BoxGeometry(0.15, 0.016, 0.02), EYE_INK);
      lid.position.set(side * 0.004, 0.062, 0.012);
      lid.rotation.z = side * -0.1;
      eye.add(lid);
    }
    head.add(eye);

    const brow = mesh(new THREE.BoxGeometry(girl ? 0.1 : 0.16, girl ? 0.014 : 0.028, 0.022), hair);
    brow.position.set(side * 0.102, girl ? 0.142 : 0.148, 0.252);
    brow.rotation.z = side * (girl ? -0.12 : -0.08);
    head.add(brow);

    if (girl) {
      // 볼터치는 여자만 — 남자는 깔끔하게
      const blush = mesh(new THREE.SphereGeometry(0.055, 8, 6), "#ff9db0");
      blush.position.set(side * 0.162, -0.055, 0.262);
      blush.scale.set(0.95, 0.6, 0.22);
      head.add(blush);
    }
  }

  if (parts.mouth === "open") {
    const mouth = mesh(new THREE.SphereGeometry(0.04, 10, 8), "#d9646f");
    mouth.position.set(0, -0.1, 0.284);
    mouth.scale.set(1.1, 0.9, 0.45);
    head.add(mouth);
  } else if (parts.mouth === "small") {
    const mouth = mesh(new THREE.SphereGeometry(0.018, 8, 6), MOUTH_PINK);
    mouth.position.set(0, -0.1, 0.286);
    mouth.scale.set(1, 0.8, 0.4);
    head.add(mouth);
  } else if (parts.mouth === "pout") {
    const mouth = mesh(new THREE.TorusGeometry(0.024, 0.009, 5, 10, Math.PI), MOUTH_PINK);
    mouth.position.set(0, -0.112, 0.282);
    mouth.rotation.z = Math.PI;
    head.add(mouth);
  } else {
    const smile = mesh(new THREE.TorusGeometry(0.058, 0.012, 5, 12, Math.PI), MOUTH_PINK);
    smile.position.set(0, -0.088, 0.282);
    smile.rotation.z = Math.PI;
    head.add(smile);
  }

  /* ---------------- 머리카락 ---------------- */
  const cap = mesh(
    new THREE.SphereGeometry(0.315, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hair,
  );
  cap.position.y = 0.006;
  head.add(cap);

  const fringe = mesh(new THREE.SphereGeometry(0.155, 12, 9), hair);
  fringe.position.set(0, 0.2, 0.155);
  fringe.scale.set(1.26, 0.44, 0.72);
  head.add(fringe);

  if (parts.hair === "long") {
    const back = mesh(new THREE.CapsuleGeometry(0.16, 0.32, 5, 10), hair);
    back.position.set(0, -0.2, -0.13);
    back.scale.set(1, 1, 0.62);
    head.add(back);
    for (const side of [-1, 1] as const) {
      const lock = mesh(new THREE.CapsuleGeometry(0.062, 0.22, 4, 8), hair);
      lock.position.set(side * 0.285, -0.12, 0.05);
      lock.scale.set(1, 1, 0.75);
      head.add(lock);
    }
  } else if (parts.hair === "bob") {
    const back = mesh(new THREE.SphereGeometry(0.3, 14, 11), hair);
    back.position.set(0, -0.03, -0.11);
    back.scale.set(1.04, 1.0, 0.82);
    head.add(back);
    for (const side of [-1, 1] as const) {
      const flap = mesh(new THREE.SphereGeometry(0.13, 10, 8), hair);
      flap.position.set(side * 0.245, -0.06, 0.07);
      flap.scale.set(0.75, 1.35, 0.8);
      head.add(flap);
    }
  } else if (parts.hair === "twin") {
    for (const side of [-1, 1] as const) {
      const tail = mesh(new THREE.CapsuleGeometry(0.072, 0.26, 4, 9), hair);
      tail.position.set(side * 0.33, -0.15, -0.02);
      tail.rotation.z = side * 0.2;
      head.add(tail);
      const tie = mesh(new THREE.SphereGeometry(0.045, 8, 6), "#ff7fa8");
      tie.position.set(side * 0.31, 0.05, 0.02);
      tie.scale.set(1, 0.8, 1);
      head.add(tie);
    }
  } else if (parts.hair === "pony") {
    const tail = mesh(new THREE.CapsuleGeometry(0.08, 0.32, 4, 9), hair);
    tail.position.set(0, -0.1, -0.32);
    tail.rotation.x = 0.55;
    tail.scale.set(1, 1, 0.8);
    head.add(tail);
    const tie = mesh(new THREE.SphereGeometry(0.045, 8, 6), "#ff7fa8");
    tie.position.set(0, 0.08, -0.26);
    head.add(tie);
  } else if (parts.hair === "wave") {
    const back = mesh(new THREE.CapsuleGeometry(0.15, 0.24, 4, 9), hair);
    back.position.set(0, -0.16, -0.12);
    back.scale.set(1, 1, 0.7);
    head.add(back);
    for (const side of [-1, 1] as const) {
      const curl = mesh(new THREE.TorusGeometry(0.09, 0.05, 6, 10, Math.PI * 1.3), hair);
      curl.position.set(side * 0.25, -0.1, 0.0);
      curl.rotation.set(0.2, side * 0.5, side * 1.2);
      head.add(curl);
    }
  } else if (parts.hair === "bobcurl") {
    // 단발 C컬 — 턱 아래로 말려 들어가는 끝
    const back = mesh(new THREE.SphereGeometry(0.3, 14, 11), hair);
    back.position.set(0, -0.04, -0.11);
    back.scale.set(1.04, 1.0, 0.82);
    head.add(back);
    for (const side of [-1, 1] as const) {
      const flap = mesh(new THREE.SphereGeometry(0.13, 10, 8), hair);
      flap.position.set(side * 0.245, -0.06, 0.07);
      flap.scale.set(0.75, 1.3, 0.8);
      head.add(flap);
      const curl = mesh(new THREE.TorusGeometry(0.075, 0.045, 6, 12, Math.PI * 1.2), hair);
      curl.position.set(side * 0.255, -0.24, 0.08);
      curl.rotation.set(0.2, side * 0.4, side * -0.6);
      head.add(curl);
    }
  } else if (parts.hair === "braid") {
    // 뒤로 땋은 머리 — 긴 뒷머리 + 옆으로 내린 땋은 결
    const back = mesh(new THREE.CapsuleGeometry(0.16, 0.3, 5, 10), hair);
    back.position.set(0, -0.19, -0.13);
    back.scale.set(1, 1, 0.62);
    head.add(back);
    for (let i = 0; i < 5; i += 1) {
      const knot = mesh(new THREE.SphereGeometry(0.052, 8, 6), hair);
      knot.position.set(-0.235 + (i % 2 === 0 ? -0.012 : 0.012), -0.12 - i * 0.075, 0.09);
      knot.scale.set(1, 0.9, 0.9);
      head.add(knot);
    }
    const tie = mesh(new THREE.SphereGeometry(0.03, 6, 5), "#ff7fa8");
    tie.position.set(-0.24, -0.47, 0.1);
    head.add(tie);
  } else if (parts.hair === "dandy") {
    // 댄디 컷 — 옆으로 빗은 가르마 · 단정한 옆머리
    for (const side of [-1, 1] as const) {
      const sideburn = mesh(new THREE.BoxGeometry(0.055, 0.15, 0.18), hair);
      sideburn.position.set(side * 0.27, 0.03, 0.03);
      sideburn.rotation.z = side * -0.1;
      head.add(sideburn);
      const temple = mesh(new THREE.SphereGeometry(0.11, 10, 8), hair);
      temple.position.set(side * 0.235, 0.18, 0.07);
      temple.scale.set(0.72, 0.8, 0.9);
      head.add(temple);
    }
    const back = mesh(new THREE.SphereGeometry(0.26, 12, 9), hair);
    back.position.set(0, 0.05, -0.1);
    back.scale.set(1.02, 0.94, 0.8);
    head.add(back);
    const nape = mesh(new THREE.SphereGeometry(0.15, 10, 8), hair);
    nape.position.set(0, -0.15, -0.15);
    nape.scale.set(1.18, 0.75, 0.7);
    head.add(nape);
    // 한쪽으로 넘긴 단정한 앞머리 + 살짝 선 볼륨
    const bang = mesh(new THREE.SphereGeometry(0.14, 12, 9), hair);
    bang.position.set(0.07, 0.225, 0.16);
    bang.scale.set(1.42, 0.46, 0.72);
    bang.rotation.z = -0.16;
    head.add(bang);
    const quiff = mesh(new THREE.SphereGeometry(0.1, 10, 8), hair);
    quiff.position.set(0.02, 0.31, 0.1);
    quiff.scale.set(1.1, 0.55, 0.9);
    quiff.rotation.z = -0.2;
    head.add(quiff);
  } else if (parts.hair === "wolf") {
    // 울프 컷 — 층진 결 + 목덜미로 흐르는 끝
    const back = mesh(new THREE.SphereGeometry(0.3, 14, 11), hair);
    back.position.set(0, 0.02, -0.1);
    back.scale.set(1.03, 0.98, 0.82);
    head.add(back);
    const nape = mesh(new THREE.SphereGeometry(0.17, 10, 8), hair);
    nape.position.set(0, -0.2, -0.14);
    nape.scale.set(1.25, 0.95, 0.7);
    head.add(nape);
    for (const [side, tilt] of [[-1, -0.25], [1, 0.25]] as const) {
      const layer = mesh(new THREE.ConeGeometry(0.1, 0.24, 5), hair);
      layer.position.set(side * 0.24, -0.1, 0.06);
      layer.rotation.z = tilt;
      head.add(layer);
      const sideLock = mesh(new THREE.ConeGeometry(0.07, 0.2, 5), hair);
      sideLock.position.set(side * 0.2, -0.2, 0.12);
      sideLock.rotation.z = tilt * 0.6;
      head.add(sideLock);
    }
    for (const [x, tilt] of [[-0.11, 0.4], [0, -0.12], [0.11, -0.4]] as const) {
      const tip = mesh(new THREE.ConeGeometry(0.065, 0.16, 5), hair);
      tip.position.set(x, 0.3, 0.19);
      tip.rotation.z = tilt;
      tip.rotation.x = -0.55;
      head.add(tip);
    }
  } else if (parts.hair === "short" || parts.hair === "swept") {
    // 귀여운 소년 숏컷 · 가르마 펌 — 옆머리와 앞머리에 볼륨을 줘 민머리처럼 보이지 않게
    for (const side of [-1, 1] as const) {
      const sideburn = mesh(new THREE.BoxGeometry(0.06, 0.16, 0.19), hair);
      sideburn.position.set(side * 0.272, 0.04, 0.03);
      sideburn.rotation.z = side * -0.12;
      head.add(sideburn);
      const temple = mesh(new THREE.SphereGeometry(0.12, 10, 8), hair);
      temple.position.set(side * 0.24, 0.17, 0.08);
      temple.scale.set(0.75, 0.85, 0.9);
      head.add(temple);
    }
    const back = mesh(new THREE.SphereGeometry(0.26, 12, 9), hair);
    back.position.set(0, 0.05, -0.1);
    back.scale.set(1.02, 0.95, 0.8);
    head.add(back);
    const nape = mesh(new THREE.SphereGeometry(0.16, 10, 8), hair);
    nape.position.set(0, -0.14, -0.16);
    nape.scale.set(1.2, 0.8, 0.7);
    head.add(nape);
    // 한쪽으로 넘긴 앞머리 — 가르마 펄은 갈라진 자리가 더 깊습니다.
    const part = parts.hair === "swept" ? 0.1 : 0.06;
    const bang = mesh(new THREE.SphereGeometry(0.14, 12, 9), hair);
    bang.position.set(part, 0.215, 0.17);
    bang.scale.set(1.45, 0.5, 0.7);
    bang.rotation.z = -0.22;
    head.add(bang);
    const tip = mesh(new THREE.SphereGeometry(0.08, 8, 7), hair);
    tip.position.set(part + 0.12, 0.16, 0.22);
    tip.scale.set(1.2, 0.6, 0.6);
    tip.rotation.z = -0.4;
    head.add(tip);
    // 잔머리결 — 민머리가 아닌 숏컷처럼 보이게 잔머리 두 가닥
    for (const [x, tilt] of [[-0.06, 0.5], [0.02, -0.35]] as const) {
      const strand = mesh(new THREE.ConeGeometry(0.05, 0.16, 5), hair);
      strand.position.set(x, 0.3, 0.16);
      strand.rotation.z = tilt;
      strand.rotation.x = -0.5;
      head.add(strand);
    }
  }

  /* ---------------- 소품 ---------------- */
  if (parts.accessory === "ribbon") {
    const knot = mesh(new THREE.SphereGeometry(0.05, 8, 6), "#ff6f91");
    knot.position.set(0.2, 0.235, 0.06);
    head.add(knot);
    for (const side of [-1, 1] as const) {
      const bow = mesh(new THREE.ConeGeometry(0.075, 0.13, 6), "#ff9db4");
      bow.position.set(0.2 + side * 0.085, 0.25, 0.06);
      bow.rotation.z = side * Math.PI * 0.5;
      head.add(bow);
    }
  } else if (parts.accessory === "glasses") {
    for (const side of [-1, 1] as const) {
      const lens = mesh(new THREE.TorusGeometry(0.085, 0.012, 5, 14), "#4a4460");
      lens.position.set(side * 0.108, 0.035, 0.27);
      head.add(lens);
    }
    const bridge = mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), "#4a4460");
    bridge.position.set(0, 0.06, 0.272);
    head.add(bridge);
  } else if (parts.accessory === "sunglasses") {
    // 선글라스 — 검은 렌즈 두 장 + 다리
    for (const sx of [-1, 1]) {
      const lens = mesh(new THREE.BoxGeometry(0.135, 0.075, 0.03), "#2a2433");
      lens.position.set(sx * 0.082, 1.5, 0.155);
      head.add(lens);
      const shine = mesh(new THREE.BoxGeometry(0.05, 0.016, 0.01), "#ffffff");
      shine.position.set(sx * 0.075, 1.52, 0.172);
      head.add(shine);
    }
    const bridge = mesh(new THREE.BoxGeometry(0.06, 0.018, 0.02), "#2a2433");
    bridge.position.set(0, 1.51, 0.16);
    head.add(bridge);
  } else if (parts.accessory === "flower-crown") {
    // 꽃관 — 초록 띠 + 분홍 꽃 5송이
    const band = mesh(new THREE.TorusGeometry(0.2, 0.018, 5, 16), "#6faa62");
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.66;
    head.add(band);
    for (let i = 0; i < 5; i += 1) {
      const angle = (Math.PI * 2 * i) / 5;
      const flower = mesh(new THREE.SphereGeometry(0.045, 7, 6), "#ffb3c8");
      flower.position.set(Math.cos(angle) * 0.2, 1.69, Math.sin(angle) * 0.2);
      head.add(flower);
      const core = mesh(new THREE.SphereGeometry(0.018, 6, 5), "#ffe066");
      core.position.set(Math.cos(angle) * 0.2, 1.715, Math.sin(angle) * 0.2);
      head.add(core);
    }
  } else if (parts.accessory === "beanie") {
    // 비니 — 민트 모자 + 접힌 털단
    const dome = mesh(new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#8fd6c4");
    dome.position.y = 1.63;
    head.add(dome);
    const brim = mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.07, 12), "#7ec9bb");
    brim.position.y = 1.64;
    head.add(brim);
    const pom = mesh(new THREE.SphereGeometry(0.045, 8, 6), "#d4fff4");
    pom.position.y = 1.85;
    head.add(pom);
  } else if (parts.accessory === "headphones") {
    const band = mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 14, Math.PI), "#5b5670");
    band.position.y = 0.02;
    head.add(band);
    for (const side of [-1, 1] as const) {
      const cup = mesh(new THREE.SphereGeometry(0.095, 10, 8), "#7a7490");
      cup.position.set(side * 0.3, 0.0, 0.02);
      cup.scale.set(0.7, 1, 1);
      head.add(cup);
    }
  } else if (parts.accessory === "star-band") {
    const band = mesh(new THREE.TorusGeometry(0.3, 0.024, 5, 16, Math.PI), "#ffd166");
    band.position.y = 0.08;
    head.add(band);
    const starMesh = mesh(new THREE.OctahedronGeometry(0.075), "#ffd166");
    starMesh.position.set(0.17, 0.22, 0.13);
    head.add(starMesh);
  } else if (parts.accessory === "crown") {
    const band = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 12), "#ffd166");
    band.position.y = 0.29;
    head.add(band);
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const spike = mesh(new THREE.ConeGeometry(0.045, 0.13, 4), "#ffe08a");
      spike.position.set(Math.sin(angle) * 0.185, 0.39, Math.cos(angle) * 0.185);
      head.add(spike);
    }
    for (let i = 0; i < 3; i += 1) {
      const gem = mesh(new THREE.SphereGeometry(0.026, 7, 6), ["#ff7fa8", "#8fd6f2", "#ff7fa8"][i]);
      const angle = (i / 3) * Math.PI * 2 + 0.4;
      gem.position.set(Math.sin(angle) * 0.19, 0.3, Math.cos(angle) * 0.19);
      head.add(gem);
    }
  } else if (parts.accessory === "tiara") {
    const band = mesh(new THREE.TorusGeometry(0.2, 0.026, 6, 16, Math.PI), "#ffd166");
    band.position.y = 0.12;
    head.add(band);
    const gem = mesh(new THREE.OctahedronGeometry(0.075), "#8fe0ff");
    gem.position.set(0, 0.26, 0.16);
    head.add(gem);
    for (const side of [-1, 1] as const) {
      const sideGem = mesh(new THREE.SphereGeometry(0.036, 8, 6), "#ff8fb0");
      sideGem.position.set(side * 0.15, 0.2, 0.14);
      head.add(sideGem);
      const pearl = mesh(new THREE.SphereGeometry(0.022, 6, 5), "#fffdf7");
      pearl.position.set(side * 0.22, 0.15, 0.1);
      head.add(pearl);
    }
  } else if (parts.accessory === "beret") {
    const beret = mesh(new THREE.SphereGeometry(0.3, 14, 10), "#e05a5e");
    beret.position.set(-0.02, 0.26, 0);
    beret.scale.set(1.06, 0.46, 1.06);
    beret.rotation.z = 0.16;
    head.add(beret);
    const stem = mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.05, 8), "#c44448");
    stem.position.set(-0.04, 0.4, 0);
    head.add(stem);
    const bandRing = mesh(new THREE.TorusGeometry(0.29, 0.014, 5, 18), "#b8403f");
    bandRing.position.set(-0.02, 0.24, 0);
    bandRing.rotation.x = Math.PI / 2;
    head.add(bandRing);
  } else if (parts.accessory === "cap") {
    const dome = mesh(
      new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      "#3f6fb0",
    );
    dome.position.y = 0.1;
    head.add(dome);
    const brim = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.028, 14, 1, false, 0, Math.PI), "#2f5a95");
    brim.position.set(0, 0.11, 0.14);
    brim.rotation.y = Math.PI;
    head.add(brim);
    const button = mesh(new THREE.SphereGeometry(0.028, 8, 6), "#ffe9a8");
    button.position.y = 0.4;
    head.add(button);
  } else if (parts.accessory === "cat-ears") {
    for (const side of [-1, 1] as const) {
      const ear = mesh(new THREE.ConeGeometry(0.085, 0.19, 4), "#3a3350");
      ear.position.set(side * 0.17, 0.36, 0.03);
      ear.rotation.z = side * 0.28;
      head.add(ear);
      const inner = mesh(new THREE.ConeGeometry(0.05, 0.12, 4), "#ffb6c9");
      inner.position.set(side * 0.17, 0.35, 0.055);
      inner.rotation.z = side * 0.28;
      head.add(inner);
    }
  } else if (parts.accessory === "bunny-ears") {
    for (const side of [-1, 1] as const) {
      const ear = mesh(new THREE.CapsuleGeometry(0.052, 0.2, 5, 9), "#fdfbff");
      ear.position.set(side * 0.12, 0.46, 0);
      ear.rotation.z = side * 0.2;
      head.add(ear);
      const inner = mesh(new THREE.CapsuleGeometry(0.026, 0.16, 4, 8), "#ffd0dd");
      inner.position.set(side * 0.12, 0.47, 0.03);
      inner.rotation.z = side * 0.2;
      head.add(inner);
    }
  }

  if (parts.accessory === "wings") {
    for (const side of [-1, 1] as const) {
      const wing = mesh(new THREE.SphereGeometry(0.2, 10, 8), "#f4f8ff");
      wing.position.set(side * 0.2, 0.85, -0.2);
      wing.scale.set(0.55, 1.15, 0.24);
      wing.rotation.z = side * 0.5;
      body.add(wing);
      const tip = mesh(new THREE.ConeGeometry(0.1, 0.3, 5), "#eaf6ff");
      tip.position.set(side * 0.31, 1.0, -0.19);
      tip.rotation.z = side * 0.7;
      body.add(tip);
    }
  }

  /* ---------------- 등 뒤 날개 · 손 소품 ---------------- */
  if (parts.back === "butterfly") {
    for (const sx of [-1, 1]) {
      for (const [dy, size, color] of [[0.06, 0.32, "#c9a6ff"], [-0.18, 0.24, "#ffb3c8"]] as const) {
        const wing = mesh(new THREE.SphereGeometry(size, 10, 8), color);
        wing.scale.set(0.62, 1, 0.18);
        wing.position.set(sx * 0.28, 1.02 + dy, -0.16);
        wing.rotation.z = sx * 0.35;
        body.add(wing);
      }
    }
  }
  if (parts.back === "angel") {
    for (const side of [-1, 1] as const) {
      const wing = mesh(new THREE.SphereGeometry(0.2, 10, 8), "#fdfdff");
      wing.position.set(side * 0.2, 0.88, -0.2);
      wing.scale.set(0.58, 1.2, 0.24);
      wing.rotation.z = side * 0.52;
      body.add(wing);
      const feather = mesh(new THREE.CapsuleGeometry(0.045, 0.24, 4, 8), "#eaf2ff");
      feather.position.set(side * 0.29, 0.68, -0.19);
      feather.rotation.z = side * 0.42;
      body.add(feather);
      const tip = mesh(new THREE.ConeGeometry(0.09, 0.26, 5), "#ffffff");
      tip.position.set(side * 0.31, 1.02, -0.19);
      tip.rotation.z = side * 0.7;
      body.add(tip);
    }
  } else if (parts.back === "fairy") {
    for (const side of [-1, 1] as const) {
      const upper = mesh(new THREE.SphereGeometry(0.17, 10, 8), "#eaf7ff");
      upper.position.set(side * 0.19, 0.94, -0.19);
      upper.scale.set(0.6, 1.1, 0.16);
      upper.rotation.z = side * 0.6;
      body.add(upper);
      const lower = mesh(new THREE.SphereGeometry(0.13, 10, 8), "#fff0fa");
      lower.position.set(side * 0.2, 0.74, -0.2);
      lower.scale.set(0.52, 0.9, 0.14);
      lower.rotation.z = side * 0.9;
      body.add(lower);
      const sparkle = mesh(new THREE.OctahedronGeometry(0.026), "#ffffff");
      sparkle.position.set(side * 0.3, 0.9, -0.16);
      body.add(sparkle);
    }
  }

  if (parts.accessory === "wings" && parts.back === "none") {
    for (const side of [-1, 1] as const) {
      const wing = mesh(new THREE.SphereGeometry(0.2, 10, 8), "#f4f8ff");
      wing.position.set(side * 0.2, 0.85, -0.2);
      wing.scale.set(0.58, 1.2, 0.24);
      wing.rotation.z = side * 0.52;
      body.add(wing);
    }
  }

  if (parts.hand === "bag") {
    const bagGroup = new THREE.Group();
    const bagBody = mesh(new THREE.BoxGeometry(0.19, 0.16, 0.07), "#ffb3c8");
    bagBody.position.set(0, -0.02, 0.02);
    bagGroup.add(bagBody);
    const strap = mesh(new THREE.TorusGeometry(0.075, 0.012, 5, 12, Math.PI), "#a87b52");
    strap.position.set(0, 0.06, 0.02);
    strap.rotation.y = Math.PI / 2;
    bagGroup.add(strap);
    const star = mesh(new THREE.SphereGeometry(0.022, 6, 5), "#ffe066");
    star.position.set(0, -0.02, 0.06);
    bagGroup.add(star);
    bagGroup.position.set(0, -0.36, 0.02);
    armB.add(bagGroup);
  }
  if (parts.hand === "wand") {
    const stick = mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), "#f0dcbc");
    stick.position.set(0.36, 1.0, 0.06);
    stick.rotation.z = -0.36;
    body.add(stick);
    const star3d = mesh(new THREE.OctahedronGeometry(0.075), "#ffd166");
    star3d.position.set(0.43, 1.18, 0.06);
    star3d.scale.set(1, 1.3, 0.6);
    body.add(star3d);
    const glow = mesh(new THREE.SphereGeometry(0.03, 6, 5), "#ffffff");
    glow.position.set(0.43, 1.18, 0.1);
    body.add(glow);
    const ribbon = mesh(new THREE.SphereGeometry(0.032, 6, 5), "#ff6f91");
    ribbon.position.set(0.34, 0.86, 0.06);
    body.add(ribbon);
  } else if (parts.hand === "balloon") {
    // 손에서 하늘로 떠오르는 풍선 — 가느다란 줄과 반짝 하이라이트
    // 이름표 아래(허리 옆)에서 둥실 떠 있는 작은 풍선 — 가까이서도 잘 보입니다.
    const string = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 5), "#e7d9c8");
    string.position.set(0.46, 0.9, 0.16);
    string.rotation.z = -0.5;
    body.add(string);
    const balloon = mesh(new THREE.SphereGeometry(0.17, 14, 11), "#ff6f91");
    balloon.position.set(0.58, 1.18, 0.18);
    balloon.scale.set(1, 1.14, 1);
    body.add(balloon);
    const shine = mesh(new THREE.SphereGeometry(0.045, 8, 6), "#ffe3ec");
    shine.position.set(0.52, 1.26, 0.29);
    body.add(shine);
    const knot = mesh(new THREE.ConeGeometry(0.035, 0.06, 6), "#e05a7a");
    knot.position.set(0.58, 0.98, 0.18);
    knot.rotation.x = Math.PI;
    body.add(knot);
    const hand = mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    hand.position.set(0.35, 0.65, 0.08);
    body.add(hand);
  } else if (parts.hand === "flower") {
    // 손에 든 한 송이 꽃 — 줄기·잎·다섯 꽃잎
    const stem = mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.5, 6), "#5f9e5a");
    stem.position.set(0.4, 0.92, 0.1);
    stem.rotation.z = -0.12;
    body.add(stem);
    for (const side of [-1, 1] as const) {
      const leaf = mesh(new THREE.SphereGeometry(0.05, 8, 6), "#7cc46f");
      leaf.position.set(0.4 + side * 0.05, 0.9 + side * 0.05, 0.1);
      leaf.scale.set(1.3, 0.45, 0.4);
      leaf.rotation.z = side * 0.6;
      body.add(leaf);
    }
    const center = mesh(new THREE.SphereGeometry(0.048, 10, 8), "#ffce4f");
    center.position.set(0.43, 1.2, 0.1);
    body.add(center);
    for (let petal = 0; petal < 5; petal += 1) {
      const angle = (petal / 5) * Math.PI * 2;
      const petalMesh = mesh(new THREE.SphereGeometry(0.055, 8, 6), "#ff9ec4");
      petalMesh.position.set(0.43 + Math.cos(angle) * 0.075, 1.2 + Math.sin(angle) * 0.075, 0.1);
      petalMesh.scale.set(1, 1, 0.5);
      body.add(petalMesh);
    }
  } else if (parts.hand === "book") {
    // 손에 든 동화책 — 펼친 두 쪽과 책등
    const spine = mesh(new THREE.BoxGeometry(0.03, 0.18, 0.05), "#8f5a3c");
    spine.position.set(0.4, 0.78, 0.14);
    spine.rotation.z = -0.14;
    body.add(spine);
    for (const side of [-1, 1] as const) {
      const page = mesh(new THREE.BoxGeometry(0.13, 0.17, 0.02), "#fffdf6");
      page.position.set(0.4 + side * 0.075, 0.79, 0.14);
      page.rotation.z = -0.14 + side * 0.22;
      body.add(page);
      const line = mesh(new THREE.BoxGeometry(0.08, 0.006, 0.004), "#cdbfa8");
      line.position.set(0.4 + side * 0.075, 0.8, 0.152);
      line.rotation.z = -0.14 + side * 0.22;
      body.add(line);
    }
    const cover = mesh(new THREE.BoxGeometry(0.3, 0.035, 0.05), "#d9556f");
    cover.position.set(0.4, 0.7, 0.14);
    cover.rotation.z = -0.14;
    body.add(cover);
  }

  // 🌂 우산 소품 — 날씨와 상관없이 손에 펼쳐 듭니다(비가 오면 그대로 씁니다).
  const umbrella = makeUmbrella(umbrellaColorFor(parts));
  umbrella.position.set(0.31, 0, 0.06);
  umbrella.visible = parts.hand === "umbrella";
  body.add(umbrella);
  if (parts.hand === "umbrella") {
    // 우산을 잡은 손을 살대 위에 올려 둡니다
    const gripHand = mesh(new THREE.SphereGeometry(0.062, 8, 6), skin);
    gripHand.position.set(0.34, 0.68, 0.08);
    body.add(gripHand);
  }

  const headTop = new THREE.Object3D();
  headTop.position.set(0, 1.74, 0);
  root.add(headTop);

  let starMesh: THREE.Mesh | null = null;
  if (star) {
    starMesh = mesh(new THREE.OctahedronGeometry(0.12), "#ffd166");
    starMesh.position.set(0, 1.92, 0);
    starMesh.scale.set(1, 1.6, 1);
    root.add(starMesh);
  }

  return { root, body, legs: [legA, legB], arms: [armA, armB], headTop, star: starMesh, umbrella };
}

/** 길 위를 같이 걷는 장식 아이 */
export function buildKid(shirt: string, hair: string, skin: string, umbrellaColor = "#7fd8c0"): Figure {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.add(blobShadow(0.38, 0.7));

  const legA = new THREE.Group();
  const legB = new THREE.Group();
  legA.position.set(-0.1, 0.46, 0);
  legB.position.set(0.1, 0.46, 0);
  for (const leg of [legA, legB]) {
    addLimb(leg, "#4a4f6b", 0.06, 0.22, -0.18);
    const shoe = mesh(new THREE.BoxGeometry(0.14, 0.08, 0.2), "#f6f3ea");
    shoe.position.set(0, -0.36, 0.02);
    leg.add(shoe);
  }
  body.add(legA, legB);

  const torso = mesh(new THREE.CapsuleGeometry(0.19, 0.14, 4, 9), shirt);
  torso.position.y = 0.74;
  body.add(torso);

  const armA = new THREE.Group();
  const armB = new THREE.Group();
  armA.position.set(-0.24, 0.9, 0);
  armB.position.set(0.24, 0.9, 0);
  for (const arm of [armA, armB]) {
    addLimb(arm, shirt, 0.06, 0.2, -0.16);
    const hand = mesh(new THREE.SphereGeometry(0.06, 8, 6), skin);
    hand.position.y = -0.34;
    arm.add(hand);
  }
  body.add(armA, armB);

  const head = new THREE.Group();
  head.position.y = 1.02;
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.27, 12, 9), skin);
  head.add(skull);
  const crown = mesh(new THREE.SphereGeometry(0.285, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  head.add(crown);

  const umbrella = makeUmbrella(umbrellaColor, { scale: 0.82 });
  umbrella.position.set(0.27, 0, 0.05);
  umbrella.visible = false;
  body.add(umbrella);

  const headTop = new THREE.Object3D();
  headTop.position.set(0, 1.5, 0);
  root.add(headTop);
  return { root, body, legs: [legA, legB], arms: [armA, armB], headTop, star: null, umbrella };
}

/* ------------------------------------------------------------------ *
 * 8. 동물·산타·어른·물보라 — 누르면 소리가 나는 친구들
 * ------------------------------------------------------------------ */

export type CritterId = "cat" | "dog" | "elephant" | "gorilla" | "santa" | "adult" | "mulbora";
export type MulboraLook = "none" | "detective" | "astronaut" | "cat" | "santa" | "rain";

export interface BuiltCritter {
  id: CritterId;
  group: THREE.Group;
  anchor: THREE.Object3D;
  height: number;
  update: (t: number) => void;
  bounce: () => void;
}

function critterShell(height: number, radius: number): {
  group: THREE.Group;
  body: THREE.Group;
  anchor: THREE.Object3D;
} {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const shadow = blobShadow(radius, 0.75);
  group.add(shadow);
  const anchor = new THREE.Object3D();
  anchor.position.set(0, height + 0.28, 0);
  group.add(anchor);
  return { group, body, anchor };
}

function addEyes(head: THREE.Object3D, size: number, y: number, z: number, gap = 0.075): void {
  for (const side of [-1, 1] as const) {
    const eye = mesh(new THREE.SphereGeometry(size, 8, 6), "#3a3348");
    eye.position.set(side * gap, y, z);
    head.add(eye);
    const shine = mesh(new THREE.SphereGeometry(size * 0.32, 6, 5), "#ffffff");
    shine.position.set(side * gap + size * 0.3, y + size * 0.35, z + size * 0.55);
    head.add(shine);
  }
}

function buildCat(): BuiltCritter {
  const { group, body, anchor } = critterShell(0.62, 0.42);
  const torso = mesh(new THREE.CapsuleGeometry(0.16, 0.26, 4, 9), "#f5b06a");
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.3, -0.02);
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.24);
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.17, 12, 9), "#fbc98f"));
  for (const side of [-1, 1] as const) {
    const ear = mesh(new THREE.ConeGeometry(0.07, 0.13, 5), "#f5b06a");
    ear.position.set(side * 0.1, 0.15, 0.01);
    ear.rotation.z = side * 0.22;
    head.add(ear);
    const inner = mesh(new THREE.ConeGeometry(0.04, 0.08, 5), "#ffc9d8");
    inner.position.set(side * 0.1, 0.15, 0.03);
    inner.rotation.z = side * 0.22;
    head.add(inner);
  }
  addEyes(head, 0.03, 0.02, 0.16, 0.065);
  const nose = mesh(new THREE.SphereGeometry(0.026, 6, 5), "#e08e8e");
  nose.position.set(0, -0.03, 0.17);
  head.add(nose);
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 2; i += 1) {
      const whisker = mesh(new THREE.BoxGeometry(0.12, 0.008, 0.008), "#ffffff");
      whisker.position.set(side * 0.12, -0.02 - i * 0.03, 0.15);
      whisker.rotation.y = side * 0.4;
      head.add(whisker);
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.36, -0.3);
  const tailMesh = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 6), "#f5b06a");
  tailMesh.position.y = 0.15;
  tail.add(tailMesh);
  body.add(tail);

  for (const [x, z] of [[-0.1, 0.18], [0.1, 0.18], [-0.1, -0.2], [0.1, -0.2]] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 6), "#e79a58");
    leg.position.set(x, 0.1, z);
    body.add(leg);
  }
  return {
    id: "cat",
    group,
    anchor,
    height: 0.62,
    update: (t) => {
      tail.rotation.z = Math.sin(t * 2.4) * 0.4;
      head.rotation.z = Math.sin(t * 0.8) * 0.05;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildDog(): BuiltCritter {
  const { group, body, anchor } = critterShell(0.72, 0.5);
  const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 9), "#d79c62");
  torso.rotation.x = Math.PI / 2;
  torso.position.set(0, 0.36, -0.02);
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.5, 0.3);
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.2, 12, 9), "#e0ae78"));
  const snout = mesh(new THREE.SphereGeometry(0.11, 10, 7), "#f0c79a");
  snout.position.set(0, -0.05, 0.16);
  head.add(snout);
  const nose = mesh(new THREE.SphereGeometry(0.04, 6, 5), "#4a4159");
  nose.position.set(0, -0.02, 0.25);
  head.add(nose);
  for (const side of [-1, 1] as const) {
    const ear = mesh(new THREE.SphereGeometry(0.1, 8, 6), "#b8834f");
    ear.position.set(side * 0.16, -0.02, -0.02);
    ear.scale.set(0.7, 1.25, 0.7);
    head.add(ear);
  }
  addEyes(head, 0.032, 0.05, 0.17, 0.08);

  const tail = new THREE.Group();
  tail.position.set(0, 0.46, -0.34);
  const tailMesh = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.26, 6), "#c08a53");
  tailMesh.position.y = 0.12;
  tail.add(tailMesh);
  body.add(tail);

  for (const [x, z] of [[-0.13, 0.2], [0.13, 0.2], [-0.13, -0.22], [0.13, -0.22]] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.24, 6), "#c08a53");
    leg.position.set(x, 0.12, z);
    body.add(leg);
  }
  return {
    id: "dog",
    group,
    anchor,
    height: 0.72,
    update: (t) => {
      tail.rotation.z = Math.sin(t * 6) * 0.7;
      head.rotation.y = Math.sin(t * 0.7) * 0.16;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildElephant(): BuiltCritter {
  const { group, body, anchor } = critterShell(1.55, 0.9);
  const torso = mesh(new THREE.SphereGeometry(0.5, 12, 9), "#b9c4d8");
  torso.position.set(0, 0.82, -0.05);
  torso.scale.set(1, 0.92, 1.15);
  body.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 1.05, 0.44);
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.33, 12, 9), "#c6d1e2"));
  for (const side of [-1, 1] as const) {
    const ear = mesh(new THREE.SphereGeometry(0.26, 10, 8), "#aab7cd");
    ear.position.set(side * 0.3, 0.02, -0.04);
    ear.scale.set(0.55, 1, 0.3);
    head.add(ear);
  }
  addEyes(head, 0.04, 0.06, 0.28, 0.14);

  const trunk = new THREE.Group();
  trunk.position.set(0, -0.12, 0.26);
  const trunkParts: [number, number, number][] = [
    [0.1, 0.1, 0.02],
    [0.085, 0.085, -0.08],
    [0.07, 0.07, -0.16],
  ];
  trunkParts.forEach(([top, bottom, y], index) => {
    const seg = mesh(new THREE.CylinderGeometry(top, bottom, 0.16, 7), "#c6d1e2");
    seg.position.set(0, y, 0.1 + index * 0.06);
    seg.rotation.x = 0.3 + index * 0.25;
    trunk.add(seg);
  });
  head.add(trunk);

  for (const [x, z] of [[-0.26, 0.34], [0.26, 0.34], [-0.26, -0.34], [0.26, -0.34]] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 8), "#aab7cd");
    leg.position.set(x, 0.21, z);
    body.add(leg);
  }
  const tail = mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.34, 5), "#aab7cd");
  tail.position.set(0, 0.72, -0.62);
  tail.rotation.x = -0.3;
  body.add(tail);

  return {
    id: "elephant",
    group,
    anchor,
    height: 1.55,
    update: (t) => {
      trunk.rotation.x = Math.sin(t * 1.1) * 0.12;
      head.rotation.y = Math.sin(t * 0.5) * 0.1;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildGorilla(): BuiltCritter {
  const { group, body, anchor } = critterShell(1.6, 0.75);
  const torso = mesh(new THREE.SphereGeometry(0.42, 12, 9), "#6f677c");
  torso.position.set(0, 0.86, 0);
  torso.scale.set(1, 1.05, 0.9);
  body.add(torso);
  const chest = mesh(new THREE.SphereGeometry(0.3, 10, 8), "#9a90a6");
  chest.position.set(0, 0.9, 0.24);
  chest.scale.set(1, 1.1, 0.5);
  body.add(chest);

  const head = new THREE.Group();
  head.position.set(0, 1.36, 0.06);
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.26, 12, 9), "#5d566a"));
  const face = mesh(new THREE.SphereGeometry(0.19, 10, 8), "#a395a8");
  face.position.set(0, -0.03, 0.16);
  face.scale.set(1, 0.9, 0.6);
  head.add(face);
  addEyes(head, 0.035, 0.04, 0.3, 0.09);
  const mouth = mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), "#4a4356");
  mouth.position.set(0, -0.1, 0.32);
  head.add(mouth);

  for (const side of [-1, 1] as const) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 1.16, 0);
    const armMesh = mesh(new THREE.CapsuleGeometry(0.12, 0.5, 4, 8), "#6f677c");
    armMesh.position.y = -0.3;
    arm.add(armMesh);
    const fist = mesh(new THREE.SphereGeometry(0.13, 8, 6), "#5d566a");
    fist.position.set(0, -0.62, 0.04);
    arm.add(fist);
    body.add(arm);
  }
  for (const [x, z] of [[-0.18, 0.06], [0.18, 0.06]] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 7), "#5d566a");
    leg.position.set(x, 0.15, z);
    body.add(leg);
  }

  return {
    id: "gorilla",
    group,
    anchor,
    height: 1.6,
    update: (t) => {
      body.rotation.z = Math.sin(t * 0.9) * 0.04;
      head.rotation.y = Math.sin(t * 0.6) * 0.18;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildSanta(): BuiltCritter {
  const { group, body, anchor } = critterShell(1.75, 0.62);
  const torso = mesh(new THREE.CapsuleGeometry(0.28, 0.3, 4, 10), "#e05a5e");
  torso.position.y = 0.82;
  body.add(torso);
  const belt = mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 10), "#3a3644");
  belt.position.y = 0.7;
  body.add(belt);
  const buckle = mesh(new THREE.BoxGeometry(0.1, 0.1, 0.04), "#ffd166");
  buckle.position.set(0, 0.7, 0.29);
  body.add(buckle);

  for (const side of [-1, 1] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.42, 7), "#c94f52");
    leg.position.set(side * 0.13, 0.22, 0);
    body.add(leg);
    const boot = mesh(new THREE.BoxGeometry(0.18, 0.12, 0.26), "#3a3644");
    boot.position.set(side * 0.13, 0.06, 0.04);
    body.add(boot);
  }

  const head = new THREE.Group();
  head.position.y = 1.28;
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.25, 12, 9), "#ffd9c2"));
  const beard = mesh(new THREE.SphereGeometry(0.22, 10, 8), "#ffffff");
  beard.position.set(0, -0.14, 0.1);
  beard.scale.set(1, 0.8, 0.7);
  head.add(beard);
  addEyes(head, 0.03, 0.06, 0.22, 0.08);
  const hat = mesh(new THREE.ConeGeometry(0.24, 0.36, 10), "#e05a5e");
  hat.position.y = 0.34;
  hat.rotation.z = 0.16;
  head.add(hat);
  const brim = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.07, 10), "#ffffff");
  brim.position.y = 0.19;
  head.add(brim);
  const pom = mesh(new THREE.SphereGeometry(0.07, 8, 6), "#ffffff");
  pom.position.set(0.13, 0.51, 0);
  head.add(pom);

  const arm = new THREE.Group();
  arm.position.set(0.32, 1.02, 0);
  const armMesh = mesh(new THREE.CapsuleGeometry(0.075, 0.24, 4, 8), "#e05a5e");
  armMesh.position.y = -0.18;
  arm.add(armMesh);
  const hand = mesh(new THREE.SphereGeometry(0.075, 8, 6), "#ffd9c2");
  hand.position.y = -0.36;
  arm.add(hand);
  body.add(arm);
  const otherArm = mesh(new THREE.CapsuleGeometry(0.075, 0.24, 4, 8), "#e05a5e");
  otherArm.position.set(-0.32, 0.84, 0);
  body.add(otherArm);

  const sack = mesh(new THREE.SphereGeometry(0.3, 10, 8), "#8f6a48");
  sack.position.set(-0.45, 0.34, -0.1);
  body.add(sack);

  return {
    id: "santa",
    group,
    anchor,
    height: 1.75,
    update: (t) => {
      arm.rotation.z = -0.5 + Math.sin(t * 2.2) * 0.45;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildAdult(): BuiltCritter {
  const { group, body, anchor } = critterShell(1.9, 0.55);
  const torso = mesh(new THREE.CapsuleGeometry(0.24, 0.42, 4, 10), "#6f7fb8");
  torso.position.y = 1.0;
  body.add(torso);
  const strap = mesh(new THREE.BoxGeometry(0.06, 0.4, 0.04), "#5a659a");
  strap.position.set(0.08, 1.02, 0.23);
  body.add(strap);

  for (const side of [-1, 1] as const) {
    const leg = mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.6, 7), "#4c536e");
    leg.position.set(side * 0.12, 0.32, 0);
    body.add(leg);
    const shoe = mesh(new THREE.BoxGeometry(0.18, 0.1, 0.28), "#3f4560");
    shoe.position.set(side * 0.12, 0.05, 0.04);
    body.add(shoe);
    const arm = mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 8), "#6f7fb8");
    arm.position.set(side * 0.29, 0.98, 0);
    body.add(arm);
    const hand = mesh(new THREE.SphereGeometry(0.07, 8, 6), "#ffd9c2");
    hand.position.set(side * 0.29, 0.72, 0);
    body.add(hand);
  }

  const head = new THREE.Group();
  head.position.y = 1.55;
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.26, 12, 9), "#ffd9c2"));
  const hair = mesh(new THREE.SphereGeometry(0.275, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.5), "#4a3f3a");
  hair.position.y = 0.02;
  head.add(hair);
  addEyes(head, 0.03, 0.02, 0.23, 0.085);
  const mouth = mesh(new THREE.BoxGeometry(0.07, 0.025, 0.02), "#b5666f");
  mouth.position.set(0, -0.1, 0.24);
  head.add(mouth);

  return {
    id: "adult",
    group,
    anchor,
    height: 1.9,
    update: (t) => {
      head.rotation.y = Math.sin(t * 0.6) * 0.2;
      body.rotation.z = Math.sin(t * 0.4) * 0.02;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

function buildMulbora(look: MulboraLook): BuiltCritter {
  const { group, body, anchor } = critterShell(0.7, 0.4);
  const blob = mesh(new THREE.SphereGeometry(0.3, 12, 10), "#cdeeff");
  blob.position.y = 0.38;
  blob.scale.set(1.12, 1.05, 0.72);
  body.add(blob);
  const face = mesh(new THREE.SphereGeometry(0.24, 12, 10), "#e8f8ff");
  face.position.set(0, 0.38, 0.14);
  face.scale.set(1.05, 0.95, 0.5);
  body.add(face);
  addEyes(face, 0.036, 0.02, 0.19, 0.1);
  const smile = mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 10, Math.PI), "#5a7590");
  smile.position.set(0, -0.07, 0.22);
  smile.rotation.z = Math.PI;
  body.add(smile);
  for (const side of [-1, 1] as const) {
    const blush = mesh(new THREE.SphereGeometry(0.035, 6, 5), "#ffb3c8");
    blush.position.set(side * 0.15, -0.04, 0.19);
    blush.scale.set(1, 0.7, 0.4);
    body.add(blush);
    const foot = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.1), "#7cc7f0");
    foot.position.set(side * 0.12, 0.06, 0.02);
    body.add(foot);
  }

  if (look === "detective") {
    const brim = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), "#8c6a45");
    brim.position.y = 0.62;
    body.add(brim);
    const top = mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 10), "#7a5b3c");
    top.position.y = 0.72;
    body.add(top);
  } else if (look === "astronaut") {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10),
      new THREE.MeshLambertMaterial({ color: "#dff2ff", transparent: true, opacity: 0.4 }),
    );
    helmet.position.y = 0.44;
    body.add(helmet);
    const ring = mesh(new THREE.TorusGeometry(0.36, 0.035, 6, 14), "#9fd8f5");
    ring.position.y = 0.24;
    ring.rotation.x = Math.PI / 2;
    body.add(ring);
  } else if (look === "cat") {
    for (const side of [-1, 1] as const) {
      const ear = mesh(new THREE.ConeGeometry(0.09, 0.16, 5), "#cdeeff");
      ear.position.set(side * 0.16, 0.63, 0);
      ear.rotation.z = side * 0.2;
      body.add(ear);
    }
  } else if (look === "santa") {
    const hat = mesh(new THREE.ConeGeometry(0.22, 0.3, 10), "#e05a5e");
    hat.position.set(0, 0.7, 0);
    hat.rotation.z = 0.15;
    body.add(hat);
    const brim = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 10), "#ffffff");
    brim.position.y = 0.6;
    body.add(brim);
  } else if (look === "rain") {
    const hood = mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), "#ffd166");
    hood.position.y = 0.48;
    body.add(hood);
    const coat = mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.3, 12), "#ffd166");
    coat.position.y = 0.16;
    body.add(coat);
  }

  return {
    id: "mulbora",
    group,
    anchor,
    height: 0.7,
    update: (t) => {
      body.position.y = Math.abs(Math.sin(t * 1.6)) * 0.05;
      body.rotation.z = Math.sin(t * 1.1) * 0.05;
    },
    bounce: () => {
      group.userData.bounce = 1;
    },
  };
}

export function buildCritter(id: CritterId, look: MulboraLook = "none"): BuiltCritter {
  switch (id) {
    case "cat":
      return buildCat();
    case "dog":
      return buildDog();
    case "elephant":
      return buildElephant();
    case "gorilla":
      return buildGorilla();
    case "santa":
      return buildSanta();
    case "adult":
      return buildAdult();
    default:
      return buildMulbora(look);
  }
}

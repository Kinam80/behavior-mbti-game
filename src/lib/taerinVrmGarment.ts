/**
 * 👕 태린이 마을 — **몸에 맞춘 진짜 3D 의상** (v3.10.1).
 *
 * ## 왜 만들었나 (2026-12-15 사용자 제보 #19371)
 * "옷 선택 시 3D 의상이 제대로 갈아입혀지지 않고 기존 후드/바지 위에 파츠 조각이나 소품이 엉뚱하게 뜬다."
 *
 * 원인은 **VRM 기본 옷 메쉬를 그대로 둔 채 천 그림(map)만 갈아 끼운 것**이었습니다.
 * `*_Tops_01_CLOTH` 는 모자가 달린 **두꺼운 후드티**, `*_Bottoms_01_CLOTH` 는 **기본 바지**라
 * 어떤 옷을 골라도 실루엣은 후드티였고, 그 위에 얹은 장식 조각(넥타이·깃·단추)만 몸 밖에 떴습니다.
 *
 * ## 지금 방식 — 후드는 감추고, 피부를 재서 옷을 짓는다
 * ```
 * 1) VRM 기본 Tops·Bottoms 메쉬를 감춥니다(visible = false)  ← 후드 잔상 0
 * 2) `Body_00_SKIN` 정점을 **실측**해 몸통·다리 단면(높이별 가로/세로/앞뒤)을 뽑습니다
 * 3) 그 단면을 그대로 이어 붙인 **옷 통(loft)** 을 만들어 뼈에 답니다
 *    - 상의: 허리~목   (spine · chest 두 토막 — 몸을 숙여도 뜨지 않게)
 *    - 소매: 어깨→팔꿈치(upperArm) · 팔꿈치→손목(lowerArm)
 *    - 하의: 허리~사타구니(hips) · 사타구니→무릎(upperLeg) · 무릎→발목(lowerLeg)
 *    - 치마·망토·후드는 명세표(GarmentSpec)에 적힌 대로
 * ```
 * 추측 금지 — 단면은 언제나 `.vrm` 의 **피부 정점**에서 읽습니다(여자·남자 모델 모두 자동).
 * 옷 종류·색은 `taerinVrmLook.ts` 의 `OUTFIT_SPECS` 한 곳에만 적습니다.
 */

import * as THREE from "three";

/** 높이 하나의 단면 — 중심(cx, cz)과 가로·세로 반지름 */
export interface BodySlice {
  y: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
}

export interface BodyProfile {
  /** 옷 아래에서 읽은 피부 정점 수 — 0 이면 피부를 못 찾아 어림값을 쓴 것입니다(검사용) */
  vertices: number;
  skin: { topY: number; bottomY: number; halfWidth: number; frontZ: number; backZ: number };
  /** 몸통 — 아래(허리) → 위(어깨) */
  torso: BodySlice[];
  /** 한쪽 다리 — 아래(발목) → 위(사타구니) */
  legs: { left: BodySlice[]; right: BodySlice[] };
  /** 팔 두께(반지름) */
  arm: { upper: number; lower: number };
  /** 사타구니 높이 — 바지 위통과 다리 통의 경계 */
  crotchY: number;
  /** 발목 높이 */
  ankleY: number;
}

/** 옷 한 벌의 **모양** — 색은 `OUTFIT_SPECS` 의 천 색을 그대로 씁니다 */
export interface GarmentSpec {
  /** 소매 — none(민소매) · short(반팔) · long(긴팔) · puff(퍼프 반팔) */
  sleeve: "none" | "short" | "long" | "puff";
  /** 상의 기장 — waist(허리) · hip(엉덩이) · thigh(허벅지) */
  length: "waist" | "hip" | "thigh";
  /** 상의 여유 — slim(몸에 붙게) · loose(넉넉하게, 후드·잠옷) */
  fit?: "slim" | "loose";
  /** 하의 — pants(긴 바지) · crop(무릎) · shorts(반바지) · skirt(치마) · none(원피스) */
  bottom: "pants" | "crop" | "shorts" | "skirt" | "none";
  /** 치마 길이(모델 단위) */
  skirtLength?: number;
  /** 치마 퍼짐(1 = 허리 폭 그대로) */
  skirtFlare?: number;
  /** 등 뒤로 떨어지는 망토·코트 자락 길이(모델 단위, 없으면 안 만듭니다) */
  capeLength?: number;
  /** 망토 퍼짐 */
  capeFlare?: number;
  /** 뒤통수 뒤 후드 덩어리 */
  hood?: boolean;
}

/** 옷 색 한 벌 — 천 종류별로 나눠 둡니다 */
export interface GarmentPalette {
  top: string;
  topBand: string;
  topCollar: string;
  bottom: string;
  bottomBand: string;
  /** 소매 색 — 보통은 상의와 같고, 야구 점퍼처럼 배색이면 다릅니다 */
  sleeve?: string;
}

/** 옷을 지을 때 필요한 뼈 위치(모델 좌표) */
export interface GarmentAnchors {
  neckY: number;
  hipsY: number;
  chestY: number;
  shoulderY: number;
  /** 사타구니·발목 높이 — 바지 기장 */
  crotchY?: number;
  /** 옷 여유(모델 단위) — 이만큼 피부보다 크게 짓습니다 */
  padding?: number;
  /** 소매·바지 다리 뼈 위치 */
  arms: {
    left: { shoulder: Vec3; elbow: Vec3; wrist: Vec3 };
    right: { shoulder: Vec3; elbow: Vec3; wrist: Vec3 };
  };
}

export interface GarmentPiece {
  /** 붙일 뼈(taerinVrmLook 의 BoneKey) */
  bone: string;
  /** 붙은 조각 이름 — 검사·디버그용 */
  name: string;
  geometry: THREE.BufferGeometry;
  color: string;
  /** 투명도(망토는 살짝 비치게) */
  opacity?: number;
}

type Vec3 = [number, number, number];

/** 옷이 피부에서 떠 보이지 않을 만큼의 최소 여유 */
const PAD = 0.014;
/** 바지 다리 여유 — 두 다리 사이 틈이 메워지지 않게 더 얇게 */
const LEG_PAD = 0.008;

/* ==================================================================
 * 1) 몸 실측 — `Body_00_SKIN` 정점을 높이별 단면으로
 * ================================================================== */

/** 재질 이름이 이 메쉬의 것인지 — VRM 은 몸/옷/머리가 같은 정점 버퍼를 나눠 씁니다 */
function materialNames(mesh: THREE.Mesh): string[] {
  const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
  const list = Array.isArray(material) ? material : material ? [material] : [];
  return list.map((entry) => String((entry as THREE.Material & { name?: string }).name ?? ""));
}

/**
 * 피부 정점(모델 좌표, **바인드 포즈**) — 인덱스를 따라가 실제로 쓰는 정점만.
 *
 * VRM 은 몸·옷·머리카락이 한 정점 버퍼를 나눠 쓰므로 `geometry` 전체를 쓰면 전신 상자가 나옵니다.
 */
function skinPoints(model: THREE.Object3D): Float32Array {
  const inverse = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const points: number[] = [];
  const seen = new Set<string>();
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const names = materialNames(mesh);
    if (!names.some((name) => /Body_00_SKIN/i.test(name))) return;
    const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!geometry) return;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!position) return;
    const index = geometry.getIndex?.() ?? null;
    const matrix = new THREE.Matrix4().copy(mesh.matrixWorld).premultiply(inverse);
    const point = new THREE.Vector3();
    const push = (vertex: number) => {
      const key = `${vertex}`;
      if (seen.has(key)) return;
      seen.add(key);
      point.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
      points.push(point.x, point.y, point.z);
    };
    if (index) {
      for (let at = 0; at < index.count; at += 1) push(index.getX(at));
    } else {
      for (let at = 0; at < position.count; at += 1) push(at);
    }
  });
  return new Float32Array(points);
}

const BAND = 0.035;

interface SliceRange {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
}

function slicesFrom(
  points: Float32Array,
  yMin: number,
  yMax: number,
  accept: (x: number, y: number, z: number) => boolean,
  /** 세로(앞뒤) 반지름을 가로의 몇 배까지 허용할지 — 발·엉덩이의 튀는 값을 막습니다 */
  depthLimit = 1.35,
): BodySlice[] {
  const slices: BodySlice[] = [];
  for (let y = yMin; y < yMax; y += BAND) {
    const range: SliceRange = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, count: 0 };
    for (let at = 0; at < points.length; at += 3) {
      const x = points[at];
      const py = points[at + 1];
      const z = points[at + 2];
      if (py < y || py >= y + BAND) continue;
      if (!accept(x, py, z)) continue;
      range.minX = Math.min(range.minX, x);
      range.maxX = Math.max(range.maxX, x);
      range.minZ = Math.min(range.minZ, z);
      range.maxZ = Math.max(range.maxZ, z);
      range.count += 1;
    }
    if (range.count < 3) continue;
    const rx = (range.maxX - range.minX) / 2;
    const rz = Math.min((range.maxZ - range.minZ) / 2, rx * depthLimit);
    if (rx < 0.004) continue;
    slices.push({
      y: y + BAND / 2,
      cx: (range.minX + range.maxX) / 2,
      cz: (range.maxZ + range.minZ) / 2,
      rx,
      rz: Math.max(rz, rx * 0.55),
    });
  }
  return slices;
}

/**
 * 몸 실측 — 피부 정점에서 몸통·다리 단면과 팔 두께를 뽑습니다.
 * 피부를 못 찾으면(검사용 가짜 모델 등) 뼈 높이로 **어림값**을 만들고 `vertices: 0` 으로 알립니다.
 */
export function measureBodyProfile(
  model: THREE.Object3D,
  fallback: {
    hipsY: number;
    neckY: number;
    shoulderY: number;
    chestY: number;
    ankleY: number;
    legY?: number;
    /** 어깨 관절의 |x| — 팔이 몸에서 시작하는 자리 */
    shoulderX?: number;
  },
): BodyProfile {
  const points = skinPoints(model);
  const count = points.length / 3;

  if (count < 40) {
    /* 뼈 높이만으로 만든 어림 단면 — 옷은 그려지지만 "실측"은 아닙니다 */
    const torso: BodySlice[] = [];
    const steps = 8;
    for (let index = 0; index <= steps; index += 1) {
      const t = index / steps;
      const y = fallback.hipsY + (fallback.neckY - fallback.hipsY) * t;
      torso.push({ y, cx: 0, cz: -0.03, rx: 0.11 + 0.02 * Math.sin(Math.PI * t), rz: 0.085 });
    }
    const leg = (side: -1 | 1): BodySlice[] => [
      { y: fallback.ankleY, cx: side * 0.05, cz: 0.01, rx: 0.05, rz: 0.05 },
      { y: (fallback.ankleY + fallback.hipsY) / 2, cx: side * 0.06, cz: 0.0, rx: 0.075, rz: 0.07 },
      { y: fallback.hipsY - 0.16, cx: side * 0.07, cz: 0.0, rx: 0.09, rz: 0.085 },
    ];
    return {
      vertices: 0,
      skin: {
        topY: fallback.neckY,
        bottomY: fallback.ankleY,
        halfWidth: 0.15,
        frontZ: -0.12,
        backZ: 0.08,
      },
      torso,
      legs: { left: leg(-1), right: leg(1) },
      arm: { upper: 0.035, lower: 0.03 },
      crotchY: fallback.hipsY - 0.16,
      ankleY: fallback.ankleY,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let at = 0; at < points.length; at += 3) {
    minX = Math.min(minX, points[at]);
    maxX = Math.max(maxX, points[at]);
    minY = Math.min(minY, points[at + 1]);
    maxY = Math.max(maxY, points[at + 1]);
    minZ = Math.min(minZ, points[at + 2]);
    maxZ = Math.max(maxZ, points[at + 2]);
  }

  /* 팔 중심 — 어깨 바깥(|x| 0.25~0.40)에 뻗은 팔 통의 높이·앞뒤 */
  let sumY = 0;
  let sumZ = 0;
  let armCount = 0;
  for (let at = 0; at < points.length; at += 3) {
    const ax = Math.abs(points[at]);
    if (ax < 0.25 || ax > 0.4) continue;
    sumY += points[at + 1];
    sumZ += points[at + 2];
    armCount += 1;
  }
  const armY = armCount > 0 ? sumY / armCount : fallback.shoulderY;
  const armZ = armCount > 0 ? sumZ / armCount : 0;

  /* 사타구니 — **다리 뼈(UpperLeg) 높이에서 조금 아래**.
     픽셀에서 찾으려던 예전 방식은 허리·엉덩이의 정점에 속아 값이 흔들렸습니다(2026-12-15 눈으로 확인:
     바지 위통이 무릎까지 내려가 치마처럼 보임). 뼈는 모델마다 정확하므로 그 값을 씁니다. */
  const legY = fallback.legY ?? fallback.hipsY - 0.05;
  const crotchY = Math.max(minY + 0.25, Math.min(fallback.hipsY - 0.04, legY - 0.075));

  /* 몸통 단면 — 어깨에서 **팔뚝**이 섞이지 않게 합니다(섞이면 옷에 날개 같은 선반이 생깁니다) */
  const armR = 0.045;
  const torso = slicesFrom(
    points,
    fallback.hipsY - 0.06,
    Math.min(fallback.neckY + 0.04, maxY),
    (x, y, z) =>
      Math.abs(x) <= 0.2 &&
      !(Math.abs(x) > 0.118 && Math.abs(y - armY) < armR * 1.8 && Math.abs(z - armZ) < armR * 1.8),
    1.3,
  );

  const legs = {
    left: slicesFrom(points, minY + 0.01, crotchY + 0.02, (x) => x < -0.006, 1.3),
    right: slicesFrom(points, minY + 0.01, crotchY + 0.02, (x) => x > 0.006, 1.3),
  };

  /* 팔 두께 — 어깨에서 바깥쪽으로 뻗은 부분(바인드 포즈 T포즈)의 세로·앞뒤 폭 */
  const shoulderX = fallback.shoulderX ?? Math.abs(minX) * 0.2 + 0.1;
  const armRadius = (from: number, to: number): number => {
    let ay0 = Infinity;
    let ay1 = -Infinity;
    let az0 = Infinity;
    let az1 = -Infinity;
    let hits = 0;
    for (let at = 0; at < points.length; at += 3) {
      const ax = Math.abs(points[at]);
      if (ax < from || ax > to) continue;
      ay0 = Math.min(ay0, points[at + 1]);
      ay1 = Math.max(ay1, points[at + 1]);
      az0 = Math.min(az0, points[at + 2]);
      az1 = Math.max(az1, points[at + 2]);
      hits += 1;
    }
    if (hits < 6) return 0;
    /* 🐞 v3.10.1 — 팔 두께는 **좁은 쪽**을 씁니다.
       두 방향을 더해 평균 내면 몸통 옆면·옷자락 정점이 섞여 두께가 5배로 부풀었습니다
       (실측 0.16 → 소매가 32cm '날개'가 됨). */
    return Math.min(0.07, Math.max(0.022, Math.min(ay1 - ay0, az1 - az0) / 2));
  };
  /* 어깨 쪽 팔뚝은 손목보다 훨씬 두껍습니다 — 소매가 팔을 덮으려면 **어깨 쪽 두께**를 써야 합니다.
     (예전엔 앞팔 두께만 재서 소매가 팔 속에 파묻혔습니다 — 2026-12-15 눈으로 확인) */
  const armUpper = armRadius(shoulderX + 0.05, shoulderX + 0.16);
  const armLower = armRadius(shoulderX + 0.26, shoulderX + 0.4);

  return {
    vertices: count,
    skin: { topY: maxY, bottomY: minY, halfWidth: Math.max(Math.abs(minX), Math.abs(maxX)), frontZ: minZ, backZ: maxZ },
    torso,
    legs,
    arm: {
      upper: armUpper || 0.035,
      lower: armLower || armUpper * 0.86 || 0.03,
    },
    crotchY,
    ankleY: minY,
  };
}

/* ==================================================================
 * 2) 단면 읽기 — 옷 장식을 **피부 표면**에 붙이는 자리
 * ================================================================== */

/** 높이 y 의 단면(선형 보간). 없으면 가장 가까운 단면 */
export function sliceAt(slices: BodySlice[], y: number): BodySlice | null {
  if (!slices.length) return null;
  if (y <= slices[0].y) return slices[0];
  const last = slices[slices.length - 1];
  if (y >= last.y) return last;
  for (let index = 1; index < slices.length; index += 1) {
    const a = slices[index - 1];
    const b = slices[index];
    if (y > b.y) continue;
    const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
    return {
      y,
      cx: a.cx + (b.cx - a.cx) * t,
      cz: a.cz + (b.cz - a.cz) * t,
      rx: a.rx + (b.rx - a.rx) * t,
      rz: a.rz + (b.rz - a.rz) * t,
    };
  }
  return last;
}

/** 몸 앞면 z (모델은 -Z 를 봅니다) */
export function bodyFront(profile: BodyProfile, y: number, pad = PAD): number {
  const slice = sliceAt(profile.torso, y);
  return slice ? slice.cz - slice.rz - pad : -0.13;
}

/** 몸 뒷면 z */
export function bodyBack(profile: BodyProfile, y: number, pad = PAD): number {
  const slice = sliceAt(profile.torso, y);
  return slice ? slice.cz + slice.rz + pad : 0.09;
}

/** 높이 y 의 몸 반폭 */
export function bodyHalf(profile: BodyProfile, y: number, pad = 0): number {
  const slice = sliceAt(profile.torso, y);
  return slice ? slice.rx + pad : 0.11;
}

/* ==================================================================
 * 3) 옷 통(loft) 만들기 — 단면을 그대로 이어 붙입니다
 * ================================================================== */

export interface LoftOptions {
  /** 둘레 분할(기본 24 — 폰에서도 가볍습니다) */
  segments?: number;
  /** 위·아래를 막을지(밑단이 뚫려 보이지 않게) */
  capTop?: boolean;
  capBottom?: boolean;
  /** 일부만 그릴 때(망토) — 각도(라디안). 0 = +X, π/2 = 뒤(+Z) */
  angleFrom?: number;
  angleTo?: number;
}

/**
 * 높이별 타원 단면을 이어 붙인 **옷 통**.
 * 단면은 `BodySlice`(실측)라 몸에 딱 맞고, 위아래를 막으면 밑단이 뚫려 보이지 않습니다.
 */
export function loftGeometry(rings: BodySlice[], options: LoftOptions = {}): THREE.BufferGeometry {
  const segments = Math.max(6, options.segments ?? 24);
  const open = options.angleFrom !== undefined || options.angleTo !== undefined;
  const from = options.angleFrom ?? 0;
  const to = options.angleTo ?? Math.PI * 2;
  const span = to - from;
  const columns = open ? segments + 1 : segments;
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  rings.forEach((ring, row) => {
    for (let column = 0; column < columns; column += 1) {
      const t = column / segments;
      const angle = from + span * t;
      positions.push(ring.cx + Math.cos(angle) * ring.rx, ring.y, ring.cz + Math.sin(angle) * ring.rz);
      uvs.push(t, row / Math.max(1, rings.length - 1));
    }
  });

  const quads = open ? segments : columns;
  for (let row = 0; row < rings.length - 1; row += 1) {
    for (let column = 0; column < quads; column += 1) {
      const next = open ? column + 1 : (column + 1) % columns;
      const a = row * columns + column;
      const b = row * columns + next;
      const c = (row + 1) * columns + column;
      const d = (row + 1) * columns + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  /* 위·아래 막기 — 뚫린 밑단으로 몸속이 보이지 않게(중심점 하나로 부채꼴) */
  const cap = (ring: BodySlice | undefined, rowStart: number, flip: boolean) => {
    if (!ring) return;
    const center = positions.length / 3;
    positions.push(ring.cx, ring.y, ring.cz);
    uvs.push(0.5, flip ? 1 : 0);
    for (let column = 0; column < quads; column += 1) {
      const next = open ? column + 1 : (column + 1) % columns;
      const a = rowStart + column;
      const b = rowStart + next;
      if (flip) indices.push(center, a, b);
      else indices.push(center, b, a);
    }
  };
  if (options.capTop) cap(rings[rings.length - 1], (rings.length - 1) * columns, true);
  if (options.capBottom) cap(rings[0], 0, false);

  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 두 점을 잇는 **원기둥 통** — 소매·바지 다리.
 * 시작 반지름과 끝 반지름을 다르게 주면 팔·다리처럼 자연스럽게 좁아집니다.
 */
export function tubeGeometry(
  from: Vec3,
  to: Vec3,
  r0: number,
  r1: number,
  segments = 18,
  bulge = 1,
): THREE.BufferGeometry {
  const a = new THREE.Vector3(from[0], from[1], from[2]);
  const b = new THREE.Vector3(to[0], to[1], to[2]);
  const direction = b.clone().sub(a);
  const length = Math.max(1e-4, direction.length());
  /* 단면 4개로 부드럽게 — 끝은 **막지 않습니다**(막으면 소매 끝이 납작한 판처럼 보입니다) */
  const rings: BodySlice[] = [];
  for (let index = 0; index <= 3; index += 1) {
    const t = index / 3;
    const radius = lerp(r0, r1, t) * (1 + (bulge - 1) * Math.sin(Math.PI * t));
    rings.push({ y: -length / 2 + length * t, cx: 0, cz: 0, rx: radius, rz: radius });
  }
  const geometry = loftGeometry(rings, { segments });
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  geometry.applyQuaternion(quaternion);
  geometry.translate(a.x + (b.x - a.x) / 2, a.y + (b.y - a.y) / 2, a.z + (b.z - a.z) / 2);
  return geometry;
}

/* ==================================================================
 * 4) 옷 짓기 — GarmentSpec 한 칸이면 여기서 조각이 나옵니다
 * ================================================================== */

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 높이 사이의 몸통 단면을 옷 여유만큼 키워 이어 붙입니다 */
function torsoRings(
  profile: BodyProfile,
  fromY: number,
  toY: number,
  padding: number,
  steps = 8,
): BodySlice[] {
  const rings: BodySlice[] = [];
  const top = sliceAt(profile.torso, toY);
  const bottom = sliceAt(profile.torso, fromY);
  if (!top || !bottom) return rings;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const y = lerp(fromY, toY, t);
    const slice = sliceAt(profile.torso, y) ?? bottom;
    rings.push({
      y,
      cx: slice.cx,
      cz: slice.cz,
      rx: slice.rx + padding,
      rz: slice.rz + padding,
    });
  }
  return rings;
}

/** 한쪽 다리 단면을 발목~사타구니 사이에서 뽑습니다 */
function legRings(
  slices: BodySlice[],
  fromY: number,
  toY: number,
  padding: number,
  steps = 6,
): BodySlice[] {
  const rings: BodySlice[] = [];
  if (!slices.length) return rings;
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    const y = lerp(fromY, toY, t);
    const slice = sliceAt(slices, y);
    if (!slice) continue;
    rings.push({ y, cx: slice.cx, cz: slice.cz, rx: slice.rx + padding, rz: slice.rz + padding });
  }
  return rings;
}

/**
 * 옷 한 벌의 3D 조각들을 만듭니다.
 *
 * 색은 `palette`(OUTFIT_SPECS 의 천 색)에서만 오고, 모양은 `spec` 하나로 정해집니다 —
 * 새 옷을 넣을 때 이 파일을 고칠 일은 없습니다.
 */
export function buildGarment(
  spec: GarmentSpec,
  profile: BodyProfile,
  palette: GarmentPalette,
  anchors: GarmentAnchors,
): GarmentPiece[] {
  const pieces: GarmentPiece[] = [];
  const padding = anchors.padding ?? PAD;
  /* 상의는 바지 **바깥**으로 — 겹치는 자리에서 z-파이팅(줄무늬)이 생기지 않게 */
  const topPad = padding + 0.004;
  const bottomPad = Math.max(0.008, padding - 0.004);
  const loose = spec.fit === "loose" ? 0.022 : 0;

  /* ---------------- 상의 ---------------- */
  const bottomY =
    spec.length === "waist"
      ? anchors.hipsY + 0.045
      : spec.length === "thigh"
        ? anchors.hipsY - 0.2
        : anchors.hipsY - 0.02;
  const neckTop = anchors.neckY - 0.015;
  const splitY = Math.max(bottomY + 0.06, Math.min(anchors.chestY, neckTop - 0.08));

  const lower = torsoRings(profile, bottomY, splitY + 0.02, topPad + loose, 5);
  if (lower.length >= 2) {
    pieces.push({
      bone: "spine",
      name: "garment:top-lower",
      geometry: loftGeometry(lower, { capBottom: true }),
      color: palette.top,
    });
    /* 밑단 고무단 — 살짝 어두운 띠 */
    const hem = lower.slice(0, 2).map((ring) => ({ ...ring }));
    if (hem.length === 2) {
      pieces.push({
        bone: "spine",
        name: "garment:top-hem",
        geometry: loftGeometry(hem, { capBottom: true }),
        color: palette.topBand,
      });
    }
  }

  const upper = torsoRings(profile, splitY, neckTop, topPad + loose, 6);
  if (upper.length >= 2) {
    /* 🐞 v3.10.1 — 목선은 **목 폭**으로 좁혀 내려갑니다.
       실측 단면을 그대로 이으면 어깨 끝(0.10)에서 목(0.03)으로 갑자기 꺾여
       **옷걸이 같은 선반**이 생겼습니다(2026-12-15 눈으로 확인). */
    const neck = sliceAt(profile.torso, neckTop) ?? upper[upper.length - 1];
    const neckRx = Math.min(neck.rx, bodyHalf(profile, anchors.chestY) * 0.62) + 0.006;
    const neckRz = Math.min(neck.rz, neckRx * 0.8) + 0.006;
    for (let index = Math.max(0, upper.length - 3); index < upper.length; index += 1) {
      const t = (index - (upper.length - 3)) / 2; /* 0 → 1 (마지막 링) */
      const ring = upper[index];
      const k = Math.min(1, 0.35 + 0.65 * t);
      ring.rx = lerp(ring.rx, neckRx, k);
      ring.rz = lerp(ring.rz, neckRz, k);
    }
    pieces.push({
      bone: "chest",
      name: "garment:top-upper",
      geometry: loftGeometry(upper, { capTop: false }),
      color: palette.top,
    });
  }
  /* 목깃 — 목 둘레를 한 바퀴 도는 띠 */
  const collar = sliceAt(profile.torso, neckTop);
  if (collar) {
    const ring = (grow: number, y: number): BodySlice => ({
      y,
      cx: collar.cx,
      cz: collar.cz,
      rx: collar.rx * 0.88 + grow,
      rz: collar.rz * 0.82 + grow,
    });
    pieces.push({
      bone: "chest",
      name: "garment:collar",
      geometry: loftGeometry([ring(0.008, neckTop + 0.004), ring(0.01, neckTop - 0.03)], {
        segments: 24,
        capTop: true,
        capBottom: false,
      }),
      color: palette.topCollar,
    });
  }

  /* ---------------- 소매 ---------------- */
  const sleeveColor = palette.sleeve ?? palette.top;
  const sleeveSpec = spec.sleeve;
  if (sleeveSpec !== "none") {
    const armPad = padding * 0.55 + loose * 0.5;
    for (const side of ["left", "right"] as const) {
      const arm = anchors.arms[side];
      const bone = side === "left" ? "leftUpperArm" : "rightUpperArm";
      const lowerBone = side === "left" ? "leftLowerArm" : "rightLowerArm";
      const upperR = profile.arm.upper + armPad;
      const lowerR = profile.arm.lower + armPad * 0.9;
      const cuffR = profile.arm.lower + armPad * 0.7;

      /**
       * 🐞 v3.10.1 — 소매는 **높이별 단면(loft)** 으로 짓습니다.
       * 처음엔 원기둥을 회전시켜 붙였는데, 팔이 아래로 내려온 자세에서는 원기둥이
       * 납작한 판처럼 서서 팔이 뚫고 나왔습니다(2026-12-15 눈으로 확인).
       * 옷 통과 같은 방식(단면 잇기)이라 몸통 옷과 이음매 없이 붙습니다.
       */
      const armRings = (fromT: number, toT: number, r0: number, r1: number, steps = 4): BodySlice[] => {
        const rings: BodySlice[] = [];
        /* 어깨 → 팔꿈치 → 손목 길을 따라 (0 = 어깨, 1 = 손목) */
        const at = (t: number): Vec3 => {
          if (t <= 0.5) {
            const k = t / 0.5;
            return [lerp(arm.shoulder[0], arm.elbow[0], k), lerp(arm.shoulder[1], arm.elbow[1], k), lerp(arm.shoulder[2], arm.elbow[2], k)];
          }
          const k = (t - 0.5) / 0.5;
          return [lerp(arm.elbow[0], arm.wrist[0], k), lerp(arm.elbow[1], arm.wrist[1], k), lerp(arm.elbow[2], arm.wrist[2], k)];
        };
        for (let index = 0; index <= steps; index += 1) {
          const t = lerp(fromT, toT, index / steps);
          const point = at(t);
          const radius = lerp(r0, r1, index / steps);
          rings.push({ y: point[1], cx: point[0], cz: point[2], rx: radius, rz: radius });
        }
        /* y 가 위→아래로 가도록(위에서 아래로) 정렬 — loft 는 순서대로 이어 붙입니다 */
        return rings;
      };

      if (sleeveSpec === "short") {
        pieces.push({
          bone,
          name: `garment:sleeve-${side}`,
          geometry: loftGeometry(armRings(-0.22, 0.34, upperR + 0.022, lerp(upperR, lowerR, 0.7), 5), {}),
          color: sleeveColor,
        });
        continue;
      }
      if (sleeveSpec === "puff") {
        pieces.push({
          bone,
          name: `garment:sleeve-${side}`,
          geometry: loftGeometry(armRings(-0.22, 0.4, upperR + 0.026, lerp(upperR, lowerR, 0.6), 5), {}),
          color: sleeveColor,
        });
        continue;
      }
      /* 긴팔 — 어깨~팔꿈치(upperArm) · 팔꿈치~손목(lowerArm), 팔꿈치에서 겹치게 */
      pieces.push({
        bone,
        name: `garment:sleeve-${side}`,
        geometry: loftGeometry(armRings(-0.22, 0.56, upperR + 0.02, lerp(lowerR, cuffR, 0.5), 5), {}),
        color: sleeveColor,
      });
      pieces.push({
        bone: lowerBone,
        name: `garment:sleeve-lower-${side}`,
        geometry: loftGeometry(armRings(0.44, 1.02, lowerR, cuffR, 4), {}),
        color: sleeveColor,
      });
    }
  }

  /* ---------------- 하의 ---------------- */
  if (spec.bottom === "skirt" || spec.bottom === "none") {
    const length = spec.skirtLength ?? (spec.bottom === "none" ? 0.3 : 0.22);
    const flare = spec.skirtFlare ?? 1.55;
    const waistY = anchors.hipsY + 0.06;
    const top = sliceAt(profile.torso, waistY);
    if (top) {
      const rings: BodySlice[] = [
        { y: waistY, cx: top.cx, cz: top.cz, rx: top.rx + padding, rz: top.rz + padding },
        {
          y: waistY - length * 0.35,
          cx: top.cx,
          cz: top.cz,
          rx: (top.rx + padding) * (1 + (flare - 1) * 0.35),
          rz: (top.rz + padding) * (1 + (flare - 1) * 0.35),
        },
        {
          y: waistY - length * 0.72,
          cx: top.cx,
          cz: top.cz,
          rx: (top.rx + padding) * (1 + (flare - 1) * 0.78),
          rz: (top.rz + padding) * (1 + (flare - 1) * 0.78),
        },
        { y: waistY - length, cx: top.cx, cz: top.cz, rx: (top.rx + padding) * flare, rz: (top.rz + padding) * flare },
      ];
      pieces.push({
        bone: "hips",
        name: "garment:skirt",
        geometry: loftGeometry(rings, { capBottom: true, capTop: false }),
        color: palette.bottom,
      });
      /* 허리 띠 */
      pieces.push({
        bone: "hips",
        name: "garment:waist",
        geometry: loftGeometry(
          [
            { y: waistY + 0.02, cx: top.cx, cz: top.cz, rx: top.rx + padding + 0.003, rz: top.rz + padding + 0.003 },
            { y: waistY - 0.03, cx: top.cx, cz: top.cz, rx: top.rx + padding + 0.003, rz: top.rz + padding + 0.003 },
          ],
          { capTop: true },
        ),
        color: palette.bottomBand,
      });
    }
  } else {
    /* 바지 — 허리~사타구니 통 + 다리 두 개(위·아래를 나눠 팔·무릎이 굽어도 뜨지 않게) */
    const waistY = anchors.hipsY + 0.05;
    const crotchY = anchors.crotchY ?? profile.crotchY;
    const hipRings = torsoRings(profile, crotchY + 0.02, waistY, bottomPad, 3);
    if (hipRings.length >= 2) {
      pieces.push({
        bone: "hips",
        name: "garment:hip",
        geometry: loftGeometry(hipRings, { capTop: true }),
        color: palette.bottom,
      });
    }
    const endY =
      spec.bottom === "pants"
        ? profile.ankleY + 0.03
        : spec.bottom === "crop"
          ? lerp(profile.ankleY, profile.crotchY, 0.42)
          : lerp(profile.crotchY, profile.ankleY, 0.42);
    for (const side of ["left", "right"] as const) {
      const slices = profile.legs[side];
      const bone = side === "left" ? "leftUpperLeg" : "rightUpperLeg";
      const lowerBone = side === "left" ? "leftLowerLeg" : "rightLowerLeg";
      const kneeY = lerp(profile.crotchY, profile.ankleY, 0.5);
      if (endY < kneeY) {
        /* 무릎 아래까지 — 위·아래 두 토막(무릎에서 겹쳐 틈이 생기지 않게) */
        const upperLeg = legRings(slices, kneeY - 0.03, crotchY + 0.02, LEG_PAD, 3);
        if (upperLeg.length >= 2) {
          pieces.push({
            bone,
            name: `garment:leg-${side}`,
            geometry: loftGeometry(upperLeg, { capTop: true }),
            color: palette.bottom,
          });
        }
        const lowerLeg = legRings(slices, endY, kneeY + 0.04, LEG_PAD, 4);
        if (lowerLeg.length >= 2) {
          pieces.push({
            bone: lowerBone,
            name: `garment:leg-lower-${side}`,
            geometry: loftGeometry(lowerLeg, { capBottom: true }),
            color: palette.bottom,
          });
        }
      } else {
        const leg = legRings(slices, endY, crotchY + 0.02, LEG_PAD, 4);
        if (leg.length >= 2) {
          pieces.push({
            bone,
            name: `garment:leg-${side}`,
            geometry: loftGeometry(leg, { capTop: true, capBottom: true }),
            color: palette.bottom,
          });
        }
      }
    }
  }

  /* ---------------- 망토·코트 자락 ---------------- */
  if (spec.capeLength && spec.capeLength > 0.05) {
    const top = anchors.shoulderY + 0.01;
    const bottom = top - spec.capeLength;
    const flare = spec.capeFlare ?? 1.2;
    const rings: BodySlice[] = [];
    for (let index = 0; index <= 4; index += 1) {
      const t = index / 4;
      const y = lerp(top, bottom, t);
      const slice = sliceAt(profile.torso, y) ?? sliceAt(profile.torso, anchors.chestY);
      if (!slice) continue;
      rings.push({
        y,
        cx: slice.cx,
        cz: slice.cz + 0.02,
        rx: (slice.rx + padding) * (1 + 0.16 * t * flare),
        rz: (slice.rz + padding) * (1 + 0.3 * t * flare),
      });
    }
    if (rings.length >= 2) {
      pieces.push({
        bone: "chest",
        name: "garment:cape",
        geometry: loftGeometry(rings, {
          segments: 20,
          angleFrom: Math.PI * 0.18,
          angleTo: Math.PI * 0.82,
        }),
        color: palette.top,
        opacity: 1,
      });
    }
  }

  /* ---------------- 후드 (오버핏 후드·동물 잠옷) ---------------- */
  if (spec.hood) {
    /* 목 뒤로 접힌 후드 — 얼굴을 가리지 않게 **뒤통수 뒤**에만 둡니다 */
    const back = bodyBack(profile, anchors.shoulderY, padding + 0.01);
    const half = bodyHalf(profile, anchors.shoulderY, 0.04);
    const geometry = new THREE.SphereGeometry(1, 22, 14);
    geometry.scale(half * 1.05, 0.062, 0.052);
    geometry.translate(0, anchors.neckY - 0.02, back + 0.03);
    pieces.push({ bone: "chest", name: "garment:hood", geometry, color: palette.topBand });
  }

  return pieces;
}

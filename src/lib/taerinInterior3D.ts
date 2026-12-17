/**
 * 🏛️ 태린이 마을 — 건물 안 3D 공간 (v3.7.0).
 *
 * 2D 창만 띄우던 공동 작업실·제련소·학교·오락실·관리실을 **걸어 다니는 3D 방**으로 바꿉니다.
 * - 방 **왼쪽 벽에 문**이 있고, 문으로 걸어가면 밖(마을)으로 나갑니다(위 `← 나가기` 도 그대로).
 * - 안쪽 **NPC 데스크**에 다가가 `[말 걸기]` 를 누르면 그 건물의 원래 기능(제작·시험·오락실·관리)이 열립니다.
 * - 아바타는 마을과 같은 인형(`buildAvatarFigure`)이라 옷·소품이 그대로 보입니다.
 */

import * as THREE from "three";
import { buildAvatarFigure, type Figure } from "./taerinWorldArt";
import { mountVrmAvatar } from "./taerinVrm";
import { isMobileLike, scenePixelRatio } from "./taerinPerf";
import type { AvatarParts } from "./taerinAvatar";
import { figurePose, poseById, REST_VALUES, blendPose } from "./taerinPoses";
import { nearestSeat, type SeatSpot } from "./taerinSeat";
import { strideForSpeed } from "./taerinWalkSpeed";

export type InteriorKind = "craft" | "forge" | "school" | "arcade" | "admin" | "shop";

/**
 * 🪑 v3.9.7 — 건물 안 의자 자리(모든 건물이 같은 세 자리).
 * 화면의 '앉기' 판정(`nearestSeat`)과 의자 3D 가 **같은 좌표**를 씁니다.
 */
export const INTERIOR_SEATS: readonly SeatSpot[] = [
  { id: "chair-left", kind: "chair", label: "의자", x: -2.6, z: 1.2, heading: Math.PI },
  { id: "chair-right", kind: "chair", label: "의자", x: 2.6, z: 1.2, heading: Math.PI },
  { id: "chair-center", kind: "chair", label: "의자", x: 0, z: 1.8, heading: Math.PI },
];

export interface InteriorNpc {
  id: string;
  name: string;
  emoji: string;
  /** 데스크 앞에서 누르면 열리는 기능 이름 */
  action: string;
  /** NPC가 서는 자리 */
  x: number;
  z: number;
  parts: AvatarParts;
}

export interface InteriorDef {
  id: InteriorKind;
  name: string;
  emoji: string;
  desc: string;
  accent: string;
  wallpaper: string;
  floor: string;
  npcs: InteriorNpc[];
  /** 데스크·작업대 위에 놓을 소품 이름 */
  props: { emoji: string; label: string; x: number; z: number }[];
}

function npcParts(outfit: string, color: string, hair: string, hairColor: string, accessory = "none", back = "none"): AvatarParts {
  return {
    gender: "girl",
    skin: "peach",
    hair,
    hairColor,
    eyes: "sparkle",
    mouth: "smile",
    outfit,
    outfitColor: color,
    accessory,
    face: "none",
    back,
    hand: "none",
    background: "sky",
  };
}

/** 건물마다 다른 방 — NPC 이름·옷·소품이 서로 다릅니다. */
export const INTERIORS: Record<InteriorKind, InteriorDef> = {
  craft: {
    id: "craft",
    name: "공동 작업실",
    emoji: "🔨",
    desc: "채집한 재료로 가구·전자제품을 만드는 작업실",
    accent: "#b07a48",
    wallpaper: "#f3e2c8",
    floor: "#c99a62",
    npcs: [
      {
        id: "maker",
        name: "강 장인",
        emoji: "🧑‍🔧",
        action: "제작 창 열기",
        x: -0.6,
        z: -2.35,
        parts: npcParts("overalls", "navy", "short", "ash", "cap"),
      },
      {
        id: "forge",
        name: "불꽃 대장",
        emoji: "⚒️",
        action: "제련소 열기",
        x: 1.5,
        z: -2.35,
        parts: npcParts("gym", "red", "dandy", "black", "none"),
      },
    ],
    props: [
      { emoji: "🔨", label: "망치", x: -2.2, z: -2.2 },
      { emoji: "🪵", label: "나무", x: -2.9, z: -2.4 },
      { emoji: "⚙️", label: "톱니", x: 2.6, z: -2.3 },
    ],
  },
  forge: {
    id: "forge",
    name: "강화소",
    emoji: "⚒️",
    desc: "무기·방어구를 달구어 강화하는 불꽃 방",
    accent: "#e0663f",
    wallpaper: "#3c3744",
    floor: "#6b5b4c",
    npcs: [
      {
        id: "forge",
        name: "불꽃 대장",
        emoji: "⚒️",
        action: "제련소 열기",
        x: 0,
        z: -2.35,
        parts: npcParts("gym", "red", "dandy", "black", "none"),
      },
    ],
    props: [
      { emoji: "🔥", label: "화로", x: -2.2, z: -2.2 },
      { emoji: "⚔️", label: "검", x: 2.2, z: -2.2 },
    ],
  },
  school: {
    id: "school",
    name: "학교 교실",
    emoji: "🏫",
    desc: "4교시 시험을 보는 교실 — 선생님께 말을 걸면 시험이 시작돼요",
    accent: "#4f7fd6",
    wallpaper: "#eef5ff",
    floor: "#d9b98c",
    npcs: [
      {
        id: "teacher",
        name: "민 선생님",
        emoji: "👩‍🏫",
        action: "시험 보러 가기",
        x: 0,
        z: -2.4,
        parts: npcParts("cardigan", "cream", "bob", "brown", "glasses"),
      },
    ],
    props: [
      { emoji: "📝", label: "칠판", x: 0, z: -3.1 },
      { emoji: "📚", label: "책", x: -2.4, z: -2.1 },
      { emoji: "✏️", label: "연필", x: 2.4, z: -2.1 },
    ],
  },
  arcade: {
    id: "arcade",
    name: "오락실",
    emoji: "🕹️",
    desc: "추억의 오락기 — 주인에게 말을 걸면 play.hancum.com 이 열려요",
    accent: "#8a5fd6",
    wallpaper: "#241f3c",
    floor: "#3b3358",
    npcs: [
      {
        id: "owner",
        name: "사촌 오락실 주인",
        emoji: "🕹️",
        action: "오락실 열기",
        x: 0,
        z: -2.35,
        parts: npcParts("hoodie", "violet", "wolf", "black", "headphones"),
      },
    ],
    props: [
      { emoji: "🕹️", label: "오락기", x: -2.2, z: -2.2 },
      { emoji: "🎈", label: "풍선", x: 2.3, z: -2.3 },
    ],
  },
  shop: {
    id: "shop",
    name: "마을 상점",
    emoji: "🛒",
    desc: "별 상점·우정 상점·검은별 교환소가 모두 모인 곳",
    accent: "#d6a63f",
    wallpaper: "#fff4dc",
    floor: "#c9a06a",
    npcs: [
      {
        id: "shop",
        name: "상점 주인",
        emoji: "🛒",
        action: "상점 열기",
        x: -0.7,
        z: -2.35,
        parts: npcParts("cardigan", "butter", "bob", "caramel", "ribbon"),
      },
      {
        id: "exchange",
        name: "교환소 담당",
        emoji: "★",
        action: "교환소 열기",
        x: 1.4,
        z: -2.35,
        parts: npcParts("coat", "navy", "swept", "black", "none"),
      },
    ],
    props: [
      { emoji: "⭐", label: "별", x: -2.2, z: -2.2 },
      { emoji: "💗", label: "하트", x: 2.3, z: -2.2 },
      { emoji: "🧺", label: "진열대", x: 0, z: 1.8 },
    ],
  },
  admin: {
    id: "admin",
    name: "마을 관리실",
    emoji: "🛡️",
    desc: "마을을 지키는 관리실 — 관리자에게 말을 걸면 관리 창이 열려요",
    accent: "#2f7cf6",
    wallpaper: "#e8eef8",
    floor: "#8d99ab",
    npcs: [
      {
        id: "admin",
        name: "마을 관리자",
        emoji: "🛡️",
        action: "관리실 열기",
        x: 0,
        z: -2.35,
        parts: npcParts("coat", "black", "swept", "silver", "cap"),
      },
    ],
    props: [
      { emoji: "🗺️", label: "마을 지도", x: 0, z: -3.1 },
      { emoji: "📋", label: "명부", x: -2.2, z: -2.2 },
    ],
  },
};

export const INTERIOR_HALF_X = 4.4;
export const INTERIOR_HALF_Z = 3.4;
export const DOOR_Z = 0;
export const DOOR_X = -INTERIOR_HALF_X;
export const EXIT_RADIUS = 0.95;

export function interiorDef(kind: string): InteriorDef {
  return INTERIORS[(kind as InteriorKind) in INTERIORS ? (kind as InteriorKind) : "craft"];
}

/** 문 앞인지 — 문으로 걸어 나가는 판정 */
export function atExit(x: number, z: number): boolean {
  return x < -INTERIOR_HALF_X + EXIT_RADIUS && Math.abs(z - DOOR_Z) < 1.05;
}

/** 데스크 앞인지 — NPC 한 명의 자리 기준 */
export function nearNpc(npc: InteriorNpc, x: number, z: number, radius = 2.0): boolean {  const deskX = npc.x;
  const deskZ = npc.z + 0.9;
  return Math.hypot(x - deskX, z - deskZ) <= radius;
}

function part(color: string, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function labelPlate(text: string, color: string, width = 2.4): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(20, 28, 48, 0.86)";
    ctx.beginPath();
    ctx.roundRect(4, 4, 504, 120, 28);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = "bold 58px 'Noto Sans KR', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 256, 68);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width / 4),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  return mesh;
}

export interface InteriorOptions {
  canvas: HTMLCanvasElement;
  kind: InteriorKind;
  avatar: AvatarParts;
  reducedMotion?: boolean;
  /** 문으로 나가면 */
  onExit: () => void;
  /** 데스크에서 [말 걸기] */
  onDesk: (npc: InteriorNpc) => void;
  /** 가까운 NPC가 바뀔 때(화면 버튼 표시) */
  onNear?: (npc: InteriorNpc | null) => void;
  /** 🪑 v3.9.7 — 가까운 의자가 바뀔 때(모든 맵 공통 '앉기' 칩) */
  onSeat?: (seat: SeatSpot | null) => void;
  /** 🧍 v3.8.0 — VRM 아바타 쓰기(기본 켜짐) */
  vrm?: boolean;
}

export interface Interior3D {
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setIntents: (right: number, forward: number) => void;
  walkToPointer: (ndcX: number, ndcY: number) => void;
  orbit: (dx: number, dy: number) => void;
  setPose: (id: string) => boolean;
  interact: () => boolean;
  nearest: () => InteriorNpc | null;
  /** 🪑 v3.9.7 — 반경 안의 의자(없으면 null) */
  nearestSeat: () => SeatSpot | null;
  /** 🪑 v3.9.7 — 의자로 걸어가 앉습니다(앉은 자리에서 `stand` 로 일어섭니다) */
  sit: (seatId?: string) => boolean;
  /** 🪑 v3.9.7 — 바닥의 한 점으로 걸어갑니다(검사·안내용) */
  goTo: (x: number, z: number) => void;
  playerPose: () => { x: number; z: number; heading: number; walking: boolean };
  dispose: () => void;
}

export function createInterior(options: InteriorOptions): Interior3D {
  const def = interiorDef(options.kind);
  const { canvas } = options;
  const reduced = options.reducedMotion ?? false;

  /* ⚡ v3.9.0 — 폰은 pixelRatio 1.5 상한 · MSAA 끔. */
  const mobile = isMobileLike();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false });
  renderer.setPixelRatio(scenePixelRatio(window.devicePixelRatio || 1, mobile));
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 640, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(def.id === "arcade" ? "#171428" : "#cfe3ff");
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.15);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0d8, 1.1);
  key.position.set(3, 7, 4);
  scene.add(key);
  const warm = new THREE.PointLight(0xffd9a0, 0.7, 14);
  warm.position.set(0, 2.6, 0.6);
  scene.add(warm);

  /* ---------- 방 ---------- */
  const room = new THREE.Group();
  scene.add(room);
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(INTERIOR_HALF_X * 2, 0.16, INTERIOR_HALF_Z * 2),
    new THREE.MeshLambertMaterial({ color: def.floor }),
  );
  floor.position.y = -0.08;
  room.add(floor);
  // 바닥 이음선
  for (let i = -4; i <= 4; i += 1) {
    room.add(part("#00000011", 0.03, 0.005, INTERIOR_HALF_Z * 2, i, 0.002, 0));
  }
  const wallMat = new THREE.MeshLambertMaterial({ color: def.wallpaper });
  const wallH = 3.0;
  const back = new THREE.Mesh(new THREE.BoxGeometry(INTERIOR_HALF_X * 2, wallH, 0.16), wallMat);
  back.position.set(0, wallH / 2, -INTERIOR_HALF_Z);
  room.add(back);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH, INTERIOR_HALF_Z * 2), wallMat);
    wall.position.set(side * INTERIOR_HALF_X, wallH / 2, 0);
    // 왼쪽 벽은 문 자리를 비웁니다 — 벽을 두 토막으로.
    if (side < 0) {
      room.remove(wall);
      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, wallH, INTERIOR_HALF_Z - 0.9),
        wallMat,
      );
      upper.position.set(-INTERIOR_HALF_X, wallH / 2, (INTERIOR_HALF_Z + 0.9) / 2);
      room.add(upper);
      const lower = upper.clone();
      lower.position.z = -(INTERIOR_HALF_Z + 0.9) / 2;
      room.add(lower);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.16, wallH - 2.35, 1.8), wallMat);
      lintel.position.set(-INTERIOR_HALF_X, 2.35 + (wallH - 2.35) / 2, 0);
      room.add(lintel);
      // 문틀
      const frameMat = new THREE.MeshLambertMaterial({ color: "#8b5a34" });
      for (const z of [-0.95, 0.95]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.35, 0.12), frameMat);
        post.position.set(-INTERIOR_HALF_X + 0.04, 1.17, z);
        room.add(post);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 1.9), frameMat);
      top.position.set(-INTERIOR_HALF_X + 0.04, 2.35, 0);
      room.add(top);
      // 문 밖 빛 — 왼쪽으로 걸어가면 나간다는 표시
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 2.2),
        new THREE.MeshBasicMaterial({ color: "#fff6cf", transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
      );
      glow.rotation.y = Math.PI / 2;
      glow.position.set(-INTERIOR_HALF_X - 0.02, 1.15, 0);
      room.add(glow);
      const sign = labelPlate("← 나가기", "#fff6cf", 1.5);
      sign.rotation.y = Math.PI / 2;
      sign.position.set(-INTERIOR_HALF_X + 0.12, 2.7, 0);
      room.add(sign);
    } else {
      room.add(wall);
    }
  }
  // 앞쪽(카메라 쪽) 벽은 보이지 않게 — 방 안이 한눈에.
  const front = new THREE.Mesh(
    new THREE.BoxGeometry(INTERIOR_HALF_X * 2, wallH, 0.12),
    new THREE.MeshLambertMaterial({ color: def.wallpaper, transparent: true, opacity: 0.22 }),
  );
  front.position.set(0, wallH / 2, INTERIOR_HALF_Z);
  room.add(front);

  // 바닥 러그
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 2.6),
    new THREE.MeshLambertMaterial({ color: def.accent, transparent: true, opacity: 0.35 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.004, 0.4);
  room.add(rug);

  /* ---------- 데스크·NPC ---------- */
  const desk = new THREE.Group();
  const deskW = Math.max(4.2, def.npcs.length * 2.6);
  desk.add(part("#8b5a34", deskW, 1.02, 0.9, 0, 0.51, -1.9));
  desk.add(part("#d9b98c", deskW + 0.2, 0.1, 1.05, 0, 1.06, -1.9));
  room.add(desk);

  const npcs: { def: InteriorNpc; figure: Figure; baseY: number }[] = [];
  for (const npc of def.npcs) {
    const figure = buildAvatarFigure(npc.parts, false);
    figure.root.position.set(npc.x, 0, npc.z);
    figure.root.rotation.y = 0;
    figure.root.scale.setScalar(1.05);
    room.add(figure.root);
    const tag = labelPlate(`${npc.emoji} ${npc.name}`, "#fff6cf", 2.0);
    tag.position.set(npc.x, 2.35, npc.z + 0.12);
    room.add(tag);
    npcs.push({ def: npc, figure, baseY: 0 });
  }

  // 작업대 위 소품
  for (const prop of def.props) {
    if (prop.z < -2.6) {
      const board = labelPlate(`${prop.emoji} ${prop.label}`, "#d8ecff", 2.2);
      board.position.set(prop.x, 2.1, -INTERIOR_HALF_Z + 0.12);
      room.add(board);
    } else {
      const box = part("#e8d7b5", 0.7, 0.35, 0.45, prop.x, 1.27, prop.z);
      room.add(box);
      const item = labelPlate(prop.emoji, "#ffffff", 0.5);
      item.position.set(prop.x, 1.5, prop.z + 0.24);
      room.add(item);
    }
  }

  // 의자 몇 개 — 🪑 v3.9.7 부터 좌표를 `INTERIOR_SEATS` 한 곳에서 가져옵니다(앉기 규칙과 같은 값).
  for (const seat of INTERIOR_SEATS) {
    const chair = new THREE.Group();
    chair.add(part("#a87b52", 0.6, 0.1, 0.6, 0, 0.46, 0));
    chair.add(part("#a87b52", 0.6, 0.7, 0.1, 0, 0.8, -0.26));
    for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]] as const) {
      chair.add(part("#8b5a34", 0.08, 0.46, 0.08, dx, 0.23, dz));
    }
    chair.position.set(seat.x, 0, seat.z);
    room.add(chair);
  }

  /* ---------- 아바타 ---------- */
  const figure = buildAvatarFigure(options.avatar, false);
  /* 🧍 v3.8.0 — 건물 안에서도 마을과 같은 VRM 아바타.
   * 🞞 v3.9.0 — VRM 을 쓰면 처음부터 인형 몸을 감춥니다(깜박임 제거). */
  if (options.vrm !== false) figure.body.visible = false;
  const vrm = options.vrm === false
    ? null
    : mountVrmAvatar({
        parent: figure.root,
        gender: options.avatar.gender === "boy" ? "boy" : "girl",
        delayMs: 0,
        onReady: () => {
          figure.body.visible = false;
        },
        onFail: () => {
          figure.body.visible = true;
        },
      });
  const player = {
    x: -INTERIOR_HALF_X + 1.15,
    z: 0,
    heading: Math.PI / 2,
    vx: 0,
    vz: 0,
    intent: new THREE.Vector2(),
    target: null as { x: number; z: number } | null,
    phase: 0,
    walking: false,
  };
  figure.root.position.set(player.x, 0, player.z);
  figure.root.rotation.y = player.heading;
  room.add(figure.root);
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 20),
    new THREE.MeshBasicMaterial({ color: "#1a2233", transparent: true, opacity: 0.2 }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.005;
  figure.root.add(blob);

  let poseId = "stand";
  let poseWeight = 0;

  /* ---------- 카메라 ---------- */
  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 80);
  const orbit = { yaw: 0, pitch: 0.42 };
  let dist = 8.2;
  const look = new THREE.Vector3();

  function updateCamera(dt: number, instant = false): void {
    const target = new THREE.Vector3(player.x, 1.25, player.z);
    const eye = new THREE.Vector3(
      target.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * dist,
      target.y + Math.sin(orbit.pitch) * dist,
      target.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * dist,
    );
    const k = instant ? 1 : 1 - Math.exp(-6 * dt);
    camera.position.lerp(eye, k);
    look.lerp(target, k);
    camera.lookAt(look);
  }
  updateCamera(0, true);

  const raycaster = new THREE.Raycaster();
  function floorPoint(ndcX: number, ndcY: number): { x: number; z: number } | null {
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x, z: hit.z };
  }

  function clampMove(x: number, z: number): { x: number; z: number } {
    return {
      x: Math.max(-INTERIOR_HALF_X + 0.45, Math.min(INTERIOR_HALF_X - 0.45, x)),
      z: Math.max(-INTERIOR_HALF_Z + 0.5, Math.min(INTERIOR_HALF_Z - 0.5, z)),
    };
  }

  let exitFired = false;
  let nearId = "";
  /** 🪑 v3.9.7 — 지금 반경 안의 의자(바뀔 때만 화면에 알립니다) */
  let seatId = "";
  let elapsed = 0;

  function nearestNpc(): InteriorNpc | null {
    let best: InteriorNpc | null = null;
    let bestDist = Infinity;
    for (const npc of def.npcs) {
      const d = Math.hypot(player.x - npc.x, player.z - (npc.z + 0.9));
      if (d < bestDist && d <= 2.2) {
        bestDist = d;
        best = npc;
      }
    }
    return best;
  }

  function step(dt: number): void {
    let wantX = 0;
    let wantZ = 0;
    if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12) player.target = null;
      else {
        wantX = (dx / d) * 3.4;
        wantZ = (dz / d) * 3.4;
      }
    } else if (player.intent.lengthSq() > 0.004) {
      const cos = Math.cos(orbit.yaw);
      const sin = Math.sin(orbit.yaw);
      const mag = Math.min(1, player.intent.length());
      const right = player.intent.x / Math.max(0.0001, player.intent.length());
      const forward = player.intent.y / Math.max(0.0001, player.intent.length());
      wantX = (right * cos - forward * sin) * 3.4 * mag;
      wantZ = (-right * sin - forward * cos) * 3.4 * mag;
    }
    const ease = 1 - Math.exp(-8 * dt);
    player.vx += (wantX - player.vx) * ease;
    player.vz += (wantZ - player.vz) * ease;
    const speed = Math.hypot(player.vx, player.vz);
    let moved = 0;
    if (speed > 0.01) {
      const next = clampMove(player.x + player.vx * dt, player.z + player.vz * dt);
      // 데스크는 통과하지 못합니다.
      if (next.z < -1.35 && Math.abs(next.x) < deskW / 2) {
        next.z = -1.35;
      }
      moved = Math.hypot(next.x - player.x, next.z - player.z);
      player.x = next.x;
      player.z = next.z;
      if (moved > 0.0003) {
        let diff = Math.atan2(player.vx, player.vz) - player.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.heading += diff * Math.min(1, dt * 10);
      }
    }
    player.walking = speed > 0.25;
    /* 🚶 v3.16.2 — 걸음 위상을 **걸은 거리**로(3.4m/s 에 고정 0.60m 보폭이면 1초에 5.6걸음). */
    player.phase += moved * (Math.PI / strideForSpeed(3.4));
    const swing = reduced ? 0 : Math.sin(player.phase) * 0.46 * Math.min(1, speed / 3);
    figure.root.position.set(player.x, 0, player.z);
    figure.root.rotation.y = player.heading;
    figure.legs[0].rotation.x = swing;
    figure.legs[1].rotation.x = -swing;
    figure.arms[0].rotation.x = -swing * 0.6;
    figure.arms[1].rotation.x = swing * 0.6;

    // 자세(앉기·눕기·포옹)
    const pose = poseById(poseId);
    const movingNow = speed > 0.08;
    if (movingNow && pose?.persistent) poseId = "stand";
    const wanted = pose && poseId !== "stand" ? 1 : 0;
    poseWeight += (wanted - poseWeight) * Math.min(1, dt * 8);
    if (poseWeight > 0.01) {
      const p = figurePose(blendPose(REST_VALUES, (poseById(poseId) ?? poseById("stand")!).values, poseWeight));
      figure.body.rotation.x = p.bodyPitch;
      figure.body.position.y = p.bodyY;
      figure.body.position.z = p.bodyZ;
      figure.root.position.y = p.rootY;
      figure.legs[0].rotation.x = p.legL;
      figure.legs[1].rotation.x = p.legR;
      figure.arms[0].rotation.x = p.armL;
      figure.arms[1].rotation.x = p.armR;
      figure.arms[0].rotation.z = p.armLZ;
      figure.arms[1].rotation.z = p.armRZ;
    } else {
      figure.body.rotation.x = 0;
      figure.body.position.z = 0;
    }

    /* 🧍 VRM — 걷기·앉기·눕기·포옹 값을 그대로 뼈에 겁니다. */
    if (vrm) {
      vrm.update({
        swing: player.walking ? swing : 0,
        walking: player.walking,
        walkPhase: player.phase,
        walkWeight: player.walking ? 1 : 0,
        idle: elapsed,
        pose: blendPose(REST_VALUES, (poseById(poseId) ?? poseById("stand")!).values, poseWeight),
        poseWeight,
      });
    }

    // 문으로 걸어 나가기
    if (!exitFired && atExit(player.x, player.z)) {
      exitFired = true;
      options.onExit();
    }

    // 가까운 NPC 안내
    const near = nearestNpc();
    const nextId = near?.id ?? "";
    if (nextId !== nearId) {
      nearId = nextId;
      options.onNear?.(near);
    }

    /* 🪑 v3.9.7 — 가까운 의자 안내(모든 맵 공통 '앉기' 칩). 앉아 있으면 그대로 둡니다. */
    const seat = nearestSeat(INTERIOR_SEATS, player.x, player.z);
    const nextSeatId = seat?.seat.id ?? "";
    if (nextSeatId !== seatId) {
      seatId = nextSeatId;
      options.onSeat?.(seat?.seat ?? null);
    }

    // NPC 숨쉬기
    for (const entry of npcs) {
      entry.figure.body.position.y = Math.sin(elapsed * 1.6 + entry.def.x) * 0.012;
    }
  }

  let raf = 0;
  let last = performance.now();
  function frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;
    step(dt);
    updateCamera(dt);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    frame: () => undefined,
    resize(width: number, height: number): void {
      if (width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    setIntents(right: number, forward: number): void {
      player.intent.set(right, forward);
      if (right || forward) player.target = null;
    },
    walkToPointer(ndcX: number, ndcY: number): void {
      const point = floorPoint(ndcX, ndcY);
      if (!point) return;
      const clamped = clampMove(point.x, point.z);
      player.target = clamped;
    },
    orbit(dx: number, dy: number): void {
      orbit.yaw -= dx * 0.006;
      orbit.pitch = Math.max(0.12, Math.min(1.05, orbit.pitch + dy * 0.004));
    },
    setPose(id: string): boolean {
      const def2 = poseById(id);
      if (!def2) return false;
      poseId = def2.id;
      if (id !== "stand") player.target = null;
      return true;
    },
    interact(): boolean {
      const near = nearestNpc();
      if (!near) return false;
      options.onDesk(near);
      return true;
    },
    nearest: nearestNpc,
    nearestSeat(): SeatSpot | null {
      return nearestSeat(INTERIOR_SEATS, player.x, player.z)?.seat ?? null;
    },
    sit(seatIdWanted?: string): boolean {
      const found = seatIdWanted
        ? INTERIOR_SEATS.find((entry) => entry.id === seatIdWanted) ?? null
        : nearestSeat(INTERIOR_SEATS, player.x, player.z)?.seat ?? null;
      if (!found) return false;
      player.target = null;
      player.intent.set(0, 0);
      player.vx = 0;
      player.vz = 0;
      player.x = found.x;
      player.z = found.z;
      player.heading = found.heading ?? 0;
      poseId = "sit";
      return true;
    },
    goTo(x: number, z: number): void {
      const clamped = clampMove(x, z);
      player.target = clamped;
    },
    playerPose: () => ({ x: player.x, z: player.z, heading: player.heading, walking: player.walking }),
    dispose(): void {
      cancelAnimationFrame(raf);
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      renderer.dispose();
    },
  };
}

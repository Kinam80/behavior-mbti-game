/**
 * 🏡 3D 내 집 — 동물의 숲 느낌의 **쿼터뷰 방** 엔진(three).
 *
 * - 바깥 모델(.glb) 없이 기본 도형만 씁니다(`taerinWorldArt` 의 box·ball·cyl·mergeParts).
 * - 방은 두 단계: 1단계 10×10 원룸, 2단계 14×14 통창 + 야외 테라스.
 * - 가구 칸(`w`·`h`)이 곧 가구가 보이는 크기이고(2026-12-12 v3.0.3에 절반으로),
 *   높이만 `FURNITURE_HEIGHT_SCALE`(0.55) 만큼 낮춥니다 → 바닥·걸어다닐 길이 시원합니다.
 * - 카메라는 방을 비스듬히 내려다보고, 좌우로 끌면 돌고, 두 손가락·휠로 줌합니다.
 * - 앞쪽 벽은 기본으로 숨기고(`[🧱 벽]` 토글) 비치는 벽으로 바꿀 수 있습니다.
 * - 아바타는 WASD·조이스틱·바닥 탭으로 걷고, 가구는 통과하지 못합니다.
 * - 배치 모드에서만 1×1 칸 격자(초록=놓을 수 있음·빨강=막힘)를 보여 줍니다.
 *
 * 무거운 일은 정점 색을 구운 메시 하나로 합쳐 draw call 을 줄입니다.
 */

import * as THREE from "three";
import {
  ball,
  blobShadow,
  box,
  buildAvatarFigure,
  cyl,
  makeSky,
  mergeParts,
  paintSky,
  type Figure,
  type Part,
} from "./taerinWorldArt";
import { slideStep, type Blockers, type RectBlocker } from "./taerinWorldCollision";
import {
  FURNITURE_3D,
  FURNITURE_HEIGHT_SCALE,
  cellCenter,
  cellAt,
  clampAvatar,
  footprintOf,
  furnitureInfo,
  nearestFurniture,
  roomExtent,
  roomLevel,
  surfaceOf,
  type PlacedFurniture,
  type SurfaceLook,
} from "./taerinHome3DData";
import type { AvatarParts } from "./taerinAvatar";
import { blendPose, figurePose, poseById, REST_VALUES } from "./taerinPoses";
import { mountVrmAvatar } from "./taerinVrm";
import { isMobileLike, scenePixelRatio } from "./taerinPerf";

export type HomeHit =
  | { kind: "furniture"; item: string }
  | { kind: "floor"; cx: number; cy: number; x: number; z: number }
  | { kind: "avatar" }
  | null;

export interface Home3DOptions {
  canvas: HTMLCanvasElement;
  avatar: AvatarParts;
  level: number;
  wallpaper: string;
  floor: string;
  furniture: PlacedFurniture[];
  reducedMotion?: boolean;
  /** 🚪 v3.7.0 — 왼쪽 문으로 걸어 나가면 마을로 */
  onExit?: () => void;
  /** 🧍 v3.8.0 — VRM 아바타 쓰기(기본 켜짐) */
  vrm?: boolean;
}

export interface PlacingState {
  item: string;
  rot: number;
}

export interface Home3D {
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  hitTest: (ndcX: number, ndcY: number) => HomeHit;
  setIntents: (right: number, forward: number) => void;
  walkToPointer: (ndcX: number, ndcY: number) => boolean;
  orbit: (dx: number, dy: number) => void;
  resetView: () => void;
  zoomBy: (factor: number) => void;
  zoomLevel: () => number;
  setLayout: (level: number, wallpaper: string, floor: string, furniture: PlacedFurniture[]) => void;
  setPlacement: (placing: PlacingState | null) => void;
  setGridVisible: (on: boolean) => void;
  hoverPointer: (ndcX: number, ndcY: number) => void;
  setSelected: (item: string | null) => void;
  /** 🫳 v3.9.3 — 들고 있는(선택한) 가구가 바닥에서 몇 m 떠 있는지(검사용) */
  liftState: () => { item: string | null; y: number };
  setFrontWall: (mode: "hidden" | "ghost") => void;
  /** 🪑 v3.7.0 — 앉기·눕기·포옹(마을과 같은 자세) */
  setPose: (id: string) => boolean;
  pose: () => string;
  nearest: () => { item: string; distance: number } | null;
  playerPose: () => { x: number; z: number; heading: number; walking: boolean };
  /** 📺 TV 방송 켜기/끄기 — 화면이 빛나고 아바타가 TV 쪽을 봅니다 */
  setTvOn: (on: boolean) => void;
  /** 📺 지금 TV 상태(검사용) */
  tvState: () => { on: boolean; screens: number; facing: boolean };
  sayBubble: (text: string) => void;
  dispose: () => void;
}

/* ------------------------------------------------------------------ *
 * 벽지·바닥 그림(캔버스 텍스처)
 * ------------------------------------------------------------------ */

const textureCache = new Map<string, THREE.Texture>();

function drawPattern(
  ctx: CanvasRenderingContext2D,
  look: SurfaceLook,
  size: number,
): void {
  ctx.fillStyle = look.wall;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = look.accent;
  switch (look.pattern) {
    case "dots": {
      for (let y = 0; y < 8; y += 1) {
        for (let x = 0; x < 8; x += 1) {
          const px = (x + (y % 2 ? 0.5 : 0)) * (size / 8);
          const py = (y + 0.5) * (size / 9);
          ctx.beginPath();
          ctx.arc(px, py, size / 90, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case "stars": {
      for (let i = 0; i < 26; i += 1) {
        const x = ((i * 37) % 100) / 100 * size;
        const y = ((i * 61) % 100) / 100 * size;
        const r = i % 4 === 0 ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "petals": {
      for (let i = 0; i < 14; i += 1) {
        const x = ((i * 53) % 100) / 100 * size;
        const y = ((i * 29) % 100) / 100 * size;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((i % 5) * 0.6);
        ctx.beginPath();
        ctx.ellipse(0, 0, size / 26, size / 56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case "galaxy": {
      const gradient = ctx.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, look.wall);
      gradient.addColorStop(1, "#3b2f66");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 60; i += 1) {
        const x = ((i * 41) % 100) / 100 * size;
        const y = ((i * 71) % 100) / 100 * size;
        ctx.globalAlpha = 0.35 + ((i % 5) / 8);
        ctx.beginPath();
        ctx.arc(x, y, i % 6 === 0 ? 2.6 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }
    default:
      break;
  }
}

function drawFloor(
  ctx: CanvasRenderingContext2D,
  look: SurfaceLook,
  size: number,
): void {
  ctx.fillStyle = look.floor;
  ctx.fillRect(0, 0, size, size);
  switch (look.pattern) {
    case "planks": {
      ctx.strokeStyle = look.floorLine;
      ctx.lineWidth = size / 90;
      for (let i = 1; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo(0, (i * size) / 8);
        ctx.lineTo(size, (i * size) / 8);
        ctx.stroke();
      }
      for (let band = 0; band < 8; band += 1) {
        const offset = (band % 2) * (size / 3);
        for (let k = 0; k < 2; k += 1) {
          ctx.beginPath();
          ctx.moveTo(offset + k * (size / 2), (band * size) / 8);
          ctx.lineTo(offset + k * (size / 2), ((band + 1) * size) / 8);
          ctx.stroke();
        }
      }
      break;
    }
    case "tiles": {
      ctx.strokeStyle = look.floorLine;
      ctx.lineWidth = size / 70;
      for (let i = 0; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo((i * size) / 4, 0);
        ctx.lineTo((i * size) / 4, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, (i * size) / 4);
        ctx.lineTo(size, (i * size) / 4);
        ctx.stroke();
      }
      break;
    }
    case "cloud": {
      ctx.fillStyle = look.floorLine;
      for (let i = 0; i < 7; i += 1) {
        const x = ((i * 43) % 100) / 100 * size;
        const y = ((i * 67) % 100) / 100 * size;
        ctx.beginPath();
        ctx.ellipse(x, y, size / 14, size / 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    default:
      break;
  }
}

function textureFor(key: string, look: SurfaceLook, target: "wall" | "floor"): THREE.Texture {
  const cached = textureCache.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (target === "wall") drawPattern(ctx, look, size);
    else drawFloor(ctx, look, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  textureCache.set(key, texture);
  return texture;
}

/* ------------------------------------------------------------------ *
 * 가구 3D — 칸 너비(w)·깊이(h)·높이(height)에 맞춰 세웁니다
 * ------------------------------------------------------------------ */

const WOOD = "#c99a6b";
const WOOD_DARK = "#a87b52";
const CREAM = "#f6ead6";
const WHITE = "#fbf7ef";
const DARK = "#455066";

/* ------------------------------------------------------------------ *
 * 📺 TV 화면 텍스처 — 꺼짐(어두운 반사) / 켜짐(방송 화면 + 스캔라인)
 * ------------------------------------------------------------------ */

const tvTextures = new Map<string, THREE.Texture>();

function tvTexture(mode: "off" | "on"): THREE.Texture {
  const cached = tvTextures.get(mode);
  if (cached) return cached;
  const size = { w: 320, h: 144 };
  const canvas = document.createElement("canvas");
  canvas.width = size.w;
  canvas.height = size.h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (mode === "off") {
      // 꺼진 화면 — 어두운 유리 + 비스듬한 반사
      ctx.fillStyle = "#2b3450";
      ctx.fillRect(0, 0, size.w, size.h);
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.beginPath();
      ctx.moveTo(0, size.h);
      ctx.lineTo(size.w * 0.55, 0);
      ctx.lineTo(size.w * 0.78, 0);
      ctx.lineTo(0, size.h * 0.92);
      ctx.closePath();
      ctx.fill();
    } else {
      // 켜진 화면 — 밝은 파란 방송 배경 + 지구본 + 색 바 + 스캔라인
      const gradient = ctx.createLinearGradient(0, 0, size.w, size.h);
      gradient.addColorStop(0, "#2f8dff");
      gradient.addColorStop(0.5, "#5fd0ff");
      gradient.addColorStop(1, "#2f6fe0");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size.w, size.h);
      // 가운데 지구본 — 밝은 원 두 겹
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.arc(size.w * 0.22, size.h * 0.52, size.h * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(180, 245, 255, 0.95)";
      ctx.beginPath();
      ctx.arc(size.w * 0.22, size.h * 0.52, size.h * 0.24, 0, Math.PI * 2);
      ctx.fill();
      // 색 바(방송 시작 화면) — 아래쪽 한 줄
      const bars = ["#ffe066", "#7fe3ff", "#ff8fb1", "#9ad6b0", "#c9a2ff"];
      bars.forEach((color, index) => {
        ctx.fillStyle = color;
        ctx.fillRect(index * (size.w / 5), size.h - 22, size.w / 5 + 1, 22);
      });
      // HANCUM TV 로고
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 34px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("HANCUM TV", size.w * 0.62, size.h * 0.45);
      ctx.font = "bold 20px sans-serif";
      ctx.fillStyle = "#eaf7ff";
      ctx.fillText("MBTI", size.w * 0.62, size.h * 0.68);
      // ● LIVE
      ctx.textAlign = "left";
      ctx.fillStyle = "#ff4d5e";
      ctx.beginPath();
      ctx.arc(14, 16, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.fillText("LIVE", 24, 21);
      // 스캔라인 — 위아래로 흐르게 repeat / offset 을 써니다
      ctx.fillStyle = "rgba(0, 20, 40, 0.1)";
      for (let y = 0; y < size.h; y += 4) {
        ctx.fillRect(0, y, size.w, 2);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (mode === "on") {
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 1.6);
  }
  tvTextures.set(mode, texture);
  return texture;
}

function meshOf(parts: Part[], flat = true): THREE.Mesh {
  return mergeParts(parts, { flat });
}

function buildFurniture(itemId: string): THREE.Group {
  const info = furnitureInfo(itemId);
  const w = info.w;
  const h = info.h;
  const height = info.height;
  const group = new THREE.Group();
  // 🪑 몸통 — 칸은 실제 크기 그대로, 높이만 0.55배로 낮춰 세웁니다.
  const body = new THREE.Group();
  body.scale.set(1, FURNITURE_HEIGHT_SCALE, 1);
  group.add(body);
  const parts: Part[] = [];
  const kind = info.kind;
  const halfW = w / 2;
  const halfD = h / 2;

  switch (kind) {
    case "bed": {
      // 다리·프레임·매트리스·이불·베개·머리판 — 위에서 내려다봐도 '침대'로 보이게.
      const legH = 0.18;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push(
            box(0.16, legH, 0.16, "#a87b52", {
              x: sx * (halfW - 0.18),
              z: sz * (halfD - 0.18),
              y: legH / 2,
            }),
          );
        }
      }
      parts.push(box(w - 0.1, 0.2, h - 0.1, WOOD, { y: legH + 0.1 }));
      parts.push(box(w - 0.3, 0.2, h - 0.3, "#fff6e8", { y: legH + 0.3 }));
      // 이불 — 발치 쪽 2/3 만 덮습니다.
      parts.push(box(w * 0.6, 0.13, h - 0.2, "#ffc98b", { x: w * 0.17, y: legH + 0.44 }));
      parts.push(box(w * 0.6, 0.05, 0.14, "#ffb46b", { x: w * 0.17, y: legH + 0.51, z: halfD - 0.14 }));
      // 베개 두 개
      parts.push(box(0.86, 0.2, h / 2 - 0.28, WHITE, { x: -halfW + 0.66, y: legH + 0.48, z: -h / 4 }));
      parts.push(box(0.86, 0.2, h / 2 - 0.28, "#f0f4fb", { x: -halfW + 0.66, y: legH + 0.48, z: h / 4 }));
      // 머리판 — 둥근 나무
      parts.push(box(0.18, 0.9, h - 0.06, "#b98a5c", { x: -halfW + 0.09, y: 0.45 }));
      parts.push(box(0.24, 0.12, h - 0.02, "#a87b52", { x: -halfW + 0.1, y: 0.9 }));
      break;
    }
    case "sofa": {
      parts.push(box(w - 0.1, 0.34, h - 0.1, "#7fa7d9", { y: 0.24 }));
      parts.push(box(w - 0.1, 0.62, 0.28, "#6d97cc", { y: 0.5, z: -halfD + 0.16 }));
      parts.push(box(0.26, 0.5, h - 0.1, "#6d97cc", { x: -halfW + 0.14, y: 0.4 }));
      parts.push(box(0.26, 0.5, h - 0.1, "#6d97cc", { x: halfW - 0.14, y: 0.4 }));
      parts.push(box(w - 0.7, 0.18, h - 0.6, "#a9c8ea", { y: 0.5 }));
      break;
    }
    case "desk": {
      parts.push(box(w - 0.1, 0.14, h - 0.16, WOOD, { y: height - 0.07 }));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push(
            cyl(0.06, 0.06, height - 0.14, WOOD_DARK, {
              x: sx * (halfW - 0.18),
              z: sz * (halfD - 0.18),
              y: (height - 0.14) / 2,
            }),
          );
        }
      }
      parts.push(box(0.5, 0.26, h - 0.4, "#e9d3b2", { x: halfW - 0.4, y: height - 0.28 }));
      // 책 한 권과 연필
      parts.push(box(0.42, 0.08, 0.3, "#7fb6dd", { x: -0.5, y: height + 0.04 }));
      parts.push(box(0.3, 0.09, 0.22, "#f2a1b8", { x: -0.5, y: height + 0.12 }));
      break;
    }
    case "chair": {
      parts.push(box(w - 0.12, 0.12, h - 0.12, "#f0c987", { y: height - 0.3 }));
      parts.push(box(w - 0.12, 0.44, 0.1, "#e2b173", { y: height - 0.1, z: -halfD + 0.08 }));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push(
            cyl(0.05, 0.05, height - 0.32, WOOD_DARK, {
              x: sx * (halfW - 0.14),
              z: sz * (halfD - 0.14),
              y: (height - 0.32) / 2,
            }),
          );
        }
      }
      break;
    }
    case "table": {
      parts.push(box(w - 0.1, 0.14, h - 0.1, WOOD, { y: height - 0.08 }));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          parts.push(
            cyl(0.07, 0.07, height - 0.15, WOOD_DARK, {
              x: sx * (halfW - 0.2),
              z: sz * (halfD - 0.2),
              y: (height - 0.15) / 2,
            }),
          );
        }
      }
      // 찻잔
      parts.push(cyl(0.13, 0.11, 0.16, WHITE, { x: 0.3, y: height + 0.08 }));
      break;
    }
    case "tv": {
      // 낮은 TV 장 + 스탠드 + 화면(화면은 방 안쪽, 카메라 쪽을 봅니다)
      parts.push(box(w - 0.18, 0.3, h - 0.2, WOOD, { y: 0.15 }));
      parts.push(box(w - 0.32, 0.06, h - 0.28, "#b98a5c", { y: 0.33 }));
      parts.push(box(0.5, 0.14, 0.18, "#8a6a4f", { y: 0.42, z: -0.06 }));
      parts.push(box(w - 0.44, height - 0.58, 0.14, "#39425c", { y: 0.5 + (height - 0.58) / 2 }));
      parts.push(box(0.08, 0.05, 0.03, "#ffe066", { x: w / 2 - 0.34, y: 0.46, z: 0.12 }));
      // 📺 화면은 따로 만듭니다 — 켜면 방송 화면 텍스처로 바뀌고 스캔라인이 흐릅니다.
      {
        const screenW = Math.max(0.4, w - 0.5);
        const screenH = Math.max(0.3, height - 0.62);
        const screen = new THREE.Mesh(
          new THREE.PlaneGeometry(screenW, screenH),
          new THREE.MeshBasicMaterial({ map: tvTexture("off"), toneMapped: false }),
        );
        screen.position.set(0, 0.52 + screenH / 2, 0.1);
        screen.userData.tvScreen = true;
        body.add(screen);
        group.userData.screen = screen;
        // 켜졌을 때 화면 둘레로 퍼지는 빛
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(screenW + 0.16, screenH + 0.16),
          new THREE.MeshBasicMaterial({
            color: 0x9fe4ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        glow.position.set(0, 0.52 + screenH / 2, 0.085);
        glow.visible = false;
        body.add(glow);
        group.userData.glow = glow;
      }
      break;
    }
    case "jukebox": {
      const front = h / 2 - 0.16;
      parts.push(box(w - 0.24, 0.22, h - 0.3, "#a87b52", { y: 0.11 }));
      parts.push(box(w - 0.3, height - 0.5, h - 0.42, "#e8a08a", { y: 0.22 + (height - 0.5) / 2 }));
      // 어두운 앞면 + 스피커 + 노래 목록 창
      parts.push(box(w - 0.5, height - 0.9, 0.05, "#5a3f52", { y: 0.42 + (height - 0.9) / 2, z: front }));
      parts.push(cyl(0.26, 0.26, 0.04, "#3b2f3f", { x: -0.22, y: 0.78, z: front + 0.03, rx: Math.PI / 2 }, 14));
      parts.push(cyl(0.17, 0.17, 0.05, "#f6d27a", { x: -0.22, y: 0.78, z: front + 0.05, rx: Math.PI / 2 }, 14));
      parts.push(box(w - 0.72, 0.28, 0.04, "#ffe9b0", { x: 0.26, y: height - 0.62, z: front + 0.02 }));
      // 둥근 지붕 + 네온 테
      parts.push(cyl(w * 0.34, w * 0.4, 0.26, "#ffd9a8", { y: height - 0.16, rx: Math.PI / 2 }, 14));
      parts.push(box(w - 0.36, 0.05, 0.05, "#ffe066", { y: height - 0.44, z: front + 0.04 }));
      break;
    }
    case "shelf": {
      parts.push(box(w - 0.1, height, 0.14, WOOD, { y: height / 2, z: -halfD + 0.07 }));
      parts.push(box(0.14, height, h - 0.1, WOOD, { x: -halfW + 0.07, y: height / 2 }));
      parts.push(box(0.14, height, h - 0.1, WOOD, { x: halfW - 0.07, y: height / 2 }));
      for (let row = 0; row < 4; row += 1) {
        const y = 0.3 + row * ((height - 0.4) / 4);
        parts.push(box(w - 0.2, 0.08, h - 0.2, WOOD_DARK, { y }));
        const colors = ["#7fb6dd", "#f2a1b8", "#ffd166", "#9ad6b0", "#c6b4f0"];
        for (let book = 0; book < 5; book += 1) {
          parts.push(
            box(0.12, 0.34, 0.26, colors[(row + book) % colors.length], {
              x: -halfW + 0.34 + book * 0.18,
              y: y + 0.21,
              z: 0.05,
            }),
          );
        }
      }
      break;
    }
    case "board": {
      parts.push(box(w - 0.2, height - 0.3, 0.12, "#2f4a3c", { y: height / 2 }));
      parts.push(box(w - 0.1, 0.12, 0.16, WOOD, { y: height - 0.06 }));
      parts.push(box(w - 0.1, 0.12, 0.16, WOOD, { y: 0.1 }));
      parts.push(box(0.12, height - 0.3, 0.16, WOOD, { x: -halfW + 0.1, y: height / 2 }));
      parts.push(box(0.12, height - 0.3, 0.16, WOOD, { x: halfW - 0.1, y: height / 2 }));
      // 분필 글씨
      parts.push(box(0.7, 0.05, 0.02, "#f7f7f7", { x: -0.2, y: height - 0.5, z: 0.08 }));
      parts.push(box(0.5, 0.05, 0.02, "#f7f7f7", { x: 0.05, y: height - 0.7, z: 0.08 }));
      break;
    }
    case "lamp": {
      parts.push(cyl(0.3, 0.34, 0.1, WOOD_DARK, { y: 0.05 }));
      parts.push(cyl(0.05, 0.05, height - 0.45, "#8b7a63", { y: (height - 0.45) / 2 + 0.08 }));
      parts.push(cyl(0.12, 0.42, 0.4, "#ffe6a7", { y: height - 0.22 }));
      parts.push(ball(0.14, "#fff6cf", { y: height - 0.42 }, 10));
      break;
    }
    case "cushion": {
      parts.push(box(w - 0.2, 0.26, h - 0.16, "#f2b7c8", { y: 0.14 }));
      parts.push(ball(0.18, "#ffd0dd", { x: -halfW + 0.35, y: 0.28 }, 10));
      break;
    }
    case "clock": {
      parts.push(box(0.34, height - 0.2, 0.3, WOOD_DARK, { y: (height - 0.2) / 2 + 0.1 }));
      parts.push(cyl(0.22, 0.22, 0.32, WOOD, { y: height - 0.3, rx: Math.PI / 2 }));
      parts.push(
        cyl(0.16, 0.16, 0.02, WHITE, { y: height - 0.3, z: 0.17, rx: Math.PI / 2 }),
      );
      parts.push(box(0.02, 0.14, 0.02, DARK, { y: height - 0.27, z: 0.19 }));
      parts.push(box(0.1, 0.02, 0.02, DARK, { x: 0.05, y: height - 0.3, z: 0.19 }));
      break;
    }
    case "arcade": {
      parts.push(box(w - 0.2, height - 0.2, h - 0.24, "#4a6fb5", { y: (height - 0.2) / 2 }));
      parts.push(box(w - 0.4, 0.5, 0.06, "#12213f", { y: height - 0.5, z: h / 2 - 0.2 }));
      parts.push(box(w - 0.5, 0.34, 0.05, "#7fe3ff", { y: height - 0.44, z: h / 2 - 0.18 }));
      parts.push(box(w - 0.3, 0.14, h - 0.4, "#e8c17a", { y: height - 0.86 }));
      parts.push(ball(0.08, "#ff6b6b", { x: -0.2, y: height - 0.74 }, 10));
      break;
    }
    case "balloons": {
      parts.push(cyl(0.05, 0.08, 0.3, WOOD_DARK, { y: 0.15 }));
      const colors = ["#ff9ec4", "#ffd166", "#7fd8c0"];
      colors.forEach((color, index) => {
        const bx = (index - 1) * 0.16;
        parts.push(
          box(0.02, 0.9 - index * 0.12, 0.02, "#cbb9a5", {
            x: bx,
            y: 0.3 + (0.9 - index * 0.12) / 2,
          }),
        );
        parts.push(ball(0.2, color, { x: bx, y: 1.25 - index * 0.1, z: index % 2 ? 0.06 : -0.04 }, 12));
      });
      break;
    }
    case "paints": {
      parts.push(box(w - 0.1, 0.16, h - 0.1, "#e6d3b8", { y: 0.08 }));
      const colors = ["#ff6b6b", "#ffa94d", "#ffd43b", "#69db7c", "#4dabf7", "#9775fa", "#f783ac"];
      colors.forEach((color, index) => {
        parts.push(
          cyl(0.11, 0.11, 0.16, color, {
            x: -halfW + 0.22 + index * 0.22,
            y: 0.2,
          }, 8),
        );
      });
      break;
    }
    case "canvas": {
      parts.push(box(w - 0.16, height - 0.16, 0.1, WOOD, { y: height / 2 }));
      parts.push(box(w - 0.34, height - 0.34, 0.06, "#fdf6ec", { y: height / 2, z: 0.05 }));
      parts.push(box(w * 0.28, height * 0.3, 0.02, "#7fb6dd", { x: -0.16, y: height * 0.62, z: 0.1 }));
      parts.push(box(w * 0.22, height * 0.22, 0.02, "#ffd166", { x: 0.16, y: height * 0.4, z: 0.1 }));
      break;
    }
    case "rug": {
      const colors = ["#ff9ec4", "#ffd166", "#7fd8c0", "#8fb8f0"];
      for (let ring = 0; ring < 4; ring += 1) {
        const rw = w - ring * 0.5;
        const rh = h - ring * 0.4;
        if (rw <= 0 || rh <= 0) break;
        parts.push(
          box(rw, 0.03, rh, colors[ring], { y: 0.015 + ring * 0.004 }),
        );
      }
      break;
    }
    case "fishtank": {
      parts.push(box(w - 0.12, 0.5, h - 0.2, WOOD_DARK, { y: 0.25 }));
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.24, height - 0.62, h - 0.4),
        new THREE.MeshLambertMaterial({
          color: "#bfe8ff",
          transparent: true,
          opacity: 0.28,
        }),
      );
      glass.position.y = 0.5 + (height - 0.62) / 2;
      body.add(glass);
      parts.push(
        box(w - 0.4, 0.16, h - 0.56, "#7fc7e8", {
          y: 0.58,
        }),
      );
      parts.push(ball(0.12, "#ff9f43", { x: -0.4, y: 0.9 }, 10));
      parts.push(ball(0.1, "#ffd166", { x: 0.3, y: 1.05 }, 10));
      parts.push(ball(0.05, "#ffffff", { x: -0.44, y: 0.94 }, 6));
      break;
    }
    case "fridge": {
      parts.push(box(w - 0.16, height - 0.1, h - 0.2, "#eef4f8", { y: (height - 0.1) / 2 }));
      parts.push(box(w - 0.24, 0.05, h - 0.14, "#cfdbe6", { y: height * 0.62 }));
      parts.push(box(0.06, 0.4, 0.06, "#9fb3c8", { x: halfW - 0.24, y: height * 0.42, z: h / 2 - 0.06 }));
      parts.push(box(0.3, 0.22, 0.02, "#ffd166", { x: -0.2, y: height * 0.78, z: h / 2 - 0.06 }));
      break;
    }
    case "plant": {
      parts.push(cyl(0.32, 0.24, 0.4, "#d98f7a", { y: 0.2 }));
      parts.push(cyl(0.3, 0.3, 0.06, "#8b5e3c", { y: 0.4 }));
      for (let leaf = 0; leaf < 5; leaf += 1) {
        const angle = (leaf / 5) * Math.PI * 2;
        parts.push(
          ball(0.26, leaf % 2 ? "#5fae72" : "#79c48a", {
            x: Math.cos(angle) * 0.22,
            y: 0.7 + (leaf % 3) * 0.14,
            z: Math.sin(angle) * 0.22,
            sx: 1,
            sy: 0.7,
          }, 10),
        );
      }
      break;
    }
    case "partition": {
      parts.push(box(w - 0.1, 0.1, h - 0.06, WOOD_DARK, { y: 0.05 }));
      for (let slat = 0; slat < 4; slat += 1) {
        parts.push(
          box(w - 0.2, height - 0.2, 0.14, WOOD, {
            z: -halfD + 0.2 + slat * ((h - 0.4) / 3),
            y: (height - 0.2) / 2,
          }),
        );
      }
      break;
    }
    case "trophy": {
      parts.push(box(w - 0.2, 0.2, h - 0.5, WOOD_DARK, { y: 0.1 }));
      parts.push(box(0.2, 0.3, 0.2, "#c9a227", { y: 0.3 }));
      parts.push(cyl(0.26, 0.14, 0.4, "#ffd166", { y: 0.62 }));
      parts.push(ball(0.24, "#ffe9a8", { y: 0.86 }, 12));
      break;
    }
    case "cap": {
      parts.push(cyl(0.24, 0.3, 0.16, "#2f3550", { y: 0.4 }));
      parts.push(box(0.72, 0.08, 0.72, "#3b4266", { y: 0.5, ry: Math.PI / 4 }));
      parts.push(box(0.06, 0.3, 0.06, "#ffd166", { x: 0.26, y: 0.42, z: 0.16 }));
      break;
    }
    default: {
      parts.push(box(w - 0.2, height, h - 0.2, CREAM, { y: height / 2 }));
      break;
    }
  }

  if (parts.length) {
    const merged = meshOf(parts);
    merged.userData.item = itemId;
    body.add(merged);
  }
  // 발밑 그림자 — 가구가 차지하는 칸에 맞춥니다(러그는 그림자 없이)
  if (kind !== "rug") {
    const shadow = blobShadow(Math.max(w, h) * 0.56, 0.8);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.scale.set(w / Math.max(w, h), h / Math.max(w, h), 1);
    group.add(shadow);
  }
  group.traverse((node) => {
    node.userData.item = itemId;
  });
  group.userData.item = itemId;
  group.userData.kind = kind;
  group.userData.gap = roomGapOf(itemId);
  return group;
}

/** 가구가 벽에 붙는지(액자·TV·칠판) — 배치할 때 안내에 씁니다. */
function roomGapOf(itemId: string): number {
  return FURNITURE_3D[itemId]?.wallish ? 0 : 0;
}

/* ------------------------------------------------------------------ *
 * 방 만들기
 * ------------------------------------------------------------------ */

interface RoomBuilt {
  group: THREE.Group;
  frontWall: THREE.Group;
  surface: { wall: THREE.MeshLambertMaterial[]; floor: THREE.MeshLambertMaterial[] };
  dispose: () => void;
}

function buildRoom(level: number, wallpaper: string, floor: string): RoomBuilt {
  const grid = roomLevel(level);
  const looks = surfaceOf(wallpaper, floor);
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const wallMaterials: THREE.MeshLambertMaterial[] = [];
  const floorMaterials: THREE.MeshLambertMaterial[] = [];

  const wallTexture = textureFor(`wall:${looks.wall.id}`, looks.wall, "wall").clone();
  wallTexture.needsUpdate = true;
  wallTexture.repeat.set(grid.cols / 2.4, 1.35);
  const floorTexture = textureFor(`floor:${looks.floor.id}`, looks.floor, "floor").clone();
  floorTexture.needsUpdate = true;
  floorTexture.repeat.set(grid.cols / 2, grid.rows / 2);
  disposables.push(wallTexture, floorTexture);

  const wallMaterial = new THREE.MeshLambertMaterial({ map: wallTexture });
  const floorMaterial = new THREE.MeshLambertMaterial({ map: floorTexture });
  wallMaterials.push(wallMaterial);
  floorMaterials.push(floorMaterial);

  const width = grid.cols;
  const depth = grid.rows;

  // 바닥
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, depth), floorMaterial);
  floorMesh.position.y = -0.09;
  group.add(floorMesh);
  disposables.push(floorMesh.geometry);

  // 벽 — 뒤·왼쪽·오른쪽. 앞쪽은 따로(숨김/비침 토글).
  function wall(width: number, height: number, x: number, z: number, ry: number): THREE.Mesh {
    const geo = new THREE.BoxGeometry(width, height, 0.16);
    const mesh = new THREE.Mesh(geo, wallMaterial);
    mesh.position.set(x, height / 2, z);
    mesh.rotation.y = ry;
    group.add(mesh);
    disposables.push(geo);
    return mesh;
  }

  const backZ = -depth / 2;
  const wallH = 3;
  const frameMat = new THREE.MeshLambertMaterial({ color: "#fff6e6" });
  disposables.push(frameMat);

  // 뒤벽 — 두 단계 모두 벽이고, 가운데에 큰 창이 있습니다.
  wall(width, wallH, 0, backZ, 0);
  if (grid.terrace) {
    // 2단계 — 뒤쪽 큰 창 두 짝(밖은 하늘)
    const glassMat = new THREE.MeshLambertMaterial({
      color: "#d6efff",
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    disposables.push(glassMat);
    for (const [from, to] of [
      [-width / 2 + 0.7, -0.25],
      [0.25, width / 2 - 0.7],
    ] as const) {
      const paneWidth = to - from;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(paneWidth, 1.35, 0.05), glassMat);
      pane.position.set((from + to) / 2, 1.72, backZ + 0.09);
      group.add(pane);
      disposables.push(pane.geometry);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(paneWidth + 0.14, 1.5, 0.06),
        frameMat,
      );
      frame.position.set((from + to) / 2, 1.72, backZ + 0.06);
      group.add(frame);
      disposables.push(frame.geometry);
    }
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.14), frameMat);
    centerPost.position.set(0, 1.72, backZ + 0.1);
    group.add(centerPost);
    disposables.push(centerPost.geometry);
    const sillBoard = new THREE.Mesh(new THREE.BoxGeometry(width - 1.2, 0.12, 0.26), frameMat);
    sillBoard.position.set(0, 1.04, backZ + 0.1);
    group.add(sillBoard);
    disposables.push(sillBoard.geometry);
  } else {
    // 1단계 — 작은 둥근 창
    const windowMaterial = new THREE.MeshLambertMaterial({ color: "#bfe3ff" });
    const round = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 20), windowMaterial);
    round.rotation.x = Math.PI / 2;
    round.position.set(width * 0.18, 1.85, backZ + 0.09);
    group.add(round);
    disposables.push(round.geometry, windowMaterial);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.06, 6, 20), frameMat);
    ring.position.set(width * 0.18, 1.85, backZ + 0.11);
    group.add(ring);
    disposables.push(ring.geometry);
  }

  // 왼쪽 벽
  wall(depth, wallH, -width / 2, 0, Math.PI / 2);

  /* 🚪 v3.7.0 — 왼쪽 벽의 문. 여기로 걸어가면 밖(마을)으로 나갑니다.
   * 👗 옷장은 문 옆(안쪽)에 세워 두고, 도구 줄 `👗 옷장` 으로도 엽니다. */
  const leftX = -width / 2;
  const doorFrameMat = new THREE.MeshLambertMaterial({ color: "#a87b52" });
  disposables.push(doorFrameMat);
  const darkMat = new THREE.MeshLambertMaterial({ color: "#3a3346" });
  disposables.push(darkMat);
  const doorDark = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 1.35), darkMat);
  doorDark.position.set(leftX + 0.06, 1.08, 0);
  group.add(doorDark);
  disposables.push(doorDark.geometry);
  for (const z of [-0.72, 0.72]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), doorFrameMat);
    post.position.set(leftX + 0.1, 1.15, z);
    group.add(post);
    disposables.push(post.geometry);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 1.58), doorFrameMat);
  lintel.position.set(leftX + 0.1, 2.3, 0);
  group.add(lintel);
  disposables.push(lintel.geometry);
  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 2.0),
    new THREE.MeshBasicMaterial({ color: "#fff1c2", transparent: true, opacity: 0.22 }),
  );
  doorGlow.rotation.y = Math.PI / 2;
  doorGlow.position.set(leftX + 0.12, 1.06, 0);
  group.add(doorGlow);
  disposables.push(doorGlow.geometry, doorGlow.material as THREE.Material);

  // 👗 옷장 — 문 안쪽 벽에 붙은 나무 옷장(2문).
  const wardrobe = new THREE.Group();
  const wardrobeMat = new THREE.MeshLambertMaterial({ color: "#b98552" });
  disposables.push(wardrobeMat);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.0, 1.35), wardrobeMat);
  body.position.y = 1.0;
  wardrobe.add(body);
  disposables.push(body.geometry);
  const seam = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 1.92, 0.04),
    new THREE.MeshLambertMaterial({ color: "#8f633c" }),
  );
  seam.position.set(0.33, 1.0, 0);
  wardrobe.add(seam);
  disposables.push(seam.geometry);
  for (const z of [-0.34, 0.34]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshLambertMaterial({ color: "#ffe066" }));
    knob.position.set(0.36, 1.0, z);
    wardrobe.add(knob);
    disposables.push(knob.geometry);
  }
  wardrobe.position.set(leftX + 0.36, 0, Math.min(depth / 2 - 1.0, 1.9));
  group.add(wardrobe);

  const rightX = width / 2;
  if (grid.terrace) {
    // 2단계 — 오른쪽은 **유리 난간이 있는 열린 쪽**(테라스로 이어짐) + 미닫이 문 기둥.
    // 벽을 3m 로 세우면 위에서 내려다볼 때 테라스가 가려져서, 난간 높이(0.98)만 둡니다.
    const extent = roomExtent(level);
    const doorMinZ = extent.terrace?.doorMinZ ?? 0;
    const doorMaxZ = extent.terrace?.doorMaxZ ?? 0;
    const railTop = 0.98;

    const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, depth), wallMaterial);
    sillMesh.position.set(rightX, 0.09, 0);
    group.add(sillMesh);
    disposables.push(sillMesh.geometry);

    const railingGlass = new THREE.MeshLambertMaterial({
      color: "#cfeaff",
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    disposables.push(railingGlass);

    // 문이 아닌 구간 — 유리 난간
    const segments: [number, number][] = [
      [-depth / 2, doorMinZ],
      [doorMaxZ, depth / 2],
    ];
    for (const [from, to] of segments) {
      const length = to - from;
      if (length <= 0.05) continue;
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, railTop - 0.18, length - 0.1),
        railingGlass,
      );
      pane.position.set(rightX, 0.18 + (railTop - 0.18) / 2, (from + to) / 2);
      group.add(pane);
      disposables.push(pane.geometry);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, length), frameMat);
      cap.position.set(rightX, railTop, (from + to) / 2);
      group.add(cap);
      disposables.push(cap.geometry);
    }
    // 문 기둥(2.2m) — 방과 테라스를 잇는 미닫이 문 자리
    for (const postZ of [doorMinZ - 0.05, doorMaxZ + 0.05]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.16), frameMat);
      post.position.set(rightX, 1.1, postZ);
      group.add(post);
      disposables.push(post.geometry);
    }
    const doorBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.16, doorMaxZ - doorMinZ + 0.2),
      frameMat,
    );
    doorBeam.position.set(rightX, 2.2, (doorMinZ + doorMaxZ) / 2);
    group.add(doorBeam);
    disposables.push(doorBeam.geometry);
  } else {
    wall(depth, wallH, width / 2, 0, Math.PI / 2);
  }

  // 걸레받이
  const baseMaterial = new THREE.MeshLambertMaterial({ color: "#fff6e6" });
  const baseBack = new THREE.Mesh(new THREE.BoxGeometry(width, 0.18, 0.06), baseMaterial);
  baseBack.position.set(0, 0.09, backZ + 0.1);
  group.add(baseBack);
  disposables.push(baseBack.geometry, baseMaterial);

  // 앞쪽 벽 — 기본은 숨김
  const frontWall = new THREE.Group();
  const frontMaterial = new THREE.MeshLambertMaterial({
    map: wallTexture.clone(),
    transparent: true,
    opacity: 0.32,
  });
  if (frontMaterial.map) {
    frontMaterial.map.needsUpdate = true;
    disposables.push(frontMaterial.map);
  }
  disposables.push(frontMaterial);
  const frontMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 3, 0.12), frontMaterial);
  frontMesh.position.set(0, 1.5, depth / 2);
  frontWall.add(frontMesh);
  disposables.push(frontMesh.geometry);
  frontWall.visible = false;
  group.add(frontWall);

  // 2단계 — 오른쪽 통창 너머 **야외 테라스**(나무 데크 + 난간 + 화분 + 작은 탁자)
  if (grid.terrace) {
    const extent = roomExtent(level);
    const terrace = extent.terrace!;
    const deckWidth = terrace.maxX - terrace.minX;
    const deckDepth = terrace.maxZ - terrace.minZ;
    const cx = (terrace.minX + terrace.maxX) / 2;
    const cz = (terrace.minZ + terrace.maxZ) / 2;

    const deckMaterial = new THREE.MeshLambertMaterial({ color: "#e0bf94" });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(deckWidth, 0.16, deckDepth), deckMaterial);
    deck.position.set(cx, -0.08, cz);
    group.add(deck);
    disposables.push(deck.geometry, deckMaterial);
    // 데크 나무결
    const grainMaterial = new THREE.MeshLambertMaterial({ color: "#cfa571" });
    for (let line = 1; line < 6; line += 1) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(deckWidth, 0.02, 0.05), grainMaterial);
      plank.position.set(cx, 0.005, terrace.minZ + (deckDepth / 6) * line);
      group.add(plank);
      disposables.push(plank.geometry);
    }
    disposables.push(grainMaterial);

    // 난간 — 바깥쪽과 양 끝
    const railMaterial = new THREE.MeshLambertMaterial({ color: "#fdf3e2" });
    disposables.push(railMaterial);
    const outerRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, deckDepth), railMaterial);
    outerRail.position.set(terrace.maxX - 0.06, 0.92, cz);
    group.add(outerRail);
    disposables.push(outerRail.geometry);
    for (const edgeZ of [terrace.minZ + 0.06, terrace.maxZ - 0.06]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(deckWidth, 0.1, 0.1), railMaterial);
      sideRail.position.set(cx, 0.92, edgeZ);
      group.add(sideRail);
      disposables.push(sideRail.geometry);
    }
    for (let post = terrace.minZ + 0.2; post <= terrace.maxZ - 0.1; post += 0.75) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), railMaterial);
      bar.position.set(terrace.maxX - 0.06, 0.46, post);
      group.add(bar);
      disposables.push(bar.geometry);
    }

    // 화분 두 개
    const potMaterial = new THREE.MeshLambertMaterial({ color: "#d98f7a" });
    const leafMaterial = new THREE.MeshLambertMaterial({ color: "#6fbf82" });
    disposables.push(potMaterial, leafMaterial);
    for (const pz of [terrace.minZ + 0.75, terrace.maxZ - 0.75]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 10), potMaterial);
      pot.position.set(terrace.maxX - 0.55, 0.18, pz);
      group.add(pot);
      disposables.push(pot.geometry);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), leafMaterial);
      bush.position.set(terrace.maxX - 0.55, 0.62, pz);
      group.add(bush);
      disposables.push(bush.geometry);
    }

    // 작은 탁자 + 의자
    const tableTopMaterial = new THREE.MeshLambertMaterial({ color: "#f6ecd8" });
    disposables.push(tableTopMaterial);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 12), tableTopMaterial);
    tableTop.position.set(cx + 0.2, 0.62, cz);
    group.add(tableTop);
    disposables.push(tableTop.geometry);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), tableTopMaterial);
    leg.position.set(cx + 0.2, 0.3, cz);
    group.add(leg);
    disposables.push(leg.geometry);
    const stool = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.4), potMaterial);
    stool.position.set(cx + 0.2, 0.18, cz + 0.9);
    group.add(stool);
    disposables.push(stool.geometry);

    // 테라스 위 작은 조명 두 개(따뜻한 빛)
    const lanternMaterial = new THREE.MeshBasicMaterial({ color: "#ffe9b0" });
    disposables.push(lanternMaterial);
    for (const lz of [terrace.minZ + 0.4, terrace.maxZ - 0.4]) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lanternMaterial);
      lantern.position.set(terrace.maxX - 0.5, 1.15, lz);
      group.add(lantern);
      disposables.push(lantern.geometry);
    }
  }

  // 천장 조명(따뜻한 빛)
  const lampMaterial = new THREE.MeshBasicMaterial({ color: "#fff3d4" });
  const ceilingLamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMaterial);
  ceilingLamp.position.set(0, 2.86, 0);
  group.add(ceilingLamp);
  disposables.push(ceilingLamp.geometry, lampMaterial);

  return {
    group,
    frontWall,
    surface: { wall: wallMaterials, floor: floorMaterials },
    dispose: () => {
      for (const item of disposables) {
        try {
          item.dispose();
        } catch {
          /* 이미 지워졌으면 넘어갑니다 */
        }
      }
    },
  };
}

/* ------------------------------------------------------------------ *
 * 엔진
 * ------------------------------------------------------------------ */

const AVATAR_SPEED = 2.35;
const AVATAR_RADIUS = 0.3;
const CAMERA_PITCH_DEFAULT = 0.66;
const CAMERA_PITCH_MIN = 0.22;
const CAMERA_PITCH_MAX = 1.05;
const ZOOM_MIN = 0.55;
const ZOOM_MAX = 1.9;

export function createTaerinHome(options: Home3DOptions): Home3D {
  const { canvas } = options;
  const reducedMotion = options.reducedMotion ?? false;

  /* ⚡ v3.9.0 — 폰은 pixelRatio 상한 1.5(픽셀 4배 부담 제거), MSAA 도 끕니다. */
  const mobile = isMobileLike();
  const ratio = scenePixelRatio(window.devicePixelRatio || 1, mobile);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !mobile && ratio < 1.5,
    alpha: false,
    powerPreference: "high-performance",
  } as THREE.WebGLRendererParameters);
  renderer.setPixelRatio(ratio);
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 640, false);

  const scene = new THREE.Scene();
  const sky = makeSky();
  // 창밖·벽 위로 보이는 하늘 — 검은 화면이 아니라 포근한 낮빛으로 채웁니다.
  paintSky(sky, "#d8ecff", "#fff4e2");
  scene.background = new THREE.Color("#f3e6d2");
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xfff6e8, 0xc9b092, 1.3);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.32);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.25);
  sun.position.set(4, 9, 6);
  scene.add(sun);
  const warm = new THREE.PointLight(0xffe6b8, 0.55, 16);
  warm.position.set(0, 2.6, 0);
  scene.add(warm);

  let level = options.level;
  let wallpaper = options.wallpaper;
  let floor = options.floor;
  let furniture = options.furniture.slice();

  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 120);
  const orbit = { yaw: 0, pitch: CAMERA_PITCH_DEFAULT };
  let zoom = 1;
  let zoomTarget = 1;
  const target = new THREE.Vector3(0, 1.45, 0);

  /* ---------------- 방·가구 ---------------- */
  const roomHolder = new THREE.Group();
  scene.add(roomHolder);
  let room: RoomBuilt | null = null;
  const furnitureGroup = new THREE.Group();
  roomHolder.add(furnitureGroup);
  const furnitureMeshes = new Map<string, THREE.Group>();
  let selected: string | null = null;
  let placing: PlacingState | null = null;
  /** 📺 TV 방송이 켜져 있는지 — 화면 텍스처·빛·아바타 방향에 쓰입니다 */
  let tvOn = false;
  const tvLights = new Map<string, THREE.PointLight>();
  /** 배치 모드 — 가구를 들지 않아도 칸 격자를 보여 줍니다 */
  let gridVisible = false;
  let frontMode: "hidden" | "ghost" = "hidden";

  const gridGroup = new THREE.Group();
  roomHolder.add(gridGroup);
  const ghostGroup = new THREE.Group();
  roomHolder.add(ghostGroup);
  const ringGroup = new THREE.Group();
  roomHolder.add(ringGroup);
  let hoverCell: { cx: number; cy: number } | null = null;

  /* 🫳 v3.9.3 — 꾹 눌러 든 가구 — 바닥에서 0.18m 떠오르고 발밑에 초록·노랑 그림자가 생깁니다.
     (2026-12-14 사용자 요청: "모바일 방 꾸미기 표준 — 꾹 누르면 들리고, 끌어서 옮긴다") */
  const LIFT_Y = 0.18;
  let liftAmount = 0;
  const liftGroup = new THREE.Group();
  roomHolder.add(liftGroup);
  const liftColors = { disc: 0x7ee0a8, ring: 0xffd166 };

  function rebuildRoom(): void {
    if (room) {
      roomHolder.remove(room.group);
      room.dispose();
    }
    room = buildRoom(level, wallpaper, floor);
    roomHolder.add(room.group);
    room.frontWall.visible = frontMode === "ghost";
    rebuildFurniture();
    rebuildGrid();
  }

  function rebuildFurniture(): void {
    for (const child of [...furnitureGroup.children]) {
      furnitureGroup.remove(child);
      child.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    }
    furnitureMeshes.clear();
    tvLights.clear();
    for (const entry of furniture) {
      const group = buildFurniture(entry.item);
      const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
      const center = cellCenter(entry.x, entry.y, w, h, level);
      group.position.set(center.x, entry.item === selected ? liftAmount * LIFT_Y : 0, center.z);
      group.rotation.y = -(Math.PI / 180) * (entry.rot ?? 0);
      group.userData.item = entry.item;
      furnitureGroup.add(group);
      furnitureMeshes.set(entry.item, group);
      // 📺 TV 는 화면 빛(점광원)을 함께 달아 둡니다 — 켤 때만 보입니다.
      if (group.userData.kind === "tv") {
        const screen = group.userData.screen as THREE.Mesh | undefined;
        const light = new THREE.PointLight(0x8fd8ff, 0, 6.5, 2);
        light.position.set(0, 1.15, 0.85);
        light.visible = false;
        group.add(light);
        tvLights.set(entry.item, light);
        const glow = group.userData.glow as THREE.Mesh | undefined;
        if (glow) {
          glow.visible = tvOn;
          (glow.material as THREE.MeshBasicMaterial).opacity = tvOn ? 0.4 : 0;
        }
        if (screen && tvOn) applyTvScreen(screen, true);
      }
    }
    updateRing();
    updateLiftShadow();
    rebuildGrid();
    if (tvOn) faceTheTv();
  }

  /* ---------------- 📺 TV 방송 ---------------- */
  function tvGroups(): THREE.Group[] {
    return [...furnitureMeshes.values()].filter((group) => group.userData.kind === "tv");
  }

  function applyTvScreen(screen: THREE.Mesh, on: boolean): void {
    const material = screen.material as THREE.MeshBasicMaterial;
    material.map = tvTexture(on ? "on" : "off");
    material.needsUpdate = true;
  }

  /** 켜진 TV 쪽으로 몸을 돌립니다 — 화면을 보고 있는 모습 */
  function faceTheTv(): void {
    const group = tvGroups()[0];
    if (!group) return;
    const dx = group.position.x - player.x;
    const dz = group.position.z - player.z;
    if (Math.hypot(dx, dz) < 0.15) return;
    player.target = null;
    player.heading = Math.atan2(dx, dz);
  }

  function setTvOn(on: boolean): void {
    tvOn = on;
    for (const group of tvGroups()) {
      const screen = group.userData.screen as THREE.Mesh | undefined;
      if (screen) applyTvScreen(screen, on);
      const glow = group.userData.glow as THREE.Mesh | undefined;
      if (glow) {
        glow.visible = on;
        const material = glow.material as THREE.MeshBasicMaterial;
        material.opacity = on ? 0.4 : 0;
      }
    }
    for (const light of tvLights.values()) {
      light.visible = on;
      light.intensity = on ? 1.6 : 0;
    }
    if (on) faceTheTv();
  }

  function tvState(): { on: boolean; screens: number; facing: boolean } {
    const groups = tvGroups();
    const group = groups[0];
    let facing = false;
    if (group) {
      const want = Math.atan2(group.position.x - player.x, group.position.z - player.z);
      let diff = figure.root.rotation.y - want;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      facing = Math.abs(diff) < 0.5;
    }
    return { on: tvOn, screens: groups.length, facing };
  }

  /**
   * 🫳 v3.9.3 — 든 가구의 **바닥 그림자**를 그립니다.
   * 초록 원판(놓을 수 있는 바닥) + 노랑 테두리 — 가구를 든 채 끌어 옮길 때 발밑이 보입니다.
   */
  function updateLiftShadow(): void {
    for (const child of [...liftGroup.children]) {
      liftGroup.remove(child);
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | undefined;
      material?.dispose?.();
    }
    if (!selected || liftAmount < 0.02) return;
    const entry = furniture.find((row) => row.item === selected);
    if (!entry) return;
    const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
    const center = cellCenter(entry.x, entry.y, w, h, level);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({
        color: liftColors.disc,
        transparent: true,
        opacity: 0.34 * liftAmount,
        depthWrite: false,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(center.x, 0.026, center.z);
    disc.scale.set(w * 1.02, h * 1.02, 1);
    liftGroup.add(disc);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.52, 26),
      new THREE.MeshBasicMaterial({
        color: liftColors.ring,
        transparent: true,
        opacity: 0.9 * liftAmount,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, 0.032, center.z);
    ring.scale.set(w * 1.02, h * 1.02, 1);
    liftGroup.add(ring);
  }

  function updateRing(): void {
    for (const child of [...ringGroup.children]) {
      ringGroup.remove(child);
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    }
    if (!selected) return;
    const entry = furniture.find((row) => row.item === selected);
    if (!entry) return;
    const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
    const center = cellCenter(entry.x, entry.y, w, h, level);
    // 테두리는 가구가 차지하는 칸을 따라갑니다(가구를 둘러싸도록 살짝 크게).
    const ringOuter = Math.max(w, h) * 0.62;
    const geo = new THREE.RingGeometry(ringOuter, ringOuter + 0.07, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: "#ffd166",
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, 0.03, center.z);
    ringGroup.add(ring);
  }

  /* ---------------- 배치 격자·미리보기 ---------------- */
  function cellIsOk(cx: number, cy: number): boolean {
    if (!placing) return false;
    const [w, h] = footprintOf(placing.item, placing.rot);
    if (cx < 0 || cy < 0) return false;
    const grid = roomLevel(level);
    if (cx + w > grid.cols || cy + h > grid.rows) return false;
    for (const entry of furniture) {
      if (entry.item === placing.item) continue;
      const [ew, eh] = footprintOf(entry.item, entry.rot ?? 0);
      if (
        cx < entry.x + ew &&
        entry.x < cx + w &&
        cy < entry.y + eh &&
        entry.y < cy + h
      ) {
        return false;
      }
    }
    return true;
  }

  function rebuildGrid(): void {
    for (const child of [...gridGroup.children]) {
      gridGroup.remove(child);
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | undefined;
      material?.dispose();
    }
    if (!gridVisible) return;
    const grid = roomLevel(level);
    const okParts: Part[] = [];
    const badParts: Part[] = [];
    for (let cy = 0; cy < grid.rows; cy += 1) {
      for (let cx = 0; cx < grid.cols; cx += 1) {
        const center = cellCenter(cx, cy, 1, 1, level);
        // 손에 든 가구가 없으면 '놓을 수 있는 칸'만 밝게 보여 줍니다.
        const ok = placing ? cellIsOk(cx, cy) : true;
        const target = ok ? okParts : badParts;
        target.push(
          box(0.9, 0.02, 0.9, ok ? "#7ee0a8" : "#ff8d8d", {
            x: center.x,
            y: 0.02,
            z: center.z,
          }),
        );
      }
    }
    for (const [list, color] of [
      [okParts, 0x7ee0a8],
      [badParts, 0xff8d8d],
    ] as const) {
      if (!list.length) continue;
      const mesh = mergeParts(list, { glow: true });
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.transparent = true;
      material.opacity = 0.34;
      material.depthWrite = false;
      material.color.setHex(color);
      gridGroup.add(mesh);
    }
  }

  function rebuildGhost(): void {
    for (const child of [...ghostGroup.children]) {
      ghostGroup.remove(child);
      child.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | undefined;
        if (material && !Array.isArray(material)) material.dispose();
      });
    }
    if (!placing) return;
    const group = buildFurniture(placing.item);
    group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.material) return;
      const base = mesh.material as THREE.MeshLambertMaterial;
      const clone = base.clone();
      clone.transparent = true;
      clone.opacity = 0.55;
      mesh.material = clone;
    });
    ghostGroup.add(group);
  }

  function moveGhost(cx: number, cy: number): void {
    if (!placing || !ghostGroup.children.length) return;
    const [w, h] = footprintOf(placing.item, placing.rot);
    const center = cellCenter(cx, cy, w, h, level);
    const ghost = ghostGroup.children[0];
    ghost.position.set(center.x, 0.02, center.z);
    ghost.rotation.y = -(Math.PI / 180) * placing.rot;
  }

  /* ---------------- 아바타 ---------------- */
  const figure: Figure = buildAvatarFigure(options.avatar, false);
  /* 🧍 v3.8.0 — 내 집에서도 마을과 같은 VRM 아바타 한 사람(팔 내린 자세 공통).
   * 🞞 v3.9.0 — VRM 을 쓰면 처음부터 인형 몸을 감춥니다(로드 전 인형이 번쩍이지 않게). */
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
          // 🧍 v3.8.1 — VRM 이 오지 못하면 인형이 그대로 서 있습니다(빈 방 금지).
          figure.body.visible = true;
        },
      });

  /* 검사용 — 내 집 아바타가 실제로 방 안에 서 있는지(사라지지 않았는지) 물어봅니다. */
  const avatarProbe = (): {
    vrm: boolean;
    vrmReady: boolean;
    bodyVisible: boolean;
    inScene: boolean;
    /** 👕 v3.9.6 — 지금 입은 옷(그림 map 포함) — 옷이 유지되는지 검사합니다 */
    look: unknown;
    /** 🪑 v3.9.7 — 지금 자세(stand·sit·lie·hug) */
    pose: string;
    walking: boolean;
  } => ({
    vrm: Boolean(vrm),
    vrmReady: Boolean(vrm?.ready()),
    bodyVisible: figure.body.visible,
    inScene: Boolean(figure.root.parent),
    look: vrm?.look() ?? null,
    /* 🪑 v3.9.7 — 지금 자세(검사용) */
    pose: poseId,
    walking: player.walking,
  });
  (window as unknown as { __taerinHomeAvatar?: () => unknown }).__taerinHomeAvatar = avatarProbe;
  const start = {
    x: roomLevel(level).cols / 2 - 2.1,
    z: roomLevel(level).rows / 2 - 0.75,
  };
  figure.root.position.set(start.x, 0, start.z);
  figure.root.rotation.y = Math.PI;
  figure.umbrella.visible = false;
  scene.add(figure.root);

  const player = {
    x: start.x,
    z: start.z,
    heading: Math.PI,
    target: null as { x: number; z: number } | null,
    intent: { right: 0, forward: 0 },
    walking: false,
    phase: 0,
  };

  /* 🪑 v3.7.0 — 마을과 같은 공용 자세(앉기·눕기·포옹) */
  let poseId = "stand";
  let poseWeight = 0;
  let exitFired = false;

  const saySprite: { mesh: THREE.Sprite | null } = { mesh: null };
  function clearBubble(): void {
    if (saySprite.mesh) {
      scene.remove(saySprite.mesh);
      saySprite.mesh.material.map?.dispose();
      saySprite.mesh.material.dispose();
      saySprite.mesh = null;
    }
  }
  let bubbleTimer: number | null = null;
  function sayBubble(text: string): void {
    clearBubble();
    const canvasEl = document.createElement("canvas");
    canvasEl.width = 512;
    canvasEl.height = 160;
    const ctx = canvasEl.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    const radius = 40;
    ctx.beginPath();
    ctx.moveTo(radius, 8);
    ctx.lineTo(512 - radius, 8);
    ctx.quadraticCurveTo(504, 8, 504, 48);
    ctx.lineTo(504, 108);
    ctx.quadraticCurveTo(504, 148, 464, 148);
    ctx.lineTo(radius, 148);
    ctx.quadraticCurveTo(8, 148, 8, 108);
    ctx.lineTo(8, 48);
    ctx.quadraticCurveTo(8, 8, radius, 8);
    ctx.fill();
    ctx.fillStyle = "#3a3550";
    ctx.font = "600 34px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const clipped = text.length > 22 ? `${text.slice(0, 21)}…` : text;
    ctx.fillText(clipped, 256, 80);
    const texture = new THREE.CanvasTexture(canvasEl);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(2.4, 0.75, 1);
    sprite.position.set(player.x, 2.25, player.z);
    scene.add(sprite);
    saySprite.mesh = sprite;
    if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
    bubbleTimer = window.setTimeout(() => {
      clearBubble();
      bubbleTimer = null;
    }, 2600);
  }

  /* ---------------- 충돌 ---------------- */
  function blockers(): Blockers {
    const rects: RectBlocker[] = [];
    // 👗 옷장(왼쪽 벽) — 통과하지 못합니다.
    const gridNow = roomLevel(level);
    rects.push({
      id: "home-wardrobe",
      x: -gridNow.cols / 2 + 0.36,
      z: Math.min(gridNow.rows / 2 - 1.0, 1.9),
      hw: 0.38,
      hd: 0.75,
    });
    for (const entry of furniture) {
      const info = furnitureInfo(entry.item);
      if (!info.solid) continue;
      // 가구가 차지하는 칸이 곧 보이는 크기 — 그 크기만큼 막습니다.
      const [w, h] = footprintOf(entry.item, entry.rot ?? 0);
      const center = cellCenter(entry.x, entry.y, w, h, level);
      rects.push({
        id: entry.item,
        x: center.x,
        z: center.z,
        hw: Math.max(0.2, w / 2 - 0.04),
        hd: Math.max(0.2, h / 2 - 0.04),
      });
    }
    return { rects, circles: [] };
  }

  /** VRM 숨쉬기·자세에 쓰는 화면 시간(초) */
  let elapsed = 0;

  function stepPlayer(dt: number): void {
    elapsed += dt;
    let mx = 0;
    let mz = 0;
    const speed = AVATAR_SPEED;
    const cos = Math.cos(orbit.yaw);
    const sin = Math.sin(orbit.yaw);
    if (player.intent.right || player.intent.forward) {
      // 카메라가 보는 방향 기준 — 화면 위쪽(앞)이 카메라 반대쪽(-z)입니다.
      mx += -player.intent.forward * sin + player.intent.right * cos;
      mz += -player.intent.forward * cos - player.intent.right * sin;
      player.target = null;
    } else if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.08) {
        player.target = null;
      } else {
        mx = dx / distance;
        mz = dz / distance;
      }
    }
    const moving = Math.hypot(mx, mz) > 0.01;
    if (moving) {
      const length = Math.hypot(mx, mz) || 1;
      const stepX = (mx / length) * speed * dt;
      const stepZ = (mz / length) * speed * dt;
      const block = blockers();
      const next = slideStep(player.x, player.z, player.x + stepX, player.z + stepZ, block, AVATAR_RADIUS);
      const clamped = clampAvatar(next.x, next.z, level);
      if (Math.abs(clamped.x - player.x) + Math.abs(clamped.z - player.z) < 1e-5) {
        player.target = null;
      }
      player.x = clamped.x;
      player.z = clamped.z;
      player.heading = Math.atan2(stepX, stepZ);
      player.walking = true;
    } else {
      player.walking = false;
    }
    figure.root.position.set(player.x, 0, player.z);
    // 부드럽게 방향 전환
    let diff = player.heading - figure.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    figure.root.rotation.y += diff * Math.min(1, dt * 12);

    if (player.walking) {
      player.phase += dt * 8;
      const swing = Math.sin(player.phase) * 0.5;
      figure.legs[0].rotation.x = swing;
      figure.legs[1].rotation.x = -swing;
      figure.arms[0].rotation.x = -swing * 0.7;
      figure.arms[1].rotation.x = swing * 0.7;
      figure.root.position.y = Math.abs(Math.sin(player.phase)) * 0.045;
    } else {
      figure.legs[0].rotation.x *= 0.8;
      figure.legs[1].rotation.x *= 0.8;
      figure.arms[0].rotation.x *= 0.8;
      figure.arms[1].rotation.x *= 0.8;
      player.phase = 0;
      figure.root.position.y *= 0.8;
      if (reducedMotion) figure.root.position.y = 0;
    }
    /* 🪑 공용 자세 — 걸으면 서기로, 서 있으면 앉기·눕기·포옹으로 부드럽게. */
    const pose = poseById(poseId);
    if (player.walking && pose?.persistent) poseId = "stand";
    const wanted = pose && poseId !== "stand" ? 1 : 0;
    poseWeight += (wanted - poseWeight) * Math.min(1, dt * 8);
    if (poseWeight > 0.01) {
      const p = figurePose(blendPose(REST_VALUES, (poseById(poseId) ?? poseById("stand")!).values, poseWeight));
      figure.body.rotation.x = p.bodyPitch;
      figure.body.position.y = p.bodyY;
      figure.body.position.z = p.bodyZ;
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

    /* 🧍 VRM — 같은 걷기·자세 값을 VRM 뼈에 겁니다(내 집도 마을과 같은 사람). */
    if (vrm) {
      vrm.update({
        swing: player.walking ? Math.sin(player.phase) * 0.5 : 0,
        walking: player.walking,
        walkPhase: player.phase,
        walkWeight: player.walking ? 1 : 0,
        idle: elapsed,
        pose: blendPose(REST_VALUES, (poseById(poseId) ?? poseById("stand")!).values, poseWeight),
        poseWeight,
      });
    }

    /* 🚪 왼쪽 문 — 문 앞(x 가장자리)에 닿으면 밖으로 나갑니다(위 ← 마을로 도 그대로). */
    const half = roomLevel(level).cols / 2;
    if (!exitFired && player.x < -half + 0.58 && Math.abs(player.z) < 1.05) {
      exitFired = true;
      options.onExit?.();
    }

    if (saySprite.mesh) saySprite.mesh.position.set(player.x, 2.25, player.z);
  }

  /* ---------------- 카메라 ---------------- */
  function fitDistance(width: number, height: number): number {
    const grid = roomLevel(level);
    const aspect = width / Math.max(1, height);
    const fov = (camera.fov * Math.PI) / 180;
    const tanV = Math.tan(fov / 2);
    const tanH = tanV * aspect;
    const depth = grid.rows + 0.8;
    const wide = grid.cols + (grid.terrace ? 3.3 : 0.6);
    const distV = depth / 2 / tanV;
    const distH = wide / 2 / Math.max(0.18, tanH);
    // 방 둘레에 살짝 여백을 둬서 10×10·14×14 방 전체가 시원하게 한눈에 들어옵니다.
    return Math.max(distV, distH) * 1.06;
  }

  function updateCamera(instant = false): void {
    const grid = roomLevel(level);
    // 2단계는 오른쪽 테라스까지 한 화면에 담으려고 시선을 살짝 오른쪽으로 옮깁니다.
    target.x = grid.terrace ? 0.9 : 0;
    const base = fitDistance(
      canvas.clientWidth || 390,
      canvas.clientHeight || 640,
    );
    const distance = base * zoom;
    camera.position.set(
      target.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * distance,
      target.y + Math.sin(orbit.pitch) * distance,
      target.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * distance,
    );
    camera.lookAt(target);
    if (instant) camera.updateProjectionMatrix();
  }

  /* ---------------- 레이캐스트 ---------------- */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  function floorCell(ndcX: number, ndcY: number): { cx: number; cy: number; x: number; z: number } | null {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.ray.intersectPlane(floorPlane, hitPoint);
    if (!hit) return null;
    const grid = roomLevel(level);
    if (Math.abs(hitPoint.x) > grid.cols / 2 + 0.1) return null;
    if (hitPoint.z > grid.rows / 2 + 0.1 || hitPoint.z < -grid.rows / 2 - 3.2) return null;
    const cell = cellAt(hitPoint.x, hitPoint.z, level);
    return { ...cell, x: hitPoint.x, z: hitPoint.z };
  }

  function hitTest(ndcX: number, ndcY: number): HomeHit {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([furnitureGroup, figure.root], true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        if (node.userData?.item) {
          return { kind: "furniture", item: String(node.userData.item) };
        }
        if (node === figure.root) return { kind: "avatar" };
        node = node.parent;
      }
    }
    const cell = floorCell(ndcX, ndcY);
    if (cell) return { kind: "floor", cx: cell.cx, cy: cell.cy, x: cell.x, z: cell.z };
    return null;
  }

  /* ---------------- 처음 만들기 ---------------- */
  rebuildRoom();
  rebuildGhost();
  updateCamera(true);

  /* ---------------- 공개 API ---------------- */
  return {
    frame(dt: number) {
      stepPlayer(Math.min(dt, 0.05));
      if (Math.abs(zoom - zoomTarget) > 0.001) {
        zoom += (zoomTarget - zoom) * Math.min(1, dt * 8);
      }
      if (tvOn && !reducedMotion) {
        // 스캔라인이 위에서 아래로 흐르고, 화면 빛이 살짝 일렁입니다.
        const texture = tvTexture("on");
        texture.offset.y = (texture.offset.y + dt * 0.14) % 1;
        const flicker = 1.45 + Math.sin(performance.now() / 320) * 0.18;
        for (const light of tvLights.values()) light.intensity = flicker;
      }
      /* 🫳 든 가구를 0.18m 띄우는 애니메이션 — 확 잡아채지 않고 살짝 떠오릅니다. */
      const wantLift = selected && furnitureMeshes.has(selected) ? 1 : 0;
      if (Math.abs(wantLift - liftAmount) > 0.002) {
        liftAmount += (wantLift - liftAmount) * Math.min(1, dt * 16);
        for (const [item, group] of furnitureMeshes) {
          group.position.y = item === selected ? liftAmount * LIFT_Y : 0;
        }
        updateLiftShadow();
      }
      updateCamera();
      if (room?.frontWall) room.frontWall.visible = frontMode === "ghost";
      renderer.render(scene, camera);
    },
    setPose(id: string): boolean {
      const def = poseById(id);
      if (!def) return false;
      poseId = def.id;
      if (id !== "stand") player.target = null;
      return true;
    },
    pose: () => poseId,
    resize(width: number, height: number) {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w / h < 0.75 ? 62 : 52;
      camera.updateProjectionMatrix();
    },
    hitTest,
    setIntents(right: number, forward: number) {
      player.intent.right = right;
      player.intent.forward = forward;
    },
    walkToPointer(ndcX: number, ndcY: number) {
      const cell = floorCell(ndcX, ndcY);
      if (!cell) return false;
      const inside = clampAvatar(cell.x, cell.z, level);
      player.target = { x: inside.x, z: inside.z };
      return true;
    },
    orbit(dx: number, dy: number) {
      orbit.yaw -= dx;
      orbit.pitch = Math.min(
        CAMERA_PITCH_MAX,
        Math.max(CAMERA_PITCH_MIN, orbit.pitch + dy),
      );
    },
    resetView() {
      orbit.yaw = 0;
      orbit.pitch = CAMERA_PITCH_DEFAULT;
      zoomTarget = 1;
    },
    zoomBy(factor: number) {
      zoomTarget = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomTarget * factor));
    },
    zoomLevel() {
      return zoomTarget;
    },
    setLayout(nextLevel, nextWallpaper, nextFloor, nextFurniture) {
      const roomChanged =
        nextLevel !== level || nextWallpaper !== wallpaper || nextFloor !== floor;
      level = nextLevel;
      wallpaper = nextWallpaper;
      floor = nextFloor;
      furniture = nextFurniture.slice();
      if (roomChanged) {
        const keep = { x: player.x, z: player.z };
        rebuildRoom();
        rebuildGhost();
        const inside = clampAvatar(keep.x, keep.z, level);
        player.x = inside.x;
        player.z = inside.z;
        updateCamera(true);
      } else {
        rebuildFurniture();
        rebuildGhost();
      }
    },
    setPlacement(next) {
      const changed = (placing?.item ?? "") !== (next?.item ?? "");
      placing = next;
      if (changed) {
        rebuildGhost();
      }
      rebuildGrid();
      if (placing && hoverCell) moveGhost(hoverCell.cx, hoverCell.cy);
    },
    setGridVisible(on: boolean) {
      if (gridVisible === on) return;
      gridVisible = on;
      rebuildGrid();
    },
    hoverPointer(ndcX: number, ndcY: number) {
      if (!placing) return;
      const cell = floorCell(ndcX, ndcY);
      if (!cell) {
        hoverCell = null;
        return;
      }
      hoverCell = { cx: cell.cx, cy: cell.cy };
      moveGhost(cell.cx, cell.cy);
    },
    setSelected(item) {
      selected = item;
      updateRing();
      if (!item) liftAmount = 0;
      updateLiftShadow();
    },
    liftState() {
      const entry = selected ? furniture.find((row) => row.item === selected) : null;
      return { item: entry ? selected : null, y: Number((liftAmount * LIFT_Y).toFixed(3)) };
    },
    setFrontWall(mode) {
      frontMode = mode;
      if (room) room.frontWall.visible = mode === "ghost";
    },
    nearest() {
      return nearestFurniture(furniture, { x: player.x, z: player.z }, level, 1.3);
    },
    playerPose() {
      return { x: player.x, z: player.z, heading: player.heading, walking: player.walking };
    },
    setTvOn,
    tvState,
    sayBubble,
    dispose() {
      clearBubble();
      if (bubbleTimer !== null) window.clearTimeout(bubbleTimer);
      const holder = window as unknown as { __taerinHomeAvatar?: () => unknown };
      if (holder.__taerinHomeAvatar === avatarProbe) delete holder.__taerinHomeAvatar;
      /* 🧍 v3.8.1 — VRM 리그를 반납합니다(안 하면 화면을 오갈 때마다 12MB 모델·크기 구독이 쌓입니다). */
      vrm?.dispose();
      room?.dispose();
      furnitureGroup.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      renderer.forceContextLoss();
      renderer.dispose();
    },
  };
}

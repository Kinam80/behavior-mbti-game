/**
 * 👕 태린이 마을 — VRM 옷을 **실제 천 그림(CanvasTexture)** 으로 그립니다 (v3.9.6).
 *
 * ## 왜 만들었나 (2026-12-14, 사용자 확정)
 * "후드티 때문에 힘들면 **흰색 티 + 바지**를 입히고 그걸 기본 아바타로 적용해."
 *
 * 예전(v3.9.1~3.9.5)에는 VRM 에 이미 구워진 후드티 텍스처 위에 `color` 만 곱해서,
 * 체육복을 골라도 **남색 후드티 그림자·주머니·끈이 그대로** 비쳤습니다.
 * 이제 옷(`Tops`·`Bottoms`·`Shoes`) 재질의 `map` 을 **이 파일이 그린 그림**으로 갈아 끼웁니다.
 * - 기본 옷 = 깔끔한 **흰 티 + 단정한 바지 + 흰 운동화**
 * - 체육복 = **산뜻한 트랙탑(두 줄 스트라이프) + 체육복 바지(옆 줄) + 운동화**
 *
 * ## VRM 옷 텍스처 좌표 (추측 금지 — `scratch-v396/uv-island-table.py` 로 실측)
 * `.vrm` 텍스처는 `flipY = false` 라 **그림의 위쪽 줄이 v = 0** 입니다.
 *   - 왼팔 소매   u 0.705~0.992 · v 0.092~0.480
 *   - 오른팔 소매 u 0.008~0.295 · v 0.092~0.480
 *   - 몸통(상의)  u 0.107~0.893 · v 0.466~0.997   (아래로 갈수록 밑단)
 *   - 소매 커프   v 0.42~0.48 (손목 쪽 끝)
 *   - 목·어깨깃   v 0.466~0.53
 *   - 하의(다리)  한 다리 = u 0.021~0.48 / 0.52~0.979 · v 0.008~0.995
 *   - 신발        u 0.031~0.968 · v 0.271~0.995
 * 그래서 스트라이프는 **u(가로)**, 밑단·커프·허리 밴드는 **v(세로)** 기준으로 그립니다.
 *
 * ## 규칙
 * 1. 그림이 없으면(브라우저 밖·jsdom) `null` — 이때는 색만 칠합니다.
 * 2. 같은 그림은 **한 번만** 그려 모든 VRM 인스턴스(마을·내 집·사냥터·낚시터·미리보기)가 함께 씁니다.
 *    그래서 `texture.userData.shared = true` 로 표시하고, 화면을 닫을 때 지우지 않습니다.
 * 3. 원본 텍스처의 **알파(구멍·옷깃 잘림)** 를 그대로 따릅니다 — 옷 모양이 깨지지 않게.
 *
 * ## 🐞 v3.9.7 — "입혀봤는데 갑자기 옷이 사라졌어" 를 막는 세 겹 방어
 * 2026-12-15 사용자 제보(실기): 옷을 갈아입히면 옷이 통째로 사라진 것처럼 보였습니다.
 * 원인 후보 중 가장 위험한 것은 **알파 마스크(destination-in)** 였습니다. 원본 텍스처 이미지가
 * 아직 디코드되지 않았거나(폭·높이 0), 닫힌 `ImageBitmap` 이거나, 알파가 통째로 비어 있으면
 * `alphaCtx.drawImage()` 가 **아무것도 그리지 않고 조용히 성공**하고, 그 빈 마스크로 `destination-in` 을 걸면
 * 방금 그린 옷 그림까지 **전부 투명**해집니다(옷이 사라짐). 게다가 그림은 전역 캐시(`cache`)에 남아
 * 그 옷을 고를 때마다 계속 사라집니다.
 * 그래서 이제:
 *   (a) 원본 이미지가 **그릴 수 있는 상태**(폭·높이 > 0)일 때만 마스크를 만듭니다.
 *   (b) 마스크의 알파가 실제로 살아 있는지 **표본 픽셀**로 확인하고(> 2%), 비어 있으면 마스크를 쓰지 않습니다.
 *   (c) 마스크를 건 **결과**도 다시 확인해, 옷이 5% 미만으로 지워졌으면 **불투명한 옷 그림으로 되돌립니다**.
 *   (d) `userData.masked`·`userData.alphaCoverage` 에 결과를 남겨 E2E 가 숫자로 검사합니다.
 */

import * as THREE from "three";

export type ClothKind = "tops" | "bottoms" | "shoes";

/** 옷 그림의 종류 — 몸에 그려 넣는 무늬 */
export type ClothPattern = "plain" | "sport" | "pleat" | "sneaker" | "check";

export interface ClothDesign {
  kind: ClothKind;
  pattern: ClothPattern;
  /** 천 기본색 */
  base: string;
  /** 밑단·커프·허리 밴드 색 */
  band?: string;
  /** 깃(목) 색 */
  collar?: string;
  /** 옆 줄 스트라이프 색 — 앞에서부터 두 줄 */
  stripes?: string[];
  /** 운동화 밑창·깔창 색 */
  accent?: string;
  /** 그림 크기(가로) — 원본 텍스처 비율에 맞춥니다 */
  width?: number;
  height?: number;
}

const MAX_WIDTH = 1024;
/**
 * 🐞 v3.10.0 — 동시에 살려 두는 천 그림 수.
 *
 * 옷마다 1024² 그림(RGBA ≈ 4MB)을 GPU 에 올립니다. 제한 없이 쌓으면 스튜디오에서 옷을
 * 수십 번 갈아입은 뒤 **WebGL 컨텍스트가 메모리 부족으로 끊깁니다**(2026-12-15 E2E 실측:
 * 옷 12벌 + 머리 14종을 연속으로 고르면 `CONTEXT_LOST_WEBGL`). 그래서 오래된 그림은 버립니다. —
 * 버려도 `texture.image`(캔버스)는 남아 있어, 다시 필요해지면 three 가 알아서 올립니다.
 */
const MAX_CACHED = 14;

/** 같은 그림을 다시 그리지 않게 — 키는 디자인 + 크기(삽입 순서 = 오래된 순) */
const cache = new Map<string, THREE.CanvasTexture>();

function cacheKey(design: ClothDesign, width: number, height: number): string {
  return [
    design.kind,
    design.pattern,
    design.base,
    design.band ?? "",
    design.collar ?? "",
    (design.stripes ?? []).join(","),
    design.accent ?? "",
    width,
    height,
  ].join("|");
}

/** `#rrggbb` 를 밝기 배율로 — 그라데이션·그림자에 씁니다 */
export function shadeHex(hex: string, factor: number): string {
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString()}`;
}

function mixHex(a: string, b: string, t: number): string {
  const left = new THREE.Color(a);
  const right = new THREE.Color(b);
  return `#${left.lerp(right, t).getHexString()}`;
}

/** 캔버스를 못 쓰는 곳(jsdom·노드)에서는 null */
function makeCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * 캔버스에 **실제로 불투명한 픽셀이 얼마나 있는지**(0~1) — 32×32 표본으로 빠르게 봅니다.
 *
 * 🐞 v3.9.7 — 빈 마스크로 옷을 지워 버리는 사고를 숫자로 막는 자리입니다.
 * (`destination-in` 은 마스크가 비어 있으면 **조용히** 전부 지웁니다 — 예외도, 경고도 없습니다.)
 */
function opaqueCoverage(canvas: HTMLCanvasElement): number {
  const SAMPLE = 32;
  const small = makeCanvas(SAMPLE, SAMPLE);
  const smallCtx = small?.getContext("2d", { willReadFrequently: true });
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!small || !smallCtx || !ctx) return 1; /* 잴 수 없으면 "정상"으로 두고 그림을 살립니다 */
  try {
    smallCtx.drawImage(canvas, 0, 0, SAMPLE, SAMPLE);
    const data = smallCtx.getImageData(0, 0, SAMPLE, SAMPLE).data;
    let solid = 0;
    for (let index = 3; index < data.length; index += 4) {
      if (data[index] > 8) solid += 1;
    }
    return solid / (SAMPLE * SAMPLE);
  } catch {
    /* 캔버스를 읽을 수 없으면(테인트 등) 판단하지 않습니다 */
    return 1;
  }
}

/** 원본 텍스처 이미지를 캔버스에 그릴 수 있는 상태인가 — 닫힌 ImageBitmap·미로드 이미지를 걸러냅니다. */
function drawableImage(source: unknown): CanvasImageSource | null {
  if (!source || typeof source !== "object") return null;
  const sized = source as { width?: number; height?: number; close?: () => void };
  const width = Number(sized.width ?? 0);
  const height = Number(sized.height ?? 0);
  if (!(width > 0) || !(height > 0)) return null;
  return source as CanvasImageSource;
}

/* ---------------- 그리기 도구 ---------------- */

function fillRect(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** 위→아래 부드러운 명암 — 납작한 색이 아니라 천처럼 보이게 */
function softShade(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  const gradient = ctx.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, mixHex(color, "#ffffff", 0.06));
  gradient.addColorStop(0.55, color);
  gradient.addColorStop(1, mixHex(color, "#000000", 0.06));
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
}

/** 아주 옅은 천 결 — 사진 같은 질감(너무 세면 지저분해집니다) */
function fabricNoise(ctx: CanvasRenderingContext2D, width: number, height: number, strength = 0.05): void {
  const dots = Math.round((width * height) / 900);
  ctx.save();
  ctx.globalAlpha = strength;
  for (let index = 0; index < dots; index += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    ctx.fillStyle = Math.random() > 0.5 ? "#ffffff" : "#000000";
    ctx.fillRect(x, y, 1.4, 2.2);
  }
  ctx.restore();
}

/** 밴드(고무단) — 경계에 얇은 선을 넣어 리브처럼 */
function band(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number, lines = 5): void {
  fillRect(ctx, color, x, y, w, h);
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#000000";
  for (let index = 1; index < lines; index += 1) {
    const lineY = y + (h * index) / lines;
    ctx.fillRect(x, lineY, w, Math.max(1, h * 0.02));
  }
  ctx.restore();
}

/* ---------------- 옷 종류별 그리기 ---------------- */

/**
 * 상의 — 목깃·밑단·옆 줄·(체육복이면) 앞 지퍼 줄.
 *
 * 🔍 좌표는 `scripts/uv_quadrant_shot.py`(네 칸 그림)로 **눈으로 확인**한 값입니다:
 *   - v 0.466(어깨) → 0.997(밑단) : 몸통. 위쪽일수록 목·어깨, 아래일수록 밑단
 *   - u 0.5 = 몸 **앞·뒤 한가운데**, u 0.107 / 0.893 = 몸 **옆선**
 *   - 소매는 v 0.09~0.48 — v 띠가 소매를 가로지르는 밴드가 됩니다
 */
function drawTops(ctx: CanvasRenderingContext2D, width: number, height: number, design: ClothDesign): void {
  softShade(ctx, design.base, 0, 0, width, height);
  const U = (value: number) => value * width;
  const V = (value: number) => value * height;
  const bandColor = design.band ?? shadeHex(design.base, 0.88);

  /* 소매 커프 — 손목 쪽(v 0.44~0.48)은 밴드로 조입니다 */
  band(ctx, bandColor, 0, V(0.44), width, V(0.042), 4);

  /* 옆 줄 스트라이프 — **앞에서 보이는 옆선**(u 0.375 · 0.625 거울)을 따라 두 줄씩.
     (`scripts/uv_quadrant_shot.py` 로 확인: 앞가슴 = u 0.375~0.625, u 0.5 = 앞 한가운데) */
  const stripes = design.stripes ?? [];
  stripes.forEach((color, index) => {
    const offset = 0.022 * index;
    const widthRatio = 0.018;
    const rightSide = 0.35 + offset; // 캐릭터 오른쪽 옆선
    const leftSide = 1 - rightSide - widthRatio; // 왼쪽 옆선(거울)
    fillRect(ctx, color, U(rightSide), V(0.466), U(widthRatio), V(0.47));
    fillRect(ctx, color, U(leftSide), V(0.466), U(widthRatio), V(0.47));
    /* 소매에도 같은 두 줄이 어깨에서 손목까지 이어지게 */
    fillRect(ctx, color, U(0.132 + offset), V(0.092), U(0.016), V(0.35));
    fillRect(ctx, color, U(1 - 0.132 - offset - 0.016), V(0.092), U(0.016), V(0.35));
  });

  /* ⚡ v3.10.0 — 체육복은 **세 줄**(삼선). 두 색 줄 뒤에 흰 줄 하나를 더 그립니다. */
  if (design.pattern === "sport") {
    for (const side of [0.35 + 0.044, 1 - (0.35 + 0.044) - 0.018]) {
      fillRect(ctx, "#ffffff", U(side), V(0.466), U(0.018), V(0.47));
      fillRect(ctx, "#ffffff", U(side), V(0.092), U(0.016), V(0.35));
    }
  }

  /* 🎓 v3.10.0 — 하복 교복 체크(굵은 세로·가로 줄) */
  if (design.pattern === "check") {
    const line = design.stripes?.[0] ?? shadeHex(design.base, 0.72);
    ctx.save();
    ctx.globalAlpha = 0.34;
    for (let index = 0; index < 6; index += 1) {
      fillRect(ctx, line, U(0.12 + index * 0.15), 0, Math.max(2, width * 0.014), height);
    }
    for (let index = 0; index < 8; index += 1) {
      fillRect(ctx, line, 0, V(0.04 + index * 0.12), width, Math.max(2, height * 0.008));
    }
    ctx.restore();
  }

  /* 앞·뒤 한가운데 지퍼 줄 — 체육복 트랙탑의 세로 선 */
  if (design.pattern === "sport") {
    const zip = design.collar ?? "#ffffff";
    fillRect(ctx, zip, U(0.494), V(0.5), U(0.012), V(0.43));
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = shadeHex(zip, 0.7);
    for (let index = 0; index < 26; index += 1) {
      ctx.fillRect(U(0.494) - 2, V(0.505) + index * V(0.0162), 4, 3);
    }
    ctx.restore();
  }

  /* 밑단 고무단 (v 0.93~1.0) */
  band(ctx, bandColor, 0, V(0.928), width, V(0.072));

  /* 목깃 — 어깨 바로 아래 한 줄(v 0.468~0.505) */
  if (design.collar) {
    band(ctx, design.collar, 0, V(0.468), width, V(0.037), 3);
    ctx.save();
    ctx.globalAlpha = 0.2;
    fillRect(ctx, "#ffffff", 0, V(0.468), width, Math.max(2, V(0.006)));
    ctx.restore();
  }

  /* 후드 안쪽(어깨 위 동그란 천, v 0.01~0.30 가운데) — 체육복은 카라를 세운 느낌으로 */
  if (design.pattern === "sport") {
    ctx.save();
    ctx.globalAlpha = 0.5;
    fillRect(ctx, bandColor, U(0.24), V(0.012), U(0.52), V(0.29));
    ctx.restore();
  }

  if (design.pattern === "pleat") {
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#000000";
    for (let index = 0; index < 18; index += 1) {
      ctx.fillRect(U(0.107) + (index * (width * 0.786)) / 18, V(0.535), Math.max(1.5, width * 0.004), V(0.4));
    }
    ctx.restore();
  }

  fabricNoise(ctx, width, height, 0.05);
}

/**
 * 하의 — 허리 밴드·발목 커프 (+ 체육복이면 다리 앞선 파이핑).
 *
 * 🔍 `scripts/uv-island-table.py`·`uv_quadrant_shot.py` 실측:
 *   - **v 0.02 = 허리, v 0.98 = 발목** (v ↔ 몸 높이가 -1.00 상관)
 *   - u 는 다리 둘레(앞뒤) — 한 다리 = u 0.02~0.48 / 0.52~0.98
 *   그래서 옆 줄(다리 바깥선)은 u 띠로 그리면 앞·뒤 가운데로 가 버립니다.
 *   대신 **허리 밴드 + 발목 커프 + 앞선 파이핑**으로 체육복 바지를 표현합니다.
 */
function drawBottoms(ctx: CanvasRenderingContext2D, width: number, height: number, design: ClothDesign): void {
  softShade(ctx, design.base, 0, 0, width, height);
  const V = (value: number) => value * height;
  const U = (value: number) => value * width;
  const bandColor = design.band ?? shadeHex(design.base, 0.82);

  /* 허리 밴드 (v 0.02~0.09) — 허리 끈이 있는 트레이닝 바지 */
  band(ctx, bandColor, 0, V(0.02), width, V(0.07), 4);

  /* 발목 커프 (v 0.93~1.0) — 고무단 */
  band(ctx, bandColor, 0, V(0.93), width, V(0.07), 4);

  /* 다리 앞선 파이핑 — 체육복이면 흰 줄 하나 */
  const stripes = design.stripes ?? [];
  if (stripes.length) {
    const color = stripes[0];
    fillRect(ctx, color, U(0.026), V(0.09), U(0.012), V(0.84));
    fillRect(ctx, color, U(0.962), V(0.09), U(0.012), V(0.84));
  }

  fabricNoise(ctx, width, height, 0.05);
}

/** 신발 — 흰 운동화 + 밑창·깔창 포인트 */
function drawShoes(ctx: CanvasRenderingContext2D, width: number, height: number, design: ClothDesign): void {
  const V = (value: number) => value * height;
  softShade(ctx, design.base, 0, 0, width, height);
  /* 밑창 — 신발 UV 의 아래쪽 띠(v 0.271~0.36) */
  band(ctx, design.accent ?? shadeHex(design.base, 0.86), 0, V(0.271), width, V(0.09), 3);
  /* 앞코 — 살짝 밝게 */
  ctx.save();
  ctx.globalAlpha = 0.5;
  fillRect(ctx, mixHex(design.base, "#ffffff", 0.4), 0, V(0.9), width, V(0.1));
  ctx.restore();
  /* 끈 — 짧은 가로줄 몇 개 */
  if (design.pattern === "sneaker") {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = mixHex(design.base, "#000000", 0.25);
    for (let index = 0; index < 5; index += 1) {
      ctx.fillRect(width * (0.3 + index * 0.06), V(0.45 + index * 0.035), width * 0.05, Math.max(1.5, V(0.012)));
    }
    ctx.restore();
  }
  fabricNoise(ctx, width, height, 0.03);
}

/** 옷 종류대로 그립니다 — 한 곳에서만 그리도록 모아 둡니다(마스크 실패 시 "다시 그리기"에 같은 함수를 씁니다) */
function drawCloth(ctx: CanvasRenderingContext2D, width: number, height: number, design: ClothDesign): void {
  if (design.kind === "tops") drawTops(ctx, width, height, design);
  else if (design.kind === "bottoms") drawBottoms(ctx, width, height, design);
  else drawShoes(ctx, width, height, design);
}

/**
 * 옷 그림 하나를 만듭니다. 같은 디자인은 캐시에서 그대로 돌려줍니다.
 *
 * @param design 그림 디자인
 * @param original 원본 텍스처(있으면 **알파**를 그대로 따라 옷 모양이 깨지지 않습니다)
 */
export function clothTexture(design: ClothDesign, original?: THREE.Texture | null): THREE.CanvasTexture | null {
  const image = original?.image as { width?: number; height?: number } | undefined;
  const originalWidth = Number(image?.width ?? 0);
  const originalHeight = Number(image?.height ?? 0);
  let width = design.width ?? Math.max(1024, originalWidth || 1024);
  let height = design.height ?? (originalHeight || width);
  if (width > MAX_WIDTH) {
    height = Math.round((height * MAX_WIDTH) / width);
    width = MAX_WIDTH;
  }

  const key = `${cacheKey(design, width, height)}|alpha:${original ? `${originalWidth}x${originalHeight}` : "-"}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const canvas = makeCanvas(width, height);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  drawCloth(ctx, width, height, design);

  /* 원본 알파만 따라갑니다 — 원본 그림(후드티)의 색은 한 픽셀도 쓰지 않습니다.
     🐞 v3.9.7 — 마스크가 비어 있으면 옷이 통째로 사라지므로, 마스크를 **검증한 뒤에만** 겁니다. */
  let masked = false;
  const source = drawableImage(original?.image);
  if (source && typeof ctx.drawImage === "function") {
    try {
      const alphaCanvas = makeCanvas(width, height);
      const alphaCtx = alphaCanvas?.getContext("2d", { willReadFrequently: true });
      if (alphaCanvas && alphaCtx) {
        alphaCtx.clearRect(0, 0, width, height);
        alphaCtx.drawImage(source, 0, 0, width, height);
        /* (b) 마스크의 알파가 살아 있을 때만 */
        if (opaqueCoverage(alphaCanvas) > 0.02) {
          ctx.globalCompositeOperation = "destination-in";
          ctx.drawImage(alphaCanvas, 0, 0);
          ctx.globalCompositeOperation = "source-over";
          masked = true;
          /* (c) 결과가 너무 많이 지워졌으면 마스크를 포기하고 **불투명한 옷 그림**으로 되돌립니다. */
          if (opaqueCoverage(canvas) < 0.05) {
            ctx.clearRect(0, 0, width, height);
            drawCloth(ctx, width, height, design);
            masked = false;
          }
        }
      }
    } catch {
      /* 알파를 못 따라가도 그림은 그대로 씁니다 — 이때도 옷이 사라지지 않게 다시 그립니다. */
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);
      drawCloth(ctx, width, height, design);
      masked = false;
    }
  }
  ctx.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  /* 🐞 GLTF 로 읽은 텍스처는 flipY = false 입니다 — 같은 규칙을 지켜야 무늬가 제자리에 갑니다. */
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  /* 🎨 v3.10.0 — 옷 무늬도 계단 없이: 밉맵 + 선형 필터 + 비등방(비스듬히 봐도 또렷하게) */
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  texture.userData.shared = true;
  texture.userData.cloth = `${design.kind}:${design.pattern}`;
  /* 🐞 v3.9.7 — 검사(E2E)가 "옷 그림이 실제로 불투명한가"를 숫자로 확인합니다. */
  texture.userData.masked = masked;
  texture.userData.alphaCoverage = Number(opaqueCoverage(canvas).toFixed(3));
  cache.set(key, texture);
  /* 오래된 그림 정리 — GPU 메모리가 넘쳐 컨텍스트가 끊기는 것을 막습니다. */
  while (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value as string | undefined;
    if (!oldest) break;
    const stale = cache.get(oldest);
    cache.delete(oldest);
    stale?.dispose();
  }
  return texture;
}

/** 검사(E2E)·디버그 — 지금까지 그린 그림 수 */
export function clothTextureCount(): number {
  return cache.size;
}

/**
 * UV 좌표계를 눈으로 확인하는 그림 — 네 칸(빨강·초록·파랑·노랑)을 칠합니다.
 * `localStorage['taerin:debug:cloth'] = 'quad'` 일 때만 쓰입니다(검사·튜닝용).
 */
export function debugQuadrantTexture(original?: THREE.Texture | null, mode: "quad" | "cols" = "quad"): THREE.CanvasTexture | null {
  const image = original?.image as { width?: number; height?: number } | undefined;
  const width = Number(image?.width ?? 0) || 1024;
  const height = Number(image?.height ?? 0) || width;
  const canvas = makeCanvas(width, height);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  if (mode === "cols") {
    /* 세로 8칸 — u 가 몸의 어디에 붙는지 봅니다 */
    const colors = ["#ff0000", "#ff9900", "#ffee00", "#33cc33", "#00dddd", "#2255ff", "#9900ff", "#ff00cc"];
    colors.forEach((color, index) => {
      ctx.fillStyle = color;
      ctx.fillRect((width * index) / 8, 0, width / 8, height);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }
  const half = [width / 2, height / 2];
  ctx.fillStyle = "#ff0000";
  ctx.fillRect(0, 0, half[0], half[1]);
  ctx.fillStyle = "#00ff00";
  ctx.fillRect(half[0], 0, half[0], half[1]);
  ctx.fillStyle = "#0000ff";
  ctx.fillRect(0, half[1], half[0], half[1]);
  ctx.fillStyle = "#ffff00";
  ctx.fillRect(half[0], half[1], half[0], half[1]);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

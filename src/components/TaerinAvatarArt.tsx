/**
 * 🧑‍🎨 태린이 지도 — 아바타 그림(파츠 조합형 SVG 일러스트).
 *
 * 2026-12-10 다시 그렸습니다 — "가짓수보다 작화(그림체) 자체를 예쁘게"(태린 양 피드백).
 * - **조형**: 막대 팔다리·네모 몸통을 버리고, 둥근 턱선과 볼 · 가는 목과 어깨선 ·
 *   잘록한 허리 · 부풀어 흐르는 치마 · 손가락이 있는 손 · 발등이 있는 신발로 다시 그렸습니다.
 *   모든 살과 옷에는 **외곽선 + 셀 셰이딩(그늘 한 겹)** 이 들어가 일러스트처럼 보입니다.
 * - **얼굴**: 위쪽이 두꺼운 속눈썹 라인 · 눈꺼풀 주름 · 홍채 그라데이션 · 큰/작은 하이라이트 ·
 *   코 그늘 · 입술 음영까지 넣은 SD 얼굴.
 * - **머리**: 뒤·옆·앞 가닥을 나누고, **끝이 가늘어지는 결**과 광택(하이라이트)으로 감싸는 머리.
 * - **옷**: 깃 · 소매 끝단 · 주름 · 리본 · 벨트 · 단추 · 진주까지 명암이 살아 있는 파츠.
 * 그림은 120×170 한 장 안에서 뒤 → 몸 → 얼굴 → 앞머리 → 소품 순서로 겹쳐 그립니다.
 */

import { useId } from "react";
import type { AvatarParts } from "../lib/taerinAvatar";

interface Tone {
  base: string;
  shade: string;
  line: string;
}

const SKIN: Record<string, Tone> = {
  light: { base: "#ffe9de", shade: "#f6cdbb", line: "#d9a48f" },
  peach: { base: "#ffdac4", shade: "#f3bda3", line: "#d99a7e" },
  tan: { base: "#dda877", shade: "#c48a5c", line: "#a3703f" },
  deep: { base: "#95603f", shade: "#7a4a30", line: "#5c3420" },
};

const HAIR: Record<string, Tone> = {
  black: { base: "#3b3348", shade: "#2a2436", line: "#1c1727" },
  brown: { base: "#7d5738", shade: "#5f4229", line: "#493020" },
  caramel: { base: "#b8834f", shade: "#976a3c", line: "#7a5228" },
  ash: { base: "#8f7f76", shade: "#746159", line: "#584a43" },
  pink: { base: "#ec93b8", shade: "#d07097", line: "#a9547a" },
  mint: { base: "#82ccbe", shade: "#5fb2a2", line: "#478f81" },
  silver: { base: "#d8dbe6", shade: "#b8bdcc", line: "#969cad" },
  violet: { base: "#a98cdd", shade: "#8b6dc6", line: "#6d51a4" },
};

const HAIR_HIGHLIGHT: Record<string, string> = {
  black: "#7b7296",
  brown: "#c49a6c",
  caramel: "#e7bd86",
  ash: "#c3b3a9",
  pink: "#ffc3dd",
  mint: "#c2efe6",
  silver: "#ffffff",
  violet: "#dcc7ff",
};

const CLOTH: Record<string, Tone> = {
  navy: { base: "#354672", shade: "#253252", line: "#1a2340" },
  cream: { base: "#f8f2e4", shade: "#e6dcc6", line: "#c9bda3" },
  mint: { base: "#93d9c7", shade: "#6cb9a6", line: "#4b9a87" },
  pink: { base: "#ffb6ca", shade: "#f290ab", line: "#d3708c" },
  lavender: { base: "#bba9f7", shade: "#9882e2", line: "#7a63bd" },
  sky: { base: "#96cbf0", shade: "#6da9d6", line: "#4d8ab8" },
  red: { base: "#e35e62", shade: "#c24347", line: "#9e3034" },
  butter: { base: "#ffe28e", shade: "#f0c96a", line: "#cfa94a" },
  rose: { base: "#f47e9d", shade: "#d85f80", line: "#b34568" },
  black: { base: "#3c3846", shade: "#292634", line: "#181620" },
};

/** 원단이 빛을 받는 면 — 새틴 광택·주름의 밝은 쪽 */
const CLOTH_LIGHT: Record<string, string> = {
  navy: "#51689f",
  cream: "#ffffff",
  mint: "#c6f2e7",
  pink: "#ffdbe6",
  lavender: "#ded4ff",
  sky: "#c6e5fa",
  red: "#f58f92",
  butter: "#fff5ce",
  rose: "#ffb3c7",
  black: "#5a5468",
};

const INK = "#382f4d";
const LASH = "#2a2338";
const BLUSH = "#ff9fb3";
const LIP = "#d95f6c";
const GOLD = "#ffce4f";
const GOLD_DARK = "#c9970f";
const PEARL = "#fffdf7";
const RIBBON = "#ff6f91";
const WHITE = "#fffdfa";

function tone(map: Record<string, Tone>, id: string, fallback: string): Tone {
  return map[id] ?? map[fallback] ?? { base: "#ccc", shade: "#aaa", line: "#999" };
}

function lightOf(id: string, cloth: Tone): string {
  return CLOTH_LIGHT[id] ?? cloth.base;
}

/* ------------------------------------------------------------------ *
 * 0. 몸의 기본 좌표 — 모든 파츠가 이 뼈대에 맞춰 그려집니다
 * ------------------------------------------------------------------ */

/** 머리(얼굴·머리카락·소품)를 한 덩어리로 살짝 줄이는 변환 — 몸 비율을 위해 */
const HEAD_TRANSFORM = "translate(60 52) scale(0.94) translate(-60 -52)";

const BODY = {
  faceCx: 60,
  faceCy: 50,
  neckTop: 72,
  shoulderY: 88,
  waistY: 108,
  hipY: 114,
  hemY: 138,
  ankleY: 143,
  floorY: 151,
};

/* ------------------------------------------------------------------ *
 * 1. 등 뒤 — 천사·요정 날개
 * ------------------------------------------------------------------ */

function BackWings({ id }: { id: string }) {
  if (id === "angel") {
    return (
      <g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(60 0) scale(${side} 1) translate(-60 0)`}>
            <path
              d="M54 96 C38 80 18 74 10 84 C3 93 11 105 26 108 C15 114 18 126 31 127 C44 128 51 116 54 104 Z"
              fill="#fdfdff"
              stroke="#c3d4f4"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M51 100 C38 91 24 88 16 91" stroke="#e6eefb" strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <path d="M51 108 C40 106 30 110 26 118" stroke="#e6eefb" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path d="M50 116 C42 116 36 120 33 125" stroke="#e6eefb" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <path d="M46 90 C36 84 26 82 19 85" stroke="#ffffff" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.95" />
          </g>
        ))}
      </g>
    );
  }
  if (id === "butterfly") {
    return (
      <g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(60 0) scale(${side} 1) translate(-60 0)`}>
            <path d="M54 92 C36 72 12 70 8 84 C5 96 24 102 40 98 C24 104 18 116 30 121 C44 126 52 112 54 102 Z" fill="#c9a6ff" fillOpacity="0.9" stroke="#a07ce0" strokeWidth="1.2" />
            <path d="M52 96 C40 86 24 84 16 88" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.9" />
            <circle cx="26" cy="80" r="2.2" fill="#ffe066" />
            <circle cx="34" cy="110" r="1.8" fill="#ffb3c8" />
          </g>
        ))}
      </g>
    );
  }
  if (id === "fairy") {
    return (
      <g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(60 0) scale(${side} 1) translate(-60 0)`}>
            <path
              d="M54 92 C38 70 16 64 9 75 C3 85 15 97 31 99 C19 103 18 113 30 115 C43 117 51 105 54 98 Z"
              fill="#eaf7ff"
              fillOpacity="0.92"
              stroke="#a2d2f4"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M52 103 C42 101 32 107 28 117 C36 121 48 117 52 109 Z"
              fill="#fff0fa"
              fillOpacity="0.95"
              stroke="#f0b4dc"
              strokeWidth="1.1"
            />
            <path d="M52 94 C40 84 24 79 15 81" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.95" />
            <path d="M52 98 C42 96 32 100 26 106" stroke="#ffffff" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.8" />
            <circle cx="21" cy="74" r="1.7" fill="#ffffff" opacity="0.95" />
            <circle cx="31" cy="111" r="1.4" fill="#ffffff" opacity="0.95" />
          </g>
        ))}
      </g>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * 2. 머리 — 뒷머리 · 옆머리 (끝이 가늘어지는 결)
 * ------------------------------------------------------------------ */

interface HairLayerProps {
  style: string;
  hair: Tone;
  highlight: string;
  girl: boolean;
}

/** 가닥 하나 — 위는 넓고 끝은 뾰족하게 */
function Strand({ d, fill, opacity = 1 }: { d: string; fill: string; opacity?: number }) {
  return <path d={d} fill={fill} opacity={opacity} strokeLinejoin="round" />;
}

function HairBack({ style, hair, highlight }: HairLayerProps) {
  const sheen = (d: string, width = 2.2, opacity = 0.6) => (
    <path d={d} stroke={highlight} strokeWidth={width} fill="none" strokeLinecap="round" opacity={opacity} />
  );
  const deep = hair.shade;
  const line = hair.line;

  if (style === "short" || style === "dandy" || style === "swept" || style === "wolf") {
    const wolf = style === "wolf";
    return (
      <g>
        {/* 머리통을 감싸는 뒤통수 */}
        <path
          d="M60 17 C41 17 30 29 30 49 C30 58 32 66 35 72 C37 62 39 54 43 48 C47 42 53 39 60 39 C67 39 73 42 77 48 C81 54 83 62 85 72 C88 66 90 58 90 49 C90 29 79 17 60 17 Z"
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        {/* 옆머리 볼륨 */}
        <ellipse cx="34" cy="48.4" rx="4.6" ry="7.6" fill={deep} />
        <ellipse cx="86" cy="48.4" rx="4.6" ry="7.6" fill={deep} />
        {/* 목덜미로 흐르는 끝 */}
        <Strand d="M34.6 54 C33.8 60 34 65 35.8 69 C37.6 65 38.2 60 38 55 Z" fill={hair.base} />
        <Strand d="M85.4 54 C86.2 60 86 65 84.2 69 C82.4 65 81.8 60 82 55 Z" fill={hair.base} />
        {wolf ? (
          <g>
            <Strand d="M37 70 C35 80 35 88 38 94 C41 86 41 78 40 72 Z" fill={deep} />
            <Strand d="M83 70 C85 80 85 88 82 94 C79 86 79 78 80 72 Z" fill={deep} />
            <Strand d="M36 84 L39 93 L42 85 Z" fill={hair.base} />
            <Strand d="M84 84 L81 93 L78 85 Z" fill={hair.base} />
          </g>
        ) : null}
        {style === "dandy" ? <Strand d="M39 44 C41 56 40 64 38 71 C36 60 36 51 39 44 Z" fill={deep} opacity={0.85} /> : null}
        {sheen("M38 38 C40 50 40 60 38 68", 2, 0.5)}
        {sheen("M82 38 C80 50 80 60 82 68", 1.4, 0.3)}
      </g>
    );
  }

  if (style === "bob" || style === "bobcurl") {
    const curl = style === "bobcurl";
    return (
      <g>
        <path
          d={
            curl
              ? "M60 17 C41 17 31 29 31 49 L30 70 C30 82 35 89 41 91 C36 82 37 74 40 68 C48 71 56 71 60 71 C64 71 72 71 80 68 C83 74 84 82 79 91 C85 89 90 82 90 70 L89 49 C89 29 79 17 60 17 Z"
              : "M60 17 C41 17 31 29 31 49 L30 76 C30 90 42 96 60 96 C78 96 90 90 90 76 L89 49 C89 29 79 17 60 17 Z"
          }
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        {curl ? (
          <g fill="none" stroke={hair.base} strokeWidth="6.4" strokeLinecap="round">
            <path d="M38 80 C31 84 31 90 38 91" />
            <path d="M82 80 C89 84 89 90 82 91" />
          </g>
        ) : null}
        {/* 안쪽 그늘 */}
        <path d="M33 58 C33 74 34 84 38 91 L32 91 C31 80 30 68 31 58 Z" fill={deep} />
        <path d="M87 58 C87 74 86 84 82 91 L88 91 C89 80 90 68 89 58 Z" fill={deep} />
        {/* 끝이 가늘어지는 결 */}
        <Strand d="M44 88 C50 93 70 93 76 88 C70 95 50 95 44 88 Z" fill={deep} opacity={0.6} />
        {sheen("M38 40 C38 64 40 80 45 91", 2.6, 0.6)}
        {sheen("M84 48 C84 64 83 76 80 86", 1.6, 0.35)}
      </g>
    );
  }

  if (style === "twin") {
    return (
      <g>
        <path
          d="M60 17 C41 17 31 29 31 49 L30 82 C30 94 42 99 60 99 C78 99 90 94 90 82 L89 49 C89 29 79 17 60 17 Z"
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(60 0) scale(${side} 1) translate(-60 0)`}>
            {/* 묶은 꼬리 — 위는 넓고 아래로 갈수록 가늘게 */}
            <Strand d="M33 56 C19 60 12 76 14 93 C15 101 19 105 23 102 C25 90 26 74 34 65 Z" fill={hair.base} />
            <path d="M32 62 C22 72 19 86 20 97" stroke={deep} strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <path d="M31 66 C24 76 22 86 23 94" stroke={highlight} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7" />
            <path d="M20 96 L17 104 L23 100 Z" fill={deep} />
            <g transform="translate(27 58)">
              <path d="M0 0 C-7 -6 -13 -1 -6.5 3.6 C-12 9 -3.6 11 0 5 Z" fill={RIBBON} />
              <path d="M0 0 C7 -6 13 -1 6.5 3.6 C12 9 3.6 11 0 5 Z" fill={RIBBON} />
              <circle cx="0" cy="2.8" r="2.2" fill="#ffc2d3" />
            </g>
          </g>
        ))}
        {sheen("M37 42 C37 70 39 88 44 96", 2.6, 0.6)}
      </g>
    );
  }

  if (style === "pony") {
    return (
      <g>
        <path
          d="M60 17 C41 17 31 29 31 49 L31 66 C38 60 44 48 60 46 C76 48 82 60 89 66 L89 49 C89 29 79 17 60 17 Z"
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        {/* 오른쪽으로 흐르는 포니테일 */}
        <Strand d="M84 32 C101 38 108 58 102 82 C99 93 94 99 89 93 C97 74 96 52 79 42 Z" fill={hair.base} />
        <Strand d="M88 92 C92 96 96 96 99 91 C96 99 90 100 86 96 Z" fill={deep} />
        <path d="M90 42 C99 53 100 70 96 84" stroke={deep} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        <path d="M92 45 C98 56 99 69 96 80" stroke={highlight} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.75" />
        <g transform="translate(87 36)">
          <path d="M0 0 C-6 -5 -10 -1 -5 3 C-9 8 -2 9 0 4 Z" fill={RIBBON} />
          <path d="M0 0 C6 -5 10 -1 5 3 C9 8 2 9 0 4 Z" fill={RIBBON} />
          <circle cx="0" cy="2.4" r="1.9" fill="#ffc2d3" />
        </g>
      </g>
    );
  }

  if (style === "wave") {
    return (
      <g>
        <path
          d="M60 17 C41 17 30 30 30 50 C30 58 29 64 31 70 C26 83 32 91 27 101 C31 110 41 108 43 100 C45 112 55 117 59 109 C65 119 77 113 75 103 C81 111 89 105 87 95 C93 85 87 77 89 69 C91 61 89 56 87 50 C85 31 79 17 60 17 Z"
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        {/* 물결 안쪽 그늘 */}
        <path
          d="M30 50 C30 60 29 66 31 72 C29 84 34 90 30 98 C28 90 32 82 33 74 C32 66 32 57 34 50 Z"
          fill={deep}
        />
        <path
          d="M87 50 C87 60 88 66 86 72 C88 84 83 90 87 98 C89 90 85 82 84 74 C85 66 85 57 83 50 Z"
          fill={deep}
        />
        {/* 끝이 가늘어지는 물결 결 */}
        <Strand d="M36 88 C40 96 38 104 33 110 C31 102 33 94 36 88 Z" fill={hair.base} />
        <Strand d="M84 88 C80 96 82 104 87 110 C89 102 87 94 84 88 Z" fill={hair.base} />
        {sheen("M37 42 C33 64 37 84 31 97", 2.4, 0.6)}
        {sheen("M82 45 C86 66 82 84 88 96", 2, 0.4)}
      </g>
    );
  }

  if (style === "braid") {
    return (
      <g>
        <path
          d="M60 17 C41 17 31 29 31 49 L30 94 C30 108 42 115 60 115 C78 115 90 108 90 94 L89 49 C89 29 79 17 60 17 Z"
          fill={hair.base}
          stroke={line}
          strokeWidth="1"
          strokeOpacity="0.35"
        />
        <g transform="translate(30 60) rotate(-7)">
          {[0, 1, 2, 3, 4].map((index) => (
            <ellipse
              key={index}
              cx={index % 2 === 0 ? -1.8 : 1.8}
              cy={index * 9.4}
              rx="6.6"
              ry="5.6"
              fill={index % 2 === 0 ? hair.base : deep}
              stroke={line}
              strokeWidth="0.5"
              strokeOpacity="0.35"
            />
          ))}
          <circle cx="0" cy="47" r="3.2" fill={RIBBON} />
          <Strand d="M0 49 L-3.4 60 L0.4 57 L3.2 62 Z" fill={deep} />
        </g>
        {sheen("M38 42 C36 72 38 94 42 108", 2.6, 0.55)}
        {sheen("M82 45 C84 70 82 92 78 106", 2, 0.38)}
      </g>
    );
  }

  // long (기본) — 어깨 뒤로 정리되고, 한 가닥만 앞으로 흐르는 긴 생머리
  return (
    <g>
      <path
        d="M60 17 C41 17 31 29 31 49 L31.6 72 C32 82 34.4 92 38.6 100 C40.6 95 42 89 42.6 83 L77.4 83 C78 89 79.4 95 81.4 100 C85.6 92 88 82 88.4 72 L89 49 C89 29 79 17 60 17 Z"
        fill={hair.base}
        stroke={line}
        strokeWidth="1.1"
        strokeOpacity="0.5"
        strokeLinejoin="round"
      />
      {/* 안쪽 어두운 결 */}
      <path d="M32.8 54 C32.8 68 34 80 37 90 C38.4 84 39 76 39 66 L39 54 Z" fill={deep} opacity="0.9" />
      <path d="M87.2 54 C87.2 68 86 80 83 90 C81.6 84 81 76 81 66 L81 54 Z" fill={deep} opacity="0.7" />
      {sheen("M36.6 40 C35.4 58 36.6 76 40 92", 2.6, 0.65)}
      {sheen("M83.4 44 C84.6 60 83.4 76 80.4 92", 2, 0.4)}
      {sheen("M66 20 C72 22 78 27 82 34", 1.6, 0.35)}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 3. 얼굴 — 눈 · 눈썹 · 코 · 입
 * ------------------------------------------------------------------ */

interface IrisTone {
  dark: string;
  light: string;
  rim: string;
}

const IRIS: Record<string, IrisTone> = {
  sparkle: { dark: "#4d3ba0", light: "#b3a4f5", rim: "#33265f" },
  star: { dark: "#2f63b8", light: "#9ad4ff", rim: "#1f3f7a" },
  cat: { dark: "#a9741a", light: "#ffd97a", rim: "#7a500e" },
  happy: { dark: "#4d3ba0", light: "#b3a4f5", rim: "#33265f" },
  wink: { dark: "#4d3ba0", light: "#b3a4f5", rim: "#33265f" },
  round: { dark: "#6b4227", light: "#c08a5e", rim: "#4a2c19" },
  calm: { dark: "#6b4227", light: "#c08a5e", rim: "#4a2c19" },
};

const EYE_Y = 52.6;
const EYE_X = 49.6;
const EYE_GAP = 20.8;

function irisFor(style: string): IrisTone {
  return IRIS[style] ?? IRIS.sparkle;
}

/** 크게 뜬 눈 한쪽 — 속눈썹 라인 · 홍채 그라데이션 · 두 개의 하이라이트 */
function OpenEye({
  cx,
  cy,
  iri,
  girl,
  style,
  uid,
  side,
}: {
  cx: number;
  cy: number;
  iri: IrisTone;
  girl: boolean;
  style: string;
  uid: string;
  side: -1 | 1;
}) {
  const clipId = `${uid}-eyeclip-${side}`;
  const gradId = `${uid}-iris-${side}`;
  const cat = style === "cat";
  const star = style === "star";
  const rx = girl ? 5.3 : 4.8;
  const ry = girl ? 6.4 : 5.5;
  const outer = cx + side * rx;

  return (
    <g>
      <defs>
        <radialGradient id={gradId} cx="44%" cy="26%" r="80%">
          <stop offset="0%" stopColor={iri.light} />
          <stop offset="52%" stopColor={iri.dark} />
          <stop offset="100%" stopColor={iri.rim} />
        </radialGradient>
        <clipPath id={clipId}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </clipPath>
      </defs>

      {/* 흰자 */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fffdfd" />
      <g clipPath={`url(#${clipId})`}>
        <ellipse cx={cx} cy={cy + 0.6} rx={girl ? 4.6 : 4.1} ry={girl ? 5.5 : 4.8} fill={`url(#${gradId})`} />
        {/* 눈꺼풀이 드리우는 그늘 */}
        <ellipse cx={cx} cy={cy - ry + 3.4} rx={rx + 1.4} ry="3.4" fill={iri.rim} opacity="0.42" />
        {/* 동공 */}
        <ellipse cx={cx} cy={cy + 0.4} rx={cat ? 1.1 : 1.9} ry={cat ? 3.7 : 2.5} fill="#251f31" opacity="0.9" />
        {/* 눈 밑 반사광 */}
        <ellipse cx={cx} cy={cy + 3.6} rx="2.8" ry="1.4" fill={iri.light} opacity="0.8" />
        {/* 큰 하이라이트 + 작은 하이라이트 */}
        <circle cx={cx - 1.6} cy={cy - 2.3} r={girl ? 2 : 1.7} fill="#ffffff" />
        <circle cx={cx + 1.9} cy={cy + 2.2} r={girl ? 1 : 0.85} fill="#ffffff" opacity="0.92" />
        {star ? <StarSparkle x={cx + 2.4} y={cy - 2.6} size={2} fill="#ffffff" /> : null}
      </g>

      {/* 윗눈꺼풀 — 바깥쪽이 두꺼운 속눈썹 라인 */}
      <path
        d={`M${cx - rx - 0.4} ${cy - 2.3} C${cx - rx * 0.7} ${cy - ry - 1.6} ${cx + rx * 0.5} ${cy - ry - 1.9} ${outer + 0.6} ${cy - 1.7}`}
        stroke={LASH}
        strokeWidth={girl ? 1.9 : 1.9}
        fill="none"
        strokeLinecap="round"
      />
      {girl ? (
        <path
          d={`M${outer - 1.2} ${cy - 2.6} L${outer + 1.9 * side} ${cy - 4.2}`}
          stroke={LASH}
          strokeWidth="1.3"
          fill="none"
          strokeLinecap="round"
        />
      ) : null}
      {girl ? (
        <g stroke={LASH} strokeWidth="0.9" strokeLinecap="round" fill="none" opacity="0.9">
          <path d={`M${cx - 1.6} ${cy - ry - 0.4} L${cx - 3.2} ${cy - ry - 2.2}`} />
          <path d={`M${cx + 2.2} ${cy - ry - 1} L${cx + 3.2} ${cy - ry - 2.6}`} />
        </g>
      ) : null}
      {cat ? (
        <path
          d={`M${outer} ${cy - 2.2} L${outer + 3.4 * side} ${cy - 6.4}`}
          stroke={LASH}
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
        />
      ) : null}
      {/* 눈꺼풀 주름 */}
      <path
        d={`M${cx - rx + 1.2} ${cy - ry - 1.4} Q${cx} ${cy - ry - 3.6} ${cx + rx - 1.2} ${cy - ry - 1.6}`}
        stroke={iri.rim}
        strokeWidth="0.7"
        fill="none"
        opacity="0.35"
        strokeLinecap="round"
      />
      {/* 아랫눈꺼풀 — 여자는 점 세 개 속눈썹 */}
      <path
        d={`M${cx - rx + 0.9} ${cy + ry - 0.8} Q${cx} ${cy + ry + 0.8} ${cx + rx - 0.9} ${cy + ry - 1}`}
        stroke="#cf8f92"
        strokeWidth="0.7"
        fill="none"
        opacity="0.55"
        strokeLinecap="round"
      />
      {girl ? (
        <g stroke="#cf8f92" strokeWidth="0.6" opacity="0.5" strokeLinecap="round">
          <path d={`M${cx - 3} ${cy + ry - 0.2} L${cx - 3.4} ${cy + ry + 1.4}`} />
          <path d={`M${cx + 3} ${cy + ry - 0.2} L${cx + 3.4} ${cy + ry + 1.4}`} />
        </g>
      ) : null}
    </g>
  );
}

function ClosedEye({ cx, cy, girl }: { cx: number; cy: number; girl: boolean }) {
  return (
    <g stroke={LASH} strokeWidth={girl ? 2.2 : 2.4} fill="none" strokeLinecap="round">
      <path d={`M${cx - 5.2} ${cy + 1} Q${cx} ${cy - 4.6} ${cx + 5.2} ${cy + 1}`} />
      <path d={`M${cx + 4.6} ${cy - 1.2} L${cx + 6.8} ${cy - 3.2}`} strokeWidth="1.1" />
    </g>
  );
}

function Eyes({ style, girl, uid }: { style: string; girl: boolean; uid: string }) {
  const iri = irisFor(style);
  const left = EYE_X;
  const right = EYE_X + EYE_GAP;
  if (style === "happy") {
    return (
      <g>
        <ClosedEye cx={left} cy={EYE_Y + 0.4} girl={girl} />
        <ClosedEye cx={right} cy={EYE_Y + 0.4} girl={girl} />
      </g>
    );
  }
  if (style === "wink") {
    return (
      <g>
        <OpenEye cx={left} cy={EYE_Y} iri={iri} girl={girl} style={style} uid={uid} side={-1} />
        <ClosedEye cx={right} cy={EYE_Y + 0.4} girl={girl} />
      </g>
    );
  }
  if (style === "calm") {
    return (
      <g>
        {[left, right].map((cx, index) => (
          <g key={cx}>
            <OpenEye cx={cx} cy={EYE_Y} iri={iri} girl={girl} style={style} uid={uid} side={index === 0 ? -1 : 1} />
            {/* 반쯤 내린 눈꺼풀 — 살색으로 덮고 선을 긋습니다 */}
            <path
              d={`M${cx - 5.6} ${EYE_Y - 4.4} Q${cx} ${EYE_Y - 7.4} ${cx + 5.6} ${EYE_Y - 4.4} L${cx + 5.6} ${EYE_Y - 2.4} Q${cx} ${EYE_Y - 4} ${cx - 5.6} ${EYE_Y - 2.4} Z`}
              fill="#ffdac4"
              opacity="0.35"
            />
            <path
              d={`M${cx - 5.6} ${EYE_Y - 2.4} Q${cx} ${EYE_Y - 4.4} ${cx + 5.6} ${EYE_Y - 2.4}`}
              stroke={LASH}
              strokeWidth={girl ? 2.2 : 2.4}
              fill="none"
              strokeLinecap="round"
            />
          </g>
        ))}
      </g>
    );
  }
  return (
    <g>
      <OpenEye cx={left} cy={EYE_Y} iri={iri} girl={girl} style={style} uid={uid} side={-1} />
      <OpenEye cx={right} cy={EYE_Y} iri={iri} girl={girl} style={style} uid={uid} side={1} />
    </g>
  );
}

function Brows({ girl }: { girl: boolean }) {
  if (girl) {
    return (
      <g stroke="#7b5c4a" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.9">
        <path d="M44.2 43.4 Q49.4 41.2 54.6 43.2" />
        <path d="M65.4 43.2 Q70.6 41.2 75.8 43.4" />
      </g>
    );
  }
  return (
    <g stroke={INK} strokeWidth="2.7" fill="none" strokeLinecap="round">
      <path d="M43.8 44.4 L55 43.2" />
      <path d="M65 43.2 L76.2 44.4" />
    </g>
  );
}

function Mouth({ style }: { style: string }) {
  if (style === "open") {
    return (
      <g>
        <path d="M55.2 62.4 Q60 61.8 64.8 62.4 Q64.2 71 60 71.2 Q55.8 71 55.2 62.4 Z" fill="#c4545f" />
        <path d="M56 62.4 Q60 61.6 64 62.4 Q60 63.4 56 62.4 Z" fill="#8e3540" opacity="0.6" />
        <path d="M57.2 67.8 Q60 69.8 62.8 67.8 Q60 66.2 57.2 67.8 Z" fill="#ff9aa6" />
      </g>
    );
  }
  if (style === "grin") {
    return (
      <g>
        <path d="M54.4 62.2 Q60 61.6 65.6 62.2 Q64.8 69.4 60 69.6 Q55.2 69.4 54.4 62.2 Z" fill="#c4545f" />
        <path d="M55.6 62.6 Q60 62 64.4 62.6 L64 64.6 Q60 64 56 64.6 Z" fill="#fffdfa" />
        <path d="M57.4 67.4 Q60 69.2 62.6 67.4 Q60 66 57.4 67.4 Z" fill="#ff9aa6" />
        <path d="M54.4 62.2 Q60 61.6 65.6 62.2" stroke="#a8434e" strokeWidth="0.8" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "small") {
    return (
      <g>
        <path d="M58.4 64.6 Q60 63.2 61.6 64.6 Q60 66 58.4 64.6 Z" fill={LIP} />
        <path d="M59.4 65.4 Q60 66.2 60.6 65.4" stroke="#a8434e" strokeWidth="0.5" fill="none" opacity="0.7" />
      </g>
    );
  }
  if (style === "pout") {
    return (
      <g>
        <ellipse cx="60" cy="65" rx="2.3" ry="1.8" fill={LIP} />
        <path d="M58.2 63.8 Q60 65.4 61.8 63.8" stroke="#a8434e" strokeWidth="0.7" fill="none" strokeLinecap="round" />
        <ellipse cx="59.2" cy="65.6" rx="0.9" ry="0.5" fill="#ffb9c1" opacity="0.8" />
      </g>
    );
  }
  // smile
  return (
    <g>
      <path d="M56 63.2 Q60 67.4 64 63.2" stroke="#bd5560" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <path d="M58.4 66.6 Q60 67.4 61.6 66.6" stroke="#e699a1" strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.85" />
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 4. 다리 · 양말 · 신발 — 둥근 실루엣
 * ------------------------------------------------------------------ */

type ShoeKind = "sneaker" | "flat" | "boot" | "slipper";

interface LegLook {
  covered: boolean;
  pants?: Tone;
  sock?: string;
  sockHeight?: number;
  shoe: Tone;
  shoeKind: ShoeKind;
  heel?: string;
}

function legLook(outfit: string, boy: boolean): LegLook {
  const denim: Tone = { base: "#4a6187", shade: "#3c5172", line: "#2c3c56" };
  const navy: Tone = { base: "#3a4668", shade: "#2c3652", line: "#1f263a" };
  const dark: Tone = { base: "#43404f", shade: "#332f3c", line: "#24212b" };
  switch (outfit) {
    case "gym":
      return { covered: true, pants: navy, shoe: { base: "#f8f6ef", shade: "#e3e0d6", line: "#c3bfb4" }, shoeKind: "sneaker" };
    case "hoodie":
      return boy
        ? {
            covered: true,
            pants: { base: "#4b5b7a", shade: "#3c4a63", line: "#2e394e" },
            shoe: { base: "#ffffff", shade: "#e8e6de", line: "#c6c2b6" },
            shoeKind: "sneaker",
          }
        : { covered: false, sock: "#fdfcff", sockHeight: 11, shoe: { base: "#ffffff", shade: "#eceade", line: "#cfcdc1" }, shoeKind: "sneaker" };
    case "denim":
      return boy
        ? { covered: true, pants: denim, shoe: { base: "#4a4038", shade: "#382f2a", line: "#2a221e" }, shoeKind: "boot" }
        : { covered: false, sock: "#fdfcff", sockHeight: 7, shoe: { base: "#c98a5a", shade: "#a96e42", line: "#84502c" }, shoeKind: "boot" };
    case "overalls":
      return { covered: true, pants: denim, shoe: { base: "#ffffff", shade: "#eae7dd", line: "#c8c4b8" }, shoeKind: "sneaker" };
    case "coat":
      return { covered: true, pants: dark, shoe: { base: "#332e3a", shade: "#26222c", line: "#1a171f" }, shoeKind: "boot" };
    case "cardigan":
      return boy
        ? { covered: true, pants: navy, shoe: { base: "#ffffff", shade: "#eae7dd", line: "#c8c4b8" }, shoeKind: "sneaker" }
        : { covered: false, sock: "#fdfcff", sockHeight: 10, shoe: { base: "#3a3442", shade: "#2a2530", line: "#1d1a22" }, shoeKind: "flat" };
    case "princess":
      return {
        covered: false,
        sock: "#fdfcff",
        sockHeight: 15,
        shoe: { base: "#ffb3ca", shade: "#f091ad", line: "#cf7590" },
        shoeKind: "flat",
        heel: "#ffe9a8",
      };
    case "idol":
      return { covered: false, sock: "#fdfcff", sockHeight: 17, shoe: { base: "#f8f6ef", shade: "#e4e1d6", line: "#c4c0b4" }, shoeKind: "boot" };
    case "magical":
      return { covered: false, sock: "#fdfcff", sockHeight: 14, shoe: { base: "#ffd166", shade: "#e8b64a", line: "#c1922f" }, shoeKind: "boot" };
    case "hanbok":
      return boy
        ? { covered: true, pants: { base: "#4f5a76", shade: "#3f4860", line: "#2f3546" }, shoe: { base: "#332e3a", shade: "#26222c", line: "#1a171f" }, shoeKind: "flat" }
        : { covered: false, sock: "#fdfcff", sockHeight: 6, shoe: { base: "#e9bcc8", shade: "#d29aa8", line: "#b07c89" }, shoeKind: "flat" };
    case "dress":
      return { covered: false, sock: "#fdfcff", sockHeight: 6, shoe: { base: "#edaec0", shade: "#d991a6", line: "#ba7488" }, shoeKind: "flat" };
    case "sailor":
    default:
      return boy
        ? { covered: true, pants: { base: "#2c3654", shade: "#222a42", line: "#161c2d" }, shoe: { base: "#2f2a33", shade: "#231f27", line: "#171319" }, shoeKind: "boot" }
        : { covered: false, sock: "#fdfcff", sockHeight: 12, shoe: { base: "#3a3442", shade: "#2a2530", line: "#1d1a22" }, shoeKind: "flat" };
  }
}

/** 부드러운 팔다리 — 넓은 외곽선 + 살색 + 그늘 한 겹 */
function Limb({ d, width, fill, shade, line }: { d: string; width: number; fill: string; shade: string; line: string }) {
  return (
    <g>
      <path d={d} stroke={line} strokeWidth={width + 1.5} fill="none" strokeLinecap="round" opacity="0.28" />
      <path d={d} stroke={fill} strokeWidth={width} fill="none" strokeLinecap="round" />
      <path d={d} stroke={shade} strokeWidth={width * 0.42} fill="none" strokeLinecap="round" opacity="0.5" transform="translate(1.5 0)" />
    </g>
  );
}

function Legs({ skin, outfit, boy }: { skin: Tone; outfit: string; boy: boolean }) {
  const look = legLook(outfit, boy);
  const legFill = look.covered ? (look.pants?.base ?? "#4a4f6b") : skin.base;
  const legShade = look.covered ? (look.pants?.shade ?? "#3c4157") : skin.shade;
  const legLine = look.covered ? (look.pants?.line ?? "#2b2f42") : skin.line;

  return (
    <g>
      {/* 치마 밑 그늘 — 허벅지에 드리우는 그림자 */}
      <ellipse cx="60" cy="126" rx="17" ry="4" fill={skin.shade} opacity="0.35" />
      {/* 허벅지 — 치마 밑에서 시작해 무릎으로 */}
      <Limb d="M54.8 100 C54.2 112 54 122 54 131" width={9.2} fill={legFill} shade={legShade} line={legLine} />
      <Limb d="M65.2 100 C65.8 112 66 122 66 131" width={9.2} fill={legFill} shade={legShade} line={legLine} />
      {/* 무릎 그늘 */}
      {!look.covered ? (
        <g stroke={legShade} strokeWidth="1" fill="none" opacity="0.55" strokeLinecap="round">
          <path d="M52 126 Q54.4 128 56.6 126" />
          <path d="M63.6 126 Q66 128 68 126" />
        </g>
      ) : null}
      {/* 종아리 → 발목 (아래로 갈수록 가늘게) */}
      <Limb d="M54 129 C53.8 136 53.8 141 54 144.6" width={6.8} fill={legFill} shade={legShade} line={legLine} />
      <Limb d="M66 129 C66.2 136 66.2 141 66 144.6" width={6.8} fill={legFill} shade={legShade} line={legLine} />

      {/* 양말 — 발목을 감싸고 신발 위로 살짝 나옴 */}
      {!look.covered && look.sock ? (
        <g>
          {[50.2, 62.8].map((x) => {
            const top = 146 - (look.sockHeight ?? 8);
            return (
              <g key={x}>
                <path
                  d={`M${x} ${top} C${x + 1.6} ${top - 2.4} ${x + 6.2} ${top - 2.4} ${x + 7.8} ${top} L${x + 7.6} 146.6 L${x + 0.2} 146.6 Z`}
                  fill={look.sock}
                  stroke="#e0dcea"
                  strokeWidth="0.7"
                />
                <path d={`M${x + 0.8} ${top + 1.4} H${x + 7}`} stroke="#eae6f2" strokeWidth="1.1" opacity="0.9" />
              </g>
            );
          })}
        </g>
      ) : null}

      {/* 신발 */}
      {[0, 1].map((index) => {
        const x = 49 + index * 12.6;
        const c = look.shoe;
        if (look.shoeKind === "boot") {
          return (
            <g key={index}>
              <path
                d={`M${x + 0.4} 144 C${x + 0.4} 137.6 ${x + 2.2} 134.6 ${x + 5.2} 134.6 C${x + 8.4} 134.6 ${x + 10.2} 137.6 ${x + 10.2} 144 L${x + 10.8} 150.4 C${x + 8.4} 153 ${x + 2.2} 153 ${x + 0.2} 150.4 Z`}
                fill={c.base}
                stroke={c.line}
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <path d={`M${x + 7.4} 136.6 C${x + 9.6} 137.4 ${x + 9.8} 140.6 ${x + 9.6} 144`} stroke={c.shade} strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <path d={`M${x + 0.6} 146.4 C${x + 4} 148.4 ${x + 7} 148.4 ${x + 10.2} 146.4`} stroke={c.shade} strokeWidth="1.4" fill="none" strokeLinecap="round" />
              <path d={`M${x + 0.4} 150.6 C${x + 4} 152.8 ${x + 7} 152.8 ${x + 10.6} 150.6`} stroke="#2a2634" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              {[0, 1, 2].map((lace) => (
                <path key={lace} d={`M${x + 3} ${138 + lace * 2.6} H${x + 6.6}`} stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" opacity="0.85" />
              ))}
              <path d={`M${x + 2.6} 140 C${x + 4.4} 141.2 ${x + 5.2} 141.2 ${x + 6} 140`} stroke={c.line} strokeWidth="0.7" fill="none" opacity="0.5" />
            </g>
          );
        }
        if (look.shoeKind === "sneaker") {
          return (
            <g key={index}>
              <path
                d={`M${x + 0.2} 144 C${x + 0.2} 140.6 ${x + 1.8} 139.4 ${x + 4.6} 139.4 C${x + 7.8} 139.4 ${x + 10} 140.4 ${x + 10} 144 L${x + 10.4} 148.4 C${x + 7.6} 151 ${x + 2.6} 151 ${x + 0.2} 148.4 Z`}
                fill={c.base}
                stroke={c.line}
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              <path d={`M${x + 0.2} 147.6 C${x + 3} 150.4 ${x + 7.4} 150.4 ${x + 10.4} 147.6 L${x + 10.6} 150 C${x + 7.6} 152.6 ${x + 2.6} 152.6 ${x + 0.2} 150 Z`} fill={c.shade} />
              <path d={`M${x + 2.6} 141.4 C${x + 4.6} 143 ${x + 6.4} 143 ${x + 8.2} 141.4`} stroke={c.line} strokeWidth="0.9" fill="none" opacity="0.65" />
              <path d={`M${x + 3.4} 139 Q${x + 5.2} 140.4 ${x + 7} 139`} stroke="#ffffff" strokeWidth="1.1" fill="none" opacity="0.9" />
            </g>
          );
        }
        // flat · slipper — 둥근 발등과 굽
        return (
          <g key={index}>
            <path
              d={`M${x + 0.4} 144 C${x + 0.4} 140.4 ${x + 2} 138.8 ${x + 5} 138.8 C${x + 8.4} 138.8 ${x + 10} 140.4 ${x + 10} 144 C${x + 10} 148.4 ${x + 8} 152 ${x + 5} 152 C${x + 2} 152 ${x + 0.4} 148.4 ${x + 0.4} 144 Z`}
              fill={c.base}
              stroke={c.line}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <path d={`M${x + 1} 146.8 C${x + 3} 149.8 ${x + 7} 149.8 ${x + 9.1} 146.8`} stroke={c.shade} strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d={`M${x + 1.2} 149.4 C${x + 3.4} 151.4 ${x + 6.6} 151.4 ${x + 8.9} 149.4`} stroke={c.line} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.7" />
            <path d={`M${x + 2.4} 141.4 C${x + 4.4} 143 ${x + 5.8} 143 ${x + 7.8} 141.4`} stroke="#ffffff" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.6" />
            {look.heel ? (
              <g fill={look.heel}>
                <circle cx={x + 8.4} cy={140.6} r="1.3" />
                <circle cx={x + 6.8} cy={139.6} r="0.9" />
              </g>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 5. 옷 — 깃 · 소매 · 주름 · 리본 · 벨트
 * ------------------------------------------------------------------ */

const TORSO = (top: number, bottom: number) =>
  `M${60 - 18.4} ${top + 2.6} C${60 - 15} ${top - 1.4} ${60 - 8} ${top - 2.6} 60 ${top - 2.6} C${60 + 8} ${top - 2.6} ${60 + 15} ${top - 1.4} ${60 + 18.4} ${top + 2.6} C${60 + 19.4} ${top + 9} ${60 + 15.6} ${bottom - 8} ${60 + 14.6} ${bottom} C${60 + 6} ${bottom + 4} ${60 - 6} ${bottom + 4} ${60 - 14.6} ${bottom} C${60 - 15.6} ${bottom - 8} ${60 - 19.4} ${top + 9} ${60 - 18.4} ${top + 2.6} Z`;

function skirt({
  cloth,
  light,
  top = 101,
  hem = 126,
  flare = 24,
  pleats = true,
  lace = false,
  layers = 1,
}: {
  cloth: Tone;
  light: string;
  top?: number;
  hem?: number;
  flare?: number;
  pleats?: boolean;
  lace?: boolean;
  layers?: number;
}) {
  const left = 60 - flare;
  const right = 60 + flare;
  return (
    <g>
      <path
        d={`M${60 - 17} ${top} C${60 - 10} ${top + 2} ${60 + 10} ${top + 2} ${60 + 17} ${top} C${60 + 20} ${top + 12} ${right - 2} ${hem - 10} ${right} ${hem} C${right - 8} ${hem + 8} ${left + 8} ${hem + 8} ${left} ${hem} C${left + 2} ${hem - 10} ${60 - 20} ${top + 12} ${60 - 17} ${top} Z`}
        fill={cloth.base}
        stroke={cloth.line}
        strokeWidth="0.9"
        strokeOpacity="0.5"
      />
      {/* 오른쪽 그늘 */}
      <path
        d={`M60 ${top + 1} C${60 + 12} ${top + 2} ${60 + 18} ${top + 12} ${right - 1} ${hem - 1} C${right - 6} ${hem + 6} ${60 + 8} ${hem + 7} 60 ${hem + 5} Z`}
        fill={cloth.shade}
        opacity="0.45"
      />
      {/* 밝은 쪽 광택 */}
      <path d={`M${left + 5} ${top + 4} C${left + 9} ${top + 18} ${left + 7} ${hem - 12} ${left + 3} ${hem - 2}`} stroke={light} strokeWidth="2.4" fill="none" opacity="0.5" strokeLinecap="round" />
      {pleats ? (
        <g stroke={cloth.shade} strokeWidth="1.1" fill="none" opacity="0.75">
          <path d={`M${60 - 11} ${top + 3} C${60 - 13} ${top + 16} ${60 - 15} ${hem - 8} ${60 - 16} ${hem + 1}`} />
          <path d={`M${60 - 5} ${top + 3} C${60 - 6} ${top + 16} ${60 - 6} ${hem - 6} ${60 - 6} ${hem + 4}`} />
          <path d={`M${60} ${top + 3} L${60} ${hem + 5}`} />
          <path d={`M${60 + 5} ${top + 3} C${60 + 6} ${top + 16} ${60 + 6} ${hem - 6} ${60 + 6} ${hem + 4}`} />
          <path d={`M${60 + 11} ${top + 3} C${60 + 13} ${top + 16} ${60 + 15} ${hem - 8} ${60 + 16} ${hem + 1}`} />
        </g>
      ) : null}
      {/* 허리 밴드 */}
      <path d={`M${60 - 17} ${top} C${60 - 10} ${top + 2} ${60 + 10} ${top + 2} ${60 + 17} ${top} L${60 + 17} ${top + 3.4} C${60 + 10} ${top + 5.6} ${60 - 10} ${top + 5.6} ${60 - 17} ${top + 3.4} Z`} fill={cloth.shade} opacity="0.85" />
      {lace ? (
        <g>
          {[0, 1].map((index) => (
            <path
              key={index}
              d={`M${left + 1 + index * 2} ${hem - index * 2} C${left + 10} ${hem + 7 - index * 2} ${right - 10} ${hem + 7 - index * 2} ${right - 1 - index * 2} ${hem - index * 2}`}
              stroke={index === 0 ? PEARL : light}
              strokeWidth={index === 0 ? 3 : 1.6}
              fill="none"
              strokeLinecap="round"
              opacity={index === 0 ? 1 : 0.8}
            />
          ))}
          <g fill={PEARL}>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <circle key={index} cx={left + 5 + index * ((flare * 2 - 10) / 5)} cy={hem + 5.4} r="1.2" />
            ))}
          </g>
        </g>
      ) : null}
      {layers > 1
        ? [1, 2].slice(0, layers - 1).map((index) => (
            <path
              key={index}
              d={`M${left + 3 + index * 2} ${hem - 6 * index} C${left + 12} ${hem + 2 - 6 * index} ${right - 12} ${hem + 2 - 6 * index} ${right - 3 - index * 2} ${hem - 6 * index}`}
              stroke={light}
              strokeWidth="2"
              fill="none"
              opacity="0.45"
            />
          ))
        : null}
    </g>
  );
}

function bow({ x, y, scale = 1, color = RIBBON, drop = 1 }: { x: number; y: number; scale?: number; color?: string; drop?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {drop ? <path d="M-4 3 L-6 11 L-1 8 L2 12 L4 4 Z" fill={color} opacity="0.9" /> : null}
      <path d="M0 0 C-7.4 -6.4 -14 -1 -7 3.8 C-12.6 9.4 -3.8 11.6 0 5.2 Z" fill={color} />
      <path d="M0 0 C7.4 -6.4 14 -1 7 3.8 C12.6 9.4 3.8 11.6 0 5.2 Z" fill={color} />
      <path d="M0 5.2 C-2 4 -2 1.4 0 0 C2 1.4 2 4 0 5.2 Z" fill="#ffe0e8" />
      <circle cx="0" cy="2.6" r="2.6" fill="#ffc2d3" />
    </g>
  );
}

/** 🛒 v3.7.0 — 상점 옷(야구 점퍼·정장)은 기존 후드·코트 모양으로 그립니다. */
function outfitArt(outfit: string): string {
  if (outfit === "varsity") return "hoodie";
  if (outfit === "suit") return "coat";
  return outfit;
}

function Outfit({ outfit, cloth, boy, light }: { outfit: string; cloth: Tone; boy: boolean; light: string }) {
  const u = outfit;

  if (u === "princess") {
    return (
      <g>
        {/* 종 모양 드레스 — 세 겹 레이스 */}
        <path d="M43 98 C40 112 32 126 27 140 C40 149 80 149 93 140 C88 126 80 112 77 98 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="1" strokeOpacity="0.45" />
        <path d="M60 99 C66 110 74 126 78 142 C72 147 64 149 60 149 Z" fill={cloth.shade} opacity="0.42" />
        <g>
          {[0, 1, 2].map((index) => (
            <path
              key={index}
              d={`M${36 + index * 2.4} ${120 + index * 9} C${48} ${127 + index * 9} ${72} ${127 + index * 9} ${84 - index * 2.4} ${120 + index * 9}`}
              stroke={index === 2 ? PEARL : light}
              strokeWidth={index === 2 ? 3 : 2}
              fill="none"
              strokeLinecap="round"
            />
          ))}
          <g fill={PEARL}>
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <circle key={index} cx={38 + index * 8.8} cy={140.6} r="1.3" />
            ))}
          </g>
        </g>
        <path d="M46 106 C40 118 34 128 30 137" stroke={light} strokeWidth="3" fill="none" opacity="0.5" strokeLinecap="round" />
        {/* 새틴 상체 */}
        <path d={TORSO(87, 100)} fill={light} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
        <path d="M44 87 C50 91 52 96 52 100 L42 100 C40 95 41 90 44 87 Z" fill={cloth.base} opacity="0.35" />
        {/* 오프숄더 퍼프 */}
        <ellipse cx="39.6" cy="90.4" rx="7.6" ry="6.4" fill={light} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <ellipse cx="80.4" cy="90.4" rx="7.6" ry="6.4" fill={light} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <path d="M33.4 92.4 Q39.6 96.4 45.8 92.4" stroke={PEARL} strokeWidth="1.6" fill="none" />
        <path d="M74.2 92.4 Q80.4 96.4 86.6 92.4" stroke={PEARL} strokeWidth="1.6" fill="none" />
        <g fill={PEARL}>
          {[35.6, 43.6, 76.4, 84.4].map((x, index) => (
            <circle key={index} cx={x} cy={93.8} r="1.2" />
          ))}
        </g>
        {/* 가슴 진주 + 허리 리본 */}
        <g fill={PEARL}>
          <circle cx="60" cy="95" r="1.6" />
          <circle cx="54" cy="98" r="1.2" />
          <circle cx="66" cy="98" r="1.2" />
        </g>
        <path d="M43 100 C50 103 70 103 77 100" stroke={light} strokeWidth="2.4" fill="none" />
        <g transform="translate(60 100)">
          <path d="M0 0 C-8 -6 -15 0 -7 4 C-13 10 -4 12 0 5 Z" fill="#ffc2d6" stroke="#e58ba6" strokeWidth="0.6" />
          <path d="M0 0 C8 -6 15 0 7 4 C13 10 4 12 0 5 Z" fill="#ffc2d6" stroke="#e58ba6" strokeWidth="0.6" />
          <circle cx="0" cy="3" r="2.6" fill={PEARL} />
        </g>
        <g>
          <StarSparkle x={35} y={112} size={2.2} fill="#ffffff" />
          <StarSparkle x={85} y={126} size={1.9} fill="#ffffff" />
          <StarSparkle x={61} y={132} size={1.7} fill="#ffffff" />
          <circle cx="46" cy="120" r="1" fill="#ffffff" opacity="0.9" />
          <circle cx="74" cy="135" r="1" fill="#ffffff" opacity="0.9" />
        </g>
      </g>
    );
  }

  if (u === "idol") {
    return (
      <g>
        {/* 크롭 재킷 */}
        <path d="M41 87 C47 84 53 83 60 83 C67 83 73 84 79 87 C80 92 79 96 78 99 C70 96 50 96 42 99 C41 96 40 92 41 87 Z" fill={WHITE} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <path d="M41 88 C47 91 50 95 50 99 L42 99 C40 95 40 91 41 88 Z" fill={cloth.base} />
        <path d="M79 88 C73 91 70 95 70 99 L78 99 C80 95 80 91 79 88 Z" fill={cloth.base} />
        <path d="M41 87 C50 90 70 90 79 87" stroke={cloth.shade} strokeWidth="1.6" fill="none" opacity="0.9" />
        {/* 크롭 톱 */}
        <path d="M50 89 C54 92 66 92 70 89 L72 99 C66 102 54 102 48 99 Z" fill={light} opacity="0.9" />
        {/* 미니 스커트 */}
        <path d="M44 98 C52 102 68 102 76 98 C80 108 82 112 83 115 C72 120 48 120 37 115 C38 112 40 108 44 98 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.45" />
        <g stroke={cloth.line} strokeWidth="1" opacity="0.7">
          <path d="M49 99 L45 115" />
          <path d="M55 100 L53 117" />
          <path d="M60 101 L60 118" />
          <path d="M65 100 L67 117" />
          <path d="M71 99 L75 115" />
        </g>
        <path d="M37 115 C48 120 72 120 83 115" stroke={light} strokeWidth="2" fill="none" opacity="0.8" />
        <g fill="#ffffff" opacity="0.92">
          <circle cx="47" cy="105" r="0.9" />
          <circle cx="56" cy="109" r="0.9" />
          <circle cx="64" cy="103" r="0.9" />
          <circle cx="73" cy="110" r="0.9" />
          <circle cx="60" cy="114" r="0.9" />
        </g>
        {/* 목걸이 · 별 귀걸이 · 체인 벨트 */}
        <path d="M54.6 87 Q60 92 65.4 87" stroke={GOLD} strokeWidth="1.4" fill="none" />
        <StarSparkle x={60} y={91.6} size={2.6} fill={GOLD} />
        <StarSparkle x={36.8} y={57} size={2.4} fill={GOLD} />
        <StarSparkle x={83.2} y={57} size={2.4} fill={GOLD} />
        <path d="M42 99 C50 103 70 103 78 99" stroke={GOLD} strokeWidth="1.6" fill="none" opacity="0.95" />
      </g>
    );
  }

  if (u === "magical") {
    return (
      <g>
        {/* 세일러 상체 */}
        <path d={TORSO(86, 103)} fill={WHITE} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.3" />
        <path d="M43 87 C49 90 52 94 60 98 C68 94 71 90 77 87 L72 84 C66 87 62 89 60 91 C58 89 54 87 48 84 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <path d="M45 86 C51 89 56 93 60 96" stroke="#ffffff" strokeWidth="1.3" fill="none" opacity="0.9" />
        <path d="M75 86 C69 89 64 93 60 96" stroke="#ffffff" strokeWidth="1.3" fill="none" opacity="0.9" />
        {/* 층 스커트 */}
        <path d="M44 102 C52 106 68 106 76 102 C82 112 86 118 88 124 C74 131 46 131 32 124 C34 118 38 112 44 102 Z" fill={cloth.shade} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.45" />
        <path d="M32 124 C46 132 74 132 88 124 C76 140 44 140 32 124 Z" fill={cloth.base} />
        <path d="M32 124 C46 132 74 132 88 124" stroke={light} strokeWidth="2" fill="none" opacity="0.8" />
        <g fill={PEARL}>
          {[0, 1, 2, 3, 4, 5, 6].map((index) => (
            <circle key={index} cx={34 + index * 8.6} cy={127} r="1.2" />
          ))}
        </g>
        <g>
          <StarSparkle x={40} y={134} size={1.8} fill="#ffffff" />
          <StarSparkle x={80} y={133} size={1.8} fill="#ffffff" />
        </g>
        {/* 가슴 리본 · 별 브로치 */}
        <g transform="translate(60 95)">
          <path d="M0 0 C-9 -7 -16 0 -8 4.4 C-14 11 -4 13 0 5.6 Z" fill="#ff9ab8" stroke="#e2718f" strokeWidth="0.6" />
          <path d="M0 0 C9 -7 16 0 8 4.4 C14 11 4 13 0 5.6 Z" fill="#ff9ab8" stroke="#e2718f" strokeWidth="0.6" />
          <circle cx="0" cy="3.4" r="3" fill={GOLD} />
        </g>
        <StarSparkle x={60} y={88} size={3.2} fill={GOLD} />
        {/* 손목 커프 */}
        <path d="M34.4 111.6 Q37 115 40.6 111.6 L40.6 116 Q37 119 34.4 116 Z" fill={PEARL} stroke="#e2dcea" strokeWidth="0.7" />
        <path d="M79.4 111.6 Q83 115 86.6 111.6 L86.6 116 Q83 119 79.4 116 Z" fill={PEARL} stroke="#e2dcea" strokeWidth="0.7" />
      </g>
    );
  }

  if (u === "hanbok") {
    if (boy) {
      return (
        <g>
          <path d="M45 102 C44 118 38 134 34 148 C46 155 74 155 86 148 C82 134 76 118 75 102 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
          <path d="M60 106 L60 152" stroke={cloth.shade} strokeWidth="1.4" opacity="0.8" />
          <path d="M43 86 C50 83 70 83 77 86 L79 102 C70 106 50 106 41 102 Z" fill="#fff8fb" stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
          <path d="M43 86 C49 89 53 94 60 98 C67 94 71 89 77 86 L72 83 C66 86 62 88 60 90 C58 88 54 86 48 83 Z" fill={cloth.base} />
          <path d="M45 85 C51 89 56 93 60 96 M75 85 C69 89 64 93 60 96" stroke="#ffffff" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.95" />
          <path d="M56.4 94 H63.6 V102 H56.4 Z" fill="#ffffff" opacity="0.92" />
          {bow({ x: 60, y: 98, scale: 0.9, color: "#e05a8a", drop: 1 })}
          <path d="M46 103 C54 106 66 106 74 103" stroke={cloth.shade} strokeWidth="1.6" fill="none" />
        </g>
      );
    }
    return (
      <g>
        {/* 치마 — 꽃자수 */}
        <path d="M44 99 C41 114 33 130 29 142 C42 152 78 152 91 142 C87 130 79 114 76 99 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="1" strokeOpacity="0.45" />
        <path d="M60 101 C67 114 75 130 78 145 C72 150 65 151 60 151 Z" fill={cloth.shade} opacity="0.4" />
        <g stroke={cloth.shade} strokeWidth="1.1" fill="none" opacity="0.5">
          <path d="M52 103 C48 120 44 136 42 148" />
          <path d="M60 103 L60 150" />
          <path d="M68 103 C72 120 76 136 78 148" />
        </g>
        <g opacity="0.95">
          {[
            [41, 122],
            [79, 128],
            [56, 138],
            [66, 116],
            [35, 137],
            [87, 118],
            [60, 146],
          ].map(([cx, cy], index) => (
            <g key={index} transform={`translate(${cx} ${cy})`}>
              {[0, 1, 2, 3, 4].map((petal) => (
                <ellipse
                  key={petal}
                  cx={Math.cos((petal / 5) * Math.PI * 2) * 2.7}
                  cy={Math.sin((petal / 5) * Math.PI * 2) * 2.7}
                  rx="1.9"
                  ry="1.5"
                  fill={light}
                  transform={`rotate(${(petal / 5) * 360})`}
                />
              ))}
              <circle cx="0" cy="0" r="1.1" fill={GOLD} />
            </g>
          ))}
        </g>
        <path d="M29 142 C42 150 78 150 91 142" stroke={light} strokeWidth="2.4" fill="none" opacity="0.7" />
        {/* 저고리 */}
        <path d="M43 86 C50 83 70 83 77 86 L79 101 C70 105 50 105 41 101 Z" fill="#fff6fa" stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
        <path d="M43 86 C49 89 53 94 60 98 C67 94 71 89 77 86 L72 83 C66 86 62 88 60 90 C58 88 54 86 48 83 Z" fill={cloth.base} opacity="0.95" />
        <path d="M45 85 C51 89 56 93 60 96 M75 85 C69 89 64 93 60 96" stroke="#ffffff" strokeWidth="2.8" fill="none" strokeLinecap="round" opacity="0.95" />
        <path d="M56.4 94 H63.6 V102 H56.4 Z" fill="#ffffff" opacity="0.92" />
        {bow({ x: 60, y: 98, scale: 1, color: "#e05a8a" })}
        <path d="M63 100 C66 106 67 110 67.6 114" stroke="#e05a8a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M44 102 C52 105 68 105 76 102" stroke={cloth.shade} strokeWidth="1.6" fill="none" opacity="0.8" />
        {/* 소매 끝 배색 */}
        <path d="M34.6 108 C36 111 39 112 41 109" stroke={cloth.shade} strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M85.4 108 C84 111 81 112 79 109" stroke={cloth.shade} strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    );
  }

  if (u === "dress") {
    return (
      <g>
        <path d={TORSO(86, 101)} fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
        <path d="M43 87 C49 91 51 95 51 101 L44 101 C42 96 42 91 43 87 Z" fill={cloth.shade} opacity="0.35" />
        {skirt({ cloth, light, top: 98, hem: 134, flare: 28, layers: 2, lace: true })}
        <g stroke={cloth.line} strokeWidth="1" opacity="0.4">
          <path d="M50 104 L46 132" />
          <path d="M60 104 L60 136" />
          <path d="M70 104 L74 132" />
        </g>
        <g fill="#ffffff" opacity="0.9">
          <circle cx="45" cy="116" r="1.3" />
          <circle cx="72" cy="121" r="1.3" />
          <circle cx="58" cy="128" r="1.2" />
          <circle cx="80" cy="130" r="1.1" />
        </g>
        {/* 퍼프 소매 + 허리 리본 */}
        <ellipse cx="39.8" cy="91" rx="6.6" ry="5.8" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
        <ellipse cx="80.2" cy="91" rx="6.6" ry="5.8" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
        <path d="M34.6 92.6 Q39.8 96 45 92.6" stroke={light} strokeWidth="1.6" fill="none" opacity="0.9" />
        <path d="M75 92.6 Q80.2 96 85.4 92.6" stroke={light} strokeWidth="1.6" fill="none" opacity="0.9" />
        <path d="M44 100 C52 103 68 103 76 100" stroke={cloth.line} strokeWidth="1.6" fill="none" opacity="0.5" />
        {bow({ x: 60, y: 100, scale: 1.05, color: light })}
        {/* 목선 */}
        <path d="M53 87 Q60 92 67 87" stroke={light} strokeWidth="1.4" fill="none" opacity="0.9" />
      </g>
    );
  }

  if (u === "cardigan") {
    return (
      <g>
        <path d={TORSO(86, 104)} fill={WHITE} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
        <path d="M52 85 L60 93 L68 85 L64 82.6 L60 87.4 L56 82.6 Z" fill={WHITE} />
        <path d="M51 84.6 L60 89.6 L69 84.6 L60 82 Z" fill={cloth.base} />
        <path d="M60 89.6 L56.8 98 L60 96.6 L63.2 98 Z" fill="#c0453f" />
        <path d="M60 89.6 L58 96 L60 95 L62 96 Z" fill="#e06a62" />
        {/* 카디건 앞판 */}
        <path d="M42 87 C47 90 51 94 51.4 104 C47 106 43 105 41.4 103 C40.4 96 40.6 91 42 87 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <path d="M78 87 C73 90 69 94 68.6 104 C73 106 77 105 78.6 103 C79.6 96 79.4 91 78 87 Z" fill={cloth.shade} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
        <path d="M45 92 C48 96 49 100 49.4 104" stroke={light} strokeWidth="1.6" fill="none" opacity="0.7" />
        <g stroke={cloth.line} strokeWidth="1.1" opacity="0.6">
          <path d="M46 95 L43.6 101" />
          <path d="M74 95 L76.4 101" />
        </g>
        <g fill={GOLD}>
          <circle cx="68.4" cy="93.4" r="1.2" />
          <circle cx="69.2" cy="99.4" r="1.2" />
          <circle cx="68.6" cy="105" r="1.1" />
        </g>
        {boy ? (
          <g>
            <path d="M42 104 C50 108 70 108 78 104 C80 112 80 118 80 122 C70 126 50 126 40 122 C40 118 40 112 42 104 Z" fill={cloth.shade} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
            <path d="M60 106 V124" stroke={cloth.line} strokeWidth="1.2" opacity="0.7" />
          </g>
        ) : (
          skirt({ cloth, light, top: 100, hem: 126, flare: 24, pleats: true })
        )}
      </g>
    );
  }

  if (u === "denim") {
    return (
      <g>
        <path d={TORSO(86, 102)} fill={WHITE} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
        <path d="M53 86 Q60 92 67 86" stroke={cloth.shade} strokeWidth="1.6" fill="none" opacity="0.8" />
        {/* 데님 재킷 — 깃 · 라펠 · 주머니 */}
        <path d="M42 86 C46 90 49 94 50 100 C46 102 43 101 41 99 C40 93 40.6 89 42 86 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.4" />
        <path d="M78 86 C74 90 71 94 70 100 C74 102 77 101 79 99 C80 93 79.4 89 78 86 Z" fill={cloth.shade} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.4" />
        <path d="M43 84 C47 87 50 89 52 91 L48 96 L42 88 Z" fill={cloth.shade} />
        <path d="M77 84 C73 87 70 89 68 91 L72 96 L78 88 Z" fill={cloth.base} />
        <path d="M42 86 C50 84 70 84 78 86 L77 82.6 C70 80.6 50 80.6 43 82.6 Z" fill={cloth.shade} />
        <g stroke={light} strokeWidth="0.9" opacity="0.85" strokeDasharray="1.4 1.4">
          <path d="M44 90 C47 93 48 97 48 100" />
          <path d="M76 90 C73 93 72 97 72 100" />
          <path d="M46 108 H58" />
        </g>
        <g fill={GOLD}>
          <circle cx="60" cy="92" r="1.1" />
          <circle cx="60" cy="98" r="1.1" />
        </g>
        <rect x="45" y="95" width="9" height="6.4" rx="1.6" fill={cloth.shade} opacity="0.9" />
        <rect x="66" y="95" width="9" height="6.4" rx="1.6" fill={cloth.shade} opacity="0.9" />
        {boy ? (
          <g>
            <path d="M42 102 C50 106 70 106 78 102 C80 110 80 118 80 122 C70 126 50 126 40 122 C40 118 40 110 42 102 Z" fill="#4a6187" stroke="#2c3c56" strokeWidth="0.9" strokeOpacity="0.4" />
            <path d="M60 104 V124" stroke="#2c3c56" strokeWidth="1.2" opacity="0.6" />
          </g>
        ) : (
          skirt({ cloth, light, top: 99, hem: 124, flare: 26 })
        )}
      </g>
    );
  }

  if (u === "overalls") {
    return (
      <g>
        <path d={TORSO(86, 108)} fill="#fdf7ee" stroke={cloth.line} strokeWidth="0.7" strokeOpacity="0.25" />
        <path d="M52 85 L60 92 L68 85 L64 82.6 L60 87 L56 82.6 Z" fill={WHITE} />
        {/* 멜빵 */}
        <path d="M47 86 C48 92 48 98 48 104 L53 104 C53 98 53 92 53 86 Z" fill={cloth.shade} />
        <path d="M73 86 C72 92 72 98 72 104 L67 104 C67 98 67 92 67 86 Z" fill={cloth.shade} />
        <path d="M52 90 C55 92 65 92 68 90 L68 106 C62 109 58 109 52 106 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.4" />
        <g fill={GOLD}>
          <rect x="49.2" y="92.4" width="3.6" height="3.2" rx="0.9" />
          <rect x="67.2" y="92.4" width="3.6" height="3.2" rx="0.9" />
        </g>
        <rect x="55.6" y="94" width="8.8" height="6.6" rx="1.6" fill={cloth.shade} opacity="0.85" />
        <path d="M57 97.4 H63" stroke={light} strokeWidth="0.9" opacity="0.8" />
        {/* 바지 */}
        <path d="M42 106 C50 110 70 110 78 106 C80 114 80 120 80 124 C70 128 50 128 40 124 C40 120 40 114 42 106 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
        <path d="M60 108 V126" stroke={cloth.line} strokeWidth="1.2" opacity="0.6" />
        <path d="M43 110 C51 113 69 113 77 110" stroke={light} strokeWidth="1.6" fill="none" opacity="0.55" />
      </g>
    );
  }

  if (u === "coat") {
    return (
      <g>
        <path d={TORSO(86, 100)} fill="#fbf8f2" stroke={cloth.line} strokeWidth="0.7" strokeOpacity="0.25" />
        <path d="M60 95 L56.8 104 L60 102.8 L63.2 104 Z" fill="#c0453f" />
        {/* 겉옷 */}
        <path d="M42 88 C46 90 49 94 50 100 C46 102 43 101 41 98 C40 94 40.6 90 42 88 Z" fill={cloth.base} />
        <path d="M78 88 C74 90 71 94 70 100 C74 102 77 101 79 98 C79.4 94 78.6 90 78 88 Z" fill={cloth.shade} />
        <path d="M43 84 C48 87 54 90 60 99 C66 90 72 87 77 84 L74 80.6 L60 91 L46 80.6 Z" fill={cloth.shade} />
        <path d="M41 100 C40 114 37 128 36 140 C48 148 72 148 84 140 C83 128 80 114 79 100 C70 105 50 105 41 100 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="1" strokeOpacity="0.4" />
        <path d="M60 103 C62 114 64 128 65 145 L60 145 C59 128 59 114 60 103 Z" fill={cloth.shade} opacity="0.5" />
        <path d="M60 103 V146" stroke={cloth.line} strokeWidth="1.3" opacity="0.6" />
        <path d="M38 118 H56 M64 118 H82" stroke={cloth.shade} strokeWidth="2.2" opacity="0.9" />
        <g fill="#ffe9a8" stroke={gold_stroke()} strokeWidth="0.6">
          <circle cx="64.6" cy="110" r="1.4" />
          <circle cx="64.6" cy="125" r="1.4" />
        </g>
        <path d="M42 104 C50 108 70 108 78 104" stroke={cloth.shade} strokeWidth="1.4" fill="none" opacity="0.7" />
        <path d="M44 88 C48 92 50 96 50 100" stroke={light} strokeWidth="1.6" fill="none" opacity="0.5" />
      </g>
    );
  }

  if (u === "gym") {
    return (
      <g>
        <path d={TORSO(86, 120)} fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.45" />
        <path d="M60 88 V122" stroke={cloth.line} strokeWidth="1.4" opacity="0.8" />
        <path d="M43 94 C52 97 68 97 77 94" stroke="#ffffff" strokeWidth="2.6" opacity="0.95" />
        <path d="M43 87 C47 90 49 93 49 96 M77 87 C73 90 71 93 71 96" stroke="#ffffff" strokeWidth="2" fill="none" opacity="0.95" />
        <path d="M52 100 C48 108 44 116 42 123" stroke={cloth.shade} strokeWidth="2.4" fill="none" opacity="0.6" />
        <rect x="54.6" y="84.6" width="10.8" height="5" rx="2.4" fill="#ffffff" opacity="0.95" />
        <path d="M46 104 H57 M63 104 H74" stroke={cloth.shade} strokeWidth="1.2" opacity="0.65" />
        <path d="M41 118 C50 122 70 122 79 118" stroke={cloth.shade} strokeWidth="2" fill="none" opacity="0.5" />
      </g>
    );
  }

  if (u === "hoodie") {
    return (
      <g>
        {/* 후드 뒤 */}
        <path d="M43 88 C42 80 50 76 60 76 C70 76 78 80 77 88 C70 92 50 92 43 88 Z" fill={cloth.shade} />
        <path d={TORSO(86, 118)} fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.45" />
        {/* 후드 앞 테두리 */}
        <path d="M44 87 C46 82 52 79 60 79 C68 79 74 82 76 87 C72 89 66 90 60 90 C54 90 48 89 44 87 Z" fill={cloth.shade} />
        <path d="M47 87 C50 83 55 81 60 81 C65 81 70 83 73 87" stroke={light} strokeWidth="1.6" fill="none" opacity="0.7" />
        {/* 끈 */}
        <path d="M56 90 C55 95 54.6 99 54.6 103" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <path d="M64 90 C65 95 65.4 99 65.4 103" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        <g fill="#ffffff" stroke="#ddd9e6" strokeWidth="0.6">
          <rect x="52.8" y="102.4" width="3.6" height="3" rx="1.2" />
          <rect x="63.6" y="102.4" width="3.6" height="3" rx="1.2" />
        </g>
        {/* 캥거루 주머니 */}
        <path d="M48 108 C52 110 68 110 72 108 C73 112 72 116 70 118 C64 120 56 120 50 118 C48 116 47 112 48 108 Z" fill={cloth.shade} opacity="0.75" />
        <path d="M49 108 C53 110 67 110 71 108" stroke={cloth.line} strokeWidth="1" fill="none" opacity="0.5" />
        {/* 소매 시보리 */}
        <path d="M42 92 C44 100 43 108 42 112" stroke={cloth.shade} strokeWidth="1.6" fill="none" opacity="0.7" />
        <path d="M78 92 C76 100 77 108 78 112" stroke={cloth.shade} strokeWidth="1.6" fill="none" opacity="0.7" />
        {!boy ? skirt({ cloth, light, top: 108, hem: 126, flare: 23, pleats: true }) : null}
      </g>
    );
  }

  // sailor (교복 기본)
  return (
    <g>
      <path d={TORSO(87, 106)} fill={WHITE} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.3" />
      {/* 세일러 카라 — 겹친 천과 흰 줄 */}
      <path d="M41.6 87.4 C48.4 90 53.4 94.6 60 100 C66.6 94.6 71.6 90 78.4 87.4 L72.6 82.4 C66.4 86 62 88.4 60 90.4 C58 88.4 53.6 86 47.4 82.4 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.8" strokeOpacity="0.35" />
      <path d="M44.2 86.8 C50 90 55.4 94.4 60 98.6 M75.8 86.8 C70 90 64.6 94.4 60 98.6" stroke="#ffffff" strokeWidth="1.2" fill="none" opacity="0.95" />
      <path d="M43 93.4 C45.4 90.6 48.8 89.4 51.4 90.4 L51.8 96.2 C47.6 97.2 44.6 95.8 43 93.4 Z" fill={cloth.base} />
      <path d="M78 94 C76 91 72 89 69 90 L68.4 96 C73 97 76 96 78 94 Z" fill={cloth.shade} />
      {boy ? (
        <g>
          <path d="M60 93.2 L57.6 101.6 L60 100.4 L62.4 101.6 Z" fill="#2b3554" />
          <path d="M56.8 92.4 L63.2 92.4 L62.4 95.4 L57.6 95.4 Z" fill="#2b3554" opacity="0.9" />
        </g>
      ) : (
        bow({ x: 60, y: 97.4, scale: 0.86, color: RIBBON })
      )}
      {boy ? (
        <g>
          <path d="M42 104 C50 108 70 108 78 104 C80 112 80 118 80 122 C70 126 50 126 40 122 C40 118 40 112 42 104 Z" fill={cloth.base} stroke={cloth.line} strokeWidth="0.9" strokeOpacity="0.4" />
          <path d="M60 106 V124" stroke={cloth.shade} strokeWidth="1.2" />
          <path d="M42 112 C50 115 70 115 78 112" stroke={cloth.shade} strokeWidth="1" opacity="0.6" />
        </g>
      ) : (
        skirt({ cloth, light, top: 101, hem: 125, flare: 24, pleats: true })
      )}
    </g>
  );
}

function gold_stroke(): string {
  return GOLD_DARK;
}

function Arms({
  skin,
  outfit,
  cloth,
  light,
  boy,
}: {
  skin: Tone;
  outfit: string;
  cloth: Tone;
  light: string;
  boy: boolean;
}) {
  const puff = !boy && (outfit === "dress" || outfit === "princess" || outfit === "idol" || outfit === "magical");
  const long = ["hoodie", "gym", "coat", "cardigan", "denim", "overalls", "idol", "magical", "hanbok"].includes(outfit);
  /** 윗팔은 살색으로 두고, 짧은 소매는 그 위에 캡처럼 덮습니다 */
  const shortSleeveColor = outfit === "sailor" ? WHITE : puff ? light : outfit === "hanbok" ? cloth.base : null;
  const upper = long ? cloth.base : skin.base;
  const upperShade = long ? cloth.shade : skin.shade;
  const upperLine = long ? cloth.line : skin.line;
  /** 아래팔 — 긴 소매만 덮이고 나머지는 맨살 */
  const lower = long ? cloth.base : skin.base;
  const lowerShade = long ? cloth.shade : skin.shade;
  const lowerLine = long ? cloth.line : skin.line;

  return (
    <g>
      {[-1, 1].map((side) => {
        const shoulderX = 60 + side * 15.4;
        const elbowX = 60 + side * 18.2;
        const wristX = 60 + side * 18.4;
        return (
          <g key={side}>
            <Limb
              d={`M${shoulderX} 89 C${shoulderX + side * 3} 95 ${elbowX} 100 ${elbowX} 105`}
              width={7.2}
              fill={upper}
              shade={upperShade}
              line={upperLine}
            />
            {/* 짧은 소매 — 어깨에서 팔 중간까지만 덮는 캡 */}
            {shortSleeveColor && !long ? (
              <g>
                <path
                  d={`M${shoulderX - 4.2} 90.4 C${shoulderX - 5.2} 96.4 ${elbowX - 3.4} 100.6 ${elbowX - 1.2} 101.6 C${elbowX + 1.2} 102.6 ${elbowX + 3.8} 100.6 ${elbowX + 4} 96.8 C${elbowX + 4.2} 92.8 ${shoulderX + 3.4} 90.2 ${shoulderX - 0.4} 90.2 Z`}
                  fill={shortSleeveColor}
                  stroke={cloth.line}
                  strokeWidth="0.8"
                  strokeOpacity="0.25"
                />
                <path
                  d={`M${elbowX - 2.8} 100.2 C${elbowX - 0.6} 102 ${elbowX + 2} 101.4 ${elbowX + 3.2} 99.2`}
                  stroke={cloth.shade}
                  strokeWidth="1.1"
                  fill="none"
                  strokeLinecap="round"
                  opacity="0.55"
                />
              </g>
            ) : null}
            <Limb
              d={`M${elbowX} 103 C${elbowX + side * 0.4} 108 ${wristX} 111 ${wristX} 115`}
              width={6.2}
              fill={lower}
              shade={lowerShade}
              line={lowerLine}
            />
            {puff ? (
              <ellipse
                cx={shoulderX + side * 0.8}
                cy={90.6}
                rx="6.2"
                ry="5.2"
                fill={light}
                stroke={cloth.line}
                strokeWidth="0.7"
                strokeOpacity="0.3"
              />
            ) : null}
            {/* 긴 소매 시보리 */}
            {long ? (
              <path
                d={`M${wristX - 3.4} 114.4 C${wristX - 0.6} 117 ${wristX + 2.6} 116.2 ${wristX + 3.2} 113.6`}
                stroke={cloth.shade}
                strokeWidth="2.6"
                fill="none"
                strokeLinecap="round"
                opacity="0.95"
              />
            ) : null}
            {/* 손 — 작고 동글게 */}
            <g>
              <ellipse
                cx={wristX}
                cy={118.2}
                rx="3.1"
                ry="3.3"
                fill={skin.base}
                stroke={skin.line}
                strokeWidth="0.6"
                strokeOpacity="0.45"
              />
              <ellipse
                cx={wristX + side * 1.9}
                cy={116.6}
                rx="1.3"
                ry="1.9"
                fill={skin.base}
                stroke={skin.line}
                strokeWidth="0.5"
                strokeOpacity="0.3"
              />
              <path
                d={`M${wristX - 1.6} 119.2 Q${wristX} 120.8 ${wristX + 1.8} 119.4`}
                stroke={skin.shade}
                strokeWidth="0.7"
                fill="none"
                strokeLinecap="round"
                opacity="0.6"
              />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 6. 머리 소품 · 손 소품
 * ------------------------------------------------------------------ */

function StarSparkle({ x, y, size, fill = GOLD }: { x: number; y: number; size: number; fill?: string }) {
  const points: string[] = [];
  for (let index = 0; index < 12; index += 1) {
    const radius = index % 2 === 0 ? size : size * 0.34;
    const angle = (Math.PI / 6) * index - Math.PI / 2;
    points.push(`${(x + radius * Math.cos(angle)).toFixed(2)},${(y + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return <polygon points={points.join(" ")} fill={fill} stroke={fill === "#ffffff" ? "none" : GOLD_DARK} strokeWidth="0.5" />;
}

function StarShape({ x, y, size, fill = GOLD }: { x: number; y: number; size: number; fill?: string }) {
  const points: string[] = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? size : size * 0.44;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    points.push(`${(x + radius * Math.cos(angle)).toFixed(2)},${(y + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return <polygon points={points.join(" ")} fill={fill} stroke={GOLD_DARK} strokeWidth="0.7" strokeLinejoin="round" />;
}

function HeadAccessory({ id }: { id: string }) {
  if (id === "ribbon") {
    return (
      <g transform="translate(79 32) rotate(-9)">
        <path d="M0 0 C-9 -8 -16.4 -2 -9 4.6 C-15.4 11 -4.8 14 0 5.8 Z" fill={RIBBON} stroke="#e0557a" strokeWidth="0.7" />
        <path d="M0 0 C9 -8 16.4 -2 9 4.6 C15.4 11 4.8 14 0 5.8 Z" fill={RIBBON} stroke="#e0557a" strokeWidth="0.7" />
        <path d="M0 5 L-4.6 13 L0 11 L3.8 13.4 Z" fill={RIBBON} opacity="0.92" />
        <circle cx="0" cy="3" r="3.1" fill="#ffc2d3" stroke="#e0557a" strokeWidth="0.6" />
        <circle cx="-1" cy="2" r="1" fill="#fff0f4" />
      </g>
    );
  }
  if (id === "glasses") {
    return (
      <g>
        <g fill="#ffffff" fillOpacity="0.26" stroke="#4a4460" strokeWidth="1.7">
          <path d="M43.4 47.6 C43.4 44 51 43.6 55 46.4 C57.8 48.4 57.4 57.2 54 58.6 C49.6 60 43.4 58 43.4 47.6 Z" />
          <path d="M76.6 47.6 C76.6 44 69 43.6 65 46.4 C62.2 48.4 62.6 57.2 66 58.6 C70.4 60 76.6 58 76.6 47.6 Z" />
        </g>
        <path d="M56.6 51.4 H63.4" stroke="#4a4460" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M43.2 50 L35.4 48.6 M76.8 50 L84.6 48.6" stroke="#4a4460" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <path d="M46 48.4 L48.4 47" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
        <path d="M74 48.4 L71.6 47" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
      </g>
    );
  }
  if (id === "headphones") {
    return (
      <g>
        <path d="M31 51 A29 29 0 0 1 89 51" stroke="#4a4460" strokeWidth="5" fill="none" strokeLinecap="round" />
        <path d="M34 44 A26 26 0 0 1 86 44" stroke="#a79fc0" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.85" />
        <rect x="25.4" y="46.4" width="11" height="18.4" rx="5.4" fill="#5b5470" stroke="#3d3850" strokeWidth="0.9" />
        <rect x="83.6" y="46.4" width="11" height="18.4" rx="5.4" fill="#5b5470" stroke="#3d3850" strokeWidth="0.9" />
        <rect x="28.2" y="49.6" width="5.2" height="12" rx="2.6" fill="#9a92b4" />
        <rect x="86.6" y="49.6" width="5.2" height="12" rx="2.6" fill="#9a92b4" />
        <circle cx="30.8" cy="55.6" r="1.2" fill="#ffd166" />
        <circle cx="88.6" cy="55.6" r="1.2" fill="#ffd166" />
      </g>
    );
  }
  if (id === "beret") {
    return (
      <g>
        <path d="M32 38 C32 22 45 13 60 13 C76 13 88 22 88 37 C88 42 82 44 60 44 C38 44 32 43 32 38 Z" fill="#e05a5e" stroke="#b8403f" strokeWidth="0.9" />
        <path d="M36 35 C43 27 51 24 60 24 C70 24 78 27 84 34 C78 30 69 27 60 27 C50 27 42 30 36 35 Z" fill="#ff9aa0" opacity="0.55" />
        <path d="M32 38 C44 45 76 45 88 37" stroke="#b8403f" strokeWidth="2" fill="none" />
        <circle cx="60" cy="12" r="3.6" fill="#c44448" stroke="#9c3033" strokeWidth="0.7" />
        <circle cx="59" cy="11" r="1.4" fill="#ffd0d4" />
      </g>
    );
  }
  if (id === "cap") {
    return (
      <g>
        <path d="M33 37 C33 21 46 12 60 12 C74 12 87 21 87 37 C87 40 82 41 60 41 C38 41 33 40 33 37 Z" fill="#3f6fb0" stroke="#2c5590" strokeWidth="0.9" />
        <path d="M33 35 C45 41 75 41 87 35 L87 39 C75 45 45 45 33 39 Z" fill="#2f5a95" />
        <path d="M44 15 C52 11 68 11 76 15 C68 13 52 13 44 15 Z" fill="#9ed0f5" opacity="0.85" />
        <path d="M37 37 C48 43 72 43 83 37 C86 43 78 46 60 46 C42 46 34 43 37 37 Z" fill="#2f5a95" stroke="#244a7d" strokeWidth="0.8" />
        <circle cx="60" cy="13" r="2.2" fill="#ffe9a8" stroke="#d9b355" strokeWidth="0.6" />
      </g>
    );
  }
  if (id === "sunglasses") {
    return (
      <g>
        <g fill="#3a3346" fillOpacity="0.92" stroke="#241f2e" strokeWidth="1.8">
          <path d="M43.4 47.6 C43.4 44 51 43.6 55 46.4 C57.8 48.4 57.4 57.2 54 58.6 C49.6 60 43.4 58 43.4 47.6 Z" />
          <path d="M76.6 47.6 C76.6 44 69 43.6 65 46.4 C62.2 48.4 62.6 57.2 66 58.6 C70.4 60 76.6 58 76.6 47.6 Z" />
        </g>
        <path d="M56.6 51.4 H63.4" stroke="#241f2e" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M43.2 50 L35.4 48.6 M76.8 50 L84.6 48.6" stroke="#241f2e" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M46 48.4 L49 47" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
        <path d="M74 48.4 L71 47" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
      </g>
    );
  }
  if (id === "flower-crown") {
    return (
      <g>
        <path d="M34 37 C42 25 52 20 60 20 C68 20 78 25 86 37" stroke="#6faa62" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        {[36, 45, 54, 63, 72, 81].map((x, index) => (
          <g key={x} transform={`translate(${x} ${index % 2 === 0 ? 29 : 24})`}>
            {[0, 72, 144, 216, 288].map((angle) => (
              <ellipse key={angle} cx="0" cy="-4.6" rx="2.5" ry="4.2" fill="#ffb3c8" transform={`rotate(${angle})`} />
            ))}
            <circle cx="0" cy="0" r="2" fill="#ffe066" />
          </g>
        ))}
      </g>
    );
  }
  if (id === "beanie") {
    return (
      <g>
        <path d="M33 40 C33 22 46 12 60 12 C74 12 87 22 87 40 C87 44 80 46 60 46 C40 46 33 44 33 40 Z" fill="#8fd6c4" stroke="#63b6a2" strokeWidth="0.9" />
        <path d="M33 38 C45 44 75 44 87 38 L87 45 C75 51 45 51 33 45 Z" fill="#7ec9bb" stroke="#5aa896" strokeWidth="0.8" />
        <path d="M45 16 C53 11 67 11 75 16 C67 14 53 14 45 16 Z" fill="#d4fff4" opacity="0.85" />
        {[42, 50, 58, 66, 74].map((x) => (
          <path key={x} d={`M${x} 38 L${x} 47`} stroke="#5aa896" strokeWidth="1.4" opacity="0.7" />
        ))}
        <circle cx="60" cy="11" r="4" fill="#d4fff4" stroke="#63b6a2" strokeWidth="0.8" />
      </g>
    );
  }
  if (id === "star-band") {
    return (
      <g>
        <path d="M35 37 C42 25 52 20 60 20 C68 20 78 25 85 37" stroke={GOLD} strokeWidth="3.6" fill="none" strokeLinecap="round" />
        <path d="M36 36 C43 25 52 21 60 21 C68 21 77 25 84 36" stroke="#fff0bd" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <StarShape x={85.4} y={33} size={7} />
        <StarShape x={34.6} y={37} size={3.8} fill="#ffe9a8" />
        <StarShape x={70} y={20.4} size={2.8} fill="#fff2c4" />
      </g>
    );
  }
  if (id === "tiara") {
    return (
      <g>
        <path d="M40 33 C47 24 54 21 60 21 C66 21 73 24 80 33" stroke={GOLD} strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <path d="M41 32 C48 24 54 22 60 22 C66 22 72 24 79 32" stroke="#fff3c9" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        <path d="M60 11.6 L65.6 22.4 L60 30 L54.4 22.4 Z" fill="#8fe0ff" stroke={GOLD_DARK} strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M60 14 L63.2 22.4 L60 27.6 L56.8 22.4 Z" fill="#e2f8ff" opacity="0.95" />
        <circle cx="47.4" cy="25.4" r="3.2" fill="#ff8fb0" stroke={GOLD_DARK} strokeWidth="0.9" />
        <circle cx="72.6" cy="25.4" r="3.2" fill="#ff8fb0" stroke={GOLD_DARK} strokeWidth="0.9" />
        <circle cx="47" cy="24.4" r="1.1" fill="#ffd6e2" />
        <circle cx="72.2" cy="24.4" r="1.1" fill="#ffd6e2" />
        <g fill={PEARL} stroke="#e6deef" strokeWidth="0.4">
          <circle cx="42.4" cy="31.6" r="1.7" />
          <circle cx="54" cy="24.4" r="1.3" />
          <circle cx="66" cy="24.4" r="1.3" />
          <circle cx="77.6" cy="31.6" r="1.7" />
        </g>
        <StarSparkle x={60} y={9.6} size={2.2} fill="#fff6d8" />
      </g>
    );
  }
  if (id === "crown") {
    return (
      <g>
        <path d="M37 30 L43 11 L53 22 L60 4.6 L67 22 L77 11 L83 30 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M40 26 L45 14 L51 23 Z" fill="#fff2c4" opacity="0.8" />
        <path d="M80 26 L75 14 L69 23 Z" fill="#f0b93f" opacity="0.7" />
        <rect x="37" y="28.4" width="46" height="5.2" rx="2.6" fill="#ffe08a" stroke={GOLD_DARK} strokeWidth="1" />
        <circle cx="60" cy="19" r="2.8" fill="#ff7fa8" stroke={GOLD_DARK} strokeWidth="0.7" />
        <circle cx="59" cy="18.2" r="0.9" fill="#ffd6e2" />
        <circle cx="47.6" cy="16.4" r="1.9" fill="#8fd6f2" stroke={GOLD_DARK} strokeWidth="0.6" />
        <circle cx="72.4" cy="16.4" r="1.9" fill="#8fd6f2" stroke={GOLD_DARK} strokeWidth="0.6" />
        <StarSparkle x={60} y={31} size={1.6} fill="#fff6d8" />
      </g>
    );
  }
  if (id === "cat-ears") {
    return (
      <g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(60 0) scale(${side} 1) translate(-60 0)`}>
            <path d="M36.6 29 C34 24 31.6 15 29.6 9 C35 14 44 19 52 21 C47 24 41 26 36.6 29 Z" fill="#3a3350" stroke="#241f34" strokeWidth="0.9" strokeLinejoin="round" />
            <path d="M37 26 C35.6 22 34.4 17 33.4 13.6 C37 17.4 43 20.4 47.6 21.8 C44 23.4 40.4 24.8 37 26 Z" fill="#ffb6c9" />
            <path d="M32 12 L35 22" stroke="#7d7594" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
          </g>
        ))}
      </g>
    );
  }
  if (id === "bunny-ears") {
    return (
      <g>
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${side === -1 ? 46 : 74} 24) rotate(${side * -17})`}>
            <ellipse cx="0" cy="-12" rx="6.6" ry="16.4" fill="#fdfbff" stroke="#ddcfe4" strokeWidth="1" />
            <ellipse cx="0" cy="-11.4" rx="3.3" ry="11.6" fill="#ffd0dd" />
            <ellipse cx="-1.4" cy="-16" rx="1.4" ry="4.4" fill="#ffffff" opacity="0.85" />
          </g>
        ))}
      </g>
    );
  }
  return null;
}

function HandItem({ id }: { id: string }) {
  if (id === "wand") {
    return (
      <g>
        <path d="M81.4 119.6 L89 100" stroke="#f0dcbc" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M81.6 119 L88.6 100.6" stroke="#fff8e8" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="81.4" cy="118.4" r="3.4" fill={RIBBON} stroke="#e0557a" strokeWidth="0.7" />
        <StarShape x={89} y={95.4} size={8.4} fill={GOLD} />
        <StarShape x={89} y={95.4} size={4.2} fill="#fff6d8" />
        <g fill="#ffffff">
          <StarSparkle x={98.4} y={87} size={2.1} fill="#ffffff" />
          <StarSparkle x={79.4} y={89.6} size={1.6} fill="#ffffff" />
          <StarSparkle x={96.4} y={104} size={1.3} fill="#ffffff" />
        </g>
        <path d="M84.4 106.4 Q88.4 110.4 92.4 106.4" stroke="#ffd0dc" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
    );
  }

  if (id === "bag") {
    return (
      <g>
        <path d="M74.6 118.6 C74.6 108.4 79 103.4 84.2 103.4 C89.4 103.4 93.8 108.4 93.8 118.6" stroke="#a87b52" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <rect x="72.6" y="112.4" width="23" height="16.6" rx="4.2" fill="#ffb3c8" stroke="#e08aa6" strokeWidth="1" />
        <rect x="72.6" y="112.4" width="23" height="5.2" rx="2.4" fill="#ff9ec4" />
        <circle cx="84.1" cy="121.8" r="2.2" fill="#ffe066" stroke="#d9b355" strokeWidth="0.6" />
        <path d="M76.4 117.6 L92.2 117.6" stroke="#ffffff" strokeWidth="1.2" opacity="0.7" />
      </g>
    );
  }

  if (id === "umbrella") {
    return (
      <g>
        <path d="M81.4 120 L85.6 82.4" stroke="#9a8468" strokeWidth="2" strokeLinecap="round" />
        <path d="M81.4 119.4 Q81.4 124.4 75.8 122.6" stroke="#7c5a44" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <path d="M65 81 A21 21 0 0 1 107 81 Q96.4 87.4 86 84.2 Q75.6 87.4 65 81 Z" fill="#ffcf4a" stroke="#e2ab2e" strokeWidth="1" />
        <path d="M65 81 Q75.6 87.4 86 84.2 L86 62.6 Q74.4 64.4 65 81 Z" fill="#ffe28e" opacity="0.85" />
        <path d="M86 84.2 Q96.4 87.4 107 81 M86 84.2 L86 62.6" stroke="#e2ab2e" strokeWidth="0.8" fill="none" opacity="0.8" />
        <path d="M67.6 74.4 Q76 78.6 86 76.4 M104.4 74.4 Q96 78.6 86 76.4" stroke="#ffffff" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.7" />
        <path d="M86 61.4 L86 57.8" stroke="#9a8468" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="86" cy="56.6" r="2" fill="#ffcf4a" stroke="#e2ab2e" strokeWidth="0.6" />
        <circle cx="81.4" cy="118.6" r="3.2" fill="#ffd6bf" stroke="#e0a985" strokeWidth="0.6" />
      </g>
    );
  }

  if (id === "balloon") {
    return (
      <g>
        <path d="M81.4 119 C82.8 108 86.4 99.6 87.2 94" stroke="#cdbfa8" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <path d="M87.2 93.4 L84.8 90.6 L89.6 90.6 Z" fill="#e05a7a" />
        <ellipse cx="87" cy="80.2" rx="8.6" ry="10.6" fill="#ff6f91" stroke="#e05a7a" strokeWidth="0.8" />
        <ellipse cx="84.4" cy="76" rx="2.6" ry="3.8" fill="#ffe3ec" opacity="0.9" transform="rotate(-24 84.4 76)" />
        <circle cx="81.4" cy="118.6" r="3.2" fill="#ffd6bf" stroke="#e0a985" strokeWidth="0.6" />
      </g>
    );
  }

  if (id === "flower") {
    return (
      <g>
        <path d="M81.4 119 C82 110 83.8 103 85.2 98.4" stroke="#5f9e5a" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M83.2 108.4 Q79.2 106 77.8 109.6 Q81.6 110.6 83.2 108.4 Z" fill="#7cc46f" />
        <path d="M83.6 104.2 Q87.8 102.2 89.4 105.6 Q85.4 106.8 83.6 104.2 Z" fill="#7cc46f" />
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            cx="85.4"
            cy="94.6"
            rx="3.6"
            ry="5.4"
            fill="#ff9ec4"
            stroke="#e8799f"
            strokeWidth="0.4"
            transform={`rotate(${angle} 85.4 94.6)`}
          />
        ))}
        <circle cx="85.4" cy="94.6" r="3" fill="#ffce4f" stroke="#e2ab2e" strokeWidth="0.5" />
        <circle cx="81.4" cy="118.6" r="3.2" fill="#ffd6bf" stroke="#e0a985" strokeWidth="0.6" />
      </g>
    );
  }

  if (id === "book") {
    return (
      <g>
        <path d="M74.6 107.4 L83.6 105.6 L83.6 116.6 L74.6 118.2 Z" fill="#fffdf6" stroke="#cdbfa8" strokeWidth="0.7" />
        <path d="M83.6 105.6 L92.6 107.4 L92.6 118.2 L83.6 116.6 Z" fill="#fffdf6" stroke="#cdbfa8" strokeWidth="0.7" />
        <path d="M83.6 105.6 L83.6 116.6" stroke="#8f5a3c" strokeWidth="1.6" />
        <path d="M76.8 110.4 L81.8 109.6 M76.8 113.2 L81.8 112.4 M85.6 109.6 L90.6 110.4 M85.6 112.4 L90.6 113.2" stroke="#cdbfa8" strokeWidth="0.7" strokeLinecap="round" />
        <path d="M74.6 118.2 L83.6 116.6 L92.6 118.2" stroke="#d9556f" strokeWidth="2" strokeLinecap="round" />
        <circle cx="81.4" cy="118.6" r="3.2" fill="#ffd6bf" stroke="#e0a985" strokeWidth="0.6" />
      </g>
    );
  }

  return null;
}

/* ------------------------------------------------------------------ *
 * 7. 완성된 그림
 * ------------------------------------------------------------------ */

export interface TaerinAvatarArtProps {
  parts: AvatarParts;
  className?: string;
  /** 지도 위 작은 캐릭터처럼 소품 설명이 필요 없을 때 */
  decorative?: boolean;
  label?: string;
}

export function TaerinAvatarArt({ parts, className, decorative = false, label }: TaerinAvatarArtProps) {
  const rawId = useId();
  const uid = `av${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const skin = tone(SKIN, parts.skin, "peach");
  const hair = tone(HAIR, parts.hairColor, "brown");
  const cloth = tone(CLOTH, parts.outfitColor, "navy");
  const light = lightOf(parts.outfitColor, cloth);
  const highlight = HAIR_HIGHLIGHT[parts.hairColor] ?? "rgba(255,255,255,0.35)";
  const girl = parts.gender !== "boy";
  const clothGradId = `${uid}-clothgrad`;

  return (
    <svg
      viewBox="0 0 120 170"
      className={className}
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : (label ?? "내 아바타")}
      focusable="false"
    >
      <defs>
        <radialGradient id={`${uid}-face`} cx="36%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="62%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        {girl ? (
          <radialGradient id={`${uid}-blush`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={BLUSH} stopOpacity="0.55" />
            <stop offset="100%" stopColor={BLUSH} stopOpacity="0" />
          </radialGradient>
        ) : null}
        <linearGradient id={clothGradId} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={light} />
          <stop offset="100%" stopColor={cloth.base} />
        </linearGradient>
      </defs>

      {/* 바닥 그림자 */}
      <ellipse cx="60" cy="156.5" rx="23" ry="4.4" fill="rgba(84, 72, 122, 0.16)" />
      <ellipse cx="60" cy="156.5" rx="14" ry="2.6" fill="rgba(84, 72, 122, 0.1)" />

      {parts.back !== "none" ? <BackWings id={parts.back} /> : null}
      <g transform={HEAD_TRANSFORM}>
        <HairBack style={parts.hair} hair={hair} highlight={highlight} girl={girl} />
      </g>
      <Legs skin={skin} outfit={outfitArt(parts.outfit)} boy={!girl} />
      <Outfit outfit={outfitArt(parts.outfit)} cloth={cloth} boy={!girl} light={light} />
      <Arms skin={skin} outfit={parts.outfit} cloth={cloth} light={light} boy={!girl} />

      {/* 목 */} 
      <path
        d={`M55.4 70.4 C55.4 76 54.6 81 54 84.2 L66 84.2 C65.4 81 64.6 76 64.6 70.4 Z`}
        fill={skin.base}
        stroke={skin.line}
        strokeWidth="0.8"
        strokeOpacity="0.45"
      />
      {/* 턱 그늘 — 목이 길어 보이지 않게 */}
      <path d="M54.8 71 C57.6 75.6 62.4 75.6 65.2 71 L65.2 74.4 C62.4 78 57.6 78 54.8 74.4 Z" fill={skin.shade} opacity="0.8" />
      {/* 어깨선 */}
      <path d={`M47 ${BODY.shoulderY - 1.6} C53 83.4 67 83.4 73 ${BODY.shoulderY - 1.6}`} stroke={skin.shade} strokeWidth="2.2" fill="none" opacity="0.5" />

      <g transform={HEAD_TRANSFORM}>
      {/* 얼굴 — 둥근 볼과 가는 턱 */}
      <path
        d="M60 21.6 C74.6 21.6 84 32.4 84 49 C84 60.4 78.6 71.2 69.6 75 C63.4 77.4 56.6 77.4 50.4 75 C41.4 71.2 36 60.4 36 49 C36 32.4 45.4 21.6 60 21.6 Z"
        fill={skin.base}
        stroke={skin.line}
        strokeWidth="0.9"
        strokeOpacity="0.45"
      />
      <path
        d="M60 21.6 C74.6 21.6 84 32.4 84 49 C84 60.4 78.6 71.2 69.6 75 C63.4 77.4 56.6 77.4 50.4 75 C41.4 71.2 36 60.4 36 49 C36 32.4 45.4 21.6 60 21.6 Z"
        fill={`url(#${uid}-face)`}
      />
      {/* 오른쪽 볼 그늘 + 턱 그늘 */}
      <path d="M75 38 C80 44 80.6 54 76.6 62 C74 68 69 73 63 75.6 C68.4 76.2 74.4 74 78 69.4 C82 63.6 82.2 51 78 42 Z" fill={skin.shade} opacity="0.45" />
      <path d="M52 72.6 C56 76 64 76 68 72.6 C64 75 56 75 52 72.6 Z" fill={skin.shade} opacity="0.3" />
      {/* 귀 */}
      <path d="M36.4 48.6 C33.4 47.4 31.6 50 32.2 53.6 C32.8 57.4 35.4 59.4 37.6 58.4 Z" fill={skin.base} stroke={skin.line} strokeWidth="0.7" strokeOpacity="0.45" />
      <path d="M83.6 48.6 C86.6 47.4 88.4 50 87.8 53.6 C87.2 57.4 84.6 59.4 82.4 58.4 Z" fill={skin.base} stroke={skin.line} strokeWidth="0.7" strokeOpacity="0.45" />
      <path d="M35 51.4 C34 52 34 54 35 55" stroke={skin.line} strokeWidth="0.8" fill="none" opacity="0.55" strokeLinecap="round" />
      <path d="M85 51.4 C86 52 86 54 85 55" stroke={skin.line} strokeWidth="0.8" fill="none" opacity="0.55" strokeLinecap="round" />

      {/* 볼터치 — 여자만 */}
      {girl ? (
        <g>
          <ellipse cx="43" cy="60.6" rx="6" ry="3.6" fill={`url(#${uid}-blush)`} />
          <ellipse cx="77" cy="60.6" rx="6" ry="3.6" fill={`url(#${uid}-blush)`} />
          <g stroke={BLUSH} strokeWidth="0.7" opacity="0.55" strokeLinecap="round">
            <path d="M40.6 59.4 L43.4 61.4" />
            <path d="M42.8 58.6 L45.6 60.6" />
            <path d="M76 59.4 L78.8 61.4" />
            <path d="M74 58.6 L76.6 60.6" />
          </g>
        </g>
      ) : null}

      {/* 앞머리 그늘 — 이마에 살짝 드리우는 그림자 */}
      <path d="M42 34.4 C48 30.6 72 30.6 78 34.4 C72 38.6 48 38.6 42 34.4 Z" fill={skin.shade} opacity="0.22" />
      <Eyes style={parts.eyes} girl={girl} uid={uid} />
      <Brows girl={girl} />
      {/* 코 — 작은 그늘과 빛 */}
      <path d="M59.2 58.2 C59.6 59.4 60.6 60 61.4 59.6" stroke={skin.line} strokeWidth="0.9" fill="none" strokeLinecap="round" opacity="0.75" />
      <circle cx="59.4" cy="57.4" r="0.7" fill="#ffffff" opacity="0.5" />
      <Mouth style={parts.mouth} />
      </g>

      <g transform={HEAD_TRANSFORM}>
        <HairFront style={parts.hair} hair={hair} highlight={highlight} />
        <HeadAccessory id={parts.accessory} />
      </g>
      <HandItem id={parts.hand} />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * 8. 앞머리 — 얼굴을 감싸는 가닥
 * ------------------------------------------------------------------ */

function HairFront({ style, hair, highlight }: { style: string; hair: Tone; highlight: string }) {
  const sheen = (d: string, width = 2.2, opacity = 0.6) => (
    <path d={d} stroke={highlight} strokeWidth={width} fill="none" strokeLinecap="round" opacity={opacity} />
  );
  const deep = hair.shade;
  const edge = { stroke: hair.line, strokeWidth: 0.8, strokeOpacity: 0.16 };

  if (style === "short") {
    return (
      <g>
        <path
          d="M34.6 50 C34.6 28 45.4 17.4 60 17.4 C74.6 17.4 85.4 28 85.4 50 C82 38 76 31.6 68 29.6 C60 27.6 50 29.6 43 34.6 C39 37.6 36.2 43 34.6 50 Z"
          fill={hair.base}
          {...edge}
        />
        <path
          d="M60 19.4 C51 19.4 44 24 41 32 C48 28 55 27 61 28 C58 32 54 35 50 38 C58 38 66 34 72 29 C76 26 80 25 84.4 24 C78 20 70 19.4 60 19.4 Z"
          fill={deep}
        />
        {/* 끝이 가는 잔머리 */}
        <path d="M47 31 C46 35 46 38 47.6 41 C49 38 49.6 34 49 31 Z" fill={hair.base} />
        <path d="M56 28.6 C55 32.6 55.2 36 56.6 38.6 C58 35.6 58.4 32 57.8 29 Z" fill={hair.base} />
        <path d="M66 27.6 C65.4 31.6 66 35 67.6 37.4 C68.6 34.4 68.8 31 68.2 28 Z" fill={hair.base} />
        <path d="M36 44 C34.6 51 35.2 57.4 38 61.6 C37 53.6 37.6 47 40.6 41 Z" fill={deep} />
        <path d="M84 44 C85.4 51 84.8 57.4 82 61.6 C83 53.6 82.4 47 79.4 41 Z" fill={deep} />
        {sheen("M46 25 C52 20.6 60 19.6 66 21.6", 2.4, 0.75)}
        {sheen("M40 40 C42 48 42 54 40.6 58", 1.6, 0.4)}
      </g>
    );
  }

  if (style === "dandy") {
    return (
      <g>
        <path
          d="M34 49 C34 26.6 45.6 16.6 60 16.6 C74.4 16.6 86 26.6 86 49 C83 35.6 77 28.4 67 26.6 C59 25.6 49.6 27.6 43.6 32.6 C38.8 36.6 35.6 43 34 49 Z"
          fill={hair.base}
          {...edge}
        />
        <path
          d="M64 18.4 C54 18.4 46 23 43 31 C52 27 62 27 72 30 C78 32 82 35 85 40 C86 32 80 24 72 20 C70 19 67 18.4 64 18.4 Z"
          fill={deep}
        />
        <path d="M44 37 C42 45 42 53 44 59 C42 51.6 44 44.6 48 38.6 Z" fill={hair.base} />
        <path d="M80 35.6 C83 44.6 83 53.6 80 60.6 C82 52.6 80 43.6 76 37.6 Z" fill={hair.base} />
        <path d="M38.4 42 C37 49 38 55 41 60 C39 52 40 46 44 40 Z" fill={deep} />
        {sheen("M52 23.6 C59 20.6 67 20.6 73 23.6", 2.4, 0.8)}
        <path d="M60.4 23.6 C58.4 28 57.4 32 57.4 36" stroke={hair.line} strokeWidth="1.1" fill="none" opacity="0.55" strokeLinecap="round" />
      </g>
    );
  }

  if (style === "swept") {
    return (
      <g>
        <path
          d="M34 49.6 C34 27 45.6 16.6 60 16.6 C74.4 16.6 86 27 86 49.6 C83 36.6 76.6 29.6 66 27.6 C58 26.4 50 28.6 44 32.6 C40 36 36.4 42.6 34 49.6 Z"
          fill={hair.base}
          {...edge}
        />
        <path
          d="M62 18 C54 19 47 24 44 32 C52 28 61 27 70 29 C76 30 81 33 85 38 C85 32 81 26 74 22 C70 20 66 18 62 18 Z"
          fill={deep}
        />
        <path d="M42 40 C40 47 40 55 43 62 C41 54 43 46 48 40 Z" fill={hair.base} />
        <path d="M80 38 C83 46 83 55 80 63 C82 55 80 46 76 39 Z" fill={hair.base} />
        {sheen("M50 23.4 C57 19.6 65 19.6 71 22.6", 2.6, 0.8)}
        {sheen("M78 34 C80 42 80 50 78 56", 1.5, 0.35)}
      </g>
    );
  }

  if (style === "wolf") {
    return (
      <g>
        <path
          d="M34 49.6 C34 26.6 45.6 16.6 60 16.6 C74.4 16.6 86 26.6 86 49.6 C83 36 76.6 29 66 27 C56 25.6 46 28.6 40 34.6 C36.6 38.4 35 43.6 34 49.6 Z"
          fill={hair.base}
          {...edge}
        />
        <path d="M38 39.6 C40 52 42 62 47 70 C43 62 42 50 44.6 39.6 Z" fill={deep} />
        <path d="M82 39.6 C80 52 78 62 73 70 C77 62 78 50 75.4 39.6 Z" fill={deep} />
        <path d="M47.6 25.6 C47 31 48.4 36.6 51 40 C52 34.6 51.4 28.6 50.4 25.6 Z" fill={hair.base} />
        <path d="M58 24.6 C57 30.6 58.4 36.6 61.4 40 C62 34.6 61.4 28.6 60.6 25 Z" fill={deep} />
        <path d="M68 25.6 C67.4 31 68.6 36 71 39 C71.6 33.6 71 28.6 70.4 25.6 Z" fill={hair.base} />
        <path d="M34.6 45.6 C33.6 53.6 34.6 61.6 37.6 68 C36.6 58 37.6 50 40.6 44.6 Z" fill={deep} />
        <path d="M85.4 45.6 C86.4 53.6 85.4 61.6 82.4 68 C83.4 58 82.4 50 79.4 44.6 Z" fill={deep} />
        {sheen("M47 24.6 C55 20.6 63 20.6 70 23.6", 2.2, 0.7)}
      </g>
    );
  }

  if (style === "twin") {
    return (
      <g>
        <path
          d="M34.6 50 C34.6 27 46 17 60 17 C74 17 85.4 27 85.4 50 C82 38 74 31.6 60 31.6 C46 31.6 38 38 34.6 50 Z"
          fill={hair.base}
          {...edge}
        />
        <path d="M42 40 C46 33 52 30 60 30 C68 30 74 33 78 40 C74 35 68 33 60 33 C52 33 46 35 42 40 Z" fill={deep} />
        {/* 시스루 뱅 — 끝이 가는 가닥들 */}
        <path d="M48 29.6 C47.4 34 48.6 38.6 51.4 42 C52.2 37.6 51.6 32.6 50.6 29.6 Z" fill={deep} opacity="0.9" />
        <path d="M56.6 29 C56 34 57 39 60 42.6 C61.4 38 61 32.6 60.2 29 Z" fill={deep} opacity="0.9" />
        <path d="M66 29.6 C66 34 67 38.4 69.6 41.6 C70.4 37 69.6 32.6 68.6 29.6 Z" fill={deep} opacity="0.9" />
        {sheen("M42 34 C48 27.6 56 25.6 62.6 26.6", 2.6, 0.75)}
        {sheen("M72 30 C76 34 78 38.6 79 44", 1.7, 0.4)}
        {/* 얼굴을 감싸는 옆머리 */}
        <path d={`M34.6 48 C33 56 32.6 62 33 68 C35.6 62 36.4 54 36.6 48 Z`} fill={hair.base} />
        <path d={`M85.4 48 C87 56 87.4 62 87 68 C84.4 62 83.6 54 83.4 48 Z`} fill={hair.base} />
      </g>
    );
  }

  if (style === "pony" || style === "bob" || style === "bobcurl" || style === "braid") {
    const tip = style === "pony" ? 42.6 : 41.6;
    return (
      <g>
        <path
          d={`M34.6 50 C34.6 26.6 46 17 60 17 C74 17 85.4 26.6 85.4 50 C82.4 38 74 ${tip - 11} 60 ${tip - 11} C46 ${tip - 11} 37.6 38 34.6 50 Z`}
          fill={hair.base}
          {...edge}
        />
        <path
          d={`M36.6 47.6 C40.6 35.6 48.6 ${tip - 13} 60 ${tip - 11} C71.4 ${tip - 13} 79.4 35.6 83.4 47.6 C79.4 39.6 71.4 ${tip - 9.4} 60 ${tip - 9.4} C48.6 ${tip - 9.4} 40.6 39.6 36.6 47.6 Z`}
          fill={deep}
          opacity="0.85"
        />
        {/* 앞머리 끝 — 가늘게 흩어지는 결 */}
        <path d={`M45.6 ${tip - 15} C46.6 ${tip - 7} 48 ${tip - 2.4} 51 ${tip + 1.4} C48.4 ${tip + 2} 44.6 ${tip - 4} 43.6 ${tip - 13} Z`} fill={hair.base} />
        <path d={`M74.4 ${tip - 15} C73.4 ${tip - 7} 72 ${tip - 2.4} 69 ${tip + 1.4} C71.6 ${tip + 2} 75.4 ${tip - 4} 76.4 ${tip - 13} Z`} fill={hair.base} />
        <path d={`M56 ${tip - 12} C55.6 ${tip - 7} 56.4 ${tip - 3} 58 ${tip} C58.6 ${tip - 4} 58.4 ${tip - 8} 57.8 ${tip - 12} Z`} fill={deep} opacity="0.8" />
        <path d={`M65 ${tip - 12} C65.4 ${tip - 7} 64.6 ${tip - 3} 63 ${tip} C62.4 ${tip - 4} 62.6 ${tip - 8} 63.2 ${tip - 12} Z`} fill={deep} opacity="0.8" />
        {sheen("M43.6 31 C50 25 57.6 23.4 64.6 25", 2.6, 0.75)}
        {sheen("M40 40 C41 46 40.4 51 38.6 55", 1.6, 0.4)}
        {/* 옆머리 — 볼을 감싸고 턱 아래에서 끝 */}
        <path d="M34.6 47.6 C32.6 56 32.6 64 33.6 70 C36.4 64 37 55 37 47.6 Z" fill={hair.base} />
        <path d="M85.4 47.6 C87.4 56 87.4 64 86.4 70 C83.6 64 83 55 83 47.6 Z" fill={hair.base} />
      </g>
    );
  }

  // long · wave — 이마를 살짝 덮는 부드러운 옆머리 뱅
  return (
    <g>
      {/* 두상 덮개 — 정수리에서 갈라져 내려오는 결 */}
      <path
        d="M34.6 50 C34.6 26.6 46 17 60 17 C74 17 85.4 26.6 85.4 50 C82 38 75 31.4 66 29.8 C60 28.8 51 29.6 45 33 C40 36 36.6 42 34.6 50 Z"
        fill={hair.base}
        {...edge}
      />
      {/* 왼쪽 뱅 — 관자놀이에서 뾰족하게 끝 */}
      <path d="M56.6 20.4 C49.6 24.6 45 31 43.4 38.8 C42.6 42.6 42.8 45.6 44 47.6 C45 43.4 46.6 39.4 48.8 35.8 C51 32 53.6 26 56.6 20.4 Z" fill={hair.base} />
      <path d="M47.4 33.6 C45.4 38 44.2 41.6 44 45 C42.8 41.2 44.4 36.6 47 33.2 Z" fill={deep} opacity={0.55} />
      {/* 오른쪽 뱅 — 조금 짧게 */}
      <path d="M64.6 20 C70.4 24.4 74.4 30.4 76.2 37.4 C76.8 40.4 76.6 43 75.6 44.8 C74.8 41 73.4 37.4 71.6 34.2 C69.6 30.8 67.2 25.4 64.6 20 Z" fill={hair.base} />
      <path d="M74 33.6 C75.8 37 76.6 40 76.6 42.8 C77.8 39.4 76.4 35.4 74.2 32.6 Z" fill={deep} opacity={0.45} />
      {sheen("M46.6 29.4 C51 25.6 55.6 24 59.6 24.2", 1.8, 0.42)}
      {sheen("M72.4 30.4 C74.8 34 76.2 38 76.6 41.6", 1.2, 0.26)}
      {/* 어깨 앞으로 흐르는 한 가닥 — 옷 위에 얹혀 입체감을 줍니다 */}
      <path d="M35.6 60 C33.8 76 34.6 92 38.4 104 C40.6 98 41.6 90 41.6 80 L41.4 62 Z" fill={hair.base} />
      <path d="M37.4 66 C36.4 80 37 92 39.6 101 " stroke={deep} strokeWidth="1.6" fill="none" opacity="0.55" strokeLinecap="round" />
      {sheen("M38.6 68 C37.8 82 38.6 94 41 102", 1.5, 0.4)}
      <path d="M84.4 60 C86.2 74 85.6 86 82.6 96 C80.6 90 79.8 84 79.8 76 L80 62 Z" fill={hair.base} opacity="0.95" />
      {sheen("M82.8 68 C83.4 80 82.8 90 80.8 96", 1.3, 0.3)}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 9. 카드 배경 장식 — 별빛 · 벚꽃 · 하트 · 오로라
 * ------------------------------------------------------------------ */

export function AvatarBackdrop({ background, className }: { background: string; className?: string }) {
  if (background === "starlight") {
    return (
      <svg viewBox="0 0 120 170" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
        <circle cx="97" cy="22" r="10" fill="#fff6d8" opacity="0.95" />
        <circle cx="92.6" cy="19" r="9.4" fill="#3c4380" />
        {[
          [16, 18, 4.6],
          [34, 9, 3.1],
          [58, 20, 3.8],
          [76, 42, 2.9],
          [22, 52, 3.4],
          [104, 62, 4.1],
          [12, 84, 2.9],
          [44, 68, 2.6],
          [88, 96, 3.6],
          [30, 112, 3.1],
          [66, 124, 2.9],
          [104, 134, 3.8],
          [18, 148, 3.4],
          [78, 158, 2.9],
        ].map(([x, y, size], index) => (
          <StarSparkle key={index} x={x} y={y} size={size} fill="#fff8e0" />
        ))}
      </svg>
    );
  }
  if (background === "cherry") {
    return (
      <svg viewBox="0 0 120 170" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
        {[
          [14, 16, 22],
          [46, 8, -18],
          [92, 20, 40],
          [108, 52, -25],
          [18, 62, 15],
          [70, 70, -40],
          [36, 96, 30],
          [100, 108, -15],
          [14, 126, 22],
          [64, 138, -30],
          [96, 158, 12],
          [40, 160, -12],
        ].map(([x, y, rotate], index) => (
          <g key={index} transform={`translate(${x} ${y}) rotate(${rotate})`} opacity="0.9">
            <ellipse cx="0" cy="0" rx="4.8" ry="3.4" fill="#ffc2d8" />
            <ellipse cx="-2" cy="-0.8" rx="2.2" ry="1.6" fill="#ffe6ef" />
            <path d="M0 3 Q1.8 5.4 0.6 7.2" stroke="#ffb0c9" strokeWidth="0.8" fill="none" />
          </g>
        ))}
      </svg>
    );
  }
  if (background === "heart") {
    return (
      <svg viewBox="0 0 120 170" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
        {[
          [16, 20, 1.2],
          [92, 14, 0.9],
          [40, 36, 0.7],
          [104, 70, 1.1],
          [14, 88, 0.8],
          [72, 96, 0.75],
          [36, 118, 1],
          [98, 134, 0.9],
          [24, 152, 0.8],
          [64, 160, 0.7],
        ].map(([x, y, scale], index) => (
          <path
            key={index}
            d="M0 3 C-4 -1 -8 2 -4 5 L0 8.4 L4 5 C8 2 4 -1 0 3 Z"
            transform={`translate(${x} ${y}) scale(${scale * 2.4})`}
            fill="#ff9fbc"
            opacity="0.8"
          />
        ))}
      </svg>
    );
  }
  if (background === "aurora") {
    return (
      <svg viewBox="0 0 120 170" preserveAspectRatio="none" className={className} aria-hidden="true" focusable="false">
        <path d="M-10 40 C20 12 44 62 74 30 C96 8 116 34 130 20 L130 0 L-10 0 Z" fill="#bfe9ff" opacity="0.55" />
        <path d="M-10 56 C24 30 48 78 78 46 C100 24 118 48 130 36 L130 8 C116 22 96 -6 74 16 C44 48 20 -2 -10 26 Z" fill="#d8c8ff" opacity="0.45" />
        <path d="M-10 82 C26 56 50 96 80 68 C102 48 118 70 130 60 L130 40 C118 50 100 28 78 50 C48 78 24 38 -10 62 Z" fill="#c4f6e4" opacity="0.42" />
        <g fill="#ffffff" opacity="0.95">
          <StarSparkle x={22} y={104} size={3.2} fill="#ffffff" />
          <StarSparkle x={96} y={120} size={2.6} fill="#ffffff" />
          <StarSparkle x={58} y={134} size={2.2} fill="#ffffff" />
          <StarSparkle x={34} y={154} size={2.4} fill="#ffffff" />
        </g>
      </svg>
    );
  }
  return null;
}

export default TaerinAvatarArt;

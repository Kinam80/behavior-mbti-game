/**
 * 🛋️ 마이홈 가구 그림 — 이모지·흰 카드 대신 방 안에 놓이는 **진짜 그림(SVG)**.
 *
 * - 가구마다 차지하는 칸(`w`×`h`)에 맞춰 칸을 가득 채웁니다(preserveAspectRatio="none" 은
 *   쓰지 않고 viewBox 비율을 그대로 지킵니다).
 * - 아래쪽에 옅은 그림자, 위쪽에 빛을 넣어 방바닥에 놓인 느낌을 냅니다.
 * - `aria-hidden` — 이름은 감싸는 버튼이 읽어 줍니다.
 */

import type { ReactElement } from "react";
import { FURNITURE_3D } from "../lib/taerinHome3DData";

export type FurnitureKind =
  | "bed"
  | "desk"
  | "chair"
  | "table"
  | "tv"
  | "jukebox"
  | "lamp"
  | "shelf"
  | "frame"
  | "board"
  | "canvas"
  | "cap"
  | "cushion"
  | "clock"
  | "arcade"
  | "balloons"
  | "paints"
  | "rug"
  | "sofa"
  | "fishtank"
  | "fridge"
  | "plant"
  | "partition"
  | "trophy";

const KINDS: Record<string, FurnitureKind> = {
  "bed-basic": "bed",
  "desk-basic": "desk",
  "chair-basic": "chair",
  "table-basic": "table",
  "tv-basic": "tv",
  "jukebox-basic": "jukebox",
  "school-cap": "cap",
  "school-bookshelf": "shelf",
  "school-blackboard": "frame",
  "study-lamp": "lamp",
  "study-cushion": "cushion",
  "study-clock": "clock",
  "lounge-arcade": "arcade",
  "lounge-balloons": "balloons",
  "lounge-table": "table",
  "color-paints": "paints",
  "color-canvas": "frame",
  "color-rug": "rug",
  "home-sofa": "sofa",
  "home-fishtank": "fishtank",
  "home-fridge": "fridge",
  "home-plant": "plant",
  "home-partition": "partition",
  "home-trophy": "trophy",
};

export function furnitureKind(itemId: string): FurnitureKind {
  /* 🐞 v3.9.3 — 2026-12-14 형님 제보(사진 `6772`): `별빛 소파`·`게임 콘솔` 이 **둘 다 분홍 쿠션**
     그림으로 보였습니다. 원인은 여기 손으로 적은 목록에 공방 가구(`craft-*`)가 없어
     모두 `cushion` 으로 떨어진 것입니다.
     이제 **3D 가구 표(`FURNITURE_3D`)의 종류**를 먼저 읽습니다 — 가구를 새로 추가하면
     그 표에만 넣어도 그림이 맞게 따라오고, 목록에 빠져 엉뚱한 그림이 나올 수 없습니다. */
  const fromData = FURNITURE_3D[itemId]?.kind as FurnitureKind | undefined;
  if (fromData) return fromData;
  return KINDS[itemId] ?? "cushion";
}

/** 가구마다 그림 비율(가로:세로) — 칸 비율과 크게 어긋나면 가운데 맞춰 줄여 그립니다. */
const VIEW: Record<FurnitureKind, string> = {
  bed: "0 0 100 58",
  desk: "0 0 62 42",
  chair: "0 0 30 34",
  table: "0 0 62 40",
  tv: "0 0 62 34",
  jukebox: "0 0 42 58",
  lamp: "0 0 24 46",
  shelf: "0 0 58 56",
  frame: "0 0 42 36",
  board: "0 0 42 36",
  canvas: "0 0 40 46",
  cap: "0 0 26 22",
  cushion: "0 0 40 26",
  clock: "0 0 24 46",
  arcade: "0 0 40 46",
  balloons: "0 0 26 42",
  paints: "0 0 40 26",
  rug: "0 0 100 40",
  sofa: "0 0 62 40",
  fishtank: "0 0 62 46",
  fridge: "0 0 40 56",
  plant: "0 0 26 46",
  partition: "0 0 26 56",
  trophy: "0 0 24 44",
};

const SHADOW = <ellipse cx="50" cy="96" rx="46" ry="4" fill="rgba(86, 60, 30, 0.16)" />;

function Bed() {
  return (
    <g>
      {SHADOW}
      {/* 머리판 */}
      <rect x="2" y="8" width="12" height="46" rx="5" fill="#9a6a45" />
      <rect x="4" y="10" width="7" height="42" rx="3" fill="#b9825a" />
      {/* 침대 다리 */}
      <rect x="10" y="50" width="5" height="9" rx="2" fill="#8a5c3b" />
      <rect x="86" y="50" width="5" height="9" rx="2" fill="#8a5c3b" />
      {/* 매트리스 */}
      <rect x="9" y="26" width="84" height="26" rx="7" fill="#fdf3e2" />
      <rect x="9" y="42" width="84" height="10" rx="5" fill="#f0e0c8" />
      {/* 이불 */}
      <path d="M42 26h45a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H42z" fill="#8fc8e6" />
      <path d="M42 26h45a6 6 0 0 1 6 6v4H42z" fill="#a8d8ef" />
      <path d="M50 28v22M62 28v22M74 28v22" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" />
      {/* 베개 */}
      <rect x="14" y="28" width="24" height="15" rx="7" fill="#ffffff" />
      <rect x="18" y="31" width="16" height="8" rx="4" fill="#eef3fb" />
      {/* 나무 테두리 */}
      <rect x="9" y="48" width="84" height="7" rx="3" fill="#a9754c" />
      <rect x="9" y="48" width="84" height="2.4" rx="1.2" fill="#c08a5d" />
    </g>
  );
}

function Desk() {
  return (
    <g>
      {SHADOW}
      <rect x="4" y="30" width="4" height="12" rx="1.6" fill="#8a5c3b" />
      <rect x="54" y="30" width="4" height="12" rx="1.6" fill="#8a5c3b" />
      <rect x="2" y="16" width="58" height="9" rx="3" fill="#b9825a" />
      <rect x="2" y="16" width="58" height="3" rx="1.5" fill="#d49d6f" />
      <rect x="8" y="25" width="20" height="13" rx="2.5" fill="#a9754c" />
      <rect x="10" y="27" width="16" height="3.4" rx="1.7" fill="#8a5c3b" />
      <rect x="10" y="32" width="16" height="3.4" rx="1.7" fill="#8a5c3b" />
      {/* 책 한 권과 연필 */}
      <rect x="34" y="8" width="16" height="8" rx="1.6" fill="#7fb7e8" />
      <rect x="34" y="8" width="3" height="8" rx="1.2" fill="#5f97c9" />
      <rect x="52" y="10" width="2.4" height="6" rx="1.2" fill="#f0a04b" />
    </g>
  );
}

function Chair() {
  return (
    <g>
      <ellipse cx="15" cy="31" rx="11" ry="2.6" fill="rgba(86, 60, 30, 0.16)" />
      <rect x="6" y="3" width="18" height="5" rx="2.4" fill="#c08a5d" />
      <rect x="6" y="15" width="18" height="5" rx="2.2" fill="#c08a5d" />
      <rect x="6" y="8" width="3" height="8" rx="1.4" fill="#a9754c" />
      <rect x="21" y="8" width="3" height="8" rx="1.4" fill="#a9754c" />
      {/* 앉는 판 */}
      <rect x="4" y="17" width="22" height="6" rx="3" fill="#e9c39a" />
      <rect x="4" y="17" width="22" height="2.2" rx="1.1" fill="#f6ddbd" />
      <rect x="6" y="22" width="3" height="8" rx="1.4" fill="#a9754c" />
      <rect x="21" y="22" width="3" height="8" rx="1.4" fill="#a9754c" />
    </g>
  );
}

function Table({ color = "#b9825a" }: { color?: string }) {
  return (
    <g>
      {SHADOW}
      {/* 상판 */}
      <ellipse cx="50" cy="30" rx="46" ry="9" fill="#8a5c3b" opacity="0.35" transform="translate(1 1)" />
      <rect x="4" y="16" width="54" height="10" rx="5" fill={color} />
      <rect x="4" y="16" width="54" height="4" rx="2" fill="rgba(255,255,255,0.35)" />
      {/* 다리 */}
      <rect x="10" y="25" width="5" height="15" rx="2" fill="#a9754c" />
      <rect x="47" y="25" width="5" height="15" rx="2" fill="#a9754c" />
      {/* 식기 */}
      <ellipse cx="31" cy="15" rx="9" ry="4" fill="#ffffff" />
      <ellipse cx="31" cy="14" rx="6" ry="2.6" fill="#ffe1b8" />
      <rect x="44" y="8" width="5" height="8" rx="1.6" fill="#8fc8e6" />
    </g>
  );
}

function Tv() {
  return (
    <g>
      <ellipse cx="31" cy="31" rx="26" ry="3" fill="rgba(86, 60, 30, 0.18)" />
      {/* 다리 */}
      <rect x="14" y="24" width="3" height="7" rx="1.4" fill="#6b6f7a" />
      <rect x="45" y="24" width="3" height="7" rx="1.4" fill="#6b6f7a" />
      {/* 몸통 */}
      <rect x="3" y="3" width="56" height="22" rx="5" fill="#4f5666" />
      <rect x="3" y="3" width="56" height="8" rx="4" fill="#6a7284" />
      {/* 화면 */}
      <rect x="7" y="6" width="38" height="16" rx="3.4" fill="#8fc8e6" />
      <path d="M7 18c8-6 16 2 24-4 4-3 9-2 14 0v8.4a3.4 3.4 0 0 1-3.4 3.4H10.4A3.4 3.4 0 0 1 7 20.4z" fill="#6fa8cf" opacity="0.7" />
      <circle cx="16" cy="11" r="2.6" fill="rgba(255,255,255,0.75)" />
      {/* 다이얼 */}
      <circle cx="50.5" cy="11" r="2.2" fill="#d8dde8" />
      <circle cx="50.5" cy="18" r="2.2" fill="#d8dde8" />
      {/* 안테나 */}
      <path d="M24 4 19 1M40 4 45 1" stroke="#8b93a3" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </g>
  );
}

function Jukebox() {
  return (
    <g>
      <ellipse cx="21" cy="54" rx="18" ry="3" fill="rgba(86, 60, 30, 0.18)" />
      <path d="M4 54V22a17 17 0 0 1 34 0v32z" fill="#b8552f" />
      <path d="M4 54V22a17 17 0 0 1 17-17V54z" fill="#cf6a3d" />
      <path d="M5 24a16 16 0 0 1 32 0v4H5z" fill="#ffd67a" />
      {/* 유리 창 */}
      <path d="M9 26a12 12 0 0 1 24 0v14H9z" fill="#fff3cf" />
      <path d="M12 30h18M12 35h18M12 40h12" stroke="#e0a94a" strokeWidth="1.6" strokeLinecap="round" />
      {/* 스피커 */}
      <rect x="9" y="42" width="24" height="9" rx="3" fill="#7d3a20" />
      <path d="M12 45h18M12 48h18" stroke="#c07a55" strokeWidth="1.2" />
      {/* 크롬 장식 */}
      <rect x="3" y="52" width="36" height="4" rx="2" fill="#d8dde8" />
      <circle cx="21" cy="9" r="2.4" fill="#fff6dd" />
    </g>
  );
}

function Lamp() {
  return (
    <g>
      <ellipse cx="12" cy="43" rx="9" ry="2.4" fill="rgba(86, 60, 30, 0.16)" />
      <rect x="10.5" y="14" width="3" height="28" rx="1.5" fill="#8b93a3" />
      <ellipse cx="12" cy="42" rx="7" ry="2.6" fill="#6b7280" />
      <path d="M3 14 12 3l9 11z" fill="#ffd67a" />
      <path d="M3 14 12 3v11z" fill="#ffe9ae" />
      <path d="M5 14h14" stroke="#e0a94a" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="17" r="4.5" fill="rgba(255, 214, 122, 0.45)" />
    </g>
  );
}

function Shelf() {
  return (
    <g>
      {SHADOW}
      <rect x="4" y="4" width="50" height="50" rx="4" fill="#a9754c" />
      <rect x="7" y="7" width="44" height="44" rx="2.5" fill="#8a5c3b" />
      <rect x="7" y="21" width="44" height="3.4" fill="#a9754c" />
      <rect x="7" y="36" width="44" height="3.4" fill="#a9754c" />
      {/* 책 */}
      <rect x="10" y="10" width="6" height="11" rx="1.2" fill="#e2756b" />
      <rect x="17" y="12" width="5" height="9" rx="1.2" fill="#7fb7e8" />
      <rect x="23" y="9" width="6" height="12" rx="1.2" fill="#8fc98f" />
      <rect x="30" y="13" width="5" height="8" rx="1.2" fill="#ffd67a" />
      <rect x="36" y="10" width="6" height="11" rx="1.2" fill="#c9a3e0" />
      <rect x="11" y="26" width="7" height="10" rx="1.2" fill="#7fb7e8" />
      <rect x="19" y="28" width="6" height="8" rx="1.2" fill="#e2756b" />
      <rect x="26" y="25" width="6" height="11" rx="1.2" fill="#ffd67a" />
      <rect x="34" y="27" width="7" height="9" rx="1.2" fill="#8fc98f" />
      {/* 화분 */}
      <path d="M11 47h9l-1.4-7h-6.2z" fill="#d98b5f" />
      <path d="M15.5 40c-3-3-4-6-4-6 3 0 5 2 4 6zm0 0c3-3 5-5 5-5-1-3-4-3-5 5z" fill="#7fbf7a" />
    </g>
  );
}

function Frame() {
  return (
    <g>
      <ellipse cx="21" cy="34" rx="15" ry="2.6" fill="rgba(86, 60, 30, 0.16)" />
      <path d="M8 33 18 6M34 33 24 6" stroke="#a9754c" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="5" y="4" width="32" height="24" rx="3" fill="#8a5c3b" />
      <rect x="8" y="7" width="26" height="18" rx="2" fill="#fdf6e6" />
      <path d="M9 22 17 13l6 5 4-3 4 7z" fill="#8fc8e6" />
      <circle cx="27" cy="12" r="2.6" fill="#ffd67a" />
      <path d="M4 28h34" stroke="#c08a5d" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  );
}

function Board() {
  return (
    <g>
      <ellipse cx="21" cy="34" rx="18" ry="2.6" fill="rgba(86, 60, 30, 0.16)" />
      {/* 나무 틀 — 교실 칠판 */}
      <rect x="3" y="4" width="36" height="27" rx="3" fill="#a9754c" />
      <rect x="5.5" y="6.5" width="31" height="22" rx="2" fill="#3f5f4c" />
      {/* 분필 글씨·밑줄 */}
      <path d="M9 12h14M9 17h20M9 22h11" stroke="#eaf5ea" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
      <path d="M28 12h4" stroke="#ffd67a" strokeWidth="1.8" strokeLinecap="round" />
      {/* 분필 받침 */}
      <rect x="5" y="29" width="32" height="3" rx="1.5" fill="#8a5c3b" />
      <rect x="24" y="28" width="5" height="2" rx="1" fill="#fdf6e6" />
    </g>
  );
}

function Canvas() {
  return (
    <g>
      <ellipse cx="20" cy="43" rx="13" ry="2.4" fill="rgba(86, 60, 30, 0.16)" />
      {/* 이젤 다리 */}
      <path d="M8 42 17 8M32 42 23 8" stroke="#a9754c" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 16v26" stroke="#c08a5d" strokeWidth="2" strokeLinecap="round" />
      {/* 그림판 */}
      <rect x="5" y="5" width="30" height="25" rx="2" fill="#fdf6e6" stroke="#c08a5d" strokeWidth="1.6" />
      {/* 그림 — 무지개·해 */}
      <path d="M9 25c2-7 7-10 11-10s9 3 11 10" fill="none" stroke="#e8798f" strokeWidth="2" />
      <path d="M11 25c2-5 5-7 9-7s7 2 9 7" fill="none" stroke="#ffb86b" strokeWidth="2" />
      <circle cx="11" cy="11" r="2.4" fill="#ffd67a" />
      <path d="M9 30h22" stroke="#8fc8e6" strokeWidth="2" strokeLinecap="round" />
    </g>
  );
}

function Cap() {
  return (
    <g>
      <ellipse cx="13" cy="20" rx="10" ry="2.2" fill="rgba(86, 60, 30, 0.16)" />
      <path d="M3 9 13 4l10 5-10 5z" fill="#3f4657" />
      <path d="M3 9 13 4v10z" fill="#525a6d" />
      <rect x="8" y="12" width="10" height="4" rx="1.6" fill="#2f3542" />
      <path d="M21 9v6" stroke="#ffd67a" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="21" cy="16.5" r="1.6" fill="#ffd67a" />
      <ellipse cx="13" cy="18" rx="7" ry="2.4" fill="#2f3542" />
    </g>
  );
}

function Cushion() {
  return (
    <g>
      <ellipse cx="20" cy="22" rx="17" ry="3" fill="rgba(86, 60, 30, 0.16)" />
      <ellipse cx="20" cy="13" rx="16" ry="9" fill="#e9a8bd" />
      <ellipse cx="20" cy="11" rx="16" ry="8" fill="#f6c1d2" />
      <ellipse cx="20" cy="11" rx="16" ry="8" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.6" strokeDasharray="3 3" />
      <circle cx="20" cy="11" r="2.2" fill="#d9809c" />
    </g>
  );
}

function Clock() {
  return (
    <g>
      <ellipse cx="12" cy="43" rx="8" ry="2.2" fill="rgba(86, 60, 30, 0.16)" />
      <rect x="4" y="10" width="16" height="33" rx="3" fill="#a9754c" />
      <rect x="6" y="12" width="12" height="29" rx="2" fill="#c08a5d" />
      <circle cx="12" cy="21" r="6" fill="#fdf6e6" />
      <path d="M12 17v4l3 2" stroke="#6b4b2a" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      <rect x="8" y="30" width="8" height="8" rx="1.4" fill="#8a5c3b" />
      <path d="M10 38v3M14 38v3" stroke="#8a5c3b" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="34" r="1.4" fill="#ffd67a" />
    </g>
  );
}

function Arcade() {
  return (
    <g>
      <ellipse cx="20" cy="43" rx="16" ry="2.6" fill="rgba(86, 60, 30, 0.18)" />
      <rect x="3" y="4" width="34" height="39" rx="4" fill="#4a3f78" />
      <rect x="3" y="4" width="34" height="10" rx="4" fill="#8b7cff" />
      <rect x="7" y="16" width="26" height="16" rx="2.6" fill="#1b2440" />
      <path d="M9 29l6-7 4 4 4-6 5 9z" fill="#5fd4a8" />
      <circle cx="13" cy="21" r="1.6" fill="#ffd67a" />
      {/* 조작부 */}
      <rect x="7" y="33" width="26" height="6" rx="2.4" fill="#2f2a52" />
      <circle cx="13" cy="36" r="2" fill="#ff7d7d" />
      <circle cx="20" cy="36" r="1.6" fill="#7fd6ff" />
      <circle cx="25" cy="36" r="1.6" fill="#ffd67a" />
    </g>
  );
}

function Balloons() {
  return (
    <g>
      <path d="M13 14v22M9 20c3 4 3 8 2 12M17 20c-3 4-3 8-2 12" stroke="#b8c0d0" strokeWidth="1.2" fill="none" />
      <ellipse cx="9" cy="10" rx="6" ry="7" fill="#ff9aa8" />
      <ellipse cx="17" cy="12" rx="5.4" ry="6.4" fill="#8fc8e6" />
      <ellipse cx="13" cy="5" rx="5" ry="5.6" fill="#ffd67a" />
      <ellipse cx="8" cy="7" rx="1.6" ry="2.2" fill="rgba(255,255,255,0.6)" />
      <ellipse cx="16" cy="9" rx="1.4" ry="2" fill="rgba(255,255,255,0.55)" />
    </g>
  );
}

function Paints() {
  return (
    <g>
      <ellipse cx="20" cy="21" rx="17" ry="2.6" fill="rgba(86, 60, 30, 0.16)" />
      <path d="M4 12h8v9H4z" fill="#e2756b" />
      <path d="M13 9h8v12h-8z" fill="#ffd67a" />
      <path d="M22 11h8v10h-8z" fill="#8fc98f" />
      <path d="M31 13h6v8h-6z" fill="#7fb7e8" />
      <rect x="3" y="11" width="36" height="2.4" rx="1.2" fill="rgba(255,255,255,0.5)" />
      <path d="M12 3l6 6" stroke="#a9754c" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="19" cy="9" r="1.8" fill="#e2756b" />
    </g>
  );
}

function Rug() {
  return (
    <g>
      <ellipse cx="50" cy="24" rx="46" ry="13" fill="#e9c8a8" />
      <ellipse cx="50" cy="22" rx="46" ry="13" fill="#f6dcc0" />
      <ellipse cx="50" cy="22" rx="34" ry="9.6" fill="#fbe9d4" />
      <ellipse cx="50" cy="22" rx="22" ry="6.4" fill="#ffffff" opacity="0.7" />
      <path d="M50 10c8 4 14 8 14 12s-6 8-14 12" stroke="#c9a3e0" strokeWidth="2" fill="none" opacity="0.7" />
      <path d="M50 12c-8 4-12 8-12 10s4 6 12 10" stroke="#8fc8e6" strokeWidth="2" fill="none" opacity="0.7" />
    </g>
  );
}

function Sofa() {
  return (
    <g>
      {SHADOW}
      {/* 등받이 */}
      <rect x="6" y="12" width="50" height="12" rx="6" fill="#6d97cc" />
      <rect x="6" y="12" width="50" height="5" rx="2.5" fill="#8fb6e2" />
      {/* 팔걸이 */}
      <rect x="2" y="20" width="9" height="14" rx="4.5" fill="#6d97cc" />
      <rect x="51" y="20" width="9" height="14" rx="4.5" fill="#6d97cc" />
      {/* 방석 */}
      <rect x="9" y="24" width="42" height="11" rx="5" fill="#a9c8ea" />
      <rect x="9" y="24" width="20" height="11" rx="5" fill="#bcd7f2" />
      <rect x="30" y="24" width="21" height="11" rx="5" fill="#bcd7f2" />
      {/* 다리 */}
      <rect x="8" y="34" width="4" height="5" rx="1.6" fill="#8a5c3b" />
      <rect x="50" y="34" width="4" height="5" rx="1.6" fill="#8a5c3b" />
    </g>
  );
}

function FishTank() {
  return (
    <g>
      {SHADOW}
      {/* 받침 */}
      <rect x="8" y="34" width="46" height="10" rx="3" fill="#8a5c3b" />
      <rect x="8" y="34" width="46" height="3" rx="1.5" fill="#a9754c" />
      {/* 물 */}
      <rect x="9" y="8" width="44" height="26" rx="4" fill="#bfe8ff" opacity="0.85" />
      <rect x="9" y="20" width="44" height="14" rx="4" fill="#7fc7e8" opacity="0.85" />
      {/* 물고기 */}
      <ellipse cx="24" cy="17" rx="6" ry="3.4" fill="#ff9f43" />
      <path d="M18 17l-4-3v6z" fill="#ff9f43" />
      <circle cx="27" cy="16" r="1" fill="#3a3550" />
      <ellipse cx="38" cy="26" rx="4.4" ry="2.6" fill="#ffd166" />
      {/* 유리 테두리 */}
      <rect x="9" y="8" width="44" height="26" rx="4" fill="none" stroke="#8fc8e6" strokeWidth="2" />
      <path d="M9 12h44" stroke="rgba(255,255,255,0.7)" strokeWidth="2" />
      {/* 기포 */}
      <circle cx="34" cy="14" r="1.4" fill="#ffffff" opacity="0.8" />
      <circle cx="36" cy="10" r="1" fill="#ffffff" opacity="0.7" />
    </g>
  );
}

function Fridge() {
  return (
    <g>
      {SHADOW}
      <rect x="6" y="3" width="28" height="48" rx="5" fill="#eef4f8" />
      <rect x="6" y="3" width="12" height="48" rx="5" fill="#f8fbfe" />
      <path d="M6 22h28" stroke="#cfdbe6" strokeWidth="2" />
      <rect x="28" y="10" width="3" height="9" rx="1.5" fill="#9fb3c8" />
      <rect x="28" y="26" width="3" height="9" rx="1.5" fill="#9fb3c8" />
      {/* 자석·메모 */}
      <rect x="10" y="7" width="9" height="7" rx="1.6" fill="#ffd166" />
      <circle cx="24" cy="7" r="1.8" fill="#ff9ec4" />
    </g>
  );
}

function Plant() {
  return (
    <g>
      <ellipse cx="13" cy="42" rx="9" ry="2.4" fill="rgba(86, 60, 30, 0.16)" />
      <path d="M4 30h18l-2.6 12H6.6z" fill="#d98f7a" />
      <rect x="4" y="28" width="18" height="4" rx="2" fill="#e8a891" />
      <path d="M13 28c-4-4-6-9-5-14 4 2 6 7 5 14z" fill="#6fbf82" />
      <path d="M13 28c4-5 7-8 11-8-1 5-5 8-11 8z" fill="#79c48a" />
      <path d="M13 28c-5-1-9-4-10-8 4 0 8 3 10 8z" fill="#5fae72" />
      <path d="M13 16v12" stroke="#4d9b60" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
}

function Partition() {
  return (
    <g>
      <ellipse cx="13" cy="48" rx="10" ry="2.6" fill="rgba(86, 60, 30, 0.16)" />
      <rect x="3" y="47" width="20" height="4" rx="2" fill="#8a5c3b" />
      <rect x="4" y="5" width="18" height="42" rx="2" fill="#c99a6b" />
      <path d="M8 5v42M13 5v42M18 5v42" stroke="#a9754c" strokeWidth="1.6" />
      <rect x="4" y="5" width="18" height="3" rx="1.5" fill="#d8b184" />
    </g>
  );
}

function Trophy() {
  return (
    <g>
      <ellipse cx="12" cy="40" rx="9" ry="2.4" fill="rgba(86, 60, 30, 0.16)" />
      <rect x="5" y="34" width="14" height="5" rx="2" fill="#8a5c3b" />
      <rect x="9" y="28" width="6" height="7" rx="1.6" fill="#c9a227" />
      <path d="M5 12h14v8a7 7 0 0 1-14 0z" fill="#ffd166" />
      <path d="M5 14c-3 0-4 3-4 5s2 4 4 4M19 14c3 0 4 3 4 5s-2 4-4 4" stroke="#e0a94a" strokeWidth="2" fill="none" />
      <path d="M5 12h6v13a7 7 0 0 1-6-6z" fill="#ffe9a8" />
      <circle cx="12" cy="20" r="2.4" fill="#fff6dd" />
    </g>
  );
}

const DRAWINGS: Record<FurnitureKind, () => ReactElement> = {
  bed: Bed,
  desk: Desk,
  chair: Chair,
  table: () => <Table />,
  tv: Tv,
  jukebox: Jukebox,
  lamp: Lamp,
  shelf: Shelf,
  frame: Frame,
  board: Board,
  canvas: Canvas,
  cap: Cap,
  cushion: Cushion,
  clock: Clock,
  arcade: Arcade,
  balloons: Balloons,
  paints: Paints,
  rug: Rug,
  sofa: Sofa,
  fishtank: FishTank,
  fridge: Fridge,
  plant: Plant,
  partition: Partition,
  trophy: Trophy,
};

export function FurnitureArt({ item, className = "" }: { item: string; className?: string }) {
  const kind = furnitureKind(item);
  const Draw = DRAWINGS[kind];
  return (
    <svg
      className={`taerin-furniture-art ${className}`.trim()}
      viewBox={VIEW[kind]}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <Draw />
    </svg>
  );
}

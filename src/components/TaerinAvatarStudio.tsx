/**
 * 🎨 아바타 꾸미기 스튜디오 (v3.10.0) — 2026-12-14 사용자 요청 · 2026-12-15 확장.
 *
 * VRoid Mobile 참고 사진(`attachments/2026-12-14/6778·6779·6781`)처럼:
 *   - 위(남는 공간)  : 밝은 스튜디오 배경 + **3D VRM 아바타 미리보기**, 좌상단 ✕ / 우상단 ✓,
 *                     오른쪽 아래 ↺(회전 초기화)·↻(자동 회전)만 단정히.
 *   - 아래          : 탭(옷 · 머리 · 머리색 · 머리 위 · 얼굴 · 등/몸 · 배경) + **2행 스크롤 카드**.
 *
 * 누르면 **바로 VRM 에 입혀 보고**(미리보기), ✓ 또는 [✅ 적용하기]를 눌러야 저장합니다.
 * ✕ 는 저장하지 않고 원래 옷으로 되돌립니다.
 *
 * ## 🐞 v3.10.0 — 2026-12-15 실기 제보 (사진 `6829`·`6830`·`6831`)
 * 1. 옷·머리 카드 그림이 **전부 같은 티+바지**로 보이고, 포니테일을 눌러도 3D 머리가 그대로였다.
 *    → 카드 그림을 옷·머리 스타일마다 다르게 그리고(`OutfitThumb`·`HairThumb`), 3D 는 `HAIR_SPECS` 가 맡습니다.
 * 2. 거대한 칼이 얼굴과 옷을 가렸다 → 스튜디오 미리보기는 `showGear={false}` 로 무기·갑옷을 달지 않습니다.
 * 3. 화면이 계단처럼 깨졌다 → `highQuality`(antialias + pixelRatio 2~2.5)로 그립니다.
 * 4. 탭을 옷·머리·머리색·머리 위·얼굴·등/몸·배경으로 나눠 **부위별로 겹치지 않게** 골라 입습니다.
 */

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AVATAR_OPTIONS,
  AVATAR_OUTFIT_SETS,
  BACKGROUND_GRADIENTS,
  type AvatarOption,
  type AvatarParts,
  type AvatarSlot,
} from "../lib/taerinAvatar";
import { outfitSwatch } from "../lib/taerinVrmLook";
import { TaerinGearPreview } from "./TaerinGearPreview";
import type { Equipment } from "../lib/taerinDefense";

type CategoryId = "outfit" | "hair" | "hairColor" | "accessory" | "face" | "back" | "bg" | "taerin";

interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
  slots: AvatarSlot[];
}

const CATEGORIES: Category[] = [
  { id: "outfit", label: "옷", emoji: "👕", slots: ["outfit", "outfitColor"] },
  { id: "hair", label: "머리", emoji: "💇", slots: ["hair"] },
  { id: "hairColor", label: "머리색", emoji: "🎨", slots: ["hairColor"] },
  { id: "accessory", label: "머리 위", emoji: "👒", slots: ["accessory"] },
  { id: "face", label: "얼굴", emoji: "🕶️", slots: ["face"] },
  { id: "back", label: "등/몸", emoji: "🎒", slots: ["back", "hand"] },
  { id: "bg", label: "배경", emoji: "🌈", slots: ["background"] },
  { id: "taerin", label: "태린 전용", emoji: "🏆", slots: [] },
];

/** 모든 파츠 칸 — 태린 전용 탭은 이 중 복권(admin) 파츠가 있는 칸만 모읍니다 */
const ALL_SLOTS = Object.keys(AVATAR_OPTIONS) as AvatarSlot[];
const ADMIN_SLOTS = ALL_SLOTS.filter((slot) => AVATAR_OPTIONS[slot].some((option) => option.admin));

const SLOT_TITLE: Partial<Record<AvatarSlot, string>> = {
  outfit: "옷",
  outfitColor: "옷 색",
  hair: "머리 모양",
  hairColor: "머리 색",
  eyes: "눈",
  mouth: "입",
  skin: "피부",
  accessory: "머리 위",
  face: "얼굴",
  back: "등·몸",
  hand: "손 소품",
  background: "배경",
  gender: "성별",
};

/** 🎨 v3.10.0 — 머리색 팔레트(요청받은 8색이 앞에 옵니다) */
const HAIR_PALETTE = ["black", "brown", "milk", "blonde", "ash", "pink", "sky", "violet"];

/** 소품 아이콘 — 카드 썸네일(그림이 없는 파츠는 이모지로 단정히) */
const ITEM_EMOJI: Record<string, string> = {
  none: "🚫",
  ribbon: "🎀",
  headphones: "🎧",
  beret: "🎨",
  cap: "🧢",
  beanie: "🧶",
  crown: "👑",
  tiara: "💎",
  "star-band": "⭐",
  "cat-ears": "🐱",
  "bunny-ears": "🐰",
  halo: "😇",
  "devil-horns": "😈",
  sprout: "🌱",
  "flower-crown": "🌸",
  "round-glasses": "👓",
  "horn-glasses": "🤓",
  "heart-sunglasses": "🕶️",
  "nose-patch": "🩹",
  "cheek-star": "💗",
  mask: "😷",
  angel: "🕊️",
  fairy: "🧚",
  butterfly: "🦋",
  "devil-wings": "🦇",
  backpack: "🎒",
  "cat-tail": "🐈",
  umbrella: "🌂",
  balloon: "🎈",
  flower: "🌷",
  book: "📖",
  bag: "👜",
  wand: "🪄",
};

const EYES_EMOJI: Record<string, string> = { sparkle: "✨", round: "👀", sharp: "😼", sleepy: "😴", gentle: "🥺" };
const MOUTH_EMOJI: Record<string, string> = { smile: "🙂", open: "😄", grin: "😁", small: "🤏", pout: "😗" };

/**
 * 👕 옷 카드 그림 — 옷마다 **실루엣**이 다르게 보이도록 그립니다.
 * (제보 `6829`: 카드가 전부 같은 티+바지로 보였습니다.)
 */
function OutfitThumb({ outfit, color }: { outfit: string; color: string }) {
  const swatch = useMemo(() => {
    const option = AVATAR_OPTIONS.outfitColor.find((item) => item.id === color);
    return outfitSwatch(outfit, option?.color ?? "#2f3d66");
  }, [outfit, color]);
  const [first, second] = swatch.stripes;
  const tops = swatch.tops;
  const bottoms = swatch.bottoms;
  const dark = `#${Math.max(0, parseInt(bottoms.slice(1), 16) - 0x1a1a1a).toString(16).padStart(6, "0")}`;
  const line = "rgba(20,30,60,.26)";

  /** 기본 몸통(티) — 옷마다 위에 덧그립니다 */
  const body = (
    <path d="M18 6h12l7 5-3.6 6.2-3.4-2.2V30H18V15l-3.4 2.2L11 11z" fill={tops} stroke={line} strokeWidth="1.1" />
  );

  switch (outfit) {
    case "uniform":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l8 5-4 7-4-2.5V32H18V15.5L14 18l-4-7z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M22 7.5h4v14l-2 3-2-3z" fill="#f7f8fb" />
          <path d="M23 12h2l1 8-2 3-2-3z" fill="#b03648" />
          <path d="M18 7l-5 4.5 3 3.5 3-2zM30 7l5 4.5-3 3.5-3-2z" fill={dark} />
          <path d="M18 33h12l2 16h-5l-3-11-2 11h-5z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "sailor":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M17 6h14l5 4-3 5-1 9H16l-1-9-3-5z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M17 6l3 6-4 3-3-5zM31 6l-3 6 4 3 3-5z" fill={dark} />
          <path d="M22 13l2 1.5 2-1.5 1 3-3 2-3-2z" fill="#e0627f" />
          <path d="M14 22h20l4 10H10z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M10 26h28M10 30h28" stroke="rgba(255,255,255,.5)" strokeWidth="1" />
        </svg>
      );
    case "gym":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l7 5-3 6-4-2v15H18V15l-4 2-3-6z" fill={tops} stroke={line} strokeWidth="1.1" />
          {first ? <path d="M13 11l-2 4 3 1 1-4z" fill={first} /> : null}
          {second ? <path d="M13.5 13l-2 4 3 1 1-4z" fill={second} /> : null}
          {first ? <path d="M35 11l2 4-3 1-1-4z" fill={first} /> : null}
          {second ? <path d="M34.5 13l2 4-3 1-1-4z" fill={second} /> : null}
          <path d="M24 8v20" stroke="#ffffff" strokeWidth="1.4" />
          <path d="M18 31h12l2 18h-6l-2-12-2 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M20 33v15M28 33v15" stroke="#ffffff" strokeWidth="1.2" />
        </svg>
      );
    case "wizard":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M9 10c6-3 24-3 30 0l4 30H5z" fill={dark} stroke={line} strokeWidth="1" opacity="0.95" />
          <path d="M5 40h38v2.5H5z" fill="#f2c94c" />
          {body}
          <circle cx="18" cy="11" r="1.6" fill="#f2c94c" />
          <circle cx="30" cy="11" r="1.6" fill="#f2c94c" />
          <path d="M24 18l1.6 3.4 3.4.4-2.5 2.4.7 3.5-3.2-1.9-3.2 1.9.7-3.5-2.5-2.4 3.4-.4z" fill="#ffe9a8" />
          <path d="M18 31h12l2 18h-6l-2-11-2 11h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "hoodie":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M17 8c-3 2-4 5-4 8 4 2 18 2 22 0 0-3-1-6-4-8z" fill={dark} opacity="0.9" />
          {body}
          <path d="M21 5c0-2 6-2 6 0 0 2-6 2-6 0z" fill={dark} />
          <path d="M21 11v6M27 11v6" stroke="#f4f1e8" strokeWidth="1.2" />
          <path d="M18 23h12v5H18z" fill={dark} opacity="0.55" />
          <path d="M16 32h16l1 16h-6l-2-11-2 11h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M11 38h4v5h-4zM33 38h4v5h-4z" fill={dark} opacity="0.7" />
        </svg>
      );
    case "varsity":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l7 5-3 8-5-3-1 14H19l-1-14-5 3-3-8z" fill="#f2f3f5" stroke={line} strokeWidth="1.1" />
          <path d="M11 11l-4 14 5 1 4-13zM37 11l4 14-5 1-4-13z" fill={first ?? tops} />
          <circle cx="18" cy="16" r="2.2" fill="#e0b64a" />
          <path d="M14 9c4 1.5 16 1.5 20 0l-1 2.5c-4 1.4-14 1.4-18 0z" fill={second ?? dark} />
          <path d="M18 31h12l2 18h-6l-2-12-2 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "denim":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l7 5-3 7-4-2.5V31H18V15.5L14 18l-4-7z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M21 7h6v13h-6z" fill="#fbfbfd" />
          <path d="M24 8v12" stroke="#e8d9a8" strokeWidth="1" strokeDasharray="2 2" />
          <path d="M18 7l-4 4 2 3 3-2zM30 7l4 4-2 3-3-2z" fill={dark} />
          <circle cx="24" cy="12" r=".9" fill="#d9c48c" />
          <circle cx="24" cy="18" r=".9" fill="#d9c48c" />
          <path d="M17 32h14l2 17h-6l-3-12-1 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "overalls":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l6 4-2 5-3-1.5V30H17V13.5L14 15 12 10z" fill="#f2eee2" stroke={line} strokeWidth="1.1" />
          <path d="M19 20h10v12H19z" fill={tops} stroke={line} strokeWidth="1" />
          <path d="M20 7l2 13M28 7l-2 13" stroke={bottoms} strokeWidth="2.4" />
          <path d="M21 19h2v2h-2zM25 19h2v2h-2z" fill="#e8c15a" />
          <path d="M17 31h14l2 18h-6l-2-12-2 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "cardigan":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l6 4-2 6-2 14H16L14 16l-2-6z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M22 7l2 4 2-4 2 1-4 8-4-8z" fill="#fdfbf7" />
          <circle cx="24" cy="18" r=".9" fill="#f4e3c8" />
          <circle cx="24" cy="22" r=".9" fill="#f4e3c8" />
          <circle cx="24" cy="26" r=".9" fill="#f4e3c8" />
          <path d="M14 30h20l4 12H10z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M18 32v12M24 32v12M30 32v12" stroke="rgba(255,255,255,.45)" strokeWidth="1" />
        </svg>
      );
    case "animal":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M13 12l3-6 4 5M35 12l-3-6-4 5" fill={dark} stroke={dark} strokeWidth="2" />
          <path d="M17 8c-3 2-4 5-4 8 4 2 18 2 22 0 0-3-1-6-4-8z" fill={tops} />
          {body}
          <path d="M16 8c4 2 12 2 16 0" stroke={dark} strokeWidth="1.6" fill="none" />
          <ellipse cx="24" cy="24" rx="7" ry="5" fill="#fff3e4" />
          <path d="M16 35h16l1 14h-6l-2-9-2 9h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M32 36c3 1 4 3 4 5" stroke={bottoms} strokeWidth="2.4" fill="none" />
        </svg>
      );
    case "labcoat":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M16 6h16l4 6-2 30H14L12 12z" fill="#fbfcfe" stroke={line} strokeWidth="1.1" />
          <path d="M24 7v32" stroke="#d9e0ea" strokeWidth="1" />
          <path d="M20 7l-3 5 4 3 3-4zM28 7l3 5-4 3-3-4z" fill="#f2f6fb" stroke={line} strokeWidth="0.7" />
          <path d="M26 16h6v3h-6z" fill="#ffffff" stroke="#c9d3e0" strokeWidth="0.7" />
          <path d="M26.5 17.4h4" stroke="#3f6fbf" strokeWidth="1" />
          <path d="M23 12h2l1 7-2 2-2-2z" fill="#3f6fbf" />
        </svg>
      );
    case "idol":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          {body}
          <path d="M11 10l5-1 1 2-5 1zM37 10l-5-1-1 2 5 1z" fill="#f2c94c" />
          <path d="M24 17l1.5 3 3 .3-2.3 2.1.7 3.1-2.9-1.7-2.9 1.7.7-3.1-2.3-2.1 3-.3z" fill="#ffe9a8" />
          <path d="M20 12l2 2 2-2 2 2 2-2" stroke="#e0627f" strokeWidth="2" fill="none" />
          <path d="M14 30h20l4 9H10z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M10 30h28v2H10z" fill="#f2c94c" />
        </svg>
      );
    case "dress":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l5 4-2 8H15l-2-8z" fill="#fbf5ea" stroke={line} strokeWidth="1.1" />
          <path d="M18 18h12l7 20H11z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M19 20l-4 18M24 20v18M29 20l4 18" stroke="rgba(255,255,255,.4)" strokeWidth="1" />
          <path d="M22 14l2 1.5 2-1.5 1 2.5-3 2-3-2z" fill={first ?? "#f2789a"} />
        </svg>
      );
    case "coat":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M16 6h16l5 5-2 33H13L11 11z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M24 8v33" stroke={dark} strokeWidth="1.2" />
          <path d="M20 7l-4 5 4 4 3-5zM28 7l4 5-4 4-3-5z" fill={dark} />
          <circle cx="24" cy="20" r=".9" fill="#d8c48c" />
          <circle cx="24" cy="25" r=".9" fill="#d8c48c" />
          <path d="M18 40h12l1 8h-5l-2-5-2 5h-5z" fill="#3a3448" />
        </svg>
      );
    case "suit":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l6 5-2 19H14L12 11z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M21 7h6v12l-3 4-3-4z" fill="#ffffff" />
          <path d="M23 12h2l1 8-2 2-2-2z" fill={dark} />
          <path d="M18 7l-4 4 3 4 3-4zM30 7l4 4-3 4-3-4z" fill={dark} />
          <path d="M18 31h12l2 18h-6l-2-12-2 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "princess":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l5 4-2 8H15l-2-8z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M16 18h16l9 21H7z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M16 20l-6 18M20 20l-3 18M24 20v18M28 20l3 18M32 20l6 18" stroke="rgba(255,255,255,.45)" strokeWidth="1" />
          <path d="M21 13l3 2 3-2" stroke="#f2789a" strokeWidth="1.8" fill="none" />
        </svg>
      );
    case "magical":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M18 6h12l5 4-2 7H15l-2-7z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M17 17h14l6 12H11z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M24 10l1.4 2.8 3 .3-2.2 2 .6 3-2.8-1.6-2.8 1.6.6-3-2.2-2 3-.3z" fill="#ffe9a8" />
          <path d="M18 32h12l2 16h-6l-2-10-2 10h-6z" fill={tops} stroke={line} strokeWidth="1.1" />
        </svg>
      );
    case "hanbok":
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          <path d="M17 6h14l6 4-3 9H14l-3-9z" fill={tops} stroke={line} strokeWidth="1.1" />
          <path d="M21 12h6v6h-6z" fill="#fdf8f2" opacity="0.85" />
          <path d="M14 19h20l8 22H6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
          <path d="M24 19v22" stroke="rgba(255,255,255,.35)" strokeWidth="1.2" />
          <path d="M22 14l2 1 2-1" stroke={dark} strokeWidth="1.6" fill="none" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
          {body}
          {first ? <path d="M17 6l-4 5 2 9 3-1-1-13z" fill={first} opacity="0.95" /> : null}
          {second ? <path d="M31 6l4 5-2 9-3-1 1-13z" fill={second} opacity="0.95" /> : null}
          <path d="M17 31h14l2 18h-6l-3-12-1 12h-6z" fill={bottoms} stroke={line} strokeWidth="1.1" />
        </svg>
      );
  }
}

/**
 * 💇 머리 카드 그림 — 스타일마다 실루엣이 다르게 보입니다.
 * (제보 `6830`: 포니테일을 골라도 그림·3D 가 그대로였습니다.)
 */
function HairThumb({ hair, color }: { hair: string; color: string }) {
  const head = <circle cx="22" cy="26" r="9.6" fill="#ffe0cd" stroke="rgba(20,30,60,.18)" strokeWidth="1" />;
  const cap = <path d="M11.5 25c0-7.4 4.6-11.6 10.5-11.6S32.5 17.6 32.5 25c0-3-4.6-4.2-10.5-4.2S11.5 22 11.5 25z" fill={color} />;
  const shell = (extra: ReactNode, back?: ReactNode) => (
    <svg viewBox="0 0 44 44" className="taerin-studio-svg" aria-hidden="true">
      {back ?? null}
      {head}
      {cap}
      {extra}
    </svg>
  );
  const longBack = (bottom: number) => (
    <path d={`M11 24c0-8 4.6-13 11-13s11 5 11 13v${bottom - 24}h-4V22H15v${bottom - 22}h-4z`} fill={color} />
  );

  switch (hair) {
    case "long":
      return shell(null, longBack(40));
    case "wave":
      return shell(
        <>
          <path d="M10 26c-2 4 0 8-1 12 3 1 5-1 6-3" fill={color} />
          <path d="M34 26c2 4 0 8 1 12-3 1-5-1-6-3" fill={color} />
          <ellipse cx="12" cy="30" rx="3" ry="4" fill={color} />
          <ellipse cx="32" cy="30" rx="3" ry="4" fill={color} />
        </>,
        longBack(38),
      );
    case "twin":
      return shell(
        <>
          <circle cx="8" cy="27" r="5" fill={color} />
          <circle cx="36" cy="27" r="5" fill={color} />
          <rect x="11" y="22" width="3" height="2.4" fill="#f2789a" />
          <rect x="30" y="22" width="3" height="2.4" fill="#f2789a" />
        </>,
        <path d="M11 24c0-7 5-12 11-12s11 5 11 12v6h-3v-4H14v4h-3z" fill={color} />,
      );
    case "pony":
      return shell(
        <>
          <ellipse cx="35" cy="25" rx="5" ry="9" fill={color} transform="rotate(-12 35 25)" />
          <circle cx="31" cy="16" r="2" fill="#f2789a" />
        </>,
        <path d="M11 24c0-7 5-12 11-12s11 5 11 12v3H11z" fill={color} />,
      );
    case "bob":
      return shell(null, <path d="M11 24c0-8 4.6-13 11-13s11 5 11 13v5h-4v-3H15v3h-4z" fill={color} />);
    case "bobcurl":
      return shell(
        <>
          <path d="M11 29c1.6 2 3.4 2 5 0" stroke={color} strokeWidth="3" fill="none" />
          <path d="M33 29c-1.6 2-3.4 2-5 0" stroke={color} strokeWidth="3" fill="none" />
        </>,
        <path d="M11 24c0-8 4.6-13 11-13s11 5 11 13v6h-4v-4H15v4h-4z" fill={color} />,
      );
    case "braid":
      return shell(
        <>
          <circle cx="31" cy="32" r="2.6" fill={color} />
          <circle cx="29.5" cy="36" r="2.3" fill={color} />
          <circle cx="30.5" cy="40" r="1.9" fill={color} />
        </>,
        <path d="M11 24c0-8 4.6-13 11-13s11 5 11 13v4h-4v-2H15v2h-4z" fill={color} />,
      );
    case "short":
      return shell(<path d="M12 23c0-6 4.4-10 10-10s10 4 10 10c-3-2.6-6-3.4-10-3.4s-7 .8-10 3.4z" fill={color} />);
    case "dandy":
      return shell(
        <path d="M12 21c3-5 12-6 15-1 1.6 2.6-2 4-6 4s-7-.6-9-3z" fill={color} />,
      );
    case "swept":
      return shell(
        <>
          <path d="M13 20c1-6 6-9 12-8 4 .6 5 3 4 5-4-2-9-1-12 3z" fill={color} />
          <path d="M18 12c3-1.6 7-1.4 9 0" stroke="rgba(255,255,255,.4)" strokeWidth="1" fill="none" />
        </>,
      );
    case "wolf":
      return shell(
        <>
          <path d="M11 26l-3 8 4-1 2 5 2-8z" fill={color} />
          <path d="M33 26l3 8-4-1-2 5-2-8z" fill={color} />
        </>,
        <path d="M11 24c0-8 4.6-13 11-13s11 5 11 13v8h-4v-6H15v6h-4z" fill={color} />,
      );
    case "hime":
      return shell(
        <>
          <path d="M11 24h4v12h-4zM29 24h4v12h-4z" fill={color} />
          <path d="M13 19h18v3H13z" fill={color} />
        </>,
        longBack(40),
      );
    case "bun":
      return shell(
        <>
          <circle cx="15" cy="12" r="4.4" fill={color} />
          <circle cx="29" cy="12" r="4.4" fill={color} />
          <circle cx="15" cy="15" r="1.2" fill="#f2c94c" />
          <circle cx="29" cy="15" r="1.2" fill="#f2c94c" />
        </>,
        <path d="M11 24c0-7 5-12 11-12s11 5 11 12v5h-3v-3H14v3h-3z" fill={color} />,
      );
    case "bangs":
      return shell(
        <>
          <path d="M12 22c0-4 3-7 10-7s10 3 10 7c-4-1.4-16-1.4-20 0z" fill={color} />
          <path d="M13.5 22h17v4c-4-1.6-13-1.6-17 0z" fill={color} />
        </>,
        <path d="M11 24c0-8 4.6-13 11-13s11 5 11 13v8h-4v-6H15v6h-4z" fill={color} />,
      );
    default:
      return shell(null, longBack(36));
  }
}

/** 파츠 하나의 카드 썸네일 */
function PartThumb({ slot, option, parts }: { slot: AvatarSlot; option: AvatarOption; parts: AvatarParts }) {
  if (slot === "outfit") return <OutfitThumb outfit={option.id} color={parts.outfitColor} />;
  if (slot === "hair") {
    const hairColor = AVATAR_OPTIONS.hairColor.find((item) => item.id === parts.hairColor)?.color ?? "#6b4a35";
    return <HairThumb hair={option.id} color={hairColor} />;
  }
  if (slot === "background") {
    const gradient = BACKGROUND_GRADIENTS[option.id] ?? BACKGROUND_GRADIENTS.sky;
    return (
      <span
        className="taerin-studio-swatch is-bg"
        style={{ background: `linear-gradient(180deg, ${gradient[0]} 0%, ${gradient[1]} 100%)` }}
        aria-hidden="true"
      />
    );
  }
  if (option.color) {
    return <span className="taerin-studio-swatch" style={{ background: option.color }} aria-hidden="true" />;
  }
  if (slot === "eyes") {
    return <span className="taerin-studio-emoji" aria-hidden="true">{EYES_EMOJI[option.id] ?? "👀"}</span>;
  }
  if (slot === "mouth") {
    return <span className="taerin-studio-emoji" aria-hidden="true">{MOUTH_EMOJI[option.id] ?? "🙂"}</span>;
  }
  return <span className="taerin-studio-emoji" aria-hidden="true">{ITEM_EMOJI[option.id] ?? "🎁"}</span>;
}

/** 🎨 머리색 고르는 원형 버튼 8(+3)개 */
function HairPalette({
  parts,
  onPick,
  big = false,
}: {
  parts: AvatarParts;
  onPick: (slot: AvatarSlot, value: string) => void;
  big?: boolean;
}) {
  const options = AVATAR_OPTIONS.hairColor;
  const ordered = [...options].sort((a, b) => {
    const ai = HAIR_PALETTE.indexOf(a.id);
    const bi = HAIR_PALETTE.indexOf(b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  return (
    <div className={`taerin-studio-palette${big ? " is-big" : ""}`} role="group" aria-label="머리 색">
      {ordered.map((option) => (
        <button
          key={option.id}
          type="button"
          className={`taerin-studio-dot${parts.hairColor === option.id ? " is-selected" : ""}`}
          style={{ background: option.color }}
          aria-pressed={parts.hairColor === option.id}
          aria-label={option.label}
          title={option.label}
          data-option={option.id}
          onClick={() => onPick("hairColor", option.id)}
        >
          <span className="taerin-studio-dot-name">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export interface TaerinAvatarStudioProps {
  /** 지금 입혀 보는 조합(미리보기) */
  parts: AvatarParts;
  /** 저장된 조합 — ✕ 로 되돌릴 기준 */
  saved: AvatarParts;
  /** 지금 내 아바타 이름 */
  nickname: string;
  unlocked: boolean;
  adminOwned: boolean;
  ownedCosmetics: Set<string>;
  equipment: Equipment;
  busy: boolean;
  onPick: (slot: AvatarSlot, value: string) => void;
  onApply: () => void;
  onClose: () => void;
  onReset: () => void;
  onNotice: (text: string) => void;
  onUnlock: (key: string) => void;
  /** ✨ v3.14.1 — 아직 아바타가 없는 신규 유저: 스튜디오 안에서 닉네임·접속 키까지 받고 한 번에 생성 */
  createMode?: boolean;
  createName?: string;
  createKey?: string;
  createError?: string | null;
  onNameChange?: (value: string) => void;
  onKeyChange?: (value: string) => void;
  onCreate?: () => void;
}

export function TaerinAvatarStudio({
  parts,
  saved,
  nickname,
  unlocked,
  adminOwned,
  ownedCosmetics,
  equipment,
  busy,
  onPick,
  onApply,
  onClose,
  onNotice,
  onReset,
  onUnlock,
  createMode = false,
  createName = "",
  createKey = "",
  createError = null,
  onNameChange,
  onKeyChange,
  onCreate,
}: TaerinAvatarStudioProps) {
  const [category, setCategory] = useState<CategoryId>("outfit");
  const [spin, setSpin] = useState(false);
  /** ↺ 회전 초기화 — 미리보기를 정면에 고정합니다 */
  const [still, setStill] = useState(false);
  const [adminInput, setAdminInput] = useState("");
  const dirty = useMemo(
    () => (Object.keys(parts) as (keyof AvatarParts)[]).some((key) => parts[key] !== saved[key]),
    [parts, saved],
  );

  /* Esc 로 닫기 — 저장하지 않고 원래 옷으로 */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const active = CATEGORIES.find((entry) => entry.id === category) ?? CATEGORIES[0];
  /** 지금 탭에서 보여 줄 칸 — 태린 전용 탭은 전용 파츠가 있는 칸만 */
  const slots = category === "taerin" ? ADMIN_SLOTS : active.slots;
  /* 일반 탭에는 누구나 쓰는 파츠만, [태린 전용] 탭에는 전용 파츠만 — 같은 파츠가 두 곳에 겹치지 않습니다 */
  const cards = (slot: AvatarSlot) =>
    AVATAR_OPTIONS[slot].filter((option) => (category === "taerin" ? Boolean(option.admin) : !option.admin));

  return (
    <div className="taerin-studio" role="dialog" aria-modal="true" aria-label="아바타 꾸미기" data-edit-id="av-studio">
      <div className="taerin-studio-top">
        <div className="taerin-studio-stage" data-edit-id="av-studio-stage">
          {/* 🆕 v3.10.0 — 고화질 + **무기·갑옷 없이**(칼이 얼굴·옷을 가리지 않게) */}
          <TaerinGearPreview parts={parts} vrm equipment={equipment} spin={spin} still={still} highQuality showGear={false} />
          <span className="taerin-studio-name">
            {nickname || "나"} <em>{parts.gender === "boy" ? "👦 남자" : "👧 여자"}</em>
          </span>
        </div>
        <button type="button" className="taerin-studio-close" aria-label="닫기(저장 안 함)" data-edit-id="av-studio-close" onClick={onClose}>
          ✕
        </button>
        <button
          type="button"
          className={`taerin-studio-check${dirty ? " is-dirty" : ""}`}
          aria-label="적용하고 닫기"
          data-edit-id="av-studio-apply"
          onClick={onApply}
          disabled={busy}
        >
          ✓
        </button>
        <div className="taerin-studio-tools" role="group" aria-label="미리보기 보조">
          <button
            type="button"
            className="taerin-studio-tool"
            aria-label="회전 초기화"
            title="회전 초기화"
            data-edit-id="av-studio-turn-reset"
            onClick={() => {
              setSpin(false);
              setStill(true);
            }}
          >
            ↺
          </button>
          <button
            type="button"
            className={`taerin-studio-tool${spin ? " is-on" : ""}`}
            aria-label="자동 회전"
            aria-pressed={spin}
            title="자동 회전"
            data-edit-id="av-studio-spin"
            onClick={() => {
              setStill(false);
              setSpin((on) => !on);
            }}
          >
            ↻
          </button>
        </div>
      </div>

        <div className="taerin-studio-bottom">
        {/* ✨ v3.14.1 — 신규 유저는 여기서 닉네임·접속 키를 넣고 바로 [✨ 아바타 생성하기] */}
        {createMode ? (
          <div className="taerin-studio-create" data-edit-id="av-studio-create">
            <label>
              <span>닉네임</span>
              <input
                type="text"
                value={createName}
                maxLength={12}
                placeholder="예: 태린"
                aria-label="닉네임"
                onChange={(event) => onNameChange?.(event.target.value)}
              />
            </label>
            <label>
              <span>접속 키</span>
              <input
                type="password"
                value={createKey}
                maxLength={32}
                placeholder="3자 이상"
                autoComplete="new-password"
                aria-label="내 접속 키"
                onChange={(event) => onKeyChange?.(event.target.value)}
              />
            </label>
            {createError ? (
              <p className="taerin-studio-create-error" role="alert">
                {createError}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="taerin-studio-tabs" role="tablist" aria-label="꾸미기 종류">
          {CATEGORIES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={category === entry.id}
              className={`taerin-studio-tab${category === entry.id ? " is-on" : ""}${entry.id === "taerin" && !unlocked ? " is-locked" : ""}`}
              onClick={() => setCategory(entry.id)}
            >
              <span aria-hidden="true">{entry.emoji}</span> {entry.label}
              {entry.id === "taerin" && !unlocked ? <span aria-hidden="true"> 🔒</span> : null}
            </button>
          ))}
        </div>

        <div className={`taerin-studio-body${category === "hair" ? " has-palette" : ""}${category === "hairColor" ? " is-palette-only" : ""}`}>
          {/* 🎨 머리 탭 맨 위 — 머리색 8색 원형 버튼(어떤 머리든 바로 색을 입힙니다) */}
          {category === "hair" ? <HairPalette parts={parts} onPick={onPick} /> : null}
          {category === "hairColor" ? <HairPalette parts={parts} onPick={onPick} big /> : null}

          {category === "taerin" ? (
            <>
              {unlocked ? (
                <>
                  <p className="taerin-studio-note">
                    👑 태린 전용 옷장이 열렸어요 — 특별 세트와 전용 옷·소품을 입혀 볼 수 있어요.
                    {adminOwned ? " 이 기기에서는 접속 키를 다시 넣지 않아도 저장돼요." : ""}
                  </p>
                  <div className="taerin-studio-sets" role="group" aria-label="특별 세트">
                    {AVATAR_OUTFIT_SETS.map((set) => (
                      <button
                        key={set.id}
                        type="button"
                        className={`taerin-studio-card is-set${set.parts.outfit === parts.outfit ? " is-selected" : ""}`}
                        onClick={() => {
                          for (const slot of Object.keys(set.parts) as AvatarSlot[]) {
                            const value = set.parts[slot];
                            if (typeof value === "string") onPick(slot, value);
                          }
                        }}
                      >
                        <span className="taerin-studio-thumb">
                          <span className="taerin-studio-emoji" aria-hidden="true">{set.emoji}</span>
                        </span>
                        <span className="taerin-studio-label">{set.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="taerin-studio-lock">
                  <p className="taerin-studio-note">👑 태린 전용 옷장 — 지금은 잠겨 있어요. 태린 접속 키를 넣으면 열려요.</p>
                  <div className="taerin-studio-lock-row">
                    <input
                      type="password"
                      value={adminInput}
                      maxLength={32}
                      placeholder="태린 접속 키"
                      aria-label="태린 접속 키"
                      onChange={(event) => setAdminInput(event.target.value)}
                    />
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        onUnlock(adminInput.trim());
                        setAdminInput("");
                      }}
                    >
                      열기
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : null}

          {slots.map((slot) => {
            const options = cards(slot);
            if (!options.length) return null;
            /* 머리색은 위 팔레트로 고르므로 카드 줄을 숨깁니다(같은 버튼이 두 번 나오지 않게) */
            if (slot === "hairColor") return null;
            return (
              <section key={slot} className="taerin-studio-group" aria-label={SLOT_TITLE[slot] ?? slot}>
                <h4 className="taerin-studio-group-title">{SLOT_TITLE[slot] ?? slot}</h4>
                <div className="taerin-studio-grid" role="group">
                  {options.map((option) => {
                    const locked =
                      (Boolean(option.admin) && !unlocked) ||
                      (Boolean(option.shop) && !ownedCosmetics.has(`${slot}:${option.id}`));
                    const selected = parts[slot] === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`taerin-studio-card${selected ? " is-selected" : ""}${locked ? " is-locked" : ""}${option.admin ? " is-admin" : ""}`}
                        aria-pressed={selected}
                        title={option.label}
                        data-option={option.id}
                        onClick={() => {
                          if (locked) {
                            onNotice(
                              option.shop
                                ? "🛒 상점에서 사면 열려요 — 내 집 옷장에서 갈아입을 수 있어요."
                                : "태린 전용이에요. [태린 전용] 탭에서 접속 키를 넣으면 열려요.",
                            );
                            return;
                          }
                          onPick(slot, option.id);
                        }}
                      >
                        <span className="taerin-studio-thumb">
                          <PartThumb slot={slot} option={option} parts={parts} />
                          {locked ? <span className="taerin-studio-lockmark" aria-hidden="true">🔒</span> : null}
                        </span>
                        <span className="taerin-studio-label">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="taerin-studio-foot">
          <span className="taerin-studio-hint">
            {createMode
              ? createName.trim() && createKey.trim()
                ? dirty
                  ? "🎨 입혀 보는 중 — [✨ 아바타 생성하기]를 누르면 서버에 저장하고 마을에 내 캐릭터가 서요"
                  : "누르면 서버에 저장하고 마을에 내 캐릭터가 서요"
                : dirty
                  ? "🎨 입혀 보는 중 — 닉네임과 접속 키를 넣어야 아바타를 만들 수 있어요"
                  : "닉네임과 접속 키를 넣어야 아바타를 만들 수 있어요"
              : dirty
                ? "🎨 입혀 보는 중 — 적용하기를 누르면 마을·내 집에도 이 모습으로 나가요"
                : "적용하기를 누르면 이 모습으로 저장돼요"}
          </span>
          <button type="button" className="taerin-studio-reset" onClick={onReset}>
            ↩️ 처음 옷으로
          </button>
          <button
            type="button"
            className={`taerin-studio-apply${createMode ? " is-create" : ""}`}
            data-edit-id="av-studio-apply-btn"
            disabled={busy}
            onClick={createMode ? onCreate ?? onApply : onApply}
          >
            {createMode ? "✨ 아바타 생성하기" : "✅ 적용하기"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TaerinAvatarStudio;

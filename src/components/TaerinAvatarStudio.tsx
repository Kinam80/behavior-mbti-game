/**
 * 🎨 아바타 꾸미기 스튜디오 (v3.9.6) — 2026-12-14 사용자 요청.
 *
 * VRoid Mobile 참고 사진(`attachments/2026-12-14/6778·6779·6781`)처럼:
 *   - 위(약 52%)  : 밝은 스튜디오 배경 + **3D VRM 아바타 미리보기**, 좌상단 ✕ / 우상단 ✓(파란 체크),
 *                   오른쪽 아래 ↺(회전 초기화)·↻(자동 회전)만 단정히.
 *   - 아래(약 48%): 가로 카테고리 탭 + **3~4열 카드 그리드**(썸네일 + 이름 + 선택 테두리).
 *
 * 누르면 **바로 VRM 에 입혀 보고**(미리보기), ✓ 를 눌러야 저장합니다. ✕ 는 저장하지 않고 원래 옷으로 되돌립니다.
 */

import { useEffect, useMemo, useState } from "react";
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

type CategoryId = "outfit" | "hair" | "face" | "item" | "bg" | "taerin";

interface Category {
  id: CategoryId;
  label: string;
  emoji: string;
  slots: AvatarSlot[];
}

const CATEGORIES: Category[] = [
  { id: "outfit", label: "옷", emoji: "👕", slots: ["outfit", "outfitColor"] },
  { id: "hair", label: "머리", emoji: "💇", slots: ["hair", "hairColor"] },
  { id: "face", label: "얼굴", emoji: "🙂", slots: ["eyes", "mouth", "skin"] },
  { id: "item", label: "소품", emoji: "🎀", slots: ["accessory", "back", "hand"] },
  { id: "bg", label: "배경", emoji: "🌈", slots: ["background"] },
  { id: "taerin", label: "태린 전용", emoji: "👑", slots: [] },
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
  accessory: "머리 소품",
  back: "날개",
  hand: "손 소품",
  background: "배경",
  gender: "성별",
};

/** 소품 아이콘 — 카드 썸네일(그림이 없는 파츠는 이모지로 단정히) */
const ITEM_EMOJI: Record<string, string> = {
  none: "🚫",
  ribbon: "🎀",
  glasses: "👓",
  headphones: "🎧",
  beret: "🎨",
  cap: "🧢",
  sunglasses: "🕶️",
  "flower-crown": "🌸",
  beanie: "🧶",
  crown: "👑",
  tiara: "💎",
  "star-band": "⭐",
  "cat-ears": "🐱",
  "bunny-ears": "🐰",
  angel: "🕊️",
  fairy: "🧚",
  butterfly: "🦋",
  umbrella: "🌂",
  balloon: "🎈",
  flower: "🌷",
  book: "📖",
  bag: "👜",
  wand: "🪄",
};

const EYES_EMOJI: Record<string, string> = { sparkle: "✨", round: "👀", sharp: "😼", sleepy: "😴", gentle: "🥺" };
const MOUTH_EMOJI: Record<string, string> = { smile: "🙂", open: "😄", grin: "😁", small: "🤏", pout: "😗" };

/** 옷 카드 썸네일 — 티셔츠 + 바지 실루엣에 그 옷의 실제 색·스트라이프를 입힙니다 */
function OutfitThumb({ outfit, color }: { outfit: string; color: string }) {
  const swatch = useMemo(() => {
    const option = AVATAR_OPTIONS.outfitColor.find((item) => item.id === color);
    return outfitSwatch(outfit, option?.color ?? "#2f3d66");
  }, [outfit, color]);
  const [first, second] = swatch.stripes;
  return (
    <svg viewBox="0 0 48 54" className="taerin-studio-svg" aria-hidden="true">
      <path d="M16 5h16l7 5-4 7-3-2v13H16V15l-3 2-4-7z" fill={swatch.tops} stroke="rgba(20,30,60,.28)" strokeWidth="1.2" />
      {first ? <path d="M17 5l-4 5 2 9 3-1-1-13z" fill={first} opacity="0.95" /> : null}
      {second ? <path d="M31 5l4 5-2 9-3-1 1-13z" fill={second} opacity="0.95" /> : null}
      <path d="M17 30h14l2 18h-6l-3-12-1 12h-6z" fill={swatch.bottoms} stroke="rgba(20,30,60,.28)" strokeWidth="1.2" />
    </svg>
  );
}

/** 파츠 하나의 카드 썸네일 */
function PartThumb({ slot, option, parts }: { slot: AvatarSlot; option: AvatarOption; parts: AvatarParts }) {
  if (slot === "outfit") return <OutfitThumb outfit={option.id} color={parts.outfitColor} />;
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
  if (slot === "hair") {
    const hairColor = AVATAR_OPTIONS.hairColor.find((item) => item.id === parts.hairColor)?.color ?? "#6b4a35";
    return (
      <svg viewBox="0 0 44 44" className="taerin-studio-svg" aria-hidden="true">
        <circle cx="22" cy="24" r="1" fill="#ffffff" />
        <circle cx="22" cy="23" r="10" fill="#ffe0cd" stroke="rgba(20,30,60,.2)" strokeWidth="1" />
        {option.id === "twin" ? (
          <>
            <circle cx="9" cy="26" r="5" fill={hairColor} />
            <circle cx="35" cy="26" r="5" fill={hairColor} />
          </>
        ) : null}
        {option.id === "pony" ? <ellipse cx="34" cy="22" rx="5" ry="9" fill={hairColor} /> : null}
        {option.id === "long" || option.id === "wave" ? (
          <path d="M10 22c0-8 5-12 12-12s12 4 12 12v16h-5V24H15v14h-5z" fill={hairColor} />
        ) : option.id === "braid" ? (
          <path d="M12 24c0-8 4-13 10-13s10 5 10 13v10l-4 6V24H16v16l-4-6z" fill={hairColor} />
        ) : (
          <path d="M11 23c0-7 5-11 11-11s11 4 11 11c0-3-4-4-11-4s-11 1-11 4z" fill={hairColor} />
        )}
      </svg>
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
          <TaerinGearPreview parts={parts} vrm equipment={equipment} spin={spin} still={still} />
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

        <div className="taerin-studio-body">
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
            {dirty ? "🎨 입혀 보는 중 — ✓ 를 누르면 마을·내 집에도 이 모습으로 나가요" : "✓ 를 누르면 이 모습으로 저장돼요"}
          </span>
          <button type="button" className="taerin-studio-reset" onClick={onReset}>
            ↩️ 처음 옷으로
          </button>
        </div>
      </div>
    </div>
  );
}

export default TaerinAvatarStudio;

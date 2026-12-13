/**
 * 👗 내 집 옷장 — 코디 아이템을 가방 ↔ 옷장에 두고 갈아입습니다 (v3.7.0).
 *
 * - 옷장에 있는 것은 **집에서 바로 입을 수 있는** 옷입니다. 가방에 있으면 들고 다니는 것.
 * - 입기는 아바타 칸(`part`)과 값(`value`)을 그대로 적용합니다. 옷은 `value|color` 로
 *   옷 모양과 색을 한 번에 바꿉니다.
 * - 화면(내 집·아바타·상점)이 같은 목록을 보도록 마지막으로 받은 목록을 기기에도 둡니다.
 */

import type { AvatarParts, AvatarSlot } from "./taerinAvatar";
import type { ClosetState } from "./taerinHearts";

export const CLOSET_CACHE_KEY = "taerin:closet:cache";
export const CLOSET_EVENT = "taerin:closet";

/** 코디 아이템이 바꿀 수 있는 아바타 칸 */
export const COSMETIC_PARTS: AvatarSlot[] = ["outfit", "outfitColor", "accessory", "back", "hand"];

/** 옷장 아이템의 `part` → 아바타 칸 (서버 값 그대로) */
export function partOf(item: { part?: string }): AvatarSlot | null {
  const part = String(item.part ?? "");
  return (COSMETIC_PARTS as string[]).includes(part) ? (part as AvatarSlot) : null;
}

/**
 * 코디 아이템 하나를 아바타에 적용한 새 파츠 — 순수 함수.
 * 옷이면 `outfitId|colorId` 를 함께 반영합니다.
 */
export function applyCosmetic(
  parts: AvatarParts,
  input: { part: string; value: string; color?: string },
): AvatarParts {
  const slot = partOf(input);
  if (!slot) return parts;
  const next: AvatarParts = { ...parts };
  if (slot === "outfit") {
    next.outfit = input.value;
    if (input.color) next.outfitColor = input.color;
    return next;
  }
  next[slot] = input.value;
  return next;
}

export function closetCount(state: ClosetState | null): { closet: number; bag: number } {
  return { closet: state?.closet.length ?? 0, bag: state?.bag.length ?? 0 };
}

export function loadClosetCache(): ClosetState | null {
  try {
    const raw = localStorage.getItem(CLOSET_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClosetState;
    if (!parsed || !Array.isArray(parsed.closet) || !Array.isArray(parsed.bag)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function storeClosetCache(state: ClosetState | null): void {
  try {
    if (!state) localStorage.removeItem(CLOSET_CACHE_KEY);
    else localStorage.setItem(CLOSET_CACHE_KEY, JSON.stringify(state));
  } catch {
    /* 저장 공간이 막혀도 화면은 그대로 */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLOSET_EVENT));
  }
}

/** 옷장 화면이 보여 줄 코디 종류 — 탭 이름 */
export const CLOSET_FILTERS = [
  { id: "all", label: "전체" },
  { id: "outfit", label: "옷" },
  { id: "accessory", label: "모자·안경" },
  { id: "back", label: "날개" },
  { id: "hand", label: "가방·소품" },
] as const;

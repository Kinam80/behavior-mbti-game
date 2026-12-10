/**
 * 🪧 태린이 지도 — 입구 현판 글자.
 *
 * 기본 글자는 **"태린이의 비밀 놀이터"** 입니다.
 * 주인(태린 전용 해금이 켜진 사람)만 입구 아치문을 눌러 글자를 바꿀 수 있고,
 * 바꾼 글자는 이 기기의 localStorage 에 남아 새로고침해도 그대로 보입니다.
 */

import { ARCH_GATE } from "./taerinWorldPlaces";

export const GATE_TITLE_KEY = "taerin:world:gate-title";
export const GATE_SUBTITLE_KEY = "taerin:world:gate-subtitle";
export const GATE_TITLE_MAX = 18;
export const GATE_SUBTITLE_MAX = 40;

export interface GateSign {
  title: string;
  subtitle: string;
}

export const DEFAULT_GATE_SIGN: GateSign = {
  title: ARCH_GATE.title,
  subtitle: ARCH_GATE.subtitle,
};

export interface GateStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function trimText(raw: unknown, max: number): string {
  if (typeof raw !== "string") return "";
  const text = raw.replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, max).join("").trim();
}

/** 현판 제목을 다듬습니다 — 비었으면 기본 제목으로 돌아갑니다. */
export function cleanGateTitle(raw: unknown): string {
  return trimText(raw, GATE_TITLE_MAX) || DEFAULT_GATE_SIGN.title;
}

/** 작은 한 줄 — 비워 둘 수 있습니다. */
export function cleanGateSubtitle(raw: unknown): string {
  return trimText(raw, GATE_SUBTITLE_MAX);
}

function browserStorage(): GateStorage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readGateSign(storage: GateStorage | null = browserStorage()): GateSign {
  try {
    const title = storage?.getItem(GATE_TITLE_KEY);
    const subtitle = storage?.getItem(GATE_SUBTITLE_KEY);
    return {
      title: title ? cleanGateTitle(title) : DEFAULT_GATE_SIGN.title,
      subtitle: subtitle === null || subtitle === undefined ? DEFAULT_GATE_SIGN.subtitle : cleanGateSubtitle(subtitle),
    };
  } catch {
    return { ...DEFAULT_GATE_SIGN };
  }
}

export function saveGateSign(
  title: unknown,
  subtitle: unknown,
  storage: GateStorage | null = browserStorage(),
): GateSign {
  const sign: GateSign = {
    title: cleanGateTitle(title),
    subtitle: subtitle === undefined ? readGateSign(storage).subtitle : cleanGateSubtitle(subtitle),
  };
  try {
    storage?.setItem(GATE_TITLE_KEY, sign.title);
    storage?.setItem(GATE_SUBTITLE_KEY, sign.subtitle);
  } catch {
    /* 저장을 못 해도 이번 화면에는 바로 적용됩니다 */
  }
  return sign;
}

/** 주인만 현판을 고칠 수 있습니다 — 태린 전용 해금이 켜져 있는지로 판단합니다. */
export function canEditGate(adminUnlocked: boolean): boolean {
  return adminUnlocked;
}

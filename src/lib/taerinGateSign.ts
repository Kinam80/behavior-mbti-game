/**
 * 🪧 태린이 지도 — 입구 현판 글자 (v3.6.0: 유저마다 자기 현판).
 *
 * 기본 글자는 **"태린이의 비밀 놀이터"** 입니다.
 * 2026-12-13 형님 지시: *"이제 각 유저가 자기 마을에서 본인 현판 이름을 자유롭게."*
 * - **아바타가 있으면 누구나** 입구 아치문을 눌러 글자를 바꿉니다(예전: 태린 전용).
 * - 바꾼 글자는 **닉네임별**로 이 기기에 남고, 서버(`/api/taerin/sign`)에도 저장되어
 *   다른 기기에서 같은 닉네임으로 들어와도 그대로 걸립니다.
 */

import { ARCH_GATE } from "./taerinWorldPlaces";
import { TAERIN_API_BASE } from "./taerinRooms";
import { myFriendIdentity, type Identity } from "./taerinFriends";

export const GATE_TITLE_KEY = "taerin:world:gate-title";
export const GATE_SUBTITLE_KEY = "taerin:world:gate-subtitle";

/** 닉네임별 현판 키 — 예전(닉네임 없음) 키도 그대로 읽습니다. */
export function gateKeys(nickname = ""): { title: string; subtitle: string } {
  const name = nickname.trim();
  if (!name) return { title: GATE_TITLE_KEY, subtitle: GATE_SUBTITLE_KEY };
  return {
    title: `${GATE_TITLE_KEY}:${name}`,
    subtitle: `${GATE_SUBTITLE_KEY}:${name}`,
  };
}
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

export function readGateSign(
  storage: GateStorage | null = browserStorage(),
  nickname = "",
): GateSign {
  try {
    const keys = gateKeys(nickname);
    const title = storage?.getItem(keys.title) ?? (nickname ? storage?.getItem(GATE_TITLE_KEY) : null);
    const subtitle =
      storage?.getItem(keys.subtitle) ?? (nickname ? storage?.getItem(GATE_SUBTITLE_KEY) : null);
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
  nickname = "",
): GateSign {
  const sign: GateSign = {
    title: cleanGateTitle(title),
    subtitle: subtitle === undefined ? readGateSign(storage, nickname).subtitle : cleanGateSubtitle(subtitle),
  };
  const keys = gateKeys(nickname);
  try {
    storage?.setItem(keys.title, sign.title);
    storage?.setItem(keys.subtitle, sign.subtitle);
  } catch {
    /* 저장을 못 해도 이번 화면에는 바로 적용됩니다 */
  }
  return sign;
}

/**
 * 현판은 **아바타가 있는 사람이면 누구나** 고칩니다(v3.6.0).
 * 예전에는 태린 전용 해금(관리자)만 고칠 수 있었습니다.
 */
export function canEditGate(hasAvatar: boolean): boolean {
  return hasAvatar;
}

/* ---------------- 서버 저장(닉네임 기준) ---------------- */

const SIGN_API = `${TAERIN_API_BASE}/api/taerin/sign`;

export interface RemoteGateSign extends GateSign {
  custom: boolean;
  default_title: string;
  default_subtitle: string;
}

export async function fetchGateSign(identity: Identity | null = myFriendIdentity()): Promise<RemoteGateSign | null> {
  if (!identity || typeof fetch !== "function") return null;
  try {
    const params = new URLSearchParams({ nickname: identity.nickname, key: identity.key });
    const response = await fetch(`${SIGN_API}?${params.toString()}`);
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<RemoteGateSign>;
    return {
      title: cleanGateTitle(body.title),
      subtitle: body.subtitle === undefined ? DEFAULT_GATE_SIGN.subtitle : cleanGateSubtitle(body.subtitle),
      custom: body.custom === true,
      default_title: body.default_title ?? DEFAULT_GATE_SIGN.title,
      default_subtitle: body.default_subtitle ?? DEFAULT_GATE_SIGN.subtitle,
    };
  } catch {
    return null;
  }
}

export async function saveGateSignRemote(
  title: unknown,
  subtitle: unknown,
  identity: Identity | null = myFriendIdentity(),
): Promise<GateSign | null> {
  if (!identity || typeof fetch !== "function") return null;
  try {
    const response = await fetch(SIGN_API, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nickname: identity.nickname,
        key: identity.key,
        title: cleanGateTitle(title),
        subtitle: subtitle === undefined ? undefined : cleanGateSubtitle(subtitle),
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Partial<RemoteGateSign>;
    return {
      title: cleanGateTitle(body.title),
      subtitle: body.subtitle === undefined ? DEFAULT_GATE_SIGN.subtitle : cleanGateSubtitle(body.subtitle),
    };
  } catch {
    return null;
  }
}

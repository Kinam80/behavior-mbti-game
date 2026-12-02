import { DEEP_CODES } from "../data/deepCodes";
import type { DeepCode } from "../types/game";
import type { MiniGameSummary, MiniGameProfile } from "../types/minigame";

/**
 * 도전장 공유 링크.
 *
 * `?c=<base64url>` 토큰 하나에 MBTI · 주력 코드 · 최고 점수 · 싱크로율만 담습니다.
 * 개인 식별 정보는 넣지 않고, 해석에 실패하면 항상 null 로 떨어집니다.
 */

export interface SharedChallenge {
  /** 포맷 버전 */
  v: 1;
  /** MBTI 4글자 */
  m: string;
  /** 주력 심층 코드 */
  c: DeepCode;
  /** 미니게임 점수 */
  s: number;
  /** 성향 싱크로율 (%) */
  y: number;
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const ALPHABET_INDEX = new Map<string, number>([...ALPHABET].map((char, index) => [char, index]));

export const MAX_SHARE_TOKEN_LENGTH = 512;

const MBTI_PATTERN = /^[EI][SN][TF][JP]$/;

export function encodeToken(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
    if (b1 !== undefined) out += ALPHABET[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
    if (b2 !== undefined) out += ALPHABET[b2 & 0x3f];
  }
  return out;
}

export function decodeToken(token: string): string | null {
  if (!token || token.length > MAX_SHARE_TOKEN_LENGTH) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;

  const bytes: number[] = [];
  for (let i = 0; i < token.length; i += 4) {
    const c0 = ALPHABET_INDEX.get(token[i] ?? "");
    const c1 = ALPHABET_INDEX.get(token[i + 1] ?? "");
    if (c0 === undefined || c1 === undefined) return null;
    const c2 = token[i + 2] ? ALPHABET_INDEX.get(token[i + 2]) : undefined;
    const c3 = token[i + 3] ? ALPHABET_INDEX.get(token[i + 3]) : undefined;

    bytes.push((c0 << 2) | (c1 >> 4));
    if (c2 !== undefined) {
      bytes.push(((c1 & 0x0f) << 4) | (c2 >> 2));
      if (c3 !== undefined) bytes.push(((c2 & 0x03) << 6) | c3);
    }
  }

  try {
    return new TextDecoder().decode(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

export function encodeChallenge(challenge: SharedChallenge): string {
  return encodeToken(
    JSON.stringify({
      v: 1,
      m: challenge.m,
      c: challenge.c,
      s: challenge.s,
      y: challenge.y,
    }),
  );
}

/** 신뢰할 수 없는 입력(URL)을 검증해 안전한 객체만 돌려줍니다. */
export function parseChallenge(value: unknown): SharedChallenge | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;

  if (raw.v !== 1) return null;
  if (typeof raw.m !== "string" || !MBTI_PATTERN.test(raw.m)) return null;
  if (typeof raw.c !== "string" || !DEEP_CODES.includes(raw.c as DeepCode)) return null;
  if (typeof raw.s !== "number" || !Number.isInteger(raw.s) || raw.s < 0 || raw.s > 99_999) return null;
  if (typeof raw.y !== "number" || !Number.isInteger(raw.y) || raw.y < 0 || raw.y > 100) return null;

  return { v: 1, m: raw.m, c: raw.c as DeepCode, s: raw.s, y: raw.y };
}

export function decodeChallenge(token: string | null | undefined): SharedChallenge | null {
  if (!token) return null;
  const json = decodeToken(token);
  if (!json) return null;
  try {
    return parseChallenge(JSON.parse(json));
  } catch {
    return null;
  }
}

function defaultBase(): string {
  if (typeof window === "undefined") return "";
  const { origin, pathname } = window.location;
  return `${origin}${pathname}`;
}

export function buildShareUrl(challenge: SharedChallenge, base?: string): string {
  const token = encodeChallenge(challenge);
  const prefix = base ?? defaultBase();
  return prefix ? `${prefix}?c=${token}` : `?c=${token}`;
}

export function readChallengeFromLocation(search?: string): SharedChallenge | null {
  const raw = search ?? (typeof window !== "undefined" ? window.location.search : "");
  if (!raw) return null;
  try {
    const params = new URLSearchParams(raw.startsWith("?") ? raw : `?${raw}`);
    return decodeChallenge(params.get("c"));
  } catch {
    return null;
  }
}

export function challengeFromSummary(
  profile: MiniGameProfile,
  summary: MiniGameSummary,
): SharedChallenge {
  return {
    v: 1,
    m: profile.mbti,
    c: profile.primaryCode,
    s: summary.score,
    y: summary.syncRate,
  };
}

export function buildChallengeText(challenge: SharedChallenge): string {
  return `내 성향 챌린지 ${challenge.s}점 · 성향 싱크로율 ${challenge.y}% (MBTI ${challenge.m} · ${challenge.c}) — 너는 나보다 잘 나올까?`;
}

/**
 * 🔗 MBTI 결과 초대 링크(v3.18.4) — `?r=<mode>:<유형>` 하나로 "친구가 어떤 결과를 냈는지"를
 * 링크 안에만 담습니다. 서버·계정·DB 없음, 개인정보(이름·이메일·연락처) 0건.
 *
 * - 형식: `https://mbti.hancum.com/?r=light:INTJ&utm_source=share`
 *   `<mode>` ∈ light·deep·kids·mz·color·survival (6종)
 *   `<유형>` ∈ 16가지 MBTI 네 글자(그 모드 결과 표에 실제로 있는 키만)
 * - 검증: 모드 허용 목록 + 유형 화이트리스트를 모두 통과해야만 인정합니다.
 *   모양이 어긋나면 **조용히 null** — 위조 링크가 화면을 깨뜨리지 않습니다(`?c=` 도전장과 같은 원칙).
 * - 유입 표식: `utm_source=share` 를 함께 붙이고, 퍼널(`taerinFunnel`)은 `?r=` 도 보면 `share` 로 셉니다.
 * - 링크로 들어온 친구의 첫 화면에는 아주 슬림한 1줄 배너만 띄웁니다(자동 시작·모달·스크롤 없음).
 */

import { KIDS_ANIMALS } from "../data/kidsAnimals";
import { MBTI_PROFILES } from "../data/mbtiProfiles";
import { MZ_PROFILES } from "../data/mzProfiles";
import { SURVIVAL_PROFILES } from "../data/survival/profiles";
import { readEntryParams } from "./router";
import { todayKey } from "./storage";

export type InviteMode = "light" | "deep" | "kids" | "mz" | "color" | "survival";

/** 결과 초대 링크를 만들 수 있는 6종 테스트 */
export const INVITE_MODES: readonly InviteMode[] = ["light", "deep", "kids", "mz", "color", "survival"];

export const INVITE_MODE_LABELS: Record<InviteMode, string> = {
  light: "행동 MBTI",
  deep: "심층 MBTI",
  kids: "어린이 MBTI",
  mz: "MZ MBTI",
  color: "색깔 MBTI",
  survival: "서바이벌 MBTI",
};

/** 16가지 MBTI 네 글자 — 이 모양만 허용합니다(스크립트·공백·기호 불가) */
const MBTI_CODE_PATTERN = /^[EI][SN][TF][JP]$/;

/** `r` 값 전체 모양 — 영문 소문자 모드(2~8자, `mz` 포함) + `:` + 네 글자 (예: `light:INTJ`, `mz:ISTJ`) */
const INVITE_TOKEN_PATTERN = /^[a-z]{2,8}:[A-Z]{4}$/;

/** 초대 배너를 닫은 날을 기억하는 자리(그날 하루만 숨김) */
export const INVITE_DISMISS_KEY = "mbti:invite_dismiss:v1";

/** 유입 표식 — 공유 링크로 들어온 방문임을 알려 주는 값 */
export const INVITE_UTM_SOURCE = "share";

export interface InviteResult {
  mode: InviteMode;
  /** 16가지 중 하나의 MBTI 네 글자 */
  code: string;
}

/** 모드별 결과 표(정적 데이터)에 실제로 있는 유형인지 — 화이트리스트 */
export function hasInviteProfile(mode: InviteMode, code: string): boolean {
  if (!MBTI_CODE_PATTERN.test(code)) return false;
  switch (mode) {
    case "light":
    case "deep":
    case "color":
      return Object.prototype.hasOwnProperty.call(MBTI_PROFILES, code);
    case "kids":
      return Object.prototype.hasOwnProperty.call(KIDS_ANIMALS, code);
    case "mz":
      return Object.prototype.hasOwnProperty.call(MZ_PROFILES, code);
    case "survival":
      return Object.prototype.hasOwnProperty.call(SURVIVAL_PROFILES, code);
    default:
      return false;
  }
}

function isInviteMode(value: unknown): value is InviteMode {
  return typeof value === "string" && (INVITE_MODES as readonly string[]).includes(value);
}

/**
 * `?r=` 값 하나를 검증해 안전한 객체로 돌려줍니다. 어긋나면 null.
 * 문자열이 아니거나(배열·객체 등) 모드·유형이 허용 목록 밖이면 모두 버립니다.
 */
export function parseInvite(value: unknown): InviteResult | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length > 24 || !INVITE_TOKEN_PATTERN.test(text)) return null;
  const [mode, code] = text.split(":") as [string, string];
  if (!isInviteMode(mode)) return null;
  if (!hasInviteProfile(mode, code)) return null;
  return { mode, code };
}

/** 초대 값을 `mode:CODE` 로 다시 씁니다. 허용 목록 밖이면 null. */
export function encodeInvite(mode: InviteMode, code: string): string | null {
  if (!isInviteMode(mode)) return null;
  if (!hasInviteProfile(mode, code)) return null;
  return `${mode}:${code}`;
}

/** 초대 값을 비교·저장에 쓰는 짧은 열쇠 — 예: `light:INTJ` */
export function inviteKey(invite: InviteResult): string {
  return `${invite.mode}:${invite.code}`;
}

function stripBase(base: string): string {
  return base.replace(/[?#].*$/, "").replace(/\/+$/, "");
}

function locationBase(): string {
  if (typeof window === "undefined") return "https://mbti.hancum.com";
  return stripBase(`${window.location.origin}${window.location.pathname}`);
}

/**
 * 결과 공유 링크 만들기 — `?r=<mode>:<유형>&utm_source=share`.
 * 유형이 그 모드의 결과 표에 없으면 null(맨 주소로라도 공유하지 않게 호출한 쪽이 받아 처리).
 */
export function buildInviteUrl(
  mode: InviteMode,
  code: string,
  origin?: string,
  pathname?: string,
): string | null {
  const token = encodeInvite(mode, code);
  if (!token) return null;
  let base: string;
  if (origin === undefined && pathname === undefined) {
    base = locationBase();
  } else {
    const host = (origin ?? "https://mbti.hancum.com").replace(/\/+$/, "");
    const path = (pathname ?? "/").replace(/^\/+/, "");
    base = stripBase(`${host}/${path}`);
  }
  return `${base}/?r=${token}&utm_source=${INVITE_UTM_SOURCE}`;
}

/** 지금 주소(검색창 `?r=` 또는 해시 `#/?r=`)에서 초대를 읽습니다. 없거나 틀리면 null. */
export function readInviteFromLocation(
  hash = typeof window !== "undefined" ? window.location.hash : "",
  search = typeof window !== "undefined" ? window.location.search : "",
): InviteResult | null {
  try {
    return parseInvite(readEntryParams(hash, search).get("r"));
  } catch {
    return null;
  }
}

/** 그 결과를 낸 사람의 별칭 — 모드마다 다른 정적 결과 표에서 조회합니다(서버 통신 0). */
export function inviteName(invite: InviteResult): string {
  switch (invite.mode) {
    case "kids":
      return KIDS_ANIMALS[invite.code]?.name ?? invite.code;
    case "mz":
      return MZ_PROFILES[invite.code]?.name ?? invite.code;
    case "survival":
      return SURVIVAL_PROFILES[invite.code]?.nickname ?? invite.code;
    case "light":
    case "deep":
    case "color":
    default:
      return MBTI_PROFILES[invite.code]?.title ?? invite.code;
  }
}

export interface InviteDisplay {
  mode: InviteMode;
  code: string;
  /** 슬림 배너 한 줄 문구 — "친구가 ENFP 나왔대요! 나는 뭐 나올까?" */
  bannerText: string;
  /** 그 모드 결과의 별칭 — 예: "냉철한 판읽기 전략가" */
  name: string;
  /** 사람이 읽는 모드 이름 — 예: "어린이 MBTI" */
  modeLabel: string;
  /** 스크린리더·말풍선용 전체 설명 */
  ariaLabel: string;
}

export function inviteDisplay(invite: InviteResult): InviteDisplay {
  const name = inviteName(invite);
  const modeLabel = INVITE_MODE_LABELS[invite.mode];
  return {
    mode: invite.mode,
    code: invite.code,
    bannerText: `친구가 ${invite.code} 나왔대요! 나는 뭐 나올까?`,
    name,
    modeLabel,
    ariaLabel: `친구가 보낸 ${modeLabel} 결과 · ${name} (${invite.code}) — 재미로 보는 값이에요. 나도 해보기`,
  };
}

/** 오늘 이미 이 초대 배너를 닫았나 — 그날 하루만 숨깁니다(다른 초대는 다시 보임). */
export function isInviteDismissed(key: string, now: number = Date.now()): boolean {
  if (typeof window === "undefined" || !key) return false;
  try {
    const raw = window.localStorage.getItem(INVITE_DISMISS_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { day?: unknown; r?: unknown };
    return parsed?.day === todayKey(now) && parsed?.r === key;
  } catch {
    return false;
  }
}

/** 오늘 이 초대 배너를 닫았다고 기억합니다(익명 · 하루짜리). */
export function dismissInvite(key: string, now: number = Date.now()): void {
  if (typeof window === "undefined" || !key) return;
  try {
    window.localStorage.setItem(INVITE_DISMISS_KEY, JSON.stringify({ day: todayKey(now), r: key }));
  } catch {
    /* 저장을 못 해도 화면은 그대로 */
  }
}

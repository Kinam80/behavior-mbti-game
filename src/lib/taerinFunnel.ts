/**
 * 📈 MBTI 행동 퍼널(v3.18.1) — 방문자가 어디서 들어와 무엇을 누르고 어디서 나가는지 익명으로 남깁니다.
 *
 * 흐름: `hub_view`(2D 첫 화면) → `test_start` → `test_complete` → `result_share` /
 * `result_card_save` → `world_enter`(3D 마을). 모드 6종(light·deep·kids·mz·color·survival).
 *
 * - 서버 `POST /api/taerin/funnel` 로 **비동기·논블로킹**(fetch keepalive · text/plain)으로 보냅니다.
 *   실패해도 화면·소리·걷기에 아무 일도 없어야 하므로 모든 오류를 삼킵니다(콘솔 오류 0건).
 * - 개인정보는 보내지 않습니다 — 접속 현황(`taerinPresence`)과 같은 익명 세션 id 하나와,
 *   🆔 v3.18.4 부터 브라우저가 만든 익명 영구 방문자 id(`vid`) 하나뿐입니다(이름·이메일·IP 없음).
 * - 점검·관리자 접속(`?qa=1` · 자동화 브라우저 · 관리자 아바타/관리실)은 `qa: true` 로 표시해
 *   서버가 집계에서 뺍니다.
 * - `hub_view` 는 세션(탭)당 한 번만 보냅니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { canManageVillage } from "./taerinAvatar";
import { isQaVisit, presenceSession } from "./taerinPresence";
import { parseInvite } from "./invite";
import { getVisitorId } from "./visitorId";

export const FUNNEL_API = `${BOARDS_API_BASE}/api/taerin/funnel`;
export const FUNNEL_SUMMARY_API = `${BOARDS_API_BASE}/api/taerin/funnel-summary`;

export type FunnelEvent =
  | "hub_view"
  | "test_start"
  | "test_complete"
  | "result_share"
  | "result_card_save"
  | "world_enter";

export type FunnelMode = "light" | "deep" | "kids" | "mz" | "color" | "survival";

export type FunnelDevice = "mobile" | "tablet" | "desktop";

export interface FunnelPayload {
  event: FunnelEvent;
  mode: FunnelMode | "";
  device: FunnelDevice;
  ref: string;
  session_id: string;
  path: string;
  /** 🆔 v3.18.4 — 익명 영구 방문자 id(localStorage 무작위 값 · 개인정보 0건) */
  vid: string;
  qa: boolean;
}

/** 퍼널 모드 이름 → 사람이 읽는 이름 (관리자 📊 창의 모드별 표) */
export const FUNNEL_MODE_LABELS: Record<FunnelMode, string> = {
  light: "행동 MBTI",
  deep: "심층 MBTI",
  kids: "어린이 MBTI",
  mz: "MZ MBTI",
  color: "색깔 MBTI",
  survival: "서바이벌 MBTI",
};

export const FUNNEL_MODES: FunnelMode[] = ["light", "deep", "kids", "mz", "color", "survival"];

/** 점검·관리자 접속인가 — 기존 방문자 통계 제외 규칙(`isQaVisit`)에 관리자 아바타·관리실을 더합니다. */
export function isFunnelQa(): boolean {
  return isQaVisit() || canManageVillage();
}

export function funnelDevice(): FunnelDevice {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/ipad|tablet|playbook|silk/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android/i.test(ua)) return "mobile";
  return "desktop";
}

function cleanToken(value: string): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "")
    .slice(0, 18);
}

/**
 * 어디서 들어왔는가 — `?c=` 는 도전장, `?r=` 는 결과 초대 링크 → `share`, `?room=` 초대 → `room`,
 * `?utm_source=` → `utm_<source>`, 다른 사이트 referrer → `ref_<host>`, 없으면 `direct`.
 */
export function funnelRef(): string {
  if (typeof window === "undefined") return "direct";
  try {
    const search = new URLSearchParams(window.location.search || "");
    const hashQuery = (window.location.hash || "").split("?")[1] ?? "";
    const hashParams = new URLSearchParams(hashQuery);
    for (const params of [search, hashParams]) {
      if (params.get("c")) return "share";
      /* 🔗 v3.18.4 — 결과 초대 링크 `?r=모드:유형` 도 공유 유입. 화이트리스트를 통과한 값만 */
      if (parseInvite(params.get("r"))) return "share";
      if (params.get("room")) return "room";
      const utm = params.get("utm_source") || params.get("utm_campaign");
      if (utm) return ("utm_" + cleanToken(utm)).slice(0, 24);
    }
    const referrer = typeof document !== "undefined" ? document.referrer || "" : "";
    if (!referrer) return "direct";
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (!host) return "direct";
    const here = String(window.location.hostname || "").toLowerCase().replace(/^www\./, "");
    if (host === here) return "direct";
    return ("ref_" + host.replace(/[^a-z0-9_.-]/g, "")).slice(0, 24);
  } catch {
    return "direct";
  }
}

/** 지금 화면 경로 — 물음표 뒤(공유 토큰 등)는 버립니다. 예: `/#/kids` */
export function funnelPath(): string {
  if (typeof window === "undefined") return "/";
  try {
    const hash = String(window.location.hash || "").split("?")[0];
    return ((window.location.pathname || "/") + hash).slice(0, 120) || "/";
  } catch {
    return "/";
  }
}

let cachedRef: string | null = null;
function refOnce(): string {
  if (cachedRef === null) cachedRef = funnelRef();
  return cachedRef;
}

/** 테스트 도우미 — 페이지를 새로 연 것처럼 유입 경로 기억을 비웁니다. */
export function resetFunnelCacheForTest(): void {
  cachedRef = null;
  onceSent.clear();
  sink = null;
}

/** 세션(탭)당 한 번만 보낼 사건 — hub_view. 새로고침해도 같은 탭이면 다시 보내지 않습니다. */
const onceSent = new Set<string>();

function takeOnce(key: string): boolean {
  if (onceSent.has(key)) return false;
  onceSent.add(key);
  try {
    const storageKey = "taerin:funnel:v1:" + key;
    if (window.sessionStorage.getItem(storageKey) === "1") return false;
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    /* 저장을 못 해도 이번 화면 안에서는 한 번만 */
  }
  return true;
}

export function buildFunnelPayload(event: FunnelEvent, mode: FunnelMode | "" = ""): FunnelPayload | null {
  if (typeof window === "undefined") return null;
  let sessionId = "";
  try {
    sessionId = presenceSession().id;
  } catch {
    sessionId = "";
  }
  if (!sessionId) return null;
  return {
    event,
    mode,
    device: funnelDevice(),
    ref: refOnce(),
    session_id: sessionId,
    path: funnelPath(),
    vid: getVisitorId(),
    qa: isFunnelQa(),
  };
}

/** 로우레벨 전송 — 실패는 조용히 false. 콘솔 오류를 남기지 않습니다. */
export async function sendFunnelPayload(payload: FunnelPayload): Promise<boolean> {
  if (typeof fetch !== "function") return false;
  try {
    const response = await fetch(FUNNEL_API, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(payload),
    });
    return Boolean(response && response.ok);
  } catch {
    return false;
  }
}

/** 테스트용 가짜 받침 — App 통합 테스트가 실제 서버 대신 보낸 사건을 모읍니다. */
type FunnelSink = (payload: FunnelPayload) => void;
let sink: FunnelSink | null = null;

export function setFunnelSinkForTest(next: FunnelSink | null): void {
  sink = next;
}

/**
 * 퍼널 사건 한 번 — 어디서 불러도 화면을 막지 않습니다.
 * vitest 에서는 실제 서버로 나가지 않습니다(받침을 꽂은 테스트만 받침으로 전달).
 */
export function trackFunnel(
  event: FunnelEvent,
  options: { mode?: FunnelMode | ""; once?: boolean } = {},
): void {
  if (typeof window === "undefined") return;
  if (!sink && import.meta.env?.MODE === "test") return;
  const payload = buildFunnelPayload(event, options.mode ?? "");
  if (!payload) return;
  if (options.once && !takeOnce(event + ":" + payload.session_id)) return;
  if (sink) {
    sink(payload);
    return;
  }
  void sendFunnelPayload(payload);
}

/* ------------------------------------------------------------------ 관리자 요약 */

export interface FunnelModeRow {
  start: number;
  complete: number;
  share: number;
  card_save: number;
  complete_rate: number;
}

export interface FunnelWindow {
  sessions: number;
  events: number;
  stages: Record<string, number>;
  stage_events: Record<string, number>;
  rates: Record<string, number>;
  modes: Record<string, FunnelModeRow>;
  devices: { mobile: number; desktop: number; other: number; mobile_pct: number };
  refs: Record<string, number>;
  channels: Record<string, number>;
  share_pct: number;
}

export interface FunnelSummary {
  today: string;
  days: number;
  excludedQa: number;
  windows: { today: FunnelWindow; week: FunnelWindow; all: FunnelWindow };
}

export class FunnelAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "FunnelAuthError";
    this.status = status;
  }
}

function count(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

function rate(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 10) / 10 : 0;
}

function numberMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) out[String(key)] = count(value);
  }
  return out;
}

const EMPTY_WINDOW: FunnelWindow = {
  sessions: 0,
  events: 0,
  stages: {},
  stage_events: {},
  rates: {},
  modes: {},
  devices: { mobile: 0, desktop: 0, other: 0, mobile_pct: 0 },
  refs: {},
  channels: {},
  share_pct: 0,
};

function parseWindow(raw: unknown): FunnelWindow {
  if (!raw || typeof raw !== "object") return { ...EMPTY_WINDOW };
  const data = raw as Record<string, any>;
  const modes: Record<string, FunnelModeRow> = {};
  if (data.modes && typeof data.modes === "object") {
    for (const [mode, row] of Object.entries(data.modes as Record<string, any>)) {
      modes[mode] = {
        start: count(row?.start),
        complete: count(row?.complete),
        share: count(row?.share),
        card_save: count(row?.card_save),
        complete_rate: rate(row?.complete_rate),
      };
    }
  }
  const rates: Record<string, number> = {};
  if (data.rates && typeof data.rates === "object") {
    for (const [key, value] of Object.entries(data.rates as Record<string, unknown>)) rates[key] = rate(value);
  }
  return {
    sessions: count(data.sessions),
    events: count(data.events),
    stages: numberMap(data.stages),
    stage_events: numberMap(data.stage_events),
    rates,
    modes,
    devices: {
      mobile: count(data.devices?.mobile),
      desktop: count(data.devices?.desktop),
      other: count(data.devices?.other),
      mobile_pct: rate(data.devices?.mobile_pct),
    },
    refs: numberMap(data.refs),
    channels: numberMap(data.channels),
    share_pct: rate(data.share_pct),
  };
}

/** 관리자 📊 창 — 오늘 / 최근 7일 / 누적 퍼널 요약. 관리자 열쇠가 틀리면 `FunnelAuthError`. */
export async function fetchFunnelSummary(adminPass: string, signal?: AbortSignal): Promise<FunnelSummary> {
  if (typeof fetch !== "function") throw new Error("이 브라우저에서는 통계를 읽을 수 없어요.");
  const response = await fetch(`${FUNNEL_SUMMARY_API}?days=7`, {
    headers: { "X-Admin-Pass": adminPass },
    signal,
  });
  if (response.status === 401 || response.status === 403) {
    throw new FunnelAuthError("관리자만 볼 수 있어요.", response.status);
  }
  if (!response.ok) throw new Error(`퍼널 통계를 읽지 못했어요 (${response.status})`);
  const raw = (await response.json()) as Record<string, any>;
  const windows = raw.windows ?? {};
  return {
    today: String(raw.today ?? ""),
    days: count(raw.days) || 7,
    excludedQa: count(raw.excluded_qa),
    windows: {
      today: parseWindow(windows.today),
      week: parseWindow(windows.week),
      all: parseWindow(windows.all),
    },
  };
}

/** 유입 경로 키 → 사람이 읽는 이름 */
export const FUNNEL_CHANNEL_LABELS: Record<string, string> = {
  direct: "직접 방문",
  share: "공유 링크(?c=·?r=)",
  room: "초대 링크(?room=)",
  utm: "UTM·광고",
  naver: "네이버",
  google: "구글",
  daum: "다음",
  kakao: "카카오톡",
  instagram: "인스타그램",
  youtube: "유튜브",
  external: "그 외 사이트",
  other: "기타",
};

export function funnelChannelLabel(key: string): string {
  return FUNNEL_CHANNEL_LABELS[key] ?? key;
}

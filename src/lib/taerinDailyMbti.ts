/**
 * 📺 태린이 마을 5단계 — **오늘의 1일 행동 MBTI** 클라이언트.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/daily-mbti*`
 * - 닉네임 + 접속 키는 아바타·별 지갑·방어선과 같은 것을 씁니다(`myIdentity()`).
 * - 서버가 닿지 않으면 **마지막으로 받은 방송**을 그대로 보여 줍니다(기기에 저장).
 *   그래도 없으면 "방송 준비 중(0/5)"으로 그립니다 — 실제 계산은 서버가 합니다.
 * - 마을 채팅·이웃 방문처럼 서버가 모르는 행동만 `trackDailyAction` 으로 알려 줍니다.
 *   (채집·사냥·제작·방어·집 꾸미기·방명록·편지·공부는 서버가 스스로 셉니다)
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { EconomyError, myIdentity, type Identity } from "./taerinEconomy";

export const DAILY_MBTI_API = `${BOARDS_API_BASE}/api/taerin/daily-mbti`;

/** 방송이 열리는 최소 행동 수 — 서버와 같은 값 */
export const MIN_ACTIONS = 5;

const CACHE_KEY = "taerin:daily-mbti";
const TIMEOUT_MS = 9000;

export type DailyActionId =
  | "gather"
  | "hunt"
  | "craft"
  | "home_edit"
  | "social"
  | "defense"
  | "study";

export interface DailyActionMaster {
  id: DailyActionId;
  label: string;
  emoji: string;
  hint: string;
}

/** 화면 폴백 — 서버 `GET /catalog` 와 같은 값 */
export const FALLBACK_ACTIONS: DailyActionMaster[] = [
  { id: "gather", label: "채집·채굴·낚시", emoji: "🪓", hint: "나무·광맥·낚시터에서 재료를 모았어요" },
  { id: "hunt", label: "필드 사냥", emoji: "⚔️", hint: "울타리 밖 몬스터와 맞섰어요" },
  { id: "craft", label: "공방 제작", emoji: "🔨", hint: "재료를 다듬어 가구·도구를 만들었어요" },
  { id: "home_edit", label: "집 꾸미기", emoji: "🛋️", hint: "내 방 가구·벽지·바닥을 바꿨어요" },
  { id: "social", label: "이웃·방명록·편지", emoji: "👋", hint: "친구 집에 놀러 가고 방명록·편지를 남겼어요" },
  { id: "defense", label: "마을 방어·히어로", emoji: "🛡️", hint: "습격을 막고 방어선을 세우고 히어로를 불렀어요" },
  { id: "study", label: "학교·독서실·색깔 마을", emoji: "📚", hint: "문제를 풀고 공부를 했어요" },
];

export interface DailyAxis {
  axis: string;
  left: string;
  right: string;
  left_label: string;
  right_label: string;
  left_pct: number;
  right_pct: number;
  winner: string;
  gap: number;
}

export interface DailyEvidence {
  action: DailyActionId;
  emoji: string;
  label: string;
  count: number;
}

export interface DailyRecentDay {
  day: string;
  total_actions: number;
  unlocked: boolean;
  type: string;
  title: string;
  emoji: string;
}

export interface DailyReport {
  day: string;
  total_actions: number;
  min_actions: number;
  unlocked: boolean;
  needed: number;
  axes: DailyAxis[];
  type: string;
  title: string;
  emoji: string;
  line: string;
  summary: string;
  message: string;
  evidence: DailyEvidence[];
  recent: DailyRecentDay[];
  live: boolean;
}

/** 방송이 아직 없을 때 — 네 축 모두 50:50 */
export function emptyReport(day = ""): DailyReport {
  const pairs: [string, string, string, string, string][] = [
    ["EI", "E", "I", "밖으로", "안으로"],
    ["SN", "S", "N", "현실", "상상"],
    ["TF", "T", "F", "이치", "마음"],
    ["JP", "J", "P", "계획", "즉홍"],
  ];
  return {
    day,
    total_actions: 0,
    min_actions: MIN_ACTIONS,
    unlocked: false,
    needed: MIN_ACTIONS,
    axes: pairs.map(([axis, left, right, leftLabel, rightLabel]) => ({
      axis,
      left,
      right,
      left_label: leftLabel,
      right_label: rightLabel,
      left_pct: 50,
      right_pct: 50,
      winner: left,
      gap: 0,
    })),
    type: "",
    title: "",
    emoji: "📺",
    line: "",
    summary: "아직 오늘 한 일이 없어요 — 마을에서 한 번 놀아 볼까요?",
    message: "방송 준비 중!",
    evidence: [],
    recent: [],
    live: false,
  };
}

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

/** 서버 응답 → 화면이 쓰는 모양(빠진 값은 안전한 기본값). */
export function normalizeReport(payload: unknown): DailyReport {
  const body = (payload ?? {}) as Record<string, unknown>;
  const axesRaw = Array.isArray(body.axes) ? body.axes : [];
  const axes: DailyAxis[] = axesRaw.map((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const leftPct = Math.max(0, Math.min(100, Math.round(num(row.left_pct, 50))));
    return {
      axis: str(row.axis, `${str(row.left, "")}${str(row.right, "")}`),
      left: str(row.left, "E"),
      right: str(row.right, "I"),
      left_label: str(row.left_label, ""),
      right_label: str(row.right_label, ""),
      left_pct: leftPct,
      right_pct: Math.max(0, Math.min(100, Math.round(num(row.right_pct, 100 - leftPct)))),
      winner: str(row.winner, str(row.left, "E")),
      gap: Math.round(num(row.gap, Math.abs(leftPct - (100 - leftPct)))),
    };
  });
  const evidence: DailyEvidence[] = (Array.isArray(body.evidence) ? body.evidence : []).map(
    (entry) => {
      const row = (entry ?? {}) as Record<string, unknown>;
      return {
        action: str(row.action, "gather") as DailyActionId,
        emoji: str(row.emoji, "•"),
        label: str(row.label, str(row.action, "")),
        count: Math.max(0, Math.round(num(row.count, 0))),
      };
    },
  );
  const recent: DailyRecentDay[] = (Array.isArray(body.recent) ? body.recent : []).map((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    return {
      day: str(row.day, ""),
      total_actions: Math.max(0, Math.round(num(row.total_actions, 0))),
      unlocked: Boolean(row.unlocked),
      type: str(row.type, ""),
      title: str(row.title, ""),
      emoji: str(row.emoji, ""),
    };
  });
  const total = Math.max(0, Math.round(num(body.total_actions, 0)));
  const minActions = Math.max(1, Math.round(num(body.min_actions, MIN_ACTIONS)));
  return {
    day: str(body.day, ""),
    total_actions: total,
    min_actions: minActions,
    unlocked: body.unlocked === undefined ? total >= minActions : Boolean(body.unlocked),
    needed: Math.max(0, Math.round(num(body.needed, Math.max(0, minActions - total)))),
    axes: axes.length === 4 ? axes : emptyReport(str(body.day, "")).axes,
    type: str(body.type, ""),
    title: str(body.title, ""),
    emoji: str(body.emoji, "📺"),
    line: str(body.line, ""),
    summary: str(body.summary, ""),
    message: str(body.message, ""),
    evidence,
    recent,
    live: Boolean(body.ok ?? true),
  };
}

/* ------------------------------------------------------------------ *
 * 서버
 * ------------------------------------------------------------------ */

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; query?: Record<string, string> } = {},
): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new EconomyError("지금은 인터넷을 쓸 수 없어요.", 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const search = init.query
    ? `?${Object.entries(init.query)
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join("&")}`
    : "";
  try {
    const response = await doFetch(`${DAILY_MBTI_API}${path}${search}`, {
      method: init.method ?? "GET",
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && typeof (payload as { detail?: unknown }).detail === "string"
          ? String((payload as { detail: string }).detail)
          : "잠시 문제가 생겼어요. 다시 해 볼까요?";
      throw new EconomyError(detail, response.status);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof EconomyError) throw error;
    throw new EconomyError("행동 방송을 불러오지 못했어요. 다시 해 볼까요?", 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDailyMbti(identity: Identity): Promise<DailyReport> {
  const payload = await request<unknown>("/today", {
    query: { nickname: identity.nickname, key: identity.key },
  });
  const report = normalizeReport(payload);
  rememberReport(report, identity.nickname);
  return report;
}

/** 화면이 아는 행동(마을 채팅·이웃 방문)을 하루 칸에 더합니다 — 실패는 조용히 넘깁니다. */
export async function trackDailyAction(
  action: DailyActionId,
  count = 1,
  identity: Identity | null = myIdentity(),
): Promise<DailyReport | null> {
  if (!identity) return null;
  try {
    const payload = await request<unknown>("/track", {
      method: "POST",
      body: {
        nickname: identity.nickname,
        key: identity.key,
        action,
        count: Math.max(1, Math.min(3, Math.round(count))),
      },
    });
    const report = normalizeReport(payload);
    rememberReport(report, identity.nickname);
    return report;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * 기기에 마지막 방송 기억 — 서버가 잠깐 안 닿아도 배지가 0으로 보이지 않게
 * ------------------------------------------------------------------ */

interface CachedReport {
  day: string;
  nickname: string;
  report: DailyReport;
}

export function rememberReport(report: DailyReport, nickname: string): void {
  try {
    const cached: CachedReport = { day: report.day, nickname, report };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cached));
  } catch {
    /* 저장을 못 해도 방송은 보여 줍니다 */
  }
}

export function cachedReport(nickname: string, day: string): DailyReport | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedReport;
    if (!parsed || parsed.nickname !== nickname || parsed.day !== day) return null;
    return normalizeReport(parsed.report);
  } catch {
    return null;
  }
}

/** KST 오늘 날짜 — 서버와 같은 날짜로 캐시를 맞춥니다. */
export function kstToday(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

/** 배지 문구 — `📺 오늘 행동 3/5` */
export function progressLabel(report: DailyReport | null): string {
  if (!report) return "📺 오늘 행동 –/5";
  const total = Math.min(report.total_actions, report.min_actions);
  return `📺 오늘 행동 ${total}/${report.min_actions}`;
}

/** 방송 아나운서 자막 — `오늘 태린 아바타님의 행동 MBTI는 [ISTJ · 한길 반장]입니다!` */
export function anchorLine(nickname: string, report: DailyReport): string {
  const who = nickname.trim() || "마을";
  const type = report.type || "?";
  const title = report.title || "이름 없는 용사";
  return `오늘 ${who} 아바타님의 행동 MBTI는 [${type} · ${title}]입니다!`;
}

/** 방송 준비 안내 — `오늘 마을 활동을 3번만 더 하면 … (현재 2/5회)` */
export function prepareLine(report: DailyReport): string {
  const need = Math.max(0, report.needed);
  const total = Math.min(report.total_actions, report.min_actions);
  return `방송 준비 중! 오늘 마을 활동을 ${need}번만 더 하면 나의 행동 MBTI 방송이 열려요 (현재 ${total}/${report.min_actions}회)`;
}

/** 요일 이름 — 지난 7일 줄에 씁니다 */
export function weekdayLabel(day: string): string {
  const parsed = new Date(`${day}T00:00:00+09:00`);
  if (Number.isNaN(parsed.getTime())) return day.slice(5);
  return ["일", "월", "화", "수", "목", "금", "토"][parsed.getDay()];
}

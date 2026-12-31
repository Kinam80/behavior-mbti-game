/**
 * 📊 태린이 지도 — 접속 현황 보내기 · 관리자 통계 읽기.
 *
 * 화면이 열려 있는 동안 35초마다 조용히 `POST /api/taerin/presence/ping` 을 보냅니다.
 * 서버는 마지막 ping 이 90초 안인 세션을 '지금 접속 중'으로 세고, 한국 시간 하루에 들어온
 * 세션 수를 '오늘 방문자'로 셉니다. 숫자는 **관리자만** 볼 수 있고(`/stats`), ping 응답에는
 * 숫자가 실리지 않습니다.
 *
 * 조용함이 규칙입니다 — 서버가 꺼져 있거나 광고 차단기가 막아도 화면·소리·걷기에
 * 아무 일도 일어나지 않아야 하므로 모든 오류를 삼킵니다.
 */

import { useEffect } from "react";
import { BOARDS_API_BASE } from "./taerinBoards";
import { todayKey } from "./storage";

export const PRESENCE_API = `${BOARDS_API_BASE}/api/taerin/presence`;

/** ping 주기 — 서버가 보는 90초 창 안에 두 번은 들어가야 잠깐 끊겨도 접속 중으로 남습니다. */
export const PING_INTERVAL_MS = 35_000;

/**
 * 🧪 라이브 점검·자동화 브라우저인가(v3.9.2) — 방문자 카운터에서 뺍니다.
 *
 * 2026-12-14 사용자 요청: "앞으로 Playwright 같은 자동 검사로 들어오는 접속은
 * 방문자 숫자에 안 들어가게 해 달라. 이미 쌓인 숫자는 건드리지 말고."
 *
 * 판단 기준은 둘입니다.
 * 1. `navigator.webdriver === true` — Playwright·Puppeteer 가 띄운 브라우저
 * 2. 주소에 `?qa=1` (또는 해시 `#/...?qa=1`) — 내가 일부러 켠 점검 모드
 */
export function isQaVisit(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (typeof navigator !== "undefined" && navigator.webdriver === true) return true;
  } catch {
    /* webdriver 를 못 읽어도 주소로 계속 판단 */
  }
  try {
    const search = new URLSearchParams(window.location.search || "");
    if (search.get("qa") === "1") return true;
    const hash = window.location.hash || "";
    const query = hash.split("?")[1] ?? "";
    if (new URLSearchParams(query).get("qa") === "1") return true;
  } catch {
    /* 주소를 못 읽으면 일반 방문으로 둡니다 */
  }
  return false;
}

/** 세션 id 를 기기에 남기는 자리 — 날이 바뀌면 새 세션으로 다시 셉니다. */
export const PRESENCE_STORAGE_KEY = "taerin:presence:v1";

export interface PresenceSession {
  /** 클라이언트가 만든 임의 세션 id (영문·숫자) */
  id: string;
  /** 세션을 만든 날(YYYY-MM-DD, 기기 시간대) */
  day: string;
}

export interface PresenceDay {
  day: string;
  visitors: number;
  pageviews: number;
}

export interface PresencePageRow {
  page: string;
  hits: number;
}

export interface PresenceStats {
  concurrent: number;
  todayVisitors: number;
  todayPageviews: number;
  todayPages: PresencePageRow[];
  daily: PresenceDay[];
  avatars: number | null;
  activeRooms: number;
  rooms: { lounge: number; world: number };
}

/** 화면 이름 → 사람이 읽는 이름. 모르는 이름은 그대로 보여 줍니다. */
export const PRESENCE_PAGE_LABELS: Record<string, string> = {
  home: "3D 마을 (첫 화면)",
  taerin: "태린이의 비밀 놀이터",
  world: "3D 마을",
  "taerin-lounge": "휴게실",
  "taerin-school": "학교",
  "taerin-study": "독서실",
  "taerin-avatar": "아바타 공방",
  "taerin-home": "마이홈",
  "taerin-color": "색깔 MBTI",
  light: "행동 MBTI 라이트(#/light)",
  deep: "심층 MBTI(#/deep)",
  survival: "서바이벌 MBTI",
  kids: "어린이 테스트",
  mz: "MZ 테스트",
  about: "소개",
  privacy: "개인정보",
  contact: "문의",
  unknown: "기타",
};

export function presencePageLabel(page: string): string {
  return PRESENCE_PAGE_LABELS[page] ?? page;
}

function randomId(length = 18): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  try {
    const bytes = new Uint8Array(length);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      crypto.getRandomValues(bytes);
      for (const byte of bytes) out += alphabet[byte % alphabet.length];
      return out;
    }
  } catch {
    /* 아래 Math.random 으로 */
  }
  for (let index = 0; index < length; index += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function readStoredSession(): PresenceSession | null {
  try {
    const raw = window.localStorage.getItem(PRESENCE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PresenceSession>;
    if (typeof parsed?.id !== "string" || typeof parsed?.day !== "string") return null;
    if (!/^[a-z0-9]{6,64}$/.test(parsed.id)) return null;
    return { id: parsed.id, day: parsed.day };
  } catch {
    return null;
  }
}

/**
 * 이 기기의 세션 id — 같은 날에는 그대로, 날이 바뀌면 새로 만듭니다.
 * (하루 방문자를 '브라우저 수'로 세되, 자정을 넘겨도 새 방문으로 잡히게)
 */
export function presenceSession(now: number = Date.now()): PresenceSession {
  const day = todayKey(now);
  const stored = readStoredSession();
  if (stored && stored.day === day) return stored;
  const session: PresenceSession = { id: randomId(), day };
  try {
    window.localStorage.setItem(PRESENCE_STORAGE_KEY, JSON.stringify(session));
  } catch {
    /* 저장을 못 해도 이번 화면은 그 id 로 보냅니다 */
  }
  return session;
}

/** ping 한 번 — 실패는 조용히 지나갑니다(화면을 방해하지 않음). */
export async function sendPresencePing(
  sessionId: string,
  page: string,
  view: string,
): Promise<boolean> {
  if (typeof fetch !== "function") return false;
  try {
    const response = await fetch(`${PRESENCE_API}/ping`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, page, view, qa: isQaVisit() }),
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** 화면이 열려 있는 동안 ping 을 보내는 훅 — 화면(경로)이 바뀌면 조회수도 한 번 더. */
export function useTaerinPresence(page: string): void {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    /* 테스트(vitest)에서는 실제 서버로 나가지 않습니다 — 다른 테스트가 가짜 fetch 로
       서버를 대신하고 "진짜 api.hancum.com 은 부르지 않는다"를 지키기 위해서입니다.
       ping 자체는 sendPresencePing 단위 테스트가 검사합니다. */
    if (import.meta.env?.MODE === "test") return;
    /* 🧪 라이브 점검·자동화 브라우저는 ping 을 아예 보내지 않습니다 — 방문자 숫자를 건드리지 않게. */
    if (isQaVisit()) return;
    const session = presenceSession();
    /** 이 화면을 연 표식 — 새로고침·다시 들어와도 조회수가 한 번 더 올라갑니다. */
    const view = randomId(12);
    let stopped = false;

    const ping = () => {
      if (stopped) return;
      if (document.visibilityState === "hidden") return;
      void sendPresencePing(session.id, page, view);
    };

    ping();
    const timer = window.setInterval(ping, PING_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState !== "hidden") ping();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [page]);
}

export class PresenceAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "PresenceAuthError";
    this.status = status;
  }
}

interface RawStats {
  concurrent?: number;
  today_visitors?: number;
  today_pageviews?: number;
  today_pages?: { page?: string; hits?: number }[];
  daily?: { day?: string; visitors?: number; pageviews?: number }[];
  avatars?: number | null;
  active_rooms?: number;
  rooms?: { lounge?: number; world?: number; total?: number };
}

function toCount(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
}

/**
 * 관리자 통계 읽기 — 관리자 열쇠가 없거나 틀리면 `PresenceAuthError`(401/403).
 * 서버는 헤더만 받으므로 비밀번호가 주소·기록에 남지 않습니다.
 */
export async function fetchPresenceStats(
  adminPass: string,
  signal?: AbortSignal,
): Promise<PresenceStats> {
  if (typeof fetch !== "function") throw new Error("이 브라우저에서는 통계를 읽을 수 없어요.");
  const response = await fetch(`${PRESENCE_API}/stats`, {
    headers: { "X-Admin-Pass": adminPass },
    signal,
  });
  if (response.status === 401 || response.status === 403) {
    throw new PresenceAuthError("관리자만 볼 수 있어요.", response.status);
  }
  if (!response.ok) throw new Error(`통계를 읽지 못했어요 (${response.status})`);

  const raw = (await response.json()) as RawStats;
  const daily = Array.isArray(raw.daily)
    ? raw.daily.map((row) => ({
        day: String(row?.day ?? ""),
        visitors: toCount(row?.visitors),
        pageviews: toCount(row?.pageviews),
      }))
    : [];
  return {
    concurrent: toCount(raw.concurrent),
    todayVisitors: toCount(raw.today_visitors),
    todayPageviews: toCount(raw.today_pageviews),
    todayPages: Array.isArray(raw.today_pages)
      ? raw.today_pages.map((row) => ({
          page: String(row?.page ?? "unknown"),
          hits: toCount(row?.hits),
        }))
      : [],
    daily,
    avatars: raw.avatars === null || raw.avatars === undefined ? null : toCount(raw.avatars),
    activeRooms: toCount(raw.active_rooms ?? raw.rooms?.total),
    rooms: { lounge: toCount(raw.rooms?.lounge), world: toCount(raw.rooms?.world) },
  };
}

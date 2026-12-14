/**
 * 🛡️ 태린이 마을 관리실 — 서버 `/api/taerin/admin/*` 와 이야기하는 곳.
 *
 * 관리자 인증은 `X-Admin-Pass` 헤더 하나입니다(기본 키 `123`, 비밀번호를 바꾸면 새 값).
 * 키 값은 화면 코드에 박지 않고, 아바타를 열 때 입력한 값(이번 탭 세션)을 그대로 씁니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";

export const ADMIN_API = `${BOARDS_API_BASE}/api/taerin/admin`;

export class AdminError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AdminError";
    this.status = status;
  }
}

async function adminRequest<T>(
  path: string,
  pass: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new AdminError("지금은 인터넷을 쓸 수 없어요.", 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await doFetch(`${ADMIN_API}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "X-Admin-Pass": pass,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && typeof (payload as { detail?: unknown }).detail === "string"
          ? String((payload as { detail: string }).detail)
          : "관리실에 닿지 못했어요";
      throw new AdminError(detail, response.status);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof AdminError) throw error;
    throw new AdminError("관리실 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

export interface AdminOverview {
  ok: boolean;
  reports: { open: number; total: number };
  sanctions: { banned: number; muted: number };
  password_changed: boolean;
  wallets?: Record<string, number>;
  actions: AdminAction[];
}

export interface AdminAction {
  id: number;
  action: string;
  target: string;
  amount: number;
  note: string;
  created_at: string;
}

export interface AdminReport {
  id: number;
  kind: string;
  home: string;
  target: string;
  ref_id: number;
  author: string;
  body: string;
  reason: string;
  note: string;
  reporter: string;
  status: string;
  created_at: string;
}

export type SanctionAction = "mute_24h" | "reset_avatar" | "ban" | "unban";

export async function adminOverview(pass: string): Promise<AdminOverview> {
  return adminRequest<AdminOverview>("/overview", pass);
}

export async function fetchReports(pass: string, status = "open"): Promise<{
  ok: boolean;
  status: string;
  reports: AdminReport[];
  open: number;
}> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new AdminError("지금은 인터넷을 쓸 수 없어요.", 0);
  const response = await doFetch(
    `${ADMIN_API}/reports?status=${encodeURIComponent(status)}`,
    { headers: { "X-Admin-Pass": pass } },
  );
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && typeof (payload as { detail?: unknown }).detail === "string"
        ? String((payload as { detail: string }).detail)
        : "신고 목록을 읽지 못했어요";
    throw new AdminError(detail, response.status);
  }
  return payload as { ok: boolean; status: string; reports: AdminReport[]; open: number };
}

export async function adminStars(
  pass: string,
  nickname: string,
  amount: number,
  note = "",
): Promise<{ ok: boolean; nickname: string; delta: number; before: number; after: number }> {
  return adminRequest("/stars", pass, {
    method: "POST",
    body: { nickname, amount, note },
  });
}

export async function adminSanction(
  pass: string,
  nickname: string,
  action: SanctionAction,
  note = "",
  reportId = 0,
): Promise<Record<string, unknown>> {
  return adminRequest("/sanction", pass, {
    method: "POST",
    body: { nickname, action, note, report_id: reportId },
  });
}

export async function adminPassword(
  pass: string,
  current: string,
  next: string,
): Promise<{ ok: boolean; message: string }> {
  return adminRequest("/password", pass, {
    method: "POST",
    body: { current, new: next },
  });
}

export async function adminReportStatus(
  pass: string,
  reportId: number,
  status: "open" | "held" | "closed",
): Promise<{ ok: boolean; id: number; status: string }> {
  return adminRequest(`/reports/${reportId}`, pass, {
    method: "POST",
    body: { status },
  });
}

export async function adminActions(pass: string): Promise<{
  ok: boolean;
  actions: AdminAction[];
}> {
  return adminRequest("/actions", pass, { method: "GET" });
}

/* ---------------- 👥 v3.9.2 — 닉네임 목록 · 🔑 접속 키 초기화 ---------------- */

export interface AdminAvatar {
  nickname: string;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
  has_recovery: boolean;
}

/** 관리실 — 만들어 둔 닉네임 목록(접속 키는 서버도 보내지 않습니다). */
export async function adminAvatarList(pass: string): Promise<{
  ok: boolean;
  avatars: AdminAvatar[];
  total: number;
  reset_key: string;
}> {
  return adminRequest("/avatars", pass, { method: "GET" });
}

/**
 * 🔑 접속 키 초기화 — 아는 사람이 키를 잊었을 때 **`1111`** 로 되돌립니다.
 * 계정(아바타·별·집)은 그대로 두고 키만 바뀝니다.
 */
export async function adminResetAvatarKey(
  pass: string,
  nickname: string,
): Promise<{ ok: boolean; nickname: string; reset_key: string; message: string }> {
  return adminRequest("/avatars/key-reset", pass, {
    method: "POST",
    body: { nickname },
  });
}

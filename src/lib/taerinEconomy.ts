/**
 * ⭐ 태린이 마을 — 별(재화)·출석부·상점·마이홈·편지 서버와 이야기하는 곳.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/economy|shop|home|mail`
 * - 로그인 없음: **아바타 닉네임 + 접속 키**(아바타를 저장할 때 쓴 그 키)로 확인합니다.
 * - 별은 아주 조금씩만 벌립니다(출석 1개 · 7일 연속 +3 · 건물 첫 이용 1개 · 업적 하루 3개까지).
 * - 서버에 닿지 못해도 화면이 죽지 않게 모든 호출은 `EconomyError` 로 감싸 돌려줍니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { recallAvatarKey, recallAvatarName } from "./taerinAvatar";

export const ECONOMY_API = `${BOARDS_API_BASE}/api/taerin`;

export type ItemSlot = "wallpaper" | "floor" | "furniture" | "music" | "snack" | "cosmetic";
export type ItemCurrency = "star" | "friendship";

export interface EconomyItem {
  id: string;
  name: string;
  emoji: string;
  slot: ItemSlot;
  source: string;
  price: number;
  desc?: string;
  /** 음악만 — `public/taerin-audio/bgm/` 안의 파일 이름 */
  file?: string;
  qty?: number;
  from?: string;
  basic?: boolean;
  /** v3.7.0 — 화폐(⭐ 별 / ⭐ 친구 별) · 코디 칸 · 1+1 커플 */
  currency?: ItemCurrency;
  part?: string;
  value?: string;
  pair?: boolean;
  group?: string;
  /** 가구만 — 방 안에서 차지하는 칸(칸 기준; 보이는 크기는 3D 쪽 0.55배) */
  w?: number;
  h?: number;
}

export interface Attendance {
  today: string;
  month: string;
  days: string[];
  attended_today: boolean;
  streak: number;
  best_streak: number;
  reward: number;
  streak_days: number;
  streak_bonus: number;
  next_bonus_in: number;
}

export interface Wallet {
  nickname: string;
  stars: number;
  earned_total: number;
  spent_total: number;
  streak: number;
  best_streak: number;
  attended_today: boolean;
  today_stars: number;
  attendance: Attendance;
  buildings: Record<string, boolean>;
  achievements_today: { stars: number; cap: number; by_kind: Record<string, number> };
  inventory: EconomyItem[];
}

export interface PlacedFurniture {
  item: string;
  x: number;
  y: number;
  /** 0/90/180/270 — 90·270 이면 차지 칸의 가로·세로가 바뀝니다. */
  rot?: number;
}

export interface RoomInfo {
  level: number;
  name: string;
  desc: string;
  terrace: boolean;
}

export interface HomeState {
  nickname: string;
  wallpaper: string;
  floor: string;
  bgm: string;
  furniture: PlacedFurniture[];
  /** 방 단계 — 1: 10×10 원룸, 2: 14×14 + 테라스 */
  room_level?: number;
  room?: RoomInfo;
  /** 손님을 받는 집인지(주인만 바꿀 수 있어요) */
  allow_visit?: boolean;
  inventory?: EconomyItem[];
  grid?: { cols: number; rows: number; max_furniture?: number; level?: number; terrace?: boolean };
  updated_at?: string;
}

export interface GuestbookEntry {
  id: number;
  home: string;
  author: string;
  message: string;
  created_at: string;
}

export interface MailLetter {
  id: number;
  sender: string;
  recipient: string;
  title: string;
  body: string;
  item: EconomyItem | null;
  read: boolean;
  claimed: boolean;
  created_at: string;
}

export interface ShopCounter {
  id: string;
  name: string;
  emoji: string;
  hint: string;
  items: EconomyItem[];
}

export interface ShopCatalog {
  counters: ShopCounter[];
  basic: EconomyItem[];
  grid: { cols: number; rows: number; max_furniture: number };
}

export interface Identity {
  nickname: string;
  key: string;
}

/** 이 기기에 저장된 내 아바타 이름 + 접속 키 (없으면 null) */
export function myIdentity(): Identity | null {
  const nickname = recallAvatarName().trim();
  const key = recallAvatarKey().trim();
  if (!nickname || !key) return null;
  return { nickname, key };
}

export class EconomyError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "EconomyError";
    this.status = status;
  }
}

const TIMEOUT_MS = 12000;

function query(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
}

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; query?: Record<string, string> } = {},
): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new EconomyError("지금은 인터넷을 쓸 수 없어요.", 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const search = init.query ? `?${query(init.query)}` : "";
  try {
    const response = await doFetch(`${ECONOMY_API}${path}${search}`, {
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
    throw new EconomyError("별 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ *
 * 지갑 — 상단 바와 여러 화면이 같이 보는 값이라 작은 저장소로 둡니다.
 * ------------------------------------------------------------------ */

let cachedWallet: Wallet | null = null;
const walletListeners = new Set<(wallet: Wallet | null) => void>();

export function getCachedWallet(): Wallet | null {
  return cachedWallet;
}

export function setCachedWallet(wallet: Wallet | null): void {
  cachedWallet = wallet;
  for (const listener of walletListeners) listener(wallet);
}

export function subscribeWallet(listener: (wallet: Wallet | null) => void): () => void {
  walletListeners.add(listener);
  return () => walletListeners.delete(listener);
}

export async function fetchWallet(identity: Identity): Promise<Wallet> {
  const wallet = await request<Wallet>("/economy/wallet", {
    query: { nickname: identity.nickname, key: identity.key },
  });
  setCachedWallet(wallet);
  return wallet;
}

export interface AttendanceResult {
  ok: boolean;
  awarded: boolean;
  already: boolean;
  stars_awarded: number;
  bonus?: number;
  streak: number;
  wallet: Wallet;
}

export async function checkAttendance(identity: Identity): Promise<AttendanceResult> {
  const result = await request<AttendanceResult>("/economy/attendance", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
  if (result.wallet) void fetchWallet(identity).catch(() => undefined);
  return result;
}

export interface VisitResult {
  ok: boolean;
  awarded: boolean;
  first_visit: boolean;
  stars_awarded: number;
  building?: string;
  wallet: Wallet;
}

export async function reportBuildingVisit(
  identity: Identity,
  building: string,
): Promise<VisitResult> {
  const result = await request<VisitResult>("/economy/building-visit", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, building },
  });
  if (result.awarded) void fetchWallet(identity).catch(() => undefined);
  return result;
}

export interface AchievementResult {
  ok: boolean;
  awarded: boolean;
  stars_awarded: number;
  reason?: string;
  wallet?: Wallet;
}

export async function reportAchievement(
  identity: Identity,
  kind: "school" | "study" | "game",
  extra: { score?: number; level?: number } = {},
): Promise<AchievementResult> {
  const result = await request<AchievementResult>("/economy/achievement", {
    method: "POST",
    body: {
      nickname: identity.nickname,
      key: identity.key,
      kind,
      score: extra.score ?? 0,
      level: extra.level ?? 0,
    },
  });
  if (result.awarded) void fetchWallet(identity).catch(() => undefined);
  return result;
}

/* ------------------------------------------------------------------ 상점 */
export async function fetchShop(): Promise<ShopCatalog> {
  return request<ShopCatalog>("/shop");
}

export interface BuyResult {
  ok: boolean;
  bought: boolean;
  reason?: string;
  item?: EconomyItem;
  wallet: Wallet;
}

export async function buyItem(identity: Identity, itemId: string): Promise<BuyResult> {
  const result = await request<BuyResult>("/shop/buy", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, item_id: itemId },
  });
  if (result.bought) {
    // 별이 바로 줄어든 것이 보이도록 먼저 맞춰 두고, 서버 값으로 다시 확인합니다.
    if (cachedWallet) {
      setCachedWallet({
        ...cachedWallet,
        stars: result.wallet?.stars ?? cachedWallet.stars,
        spent_total: result.wallet?.spent_total ?? cachedWallet.spent_total,
      });
    }
    void fetchWallet(identity).catch(() => undefined);
  }
  return result;
}

/* ------------------------------------------------------------------ 마이홈 */
/** 내 집은 접속 키를 함께 보냅니다 — 방문을 잠가 둬도 주인은 열어 볼 수 있게. */
export async function fetchHome(nickname: string, key = ""): Promise<HomeState> {
  return request<HomeState>(`/home/${encodeURIComponent(nickname)}`, {
    query: key ? { key } : undefined,
  });
}

export async function saveHome(
  identity: Identity,
  home: Omit<HomeState, "nickname" | "inventory" | "grid">,
): Promise<HomeState> {
  return request<HomeState>(`/home/${encodeURIComponent(identity.nickname)}`, {
    method: "PUT",
    body: {
      key: identity.key,
      wallpaper: home.wallpaper,
      floor: home.floor,
      bgm: home.bgm,
      furniture: home.furniture,
      allow_visit: home.allow_visit ?? null,
    },
  });
}

/** 🔓/🔒 방문 열림 토글 — 꾸미던 내용은 건드리지 않습니다. */
export async function setVisitAllowed(
  identity: Identity,
  allowVisit: boolean,
): Promise<{ ok: boolean; nickname: string; allow_visit: boolean }> {
  return request(`/home/${encodeURIComponent(identity.nickname)}/visit`, {
    method: "POST",
    body: { key: identity.key, allow_visit: allowVisit },
  });
}

/** 🌊 파도타기 — 방문을 열어 둔 남의 집 하나. 열린 집이 없으면 404 오류입니다. */
export async function fetchRandomHome(exclude: string): Promise<HomeState> {
  return request<HomeState>("/home/random/visit", { query: { exclude } });
}

/** 🏠 방 넓히기 — 별(⭐)을 내고 1단계(10×10) → 2단계(14×14 + 테라스). */
export async function upgradeRoom(
  identity: Identity,
  level = 2,
): Promise<{ ok: boolean; upgraded: boolean; room_level: number; grid: HomeState["grid"]; wallet: Wallet }> {
  const result = await request<{
    ok: boolean;
    upgraded: boolean;
    room_level: number;
    grid: HomeState["grid"];
    wallet: Wallet;
  }>(`/home/${encodeURIComponent(identity.nickname)}/upgrade`, {
    method: "POST",
    body: { key: identity.key, level },
  });
  if (result.wallet) setCachedWallet(result.wallet);
  return result;
}

/* ------------------------------------------------------------------ 🚨 신고 */
export async function sendReport(
  identity: Identity,
  report: { kind: "guestbook" | "mail"; home?: string; refId: number; reason: string; note?: string },
): Promise<{ ok: boolean; id: number; duplicate: boolean; message: string }> {
  return request("/report", {
    method: "POST",
    body: {
      nickname: identity.nickname,
      key: identity.key,
      kind: report.kind,
      home: report.home ?? "",
      ref_id: report.refId,
      reason: report.reason,
      note: report.note ?? "",
    },
  });
}

export interface ReportState {
  ok: boolean;
  nickname: string;
  muted_until: string;
  muted_left: number;
  banned: boolean;
}

/** 내 제재 상태 — 24시간 침묵·차단이면 화면에 안내를 띄웁니다. */
export async function fetchReportState(identity: Identity): Promise<ReportState> {
  return request<ReportState>("/report/state", {
    query: { nickname: identity.nickname, key: identity.key },
  });
}

/* ------------------------------------------------------------------ 📝 방명록 */
export async function fetchGuestbook(
  nickname: string,
  key = "",
): Promise<{ ok: boolean; nickname: string; allow_visit: boolean; is_owner: boolean; entries: GuestbookEntry[] }> {
  return request("/home/" + encodeURIComponent(nickname) + "/guestbook", {
    query: key ? { key } : undefined,
  });
}

export async function writeGuestbook(
  identity: Identity,
  home: string,
  message: string,
): Promise<{ ok: boolean; entry: GuestbookEntry }> {
  return request(`/home/${encodeURIComponent(home)}/guestbook`, {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, message },
  });
}

export async function deleteGuestbook(
  identity: Identity,
  home: string,
  entryId: number,
): Promise<{ ok: boolean; deleted: number }> {
  return request(`/home/${encodeURIComponent(home)}/guestbook/${entryId}`, {
    method: "DELETE",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

/* ------------------------------------------------------------------ 편지 */
export async function fetchInbox(identity: Identity, mark = false): Promise<{
  ok: boolean;
  nickname: string;
  unread: number;
  letters: MailLetter[];
}> {
  return request("/mail/inbox", {
    query: { nickname: identity.nickname, key: identity.key, mark: mark ? "true" : "false" },
  });
}

export async function fetchMailCount(identity: Identity): Promise<{ total: number; unread: number }> {
  return request("/mail/count", {
    query: { nickname: identity.nickname, key: identity.key },
  });
}

export async function sendMail(
  identity: Identity,
  letter: { to: string; title: string; body: string; itemId?: string },
): Promise<{ ok: boolean; id: number }> {
  return request("/mail/send", {
    method: "POST",
    body: {
      nickname: identity.nickname,
      key: identity.key,
      to: letter.to,
      title: letter.title,
      body: letter.body,
      item_id: letter.itemId ?? "",
    },
  });
}

/** 📮 받은 편지 지우기 (v3.9.9) — 아직 받지 않은 선물은 보낸 사람 가방으로 돌아갑니다. */
export async function deleteMail(
  identity: Identity,
  mailId: number,
): Promise<{ ok: boolean; deleted: boolean; returned_item?: EconomyItem | null; counts?: { total: number; unread: number } }> {
  return request("/mail/delete", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, mail_id: mailId },
  });
}

export async function claimMail(identity: Identity, mailId: number): Promise<{
  ok: boolean;
  claimed: boolean;
  reason?: string;
  item?: EconomyItem | null;
  wallet?: Wallet;
}> {
  const result = await request<{ ok: boolean; claimed: boolean; reason?: string; item?: EconomyItem | null }>(
    "/mail/claim",
    { method: "POST", body: { nickname: identity.nickname, key: identity.key, mail_id: mailId } },
  );
  if (result.claimed) void fetchWallet(identity).catch(() => undefined);
  return result;
}

/* ------------------------------------------------------------------ *
 * 게임·공부 화면에서 부르는 도우미 — 이름이 아바타와 같을 때만 별과 연결합니다.
 * ------------------------------------------------------------------ */

/** 아바타 이름과 그 화면에서 쓴 이름이 같을 때만 '내 별'로 칩니다. */
export function myGameIdentity(nickname?: string): Identity | null {
  const identity = myIdentity();
  if (!identity) return null;
  const used = (nickname ?? "").trim();
  if (used && used !== identity.nickname) return null;
  return identity;
}

/** 그 건물을 처음 이용했으면 별 1개 — 화면에 들어올 때 한 번 부릅니다. */
export async function claimBuildingStar(
  building: string,
  nickname?: string,
): Promise<VisitResult | null> {
  const identity = myGameIdentity(nickname);
  if (!identity) return null;
  try {
    const result = await reportBuildingVisit(identity, building);
    if (result.awarded) {
      announceStarReward(result.stars_awarded, `${buildingLabel(building)}에 처음 왔어요`);
    }
    return result;
  } catch {
    // 서버에 닿지 못해도 화면은 그대로 — 다음에 다시 시도합니다.
    return null;
  }
}

/** 학교 만점·독서실 최고 단계·게임 1등 — 별을 받았을 때만 축하 팝업을 띄웁니다. */
export async function claimAchievement(
  kind: "school" | "study" | "game",
  extra: { score?: number; level?: number } = {},
  nickname?: string,
): Promise<AchievementResult | null> {
  const identity = myGameIdentity(nickname);
  if (!identity) return null;
  try {
    const result = await reportAchievement(identity, kind, extra);
    if (result.awarded) {
      const label =
        kind === "school"
          ? "학교 시험 만점!"
          : kind === "study"
            ? `독서실 Lv.${extra.level ?? ""} 돌파!`
            : "게임 1등!";
      announceStarReward(result.stars_awarded, label);
    }
    return result;
  } catch {
    return null;
  }
}

function buildingLabel(building: string): string {
  const labels: Record<string, string> = {
    school: "학교",
    study: "독서실",
    lounge: "휴게실",
    color: "색깔 마을",
  };
  return labels[building] ?? "이 건물";
}

/* ------------------------------------------------------------------ *
 * ⭐ 별을 얻었어요! — 화면 어디서든 같은 축하 팝업이 뜨도록 이벤트로 알립니다.
 * ------------------------------------------------------------------ */

export const REWARD_EVENT = "taerin:reward";

export interface RewardDetail {
  emoji: string;
  title: string;
  label?: string;
}

export function announceReward(detail: RewardDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<RewardDetail>(REWARD_EVENT, { detail }));
}

/** ⭐ 별을 얻었을 때 — 화면 어디서든 같은 축하 팝업이 뜹니다. */
export function announceStarReward(amount: number, label = ""): void {
  announceReward({
    emoji: "⭐",
    title: amount > 0 ? `별 ${amount}개를 얻었어요!` : "별을 얻었어요!",
    label,
  });
}

/* ------------------------------------------------------------------ *
 * 출석 달력 — 이번 달 1일~말일을 7칸(일~토) 격자로.
 * ------------------------------------------------------------------ */
export interface CalendarCell {
  /** 날짜(1~31), 앞 빈 칸은 null */
  day: number | null;
  /** YYYY-MM-DD */
  key: string;
  attended: boolean;
  today: boolean;
  future: boolean;
}

export function monthCalendar(attendance: Attendance): CalendarCell[][] {
  const [yearText, monthText] = attendance.month.split("-");
  const year = Number(yearText) || new Date().getFullYear();
  const month = Number(monthText) || new Date().getMonth() + 1;
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const started = new Set(attendance.days);
  const cells: CalendarCell[] = [];
  for (let index = 0; index < first.getDay(); index += 1) {
    cells.push({ day: null, key: "", attended: false, today: false, future: false });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({
      day,
      key,
      attended: started.has(key),
      today: key === attendance.today,
      future: key > attendance.today,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, key: "", attended: false, today: false, future: false });
  }
  const rows: CalendarCell[][] = [];
  for (let index = 0; index < cells.length; index += 7) rows.push(cells.slice(index, index + 7));
  return rows;
}

/** 다음 보너스까지 남은 날 — 오늘 이미 출석했다면 그만큼 채워진 것으로 셉니다. */
export function bonusHint(attendance: Attendance): string {
  if (attendance.streak % attendance.streak_days === 0 && attendance.streak > 0) {
    return `🎉 ${attendance.streak_days}일 연속! 보너스 별 +${attendance.streak_bonus}개를 받았어요`;
  }
  const left = attendance.streak_days - (attendance.streak % attendance.streak_days);
  return `${left}일 더 출석하면 보너스 별 +${attendance.streak_bonus}개`;
}

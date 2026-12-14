/**
 * 🛡️ 태린이 마을 3단계 — 10분 웨이브 · 3단계 방어선 · 일일 소굴 토벌 · 평화 보호막 · 변신 · 검은별(★) 교환소 클라이언트.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/defense/*`
 * - 닉네임 + 접속 키는 아바타·별 지갑과 같은 것을 씁니다(`myIdentity()`).
 * - 서버가 닿지 않으면 **기본 카탈로그**(아래 FALLBACK)로 방어 패널을 먼저 그립니다.
 *   실제 강화·교환·보상은 서버가 필요합니다(서버가 보상을 정합니다).
 * - 웨이브 시계는 **서버 공통**입니다. 여기서는 받은 `next_wave_sec` 로 화면 타이머만 셉니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { EconomyError, myIdentity, type Identity } from "./taerinEconomy";

export const DEFENSE_API = `${BOARDS_API_BASE}/api/taerin/defense`;

/* ------------------------------------------------------------------ *
 * 타입
 * ------------------------------------------------------------------ */

export interface WaveClock {
  wave_number: number;
  period: number;
  duration: number;
  active: boolean;
  into_sec: number;
  ends_in: number;
  next_wave_sec: number;
  start_ts: number;
  next_ts: number;
  label: string;
}

export interface WaveMonster {
  id: string;
  name: string;
  emoji: string;
  look: string;
  hp: number;
  speed: number;
  dark: number;
  count?: number;
  slot?: number;
  desc?: string;
  /** 👑 보스 — 일반보다 크고 단단하며 아프게 때립니다(v3.5.2, 서버 응답에는 없을 수 있음) */
  boss?: boolean;
}

export interface DefenseCostItem {
  item: string;
  qty: number;
  name: string;
  emoji: string;
}

export interface DefenseLevel {
  level: number;
  name: string;
  atk: number;
  range: number;
  rate: number;
  cost_stars: number;
  cost_items: DefenseCostItem[];
  desc: string;
}

export interface DefenseLine {
  id: "police" | "swat" | "turret";
  name: string;
  emoji: string;
  short: string;
  desc: string;
  levels: DefenseLevel[];
  current: number;
  now: DefenseLevel;
  next: DefenseLevel | null;
  maxed: boolean;
}

export type DefenseLevels = { police: number; swat: number; turret: number };

export interface ShieldState {
  active: boolean;
  mode: "party" | "solo" | "none";
  mode_name: string;
  emoji: string;
  until: number;
  remaining_sec: number;
  hours: number;
}

export interface TransformForm {
  id: string;
  name: string;
  emoji: string;
  price: number;
  aura: string;
  accent: string;
  desc: string;
  accessory: "aura" | "wings" | "crown" | "shield";
  seconds: number;
}

export interface TransformState {
  id: string;
  active: boolean;
  paused: boolean;
  remaining_sec: number;
  until: number;
  form: TransformForm | null;
}

export interface GearBonus {
  atk: number;
  guard: number;
  dark: number;
  contribution: number;
}

export interface Equipment {
  weapon: string | null;
  armor: string | null;
  bonus: GearBonus;
}

export interface Gear {
  id: string;
  slot: "weapon" | "armor";
  name: string;
  emoji: string;
  price: number;
  look: string;
  atk: number;
  guard: number;
  dark: number;
  contribution: number;
  desc: string;
  color: string;
  glow: string;
}

export interface ShopEntry {
  id: string;
  kind: "potion" | "weapon" | "armor" | "furniture";
  name: string;
  emoji: string;
  price: number;
  desc: string;
  transform?: string;
  gear?: string;
  item?: string;
  atk?: number;
  guard?: number;
  dark?: number;
  contribution?: number;
}

export interface ShopSection {
  id: string;
  name: string;
  emoji: string;
  items: ShopEntry[];
}

export interface DefenseMaterial {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  qty: number;
}

export interface DefenseState {
  clock: WaveClock;
  wave_monsters: WaveMonster[];
  defenses: DefenseLine[];
  levels: DefenseLevels;
  total_levels: number;
  shield: ShieldState;
  dark_stars: number;
  transform: TransformState;
  equipment: Equipment;
  lair: { cleared_today: boolean; day: string; rewards: Record<string, { dark: number; items: Record<string, number> }> };
  materials: DefenseMaterial[];
  owned: Record<string, { kind: string; qty: number }>;
  badge: string;
  today?: { waves: number; kills: number; dark: number };
  /** 서버에서 받았는지(아니면 기본값) */
  live: boolean;
}

export interface ShopPayload {
  currency: { name: string; emoji: string; desc: string };
  sections: ShopSection[];
  items: ShopEntry[];
}

/* ------------------------------------------------------------------ *
 * 기본값 — 서버가 닿기 전에도 패널을 그릴 수 있게(규칙은 서버와 같은 값)
 * ------------------------------------------------------------------ */

export const FALLBACK_DEFENSE_LINES: Omit<DefenseLine, "current" | "now" | "next" | "maxed">[] = [
  {
    id: "police",
    name: "경찰 초소",
    emoji: "🚓",
    short: "경찰",
    desc: "마을 입구를 지키는 경찰이 서는 초소 — 첫 방어선입니다",
    levels: [
      { level: 0, name: "경비 없음", atk: 0, range: 0, rate: 0, cost_stars: 0, cost_items: [], desc: "아직 경찰이 서지 않아요" },
      { level: 1, name: "작은 초소", atk: 1, range: 8, rate: 1.6, cost_stars: 1, cost_items: [{ item: "log", qty: 2, name: "원목", emoji: "🪵" }], desc: "경찰 한 명이 입구를 지켜요" },
      { level: 2, name: "파출소", atk: 2, range: 9.5, rate: 1.3, cost_stars: 3, cost_items: [{ item: "plank", qty: 2, name: "판자", emoji: "🟫" }, { item: "iron-ingot", qty: 1, name: "철괴", emoji: "🔩" }], desc: "경찰 두 명이 번갈아 쏴요" },
      { level: 3, name: "기동 초소", atk: 3, range: 11, rate: 1.1, cost_stars: 5, cost_items: [{ item: "circuit", qty: 1, name: "회로 기판", emoji: "🧩" }, { item: "iron-ingot", qty: 2, name: "철괴", emoji: "🔩" }], desc: "기동대가 함께 나섭니다" },
    ],
  },
  {
    id: "swat",
    name: "특공대",
    emoji: "🥷",
    short: "특공대",
    desc: "두 번째 방어선 — 방패를 든 특공대가 길 한가운데를 막습니다",
    levels: [
      { level: 0, name: "대기 중", atk: 0, range: 0, rate: 0, cost_stars: 0, cost_items: [], desc: "특공대가 아직 오지 않았어요" },
      { level: 1, name: "특공대 1명", atk: 1, range: 7, rate: 1.5, cost_stars: 2, cost_items: [{ item: "plank", qty: 2, name: "판자", emoji: "🟫" }], desc: "방패로 한 번 막아 줘요" },
      { level: 2, name: "특공대 2명", atk: 2, range: 8.5, rate: 1.2, cost_stars: 4, cost_items: [{ item: "iron-ingot", qty: 2, name: "철괴", emoji: "🔩" }, { item: "copper-wire", qty: 1, name: "구리선", emoji: "🧵" }], desc: "두 명이 앞뒤로 서요" },
      { level: 3, name: "특공대 기동대", atk: 3, range: 10, rate: 1, cost_stars: 6, cost_items: [{ item: "circuit", qty: 2, name: "회로 기판", emoji: "🧩" }, { item: "glow-core", qty: 1, name: "발광 코어", emoji: "💡" }], desc: "빛나는 방패를 든 기동대" },
    ],
  },
  {
    id: "turret",
    name: "방어 포탑",
    emoji: "🔫",
    short: "포탑",
    desc: "세 번째 방어선 — 마을 안쪽에서 자동으로 쏘는 포탑입니다",
    levels: [
      { level: 0, name: "포탑 없음", atk: 0, range: 0, rate: 0, cost_stars: 0, cost_items: [], desc: "포탑을 아직 세우지 않았어요" },
      { level: 1, name: "나무 포탑", atk: 1, range: 9, rate: 1.7, cost_stars: 2, cost_items: [{ item: "stone", qty: 4, name: "석재", emoji: "🪨" }], desc: "돌을 쏘는 작은 포탑" },
      { level: 2, name: "철 포탑", atk: 2, range: 11, rate: 1.35, cost_stars: 4, cost_items: [{ item: "iron-ingot", qty: 2, name: "철괴", emoji: "🔩" }, { item: "glass", qty: 1, name: "강화 유리", emoji: "🪟" }], desc: "유리 조준경이 달린 포탑" },
      { level: 3, name: "번개 포탑", atk: 3, range: 13, rate: 1.05, cost_stars: 6, cost_items: [{ item: "cog", qty: 2, name: "정밀 톱니", emoji: "⚙️" }, { item: "glow-core", qty: 1, name: "발광 코어", emoji: "💡" }], desc: "번개를 모아 쏩니다" },
    ],
  },
];

export const FALLBACK_TRANSFORMS: TransformForm[] = [
  { id: "cyber-knight", name: "사이버 나이트", emoji: "🤖", price: 3, aura: "#57e0ff", accent: "#c9fbff", desc: "네온 갑옷이 감싸는 미래 기사", accessory: "aura", seconds: 600 },
  { id: "flame-guardian", name: "불꽃 수호자", emoji: "🔥", price: 3, aura: "#ff8a3d", accent: "#ffe066", desc: "불꽃 갈기가 타오르는 수호자", accessory: "crown", seconds: 600 },
  { id: "star-fairy", name: "별빛 요정", emoji: "🧚", price: 3, aura: "#b98bff", accent: "#ffe9a8", desc: "별가루 날개가 반짝이는 요정", accessory: "wings", seconds: 600 },
  { id: "frost-warden", name: "서리 파수꾼", emoji: "❄️", price: 4, aura: "#8fd8ff", accent: "#e8faff", desc: "서리 방패를 두른 얼음 파수꾼", accessory: "shield", seconds: 600 },
];

export const FALLBACK_GEAR: Gear[] = [
  { id: "weapon-steel-greatsword", slot: "weapon", name: "강철 대검", emoji: "🗡️", price: 12, look: "greatsword", atk: 2, guard: 0, dark: 0, contribution: 1, desc: "길고 묵직한 강철 검 — 웨이브에서 한 번에 더 세게 벱니다", color: "#d7dee8", glow: "#9fd8ff" },
  { id: "weapon-thunder-blade", slot: "weapon", name: "번개 검", emoji: "⚡", price: 18, look: "thunder", atk: 3, guard: 0, dark: 1, contribution: 1, desc: "번쩍이는 번개가 감긴 검 — 검은별을 조금 더 줍니다", color: "#8fe6ff", glow: "#ffe066" },
  { id: "armor-guardian-plate", slot: "armor", name: "수호자 갑옷", emoji: "🛡️", price: 14, look: "plate", atk: 0, guard: 2, dark: 0, contribution: 2, desc: "수호자의 단단한 판금 갑옷 — 웨이브 공헌도가 올라갑니다", color: "#9fb3d8", glow: "#cfe3ff" },
  { id: "armor-starlight-cape", slot: "armor", name: "별빛 망토", emoji: "🌌", price: 16, look: "cape", atk: 0, guard: 1, dark: 1, contribution: 2, desc: "별가루가 흐르는 망토 — 어깨에서 빛이 떨어집니다", color: "#4b4a86", glow: "#ffe9a8" },
];

export const FALLBACK_SHOP: ShopPayload = {
  currency: { name: "검은별", emoji: "★", desc: "웨이브 방어와 소굴 토벌로만 모으는 별" },
  sections: [
    {
      id: "potion",
      name: "10분 변신 물약",
      emoji: "🧪",
      items: FALLBACK_TRANSFORMS.map((form) => ({
        id: `potion:${form.id}`,
        kind: "potion" as const,
        transform: form.id,
        name: `${form.name} 물약`,
        emoji: form.emoji,
        price: form.price,
        desc: `${form.desc} · 쓰면 10분 동안 변신`,
      })),
    },
    {
      id: "gear",
      name: "무기 · 갑옷",
      emoji: "⚔️",
      items: FALLBACK_GEAR.map((gear) => ({
        id: `gear:${gear.id}`,
        kind: gear.slot,
        gear: gear.id,
        name: gear.name,
        emoji: gear.emoji,
        price: gear.price,
        desc: gear.desc,
        atk: gear.atk,
        guard: gear.guard,
        dark: gear.dark,
        contribution: gear.contribution,
      })),
    },
    {
      id: "furniture",
      name: "희귀 집 가구",
      emoji: "🏠",
      items: [
        { id: "home:defense-banner", kind: "furniture", item: "defense-banner", name: "수호의 깃발", emoji: "🚩", price: 8, desc: "마을을 지킨 기념으로 집에 세우는 깃발" },
        { id: "home:peace-lantern", kind: "furniture", item: "peace-lantern", name: "평화의 등불", emoji: "🏮", price: 6, desc: "보호막이 켜진 밤에 은은하게 빛나는 등불" },
      ],
    },
  ],
  items: [],
};
FALLBACK_SHOP.items = FALLBACK_SHOP.sections.flatMap((section) => section.items);

/** 12종 — 서버가 닿기 전 웨이브 미리보기(서버와 같은 순서) */
export const FALLBACK_MONSTERS: WaveMonster[] = [
  { id: "shadow-slime", name: "그림자 슬라임", emoji: "🟣", look: "slime", hp: 2, speed: 1.15, dark: 1 },
  { id: "dark-bat", name: "어둠 박쥐", emoji: "🦇", look: "bat", hp: 2, speed: 1.75, dark: 1 },
  { id: "thorn-boar", name: "가시 멧돼지", emoji: "🐗", look: "boar", hp: 3, speed: 1.35, dark: 1 },
  { id: "ghost-wolf", name: "유령 늑대", emoji: "🐺", look: "wolf", hp: 3, speed: 1.55, dark: 2 },
  { id: "stone-golem", name: "돌 골렘", emoji: "🗿", look: "golem", hp: 5, speed: 0.85, dark: 3 },
  { id: "spore-mushroom", name: "포자 버섯", emoji: "🍄", look: "mushroom", hp: 2, speed: 1, dark: 1 },
  { id: "scrap-robot", name: "고철 로봇", emoji: "🤖", look: "robot", hp: 4, speed: 1.05, dark: 2 },
  { id: "flame-imp", name: "불꽃 임프", emoji: "🔥", look: "imp", hp: 3, speed: 1.65, dark: 2 },
  { id: "crystal-crab", name: "수정 게", emoji: "🦀", look: "crab", hp: 4, speed: 1, dark: 2 },
  { id: "shadow-knight", name: "그림자 기사", emoji: "⚔️", look: "knight", hp: 5, speed: 1.2, dark: 3 },
  { id: "storm-spirit", name: "폭풍 정령", emoji: "⚡", look: "spark", hp: 3, speed: 1.8, dark: 2 },
  { id: "black-guardian", name: "검은 수호자", emoji: "🛡️", look: "guardian", hp: 6, speed: 0.95, dark: 4 },
];

export const FALLBACK_SHIELD_MODES = [
  { id: "party", name: "친구·접속자와 함께", short: "함께", emoji: "👥", hours: 24, desc: "소굴에 같이 들어가면 24시간 평화 보호막" },
  { id: "solo", name: "혼자 가기 (경찰 AI 동행)", short: "혼자", emoji: "🚓", hours: 12, desc: "경찰 AI와 둘이 가면 12시간 평화 보호막" },
] as const;

export const WAVE_PERIOD_SEC = 600;
export const WAVE_DURATION_SEC = 75;
/**
 * 2026-01-01 00:00 KST — 서버(`taerin_defense.WAVE_ANCHOR_TS`)와 **같은 기준점**.
 * 이 값이 같으면 서버가 닿지 않아도 화면이 계산한 웨이브 번호·시각이 서버와 일치합니다.
 */
export const WAVE_ANCHOR_TS = 1767193200;

/**
 * 🛡️ 현지 시계로 계산한 웨이브 시계(v3.5.0).
 * 2026-12-13 사용자 피드백: "웨이브 타이머가 10:00 에 멈춰 있다".
 * 원인: 서버 상태(방어 API)가 닿지 않으면 화면이 기본값(`10:00`)만 그리고 **초를 세지 않았습니다**.
 * 이제는 단말 시계로 10분마다(00·10·20·30·40·50분) 정확히 세고, 서버가 닿으면 그 값으로 맞춥니다.
 */
export function localWaveClock(nowMs: number = Date.now()): WaveClock {
  // 🕹️ v3.9.4 — 빈 값/NaN 이 들어와도 단말 시계로 폴백합니다(웨이브 번호가 NaN 이 되지 않게).
  const ts = (typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now()) / 1000;
  const index = Math.floor((ts - WAVE_ANCHOR_TS) / WAVE_PERIOD_SEC);
  const start = WAVE_ANCHOR_TS + index * WAVE_PERIOD_SEC;
  const into = ts - start;
  const nextTs = start + WAVE_PERIOD_SEC;
  const active = into < WAVE_DURATION_SEC;
  return {
    wave_number: index,
    period: WAVE_PERIOD_SEC,
    duration: WAVE_DURATION_SEC,
    active,
    into_sec: Math.floor(into),
    ends_in: active ? Math.max(0, Math.ceil(WAVE_DURATION_SEC - into)) : 0,
    next_wave_sec: Math.max(0, Math.ceil(nextTs - ts)),
    start_ts: start,
    next_ts: nextTs,
    label: localWaveLabel(index),
  };
}

/** 웨이브 이름 — 12종이 돌아가며 나오므로 12로 나눈 자리로 붙입니다(서버와 같은 규칙). */
export function localWaveLabel(index: number): string {
  return `${(index % 12) + 1}번째 습격`;
}

export function emptyDefenseState(): DefenseState {
  return {
    clock: {
      wave_number: 0,
      period: WAVE_PERIOD_SEC,
      duration: WAVE_DURATION_SEC,
      active: false,
      into_sec: 0,
      ends_in: 0,
      next_wave_sec: WAVE_PERIOD_SEC,
      start_ts: 0,
      next_ts: 0,
      label: "1바퀴 1번째 습격",
    },
    wave_monsters: fallbackComposition(0),
    defenses: FALLBACK_DEFENSE_LINES.map((line) => decorateLine(line, 0)),
    levels: { police: 0, swat: 0, turret: 0 },
    total_levels: 0,
    shield: { active: false, mode: "none", mode_name: "", emoji: "🛡️", until: 0, remaining_sec: 0, hours: 0 },
    dark_stars: 0,
    transform: { id: "", active: false, paused: false, remaining_sec: 0, until: 0, form: null },
    equipment: { weapon: null, armor: null, bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 } },
    lair: { cleared_today: false, day: "", rewards: { party: { dark: 6, items: {} }, solo: { dark: 4, items: {} } } },
    materials: [],
    owned: {},
    // 🕹️ v3.9.4 — 서버가 닿기 전에도 `10:00` 에 멈춘 글자 대신 **단말 시계**로 셉니다.
    badge: `🛡️ 다음 습격까지 ${formatCountdown(localWaveClock().next_wave_sec)}`,
    today: { waves: 0, kills: 0, dark: 0 },
    live: false,
  };
}

export function decorateLine(
  line: Omit<DefenseLine, "current" | "now" | "next" | "maxed">,
  current: number,
): DefenseLine {
  const level = Math.max(0, Math.min(line.levels.length - 1, current));
  return {
    ...line,
    current: level,
    now: line.levels[level],
    next: line.levels[level + 1] ?? null,
    maxed: level >= line.levels.length - 1,
  };
}

/**
 * 서버가 보낸 방어선 한 줄에 `now`·`next` 가 빠져 있어도 화면이 깨지지 않게 채웁니다.
 * (서버는 늘 함께 보내지만, 응답이 잘려도 마을 전체가 죽지 않아야 합니다.)
 */
export function ensureLine(line: DefenseLine, fallbackLevel: number): DefenseLine {
  const levels = Array.isArray(line.levels) && line.levels.length > 0 ? line.levels : [];
  if (levels.length === 0) {
    const base = FALLBACK_DEFENSE_LINES.find((entry) => entry.id === line.id) ?? FALLBACK_DEFENSE_LINES[0]!;
    return decorateLine(base, fallbackLevel);
  }
  const current = Math.max(0, Math.min(levels.length - 1, line.current ?? fallbackLevel));
  return {
    ...line,
    current: line.now ? line.current : current,
    now: line.now ?? levels[current]!,
    next: line.next === undefined ? levels[current + 1] ?? null : line.next,
    maxed: line.maxed ?? current >= levels.length - 1,
  };
}

/** 서버 없이도 같은 순서로 웨이브 무리를 그립니다(서버 규칙과 같은 식). */
export function fallbackComposition(waveNumber: number): WaveMonster[] {
  const base = ((waveNumber % 12) + 12) % 12;
  const count = Math.min(8, 5 + Math.floor(waveNumber / 8));
  const out: WaveMonster[] = [];
  for (let index = 0; index < count; index += 1) {
    const monster = FALLBACK_MONSTERS[(base + index * 3) % 12];
    out.push({ ...monster, count: 1, slot: index });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * 서버
 * ------------------------------------------------------------------ */

const TIMEOUT_MS = 12000;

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
    const response = await doFetch(`${DEFENSE_API}${path}${search}`, {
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
    throw new EconomyError("마을 방어 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

function normalizeState(raw: unknown): DefenseState {
  const empty = emptyDefenseState();
  if (!raw || typeof raw !== "object") return empty;
  const body = raw as Partial<DefenseState> & { defenses?: unknown };
  const levels = (body.levels ?? empty.levels) as DefenseLevels;
  const clockSafe = body.clock ?? localWaveClock();
  const lines = Array.isArray(body.defenses) && body.defenses.length === 3
    ? (body.defenses as DefenseLine[]).map((line) => ensureLine(line, levels[line.id] ?? 0))
    : FALLBACK_DEFENSE_LINES.map((line) => decorateLine(line, levels[line.id] ?? 0));
  return {
    ...empty,
    ...body,
    defenses: lines,
    levels,
    shield: body.shield ?? empty.shield,
    transform: body.transform ?? empty.transform,
    equipment: body.equipment ?? empty.equipment,
    lair: body.lair ?? empty.lair,
    materials: body.materials ?? [],
    owned: body.owned ?? {},
    clock: clockSafe,
    wave_monsters: body.wave_monsters?.length ? body.wave_monsters : fallbackComposition(clockSafe.wave_number ?? 0),
    // 🕹️ v3.9.4 — 빈 응답이 와도 `NaN:NaN` 대신 현지 시계로 다시 셉니다.
    badge: sanitizeWaveBadge(body.badge, clockSafe, body.shield ?? empty.shield),
    today: body.today ?? empty.today,
    live: true,
  } as DefenseState;
}

export function defenseIdentity(): Identity | null {
  return myIdentity();
}

export async function fetchDefenseState(identity: Identity): Promise<DefenseState> {
  const payload = await request<unknown>("/state", {
    query: { nickname: identity.nickname, key: identity.key },
  });
  return normalizeState(payload);
}

/** 서버가 닿지 않아도 패널을 그릴 수 있게 — 실패하면 기본값(보상·강화는 서버 필요). */
export async function loadDefenseState(identity: Identity | null): Promise<DefenseState> {
  if (!identity) return emptyDefenseState();
  try {
    return await fetchDefenseState(identity);
  } catch {
    return emptyDefenseState();
  }
}

export interface WaveResult {
  ok: boolean;
  wave_number: number;
  kills: number;
  score: number;
  dark_awarded: number;
  dark_stars: number;
  drops: { item: string; qty: number; name: string; emoji: string }[];
  message: string;
}

export async function completeWave(
  identity: Identity,
  waveNumber: number,
  kills: number,
): Promise<WaveResult> {
  return request<WaveResult>("/wave-complete", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, wave_number: waveNumber, kills },
  });
}

export interface UpgradeResult {
  ok: boolean;
  line: string;
  level: number;
  levels: DefenseLevels;
  defenses: DefenseLine[];
  stars: number;
  spent: { stars: number; items: DefenseCostItem[] };
  message: string;
}

export async function upgradeDefense(identity: Identity, line: string): Promise<UpgradeResult> {
  return request<UpgradeResult>("/upgrade", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, line },
  });
}

export interface LairResult {
  ok: boolean;
  mode: "party" | "solo";
  dark_awarded: number;
  dark_stars: number;
  shield: ShieldState;
  items: { item: string; qty: number; name: string; emoji: string }[];
  message: string;
}

export async function clearLair(identity: Identity, mode: "party" | "solo"): Promise<LairResult> {
  return request<LairResult>("/lair-clear", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, mode },
  });
}

export interface ExchangeResult {
  ok: boolean;
  item: ShopEntry;
  target: string;
  dark_stars: number;
  message: string;
}

export async function exchangeShopItem(identity: Identity, itemId: string): Promise<ExchangeResult> {
  return request<ExchangeResult>("/exchange", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, item: itemId },
  });
}

export interface TransformResult {
  ok: boolean;
  transform: TransformState;
  message: string;
}

export async function useTransformPotion(identity: Identity, formId: string): Promise<TransformResult> {
  return request<TransformResult>("/transform", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, form: formId },
  });
}

/** 🏠 3D 내 집에 들어갈 때 — 변신 남은 시간을 얼립니다. */
export async function pauseTransform(identity: Identity): Promise<TransformResult> {
  return request<TransformResult>("/transform-pause", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

/** 🏘️ 마을로 나올 때 — 얼려 둔 시간을 이어 줍니다. */
export async function resumeTransform(identity: Identity): Promise<TransformResult> {
  return request<TransformResult>("/transform-resume", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key },
  });
}

export interface EquipResult {
  ok: boolean;
  equipment: Equipment;
  message: string;
}

export async function equipGear(identity: Identity, slot: "weapon" | "armor", itemId: string): Promise<EquipResult> {
  return request<EquipResult>("/equip", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, slot, item: itemId },
  });
}

export async function fetchDefenseCatalog(): Promise<{ monsters: WaveMonster[]; transforms: TransformForm[]; gear: Gear[] }> {
  const payload = await request<{ monsters?: WaveMonster[]; transforms?: TransformForm[]; gear?: Gear[] }>("/catalog");
  return {
    monsters: payload.monsters?.length ? payload.monsters : FALLBACK_MONSTERS,
    transforms: payload.transforms?.length ? payload.transforms : FALLBACK_TRANSFORMS,
    gear: payload.gear?.length ? payload.gear : FALLBACK_GEAR,
  };
}

export async function fetchDefenseShop(): Promise<ShopPayload> {
  const payload = await request<Partial<ShopPayload>>("/shop");
  if (!payload.sections?.length) return FALLBACK_SHOP;
  return {
    currency: payload.currency ?? FALLBACK_SHOP.currency,
    sections: payload.sections,
    items: payload.items?.length ? payload.items : payload.sections.flatMap((section) => section.items),
  };
}

/* ------------------------------------------------------------------ *
 * 화면 도우미 — 시간·장비·보호막
 * ------------------------------------------------------------------ */

/**
 * 숫자가 아닌 값(빈 응답·`undefined`·`NaN`)이 왔을 때 화면에 보이는 글자.
 * 🕹️ v3.9.4 — `Math.floor(NaN)` 이 `NaN` 이라 타이머가 `NaN:NaN` 으로 보였습니다.
 */
export const NO_CLOCK = "--:--";

/** `520` → `08:40` (숫자가 아니면 `--:--`) */
export function formatCountdown(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return NO_CLOCK;
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/** `5400` → `1시간 30분`, `240` → `4분` (숫자가 아니면 `--:--`) */
export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return NO_CLOCK;
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}시간 ${minutes}분` : `${hours}시간`;
  if (minutes > 0) return `${minutes}분`;
  return `${total}초`;
}

/** 서버 시계를 이 기기의 시각으로 옮긴 타임라인 — 화면은 이 값으로 1초씩 셉니다. */
export interface WaveTimeline {
  waveNumber: number;
  /** 지금 습격 중인지 */
  active: boolean;
  /** 습격이 끝나는 시각(ms). active 가 아니면 0 */
  activeUntil: number;
  /** 다음 습격이 시작하는 시각(ms) */
  nextWaveAt: number;
}

export function timelineFromClock(clock: WaveClock, atMs: number = Date.now()): WaveTimeline {
  const now = typeof atMs === "number" && Number.isFinite(atMs) ? atMs : Date.now();
  const sec = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
  const nextWaveAt = now + sec(clock?.next_wave_sec, WAVE_PERIOD_SEC) * 1000;
  return {
    waveNumber: sec(clock?.wave_number, 0),
    active: Boolean(clock?.active),
    activeUntil: clock?.active ? now + sec(clock?.ends_in, 0) * 1000 : 0,
    nextWaveAt,
  };
}

/** 남은 초 — 습격 중이면 끝까지, 아니면 다음 습격까지 */
export function secondsLeft(timeline: WaveTimeline, nowMs: number): number {
  const target = timeline.active ? timeline.activeUntil : timeline.nextWaveAt;
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!Number.isFinite(target)) return 0;
  return Math.max(0, Math.round((target - now) / 1000));
}

/** 상단 배지 문구 — 보호막이면 평화, 아니면 습격 카운트다운 */
export function badgeText(state: DefenseState, timeline: WaveTimeline, nowMs: number): string {
  if (state.shield.active) {
    return `🕊️ 마을 평화 상태 · ${formatDuration(state.shield.remaining_sec)}`;
  }
  if (timeline.active) return `⚔️ 습격 중! ${formatCountdown(secondsLeft(timeline, nowMs))}`;
  return `🛡️ 다음 습격까지 ${formatCountdown(secondsLeft(timeline, nowMs))}`;
}

/**
 * 🕹️ v3.9.4 — 서버가 준 배지 글자에서 `NaN:NaN`·`undefined` 를 지웁니다.
 *
 * 2026-12-14 v3.9.3 테스트: 가짜 API 가 빈 응답을 주자 상단에 `다음 습격까지 NaN:NaN` 이
 * 그대로 보였습니다. 서버 글자를 그대로 믿지 않고, 숫자가 깨졌으면 **현지 시계로 다시 셉니다**.
 */
export function sanitizeWaveBadge(
  raw: unknown,
  clock: WaveClock | null | undefined,
  shield?: { active?: boolean; remaining_sec?: number } | null,
): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text && !/(NaN|undefined|Infinity|null)/.test(text)) return text;
  if (shield?.active) return `🕊️ 마을 평화 상태 · ${formatDuration(shield.remaining_sec)}`;
  if (clock?.active) return `⚔️ 습격 중! ${formatCountdown(clock.ends_in)}`;
  return `🛡️ 다음 습격까지 ${formatCountdown(clock?.next_wave_sec)}`;
}

/* ------------------------------------------------------------------ *
 * 장비 기억 — 마을·필드 어디서든 **손에 든 무기·갑옷**이 같도록
 * ------------------------------------------------------------------ */

const GEAR_KEY = "taerin:defense:gear";

const EMPTY_EQUIPMENT: Equipment = {
  weapon: null,
  armor: null,
  bonus: { atk: 0, guard: 0, dark: 0, contribution: 0 },
};

/** 지금 장비를 기기에 남깁니다(필드·집 화면이 새로 열려도 같은 무기를 듭니다). */
export function rememberEquipment(equipment: Equipment): void {
  try {
    window.localStorage.setItem(GEAR_KEY, JSON.stringify(equipment));
  } catch {
    /* 저장을 못 해도 이번 화면은 그대로 */
  }
}

/** 마지막으로 알던 장비 — 없으면 빈 장비 */
export function recallEquipment(): Equipment {
  try {
    const raw = window.localStorage.getItem(GEAR_KEY);
    if (!raw) return EMPTY_EQUIPMENT;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_EQUIPMENT;
    const body = parsed as Partial<Equipment>;
    return {
      weapon: typeof body.weapon === "string" ? body.weapon : null,
      armor: typeof body.armor === "string" ? body.armor : null,
      bonus: {
        atk: Number(body.bonus?.atk ?? 0) || 0,
        guard: Number(body.bonus?.guard ?? 0) || 0,
        dark: Number(body.bonus?.dark ?? 0) || 0,
        contribution: Number(body.bonus?.contribution ?? 0) || 0,
      },
    };
  } catch {
    return EMPTY_EQUIPMENT;
  }
}

/** 장비의 3D 무기 모양 — 없으면 기본 검 */
export function weaponLook(equipment: Equipment): "sword" | "greatsword" | "thunder" {
  const gear = FALLBACK_GEAR.find((entry) => entry.id === equipment.weapon);
  if (!gear) return "sword";
  return gear.look === "thunder" ? "thunder" : "greatsword";
}

/** 장비의 3D 갑옷 모양 — 없으면 null */
export function armorLook(equipment: Equipment): "plate" | "cape" | null {
  const gear = FALLBACK_GEAR.find((entry) => entry.id === equipment.armor);
  if (!gear) return null;
  return gear.look === "cape" ? "cape" : "plate";
}

export function gearById(id: string | null): Gear | undefined {
  if (!id) return undefined;
  return FALLBACK_GEAR.find((entry) => entry.id === id);
}

export function transformById(id: string | null): TransformForm | undefined {
  if (!id) return undefined;
  return FALLBACK_TRANSFORMS.find((entry) => entry.id === id);
}

export function shopById(id: string): ShopEntry | undefined {
  return FALLBACK_SHOP.items.find((entry) => entry.id === id);
}

/** 소굴 보상 미리보기 한 줄 */
export function lairRewardText(dark: number, items: Record<string, number>, hours: number): string {
  const count = Object.values(items).reduce((sum, qty) => sum + qty, 0);
  return `★${dark} + 재료 ${count}개 · 🕊️ ${hours}시간 보호막`;
}

/**
 * 🦸 태린이 마을 4단계 — 동네 주민 히어로 5종 클라이언트.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/heroes*`
 * - 닉네임 + 접속 키는 아바타·별 지갑·방어선과 같은 것을 씁니다(`myIdentity()`).
 * - 서버가 닿지 않으면 **기본 카탈로그**(아래 FALLBACK)로 도감을 먼저 그립니다.
 *   실제 영입·각성은 서버가 정합니다(값·조건·쿨타임을 서버가 확인).
 * - 각성하면 그 습격 보상에 **히어로 공헌**이 더해집니다(서버가 기록한 각성만 셈).
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { EconomyError, myIdentity, type Identity } from "./taerinEconomy";

export const HEROES_API = `${BOARDS_API_BASE}/api/taerin/heroes`;

export type HeroLook = "captain" | "teacher" | "librarian" | "painter" | "smith";
export type HeroSkillKind = "shockwave" | "laser" | "barrier" | "rainbow" | "hammer";

export interface HeroUnlock {
  stars: number;
  dark: number;
  defense_levels: number;
  waves: number;
}

export interface HeroSkill {
  id: string;
  name: string;
  emoji: string;
  kind: HeroSkillKind;
  damage: number;
  radius: number;
  contribution: number;
  kills: number;
  color: string;
  desc: string;
}

export interface Hero {
  id: string;
  name: string;
  emoji: string;
  title: string;
  building: string;
  building_emoji: string;
  role: string;
  look: HeroLook;
  color: string;
  accent: string;
  desc: string;
  quote: string;
  unlock: HeroUnlock;
  cooldown: number;
  skill: HeroSkill;
}

export interface HeroProgress {
  key: "stars" | "dark" | "defense_levels" | "waves";
  name: string;
  emoji: string;
  need: number;
  have: number;
  met: boolean;
  missing: number;
}

export interface HeroEntry extends Hero {
  unlocked: boolean;
  summons: number;
  /** 남은 쿨타임(초) — 0 이면 준비 완료 */
  cooldown_sec: number;
  ready: boolean;
  /** 이번 습격에 이미 나갔는지 */
  wave_used: boolean;
  /** 지금 각성할 수 있는지 (영입·쿨타임·이번 습격 모두 통과) */
  capable: boolean;
  progress: HeroProgress[];
  can_unlock: boolean;
}

export interface HeroesState {
  heroes: HeroEntry[];
  stars: number;
  dark_stars: number;
  defense_levels: number;
  waves_defended: number;
  unlocked: number;
  total: number;
  contribution_total: number;
  kills_total: number;
  wave_number: number;
  wave_active: boolean;
  live: boolean;
}

/* ------------------------------------------------------------------ *
 * 기본 카탈로그 — 서버와 **같은 값**(서버가 닿기 전 도감을 그립니다)
 * ------------------------------------------------------------------ */

export const FALLBACK_HEROES: Hero[] = [
  {
    id: "captain_han",
    name: "한 반장",
    emoji: "🛡️",
    title: "마을 경비대장",
    building: "경찰 초소",
    building_emoji: "🚓",
    role: "방패 돌진 & 충격파",
    look: "captain",
    color: "#2f5fa8",
    accent: "#ffd166",
    desc: "마을 입구를 지키는 경비대장 — 방패로 몬스터 줄을 밀어 버립니다",
    quote: "마을은 내가 지킨다!",
    unlock: { stars: 6, dark: 0, defense_levels: 1, waves: 0 },
    cooldown: 480,
    skill: {
      id: "shield-charge",
      name: "방패 충격파",
      emoji: "💥",
      kind: "shockwave",
      damage: 4,
      radius: 5.5,
      contribution: 2,
      kills: 1,
      color: "#ffd166",
      desc: "방패를 앞세워 돌진하고, 부딪힌 자리에서 충격파가 퍼집니다",
    },
  },
  {
    id: "teacher_min",
    name: "민 선생님",
    emoji: "✏️",
    title: "학교 선생님",
    building: "학교",
    building_emoji: "🏫",
    role: "별빛 분필 레이저",
    look: "teacher",
    color: "#6a5acd",
    accent: "#fff3a8",
    desc: "칠판 앞에서 별을 그리던 선생님 — 분필 끝에서 별빛 레이저가 뻗습니다",
    quote: "오늘은 칠판 대신 길로 나갈게요!",
    unlock: { stars: 0, dark: 2, defense_levels: 0, waves: 0 },
    cooldown: 540,
    skill: {
      id: "chalk-laser",
      name: "별빛 분필 레이저",
      emoji: "✨",
      kind: "laser",
      damage: 3,
      radius: 7,
      contribution: 2,
      kills: 0,
      color: "#fff3a8",
      desc: "반듯한 직선으로 별빛이 뻗어 길 위 몬스터를 꿰뚫습니다",
    },
  },
  {
    id: "librarian_seo",
    name: "서 사서",
    emoji: "📖",
    title: "독서실 사서",
    building: "독서실",
    building_emoji: "📚",
    role: "고대 마법서 결계",
    look: "librarian",
    color: "#3f7a63",
    accent: "#c9a2ff",
    desc: "조용한 독서실을 지키던 사서 — 펼친 마법서로 결계를 세웁니다",
    quote: "조용히 해 주세요… 마법서가 깨어납니다.",
    unlock: { stars: 10, dark: 0, defense_levels: 3, waves: 0 },
    cooldown: 720,
    skill: {
      id: "tome-barrier",
      name: "고대 마법서 결계",
      emoji: "🔮",
      kind: "barrier",
      damage: 2,
      radius: 6,
      contribution: 2,
      kills: 0,
      color: "#c9a2ff",
      desc: "빛나는 결계 돔이 길을 덮어 안쪽 몬스터를 묶고 아프게 합니다",
    },
  },
  {
    id: "painter_chae",
    name: "채 화가",
    emoji: "🖌️",
    title: "색깔 마을 화가",
    building: "색깔 마을",
    building_emoji: "🎨",
    role: "무지개 붓 폭풍",
    look: "painter",
    color: "#e0668c",
    accent: "#7fe3ff",
    desc: "색깔 마을의 화가 — 붓을 휘두르면 무지개 폭풍이 몰아칩니다",
    quote: "이 길에 색을 좀 더할 시간이야!",
    unlock: { stars: 0, dark: 5, defense_levels: 3, waves: 0 },
    cooldown: 660,
    skill: {
      id: "rainbow-storm",
      name: "무지개 붓 폭풍",
      emoji: "🌈",
      kind: "rainbow",
      damage: 4,
      radius: 7.5,
      contribution: 3,
      kills: 1,
      color: "#7fe3ff",
      desc: "일곱 빛깔 고리가 길을 쓸며 지나갑니다 — 가장 넓은 범위",
    },
  },
  {
    id: "smith_kang",
    name: "강 장인",
    emoji: "🔨",
    title: "공동 작업실 장인",
    building: "공동 작업실",
    building_emoji: "🔨",
    role: "불꽃 대장간 망치",
    look: "smith",
    color: "#b5622f",
    accent: "#ffb347",
    desc: "공동 작업실의 장인 — 벼려 둔 망치로 불꽃을 내리칩니다",
    quote: "두드려서 벼려 주지!",
    unlock: { stars: 15, dark: 6, defense_levels: 6, waves: 0 },
    cooldown: 900,
    skill: {
      id: "forge-hammer",
      name: "불꽃 대장간 망치",
      emoji: "🔥",
      kind: "hammer",
      damage: 5,
      radius: 5,
      contribution: 3,
      kills: 1,
      color: "#ffb347",
      desc: "망치를 내리치면 불꽃 기둥이 솟아 단단한 몬스터도 부숩니다",
    },
  },
];

export const HERO_ORDER = FALLBACK_HEROES.map((hero) => hero.id);

export function heroById(id: string): Hero | undefined {
  return FALLBACK_HEROES.find((hero) => hero.id === id);
}

export function heroLookById(id: string): HeroLook | null {
  return heroById(id)?.look ?? null;
}

/* ------------------------------------------------------------------ *
 * 상태 — 서버가 닿기 전
 * ------------------------------------------------------------------ */

function fallbackProgress(hero: Hero, have: { stars: number; dark: number; defense_levels: number; waves: number }): HeroProgress[] {
  const rows: { key: HeroProgress["key"]; name: string; emoji: string; need: number; have: number }[] = [
    { key: "stars", name: "별", emoji: "⭐", need: hero.unlock.stars, have: have.stars },
    { key: "dark", name: "검은별", emoji: "★", need: hero.unlock.dark, have: have.dark },
    { key: "defense_levels", name: "방어선", emoji: "🛡️", need: hero.unlock.defense_levels, have: have.defense_levels },
    { key: "waves", name: "웨이브 방어", emoji: "⚔️", need: hero.unlock.waves, have: have.waves },
  ];
  return rows.map((row) => ({
    ...row,
    met: row.have >= row.need,
    missing: Math.max(0, row.need - row.have),
  }));
}

export function emptyHeroesState(): HeroesState {
  const have = { stars: 0, dark: 0, defense_levels: 0, waves: 0 };
  return {
    heroes: FALLBACK_HEROES.map((hero) => {
      const progress = fallbackProgress(hero, have);
      return {
        ...hero,
        unlocked: false,
        summons: 0,
        cooldown_sec: 0,
        ready: false,
        wave_used: false,
        capable: false,
        progress,
        can_unlock: progress.every((entry) => entry.met),
      };
    }),
    stars: 0,
    dark_stars: 0,
    defense_levels: 0,
    waves_defended: 0,
    unlocked: 0,
    total: FALLBACK_HEROES.length,
    contribution_total: 0,
    kills_total: 0,
    wave_number: 0,
    wave_active: false,
    live: false,
  };
}

/** 서버 응답이 잘려도 도감이 깨지지 않게 — 빠진 히어로는 기본값으로 채웁니다. */
export function normalizeHeroes(raw: unknown): HeroesState {
  const empty = emptyHeroesState();
  if (!raw || typeof raw !== "object") return empty;
  const body = raw as Partial<HeroesState> & { heroes?: unknown };
  if (!Array.isArray(body.heroes) || body.heroes.length === 0) return { ...empty, live: true };
  const byId = new Map<string, HeroEntry>();
  for (const entry of body.heroes as HeroEntry[]) {
    if (!entry || typeof entry !== "object" || !entry.id) continue;
    const base = heroById(entry.id);
    if (!base) continue;
    const progress =
      Array.isArray(entry.progress) && entry.progress.length > 0
        ? entry.progress
        : fallbackProgress(base, {
            stars: Number(body.stars ?? 0) || 0,
            dark: Number(body.dark_stars ?? 0) || 0,
            defense_levels: Number(body.defense_levels ?? 0) || 0,
            waves: Number(body.waves_defended ?? 0) || 0,
          });
    byId.set(entry.id, {
      ...base,
      ...entry,
      skill: { ...base.skill, ...(entry.skill ?? {}) },
      unlock: { ...base.unlock, ...(entry.unlock ?? {}) },
      progress,
      unlocked: Boolean(entry.unlocked),
      cooldown_sec: Math.max(0, Number(entry.cooldown_sec ?? 0) || 0),
      ready: Boolean(entry.ready),
      wave_used: Boolean(entry.wave_used),
      capable: Boolean(entry.capable),
      can_unlock: Boolean(entry.can_unlock),
    });
  }
  const have = {
    stars: Number(body.stars ?? 0) || 0,
    dark: Number(body.dark_stars ?? 0) || 0,
    defense_levels: Number(body.defense_levels ?? 0) || 0,
    waves: Number(body.waves_defended ?? 0) || 0,
  };
  const heroes = HERO_ORDER.map((id) => {
    const filled = byId.get(id);
    if (filled) return filled;
    const base = heroById(id);
    if (!base) return null;
    const progress = fallbackProgress(base, have);
    return {
      ...base,
      unlocked: false,
      summons: 0,
      cooldown_sec: 0,
      ready: false,
      wave_used: false,
      capable: false,
      progress,
      can_unlock: progress.every((entry) => entry.met),
    } satisfies HeroEntry;
  }).filter((entry): entry is HeroEntry => Boolean(entry));
  return {
    ...empty,
    ...body,
    heroes,
    stars: Number(body.stars ?? 0) || 0,
    dark_stars: Number(body.dark_stars ?? 0) || 0,
    unlocked: Number(body.unlocked ?? heroes.filter((entry) => entry.unlocked).length) || 0,
    total: Number(body.total ?? heroes.length) || heroes.length,
    wave_number: Number(body.wave_number ?? 0) || 0,
    wave_active: Boolean(body.wave_active),
    live: true,
  };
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
    const response = await doFetch(`${HEROES_API}${path}${search}`, {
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
    throw new EconomyError("히어로 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

export function heroIdentity(): Identity | null {
  return myIdentity();
}

export async function fetchHeroes(identity: Identity): Promise<HeroesState> {
  const payload = await request<unknown>("", {
    query: { nickname: identity.nickname, key: identity.key },
  });
  return normalizeHeroes(payload);
}

export async function loadHeroes(identity: Identity | null): Promise<HeroesState> {
  if (!identity) return emptyHeroesState();
  try {
    return await fetchHeroes(identity);
  } catch {
    return emptyHeroesState();
  }
}

export interface HeroUnlockResult {
  ok: boolean;
  hero: Hero;
  stars: number;
  dark_stars: number;
  spent: { stars: number; dark: number };
  message: string;
}

export async function unlockHero(identity: Identity, heroId: string): Promise<HeroUnlockResult> {
  return request<HeroUnlockResult>("/unlock", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, hero: heroId },
  });
}

export interface HeroSummonResult {
  ok: boolean;
  hero: Hero;
  wave_number: number;
  contribution: number;
  kills: number;
  cooldown_sec: number;
  ready_in: number;
  message: string;
}

export async function summonHero(
  identity: Identity,
  heroId: string,
  waveNumber: number,
): Promise<HeroSummonResult> {
  return request<HeroSummonResult>("/summon", {
    method: "POST",
    body: {
      nickname: identity.nickname,
      key: identity.key,
      hero: heroId,
      wave_number: Math.max(0, Math.floor(waveNumber)),
    },
  });
}

/* ------------------------------------------------------------------ *
 * 화면 도우미
 * ------------------------------------------------------------------ */

/** `720` → `12:00`, `480` → `08:00` */
export function cooldownText(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/** 영입 조건 한 줄 — `⭐ 6 / 6`, `🛡️ 방어선 1단계` */
export function requirementText(entry: HeroProgress): string {
  if (entry.key === "defense_levels") {
    return `${entry.emoji} 방어선 ${entry.need}단계`;
  }
  if (entry.key === "waves") {
    return `${entry.emoji} 웨이브 ${entry.need}회 방어`;
  }
  return `${entry.emoji} ${entry.need}`;
}

/** 지금 각성할 수 없는 이유 — 화면 버튼 아래 한 줄 */
export function summonBlockText(entry: HeroEntry, waveActive: boolean): string {
  if (!entry.unlocked) return "아직 영입하지 않았어요";
  if (entry.cooldown_sec > 0) return `준비 중 · ${cooldownText(entry.cooldown_sec)}`;
  if (entry.wave_used) return "이번 습격에 이미 나갔어요";
  if (!waveActive) return "다음 습격에 각성할 수 있어요";
  return "각성 준비 완료";
}

/* ------------------------------------------------------------------ *
 * 위기 자동 각성 — 기기에 남겨 두는 설정
 * ------------------------------------------------------------------ */

const AUTO_KEY = "taerin:heroes:auto";

/** 습격 중 위기(몬스터가 코앞)에 준비된 히어로를 자동으로 각성시킬지 — 기본 켜짐 */
export function readAutoAwaken(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_KEY);
    if (raw === "0") return false;
    if (raw === "1") return true;
  } catch {
    /* 저장을 못 해도 기본값 */
  }
  return true;
}

export function saveAutoAwaken(on: boolean): void {
  try {
    window.localStorage.setItem(AUTO_KEY, on ? "1" : "0");
  } catch {
    /* 저장을 못 해도 이번 화면은 그대로 */
  }
}

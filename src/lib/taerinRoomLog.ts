/**
 * 🧾 v3.11.0 — 방(사냥터·채집낚시)에서 마을로 넘기는 **딱 두 가지** 기록.
 *
 * 사용자 지시(#19439)
 *  - "방 안의 세세한 과정은 마을 본체가 알 필요 없이, 활동 후 마을로 돌아오거나 저장할 때
 *     딱 두 가지 정보만 마을(집 TV '1일 MBTI' 및 행동 기록)로 넘겨라"
 *    ① **선택·획득한 아이템 정보**
 *    ② **사냥 / 채집 / 낚시를 수행했다는 행동 기록**
 *
 * 그래서 방은 자기 화면(존·몬스터·물고기·타이머)을 마을에 넘기지 않고,
 * 아래 `RoomRecord` 한 줄만 기기에 남깁니다. 마을(집 TV·귀환 카드)이 그걸 읽습니다.
 * (실제 보상·별·도감·일일 행동 집계는 지금처럼 서버가 맡습니다 — 여기는 '기록'만입니다.)
 */

import type { RoomId } from "./taerinRoomData";

/** 🏰 v3.12.0 — `dungeon` 은 파티 던전의 처치·합성 기록 */
export type RoomAction = "hunt" | "gather" | "fish" | "dungeon";

export interface RoomItem {
  item: string;
  name: string;
  emoji: string;
  qty: number;
  rare?: boolean;
}

export interface RoomRecord {
  /** 기록한 시각(ms) */
  at: number;
  room: RoomId;
  action: RoomAction;
  items: RoomItem[];
  /** 사냥터 방이면 `존 2` 같은 구역 이름, 채집·낚시 방이면 `강가 낚시 자리` */
  where?: string;
  /** 한 줄 설명 — "{이름} 처치" · "{이름} 채집" · "{물고기} 낚음" */
  note?: string;
}

const LOG_KEY = "taerin:room:log";
const RETURN_KEY = "taerin:room:return";
/** 기기에 남겨 두는 최근 기록 수 — 하루치를 넉넉히 담습니다 */
const MAX_RECORDS = 120;

export const ACTION_LABEL: Record<RoomAction, { label: string; emoji: string }> = {
  hunt: { label: "사냥", emoji: "⚔️" },
  gather: { label: "채집", emoji: "🪓" },
  fish: { label: "낚시", emoji: "🎣" },
  dungeon: { label: "던전", emoji: "🏰" },
};

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 한국 시간 기준 `YYYY-MM-DD` — 집 TV 의 '오늘'과 같은 칸 */
export function dayKey(at = Date.now()): string {
  const shifted = new Date(at + 9 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export function readRoomRecords(): RoomRecord[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is RoomRecord => {
        const row = entry as RoomRecord;
        return Boolean(row && typeof row.at === "number" && typeof row.room === "string");
      })
      .sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

/** 방에서 한 일 한 줄을 남깁니다 — 아이템이 없어도 **행동 기록**은 남습니다. */
export function rememberRoomRecord(record: Omit<RoomRecord, "at"> & { at?: number }): RoomRecord {
  const full: RoomRecord = {
    at: record.at ?? Date.now(),
    room: record.room,
    action: record.action,
    items: (record.items ?? []).filter((item) => item && item.item),
    where: record.where,
    note: record.note,
  };
  const store = storage();
  if (store) {
    try {
      const all = [...readRoomRecords(), full].slice(-MAX_RECORDS);
      store.setItem(LOG_KEY, JSON.stringify(all));
      store.setItem(RETURN_KEY, JSON.stringify({ at: full.at, room: full.room }));
    } catch {
      /* 저장하지 못해도 이번 화면은 그대로 */
    }
  }
  return full;
}

export interface RoomSummary {
  day: string;
  hunt: number;
  gather: number;
  fish: number;
  /** 🏰 v3.12.0 — 던전 처치·합성 기록 수 */
  dungeon: number;
  total: number;
  items: RoomItem[];
  /** 가장 최근 기록 */
  last: RoomRecord | null;
}

function mergeItems(records: RoomRecord[]): RoomItem[] {
  const map = new Map<string, RoomItem>();
  for (const record of records) {
    for (const item of record.items) {
      const found = map.get(item.item);
      if (found) {
        found.qty += item.qty;
        found.rare = found.rare || item.rare;
      } else {
        map.set(item.item, { ...item });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty);
}

/** 오늘(한국 시간) 방에서 한 일 요약 — 집 TV·마을 카드가 씁니다. */
export function roomSummary(day = dayKey()): RoomSummary {
  const records = readRoomRecords().filter((record) => dayKey(record.at) === day);
  const hunt = records.filter((record) => record.action === "hunt").length;
  const gather = records.filter((record) => record.action === "gather").length;
  const fish = records.filter((record) => record.action === "fish").length;
  const dungeon = records.filter((record) => record.action === "dungeon").length;
  return {
    day,
    hunt,
    gather,
    fish,
    dungeon,
    total: records.length,
    items: mergeItems(records),
    last: records.length ? records[records.length - 1] : null,
  };
}

/** `⚔️ 사냥 3 · 🪓 채집 5 · 🎣 낚시 2` */
export function roomActionLine(summary: RoomSummary): string {
  const parts: string[] = [];
  if (summary.hunt) parts.push(`⚔️ 사냥 ${summary.hunt}`);
  if (summary.gather) parts.push(`🪓 채집 ${summary.gather}`);
  if (summary.fish) parts.push(`🎣 낚시 ${summary.fish}`);
  if (summary.dungeon) parts.push(`🏰 던전 ${summary.dungeon}`);
  return parts.join(" · ");
}

/** `🪵원목 ×4 · 🫐열매 ×2` — 아이템은 많은 순서로 6개까지 */
export function roomItemLine(items: RoomItem[], max = 6): string {
  return items
    .slice(0, max)
    .map((item) => `${item.emoji}${item.name} ×${item.qty}`)
    .join(" · ");
}

/** 마을 귀환 카드에 쓸 한 줄 — 기록이 없으면 빈 문자열 */
export function roomReturnLine(summary: RoomSummary): string {
  if (!summary.total) return "";
  const actions = roomActionLine(summary);
  const items = roomItemLine(summary.items, 4);
  return items ? `${actions} — ${items}` : actions;
}

export interface RoomReturn {
  at: number;
  room: RoomId;
}

/** 방에서 마을로 나온 직후 한 번만 보여 줄 카드 */
export function takeRoomReturn(withinMs = 5 * 60 * 1000, now = Date.now()): RoomReturn | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(RETURN_KEY);
    if (!raw) return null;
    store.removeItem(RETURN_KEY);
    const parsed = JSON.parse(raw) as RoomReturn;
    if (!parsed || typeof parsed.at !== "number") return null;
    if (now - parsed.at > withinMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 기록 시험·초기화용 */
export function clearRoomRecords(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(LOG_KEY);
    store.removeItem(RETURN_KEY);
  } catch {
    /* 무시 */
  }
}

/**
 * 🌲 태린이 마을 2단계 — 채집·사냥·가공·공방 제작 · **획득 경로 역추적** 클라이언트.
 *
 * 서버: 사무실 서버(`api.hancum.com`)의 `/api/taerin/craft/*`
 * - 닉네임 + 접속 키는 아바타·별 지갑과 같은 것을 씁니다(`myIdentity()`).
 * - 서버가 닿지 않으면 **기본 마스터**(`taerinCraftData.ts`)로 화면을 먼저 그립니다
 *   — 길 안내·역추적 트리는 서버 없이도 보이고, 실제 채집·제작만 서버가 필요합니다.
 * - 드롭은 서버가 굴립니다. 여기서는 "어느 노드/몬스터"만 보냅니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";
import { EconomyError, myIdentity, type Identity } from "./taerinEconomy";
import {
  FALLBACK_ITEMS,
  FALLBACK_RECIPES,
  FALLBACK_ZONES,
  KIND_LABEL,
  TOOL_LABEL,
  storageForKind,
  type CraftKind,
  type CraftStorage,
} from "./taerinCraftData";

export const CRAFT_API = `${BOARDS_API_BASE}/api/taerin/craft`;

export type { CraftKind, CraftStorage, CraftStorage as CraftStorageInfo };

export interface CraftPath {
  kind: "gather" | "hunt" | "craft" | "shop" | "basic";
  zone?: string;
  zone_name?: string;
  node?: string;
  node_name?: string;
  monster?: string;
  monster_name?: string;
  emoji?: string;
  tool?: string;
  chance?: number;
  qty?: string | number;
  recipe?: string;
  station?: "process" | "build";
  counter?: string;
  counter_name?: string;
  price?: number;
}

export interface CraftItem {
  id: string;
  name: string;
  emoji: string;
  kind: CraftKind;
  kind_name?: string;
  desc: string;
  w?: number;
  h?: number;
  price?: number;
  /** 무기·갑옷이면 장비 id, 옷·소품이면 `part`/`value` (v3.9.2) */
  gear?: string;
  part?: string;
  value?: string;
  /** 만들면 어느 보관함으로 바로 가는지(서버가 내려 줍니다) */
  storage?: CraftStorage;
  paths: CraftPath[];
  used_in?: { recipe: string; out: string; out_name: string; emoji: string; qty: number }[];
}

export interface CraftRecipe {
  id: string;
  station: "process" | "build";
  out: string;
  out_name: string;
  out_emoji: string;
  out_kind: CraftKind;
  out_qty: number;
  note?: string;
  cost: { item: string; qty: number; name: string; emoji: string }[];
}

export interface CraftDrop {
  item: string;
  name: string;
  emoji: string;
  lo: number;
  hi: number;
  chance: number;
  rare?: boolean;
  qty?: string;
}

export interface FieldNode {
  id: string;
  zone: string;
  name: string;
  emoji: string;
  tool: "axe" | "pickaxe" | "rod" | "hand";
  respawn: number;
  x: number;
  z: number;
  drops: CraftDrop[];
}

export interface FieldMonster {
  id: string;
  zone: string;
  name: string;
  emoji: string;
  respawn: number;
  x: number;
  z: number;
  look: string;
  hp: number;
  drops: CraftDrop[];
  /** 🏰 v3.12.0 — 이 몬스터를 **보스로** 다룹니다(던전 보스 10마리). 없으면 hp 최고 한 마리 */
  boss?: boolean;
  /** 🏰 던전 보스 번호(1~10) — 화면·기록이 씁니다 */
  bossNo?: number;
  /** 화면 HP 직접 지정(없으면 서버 hp × 배율) */
  maxHp?: number;
  /** 한 대 맞을 때의 피해 직접 지정(없으면 hp 로 계산) */
  damage?: number;
  /** 몸집 배율 — 존·보스마다 위협도가 눈에 보이게 */
  scale?: number;
  /** 몸 색 기운(곱하기) — 깊은 존·높은 보스일수록 진하게 */
  tint?: string;
}

export interface CraftZone {
  id: string;
  name: string;
  short: string;
  emoji: string;
  level: number;
  difficulty: string;
  desc: string;
  ground: string;
  sky: string;
  nodes: FieldNode[];
  monsters: FieldMonster[];
}

export interface CraftMaster {
  zones: CraftZone[];
  items: CraftItem[];
  recipes: CraftRecipe[];
  tools: Record<string, { name: string; emoji: string }>;
  kinds: Record<string, string>;
  /** 서버에서 받은 값인지(아니면 기본값) */
  live: boolean;
}

export interface BagEntry extends CraftItem {
  qty: number;
  from?: string;
}

export interface CraftState {
  inventory: BagEntry[];
  counts: Record<string, number>;
  cooldowns: Record<string, number>;
  today: { gather: number; hunt: number };
  stars: number;
}

export interface GrantEntry {
  item: string;
  name: string;
  emoji: string;
  qty: number;
  rare?: boolean;
}

/* ------------------------------------------------------------------ *
 * 기본 마스터 — 서버 응답 전/서버가 꺼졌을 때
 * ------------------------------------------------------------------ */

function buildFallbackMaster(): CraftMaster {
  const paths: Record<string, CraftPath[]> = {};
  const push = (item: string, path: CraftPath) => {
    (paths[item] ??= []).push(path);
  };
  for (const zone of FALLBACK_ZONES) {
    for (const node of zone.nodes) {
      for (const drop of node.drops) {
        push(drop.item, {
          kind: "gather",
          zone: zone.id,
          zone_name: zone.name,
          node: node.id,
          node_name: node.name,
          emoji: node.emoji,
          tool: node.tool,
          chance: drop.chance,
          qty: drop.lo === drop.hi ? String(drop.lo) : `${drop.lo}~${drop.hi}`,
        });
      }
    }
    for (const monster of zone.monsters) {
      for (const drop of monster.drops) {
        push(drop.item, {
          kind: "hunt",
          zone: zone.id,
          zone_name: zone.name,
          monster: monster.id,
          monster_name: monster.name,
          emoji: monster.emoji,
          chance: drop.chance,
          qty: drop.lo === drop.hi ? String(drop.lo) : `${drop.lo}~${drop.hi}`,
        });
      }
    }
  }
  for (const toolId of ["tool-axe", "tool-pickaxe", "tool-rod", "tool-hands"]) {
    push(toolId, { kind: "basic", counter_name: "처음부터 가진 도구", emoji: "🧰", qty: 1 });
  }
  for (const recipe of FALLBACK_RECIPES) {
    push(recipe.out, { kind: "craft", recipe: recipe.id, station: recipe.station, qty: recipe.out_qty });
  }
  const items: CraftItem[] = FALLBACK_ITEMS.map((item) => ({
    id: item.id,
    name: item.name,
    emoji: item.emoji,
    kind: item.kind,
    kind_name: KIND_LABEL[item.kind] ?? item.kind,
    desc: item.desc,
    w: item.w,
    h: item.h,
    gear: item.gear,
    part: item.part,
    value: item.value,
    storage: storageForKind(item.kind),
    paths: paths[item.id] ?? [],
    used_in: FALLBACK_RECIPES.filter((recipe) => recipe.cost.some(([id]) => id === item.id)).map(
      (recipe) => ({
        recipe: recipe.id,
        out: recipe.out,
        out_name: FALLBACK_ITEMS.find((entry) => entry.id === recipe.out)?.name ?? recipe.out,
        emoji: FALLBACK_ITEMS.find((entry) => entry.id === recipe.out)?.emoji ?? "❔",
        qty: 1,
      }),
    ),
  }));
  const recipes: CraftRecipe[] = FALLBACK_RECIPES.map((recipe) => {
    const out = FALLBACK_ITEMS.find((entry) => entry.id === recipe.out);
    return {
      id: recipe.id,
      station: recipe.station,
      out: recipe.out,
      out_name: out?.name ?? recipe.out,
      out_emoji: out?.emoji ?? "❔",
      out_kind: out?.kind ?? "material",
      out_qty: recipe.out_qty,
      cost: recipe.cost.map(([item, qty]) => ({
        item,
        qty,
        name: FALLBACK_ITEMS.find((entry) => entry.id === item)?.name ?? item,
        emoji: FALLBACK_ITEMS.find((entry) => entry.id === item)?.emoji ?? "❔",
      })),
    };
  });
  return {
    zones: FALLBACK_ZONES.map((zone) => ({
      ...zone,
      nodes: zone.nodes.map((node) => ({
        ...node,
        drops: node.drops.map((drop) => ({
          ...drop,
          name: FALLBACK_ITEMS.find((entry) => entry.id === drop.item)?.name ?? drop.item,
          emoji: FALLBACK_ITEMS.find((entry) => entry.id === drop.item)?.emoji ?? "❔",
          qty: drop.lo === drop.hi ? String(drop.lo) : `${drop.lo}~${drop.hi}`,
        })),
      })),
      monsters: zone.monsters.map((monster) => ({
        ...monster,
        drops: monster.drops.map((drop) => ({
          ...drop,
          name: FALLBACK_ITEMS.find((entry) => entry.id === drop.item)?.name ?? drop.item,
          emoji: FALLBACK_ITEMS.find((entry) => entry.id === drop.item)?.emoji ?? "❔",
          qty: drop.lo === drop.hi ? String(drop.lo) : `${drop.lo}~${drop.hi}`,
        })),
      })),
    })),
    items,
    recipes,
    tools: TOOL_LABEL,
    kinds: KIND_LABEL,
    live: false,
  };
}

export const FALLBACK_MASTER: CraftMaster = buildFallbackMaster();

function normalizeMaster(raw: unknown): CraftMaster {
  if (!raw || typeof raw !== "object") return FALLBACK_MASTER;
  const body = raw as Partial<CraftMaster>;
  if (!Array.isArray(body.zones) || !Array.isArray(body.items) || !Array.isArray(body.recipes)) {
    return FALLBACK_MASTER;
  }
  return {
    zones: body.zones as CraftZone[],
    items: (body.items as CraftItem[]).map((item) => ({
      ...item,
      paths: item.paths ?? [],
      used_in: item.used_in ?? [],
      kind_name: item.kind_name ?? KIND_LABEL[item.kind] ?? item.kind,
      storage: item.storage ?? storageForKind(item.kind),
    })),
    recipes: body.recipes as CraftRecipe[],
    tools: body.tools ?? TOOL_LABEL,
    kinds: body.kinds ?? KIND_LABEL,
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
    const response = await doFetch(`${CRAFT_API}${path}${search}`, {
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
    throw new EconomyError("채집 서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

let cachedMaster: CraftMaster | null = null;

export function cachedCraftMaster(): CraftMaster {
  return cachedMaster ?? FALLBACK_MASTER;
}

export function setCachedCraftMaster(master: CraftMaster | null): void {
  cachedMaster = master;
}

export async function fetchCraftMaster(): Promise<CraftMaster> {
  const payload = await request<{ ok: boolean }>("/master");
  const master = normalizeMaster(payload);
  cachedMaster = master;
  return master;
}

/** 서버가 닿지 않아도 화면이 그려지도록 — 실패하면 기본 마스터. */
export async function loadCraftMaster(): Promise<CraftMaster> {
  try {
    return await fetchCraftMaster();
  } catch {
    return cachedMaster ?? FALLBACK_MASTER;
  }
}

export async function fetchCraftState(identity: Identity): Promise<CraftState> {
  const payload = await request<CraftState & { ok: boolean }>("/state", {
    query: { nickname: identity.nickname, key: identity.key },
  });
  return {
    inventory: payload.inventory ?? [],
    counts: payload.counts ?? {},
    cooldowns: payload.cooldowns ?? {},
    today: payload.today ?? { gather: 0, hunt: 0 },
    stars: payload.stars ?? 0,
  };
}

export interface GatherResult {
  ok: boolean;
  granted: GrantEntry[];
  cooldown: number;
  node: FieldNode;
  inventory: BagEntry[];
}

export async function gatherNode(identity: Identity, zone: string, node: string): Promise<GatherResult> {
  return request<GatherResult>("/gather", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, zone, node },
  });
}

export interface HuntResult {
  ok: boolean;
  granted: GrantEntry[];
  cooldown: number;
  monster: FieldMonster;
  stars_awarded: number;
  stars: number;
  /** 👑 보스 보너스 — 서버가 보스 사냥을 알아보았을 때만(구버전 서버면 없음) */
  boss_bonus?: { dark?: number; drops?: number } | null;
  message?: string;
}

/**
 * 사냥 — 몬스터 HP를 다 깎았을 때 **한 번** 부릅니다.
 * `boss: true` 는 서버가 보스 보너스를 줄 수 있게 알려 주는 값입니다(모르는 서버는 그냥 무시).
 */
export async function huntMonster(
  identity: Identity,
  zone: string,
  monster: string,
  options: { boss?: boolean } = {},
): Promise<HuntResult> {
  return request<HuntResult>("/hunt", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, zone, monster, boss: Boolean(options.boss) },
  });
}

export interface MakeResult {
  ok: boolean;
  recipe: CraftRecipe;
  made: {
    item: string;
    name: string;
    emoji: string;
    kind: CraftKind;
    qty: number;
    goes_to_home: boolean;
    /** 🏠 v3.9.2 — 어느 보관함으로 바로 들어갔는지(완료 안내가 그대로 씁니다) */
    storage?: CraftStorage;
  };
  inventory: BagEntry[];
}

export async function makeRecipe(
  identity: Identity,
  recipeId: string,
  station: "process" | "build",
): Promise<MakeResult> {
  return request<MakeResult>(station === "process" ? "/process" : "/build", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, recipe: recipeId },
  });
}

export interface EatResult {
  ok: boolean;
  item: string;
  name: string;
  stars_awarded: number;
  stars: number;
}

export async function eatSnack(identity: Identity, itemId: string): Promise<EatResult> {
  return request<EatResult>("/eat", {
    method: "POST",
    body: { nickname: identity.nickname, key: identity.key, item: itemId },
  });
}

export function craftIdentity(): Identity | null {
  return myIdentity();
}

/* ------------------------------------------------------------------ *
 * 획득 경로 · 역추적
 * ------------------------------------------------------------------ */

export function itemById(master: CraftMaster, itemId: string): CraftItem | undefined {
  return master.items.find((item) => item.id === itemId);
}

export function recipeByOut(master: CraftMaster, itemId: string): CraftRecipe | undefined {
  return master.recipes.find((recipe) => recipe.out === itemId);
}

/** 한 줄 설명 — "거친 돌산 & 광산 · 철광맥 (75%, 1~2개)" */
export function describePath(path: CraftPath): string {
  if (path.kind === "gather") {
    const chance = path.chance !== undefined && path.chance < 1 ? ` · ${Math.round(path.chance * 100)}%` : "";
    const qty = path.qty && String(path.qty) !== "1" ? ` · ${path.qty}개` : "";
    return `${path.zone_name ?? ""} · ${path.node_name ?? ""}${qty}${chance}`;
  }
  if (path.kind === "hunt") {
    const chance = path.chance !== undefined && path.chance < 1 ? ` · ${Math.round(path.chance * 100)}%` : "";
    const qty = path.qty && String(path.qty) !== "1" ? ` · ${path.qty}개` : "";
    return `${path.zone_name ?? ""} · ${path.monster_name ?? ""} 사냥${qty}${chance}`;
  }
  if (path.kind === "craft") {
    return path.station === "process" ? "🔨 공동 작업실 · 1차 가공" : "🔨 공동 작업실 · 가구 제작";
  }
  if (path.kind === "shop") {
    return `${path.counter_name ?? "상점"} · 별 ${path.price ?? 0}개`;
  }
  return "🎁 처음부터 가진 기본 아이템";
}

export function pathEmoji(path: CraftPath): string {
  if (path.kind === "gather") return TOOL_LABEL[path.tool ?? ""]?.emoji ?? "⛏️";
  if (path.kind === "hunt") return "⚔️";
  if (path.kind === "craft") return "🔨";
  if (path.kind === "shop") return path.emoji ?? "🏪";
  return "🎁";
}

/** 이 획득 경로의 [📍 길 안내] 목적지 — 필드면 그 구역·노드/몬스터로 바로 갑니다. */
export interface GuideTarget {
  zone?: string;
  node?: string;
  monster?: string;
  /** 마을 안 건물 id — 공방·상점으로 걸어가는 길 안내 */
  place?: string;
  label: string;
}

/** 상점 이름 → 마을 길 위의 건물 id (`taerinWorldPlaces.WORLD_PLACES`) */
export const COUNTER_PLACE: Record<string, string> = {
  school: "school",
  study: "study",
  lounge: "lounge",
  color: "color",
  home: "home",
};

export function guideTargetFor(path: CraftPath, itemName: string): GuideTarget | null {
  if (path.kind === "gather" && path.zone && path.node) {
    return { zone: path.zone, node: path.node, label: `${path.node_name ?? itemName} (${path.zone_name ?? ""})` };
  }
  if (path.kind === "hunt" && path.zone && path.monster) {
    return { zone: path.zone, monster: path.monster, label: `${path.monster_name ?? itemName} (${path.zone_name ?? ""})` };
  }
  if (path.kind === "craft") {
    return { place: "craft", label: "🔨 공동 작업실" };
  }
  if (path.kind === "shop" && path.counter && COUNTER_PLACE[path.counter]) {
    return { place: COUNTER_PLACE[path.counter], label: `🏪 ${path.counter_name ?? "상점"}` };
  }
  return null;
}

/** 마을 안 건물로 걸어가는 길 안내 주소 — `#/taerin?guide=craft` */
export function villageGuideHref(placeId: string): string {
  return `#/taerin?guide=${encodeURIComponent(placeId)}`;
}

export function parseVillageGuide(hash: string): string | null {
  const raw = hash.replace(/^#/, "").replace(/^\/+/, "");
  const [, search = ""] = raw.split("?");
  const place = new URLSearchParams(search).get("guide");
  return place && place.trim() ? place.trim() : null;
}

/**
 * 🏞️ v3.11.0 — 방 주소.
 *  - 몬스터를 찾아가면 ⚔️ 사냥터 방(`#/taerin-hunt`)
 *  - 노드(나무·광맥·낚시)를 찾아가면 🌾 채집·낚시 방(`#/taerin-gather`)
 * 두 방이 마을 밖의 모든 채집·사냥을 맡습니다(옛 구역 주소는 라우터가 방으로 넘깁니다).
 */
export function fieldHref(target: GuideTarget): string {
  const params = new URLSearchParams();
  if (target.zone) params.set("zone", target.zone);
  if (target.node) params.set("target", `node:${target.node}`);
  else if (target.monster) params.set("target", `monster:${target.monster}`);
  if (target.label) params.set("label", target.label);
  const room = target.monster ? "hunt" : "gather";
  const search = params.toString();
  return search ? `#/taerin-${room}?${search}` : `#/taerin-${room}`;
}

export interface FieldQuery {
  zone: string;
  target: { kind: "node" | "monster"; id: string } | null;
  label: string;
}

export function parseFieldQuery(hash: string): FieldQuery {
  const raw = hash.replace(/^#/, "").replace(/^\/+/, "");
  const [, search = ""] = raw.split("?");
  const params = new URLSearchParams(search);
  const zone = params.get("zone") ?? "forest";
  const targetRaw = params.get("target") ?? "";
  const [kind, id] = targetRaw.split(":");
  return {
    zone,
    target:
      (kind === "node" || kind === "monster") && id ? { kind, id } : null,
    label: params.get("label") ?? "",
  };
}

export interface TraceNode {
  item: string;
  name: string;
  emoji: string;
  kind: CraftKind;
  qty: number;
  paths: CraftPath[];
  children: TraceNode[];
  recipeId: string | null;
}

/**
 * 부족한 재료의 **하위 재료 역추적 트리**.
 *   벽걸이 TV → 철괴(없음) → 철광석 → ⛰️ 거친 돌산 · 철광맥
 * 서버 없이 기본 마스터로도 같은 모양이 나옵니다(깊이 3, 순환 방지).
 */
export function traceTree(
  master: CraftMaster,
  itemId: string,
  depth = 3,
  seen: Set<string> = new Set(),
): TraceNode {
  const item = itemById(master, itemId);
  const node: TraceNode = {
    item: itemId,
    name: item?.name ?? itemId,
    emoji: item?.emoji ?? "❔",
    kind: item?.kind ?? "material",
    qty: 1,
    paths: item?.paths ?? [],
    children: [],
    recipeId: null,
  };
  const visited = new Set(seen);
  visited.add(itemId);
  if (depth <= 0) return node;
  const recipe = recipeByOut(master, itemId);
  if (!recipe) return node;
  node.recipeId = recipe.id;
  for (const cost of recipe.cost) {
    const child =
      visited.has(cost.item)
        ? {
            item: cost.item,
            name: cost.name,
            emoji: cost.emoji,
            kind: itemById(master, cost.item)?.kind ?? "material",
            qty: cost.qty,
            paths: itemById(master, cost.item)?.paths ?? [],
            children: [],
            recipeId: null,
          }
        : traceTree(master, cost.item, depth - 1, visited);
    child.qty = cost.qty;
    node.children.push(child);
  }
  return node;
}

/** 레시피에 필요한 재료 중 모자란 것 — { item: 부족수 } */
export function missingFor(
  recipe: CraftRecipe,
  counts: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const cost of recipe.cost) {
    const have = counts[cost.item] ?? 0;
    if (have < cost.qty) out[cost.item] = cost.qty - have;
  }
  return out;
}

/** 트리에서 '지금 부족한' 가지만 펼쳐 보여 줄 때 쓰는 도우미. */
export function missingLeaves(
  node: TraceNode,
  counts: Record<string, number>,
): TraceNode[] {
  const leaves: TraceNode[] = [];
  const walk = (entry: TraceNode) => {
    if (!entry.recipeId) {
      leaves.push(entry);
      return;
    }
    for (const child of entry.children) walk(child);
  };
  walk(node);
  return leaves.filter((leaf) => (counts[leaf.item] ?? 0) <= 0);
}

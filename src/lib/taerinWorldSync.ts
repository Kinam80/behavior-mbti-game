/**
 * 🌍 태린이 마을 — 공용 월드 상태(서버 권위 웨이브 · 몬스터 · 포탑 · 필드 자원) 클라이언트.
 *
 * 2026-12-13 형님 실기 피드백: *"같은 마을/방인데 웨이브가 한쪽엔 보이고 친구엔 안 보인다."*
 * 이제 웨이브·몬스터·HP 는 **서버가 하나만** 들고 있고, 화면은 받아서 그리기만 합니다.
 * - `/api/taerin/world-sync/village` — 지금 웨이브·몬스터 자리/HP·고정 포탑·기여도
 * - `/api/taerin/world-sync/attack` — 한 대 때리기(서버가 피해·처치를 판정)
 * - `/api/taerin/world-sync/field` · `/harvest` — 공용 필드 자원(광맥·나무) 상태
 *
 * 규칙: 서버가 답하면 **언제나 서버 값이 이깁니다**(오프라인일 때만 화면이 스스로 그립니다).
 */

import { TAERIN_API_BASE } from "./taerinRooms";
import { myFriendIdentity, type Identity } from "./taerinFriends";

export const WORLD_SYNC_API = `${TAERIN_API_BASE}/api/taerin/world-sync`;

/** 웨이브·몬스터를 다시 받는 간격(ms) — 두 사람 화면이 0.5초 안에서 맞습니다 */
export const VILLAGE_SYNC_MS = 1200;

export interface ServerMonster {
  id: string;
  name: string;
  emoji: string;
  look: string;
  boss: boolean;
  hp: number;
  max_hp: number;
  x: number;
  z: number;
  progress: number;
  dead: boolean;
  breached: boolean;
  killer: string;
}

export interface ServerTurret {
  id: string;
  x: number;
  z: number;
  range: number;
  damage: number;
}

export interface WaveContribution {
  nickname: string;
  damage: number;
  kills: number;
}

export interface VillageWave {
  ok: boolean;
  server_ms: number;
  authority: "server" | string;
  number: number;
  active: boolean;
  remaining_sec: number;
  next_wave_sec: number;
  starts_in_sec: number;
  started_at: number;
  ends_at: number;
  monsters: ServerMonster[];
  turrets: ServerTurret[];
  contributions: WaveContribution[];
  alive: number;
}

export interface AttackResult {
  ok: boolean;
  server_ms: number;
  damage: number;
  crit: boolean;
  killed: boolean;
  monster: { id: string; name: string; hp: number; max_hp: number; dead: boolean; boss: boolean; killer: string };
  friendship: { attack: number; defense: number; full: boolean; power?: number; friend?: string };
  enhance_bonus: number;
  wave: VillageWave;
}

export interface FieldNode {
  id: string;
  name: string;
  emoji: string;
  x: number;
  z: number;
  respawn: number;
  ready: boolean;
  remaining_sec: number;
  by: string;
}

export class WorldSyncError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "WorldSyncError";
    this.status = status;
  }
}

const TIMEOUT_MS = 8000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new WorldSyncError("지금은 인터넷을 쓸 수 없어요.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${WORLD_SYNC_API}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
      signal: controller.signal,
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        body && typeof body === "object" && typeof (body as { detail?: unknown }).detail === "string"
          ? String((body as { detail: string }).detail)
          : "공용 월드 상태를 받지 못했어요.";
      throw new WorldSyncError(detail, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof WorldSyncError) throw error;
    throw new WorldSyncError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.");
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchVillage(): Promise<VillageWave> {
  return request<VillageWave>("/village");
}

export async function attackMonster(
  monsterId: string,
  power: number,
  identity: Identity | null = myFriendIdentity(),
): Promise<AttackResult> {
  if (!identity) throw new WorldSyncError("아바타를 먼저 만들어 주세요.");
  return request<AttackResult>("/attack", {
    method: "POST",
    body: JSON.stringify({
      nickname: identity.nickname,
      key: identity.key,
      monster: monsterId,
      power: Math.max(1, Math.min(200, Math.round(power))),
    }),
  });
}

export async function heroSkill(
  x: number,
  z: number,
  radius: number,
  power: number,
  identity: Identity | null = myFriendIdentity(),
): Promise<{ hits: { id: string; damage: number; dead: boolean; hp: number }[]; kills: number; wave: VillageWave }> {
  if (!identity) throw new WorldSyncError("아바타를 먼저 만들어 주세요.");
  return request("/skill", {
    method: "POST",
    body: JSON.stringify({
      nickname: identity.nickname,
      key: identity.key,
      x,
      z,
      radius,
      power,
    }),
  });
}

export async function fetchField(zone: string): Promise<{ server_ms: number; zone: string; nodes: FieldNode[] }> {
  return request(`/field?zone=${encodeURIComponent(zone)}`);
}

export async function harvestNode(
  zone: string,
  nodeId: string,
  identity: Identity | null = myFriendIdentity(),
): Promise<{ granted: { item: string; qty: number }[]; nodes: FieldNode[] }> {
  if (!identity) throw new WorldSyncError("아바타를 먼저 만들어 주세요.");
  return request("/harvest", {
    method: "POST",
    body: JSON.stringify({ nickname: identity.nickname, key: identity.key, zone, node: nodeId }),
  });
}

/* ---------------- 화면에 쓰는 작은 계산 ---------------- */

/** 지금 때릴 수 있는 가장 가까운 몬스터 — 플레이어 자리 (x, z) 기준 */
export function nearestMonster(
  monsters: ServerMonster[],
  x: number,
  z: number,
  maxDistance = 99,
): ServerMonster | null {
  let best: { distance: number; monster: ServerMonster } | null = null;
  for (const monster of monsters) {
    if (monster.dead || monster.breached) continue;
    const distance = Math.hypot(monster.x - x, monster.z - z);
    if (distance <= maxDistance && (!best || distance < best.distance)) {
      best = { distance, monster };
    }
  }
  return best?.monster ?? null;
}

/** 웨이브가 끝났을 때 화면에 남아 있으면 안 되는 몬스터 — 살아 있는 목록만 */
export function livingMonsters(wave: VillageWave | null): ServerMonster[] {
  if (!wave || !wave.active) return [];
  return wave.monsters.filter((monster) => !monster.dead && !monster.breached);
}

/**
 * 웨이브 배지 문구 — 평화면 다음 습격까지, 습격 중이면 남은 시간.
 *
 * 🕹️ v3.9.4 — 서버(또는 가짜 API)가 빈 응답을 주면 `remaining_sec`·`next_wave_sec` 이
 * `undefined` 라서 `Math.round(undefined)` 가 `NaN` → 화면에 `다음 습격까지 NaN:NaN` 이
 * 보였습니다(3.9.3 테스트 중 실제로 목격). 이제는 `--:--` 로 두고, 값이 하나라도
 * 없으면 문구 자체를 "확인 중"으로 바꿔 숫자를 지어내지 않습니다.
 */
export function waveBadge(wave: VillageWave | null): string {
  if (!wave) return "🛡️ 공용 웨이브 확인 중…";
  if (wave.active) {
    const left = clockText(wave.remaining_sec);
    return left === NO_CLOCK ? "⚔️ 습격 중!" : `⚔️ 습격 중! ${left}`;
  }
  const next = clockText(wave.next_wave_sec);
  return next === NO_CLOCK ? "🛡️ 다음 습격까지 --:--" : `🛡️ 다음 습격까지 ${next}`;
}

/** 시간을 읽을 수 없을 때 보이는 글자 — 0 으로 지어내지 않습니다. */
export const NO_CLOCK = "--:--";

/** 초 → `MM:SS`. 숫자가 아니면 `--:--` (NaN·undefined 방어) */
export function clockText(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return NO_CLOCK;
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/** 이번 웨이브에서 내가 넣은 피해·처치 */
export function myContribution(wave: VillageWave | null, nickname: string): WaveContribution {
  const row = wave?.contributions.find((entry) => entry.nickname === nickname);
  return row ?? { nickname, damage: 0, kills: 0 };
}

/** 몬스터 HP 비율(0~1) */
export function monsterHpRatio(monster: ServerMonster): number {
  if (!monster.max_hp) return 0;
  return Math.min(1, Math.max(0, monster.hp / monster.max_hp));
}

/**
 * ⚔️ v3.7.0 — 공격 버튼용 **앞쪽 우선 타겟**.
 *
 * 예전에는 가장 가까운 몬스터를 골라, 등 뒤 몬스터를 때리거나 사거리 밖에서
 * "가까이에 없어요"가 뜨는 일이 있었습니다. 이제 아바타가 보는 방향(±55°) 안의
 * 8m 안 몬스터를 먼저 고르고, 없으면 4.8m 안 가장 가까운 몬스터를 고릅니다.
 */
export function frontMonster(
  monsters: ServerMonster[],
  x: number,
  z: number,
  heading: number,
  range = 8,
  cone = Math.PI * 0.31,
): ServerMonster | null {
  let best: { distance: number; monster: ServerMonster } | null = null;
  for (const monster of monsters) {
    if (monster.dead || monster.breached) continue;
    const dx = monster.x - x;
    const dz = monster.z - z;
    const distance = Math.hypot(dx, dz);
    if (distance > range) continue;
    // heading 은 atan2(vx, vz) — 앞은 (sin, cos) 방향입니다.
    let diff = Math.atan2(dx, dz) - heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > cone) continue;
    if (!best || distance < best.distance) best = { distance, monster };
  }
  return best?.monster ?? nearestMonster(monsters, x, z, 4.8);
}

/**
 * 🏰 태린이 마을 v3.15.0 — **방어 타워 한 개 · 1~5단계** 규칙(Three 를 모르는 순수 셈).
 *
 * 2026-12-16 사용자 확정 사양(#20032)
 * - 마을 방어는 **방어 타워 1개**만. 예전의 방어선 3종(경찰 초소·특공대·포탑)과
 *   개인 무기·방어구·칼 휘두르기는 마을에서 **전부 없앱니다**.
 * - 타워는 **1단계 ~ 5단계**로 올라가고, 단계가 곧 "1분 동안 막아내는 몬스터 수"입니다.
 * - 마을 습격은 **몬스터 5마리 · 60초**로 고정합니다.
 *
 * 밸런스(왜 이 숫자인가)
 * - 몬스터 HP `RAID_MONSTER_HP = 50` · 타워 발사 간격 `1.0초` · 한 발 피해 = **단계 수**.
 *   그러면 단계 L 의 DPS 가 정확히 L 이라, 한 마리를 잡는 데 `50 / L` 초가 걸립니다.
 *   60초 안에 잡는 마릿수 = `floor(60 / (50 / L))` = **L** — 1단계 1마리 … 5단계 5마리.
 *   첫 발이 늦어도(몬스터가 걸어 들어오는 1~3초) 5마리까지 53초 안에 끝나 **7초 여유**가 있습니다.
 * - 사거리는 단계마다 조금씩 넓어지지만(11 → 13m), 몬스터가 타워 주위로 모이므로
 *   사거리 때문에 처치 수가 흔들리지 않습니다(5마리 모두 사거리 안).
 *
 * 재화
 * - 강화 재화는 **🛡️ 방어 훈장**입니다. 습격에서 타워가 잡은 마릿수만큼 쌓입니다
 *   (별은 서버 지갑이라 화면에서 함부로 차감하면 실제 별이 줄지 않아 거짓이 됩니다).
 */

import { readJSON, writeJSON } from "./storage";

/** 마을 안 방어 타워 자리 — 길 왼쪽 갓길(학교·독서실 앞), 길에서 확실히 보이는 자리 */
export const TOWER_SPOT = { x: -6.2, z: 1.4 } as const;

/** 마을 습격 규칙 — 사용자 확정 사양 */
export const RAID_MONSTER_COUNT = 5;
export const RAID_SECONDS = 60;
/** 습격은 10분마다(기존 마을 주기 그대로) */
export const RAID_PERIOD_SEC = 600;
/** 몬스터 한 마리 HP — 아래 밸런스 표 참고 */
export const RAID_MONSTER_HP = 50;
/** 타워 최대 단계 */
export const TOWER_MAX_LEVEL = 5;
/** 타워 사거리 안에 들어오면 화면에 `[방어 타워 강화]` 를 띄우는 거리(m) */
export const TOWER_NEAR_DISTANCE = 3.6;

export interface TowerLevelSpec {
  level: number;
  name: string;
  emoji: string;
  /** 한 발 피해 (= 단계) */
  damage: number;
  /** 사거리(m) */
  range: number;
  /** 발사 간격(초) */
  interval: number;
  /** 이 단계로 올리는 데 드는 방어 훈장 */
  costMedals: number;
  /** 1분(60초) 안에 막아내는 마릿수 = 단계 */
  killTarget: number;
  /** 타워 몸통 색 / 장식 색 */
  body: string;
  accent: string;
  desc: string;
}

/**
 * 1~5단계 표.
 * `costMedals` 는 "다음 단계로 올릴 때" 드는 값입니다(1단계는 시작 단계라 0).
 */
export const TOWER_LEVELS: TowerLevelSpec[] = [
  {
    level: 1,
    name: "나무 망루",
    emoji: "🏚️",
    damage: 1,
    range: 11,
    interval: 1,
    costMedals: 0,
    killTarget: 1,
    body: "#8d6a45",
    accent: "#c9a06a",
    desc: "나무로 짜 올린 첫 망루 — 1분에 1마리를 막아요",
  },
  {
    level: 2,
    name: "돌 탑",
    emoji: "🗿",
    damage: 2,
    range: 11.5,
    interval: 1,
    costMedals: 1,
    killTarget: 2,
    body: "#9aa3b2",
    accent: "#cfd6e2",
    desc: "돌을 쌓아 올린 탑 — 1분에 2마리를 막아요",
  },
  {
    level: 3,
    name: "철 타워",
    emoji: "🏗️",
    damage: 3,
    range: 12,
    interval: 1,
    costMedals: 2,
    killTarget: 3,
    body: "#7b8794",
    accent: "#aeb9c6",
    desc: "철골로 세운 타워 — 1분에 3마리를 막아요",
  },
  {
    level: 4,
    name: "번개 타워",
    emoji: "⚡",
    damage: 4,
    range: 12.5,
    interval: 1,
    costMedals: 3,
    killTarget: 4,
    body: "#5b6bb0",
    accent: "#8fe6ff",
    desc: "번개를 모아 쏘는 타워 — 1분에 4마리를 막아요",
  },
  {
    level: 5,
    name: "별빛 방어탑",
    emoji: "🌟",
    damage: 5,
    range: 13,
    interval: 1,
    costMedals: 4,
    killTarget: 5,
    body: "#6a4b9c",
    accent: "#ffe066",
    desc: "별빛을 두른 최종 방어탑 — 1분에 5마리 전부 막아요",
  },
];

/** 단계 값을 1~5 로 맞춥니다(0·NaN·과대값 방어) */
export function clampTowerLevel(value: unknown): number {
  const level = Math.round(Number(value));
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(TOWER_MAX_LEVEL, level));
}

export function towerSpec(level: unknown): TowerLevelSpec {
  return TOWER_LEVELS[clampTowerLevel(level) - 1]!;
}

/** 다음 단계(최고 단계면 null) */
export function nextTowerSpec(level: unknown): TowerLevelSpec | null {
  const current = clampTowerLevel(level);
  return TOWER_LEVELS[current] ?? null;
}

/* ------------------------------------------------------------------ *
 * 마을 습격 시계 — 10분마다 60초
 * ------------------------------------------------------------------ */

/** 서버와 같은 기준점(2026-01-01 00:00 KST) — `taerinDefense.WAVE_ANCHOR_TS` */
const RAID_ANCHOR_TS = 1767193200;

export interface RaidClock {
  /** 지금 습격 중인가 */
  active: boolean;
  /** 이번 습격 번호 */
  number: number;
  /** 습격이 끝날 때까지 남은 초(습격 중일 때) */
  remaining_sec: number;
  /** 다음 습격까지 남은 초 */
  next_sec: number;
  /** 습격이 시작된 지 지난 초 */
  into_sec: number;
}

export function raidClock(nowMs: number = Date.now()): RaidClock {
  const ts = (typeof nowMs === "number" && Number.isFinite(nowMs) ? nowMs : Date.now()) / 1000;
  const index = Math.floor((ts - RAID_ANCHOR_TS) / RAID_PERIOD_SEC);
  const start = RAID_ANCHOR_TS + index * RAID_PERIOD_SEC;
  const into = ts - start;
  const active = into < RAID_SECONDS;
  return {
    active,
    number: index,
    remaining_sec: active ? Math.max(0, Math.ceil(RAID_SECONDS - into)) : 0,
    next_sec: Math.max(1, Math.ceil(start + RAID_PERIOD_SEC - ts)),
    into_sec: Math.floor(into),
  };
}

/* ------------------------------------------------------------------ *
 * 몬스터 자리 — 타워 근처로 고정
 * ------------------------------------------------------------------ */

/**
 * 몬스터 5마리 시작 자리.
 * 길(도로) 위, 타워에서 **10~12m 앞**이라 걸어 들어오는 1~3초 뒤 바로 사거리에 들어옵니다.
 * (2026-12-16 사양: "스폰 위치와 이동 경로를 방어 타워 근처로 고정")
 */
export const RAID_SPAWNS: { x: number; z: number }[] = [
  { x: 2.6, z: -7.4 },
  { x: 1.2, z: -8.9 },
  { x: -0.4, z: -9.5 },
  { x: -2.0, z: -8.9 },
  { x: -3.4, z: -7.4 },
];

/**
 * 몬스터가 도착해 머무는 자리 — 타워 둘레 3.1m.
 * 모두 타워를 바라보고 서서 계속 사거리 안에 머뭅니다(엉뚱한 곳으로 걸어가지 않습니다).
 */
export const RAID_RING: { x: number; z: number }[] = [
  { x: TOWER_SPOT.x + 3.1, z: TOWER_SPOT.z - 0.2 },
  { x: TOWER_SPOT.x + 2.3, z: TOWER_SPOT.z + 2.1 },
  { x: TOWER_SPOT.x + 0.1, z: TOWER_SPOT.z + 3.1 },
  { x: TOWER_SPOT.x - 2.2, z: TOWER_SPOT.z + 2.2 },
  { x: TOWER_SPOT.x + 2.6, z: TOWER_SPOT.z - 2.0 },
];

/** 몬스터가 타워까지 걸어오는 속도(m/s) — 5마리가 줄지어 모입니다 */
export const RAID_MONSTER_SPEED = 2.6;

/** 타워 앞에 서는 경찰 NPC 자리(순수 장식 — 싸우지 않습니다) */
export const POLICE_SPOT = { x: -8.6, z: -0.6 } as const;

/* ------------------------------------------------------------------ *
 * 1분 시뮬레이션 — 화면과 같은 규칙으로 "몇 마리 잡는지" 셈
 * ------------------------------------------------------------------ */

export interface RaidSimulation {
  level: number;
  kills: number;
  shots: number;
  /** 처치 시각(초) 목록 */
  killTimes: number[];
  /** 1분 안에 막아낸 마릿수가 목표와 같은가 */
  meetsTarget: boolean;
}

/**
 * 타워 한 개가 1분 동안 몇 마리를 잡는지 계산합니다(화면 `taerinTower3D` 와 같은 규칙).
 *
 * - 몬스터는 `RAID_SPAWNS` 에서 `RAID_RING` 으로 걸어옵니다(도착 전에도 사거리면 맞습니다).
 * - 타워는 **가장 가까운 살아 있는 몬스터**를 1.0초마다 한 발씩 때립니다.
 * - 화면과 같은 식이라, 단위 테스트가 이 결과로 밸런스를 지킵니다.
 */
export function simulateTowerRaid(level: number, seconds: number = RAID_SECONDS): RaidSimulation {
  const spec = towerSpec(level);
  const monsters = RAID_SPAWNS.map((spawn, index) => ({
    index,
    x: spawn.x,
    z: spawn.z,
    hp: RAID_MONSTER_HP,
    dead: false,
  }));
  const step = 0.02;
  let shotAt = 0;
  let shots = 0;
  const killTimes: number[] = [];
  for (let t = 0; t <= seconds + 1e-9; t += step) {
    /* 몬스터 이동 — 링 자리로 걸어갑니다(도착하면 멈춤) */
    for (const monster of monsters) {
      if (monster.dead) continue;
      const target = RAID_RING[monster.index]!;
      const dx = target.x - monster.x;
      const dz = target.z - monster.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= 0.02) continue;
      const move = Math.min(distance, RAID_MONSTER_SPEED * step);
      monster.x += (dx / distance) * move;
      monster.z += (dz / distance) * move;
    }
    /* 발사 — 간격마다 사거리 안 가장 가까운 몬스터 */
    if (t + 1e-9 >= shotAt) {
      let best: { distance: number; monster: (typeof monsters)[number] } | null = null;
      for (const monster of monsters) {
        if (monster.dead) continue;
        const distance = Math.hypot(monster.x - TOWER_SPOT.x, monster.z - TOWER_SPOT.z);
        if (distance > spec.range) continue;
        if (!best || distance < best.distance) best = { distance, monster };
      }
      if (best) {
        shotAt = t + spec.interval;
        shots += 1;
        best.monster.hp -= spec.damage;
        if (best.monster.hp <= 0) {
          best.monster.dead = true;
          killTimes.push(Number(t.toFixed(2)));
        }
      } else {
        /* 사거리에 아무도 없으면 0.2초 뒤 다시 봅니다(발사 간격은 그대로) */
        shotAt = t + 0.2;
      }
    }
    if (monsters.every((monster) => monster.dead)) break;
  }
  return {
    level: spec.level,
    kills: killTimes.length,
    shots,
    killTimes,
    meetsTarget: killTimes.length >= spec.killTarget,
  };
}

/* ------------------------------------------------------------------ *
 * 내 타워 진행(단계 · 방어 훈장) — 기기에 저장
 * ------------------------------------------------------------------ */

export const TOWER_STORAGE_KEY = "taerin:tower:v3150";

export interface TowerProgress {
  /** 지금 단계(1~5) */
  level: number;
  /** 🛡️ 방어 훈장 */
  medals: number;
  /** 지금까지 타워가 잡은 마릿수 합계 */
  kills: number;
  /** 한 습격에서 가장 많이 막은 마릿수 */
  best_kills: number;
  /** 마지막으로 본 습격 번호 — 같은 습격을 두 번 세지 않게 */
  last_raid: number;
}

export const EMPTY_TOWER_PROGRESS: TowerProgress = {
  level: 1,
  medals: 0,
  kills: 0,
  best_kills: 0,
  last_raid: Number.NaN,
};

export function normalizeTowerProgress(raw: unknown): TowerProgress {
  const source = (raw ?? {}) as Partial<TowerProgress>;
  const medals = Math.max(0, Math.floor(Number(source.medals) || 0));
  return {
    level: clampTowerLevel(source.level),
    medals,
    kills: Math.max(0, Math.floor(Number(source.kills) || 0)),
    best_kills: Math.max(0, Math.floor(Number(source.best_kills) || 0)),
    last_raid: Number.isFinite(Number(source.last_raid)) ? Number(source.last_raid) : Number.NaN,
  };
}

export function readTowerProgress(): TowerProgress {
  try {
    return normalizeTowerProgress(readJSON<unknown>(TOWER_STORAGE_KEY, null));
  } catch {
    return { ...EMPTY_TOWER_PROGRESS };
  }
}

export function saveTowerProgress(progress: TowerProgress): TowerProgress {
  const next = normalizeTowerProgress(progress);
  try {
    writeJSON(TOWER_STORAGE_KEY, next);
  } catch {
    /* 저장이 막힌 브라우저(사생활 모드)에서도 화면은 계속 돌아갑니다 */
  }
  return next;
}

/** 습격이 끝났을 때 — 잡은 마릿수만큼 **방어 훈장**을 줍니다(같은 습격은 한 번만) */
export function settleTowerRaid(progress: TowerProgress, raidNumber: number, kills: number): TowerProgress {
  const before = normalizeTowerProgress(progress);
  if (Number.isFinite(before.last_raid) && before.last_raid === raidNumber) return before;
  const gained = Math.max(0, Math.floor(kills));
  return saveTowerProgress({
    ...before,
    medals: before.medals + gained,
    kills: before.kills + gained,
    best_kills: Math.max(before.best_kills, gained),
    last_raid: raidNumber,
  });
}

export interface TowerUpgradeResult {
  ok: boolean;
  message: string;
  progress: TowerProgress;
}

/** 방어 훈장을 내고 타워를 한 단계 올립니다(최고 단계면 그대로) */
export function upgradeTower(progress: TowerProgress, spendMedals = true): TowerUpgradeResult {
  const before = normalizeTowerProgress(progress);
  const next = nextTowerSpec(before.level);
  if (!next) {
    return { ok: false, message: "이미 5단계 — 최고 단계예요", progress: before };
  }
  const cost = spendMedals ? next.costMedals : 0;
  if (before.medals < cost) {
    return {
      ok: false,
      message: `🛡️ 방어 훈장이 ${cost - before.medals}개 모자라요 — 습격에서 타워로 몬스터를 막으면 쌓여요`,
      progress: before,
    };
  }
  const saved = saveTowerProgress({ ...before, level: next.level, medals: before.medals - cost });
  return { ok: true, message: `${next.emoji} ${next.name} ${next.level}단계로 강화했어요!`, progress: saved };
}

/** 검사(E2E)·관리자용 — 단계를 바로 맞춥니다 */
export function setTowerLevel(progress: TowerProgress, level: number): TowerProgress {
  const before = normalizeTowerProgress(progress);
  return saveTowerProgress({ ...before, level: clampTowerLevel(level) });
}

/** 화면에 보여 줄 한 줄 요약 — "1분에 N마리" */
export function towerTargetLine(level: unknown): string {
  const spec = towerSpec(level);
  return `${spec.killTarget}마리 / 1분`;
}

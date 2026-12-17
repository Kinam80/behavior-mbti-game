/**
 * ⚔️ 태린이 마을 전투 규칙 (v3.5.2) — **내 HP · 몬스터 HP · 타격감 · 보스**
 *
 * 2026-12-13 사용자 요청: *"몬스터를 잡으러 갔을 때 재미가 없다. 타격감도 있어야 하고,
 * 칼·갑옷을 강화하려는 목적이 생기도록 자기도 HP가 있고 몬스터도 HP가 있어야 하며,
 * 중간중간 강한 보스 몬스터도 한 마리씩 나와야 한다."*
 *
 * 이 파일은 **숫자만** 정합니다(3D·화면 코드는 이 값을 그대로 씁니다).
 * - 무기(검은별 교환소)를 끼면 **한 방 피해**가 커지고, 갑옷을 끼면 **내 HP·피해 감소**가 커집니다.
 * - 몬스터는 서버가 준 `hp`(1~6)를 화면용 HP로 늘려 씁니다(여러 번 때려야 쓰러짐).
 * - 보스는 같은 몬스터를 **관왕(👑)으로 승격**한 것이라 서버 id·드롭·리스폰이 그대로입니다.
 *   (그래서 보상을 서버 API와 충돌 없이 받습니다 — `bonus` 는 서버가 주면 화면이 더 보여 줍니다.)
 *
 * HP·피해는 **클라이언트 연출 값**입니다. 별·재료 같은 보상은 지금처럼 서버가 정합니다.
 */

import type { Equipment } from "./taerinDefense";

export interface CombatProfile {
  /** 한 번 벨 때의 기본 피해(무기 반영) */
  attack: number;
  /** 받는 피해 감소 계수(0~) — 갑옷 등급 */
  guard: number;
  /** 최대 HP */
  maxHp: number;
  weaponName: string;
  armorName: string;
  /**
   * 🎯 v3.17.0 — 치명타 확률(0~1). 없으면 기본 20%.
   * 세트(치명타 옵션)·유물·보유 효과가 여기에 더해집니다(최대 50%).
   */
  critChance?: number;
}

export const COMBAT = {
  /** 아무 장비 없이 시작하는 HP */
  baseHp: 60,
  /** 갑옷 guard 1당 늘어나는 HP */
  hpPerGuard: 20,
  /** 장비 없는 기본 검의 한 방 */
  baseAttack: 4,
  /** 무기 atk 1당 늘어나는 한 방 */
  attackPerGear: 3.2,
  /** 치명타 확률·배율 */
  critChance: 0.2,
  critMul: 2,
  /** 갑옷 guard 1당 피해 감소(18%) — 3이면 46%만 받습니다 */
  guardCut: 0.18,
  /** 서버 몬스터 hp(1~6) → 화면 HP 배율 */
  monsterHpScale: 3,
  /** 보스 HP 배율(같은 몬스터의 일반 HP에 곱함) */
  bossHpMul: 2.6,
  /** 보스가 주는 피해 배율 */
  bossHitMul: 2.1,
  /** 몬스터가 나를 때리는 거리 */
  monsterReach: 2.3,
  /** 몬스터 한 마리의 공격 간격(초) */
  monsterHitGap: 2.2,
  /** 보스 공격 간격(초) */
  bossHitGap: 1.9,
  /** 마지막 피격 뒤 이만큼 지나면 HP가 저절로 찹니다 */
  regenDelay: 5,
  /**
   * 💚 v3.17.0 — **최대 HP 비례 회복**(초당 비율).
   *
   * 2026-12-18 제보(`#21338`): "HP 60일 때도 700일 때도 똑같이 70씩 차서 피통이 클수록
   * 가득 차는 데 오래 걸린다". 이제 **최대 HP의 11.7%/초** — HP 60이면 초당 7(예전과 거의 같고),
   * HP 2,000이면 초당 234로 **가득까지 걸리는 시간(약 8.5초)이 언제나 같습니다**.
   */
  regenRatioPerSec: 0.117,
  /** 예전 고정 회복값(참고용) — 기본 HP 60 기준 7/초. 실제 계산은 `regenPerSecond()` */
  regenPerSec: 7,
  /** 기절 지속(초) — 이 동안은 맞지 않습니다 */
  faintSeconds: 2.4,
  /** 기절에서 일어날 때 채워지는 HP 비율 */
  reviveRatio: 0.6,
  /** 기절 직후 무적(초) */
  invulnSeconds: 3,
  /** 필드 보스가 죽고 다시 나오기까지(초) */
  bossRespawn: 60,
  /**
   * 🎯 v3.9.5 — 타격감
   * - `hitStop`: 내려치는 순간 세상이 멈칫하는 시간(초). 35~50ms 가 모바일 액션 게임의 표준입니다.
   * - `hitStopCrit`: 치명타는 조금 더 길게.
   * - `hitShake`: 그 순간 카메라가 흔들리는 크기(월드 단위, 지수로 잦아듭니다).
   */
  hitStop: 0.04,
  hitStopCrit: 0.06,
  hitShake: 0.13,
} as const;

/** 장비 → 내 전투 값. 서버가 닿지 않아도 기억해 둔 장비로 같은 값을 냅니다. */
export function combatProfile(equipment?: Equipment | null): CombatProfile {
  const weaponAtk = Math.max(0, equipment?.bonus?.atk ?? 0);
  const guard = Math.max(0, equipment?.bonus?.guard ?? 0);
  return {
    attack: Math.round(COMBAT.baseAttack + weaponAtk * COMBAT.attackPerGear),
    guard,
    maxHp: Math.round(COMBAT.baseHp + guard * COMBAT.hpPerGuard),
    weaponName: equipment?.weapon ? gearLabel(equipment.weapon) : "기본 검",
    armorName: equipment?.armor ? gearLabel(equipment.armor) : "맨몸",
    critChance: COMBAT.critChance,
  };
}

/**
 * 💚 v3.17.0 — 1초에 차는 HP. **최대 HP에 비례**하므로 피통이 커져도 가득 차는 시간이 같습니다.
 *
 * @param maxHp 지금 최대 HP
 * @param extraRatio 유물·세트가 더해 주는 추가 비율(0.02 = +2%/초)
 */
export function regenPerSecond(maxHp: number, extraRatio = 0): number {
  const hp = Number.isFinite(maxHp) ? Math.max(1, maxHp) : COMBAT.baseHp;
  const ratio = Math.max(0, COMBAT.regenRatioPerSec + Math.max(0, extraRatio));
  return Math.max(1, hp * ratio);
}

/** 0 → 가득까지 걸리는 시간(초) — 화면 안내용 */
export function fullHealSeconds(extraRatio = 0): number {
  const ratio = Math.max(0.01, COMBAT.regenRatioPerSec + Math.max(0, extraRatio));
  return Math.round((1 / ratio) * 10) / 10;
}

/** 회복 한 줄 안내 — `초당 최대 HP의 11.7% (가득까지 8.5초)` */
export function regenText(extraRatio = 0): string {
  const ratio = COMBAT.regenRatioPerSec + Math.max(0, extraRatio);
  return `초당 최대 HP의 ${Math.round(ratio * 1000) / 10}% (가득까지 ${fullHealSeconds(extraRatio)}초)`;
}

function gearLabel(id: string): string {
  const table: Record<string, string> = {
    "weapon-steel-greatsword": "강철 대검",
    "weapon-thunder-blade": "번개 검",
    "armor-guardian-plate": "수호자 갑옷",
    "armor-starlight-cape": "별빛 망토",
  };
  return table[id] ?? id;
}

/** 한 번 벨 때의 피해 — 0.85~1.15 흔들림 + 치명타(×2). `roll` 은 테스트가 넣습니다. */
export function playerStrike(
  profile: CombatProfile,
  roll: () => number = Math.random,
): { damage: number; crit: boolean } {
  const swing = 0.85 + roll() * 0.3;
  const chance = Math.min(1, Math.max(0, profile.critChance ?? COMBAT.critChance));
  const crit = roll() < chance;
  const damage = Math.max(1, Math.round(profile.attack * swing * (crit ? COMBAT.critMul : 1)));
  return { damage, crit };
}

/**
 * 갑옷을 뚫고 들어오는 실제 피해.
 *
 * 🛡️ v3.14.0 — 9부위 장비로 **방어력이 100을 넘는 시대**가 되어, guard 4(70%)에서 멈추던
 * 상한을 **완만하게 이어** 올렸습니다(최대 88%).
 *  - guard 0~3.9 : 예전 그대로 `guard × 18%` — v3.13.0 밸런스가 1도 바뀌지 않습니다.
 *  - guard 4 이상 : 70% → 88% 로 천천히 (신화 세트의 방어 +100 이 실제로 덜 아프게).
 */
export function reduceDamage(raw: number, guard: number): number {
  const points = Math.max(0, guard);
  const linear = Math.min(DEEP_CUT_FROM, points * COMBAT.guardCut);
  let cut = linear;
  if (linear >= DEEP_CUT_FROM) {
    const over = points - DEEP_CUT_FROM / COMBAT.guardCut;
    cut = DEEP_CUT_FROM + (DEEP_CUT_MAX - DEEP_CUT_FROM) * (over / (over + DEEP_CUT_SOFT));
  }
  return Math.max(1, Math.round(raw * (1 - Math.min(DEEP_CUT_MAX, cut))));
}

/** 방어 감소의 꺾임점(70%) · 최대(88%) · 완만함(클수록 천천히 오름) */
export const DEEP_CUT_FROM = 0.7;
export const DEEP_CUT_MAX = 0.88;
export const DEEP_CUT_SOFT = 10;

/** 몬스터 한 마리가 주는 피해(갑옷 반영 전) — 서버 hp 가 높을수록 아픕니다. */
export function monsterRawDamage(monsterHp: number, boss = false): number {
  const base = 3 + Math.max(1, monsterHp) * 1.1;
  return Math.max(2, Math.round(base * (boss ? COMBAT.bossHitMul : 1)));
}

/** 화면에 쓸 몬스터 최대 HP — 보스는 몇 배 더 단단합니다. */
export function monsterMaxHp(serverHp: number, boss = false): number {
  const normal = Math.max(6, Math.round(Math.max(1, serverHp) * COMBAT.monsterHpScale));
  return boss ? Math.round(normal * COMBAT.bossHpMul) + 8 : normal;
}

/** 보스가 되면 몇 번 더 때려야 쓰러지는지(화면 안내용) */
export function hitsToKill(attack: number, maxHp: number): number {
  return Math.max(1, Math.ceil(maxHp / Math.max(1, attack)));
}

/**
 * 🕳️ v3.17.0 — **소굴 우두머리**의 화면 HP 기준값(서버 hp 1~6 눈금).
 *
 * 내 한 방의 **약 12배**가 되도록 잡아, 장비가 약해도 강해도 "서녀 대 베고 끝나는" 느낌을 줍니다.
 * (예전 `hp: 16` 고정값은 기본 장비로 40대를 베아 했고, 경찰 AI 가 다 잡을 때까지 기다려야 했습니다.)
 */
export function lairBossServerHp(attack: number): number {
  const hits = 12;
  const expected = Math.max(1, attack) * hits * (1 + COMBAT.critChance * (COMBAT.critMul - 1));
  const serverHp = expected / (COMBAT.monsterHpScale * COMBAT.bossHpMul);
  return Math.max(6, Math.min(600, Math.round(serverHp)));
}

/** 떠오르는 데미지 숫자 — `-28`, 치명타면 `💥 -42` */
export function damageText(damage: number, crit = false): string {
  return crit ? `💥 -${damage}` : `-${damage}`;
}

/** HP 비율(0~1) — 게이지 폭 */
export function hpRatio(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || !Number.isFinite(maxHp) || maxHp <= 0) return 0;
  return Math.min(1, Math.max(0, hp / maxHp));
}

/* ------------------------------------------------------------------ *
 * 보스 승격 — 같은 몬스터를 👑 로
 * ------------------------------------------------------------------ */

export interface BossTag {
  name: string;
  boss: true;
}

/** 이름 앞에 👑 를 붙입니다(이미 붙어 있으면 그대로). */
export function bossName(name: string): string {
  return name.startsWith("👑") ? name : `👑 ${name} 대장`;
}

/**
 * 구역(필드)의 보스 — 그 구역에서 **가장 단단한 몬스터 한 마리**를 승격합니다.
 * 서버 id 를 그대로 쓰므로 사냥 보상·리스폰이 기존 규칙과 똑같이 동작합니다.
 */
export function fieldBossId(monsters: { id: string; hp: number }[]): string | null {
  let best: { id: string; hp: number } | null = null;
  for (const monster of monsters) {
    if (!best || monster.hp > best.hp) best = monster;
  }
  return best ? best.id : null;
}

export interface WaveBossInsertable {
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
  boss?: boolean;
}

/**
 * 웨이브 한 판에 **보스 한 마리**를 끼워 넣습니다 — 가장 단단한 몬스터를 승격해
 * 무리 가운데에 둡니다(앞 무리가 들어온 뒤라야 만나게 됩니다).
 */
export function withWaveBoss<T extends WaveBossInsertable>(monsters: T[]): T[] {
  // 한 마리짜리(소굴 우두머리 전투)에는 보스를 더 넣지 않습니다 — 그 자체가 보스입니다.
  if (monsters.length < 2) return monsters;
  if (monsters.some((monster) => monster.boss)) return monsters;
  let bestIndex = 0;
  monsters.forEach((monster, index) => {
    if (monster.hp > monsters[bestIndex]!.hp) bestIndex = index;
  });
  const source = monsters[bestIndex]!;
  const boss: T = {
    ...source,
    id: `${source.id}-boss`,
    name: bossName(source.name),
    hp: source.hp,
    speed: source.speed * 0.82,
    dark: source.dark + 2,
    boss: true,
    desc: `${source.name} 무리의 우두머리 — 일반보다 크고 단단해요`,
  };
  const out = [...monsters];
  out.splice(Math.min(out.length, Math.floor(out.length / 2) + 1), 0, boss);
  return out;
}

/** 보스가 쓰러졌을 때 웨이브 보상에 세는 마릿수(일반 1 → 보스 3) */
export const BOSS_KILL_WEIGHT = 3;

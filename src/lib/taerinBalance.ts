/**
 * ⚖️ v3.14.0 — **전투 밸런스 한 곳** (사냥터 존 1~4 · 사냥터 보스 · 파티 던전 보스 1~20).
 *
 * 2026-12-17 권기남 님 요청(v3.14.0)
 *  - 파티 던전 보스를 **1~20번**으로 늘린다 — **1~10번 값은 v3.13.0 그대로** 두고,
 *    11~20번은 **9부위 장비 파밍 + 고강화(+1~+50) + 세트 + 파티 협동**이 없으면 못 잡게 배치한다.
 *  - 사냥터에 최상위 **존 4(심연/전장)** 를 더한다 — 11~20번 던전과 맞물리는 고스펙.
 *
 * 이 파일은 **숫자와 판정만** 정합니다(3D·화면·서버는 이 값을 그대로 씁니다).
 * `taerinDungeon.ts`(보스) · `taerinRoomData.ts`(사냥터)가 여기서 값을 가져가고,
 * `npm test` 의 `taerinBalance.test.ts` / `taerinV3140.test.ts` 가 "기본 장비로 잡히면 안 되는 보스"를
 * 숫자로 확인합니다.
 *
 * ## 싸움 계산(테스트와 같은 규칙)
 *  - 내 한 방 = `attack` (치명타 20% ×2 를 기대값 1.2 배로 반영)
 *  - 한 번 휘두르는 데 `PLAYER_SWING`(0.5초) — 누르고 있으면 이 간격으로 계속 칩니다.
 *  - 보스가 나를 때리는 간격 = `BOSS_HIT_GAP`(1.9초), 일반 몬스터 `MONSTER_HIT_GAP`(2.2초)
 *  - 맞는 피해 = `reduceDamage(보스 damage, 내 guard)` — 갑옷은 피해를 최대 88% 깎습니다.
 *  - 마지막 피격 뒤 5초가 지나면 **최대 HP 비례**(초당 11.7%)로 HP가 찹니다 — 피통이 커져도
 *    가득 차는 시간이 같습니다(v3.17.0).
 */

import { COMBAT, reduceDamage, regenPerSecond } from "./taerinCombat";

/** 한 번 휘두르는 데 걸리는 시간(초) — 난이도 계산의 기준 박자
 *
 * ⚔️ v3.16.1 — 화면의 칼질은 0.4초(`taerinSwing.SWING_SECONDS.attack`)로 빨라졌지만,
 * 이 시뮬레이션은 **v3.13.0~v3.14.0 에 확정한 난이도 곡선**(기본 장비로 3번부터 불가 등)을
 * 그대로 재기 위해 **0.5초 기준(보수적)** 을 유지합니다. 실제 화면은 이 계산보다 조금 더 빠릅니다.
 */
export const PLAYER_SWING = 0.5;
/** 치명타를 기대값으로 반영한 배율 — 20% 확률 ×2 */
export const CRIT_EXPECT = 1 + COMBAT.critChance * (COMBAT.critMul - 1);
/** 보스·일반 몬스터가 나를 때리는 간격(초) */
export const BOSS_HIT_GAP = COMBAT.bossHitGap;
export const MONSTER_HIT_GAP = COMBAT.monsterHitGap;
/** 첫 반격까지(초) — 몬스터가 나를 알아채고 다가오는 시간 */
export const FIRST_HIT = 1.5;
/** 이만큼 싸워도 못 끝내면 "못 잡는 것"으로 봅니다 */
export const FIGHT_LIMIT_SEC = 180;

export interface FighterLike {
  attack: number;
  guard: number;
  maxHp: number;
}

export interface FoeLike {
  hp: number;
  damage: number;
  boss?: boolean;
}

export interface FightResult {
  /** 이겼는가 */
  won: boolean;
  /** 보스를 쓰러뜨린 시각(초) — 졌으면 버틴 시간 */
  seconds: number;
  /** 남은 HP(0~1) */
  hpLeft: number;
  /** 필요했던 타격 수 */
  hits: number;
}

/**
 * 한 판을 0.05초 단위로 계산합니다 — 화면과 같은 규칙(휘두르기·반격 간격·회복).
 * 기대값(치명타 평균)으로 계산하므로 같은 입력이면 언제나 같은 답이 나옵니다(테스트용).
 */
export function simulateFight(player: FighterLike, foe: FoeLike, options: { party?: number } = {}): FightResult {
  const dt = 0.05;
  const party = Math.max(1, Math.round(options.party ?? 1));
  const foeHp = Math.max(1, foe.hp);
  const hitGap = foe.boss ? BOSS_HIT_GAP : MONSTER_HIT_GAP;
  /* 파티원이 N명이면 같은 시간에 N명이 함께 때립니다(보스 HP 를 나눠 깎는 셈). */
  const dps = (player.attack * CRIT_EXPECT) / PLAYER_SWING;
  const survive = foe.damage > 0 ? reduceDamage(foe.damage, player.guard) : 0;
  let hp = player.maxHp;
  let remaining = foeHp;
  let lastHurt = -99;
  let nextHit = FIRST_HIT;
  let time = 0;
  while (time < FIGHT_LIMIT_SEC) {
    time += dt;
    /* 내 타격 — dt 동안 들어간 피해 */
    remaining -= dps * party * dt;
    if (remaining <= 0) {
      return {
        won: true,
        seconds: Number(time.toFixed(2)),
        hpLeft: Number(Math.max(0, hp / player.maxHp).toFixed(3)),
        hits: Math.ceil(foeHp / Math.max(1, player.attack * CRIT_EXPECT)),
      };
    }
    /* 회복 — 마지막으로 맞은 지 5초가 지났으면 (최대 HP 비례) */
    if (time - lastHurt > COMBAT.regenDelay) hp = Math.min(player.maxHp, hp + regenPerSecond(player.maxHp) * dt);
    /* 반격 — 파티면 표적이 번갈아 바뀌어 한 사람이 맞는 양이 1/N 로 줄어듭니다. */
    if (survive > 0 && time >= nextHit) {
      nextHit = time + hitGap;
      hp -= survive / party;
      lastHurt = time;
      if (hp <= 0) {
        return { won: false, seconds: Number(time.toFixed(2)), hpLeft: 0, hits: 0 };
      }
    }
  }
  return { won: false, seconds: FIGHT_LIMIT_SEC, hpLeft: Number((hp / player.maxHp).toFixed(3)), hits: 0 };
}

export type Difficulty = "쉬움" | "보통" | "아슬아슬" | "불가";

/** 남은 HP 로 난이도를 한 단어로 — 화면·검사가 같은 말을 씁니다. */
export function difficultyOf(result: FightResult): Difficulty {
  if (!result.won) return "불가";
  if (result.hpLeft >= 0.5) return "쉬움";
  if (result.hpLeft >= 0.25) return "보통";
  return "아슬아슬";
}

/* ------------------------------------------------------------------ *\
 * ① 사냥터 방 — 존 1(초급) · 존 2(중급) · 존 3(상급) · 존 4(심연/전장) · 보스의 둥지
\* ------------------------------------------------------------------ */

export interface HuntMonsterStats {
  /** 화면 HP — 여러 번 때려야 쓰러집니다 */
  maxHp: number;
  /** 한 대 맞을 때의 피해(갑옷 반영 전) */
  damage: number;
}

export type HuntBandId = "zone1" | "zone2" | "zone3" | "zone4" | "boss";

/**
 * 존별 몬스터 — 존 1 은 기본 장비로 **무난**, 존 2 는 **아프고 오래**, 존 3 은 **기본 장비로 불가**,
 * **존 4(심연/전장)** 는 9부위 장비와 강화를 갖춘 사람의 사냥터, 보스의 둥지는 그 끝의 최종 사냥 보스.
 * (값의 근거는 `taerinBalance.test.ts` — 기본 장비로 존 1 은 이기고 존 3·4 는 지는지 확인)
 */
export const HUNT_ZONE_STATS: Record<HuntBandId, HuntMonsterStats> = {
  /* 기본 장비(공격 4 · HP 60): 6방에 쓰러지고, 맞아도 20대는 버팁니다 */
  zone1: { maxHp: 24, damage: 3 },
  /* 기본 장비: 23방(11초) 동안 맞으면서 6대(13초)면 눕습니다 — 물약·조심 필요 */
  zone2: { maxHp: 90, damage: 10 },
  /* 기본 장비: 4대면 눕습니다 — 던전 장비(3단계 이상) 없이는 못 잡습니다 */
  zone3: { maxHp: 420, damage: 18 },
  /* 🌑 존 4(심연/전장) — 9부위 장비(10단계 이상) + 강화가 있어야 편합니다 */
  zone4: { maxHp: 20000, damage: 140 },
  /* 사냥터 최종 보스 — [신화 전장 세트]나 심연 세트(+강화)급이 아니면 버겁습니다 */
  boss: { maxHp: 70000, damage: 240 },
};

/* ------------------------------------------------------------------ *\
 * ② 파티 던전 보스 1~20 — HP·공격
\* ------------------------------------------------------------------ */

/**
 * 1번이 가장 약하고 20번이 가장 강합니다.
 *  - **1~10번은 v3.13.0 값 그대로**(난이도 곡선 유지).
 *  - 11~20번은 **9부위 장비를 모으고 강화해야** 잡힙니다:
 *    같은 번호의 장비를 다 갖춘 혼자로는 11~19번이 대개 불가, 2인 파티면 가능,
 *    **16~20번은 [신화 전장 세트] + 강화 + 파티**가 필요합니다(`taerinBalance.test.ts` 가 확인).
 */
export const DUNGEON_BOSS_STATS: { no: number; maxHp: number; damage: number }[] = [
  { no: 1, maxHp: 60, damage: 6 },
  { no: 2, maxHp: 100, damage: 10 },
  { no: 3, maxHp: 700, damage: 20 },
  { no: 4, maxHp: 1100, damage: 26 },
  { no: 5, maxHp: 1500, damage: 32 },
  { no: 6, maxHp: 2000, damage: 40 },
  { no: 7, maxHp: 2600, damage: 48 },
  { no: 8, maxHp: 3200, damage: 56 },
  { no: 9, maxHp: 3900, damage: 64 },
  { no: 10, maxHp: 4800, damage: 74 },
  /* ---- 11~20번 — 심연의 문을 넘은 자들의 구간 ---- */
  { no: 11, maxHp: 36000, damage: 110 },
  { no: 12, maxHp: 40000, damage: 124 },
  { no: 13, maxHp: 60000, damage: 140 },
  { no: 14, maxHp: 85000, damage: 158 },
  { no: 15, maxHp: 120000, damage: 178 },
  { no: 16, maxHp: 165000, damage: 200 },
  { no: 17, maxHp: 215000, damage: 224 },
  { no: 18, maxHp: 290000, damage: 250 },
  { no: 19, maxHp: 480000, damage: 278 },
  { no: 20, maxHp: 700000, damage: 310 },
];

export const DUNGEON_BOSS_COUNT = DUNGEON_BOSS_STATS.length;

export function bossStats(no: number): { maxHp: number; damage: number } {
  return DUNGEON_BOSS_STATS.find((row) => row.no === no) ?? DUNGEON_BOSS_STATS[0];
}

/**
 * 난이도 안내 문구 — 화면(보스 목록·입장 카드)이 그대로 씁니다.
 * `solo` = 그 보스에 맞는 장비를 든 혼자, `default` = 기본 장비 혼자.
 */
export function bossChallengeText(no: number): string {
  if (no === 1) return "기본 장비로도 잡을 수 있어요";
  if (no === 2) return "기본 장비로는 아슬아슬 — 회복하며 도전";
  if (no <= 5) return "이전 단계 장비를 갖추고 도전";
  if (no <= 10) return "상위 장비 강화(+10 이상) 또는 2인 파티 권장";
  if (no <= 14) return "9부위 장비 + 강화 · 2인 파티 필요";
  if (no <= 17) return "[신화 전장 세트] 파츠 + 강화 · 파티 권장";
  return "[신화 전장 세트] 9/9 + 고강화 + 파티 필수";
}

/**
 * 🏰 v3.14.0 — **파티 던전 방**의 보스 20마리 · **장비 9부위** · 세트 · 드롭 · 중복 합성(+1~+50).
 *
 * 2026-12-17 권기남 님 요청(v3.14.0)
 *  1. 장비 슬롯을 **[무기 / 방어구] 2칸 → 9부위** 로 나눕니다.
 *     무기 1(weapon) · 방어구 4(top 상의, bottom 하의, gloves 장갑, shoes 신발) ·
 *     장신구 4(ring 반지, bracelet 팔찌, necklace 목걸이, earring 귀걸이).
 *     예전 기기 저장(`taerin:dungeon:v1`)의 `equippedWeapon`·`equippedArmor`·`kind:"armor"` 는
 *     읽을 때 **자동으로 새 모양으로 옮깁니다**(`readInventory` 의 마이그레이션) — 장비가 사라지지 않습니다.
 *  2. 파티 던전 보스를 **1번~20번**으로 늘립니다(1~10번 난이도 곡선은 그대로).
 *  3. 장비에 `setId`/`setName` 을 넣고 **세트 진행(2/9, 5/9, 9/9)** 과 효과를 계산합니다.
 *     최상위 **[신화 전장 세트]**(9부위) — 기본 스탯 합계 **공격 +1,000 / 방어 +100**,
 *     풀세트(9/9)면 **파티원 전원 공격 +100%**(여러 명이 착용해도 한 번만).
 *
 * 이 파일은 **숫자와 규칙만** 정합니다(3D·화면은 이 값을 그대로 씁니다).
 * 강화 확률·파괴는 예전 그대로이고, `gearStats` 한 함수가 목록·배지·전투의 유일한 계산식입니다.
 */

import { bossStats } from "./taerinBalance";

/* ------------------------------------------------------------------ *\
 * 9부위 — 슬롯 이름과 순서 (장비창·보관함·서버가 같은 순서로 그립니다)
\* ------------------------------------------------------------------ */

export type GearSlot =
  | "weapon"
  | "top"
  | "bottom"
  | "gloves"
  | "shoes"
  | "ring"
  | "bracelet"
  | "necklace"
  | "earring";

/** 화면에 보이는 순서 — 무기 → 방어구 4 → 장신구 4 */
export const GEAR_SLOTS: GearSlot[] = [
  "weapon",
  "top",
  "bottom",
  "gloves",
  "shoes",
  "ring",
  "bracelet",
  "necklace",
  "earring",
];

/** 방어구 4부위 — **3D 외형**이 있는 슬롯(전투 방에서만 덧입힘) */
export const BODY_SLOTS: GearSlot[] = ["top", "bottom", "gloves", "shoes"];
/** 장신구 4부위 — 3D 외형 없이 아이콘·스탯·세트 효과만 */
export const JEWELRY_SLOTS: GearSlot[] = ["ring", "bracelet", "necklace", "earring"];

export interface SlotMeta {
  slot: GearSlot;
  label: string;
  short: string;
  emoji: string;
  /** 방어구(몸)인지 — 3D 외형을 붙이는 부위 */
  body: boolean;
  group: "무기" | "방어구" | "장신구";
}

export const SLOT_META: Record<GearSlot, SlotMeta> = {
  weapon: { slot: "weapon", label: "무기", short: "무기", emoji: "⚔️", body: false, group: "무기" },
  top: { slot: "top", label: "상의", short: "상의", emoji: "🛡️", body: true, group: "방어구" },
  bottom: { slot: "bottom", label: "하의", short: "하의", emoji: "🦵", body: true, group: "방어구" },
  gloves: { slot: "gloves", label: "장갑", short: "장갑", emoji: "🧤", body: true, group: "방어구" },
  shoes: { slot: "shoes", label: "신발", short: "신발", emoji: "👢", body: true, group: "방어구" },
  ring: { slot: "ring", label: "반지", short: "반지", emoji: "💍", body: false, group: "장신구" },
  bracelet: { slot: "bracelet", label: "팔찌", short: "팔찌", emoji: "🔗", body: false, group: "장신구" },
  necklace: { slot: "necklace", label: "목걸이", short: "목걸이", emoji: "📿", body: false, group: "장신구" },
  earring: { slot: "earring", label: "귀걸이", short: "귀걸이", emoji: "💠", body: false, group: "장신구" },
};

export function isGearSlot(value: string): value is GearSlot {
  return (GEAR_SLOTS as string[]).includes(value);
}

/** 강화 최고 단계 — 사용자 지시 `+50` */
export const DUNGEON_MAX_LEVEL = 50;
/** 같은 장비를 재료로 쓸 때 한 번에 오르는 단계 */
export const DUNGEON_MERGE_STEP = 1;

/**
 * 강화 1단계가 올려 주는 값 — **부위마다 다릅니다.**
 *  - 무기   : 공격 +1
 *  - 방어구 : 방어 +1, 최대 HP +12
 *  - 장신구 : 공격 +1
 * (v3.13.0 의 "무기 +1 → 공격 +1 / 방어구 +1 → 방어 +1 · HP +12" 규칙을 9부위로 그대로 넓힌 것)
 */
export const SLOT_LEVEL_GAIN: Record<GearSlot, { attack: number; guard: number; hp: number }> = {
  weapon: { attack: 1, guard: 0, hp: 0 },
  top: { attack: 0, guard: 1, hp: 12 },
  bottom: { attack: 0, guard: 1, hp: 12 },
  gloves: { attack: 0, guard: 1, hp: 12 },
  shoes: { attack: 0, guard: 1, hp: 12 },
  ring: { attack: 1, guard: 0, hp: 0 },
  bracelet: { attack: 1, guard: 0, hp: 0 },
  necklace: { attack: 1, guard: 0, hp: 0 },
  earring: { attack: 1, guard: 0, hp: 0 },
};

/* ------------------------------------------------------------------ *\
 * 세트 — 하위/중위 세트 + 최상위 [신화 전장 세트]
\* ------------------------------------------------------------------ */

export interface SetStage {
  /** 이 개수 이상 착용하면 켜집니다 */
  need: number;
  attack?: number;
  guard?: number;
  hp?: number;
  /** 🎯 v3.17.0 — 치명타 확률 %p */
  crit?: number;
  /** 파티원 전원 공격 배율(9/9 신화 = 2) */
  partyAttackMul?: number;
  text: string;
}

export interface GearSet {
  id: string;
  name: string;
  emoji: string;
  /** 이 세트의 전체 부위 수 */
  total: number;
  color: string;
  stages: SetStage[];
}

export const GEAR_SETS: Record<string, GearSet> = {
  /**
   * 🛡️ **수호자 세트** — 5등급 **무기 + 방어구 4부위**(5부위).
   * v3.17.0 — 5등급 상의(`수호자 판금`)가 세트에서 빠져 4/5 로 보이던 것을 바로잡았습니다.
   * 첫 단계는 2부위가 아니라 **3부위**부터(무기 하나만으론 켜지지 않게 — 기존 난이도 곡선 유지).
   */
  guardian: {
    id: "guardian",
    name: "수호자 세트",
    emoji: "🛡️",
    total: 5,
    color: "#c9a7ff",
    stages: [
      { need: 3, attack: 25, text: "3/5 — 공격력 +25" },
      { need: 4, guard: 15, text: "4/5 — 방어력 +15" },
      { need: 5, attack: 60, text: "5/5 — 공격력 +60 · 수호자의 빛" },
    ],
  },
  abyss: {
    id: "abyss",
    name: "심연 세트",
    emoji: "🌑",
    total: 9,
    color: "#8b5cf6",
    stages: [
      { need: 3, attack: 80, text: "3/9 — 공격력 +80" },
      { need: 6, guard: 50, text: "6/9 — 방어력 +50" },
      { need: 9, attack: 220, text: "9/9 — 공격력 +220 · 심연의 힘" },
    ],
  },
  /** 🌑 **심연 파편 세트** — 11등급 방어구·장신구 6부위 + 심연의 검(v3.17.0) */
  abyss_shard: {
    id: "abyss_shard",
    name: "심연 파편 세트",
    /* 🐞 v3.17.0 — `🕳️` 는 기기에 따라 **검은 타원**으로만 그려져 세트 이름이 보이지 않았습니다. */
    emoji: "🌘",
    total: 7,
    color: "#a78bfa",
    stages: [
      { need: 2, attack: 40, text: "2/7 — 공격력 +40" },
      { need: 4, hp: 120, text: "4/7 — 최대 HP +120" },
      { need: 7, attack: 120, crit: 1.5, text: "7/7 — 공격력 +120 · 치명타 +1.5%p" },
    ],
  },
  /** 💥 **균열 세트** — 12등급 상의·신발·반지·목걸이·귀걸이 5부위(v3.17.0) */
  rift: {
    id: "rift",
    name: "균열 세트",
    emoji: "💥",
    total: 5,
    color: "#f472b6",
    stages: [
      { need: 2, attack: 45, text: "2/5 — 공격력 +45" },
      { need: 3, guard: 25, text: "3/5 — 방어력 +25" },
      { need: 5, attack: 110, crit: 2, text: "5/5 — 공격력 +110 · 치명타 +2%p" },
    ],
  },
  /** 🌌 **성운 세트** — 성운의 창 + 13등급 하의·장갑·신발·팔찌·목걸이 6부위(v3.17.0) */
  nebula: {
    id: "nebula",
    name: "성운 세트",
    emoji: "🌌",
    total: 6,
    color: "#60a5fa",
    stages: [
      { need: 2, attack: 60, text: "2/6 — 공격력 +60" },
      { need: 4, guard: 35, hp: 150, text: "4/6 — 방어력 +35 · 최대 HP +150" },
      { need: 6, attack: 160, crit: 2.5, text: "6/6 — 공격력 +160 · 치명타 +2.5%p" },
    ],
  },
  /** 🔥 **종말 세트** — 종말의 도끼 + 14등급 방어구·장신구 8부위 = **9부위**(v3.17.0) */
  doom: {
    id: "doom",
    name: "종말 세트",
    emoji: "🔥",
    total: 9,
    color: "#fb7185",
    stages: [
      { need: 3, attack: 120, text: "3/9 — 공격력 +120" },
      { need: 6, guard: 45, hp: 300, text: "6/9 — 방어력 +45 · 최대 HP +300" },
      { need: 9, attack: 300, crit: 3, text: "9/9 — 공격력 +300 · 치명타 +3%p" },
    ],
  },
  /**
   * 👑 **최상위 [신화 전장 세트]** — 9부위 전부.
   * 기본 스탯 합계가 정확히 **공격 +1,000 / 방어 +100** 이고(부위별 분배),
   * 9/9 를 채우면 **파티원 전원 공격 +100%** 가 켜집니다(여러 명이 입어도 1회).
   */
  mythic_warlord: {
    id: "mythic_warlord",
    name: "신화 전장 세트",
    emoji: "👑",
    total: 9,
    color: "#ffd166",
    stages: [
      { need: 2, hp: 100, text: "2/9 — 최대 HP +100" },
      { need: 5, guard: 30, text: "5/9 — 방어력 +30" },
      { need: 7, attack: 100, text: "7/9 — 공격력 +100" },
      { need: 9, partyAttackMul: 2, crit: 3, text: "9/9 — 파티원 전원 공격력 +100% (×2) · 치명타 +3%p" },
    ],
  },
};

/** 세트 목록 순서 — 상위 세트를 뒤에(장비창·도감이 이 순서로 그립니다) */
export const GEAR_SET_ORDER: string[] = [
  "guardian",
  "abyss",
  "abyss_shard",
  "rift",
  "nebula",
  "doom",
  "mythic_warlord",
];

export const MYTHIC_SET_ID = "mythic_warlord";

/* ------------------------------------------------------------------ *\
 * 장비 한 벌 — 9부위
\* ------------------------------------------------------------------ */

/** `kind` 는 화면·저장 호환용 분류입니다(무기 / 방어구 / 장신구). 진짜 기준은 `slot` */
export type GearKind = "weapon" | "armor" | "accessory";

export interface DungeonGear {
  id: string;
  slot: GearSlot;
  kind: GearKind;
  name: string;
  emoji: string;
  /** 1(동굴) … 20(신화) — 무기 모양·갑옷 두께·드롭 단계 */
  tier: number;
  /** `기본` · `1강` · `1광` … */
  grade: string;
  /** 기본 공격력 */
  attack: number;
  /** 기본 방어력 */
  guard: number;
  /** 기본 최대 HP 보너스(방어구) */
  hp: number;
  color: string;
  glow: string;
  desc: string;
  setId?: string;
  setName?: string;
  /** 목록·드롭 카드에 쓰는 대표 수치(무기·장신구 = 공격, 방어구 = 방어) */
  power: number;
}

interface GearSeed {
  id: string;
  slot: GearSlot;
  name: string;
  emoji: string;
  tier: number;
  grade: string;
  attack?: number;
  guard?: number;
  color: string;
  glow: string;
  desc: string;
  setId?: string;
}

/** 부위·등급 공통 — HP 는 방어구만 `방어 × 12` 로 자동 계산합니다(예전 규칙 그대로). */
function makeGear(seed: GearSeed): DungeonGear {
  const slot = seed.slot;
  const kind: GearKind = slot === "weapon" ? "weapon" : BODY_SLOTS.includes(slot) ? "armor" : "accessory";
  const attack = Math.max(0, Math.round(seed.attack ?? 0));
  const guard = Math.max(0, Math.round(seed.guard ?? (kind === "armor" ? 1 : 0)));
  const hp = kind === "armor" ? guard * 12 : 0;
  const set = seed.setId ? GEAR_SETS[seed.setId] : null;
  return {
    id: seed.id,
    slot,
    kind,
    name: seed.name,
    emoji: seed.emoji,
    tier: seed.tier,
    grade: seed.grade,
    attack,
    guard,
    hp,
    color: seed.color,
    glow: seed.glow,
    desc: seed.desc,
    setId: seed.setId,
    setName: set?.name,
    power: kind === "armor" ? guard : attack,
  };
}

/* ------------------------------------------------------------------ *\
 * 1~11단계 무기 — 1~5번 보스의 기본 무기, 6~10번은 성검 강화, 11은 4광
\* ------------------------------------------------------------------ */

const WEAPONS: GearSeed[] = [
  { id: "dun-weapon-1", slot: "weapon", name: "강철 장검", emoji: "🗡️", tier: 1, grade: "기본", attack: 8, color: "#9fb4c9", glow: "#dbe9f7", desc: "동굴 슬라임 왕의 이빨을 벼려 만든 첫 장검" },
  { id: "dun-weapon-2", slot: "weapon", name: "서리 도끼", emoji: "🪓", tier: 2, grade: "기본", attack: 12, color: "#7fd0ea", glow: "#c8f1ff", desc: "미로 다람쥐 대장의 둥지에서 얼어붙은 도끼날" },
  { id: "dun-weapon-3", slot: "weapon", name: "번개 창", emoji: "🔱", tier: 3, grade: "기본", attack: 16, color: "#ffd166", glow: "#fff3b0", desc: "돌 골렘의 심장에 박혀 있던 번쩍이는 창" },
  { id: "dun-weapon-4", slot: "weapon", name: "화염 대검", emoji: "🔥", tier: 4, grade: "기본", attack: 22, color: "#ff8a5c", glow: "#ffd0b0", desc: "박쥐 군주의 날개를 태워 만든 붉은 대검" },
  { id: "dun-weapon-5", slot: "weapon", name: "수호자의 성검", emoji: "⚔️", tier: 5, grade: "기본", attack: 28, color: "#c9a7ff", glow: "#e9d9ff", desc: "유적 수호자의 빛나는 성검 — 6번 보스부터 이 검을 강화한 형태가 나온다", setId: "guardian" },
  { id: "dun-weapon-6", slot: "weapon", name: "1강 수호자의 성검", emoji: "⚔️", tier: 6, grade: "1강", attack: 36, color: "#ffd166", glow: "#fff3c0", desc: "5번 보스의 성검을 1강까지 벼린 형태" },
  { id: "dun-weapon-7", slot: "weapon", name: "2강 수호자의 성검", emoji: "⚔️", tier: 7, grade: "2강", attack: 44, color: "#ffb066", glow: "#ffe0b8", desc: "5번 보스의 성검을 2강까지 벼린 형태" },
  { id: "dun-weapon-8", slot: "weapon", name: "1광 수호자의 성검", emoji: "✨", tier: 8, grade: "1광", attack: 54, color: "#8bf0d0", glow: "#d9fff2", desc: "성검에 첫 빛이 감돈 형태" },
  { id: "dun-weapon-9", slot: "weapon", name: "2광 수호자의 성검", emoji: "✨", tier: 9, grade: "2광", attack: 64, color: "#7fd0ea", glow: "#d2f5ff", desc: "성검에 두 겹의 빛이 감돈 형태" },
  { id: "dun-weapon-10", slot: "weapon", name: "3광 수호자의 성검", emoji: "🌟", tier: 10, grade: "3광", attack: 76, color: "#c9a7ff", glow: "#eee0ff", desc: "성검에 세 겹의 빛이 감돈 형태" },
  { id: "dun-weapon-11", slot: "weapon", name: "4광 수호자의 성검", emoji: "🌟", tier: 11, grade: "4광", attack: 90, color: "#ff9ec4", glow: "#ffdcea", desc: "성검의 마지막 빛 — 10번 보스의 보물 · 수호자 세트의 완성형", setId: "guardian" },
];

/* 12~20단계 무기 — 11번 보스부터의 상위 무기(심연·균열·성운·종말) */
const DEEP_WEAPONS: { tier: number; name: string; grade: string; attack: number; color: string; glow: string; emoji: string }[] = [
  { tier: 12, name: "심연의 검", grade: "심연", attack: 112, color: "#8b5cf6", glow: "#d8c8ff", emoji: "🌑" },
  { tier: 13, name: "균열의 대검", grade: "균열", attack: 136, color: "#f472b6", glow: "#ffd7ec", emoji: "💥" },
  { tier: 14, name: "성운의 창", grade: "성운", attack: 162, color: "#60a5fa", glow: "#d6e8ff", emoji: "🌌" },
  { tier: 15, name: "종말의 도끼", grade: "종말", attack: 190, color: "#fb7185", glow: "#ffd9de", emoji: "🪓" },
  { tier: 16, name: "용왕의 성검", grade: "용왕", attack: 220, color: "#f59e0b", glow: "#ffe9b8", emoji: "🐲" },
  { tier: 17, name: "천공의 검", grade: "천공", attack: 252, color: "#38bdf8", glow: "#d3f3ff", emoji: "🌠" },
  { tier: 18, name: "무한의 대검", grade: "무한", attack: 286, color: "#a78bfa", glow: "#e8ddff", emoji: "♾️" },
  { tier: 19, name: "별의 종결자", grade: "종결", attack: 322, color: "#facc15", glow: "#fff6c9", emoji: "🌟" },
  { tier: 20, name: "전장의 왕검", grade: "왕", attack: 360, color: "#fda4af", glow: "#ffe4ea", emoji: "👑" },
];

/* ------------------------------------------------------------------ *\
 * 방어구 4부위 · 장신구 4부위 — 등급표
\* ------------------------------------------------------------------ */

interface TierStyle {
  tier: number;
  label: string;
  color: string;
  glow: string;
}

const TIER_STYLE: TierStyle[] = [
  { tier: 1, label: "동굴 가죽", color: "#a8b58f", glow: "#e2ebd2" },
  { tier: 2, label: "서리", color: "#8fd6e8", glow: "#d6f4ff" },
  { tier: 3, label: "돌비늘", color: "#a8a49a", glow: "#e3e0d8" },
  { tier: 4, label: "박쥐", color: "#8d7fb0", glow: "#ded4ff" },
  { tier: 5, label: "수호자", color: "#b9a6d8", glow: "#efe6ff" },
  { tier: 6, label: "빛", color: "#ffe08a", glow: "#fff8d2" },
  { tier: 7, label: "불꽃", color: "#ffb07c", glow: "#ffe2cc" },
  { tier: 8, label: "서리 판금", color: "#9fe6f5", glow: "#dcfaff" },
  { tier: 9, label: "별빛", color: "#b8c6ff", glow: "#e4e9ff" },
  { tier: 10, label: "용비늘", color: "#ff9ec4", glow: "#ffdcea" },
  { tier: 11, label: "심연", color: "#8b5cf6", glow: "#d8c8ff" },
  { tier: 12, label: "균열", color: "#f472b6", glow: "#ffd7ec" },
  { tier: 13, label: "성운", color: "#60a5fa", glow: "#d6e8ff" },
  { tier: 14, label: "종말", color: "#fb7185", glow: "#ffd9de" },
];

/** 부위별 등급 방어/공격 값 — index 0 = tier 1 */
const TOP_GUARD = [1, 2, 3, 4, 5, 7, 9, 11, 13, 16, 20, 25, 31, 38];
const BOTTOM_GUARD = [1, 1, 2, 3, 4, 5, 6, 8, 9, 11, 14, 17, 21, 26];
const GLOVES_GUARD = [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 17];
const SHOES_GUARD = [1, 1, 1, 2, 2, 3, 4, 5, 6, 7, 9, 10, 12, 14];
const RING_ATTACK = [3, 4, 6, 8, 11, 14, 18, 22, 27, 33, 40, 48, 57, 67];
const BRACELET_ATTACK = [2, 4, 6, 8, 10, 13, 17, 21, 26, 32, 39, 47, 56, 66];
const NECKLACE_ATTACK = [5, 6, 8, 10, 13, 16, 20, 24, 30, 36, 44, 52, 62, 72];
const EARRING_ATTACK = [3, 3, 5, 7, 10, 12, 16, 20, 25, 31, 38, 46, 55, 65];

/**
 * 🌑 **심연 세트** 파츠가 어느 등급(tier)의 어느 부위인지 — 11~14번 보스가 떨어뜨리는 9부위입니다.
 * (11~14단계 장비를 모으면 자연스럽게 9/9 가 채워집니다)
 */
const ABYSS_PIECES: Record<GearSlot, number> = {
  weapon: 13,
  top: 13,
  bottom: 12,
  gloves: 12,
  shoes: 11,
  ring: 13,
  bracelet: 12,
  necklace: 11,
  earring: 13,
};

/**
 * 이 부위·등급이 **어떤 세트**의 파츠인가.
 *
 * 🌑 **심연 세트**는 11~14번 보스가 떨어뜨리는 9부위가 대각선으로 섞여 있습니다(기존 v3.14.0 그대로).
 * 🆕 v3.17.0 — 그 위 등급(11~20)의 장비에도 세트를 붙입니다. 한 세트의 한 부위에 **여러 등급**이
 * 들어갈 수 있어서(예: 종말 세트 무기 = 15~20등급), 높은 무기를 무엇을 끼든 세트가 완성됩니다.
 */
const HIGH_SET_PIECES: { setId: string; pieces: Partial<Record<GearSlot, number[]>> }[] = [
  /* 🛡️ 수호자 세트의 완성형 — 10번 보스의 `4광 수호자의 성검`(11등급)도 같은 세트 */
  { setId: "guardian", pieces: { weapon: [11] } },
  /* 🌑 심연 파편 — 11등급 방어구·장신구 6부위 + 심연의 검(12등급) */
  {
    setId: "abyss_shard",
    pieces: { weapon: [12], top: [11], bottom: [11], gloves: [11], ring: [11], bracelet: [11], earring: [11] },
  },
  /* 💥 균열 — 12등급 상의·신발·반지·목걸이·귀걸이 5부위 */
  {
    setId: "rift",
    pieces: { top: [12], shoes: [12], ring: [12], necklace: [12], earring: [12] },
  },
  /* 🌌 성운 — 성운의 창(14등급) + 13등급 하의·장갑·신발·팔찌·목걸이 6부위 */
  {
    setId: "nebula",
    pieces: { weapon: [14], bottom: [13], gloves: [13], shoes: [13], bracelet: [13], necklace: [13] },
  },
  /* 🔥 종말 — 종말의 도끼(15등급) 이상 무기 + 14등급 방어구·장신구 8부위 = 9부위 */
  {
    setId: "doom",
    pieces: {
      weapon: [15, 16, 17, 18, 19, 20],
      top: [14],
      bottom: [14],
      gloves: [14],
      shoes: [14],
      ring: [14],
      bracelet: [14],
      necklace: [14],
      earring: [14],
    },
  },
];

/** `부위:등급` → 세트 id (한 장비는 한 세트에만 속합니다) */
const HIGH_SET_BY_PIECE = new Map<string, string>();
for (const row of HIGH_SET_PIECES) {
  for (const [slot, tiers] of Object.entries(row.pieces)) {
    for (const tier of tiers ?? []) HIGH_SET_BY_PIECE.set(`${slot}:${tier}`, row.setId);
  }
}

/** 이 부위·등급이 심연 세트 파츠인가 */
function setOfSlot(slot: GearSlot, tier: number): string | undefined {
  if (ABYSS_PIECES[slot] === tier) return "abyss";
  return HIGH_SET_BY_PIECE.get(`${slot}:${tier}`);
}

/** 예전 `dun-armor-1..10` 은 **상의(top)** 로 그대로 남습니다(저장 호환). */
const LEGACY_TOP_NAMES: Record<number, { name: string; desc: string }> = {
  1: { name: "동굴 가죽 갑옷", desc: "슬라임 점액을 벗겨 만든 말랑한 가죽" },
  2: { name: "서리 조끼", desc: "차가운 안감이 들어간 가벼운 조끼" },
  3: { name: "돌비늘 갑주", desc: "골렘의 돌비늘을 이어 붙인 단단한 갑주" },
  4: { name: "박쥐 망토", desc: "어둠 속에서도 잘 보이는 보랏빛 망토" },
  5: { name: "수호자 판금", desc: "유적 수호자의 판금을 다시 두드린 갑옷" },
  6: { name: "빛나는 판금", desc: "던전 상위 방어구 6단계 — 6번 보스부터 드롭" },
  7: { name: "불꽃 판금", desc: "던전 상위 방어구 7단계 — 7번 보스부터 드롭" },
  8: { name: "서리 판금", desc: "던전 상위 방어구 8단계 — 8번 보스부터 드롭" },
  9: { name: "별빛 판금", desc: "던전 상위 방어구 9단계 — 9번 보스부터 드롭" },
  10: { name: "용의 비늘 갑주", desc: "던전 상위 방어구 10단계 — 10번 보스의 갑주" },
};

function buildBodyGear(): GearSeed[] {
  const rows: GearSeed[] = [];
  const emojiOf: Record<string, string> = { top: "🛡️", bottom: "🦵", gloves: "🧤", shoes: "👢" };
  const slotLabel: Record<string, string> = { top: "상의", bottom: "각반", gloves: "건틀릿", shoes: "부츠" };
  const guardOf: Record<string, number[]> = {
    top: TOP_GUARD,
    bottom: BOTTOM_GUARD,
    gloves: GLOVES_GUARD,
    shoes: SHOES_GUARD,
  };
  for (const style of TIER_STYLE) {
    for (const slot of BODY_SLOTS) {
      const index = style.tier - 1;
      const legacy = slot === "top" ? LEGACY_TOP_NAMES[style.tier] : undefined;
      const name = legacy?.name ?? `${style.label} ${slotLabel[slot]}`;
      const desc = legacy?.desc ?? `${style.label} 재질로 두드린 ${SLOT_META[slot].label} — ${style.tier}단계 방어구`;
      rows.push({
        id: slot === "top" && style.tier <= 10 ? `dun-armor-${style.tier}` : `dun-${slot}-${style.tier}`,
        slot,
        name,
        emoji: emojiOf[slot] ?? "🛡️",
        tier: style.tier,
        grade: style.tier <= 5 ? "기본" : style.tier <= 10 ? "상위" : style.tier <= 13 ? "심연" : "종말",
        guard: guardOf[slot]?.[index] ?? 1,
        color: style.color,
        glow: style.glow,
        desc,
        setId: style.tier === 5 ? "guardian" : setOfSlot(slot, style.tier),
      });
    }
  }
  return rows;
}

function buildJewelry(): GearSeed[] {
  const rows: GearSeed[] = [];
  const table: Record<string, number[]> = {
    ring: RING_ATTACK,
    bracelet: BRACELET_ATTACK,
    necklace: NECKLACE_ATTACK,
    earring: EARRING_ATTACK,
  };
  for (const style of TIER_STYLE) {
    for (const slot of JEWELRY_SLOTS) {
      const index = style.tier - 1;
      rows.push({
        id: `dun-${slot}-${style.tier}`,
        slot,
        name: `${style.label} ${SLOT_META[slot].label}`,
        emoji: SLOT_META[slot].emoji,
        tier: style.tier,
        grade: style.tier <= 5 ? "기본" : style.tier <= 10 ? "상위" : style.tier <= 13 ? "심연" : "종말",
        attack: table[slot]?.[index] ?? 3,
        color: style.color,
        glow: style.glow,
        desc: `${style.label} 결정을 세공한 ${SLOT_META[slot].label} — 공격력을 올려 줍니다`,
        setId: setOfSlot(slot, style.tier),
      });
    }
  }
  return rows;
}

/* 👑 최상위 [신화 전장 세트] 9부위 — 기본 스탯 합계 공격 +1,000 / 방어 +100 */
const MYTHIC_SEEDS: GearSeed[] = [
  { id: "myth-weapon", slot: "weapon", name: "신화의 전장검", emoji: "👑", tier: 21, grade: "신화", attack: 400, color: "#ffd166", glow: "#fff6c9", desc: "전장을 지배한 자만이 쥐는 신화의 검 — 20번 보스의 보물", setId: MYTHIC_SET_ID },
  { id: "myth-top", slot: "top", name: "신화의 전장 갑주", emoji: "🛡️", tier: 21, grade: "신화", attack: 120, guard: 40, color: "#ffe08a", glow: "#fff8d2", desc: "신화의 흉갑 — 가슴을 단단히 덮습니다", setId: MYTHIC_SET_ID },
  { id: "myth-bottom", slot: "bottom", name: "신화의 전장 각반", emoji: "🦵", tier: 21, grade: "신화", attack: 90, guard: 25, color: "#ffd166", glow: "#fff3b0", desc: "허벅지와 정강이를 감싸는 신화의 각반", setId: MYTHIC_SET_ID },
  { id: "myth-gloves", slot: "gloves", name: "신화의 건틀릿", emoji: "🧤", tier: 21, grade: "신화", attack: 70, guard: 10, color: "#fbbf24", glow: "#fff0bf", desc: "손등과 팔목을 지키는 신화의 건틀릿", setId: MYTHIC_SET_ID },
  { id: "myth-shoes", slot: "shoes", name: "신화의 전장 부츠", emoji: "👢", tier: 21, grade: "신화", attack: 60, guard: 10, color: "#f59e0b", glow: "#ffe9b8", desc: "발목을 감싸는 신화의 부츠", setId: MYTHIC_SET_ID },
  { id: "myth-ring", slot: "ring", name: "신화의 반지", emoji: "💍", tier: 21, grade: "신화", attack: 70, guard: 5, color: "#ffd166", glow: "#fff6c9", desc: "손가락에서 빛나는 신화의 인장", setId: MYTHIC_SET_ID },
  { id: "myth-bracelet", slot: "bracelet", name: "신화의 팔찌", emoji: "🔗", tier: 21, grade: "신화", attack: 70, guard: 5, color: "#fbbf24", glow: "#fff0bf", desc: "팔목을 두른 신화의 사슬", setId: MYTHIC_SET_ID },
  { id: "myth-necklace", slot: "necklace", name: "신화의 목걸이", emoji: "📿", tier: 21, grade: "신화", attack: 60, guard: 3, color: "#ffd166", glow: "#fff6c9", desc: "가슴에 닿는 신화의 성물", setId: MYTHIC_SET_ID },
  { id: "myth-earring", slot: "earring", name: "신화의 귀걸이", emoji: "💠", tier: 21, grade: "신화", attack: 60, guard: 2, color: "#fde68a", glow: "#fffbdc", desc: "귀에 빛나는 신화의 결정", setId: MYTHIC_SET_ID },
];

/* ---- 표 만들기 ---- */

export const DUNGEON_WEAPONS: DungeonGear[] = [
  ...WEAPONS.map(makeGear),
  ...DEEP_WEAPONS.map((row) =>
    makeGear({
      id: `dun-weapon-${row.tier}`,
      slot: "weapon",
      name: row.name,
      emoji: row.emoji,
      tier: row.tier,
      grade: row.grade,
      attack: row.attack,
      color: row.color,
      glow: row.glow,
      desc: `${row.grade} 등급 무기 — ${row.tier}번 보스급 적을 벨 수 있습니다`,
      setId: setOfSlot("weapon", row.tier),
    }),
  ),
  makeGear(MYTHIC_SEEDS[0]),
];

export const DUNGEON_ARMORS: DungeonGear[] = [...buildBodyGear().map(makeGear), ...MYTHIC_SEEDS.slice(1, 5).map(makeGear)];

export const DUNGEON_JEWELRY: DungeonGear[] = [...buildJewelry().map(makeGear), ...MYTHIC_SEEDS.slice(5).map(makeGear)];

export const DUNGEON_GEAR: DungeonGear[] = [...DUNGEON_WEAPONS, ...DUNGEON_ARMORS, ...DUNGEON_JEWELRY];
export const DUNGEON_GEAR_BY_ID: Record<string, DungeonGear> = Object.fromEntries(
  DUNGEON_GEAR.map((gear) => [gear.id, gear]),
);

export function gearById(id: string): DungeonGear | undefined {
  return DUNGEON_GEAR_BY_ID[id];
}

/** 부위별 장비 목록 — 9부위 장비창이 그립니다 */
export function gearOfSlot(slot: GearSlot): DungeonGear[] {
  return DUNGEON_GEAR.filter((gear) => gear.slot === slot);
}

/** 강화 단계를 붙인 이름 — `+12 강철 장검` */
export function gearTitle(baseId: string, level = 0): string {
  const gear = gearById(baseId);
  if (!gear) return baseId;
  return level > 0 ? `+${level} ${gear.name}` : gear.name;
}

/** 최상위 신화 세트 9부위 id — 검사·드롭·UI 가 같은 목록을 씁니다 */
export const MYTHIC_GEAR_IDS: string[] = MYTHIC_SEEDS.map((seed) => seed.id);

/* ------------------------------------------------------------------ *\
 * 보스 20마리 — 1번이 가장 약하고 20번이 가장 강하다
\* ------------------------------------------------------------------ */

export interface DropWeight {
  /** 장비 id */
  id: string;
  /** 상대 확률 */
  w: number;
}

export interface DungeonBoss {
  no: number;
  id: string;
  name: string;
  emoji: string;
  /** 3D 생김새(`buildMonster` 의 look) */
  look: string;
  /** 머리 위 팻말·목록에 쓰는 한 줄 */
  desc: string;
  x: number;
  z: number;
  /** 몸집 배율 — 번호가 높을수록 크다 */
  scale: number;
  /** 색 기운 — 번호가 높을수록 진하고 어둡다 */
  tint: string;
  /** 방 바닥 마법진·오라 색 */
  aura: string;
  /** 화면 HP — `taerinBalance.DUNGEON_BOSS_STATS` 가 정합니다 */
  maxHp: number;
  /** 한 대 맞을 때 내 HP에서 깎이는 양(갑옷 반영 전) — `DUNGEON_BOSS_STATS` */
  damage: number;
  /** 이 보스가 떨어뜨리는 무기 */
  weapon: string;
  /** 이 보스가 떨어뜨리는 **대표** 방어구(목록 표시용) */
  armor: string;
  /** 방어구 결과일 때 뽑는 후보(가중치) — 15~20번은 신화 세트 파츠 */
  armorPool: DropWeight[];
  /** 드롭 확률(합 1) — `none` 이 '꽝' */
  drop: { weapon: number; armor: number; none: number };
}

interface BossSeed {
  no: number;
  id: string;
  name: string;
  emoji: string;
  look: string;
  desc: string;
  scale: number;
  tint: string;
  aura: string;
  weapon: string;
  armor: string;
  /** 대표 방어구 외에 더 떨어지는 후보 */
  pool?: DropWeight[];
  drop: { weapon: number; armor: number; none: number };
}

const BOSS_SEEDS: BossSeed[] = [
  {
    no: 1,
    id: "dungeon-boss-1",
    name: "동굴 슬라임 왕",
    emoji: "🟢",
    look: "slime",
    desc: "던전 입구를 굴러다니는 말랑한 왕 — 첫 상대",
    scale: 1.1,
    tint: "#bff0b0",
    aura: "#7fd86a",
    weapon: "dun-weapon-1",
    armor: "dun-armor-1",
    drop: { weapon: 0.42, armor: 0.28, none: 0.3 },
  },
  {
    no: 2,
    id: "dungeon-boss-2",
    name: "미로 다람쥐 대장",
    emoji: "🐿️",
    look: "squirrel",
    desc: "돌미로를 요리조리 빠져나가는 재빠른 대장",
    scale: 1.2,
    tint: "#f0d2b0",
    aura: "#c98f5c",
    weapon: "dun-weapon-2",
    armor: "dun-armor-2",
    pool: [{ id: "dun-bottom-2", w: 1 }, { id: "dun-gloves-2", w: 1 }, { id: "dun-shoes-2", w: 1 }, { id: "dun-ring-2", w: 1 }],
    drop: { weapon: 0.44, armor: 0.29, none: 0.27 },
  },
  {
    no: 3,
    id: "dungeon-boss-3",
    name: "돌 골렘 수문장",
    emoji: "🗿",
    look: "golem",
    desc: "던전 복도를 지키는 느리지만 묵직한 수문장",
    scale: 1.35,
    tint: "#d8d4c8",
    aura: "#a8a49a",
    weapon: "dun-weapon-3",
    armor: "dun-armor-3",
    pool: [{ id: "dun-bottom-3", w: 1 }, { id: "dun-gloves-3", w: 1 }, { id: "dun-shoes-3", w: 1 }, { id: "dun-bracelet-3", w: 1 }],
    drop: { weapon: 0.46, armor: 0.3, none: 0.24 },
  },
  {
    no: 4,
    id: "dungeon-boss-4",
    name: "광산 박쥐 군주",
    emoji: "🦇",
    look: "bat",
    desc: "천장에 매달려 있다가 어둠 속에서 덮치는 군주",
    scale: 1.45,
    tint: "#c8b8e0",
    aura: "#8d7fb0",
    weapon: "dun-weapon-4",
    armor: "dun-armor-4",
    pool: [{ id: "dun-bottom-4", w: 1 }, { id: "dun-gloves-4", w: 1 }, { id: "dun-shoes-4", w: 1 }, { id: "dun-necklace-4", w: 1 }],
    drop: { weapon: 0.48, armor: 0.31, none: 0.21 },
  },
  {
    no: 5,
    id: "dungeon-boss-5",
    name: "유적 수호자 우두머리",
    emoji: "🛡️",
    look: "guardian",
    desc: "성검을 지키는 마지막 기본 단계 보스 — [수호자 세트]를 모읍니다",
    scale: 1.55,
    tint: "#e0d0f5",
    aura: "#c9a7ff",
    weapon: "dun-weapon-5",
    armor: "dun-armor-5",
    pool: [
      { id: "dun-bottom-5", w: 2 },
      { id: "dun-gloves-5", w: 2 },
      { id: "dun-shoes-5", w: 2 },
      { id: "dun-ring-5", w: 1 },
      { id: "dun-earring-5", w: 1 },
    ],
    drop: { weapon: 0.5, armor: 0.32, none: 0.18 },
  },
  {
    no: 6,
    id: "dungeon-boss-6",
    name: "번개 정령왕",
    emoji: "⚡",
    look: "spark",
    desc: "1강 성검을 내주는 번쩍이는 정령왕",
    scale: 1.62,
    tint: "#fff0a8",
    aura: "#ffe066",
    weapon: "dun-weapon-6",
    armor: "dun-armor-6",
    pool: [{ id: "dun-bottom-6", w: 1 }, { id: "dun-gloves-6", w: 1 }, { id: "dun-shoes-6", w: 1 }, { id: "dun-ring-6", w: 1 }, { id: "dun-bracelet-6", w: 1 }],
    drop: { weapon: 0.48, armor: 0.32, none: 0.2 },
  },
  {
    no: 7,
    id: "dungeon-boss-7",
    name: "불꽃 수호자",
    emoji: "🔥",
    look: "guardian",
    desc: "2강 성검을 지키는 뜨거운 수호자",
    scale: 1.65,
    tint: "#ffb08a",
    aura: "#ff8a5c",
    weapon: "dun-weapon-7",
    armor: "dun-armor-7",
    pool: [{ id: "dun-bottom-7", w: 1 }, { id: "dun-gloves-7", w: 1 }, { id: "dun-shoes-7", w: 1 }, { id: "dun-necklace-7", w: 1 }, { id: "dun-bracelet-7", w: 1 }],
    drop: { weapon: 0.49, armor: 0.33, none: 0.18 },
  },
  {
    no: 8,
    id: "dungeon-boss-8",
    name: "얼음 골렘왕",
    emoji: "❄️",
    look: "golem",
    desc: "1광 성검을 품은 거대한 얼음 골렘",
    scale: 1.8,
    tint: "#a8e0f0",
    aura: "#7fd0ea",
    weapon: "dun-weapon-8",
    armor: "dun-armor-8",
    pool: [{ id: "dun-bottom-8", w: 1 }, { id: "dun-gloves-8", w: 1 }, { id: "dun-shoes-8", w: 1 }, { id: "dun-ring-8", w: 1 }, { id: "dun-earring-8", w: 1 }],
    drop: { weapon: 0.5, armor: 0.34, none: 0.16 },
  },
  {
    no: 9,
    id: "dungeon-boss-9",
    name: "그림자 박쥐왕",
    emoji: "🌑",
    look: "bat",
    desc: "2광 성검을 감춘 그림자 속 박쥐왕",
    scale: 1.9,
    tint: "#a08fc0",
    aura: "#8b5cf6",
    weapon: "dun-weapon-9",
    armor: "dun-armor-9",
    pool: [{ id: "dun-bottom-9", w: 1 }, { id: "dun-gloves-9", w: 1 }, { id: "dun-shoes-9", w: 1 }, { id: "dun-bracelet-9", w: 1 }, { id: "dun-necklace-9", w: 1 }],
    drop: { weapon: 0.51, armor: 0.34, none: 0.15 },
  },
  {
    no: 10,
    id: "dungeon-boss-10",
    name: "던전의 대마왕",
    emoji: "👑",
    look: "boss",
    desc: "던전 가장 깊은 곳 — 3광·4광 성검을 지키는 대마왕",
    scale: 2.05,
    tint: "#c8a8ff",
    aura: "#b388ff",
    weapon: "dun-weapon-10",
    armor: "dun-armor-10",
    pool: [{ id: "dun-bottom-10", w: 1 }, { id: "dun-gloves-10", w: 1 }, { id: "dun-shoes-10", w: 1 }, { id: "dun-ring-10", w: 1 }, { id: "dun-bracelet-10", w: 1 }, { id: "dun-necklace-10", w: 1 }, { id: "dun-earring-10", w: 1 }],
    drop: { weapon: 0.5, armor: 0.35, none: 0.15 },
  },
  /* ---- 11~14번: 심연·균열·성운·종말 — 9부위를 모으는 구간 ---- */
  {
    no: 11,
    id: "dungeon-boss-11",
    name: "심연의 문지기",
    emoji: "🌑",
    look: "guardian",
    desc: "11번 방의 첫 심연 — 9부위 장비를 본격적으로 모읍니다",
    scale: 2.12,
    tint: "#7c5bd6",
    aura: "#6d28d9",
    weapon: "dun-weapon-12",
    armor: "dun-top-11",
    pool: [
      { id: "dun-bottom-11", w: 3 },
      { id: "dun-gloves-11", w: 3 },
      { id: "dun-shoes-11", w: 3 },
      { id: "dun-ring-11", w: 2 },
      { id: "dun-bracelet-11", w: 2 },
      { id: "dun-necklace-11", w: 2 },
      { id: "dun-earring-11", w: 2 },
    ],
    drop: { weapon: 0.46, armor: 0.36, none: 0.18 },
  },
  {
    no: 12,
    id: "dungeon-boss-12",
    name: "균열의 포식자",
    emoji: "💥",
    look: "bat",
    desc: "공간을 찢고 나타나는 포식자 — 장갑·신발이 잘 나옵니다",
    scale: 2.2,
    tint: "#f472b6",
    aura: "#db2777",
    weapon: "dun-weapon-13",
    armor: "dun-top-12",
    pool: [
      { id: "dun-bottom-12", w: 2 },
      { id: "dun-gloves-12", w: 4 },
      { id: "dun-shoes-12", w: 4 },
      { id: "dun-bracelet-12", w: 3 },
      { id: "dun-ring-12", w: 2 },
      { id: "dun-earring-12", w: 2 },
    ],
    drop: { weapon: 0.46, armor: 0.37, none: 0.17 },
  },
  {
    no: 13,
    id: "dungeon-boss-13",
    name: "성운의 지배자",
    emoji: "🌌",
    look: "spark",
    desc: "13번 방의 주인 — [심연 세트] 파츠가 모입니다",
    scale: 2.28,
    tint: "#60a5fa",
    aura: "#2563eb",
    weapon: "dun-weapon-14",
    armor: "dun-top-13",
    pool: [
      { id: "dun-bottom-13", w: 3 },
      { id: "dun-gloves-13", w: 3 },
      { id: "dun-shoes-13", w: 3 },
      { id: "dun-ring-13", w: 3 },
      { id: "dun-bracelet-13", w: 3 },
      { id: "dun-necklace-13", w: 3 },
      { id: "dun-earring-13", w: 3 },
    ],
    drop: { weapon: 0.45, armor: 0.38, none: 0.17 },
  },
  {
    no: 14,
    id: "dungeon-boss-14",
    name: "종말의 기사",
    emoji: "⚔️",
    look: "guardian",
    desc: "14번 방 — 신화 세트가 눈앞에 보이기 시작합니다",
    scale: 2.36,
    tint: "#fb7185",
    aura: "#e11d48",
    weapon: "dun-weapon-15",
    armor: "dun-top-14",
    pool: [
      { id: "dun-bottom-14", w: 3 },
      { id: "dun-gloves-14", w: 3 },
      { id: "dun-shoes-14", w: 3 },
      { id: "dun-ring-14", w: 2 },
      { id: "dun-earring-14", w: 2 },
    ],
    drop: { weapon: 0.45, armor: 0.38, none: 0.17 },
  },
  /* ---- 15~20번: [신화 전장 세트] 파츠 드롭 ---- */
  {
    no: 15,
    id: "dungeon-boss-15",
    name: "용왕 이그니스",
    emoji: "🐲",
    look: "boss",
    desc: "15번 방 — [신화 전장 세트] 상의·하의가 처음 나옵니다",
    scale: 2.45,
    tint: "#f59e0b",
    aura: "#b45309",
    weapon: "dun-weapon-16",
    armor: "dun-top-14",
    pool: [
      { id: "myth-top", w: 2 },
      { id: "myth-bottom", w: 2 },
      { id: "dun-gloves-14", w: 3 },
      { id: "dun-shoes-14", w: 3 },
      { id: "dun-ring-14", w: 2 },
    ],
    drop: { weapon: 0.42, armor: 0.42, none: 0.16 },
  },
  {
    no: 16,
    id: "dungeon-boss-16",
    name: "천공의 수호룡",
    emoji: "🌠",
    look: "spark",
    desc: "16번 방 — 신화의 장갑·신발이 나옵니다",
    scale: 2.54,
    tint: "#38bdf8",
    aura: "#0284c7",
    weapon: "dun-weapon-17",
    armor: "dun-top-14",
    pool: [
      { id: "myth-gloves", w: 2 },
      { id: "myth-shoes", w: 2 },
      { id: "dun-bottom-14", w: 3 },
      { id: "dun-ring-14", w: 3 },
    ],
    drop: { weapon: 0.41, armor: 0.43, none: 0.16 },
  },
  {
    no: 17,
    id: "dungeon-boss-17",
    name: "무한의 그림자",
    emoji: "♾️",
    look: "bat",
    desc: "17번 방 — 신화의 반지·팔찌가 나옵니다",
    scale: 2.63,
    tint: "#a78bfa",
    aura: "#7c3aed",
    weapon: "dun-weapon-18",
    armor: "dun-top-14",
    pool: [
      { id: "myth-ring", w: 2 },
      { id: "myth-bracelet", w: 2 },
      { id: "dun-gloves-14", w: 3 },
      { id: "dun-shoes-14", w: 3 },
    ],
    drop: { weapon: 0.41, armor: 0.43, none: 0.16 },
  },
  {
    no: 18,
    id: "dungeon-boss-18",
    name: "별을 삼킨 자",
    emoji: "🌑",
    look: "golem",
    desc: "18번 방 — 신화의 목걸이·귀걸이가 나옵니다",
    scale: 2.72,
    tint: "#facc15",
    aura: "#a16207",
    weapon: "dun-weapon-19",
    armor: "dun-top-14",
    pool: [
      { id: "myth-necklace", w: 2 },
      { id: "myth-earring", w: 2 },
      { id: "dun-bottom-14", w: 3 },
      { id: "dun-ring-14", w: 3 },
    ],
    drop: { weapon: 0.4, armor: 0.44, none: 0.16 },
  },
  {
    no: 19,
    id: "dungeon-boss-19",
    name: "종결의 심판자",
    emoji: "🌟",
    look: "guardian",
    desc: "19번 방 — 신화 파츠가 두 배로 잘 나옵니다",
    scale: 2.82,
    tint: "#fde68a",
    aura: "#ca8a04",
    weapon: "dun-weapon-20",
    armor: "myth-top",
    pool: [
      { id: "myth-top", w: 3 },
      { id: "myth-bottom", w: 3 },
      { id: "myth-gloves", w: 3 },
      { id: "myth-shoes", w: 3 },
      { id: "myth-ring", w: 2 },
      { id: "myth-bracelet", w: 2 },
      { id: "myth-necklace", w: 2 },
      { id: "myth-earring", w: 2 },
    ],
    drop: { weapon: 0.38, armor: 0.46, none: 0.16 },
  },
  {
    no: 20,
    id: "dungeon-boss-20",
    name: "전장의 지배자",
    emoji: "👑",
    look: "boss",
    desc: "던전 최종 보스 — [신화 전장 세트]의 검을 지킵니다",
    scale: 2.95,
    tint: "#fda4af",
    aura: "#e11d48",
    weapon: "myth-weapon",
    armor: "myth-top",
    pool: [
      { id: "myth-weapon", w: 2 },
      { id: "myth-top", w: 3 },
      { id: "myth-bottom", w: 3 },
      { id: "myth-gloves", w: 3 },
      { id: "myth-shoes", w: 3 },
      { id: "myth-ring", w: 3 },
      { id: "myth-bracelet", w: 3 },
      { id: "myth-necklace", w: 2 },
      { id: "myth-earring", w: 2 },
    ],
    drop: { weapon: 0.36, armor: 0.48, none: 0.16 },
  },
];

/**
 * 던전 복도 — 1번 방(입구)에서 20번 방(가장 깊은 곳)까지 10m 간격.
 * 좌우로 살짝 비켜 세워 복도를 걸으며 한 마리씩 마주치게 합니다.
 *
 * ⚖️ HP·공격은 `taerinBalance.DUNGEON_BOSS_STATS` 한 곳이 정합니다(1~10번은 v3.13.0 그대로).
 */
export const DUNGEON_BOSSES: DungeonBoss[] = BOSS_SEEDS.map((seed, index) => ({
  ...seed,
  armorPool: seed.pool ?? [{ id: seed.armor, w: 1 }],
  ...bossStats(seed.no),
  /* 복도 가운데 길(폭 6.4m) 바로 옆 — 세로 화면에서도 보스가 잘 보입니다. */
  x: index % 2 === 0 ? -5.5 : 5.5,
  z: -4 - index * 10,
}));

export const DUNGEON_BOSS_BY_ID: Record<string, DungeonBoss> = Object.fromEntries(
  DUNGEON_BOSSES.map((boss) => [boss.id, boss]),
);

export function bossById(id: string): DungeonBoss | undefined {
  return DUNGEON_BOSS_BY_ID[id];
}

export function bossByNo(no: number): DungeonBoss | undefined {
  return DUNGEON_BOSSES.find((boss) => boss.no === no);
}

/** 10번 보스가 떨어뜨리는 무기는 3광(70%)·4광(30%) 두 가지 */
export const BOSS_TEN_RARE_WEAPON = "dun-weapon-11";

/* ------------------------------------------------------------------ *\
 * 드롭 — 무기 / 방어구·장신구 / 꽝
\* ------------------------------------------------------------------ */

export type DropOutcome = "weapon" | "armor" | "none";

export interface DropRoll {
  outcome: DropOutcome;
  /** 무기·방어구일 때만 */
  gear: DungeonGear | null;
  /** 결과 모달에 그대로 쓰는 한 줄 */
  message: string;
}

/** 가중치 표에서 하나 — 테스트는 `random` 을 고정해 확인합니다. */
export function pickWeighted<T extends { w: number }>(rows: T[], random: () => number = Math.random): T | null {
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.w), 0);
  if (!rows.length || total <= 0) return null;
  let roll = random() * total;
  for (const row of rows) {
    roll -= Math.max(0, row.w);
    if (roll <= 0) return row;
  }
  return rows[rows.length - 1];
}

/** 확률표에서 한 칸을 뽑습니다 — 테스트는 `random` 을 고정해 확인합니다. */
export function rollDrop(boss: DungeonBoss, random: () => number = Math.random, force?: DropOutcome): DropRoll {
  const roll = random();
  let outcome: DropOutcome;
  if (force) outcome = force;
  else if (roll < boss.drop.weapon) outcome = "weapon";
  else if (roll < boss.drop.weapon + boss.drop.armor) outcome = "armor";
  else outcome = "none";
  if (outcome === "none") {
    return { outcome, gear: null, message: `💨 ${boss.name} — 이번엔 아무것도 나오지 않았어요 (꽝)` };
  }
  if (outcome === "armor") {
    const picked = pickWeighted(boss.armorPool, random);
    const gear = picked ? gearById(picked.id) ?? null : gearById(boss.armor) ?? null;
    return { outcome, gear, message: gear ? `${gear.emoji} ${gear.name} 을(를) 얻었어요!` : "방어구를 얻었어요!" };
  }
  /* 무기 — 10번 보스는 3광/4광 중 하나 */
  if (boss.no === 10 && random() < 0.3) {
    const rare = gearById(BOSS_TEN_RARE_WEAPON) ?? null;
    return { outcome, gear: rare, message: rare ? `${rare.emoji} ${rare.name} — 4광이 나왔어요!` : "무기를 얻었어요!" };
  }
  const gear = gearById(boss.weapon) ?? null;
  return { outcome, gear, message: gear ? `${gear.emoji} ${gear.name} 을(를) 얻었어요!` : "무기를 얻었어요!" };
}

/** 드롭 표를 사람이 읽는 한 줄 — 보스 목록이 씁니다 */
export function dropSummary(boss: DungeonBoss): string {
  const weapon = gearById(boss.weapon);
  const armor = gearById(boss.armor);
  const mythic = boss.armorPool.some((row) => gearById(row.id)?.setId === MYTHIC_SET_ID);
  const extra = boss.armorPool.length > 1 ? ` 외 ${boss.armorPool.length - 1}종` : "";
  return `${weapon ? `${weapon.emoji} ${weapon.name}` : "무기"} · ${armor ? `${armor.emoji} ${armor.name}` : "방어구"}${extra}${mythic ? " · 👑신화" : ""}`;
}

/* ------------------------------------------------------------------ *\
 * 던전 보관함(기기 저장) — 9부위
\* ------------------------------------------------------------------ */

export interface DungeonItem {
  /** 기기 안에서만 쓰는 고유 번호 */
  uid: string;
  /** 부위 — 저장 호환용으로 남겨 둡니다(진짜 기준은 `gearById(baseId).slot`) */
  kind: GearSlot;
  baseId: string;
  /** 강화 단계 0~50 */
  level: number;
  at: number;
}

export type EquippedMap = Partial<Record<GearSlot, string>>;

export interface DungeonInventory {
  items: DungeonItem[];
  /** 9부위 장착 — 부위마다 하나 */
  equipped: EquippedMap;
  /** 보스 번호별 처치 횟수 */
  kills: Record<string, number>;
  /** 보스 번호별 최고 기록(처치 시각) */
  cleared: Record<string, number>;
}

const STORE_KEY = "taerin:dungeon:v1";

export function emptyInventory(): DungeonInventory {
  return { items: [], equipped: {}, kills: {}, cleared: {} };
}

function store(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * 🔁 **저장 호환 마이그레이션** — v3.13.0 이전 기기에 저장된 보관함을 그대로 살립니다.
 *  - `equippedWeapon` → `equipped.weapon`
 *  - `equippedArmor`  → `equipped.top`   (예전 방어구는 상의 한 칸이었습니다)
 *  - 아이템 `kind:"armor"` → 장비표의 `slot`(top 등)
 */
export function migrateInventory(raw: unknown): DungeonInventory {
  const empty = emptyInventory();
  if (!raw || typeof raw !== "object") return empty;
  const parsed = raw as Partial<DungeonInventory> & {
    equippedWeapon?: string | null;
    equippedArmor?: string | null;
    items?: unknown;
  };
  const items: DungeonItem[] = Array.isArray(parsed.items)
    ? parsed.items.flatMap((row) => {
        if (!row || typeof row !== "object") return [];
        const item = row as Partial<Omit<DungeonItem, "kind">> & { kind?: string };
        if (typeof item.uid !== "string" || typeof item.baseId !== "string" || typeof item.level !== "number") return [];
        const gear = gearById(item.baseId);
        const rawKind = String(item.kind ?? "");
        const slot: GearSlot = gear
          ? gear.slot
          : rawKind === "weapon"
            ? "weapon"
            : rawKind === "armor"
              ? "top"
              : isGearSlot(rawKind)
                ? (rawKind as GearSlot)
                : "top";
        return [{ uid: item.uid, kind: slot, baseId: item.baseId, level: item.level, at: Number(item.at) || 0 }];
      })
    : [];

  const equipped: EquippedMap = {};
  const saved = parsed.equipped;
  if (saved && typeof saved === "object") {
    for (const slot of GEAR_SLOTS) {
      const uid = (saved as Record<string, unknown>)[slot];
      if (typeof uid === "string" && items.some((item) => item.uid === uid)) equipped[slot] = uid;
    }
  }
  /* 예전 모양(2칸) — 위에서 못 채운 부위만 옮겨 옵니다. */
  if (!equipped.weapon && typeof parsed.equippedWeapon === "string") {
    if (items.some((item) => item.uid === parsed.equippedWeapon)) equipped.weapon = parsed.equippedWeapon;
  }
  if (!equipped.top && typeof parsed.equippedArmor === "string") {
    if (items.some((item) => item.uid === parsed.equippedArmor)) equipped.top = parsed.equippedArmor;
  }
  return {
    items,
    equipped,
    kills: parsed.kills && typeof parsed.kills === "object" ? { ...parsed.kills } : {},
    cleared: parsed.cleared && typeof parsed.cleared === "object" ? { ...parsed.cleared } : {},
  };
}

export function readInventory(): DungeonInventory {
  const box = store();
  if (!box) return emptyInventory();
  try {
    const raw = box.getItem(STORE_KEY);
    if (!raw) return emptyInventory();
    const next = migrateInventory(JSON.parse(raw));
    /* 옛 모양이면 새 모양으로 한 번 다시 저장해 둡니다(다음에 또 옮기지 않게). */
    if (JSON.stringify(next) !== JSON.stringify(JSON.parse(raw))) saveInventory(next);
    return next;
  } catch {
    return emptyInventory();
  }
}

export function saveInventory(inventory: DungeonInventory): void {
  const box = store();
  if (!box) return;
  try {
    box.setItem(STORE_KEY, JSON.stringify(inventory));
  } catch {
    /* 저장하지 못해도 이번 판은 그대로 — 다음에 다시 시도합니다 */
  }
}

let uidSeed = 0;
export function newUid(now = Date.now()): string {
  uidSeed += 1;
  return `d${now.toString(36)}${uidSeed.toString(36)}`;
}

/** 아이템의 부위 — 장비표를 먼저 보고, 모르는 id 면 저장된 kind */
export function itemSlot(item: DungeonItem | null | undefined): GearSlot {
  if (!item) return "top";
  return gearById(item.baseId)?.slot ?? item.kind;
}

/** 드롭 하나를 보관함에 넣습니다 — 그 부위가 비어 있으면 바로 착용합니다. */
export function addItem(
  inventory: DungeonInventory,
  gear: DungeonGear,
  now = Date.now(),
): { inventory: DungeonInventory; item: DungeonItem } {
  const item: DungeonItem = { uid: newUid(now), kind: gear.slot, baseId: gear.id, level: 0, at: now };
  const equipped = { ...inventory.equipped };
  if (!equipped[gear.slot]) equipped[gear.slot] = item.uid;
  return { item, inventory: { ...inventory, items: [...inventory.items, item], equipped } };
}

/** 보스를 처치한 기록을 남깁니다. */
export function recordKill(inventory: DungeonInventory, bossNo: number, now = Date.now()): DungeonInventory {
  return {
    ...inventory,
    kills: { ...inventory.kills, [String(bossNo)]: (inventory.kills[String(bossNo)] ?? 0) + 1 },
    cleared: { ...inventory.cleared, [String(bossNo)]: now },
  };
}

export function itemById(inventory: DungeonInventory, uid: string | null | undefined): DungeonItem | null {
  if (!uid) return null;
  return inventory.items.find((item) => item.uid === uid) ?? null;
}

/** 그 부위에 장착한 아이템 */
export function equippedItem(inventory: DungeonInventory, slot: GearSlot): DungeonItem | null {
  return itemById(inventory, inventory.equipped?.[slot] ?? null);
}

/** 장착 — 같은 부위의 다른 아이템과 자리를 바꿉니다. */
export function equipItem(inventory: DungeonInventory, uid: string): DungeonInventory {
  const item = itemById(inventory, uid);
  if (!item) return inventory;
  const slot = itemSlot(item);
  return { ...inventory, equipped: { ...inventory.equipped, [slot]: uid } };
}

export function unequip(inventory: DungeonInventory, slot: GearSlot): DungeonInventory {
  const equipped = { ...inventory.equipped };
  delete equipped[slot];
  return { ...inventory, equipped };
}

/**
 * ⚒️ **강화 단계가 실제 스탯으로 오르는 한 곳**.
 *
 *   무기·장신구 `+n` → 공격 **+n**
 *   방어구      `+n` → 방어 **+n**, 최대 HP **+12n**
 *
 * 목록·배지·전투가 **모두** 이 함수를 씁니다.
 */
export function gearStats(
  gear: DungeonGear | null | undefined,
  level = 0,
): { attack: number; guard: number; hpBonus: number } {
  if (!gear) return { attack: 0, guard: 0, hpBonus: 0 };
  const step = Math.max(0, Math.min(DUNGEON_MAX_LEVEL, Math.round(level)));
  const gain = SLOT_LEVEL_GAIN[gear.slot] ?? { attack: 0, guard: 0, hp: 0 };
  return {
    attack: gear.attack + gain.attack * step,
    guard: gear.guard + gain.guard * step,
    hpBonus: gear.hp + gain.hp * step,
  };
}

/** 한 아이템의 스탯 — `gearStats` 를 아이템(uid·단계)으로 부르는 짧은 길 */
export function itemStats(item: DungeonItem | null | undefined): { attack: number; guard: number; hpBonus: number } {
  if (!item) return { attack: 0, guard: 0, hpBonus: 0 };
  return gearStats(gearById(item.baseId), item.level);
}

/** 목록·배지에 쓰는 한 줄 — `공격 +12` / `방어 +4 · HP +48` / `공격 +70 · 방어 +5` */
export function statText(item: DungeonItem | null | undefined): string {
  if (!item) return "";
  const stats = itemStats(item);
  const parts: string[] = [];
  if (stats.attack > 0) parts.push(`공격 +${stats.attack}`);
  if (stats.guard > 0) parts.push(`방어 +${stats.guard}`);
  if (stats.hpBonus > 0) parts.push(`HP +${stats.hpBonus}`);
  return parts.join(" · ");
}

/* ------------------------------------------------------------------ *\
 * 세트 진행 — 9부위 중 몇 개를 입었는가
\* ------------------------------------------------------------------ */

export interface SetProgress {
  id: string;
  name: string;
  emoji: string;
  total: number;
  worn: number;
  color: string;
  /** 지금 켜진 단계 */
  active: SetStage[];
  /** 다음 단계 안내(없으면 null) */
  next: SetStage | null;
  text: string;
}

/** 지금 착용한 세트별 진행 — 보관함·HUD 가 그립니다 */
export function setProgress(inventory: DungeonInventory): SetProgress[] {
  const counts = new Map<string, number>();
  for (const slot of GEAR_SLOTS) {
    const gear = gearById(equippedItem(inventory, slot)?.baseId ?? "");
    if (gear?.setId) counts.set(gear.setId, (counts.get(gear.setId) ?? 0) + 1);
  }
  const rows: SetProgress[] = [];
  for (const [id, set] of Object.entries(GEAR_SETS)) {
    const worn = counts.get(id) ?? 0;
    if (worn <= 0) continue;
    const active = set.stages.filter((stage) => worn >= stage.need);
    const next = set.stages.find((stage) => worn < stage.need) ?? null;
    rows.push({
      id,
      name: set.name,
      emoji: set.emoji,
      total: set.total,
      worn,
      color: set.color,
      active,
      next,
      text: `${set.emoji} ${set.name} ${worn}/${set.total}`,
    });
  }
  const order = (id: string) => {
    const index = GEAR_SET_ORDER.indexOf(id);
    return index < 0 ? GEAR_SET_ORDER.length : index;
  };
  return rows.sort((a, b) => order(a.id) - order(b.id) || b.worn / b.total - a.worn / a.total);
}

/**
 * 🆕 v3.17.0 — **세트 도감** — 등록된 세트 전부와 그 효과(0/9 포함).
 * 장비창 `전체 세트 보기` 가 이 값을 그립니다 — 어떤 상위 세트가 있는지 한눈에 보게.
 */
export function allSets(inventory: DungeonInventory): SetProgress[] {
  const wornById = new Map(setProgress(inventory).map((row) => [row.id, row]));
  return GEAR_SET_ORDER.map((id) => {
    const worn = wornById.get(id);
    if (worn) return worn;
    const set = GEAR_SETS[id]!;
    return {
      id,
      name: set.name,
      emoji: set.emoji,
      total: set.total,
      worn: 0,
      color: set.color,
      active: [],
      next: set.stages[0] ?? null,
      text: `${set.emoji} ${set.name} 0/${set.total}`,
    } as SetProgress;
  });
}

/** 세트 하나의 모든 단계 설명 — 도감 목록에 씁니다 */
export function setStageLines(setId: string): string[] {
  return (GEAR_SETS[setId]?.stages ?? []).map((stage) => stage.text);
}

/** 세트 효과 합계 — 공격·방어·HP·치명타 보너스와 파티 공격 배율 */
export function setBonuses(inventory: DungeonInventory): {
  attack: number;
  guard: number;
  hp: number;
  /** 🎯 v3.17.0 — 치명타 확률 %p */
  crit: number;
  partyAttackMul: number;
  mythicWorn: number;
} {
  const progress = setProgress(inventory);
  let attack = 0;
  let guard = 0;
  let hp = 0;
  let crit = 0;
  let partyAttackMul = 1;
  let mythicWorn = 0;
  for (const row of progress) {
    if (row.id === MYTHIC_SET_ID) mythicWorn = row.worn;
    for (const stage of row.active) {
      attack += stage.attack ?? 0;
      guard += stage.guard ?? 0;
      hp += stage.hp ?? 0;
      crit += stage.crit ?? 0;
      if (stage.partyAttackMul) partyAttackMul = Math.max(partyAttackMul, stage.partyAttackMul);
    }
  }
  return { attack, guard, hp, crit: Math.round(crit * 100) / 100, partyAttackMul, mythicWorn };
}

/** [신화 전장 세트] 9/9 인가 — 파티 버프 판정의 기준 */
export function mythicFull(inventory: DungeonInventory): boolean {
  return setBonuses(inventory).mythicWorn >= GEAR_SETS[MYTHIC_SET_ID].total;
}

/** 장착한 9부위가 전투에서 더해 주는 힘 */
export function dungeonPower(inventory: DungeonInventory): {
  /** 9부위 기본 스탯 + 강화 + 세트 효과 */
  attack: number;
  guard: number;
  hpBonus: number;
  /** 세트 효과만 따로 */
  setAttack: number;
  setGuard: number;
  setHp: number;
  /** 🎯 v3.17.0 — 세트가 주는 치명타 %p */
  setCrit: number;
  weaponName: string;
  armorName: string;
  /** 9부위 중 착용 수 */
  worn: number;
  /** 신화 세트 9/9 */
  mythicFull: boolean;
  /** 신화 세트 파티 공격 배율(2 = +100%) */
  partyAttackMul: number;
} {
  let attack = 0;
  let guard = 0;
  let hp = 0;
  let worn = 0;
  for (const slot of GEAR_SLOTS) {
    const item = equippedItem(inventory, slot);
    if (!item) continue;
    worn += 1;
    const stats = itemStats(item);
    attack += stats.attack;
    guard += stats.guard;
    hp += stats.hpBonus;
  }
  const set = setBonuses(inventory);
  const weapon = equippedItem(inventory, "weapon");
  const top = equippedItem(inventory, "top");
  return {
    attack: attack + set.attack,
    guard: guard + set.guard,
    hpBonus: hp + set.hp,
    setAttack: set.attack,
    setGuard: set.guard,
    setHp: set.hp,
    setCrit: set.crit,
    weaponName: weapon ? gearTitle(weapon.baseId, weapon.level) : "맨손",
    armorName: top ? gearTitle(top.baseId, top.level) : "맨몸",
    worn,
    mythicFull: mythicFull(inventory),
    partyAttackMul: set.partyAttackMul,
  };
}

/** 9부위 기본 스탯 합계 — [신화 전장 세트]가 공격 +1,000 / 방어 +100 인지 검사하는 값 */
export function gearTotals(ids: string[]): { attack: number; guard: number; hp: number } {
  let attack = 0;
  let guard = 0;
  let hp = 0;
  for (const id of ids) {
    const gear = gearById(id);
    if (!gear) continue;
    attack += gear.attack;
    guard += gear.guard;
    hp += gear.hp;
  }
  return { attack, guard, hp };
}

/** 장착한 부위의 **3D 외형**에 필요한 값 — 필드가 이걸로 손의 칼·몸의 갑옷을 만듭니다. */
export interface GearLook {
  baseId: string;
  /** 부위 */
  kind: GearSlot;
  level: number;
  /** tier — 무기 모양(검·도끼·창·대검·성검)과 갑옷 두께 */
  tier: number;
  color: string;
  glow: string;
  grade: string;
  setId?: string;
}

export function gearLookOf(inventory: DungeonInventory, slot: GearSlot): GearLook | null {
  const item = equippedItem(inventory, slot);
  if (!item) return null;
  const gear = gearById(item.baseId);
  if (!gear) return null;
  return {
    baseId: gear.id,
    kind: gear.slot,
    level: item.level,
    tier: gear.tier,
    color: gear.color,
    glow: gear.glow,
    grade: gear.grade,
    setId: gear.setId,
  };
}

/** 3D 외형 4부위(상의·하의·장갑·신발)를 한 번에 — 전투 방이 `setArmorGear` 로 넘깁니다. */
export interface BodyGearLooks {
  top: GearLook | null;
  bottom: GearLook | null;
  gloves: GearLook | null;
  shoes: GearLook | null;
}

export function bodyGearLooks(inventory: DungeonInventory): BodyGearLooks {
  return {
    top: gearLookOf(inventory, "top"),
    bottom: gearLookOf(inventory, "bottom"),
    gloves: gearLookOf(inventory, "gloves"),
    shoes: gearLookOf(inventory, "shoes"),
  };
}

/* ------------------------------------------------------------------ *\
 * 합성 — 같은 장비 1개를 재료로 +1 (성공·실패·파괴)
\* ------------------------------------------------------------------ */

export interface MergeOdds {
  success: number;
  fail: number;
  destroy: number;
}

/**
 * 강화 확률 — 단계가 오를수록 **성공은 낮아지고 실패·파괴는 높아집니다.**
 *  - `success` = 1 - 0.0196 × 단계 (최소 4%)
 *  - `destroy` = 5단계부터 단계마다 +1%p (최대 45%)
 *  - `fail` = 나머지 (유지 60% · 하락 40%)
 */
export function mergeOdds(level: number): MergeOdds {
  const step = Math.max(0, Math.min(DUNGEON_MAX_LEVEL - 1, Math.round(level)));
  const success = Math.max(0.04, 1 - step * 0.0196);
  const destroy = step < 5 ? 0 : Math.min(0.45, (step - 4) * 0.01);
  const fail = Math.max(0, 1 - success - destroy);
  return {
    success: Math.round(success * 1000) / 1000,
    fail: Math.round(fail * 1000) / 1000,
    destroy: Math.round(destroy * 1000) / 1000,
  };
}

/** 확률을 `42%` 로 — 화면·검사가 같은 글자를 씁니다. */
export function oddsText(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export interface MergeMaterial {
  item: DungeonItem;
  count: number;
}

/** 합성 재료 — **같은 장비(같은 id)·같은 강화 단계**의 다른 하나 */
export function mergeMaterial(inventory: DungeonInventory, targetUid: string): MergeMaterial | null {
  const target = itemById(inventory, targetUid);
  if (!target) return null;
  const rows = inventory.items.filter(
    (item) => item.uid !== target.uid && item.baseId === target.baseId && item.level === target.level,
  );
  if (!rows.length) return { item: target, count: 0 };
  return { item: rows[0], count: rows.length };
}

export type MergeOutcome = "success" | "fail-keep" | "fail-drop" | "destroy" | "maxed" | "no-material";

export interface MergeResult {
  outcome: MergeOutcome;
  level: number;
  odds: MergeOdds;
  inventory: DungeonInventory;
  message: string;
}

/**
 * 합성 한 번 — `random` 을 테스트에서 고정할 수 있습니다.
 *  - 성공: 대상 +1, 재료 소모
 *  - 실패: 재료 소모, 대상 유지(60%) 또는 한 단계 하락(40%)
 *  - 파괴: 대상과 재료 모두 소실
 */
export function mergeItem(
  inventory: DungeonInventory,
  targetUid: string,
  random: () => number = Math.random,
  force?: "success" | "fail" | "destroy",
): MergeResult {
  const target = itemById(inventory, targetUid);
  if (!target) {
    return { outcome: "no-material", level: 0, odds: mergeOdds(0), inventory, message: "합성할 장비를 찾지 못했어요." };
  }
  const odds = mergeOdds(target.level);
  if (target.level >= DUNGEON_MAX_LEVEL) {
    return { outcome: "maxed", level: target.level, odds, inventory, message: `이미 +${DUNGEON_MAX_LEVEL} — 더 올릴 수 없어요!` };
  }
  const material = mergeMaterial(inventory, targetUid);
  if (!material || material.count < 1) {
    const gear = gearById(target.baseId);
    return {
      outcome: "no-material",
      level: target.level,
      odds,
      inventory,
      message: `같은 ${gear?.name ?? "장비"} ${target.level > 0 ? `+${target.level} ` : ""}1개가 더 있어야 합성할 수 있어요.`,
    };
  }
  const roll = random();
  const outcome: "success" | "fail" | "destroy" = force
    ? force
    : roll < odds.success
      ? "success"
      : roll < odds.success + odds.fail
        ? "fail"
        : "destroy";

  const withoutMaterial = inventory.items.filter((item) => item.uid !== material.item.uid);
  if (outcome === "success") {
    const nextLevel = Math.min(DUNGEON_MAX_LEVEL, target.level + DUNGEON_MERGE_STEP);
    return {
      outcome: "success",
      level: nextLevel,
      odds,
      inventory: {
        ...inventory,
        items: withoutMaterial.map((item) => (item.uid === target.uid ? { ...item, level: nextLevel } : item)),
      },
      message: `✨ 강화 성공! ${gearTitle(target.baseId, nextLevel)}`,
    };
  }
  if (outcome === "destroy") {
    const equipped = { ...inventory.equipped };
    for (const slot of GEAR_SLOTS) if (equipped[slot] === target.uid) delete equipped[slot];
    return {
      outcome: "destroy",
      level: target.level,
      odds,
      inventory: { ...inventory, items: withoutMaterial.filter((item) => item.uid !== target.uid), equipped },
      message: `💥 파괴! ${gearTitle(target.baseId, target.level)} 이(가) 부서졌어요…`,
    };
  }
  /* 실패 — 60% 유지, 40% 한 단계 하락 */
  const drop = random() < 0.4 && target.level > 0;
  const nextLevel = drop ? target.level - 1 : target.level;
  return {
    outcome: drop ? "fail-drop" : "fail-keep",
    level: nextLevel,
    odds,
    inventory: {
      ...inventory,
      items: withoutMaterial.map((item) => (item.uid === target.uid ? { ...item, level: nextLevel } : item)),
    },
    message: drop ? `😣 실패 — 한 단계 내려갔어요 (+${nextLevel})` : "😣 실패 — 강화 단계는 그대로예요",
  };
}

/** 보관함 정리 — 같은 장비·같은 단계끼리 묶어 보여 줍니다. */
export interface StackRow {
  baseId: string;
  slot: GearSlot;
  level: number;
  count: number;
  items: DungeonItem[];
  gear: DungeonGear | null;
}

export function stacksOf(inventory: DungeonInventory, slot?: GearSlot): StackRow[] {
  const map = new Map<string, StackRow>();
  for (const item of inventory.items) {
    const itemSlotName = itemSlot(item);
    if (slot && itemSlotName !== slot) continue;
    const key = `${item.baseId}:${item.level}`;
    const found = map.get(key);
    if (found) {
      found.count += 1;
      found.items.push(item);
    } else {
      map.set(key, {
        baseId: item.baseId,
        slot: itemSlotName,
        level: item.level,
        count: 1,
        items: [item],
        gear: gearById(item.baseId) ?? null,
      });
    }
  }
  return [...map.values()].sort((a, b) => {
    const order = GEAR_SLOTS.indexOf(a.slot) - GEAR_SLOTS.indexOf(b.slot);
    if (order !== 0) return order;
    const tierA = a.gear?.tier ?? 0;
    const tierB = b.gear?.tier ?? 0;
    if (tierA !== tierB) return tierB - tierA;
    return b.level - a.level;
  });
}

/** 화면 배지 — `🏰 파티 던전` */
export const DUNGEON_ROOM_LABEL = "🏰 파티 던전";

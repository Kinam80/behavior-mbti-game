/**
 * 🪬 v3.17.0 — **일반 사냥터 유물(Relic)** 드롭 · 보유 효과 · 합산 스탯
 *
 * 2026-12-18 권기남 님 요청(`#21338`):
 *  4. 던전은 장비(9부위) 드롭인데, **일반 사냥터는 보스만 잡아야 뭔가 나와서 너무 안 나온다**.
 *     → 일반 몹을 잡아도 **유물**이 드롭되게 하고, 유물을 아주 다양하게(20~30종 이상) 만들며,
 *       유물마다 **공격력·방어력·HP·치명타·HP 회복력** 스탯 보너스를 붙인다.
 *     → 유물은 **사냥터·던전에서만** 적용된다(마을 스탯과 분리).
 *     → 보유/획득 유물 목록과 합산 스탯을 가방·캐릭터 창에서 한눈에 본다.
 *
 * ## 규칙 (숫자는 이 파일 한 곳)
 * - 유물은 **가지고 있기만 하면** 효과가 켜집니다(장착 없음 · 종류마다 1회).
 *   같은 유물이 또 나오면 **개수만** 늘고 효과는 늘지 않습니다(도감 완성 개념).
 * - 종류 **36종** — 6테마(숲·바다·화산·번개·별·심연) × 6등급(일반·고급·희귀·영웅·전설·신화).
 * - 드롭은 **일반 몬스터도** 됩니다 — 사냥터 존이 깊을수록 확률·등급이 오르고, 보스·던전은 더 잘 줍니다.
 * - **6마리 연속 꽝이면 다음 처치는 반드시** 유물이 나옵니다(운 나쁜 날에도 진도가 나가게).
 * - 저장은 기기(`localStorage` `taerin:relic:v1`) — 던전 보관함과 같은 방식이고 서버가 없어도 동작합니다.
 */

/* ------------------------------------------------------------------ *\
 * 등급 · 테마
\* ------------------------------------------------------------------ */

export type RelicGrade = "일반" | "고급" | "희귀" | "영웅" | "전설" | "신화";
export type RelicTheme = "숲" | "바다" | "화산" | "번개" | "별" | "심연";

export interface RelicStats {
  /** 공격력 */
  attack: number;
  /** 방어력 */
  guard: number;
  /** 최대 HP */
  hp: number;
  /** 치명타 확률(%p — 0.45 = +0.45%p) */
  crit: number;
  /** HP 회복력(%p/초 — 0.10 = 최대 HP의 0.1%를 1초에 더 회복) */
  regen: number;
}

export interface RelicDef extends RelicStats {
  id: string;
  name: string;
  emoji: string;
  grade: RelicGrade;
  theme: RelicTheme;
  color: string;
  desc: string;
  /** 목록 정렬용 — 등급 순서 */
  rank: number;
}

export const RELIC_GRADES: RelicGrade[] = ["일반", "고급", "희귀", "영웅", "전설", "신화"];

/** 등급별 색 — 목록 테두리·이름 색 */
export const RELIC_GRADE_COLOR: Record<RelicGrade, string> = {
  일반: "#9fb4c9",
  고급: "#7fd0a8",
  희귀: "#6fb6ff",
  영웅: "#c9a7ff",
  전설: "#ffb066",
  신화: "#ffd166",
};

/** 등급 기본값 — 테마 배율을 곱해 유물마다 다른 맛을 냅니다 */
const GRADE_BASE: Record<RelicGrade, RelicStats> = {
  일반: { attack: 2, guard: 1, hp: 8, crit: 0.1, regen: 0 },
  고급: { attack: 4, guard: 2, hp: 16, crit: 0.18, regen: 0.02 },
  희귀: { attack: 8, guard: 3, hp: 30, crit: 0.28, regen: 0.04 },
  영웅: { attack: 14, guard: 5, hp: 52, crit: 0.45, regen: 0.06 },
  전설: { attack: 24, guard: 8, hp: 85, crit: 0.7, regen: 0.1 },
  신화: { attack: 40, guard: 13, hp: 140, crit: 1.05, regen: 0.16 },
};

/** 테마별 성격 — 곱해서 그 테마만의 스탯 배합을 만듭니다 */
const THEME_MUL: Record<RelicTheme, Partial<RelicStats>> = {
  숲: { guard: 1.7, hp: 1.35, crit: 0.8, attack: 0.9 },
  바다: { hp: 1.6, regen: 1.9, attack: 0.9 },
  화산: { attack: 1.6, crit: 1.2, guard: 0.8 },
  번개: { crit: 1.9, attack: 1.05, guard: 0.7 },
  별: { attack: 1.2, crit: 1.5, hp: 1.1 },
  심연: { attack: 1.25, guard: 1.25, crit: 1.15, hp: 0.95 },
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 등급·테마로 유물 수치를 만듭니다 — 공격·방어·HP 는 정수, 치명타·회복은 소수 둘째 자리 */
export function relicStats(grade: RelicGrade, theme: RelicTheme): RelicStats {
  const base = GRADE_BASE[grade];
  const mul = THEME_MUL[theme];
  return {
    attack: Math.max(0, Math.round(base.attack * (mul.attack ?? 1))),
    guard: Math.max(0, Math.round(base.guard * (mul.guard ?? 1))),
    hp: Math.max(0, Math.round(base.hp * (mul.hp ?? 1))),
    crit: Math.max(0, round2(base.crit * (mul.crit ?? 1))),
    regen: Math.max(0, round2(base.regen * (mul.regen ?? 1))),
  };
}

/* ------------------------------------------------------------------ *\
 * 유물 36종 — 6테마 × 6등급
\* ------------------------------------------------------------------ */

interface RelicSeed {
  theme: RelicTheme;
  grade: RelicGrade;
  name: string;
  emoji: string;
  desc: string;
}

const RELIC_SEEDS: RelicSeed[] = [
  /* 🌲 숲 — 방어·HP */
  { theme: "숲", grade: "일반", name: "풀잎 부적", emoji: "🍃", desc: "숲길에서 주운 풀잎을 말려 만든 작은 부적" },
  { theme: "숲", grade: "고급", name: "나무껍질 목걸이", emoji: "🌳", desc: "오래된 나무의 껍질을 꿰어 만든 목걸이" },
  { theme: "숲", grade: "희귀", name: "이끼 반지", emoji: "💚", desc: "습한 바위의 이끼가 굳어 만들어진 반지" },
  { theme: "숲", grade: "영웅", name: "고목의 심장", emoji: "🌲", desc: "천 년 된 고목의 심장이 아직 뛰고 있어요" },
  { theme: "숲", grade: "전설", name: "세계수의 잎", emoji: "🍀", desc: "세계수의 가지에서 떨어진 한 장 — 닿으면 상처가 아물어요" },
  { theme: "숲", grade: "신화", name: "창세의 새싹", emoji: "🌱", desc: "숲이 처음 생겨난 날의 새싹 — 영원히 시들지 않아요" },

  /* 🌊 바다 — HP·회복 */
  { theme: "바다", grade: "일반", name: "조개 조각", emoji: "🐚", desc: "파도가 밀어 준 조개 껍데기 조각" },
  { theme: "바다", grade: "고급", name: "산호 팔찌", emoji: "🪸", desc: "얕은 바다의 산호를 이은 팔찌" },
  { theme: "바다", grade: "희귀", name: "파도의 눈물", emoji: "💧", desc: "파도가 하늘로 솟구칠 때 맺힌 물방울" },
  { theme: "바다", grade: "영웅", name: "심해의 진주", emoji: "🫧", desc: "빛이 닿지 않는 심해에서 자란 큰 진주" },
  { theme: "바다", grade: "전설", name: "해류의 왕관", emoji: "👑", desc: "바닷길을 여는 자만 쓸 수 있는 왕관" },
  { theme: "바다", grade: "신화", name: "대해의 성배", emoji: "🏆", desc: "모든 바다가 잔을 채워 주는 성배 — 숨이 마르지 않아요" },

  /* 🔥 화산 — 공격 */
  { theme: "화산", grade: "일반", name: "숯 조각", emoji: "🪵", desc: "아직 따뜻한 화산의 숯 조각" },
  { theme: "화산", grade: "고급", name: "불씨 부적", emoji: "🔥", desc: "꺼지지 않는 불씨를 감싼 부적" },
  { theme: "화산", grade: "희귀", name: "용암 결정", emoji: "🟠", desc: "용암이 식으며 만들어낸 붉은 결정" },
  { theme: "화산", grade: "영웅", name: "화산의 심장", emoji: "🌋", desc: "화산 한가운데에서도 타지 않는 심장" },
  { theme: "화산", grade: "전설", name: "불사조 깃털", emoji: "🪶", desc: "불사조가 스스로를 태우고 남긴 깃털" },
  { theme: "화산", grade: "신화", name: "태양의 핵", emoji: "☀️", desc: "태양의 한 조각 — 쥐면 손바닥이 타오르지만 힘이 넘쳐요" },

  /* ⚡ 번개 — 치명타 */
  { theme: "번개", grade: "일반", name: "번개 파편", emoji: "⚡", desc: "벼락맞은 돌에서 떨어져 나온 파편" },
  { theme: "번개", grade: "고급", name: "천둥 조각", emoji: "🌩️", desc: "천둥 소리가 아직 남아 있는 돌" },
  { theme: "번개", grade: "희귀", name: "폭풍의 고리", emoji: "🌀", desc: "돌풍이 나선으로 굳어 만들어진 고리" },
  { theme: "번개", grade: "영웅", name: "뇌전의 눈", emoji: "👁️", desc: "번개를 내리치기 직전의 눈 — 한 번 보면 손이 빨라져요" },
  { theme: "번개", grade: "전설", name: "폭풍우의 심장", emoji: "⛈️", desc: "폭풍우의 맥박이 그대로 남아 있는 심장" },
  { theme: "번개", grade: "신화", name: "천벌의 창", emoji: "🔱", desc: "하늘의 벌을 내리는 창끝 — 겨누면 피할 수 없어요" },

  /* 🌌 별 — 공격·치명타 */
  { theme: "별", grade: "일반", name: "별가루", emoji: "✨", desc: "유성우가 지나간 자리에 남은 반짝이" },
  { theme: "별", grade: "고급", name: "유성 조각", emoji: "☄️", desc: "지면에 박힌 유성의 작은 조각" },
  { theme: "별", grade: "희귀", name: "은하의 실", emoji: "🧵", desc: "은하의 팔을 한 올 뽑아 만든 실" },
  { theme: "별", grade: "영웅", name: "성운의 눈", emoji: "🌌", desc: "성운이 눈처럼 굳은 결정" },
  { theme: "별", grade: "전설", name: "별의 왕관", emoji: "🌟", desc: "죽어 가는 별의 마지막 빛을 모아 만든 왕관" },
  { theme: "별", grade: "신화", name: "우주의 근원", emoji: "🌠", desc: "우리가 서 있는 모든 것의 시작" },

  /* 🕳️ 심연 — 공격·방어 반반 */
  { theme: "심연", grade: "일반", name: "그림자 조각", emoji: "🌑", desc: "빛이 닿지 않는 곳에서 떨어져 나온 그림자" },
  { theme: "심연", grade: "고급", name: "어둠의 이빨", emoji: "🦷", desc: "심연의 무언가가 남기고 간 이빨" },
  { theme: "심연", grade: "희귀", name: "심연의 눈", emoji: "🕳️", desc: "들여다보면 들여다보는 쪽이 보이는 눈" },
  { theme: "심연", grade: "영웅", name: "공허의 인장", emoji: "🔯", desc: "빈 곳에 찍히는 인장 — 닿은 것을 지워요" },
  { theme: "심연", grade: "전설", name: "종말의 서", emoji: "📕", desc: "끝나는 날이 적혀 있다는 책의 한 장" },
  { theme: "심연", grade: "신화", name: "무한의 심연", emoji: "♾️", desc: "끝이 없는 것을 손안에 담은 유물" },
];

function buildRelic(seed: RelicSeed, index: number): RelicDef {
  const stats = relicStats(seed.grade, seed.theme);
  return {
    id: `relic-${index + 1}`,
    name: seed.name,
    emoji: seed.emoji,
    grade: seed.grade,
    theme: seed.theme,
    color: RELIC_GRADE_COLOR[seed.grade],
    desc: seed.desc,
    rank: RELIC_GRADES.indexOf(seed.grade),
    ...stats,
  };
}

/** 전체 유물 36종 — 목록·도감·검사가 이 배열 하나를 봅니다 */
export const RELICS: RelicDef[] = RELIC_SEEDS.map(buildRelic);

export const RELIC_BY_ID: Record<string, RelicDef> = Object.fromEntries(
  RELICS.map((relic) => [relic.id, relic]),
);

export function relicById(id: string): RelicDef | undefined {
  return RELIC_BY_ID[id];
}

/** 테마 하나의 유물 6종(등급 순) */
export function relicsOfTheme(theme: RelicTheme): RelicDef[] {
  return RELICS.filter((relic) => relic.theme === theme);
}

/* ------------------------------------------------------------------ *\
 * 드롭 — 일반 몬스터도 준다
\* ------------------------------------------------------------------ */

/** 유물이 나오는 자리 — 사냥터 존 1~4 · 사냥터 보스 · 파티 던전 보스 */
export type RelicBand = "zone1" | "zone2" | "zone3" | "zone4" | "boss" | "dungeon";

/** 한 마리 처치에 유물이 나올 확률 — **일반 몬스터도 14~30%** */
export const RELIC_CHANCE: Record<RelicBand, number> = {
  zone1: 0.14,
  zone2: 0.18,
  zone3: 0.23,
  zone4: 0.3,
  boss: 0.6,
  dungeon: 0.5,
};

/** 등급 뽑기 가중치 — 깊은 곳·보스일수록 높은 등급이 잘 나옵니다 */
export const RELIC_GRADE_WEIGHTS: Record<RelicBand, Record<RelicGrade, number>> = {
  zone1: { 일반: 55, 고급: 30, 희귀: 12, 영웅: 3, 전설: 0, 신화: 0 },
  zone2: { 일반: 40, 고급: 32, 희귀: 20, 영웅: 7, 전설: 1, 신화: 0 },
  zone3: { 일반: 25, 고급: 30, 희귀: 26, 영웅: 14, 전설: 4, 신화: 1 },
  zone4: { 일반: 10, 고급: 22, 희귀: 28, 영웅: 24, 전설: 12, 신화: 4 },
  boss: { 일반: 5, 고급: 15, 희귀: 25, 영웅: 28, 전설: 19, 신화: 8 },
  dungeon: { 일반: 5, 고급: 15, 희귀: 25, 영웅: 28, 전설: 19, 신화: 8 },
};

/** 이만큼 연속으로 꽝이면 다음 처치는 반드시 유물(운 나쁜 날 배려) */
export const RELIC_PITY = 6;

/** 등급 하나를 가중치로 뽑습니다 — 테스트는 `random` 을 고정합니다 */
export function pickRelicGrade(band: RelicBand, random: () => number = Math.random): RelicGrade {
  const weights = RELIC_GRADE_WEIGHTS[band];
  const total = RELIC_GRADES.reduce((sum, grade) => sum + Math.max(0, weights[grade]), 0);
  if (total <= 0) return "일반";
  let roll = random() * total;
  for (const grade of RELIC_GRADES) {
    roll -= Math.max(0, weights[grade]);
    if (roll <= 0) return grade;
  }
  return "일반";
}

/** 그 등급의 유물 하나 — 테마·이름도 함께 뽑습니다 */
export function pickRelic(grade: RelicGrade, random: () => number = Math.random): RelicDef {
  const pool = RELICS.filter((relic) => relic.grade === grade);
  const list = pool.length ? pool : RELICS;
  const index = Math.min(list.length - 1, Math.floor(Math.max(0, random()) * list.length));
  return list[index] ?? RELICS[0]!;
}

/**
 * 한 마리 처치 결과 — `dry` 는 지금까지 연속 꽝 횟수.
 * `RELIC_PITY` 에 닿으면 확률을 보지 않고 반드시 하나 나옵니다.
 */
export function rollRelicDrop(
  band: RelicBand,
  dry = 0,
  random: () => number = Math.random,
): RelicDef | null {
  const pity = dry >= RELIC_PITY;
  if (!pity && random() >= RELIC_CHANCE[band]) return null;
  return pickRelic(pickRelicGrade(band, random), random);
}

/** 사냥터 몬스터 id·보스 여부 → 드롭 자리(band). 화면·검사가 같은 규칙을 씁니다. */
export function relicBandOf(zone: string, boss = false): RelicBand {
  if (boss) return "boss";
  if (zone === "zone4") return "zone4";
  if (zone === "zone3") return "zone3";
  if (zone === "zone2") return "zone2";
  return "zone1";
}

/* ------------------------------------------------------------------ *\
 * 보유 목록(기기 저장)
\* ------------------------------------------------------------------ */

export interface RelicOwned {
  count: number;
  firstAt: number;
}

export interface RelicInventory {
  /** 유물 id → 개수·처음 얻은 시각 */
  owned: Record<string, RelicOwned>;
  /** 마지막 유물 이후 연속 꽝 횟수 */
  dry: number;
  /** 지금까지 주운 총 개수(중복 포함) */
  total: number;
}

const STORE_KEY = "taerin:relic:v1";

export function emptyRelics(): RelicInventory {
  return { owned: {}, dry: 0, total: 0 };
}

function store(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 저장된 값을 읽습니다 — 모르는 id·깨진 값은 버립니다(화면이 죽지 않게). */
export function migrateRelics(raw: unknown): RelicInventory {
  const empty = emptyRelics();
  if (!raw || typeof raw !== "object") return empty;
  const body = raw as Partial<RelicInventory>;
  const owned: Record<string, RelicOwned> = {};
  if (body.owned && typeof body.owned === "object") {
    for (const [id, row] of Object.entries(body.owned)) {
      if (!relicById(id)) continue;
      if (!row || typeof row !== "object") continue;
      const count = Math.max(0, Math.round(Number((row as RelicOwned).count) || 0));
      if (count <= 0) continue;
      const firstAt = Number((row as RelicOwned).firstAt) || 0;
      owned[id] = { count, firstAt };
    }
  }
  return {
    owned,
    dry: Math.max(0, Math.round(Number(body.dry) || 0)),
    total: Math.max(0, Math.round(Number(body.total) || 0)),
  };
}

export function readRelics(): RelicInventory {
  const box = store();
  if (!box) return emptyRelics();
  try {
    const raw = box.getItem(STORE_KEY);
    if (!raw) return emptyRelics();
    return migrateRelics(JSON.parse(raw));
  } catch {
    return emptyRelics();
  }
}

export function saveRelics(inventory: RelicInventory): void {
  const box = store();
  if (!box) return;
  try {
    box.setItem(STORE_KEY, JSON.stringify(inventory));
  } catch {
    /* 저장하지 못해도 이번 판은 그대로 */
  }
}

/** 유물 하나를 보관함에 넣습니다 — 같은 유물이면 개수만 늘어납니다. */
export function addRelic(
  inventory: RelicInventory,
  id: string,
  now = Date.now(),
): { inventory: RelicInventory; relic: RelicDef | null; isNew: boolean } {
  const relic = relicById(id) ?? null;
  if (!relic) return { inventory, relic: null, isNew: false };
  const previous = inventory.owned[id];
  const isNew = !previous;
  return {
    isNew,
    relic,
    inventory: {
      owned: {
        ...inventory.owned,
        [id]: { count: (previous?.count ?? 0) + 1, firstAt: previous?.firstAt ?? now },
      },
      dry: 0,
      total: inventory.total + 1,
    },
  };
}

/** 꽝 한 번 — 연속 꽝 횟수를 셉니다(다음 처치에 반드시 나오게). */
export function noteRelicMiss(inventory: RelicInventory): RelicInventory {
  return { ...inventory, dry: inventory.dry + 1 };
}

/** 보유한 유물 목록 — 등급 높은 순, 같은 등급은 테마 순 */
export function ownedRelics(inventory: RelicInventory): { relic: RelicDef; count: number; firstAt: number }[] {
  return Object.entries(inventory.owned)
    .map(([id, row]) => ({ relic: relicById(id), count: row.count, firstAt: row.firstAt }))
    .filter((row): row is { relic: RelicDef; count: number; firstAt: number } => Boolean(row.relic))
    .sort((a, b) => b.relic.rank - a.relic.rank || a.relic.id.localeCompare(b.relic.id));
}

/** 보유 유물 효과 합계 — 종류마다 **1회**만 켜집니다. */
export function relicBonuses(inventory: RelicInventory): RelicStats & { kinds: number; total: number } {
  let attack = 0;
  let guard = 0;
  let hp = 0;
  let crit = 0;
  let regen = 0;
  let kinds = 0;
  for (const [id] of Object.entries(inventory.owned)) {
    const relic = relicById(id);
    if (!relic) continue;
    kinds += 1;
    attack += relic.attack;
    guard += relic.guard;
    hp += relic.hp;
    crit += relic.crit;
    regen += relic.regen;
  }
  return {
    attack,
    guard,
    hp,
    crit: round2(crit),
    regen: round2(regen),
    kinds,
    total: inventory.total,
  };
}

/** 도감 완성도 — 보유 종류 / 전체 */
export function relicProgress(inventory: RelicInventory): { kinds: number; all: number; ratio: number } {
  const kinds = Object.keys(inventory.owned).filter((id) => Boolean(relicById(id))).length;
  const all = RELICS.length;
  return { kinds, all, ratio: all > 0 ? kinds / all : 0 };
}

/* ------------------------------------------------------------------ *\
 * 글자
\* ------------------------------------------------------------------ */

/** 한 유물의 스탯 한 줄 — `공격 +8 · 방어 +5 · HP +40 · 치명 +0.5%p` */
export function relicStatText(relic: RelicStats | null | undefined): string {
  if (!relic) return "";
  const parts: string[] = [];
  if (relic.attack > 0) parts.push(`공격 +${relic.attack}`);
  if (relic.guard > 0) parts.push(`방어 +${relic.guard}`);
  if (relic.hp > 0) parts.push(`HP +${relic.hp}`);
  if (relic.crit > 0) parts.push(`치명 +${relic.crit}%p`);
  if (relic.regen > 0) parts.push(`회복 +${relic.regen}%/초`);
  return parts.join(" · ");
}

/** 보유 합계 한 줄 — 가방 머리에 씁니다 */
export function relicBonusText(bonus: RelicStats & { kinds?: number }): string {
  const parts: string[] = [];
  if (bonus.attack > 0) parts.push(`공격 +${bonus.attack}`);
  if (bonus.guard > 0) parts.push(`방어 +${bonus.guard}`);
  if (bonus.hp > 0) parts.push(`HP +${bonus.hp}`);
  if (bonus.crit > 0) parts.push(`치명 +${bonus.crit}%p`);
  if (bonus.regen > 0) parts.push(`회복 +${bonus.regen}%/초`);
  return parts.length ? parts.join(" · ") : "아직 보유한 유물이 없어요";
}

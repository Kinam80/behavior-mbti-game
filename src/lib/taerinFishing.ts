/**
 * 🎣 태린이 마을 — 손맛 낚시 게임 규칙 (v3.7.0).
 *
 * **찌 던지기 → 물고기 입질 타이밍 → 릴 당기기(긴장 게이지) → 낚아 올리기**
 * 네 단계를 순수 함수로 적어 두어, 3D 화면과 테스트가 같은 규칙을 씁니다.
 *
 * 핵심 손맛
 * - 입질은 **1.15초** 안에 `[낚아채기]` 를 눌러야 합니다. 놓치면 물고기가 달아납니다.
 * - 릴은 **누르고 있으면** 줄이 팽팽해지고(긴장↑·진행↑), **놓으면** 느슨해집니다(긴장↓·진행↓).
 * - 긴장이 1을 넘으면 **줄이 끊어집니다**. 0.55~0.8 사이를 오가며 감아 올리는 게 요령입니다.
 */

export type FishingPhase = "ready" | "casting" | "waiting" | "bite" | "reeling" | "landed" | "missed";

export interface FishDef {
  id: string;
  name: string;
  emoji: string;
  rarity: "common" | "rare" | "legend";
  /** 낚였을 때 별 보상 */
  stars: number;
  /** 무게 범위(kg) */
  minKg: number;
  maxKg: number;
  /** 입질 대기 시간 범위(ms) — 희귀할수록 오래 기다립니다. */
  wait: [number, number];
  color: string;
}

export const FISH: readonly FishDef[] = [
  { id: "crucian", name: "붕어", emoji: "🐟", rarity: "common", stars: 1, minKg: 0.2, maxKg: 0.9, wait: [2200, 3800], color: "#c9a227" },
  { id: "goby", name: "버들치", emoji: "🐠", rarity: "common", stars: 1, minKg: 0.1, maxKg: 0.4, wait: [1800, 3200], color: "#7fd0ea" },
  { id: "carp", name: "잉어", emoji: "🐡", rarity: "common", stars: 1, minKg: 0.8, maxKg: 2.4, wait: [2600, 4200], color: "#e0a343" },
  { id: "smelt", name: "빙어", emoji: "🐟", rarity: "common", stars: 1, minKg: 0.05, maxKg: 0.2, wait: [1600, 2800], color: "#cfd8e4" },
  { id: "trout", name: "무지개 송어", emoji: "🌈", rarity: "rare", stars: 2, minKg: 0.7, maxKg: 2.1, wait: [3200, 5200], color: "#ff9ec4" },
  { id: "catfish", name: "메기", emoji: "🐋", rarity: "rare", stars: 2, minKg: 1.5, maxKg: 4.2, wait: [3600, 5600], color: "#8a7a72" },
  { id: "eel", name: "민물장어", emoji: "🐍", rarity: "rare", stars: 2, minKg: 0.9, maxKg: 2.8, wait: [3400, 5200], color: "#6f8f5a" },
  { id: "bass", name: "큰입배스", emoji: "🎣", rarity: "rare", stars: 2, minKg: 1.2, maxKg: 3.6, wait: [3000, 4800], color: "#6fa8c9" },
  { id: "golden", name: "황금 잉어", emoji: "✨", rarity: "legend", stars: 3, minKg: 2.5, maxKg: 6.0, wait: [4600, 6800], color: "#ffd166" },
  { id: "moon", name: "달빛 물고기", emoji: "🌙", rarity: "legend", stars: 3, minKg: 1.8, maxKg: 4.4, wait: [4800, 7200], color: "#b7a6f5" },
  { id: "starlight", name: "별빛 비단잉어", emoji: "⭐", rarity: "legend", stars: 3, minKg: 3.0, maxKg: 7.5, wait: [5200, 7600], color: "#ffb3c8" },
  { id: "dragon", name: "아기 용", emoji: "🐉", rarity: "legend", stars: 3, minKg: 4.0, maxKg: 9.0, wait: [5600, 8000], color: "#7ec9bb" },
] as const;

export const FISH_BY_ID: Record<string, FishDef> = Object.fromEntries(FISH.map((fish) => [fish.id, fish]));

/** 희귀도 확률 — 흔함 68% · 희귀 24% · 전설 8% */
export const RARITY_WEIGHT = { common: 68, rare: 24, legend: 8 } as const;

export function rollFish(random: () => number = Math.random): FishDef {
  const roll = random() * 100;
  let rarity: FishDef["rarity"] = "common";
  if (roll >= 92) rarity = "legend";
  else if (roll >= 68) rarity = "rare";
  const pool = FISH.filter((fish) => fish.rarity === rarity);
  return pool[Math.floor(random() * pool.length)] ?? FISH[0];
}

export function fishSize(fish: FishDef, random: () => number = Math.random): number {
  const kg = fish.minKg + (fish.maxKg - fish.minKg) * random();
  return Math.round(kg * 10) / 10;
}

export const CAST_MS = 700;
export const BITE_WINDOW_MS = 1150;
export const REEL_TENSION_MAX = 1;
/** 누를 때: 긴장 +0.62/s · 진행 +0.24/s / 놓을 때: 긴장 -0.46/s · 진행 -0.09/s */
export const REEL_PULL_TENSION = 0.55;
export const REEL_PULL_PROGRESS = 0.34;
export const REEL_REST_TENSION = -0.55;
export const REEL_REST_PROGRESS = -0.05;
/** 물고기가 버티는 힘 — 진행이 높을수록 더 세게 당깁니다. */
export const STRUGGLE = 0.28;

export interface FishingState {
  phase: FishingPhase;
  fish: FishDef | null;
  sizeKg: number;
  /** 지금 단계가 끝나는 시각(ms) */
  until: number;
  /** 릴 진행 0~1 */
  progress: number;
  /** 줄 긴장 0~1 */
  tension: number;
  /** 물고기가 흔드는 위상 */
  struggle: number;
  message: string;
  /** 이번 판에 낚은 물고기 */
  caught: FishDef | null;
  castCount: number;
}

export function newFishing(): FishingState {
  return {
    phase: "ready",
    fish: null,
    sizeKg: 0,
    until: 0,
    progress: 0,
    tension: 0.35,
    struggle: 0,
    message: "찌를 던져 볼까요?",
    caught: null,
    castCount: 0,
  };
}

/** 찌 던지기 — 준비/성공/실패 상태에서만 됩니다. */
export function cast(state: FishingState, now: number, _random: () => number = Math.random): FishingState {
  if (!["ready", "landed", "missed"].includes(state.phase)) return state;
  return {
    ...state,
    phase: "casting",
    fish: null,
    caught: null,
    progress: 0,
    tension: 0.35,
    until: now + CAST_MS,
    message: "찌를 던졌어요 — 물 위를 보고 있어요…",
    castCount: state.castCount + 1,
  };
}

/** 입질 순간 낚아채기 — 1.15초 안에만 성공. */
export function strike(state: FishingState, _now: number, _random: () => number = Math.random): FishingState {
  if (state.phase !== "bite" || !state.fish) {
    if (state.phase === "waiting") {
      return { ...state, message: "아직 입질이 없어요 — 찌를 지켜봐요" };
    }
    return state;
  }
  return {
    ...state,
    phase: "reeling",
    progress: 0.08,
    tension: 0.38,
    message: `${state.fish.emoji} ${state.fish.name}! 릴을 감아 올려요 — 누르면 팽팽, 놓으면 느슨!`,
  };
}

/** 매 프레임 — dt(초)와 릴을 누르고 있는지. */
export function tick(
  state: FishingState,
  now: number,
  dt: number,
  pulling: boolean,
  random: () => number = Math.random,
): FishingState {
  const step = Math.max(0, Math.min(0.05, dt));
  if (state.phase === "casting") {
    if (now < state.until) return state;
    const fish = rollFish(random);
    const wait = fish.wait[0] + random() * (fish.wait[1] - fish.wait[0]);
    return {
      ...state,
      phase: "waiting",
      fish,
      until: now + wait,
      message: "…찌가 조용히 떠 있어요. 입질을 기다려요",
    };
  }
  if (state.phase === "waiting") {
    if (now < state.until) return state;
    return {
      ...state,
      phase: "bite",
      until: now + BITE_WINDOW_MS,
      message: "‼️ 입질! 지금 [낚아채기] 를 눌러요!",
    };
  }
  if (state.phase === "bite") {
    if (now < state.until) return state;
    return {
      ...state,
      phase: "missed",
      fish: null,
      message: "💨 놓쳤어요! 물고기가 달아났어요 — 다시 던져 볼까요?",
    };
  }
  if (state.phase === "reeling") {
    const struggle = state.struggle + step * (2.2 + state.progress * 2.6);
    // 물고기가 버티는 힘 — 진행이 높을수록 크게 흔듭니다.
    const tug = Math.sin(struggle * 2.6) * STRUGGLE * (0.4 + state.progress * 0.8);
    const tensionRate = pulling ? REEL_PULL_TENSION : REEL_REST_TENSION;
    const progressRate = pulling ? REEL_PULL_PROGRESS : REEL_REST_PROGRESS;
    const tension = Math.max(0, state.tension + (tensionRate + (pulling ? tug : tug * 0.4)) * step);
    const progress = Math.max(0, Math.min(1, state.progress + (progressRate + (pulling ? -Math.abs(tug) * 0.35 : 0)) * step));
    if (tension >= REEL_TENSION_MAX) {
      return {
        ...state,
        phase: "missed",
        fish: null,
        tension: REEL_TENSION_MAX,
        struggle,
        message: "💥 줄이 팽팽하다 끊어졌어요! 놓았다 당기기를 반복해 보세요",
      };
    }
    if (progress >= 1) {
      return {
        ...state,
        phase: "landed",
        tension,
        progress: 1,
        struggle,
        sizeKg: state.fish ? fishSize(state.fish, random) : 0,
        caught: state.fish,
        message: state.fish ? `🎉 ${state.fish.emoji} ${state.fish.name}을(를) 낚았어요!` : "🎉 낚았어요!",
      };
    }
    return {
      ...state,
      tension,
      progress,
      struggle,
      message:
        tension > 0.82
          ? "⚠️ 줄이 팽팽해요 — 잠깐 손을 놓아요!"
          : tension < 0.2
            ? "🎣 줄이 느슨해요 — 지금 감아요!"
            : "🎣 천천히 감아 올려요",
    };
  }
  return state;
}

/** 낚은 물고기 보상 — 도감·별 */
export function catchReward(fish: FishDef | null): { stars: number; label: string } {
  if (!fish) return { stars: 0, label: "" };
  const tag = fish.rarity === "legend" ? "전설" : fish.rarity === "rare" ? "희귀" : "흔함";
  return { stars: fish.stars, label: `${tag} · ⭐ ${fish.stars}개` };
}

import { describe, expect, it } from "vitest";
import {
  chanceText,
  costText,
  enhanceTotals,
  levelText,
  withEnhance,
  type EnhanceItem,
  type EnhanceState,
} from "./taerinEnhance";

function item(over: Partial<EnhanceItem> = {}): EnhanceItem {
  return {
    id: "weapon-steel-greatsword",
    name: "강철 대검",
    emoji: "🗡️",
    slot: "weapon",
    look: "greatsword",
    desc: "",
    color: "#fff",
    glow: "#fff",
    level: 0,
    max_level: 10,
    chance: 1,
    safe: true,
    bonus: { atk: 0, guard: 0 },
    base: { atk: 2, guard: 0, dark: 0 },
    cost: { materials: { stone: 3, "iron-ore": 2 }, stars: 1 },
    maxed: false,
    next_bonus: { atk: 1, guard: 0 },
    owned: true,
    ...over,
  };
}

describe("⚒️ 제련소 — 강화가 전투에 실제로 붙습니다", () => {
  it("강화 합계를 전투 값에 더합니다 (공격·방어·HP)", () => {
    const base = { attack: 10, guard: 1, maxHp: 80 };
    const next = withEnhance(base, { atk: 3, guard: 2 });
    expect(next.attack).toBe(13);
    expect(next.guard).toBe(3);
    expect(next.maxHp).toBe(120);
    expect(enhanceTotals(null)).toEqual({ atk: 0, guard: 0 });
    const state = { attack_bonus: 4, guard_bonus: 1 } as EnhanceState;
    expect(enhanceTotals(state)).toEqual({ atk: 4, guard: 1 });
  });

  it("확률·재료·단계 문구", () => {
    expect(chanceText(item())).toBe("안전 강화 (100%)");
    expect(chanceText(item({ safe: false, chance: 0.8 }))).toBe("성공 80%");
    expect(chanceText(item({ maxed: true }))).toBe("최고 단계");
    expect(costText(item())).toContain("🪨 3");
    expect(costText(item())).toContain("⭐ 1");
    expect(levelText(item({ level: 3 }))).toBe("＋3 / 10");
  });
});

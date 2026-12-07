import { describe, expect, it } from "vitest";
import { SURVIVAL_ITEMS, resolveItems } from "../data/survival/items";
import {
  SURVIVAL_ITEM_COUNT,
  SURVIVAL_ROUNDS,
  buildBreakdown,
  buildSurvivalResult,
  createSurvivalSession,
  keywordAxes,
  localEvaluate,
  mergeRecentIds,
  normalizeAxes,
  normalizeEvaluation,
  pickSituations,
  totalAxes,
} from "./survival";
import type { SurvivalEvaluation, SurvivalItem, SurvivalRound, SurvivalSituation } from "../types/survival";

const ITEMS = resolveItems(["mirror", "duct-tape", "jelly"]);

function evaluation(axes: Partial<SurvivalEvaluation["axes"]>): SurvivalEvaluation {
  return {
    axes: { E_I: 0, S_N: 0, T_F: 0, J_P: 0, ...axes },
    reason: "와, 멋져요!",
    usedItems: [],
    source: "gemini",
  };
}

function situation(id: string): SurvivalSituation {
  return { id, map: "amazon", text: `${id} 위기!`, hints: ["힌트1", "힌트2"] };
}

function round(index: number, axes: Partial<SurvivalEvaluation["axes"]>, items: SurvivalItem[] = [ITEMS[0]]): SurvivalRound {
  return { situation: situation(`s${index}`), usedItems: items, freeText: "내가 해결했어요", evaluation: evaluation(axes) };
}

describe("상황 뽑기", () => {
  it("한 판에 3개를 겹치지 않게 뽑는다", () => {
    const picked = pickSituations("amazon", { rng: mulberry(7) });
    expect(picked).toHaveLength(SURVIVAL_ROUNDS);
    expect(new Set(picked.map((s) => s.id)).size).toBe(3);
    expect(picked.every((s) => s.map === "amazon")).toBe(true);
  });

  it("최근에 본 상황은 먼저 피한다", () => {
    const all = pickSituations("volcano", { rng: mulberry(3), count: 10 });
    const recent = all.slice(0, 10).map((s) => s.id);
    const next = pickSituations("volcano", { recentIds: recent, rng: mulberry(9) });
    for (const picked of next) expect(recent).not.toContain(picked.id);
  });

  it("최근 기록이 은행을 다 덮으면 전체에서 다시 뽑는다", () => {
    const every = pickSituations("cave", { rng: mulberry(1), count: 99 }).map((s) => s.id);
    const next = pickSituations("cave", { recentIds: every, rng: mulberry(2) });
    expect(next).toHaveLength(3);
  });

  it("같은 난수라면 같은 결과가 나온다(결정적)", () => {
    const a = pickSituations("space", { rng: mulberry(42) }).map((s) => s.id);
    const b = pickSituations("space", { rng: mulberry(42) }).map((s) => s.id);
    expect(a).toEqual(b);
  });
});

describe("세션", () => {
  it("지역과 물건 3개로 시작한다", () => {
    const session = createSurvivalSession("arctic", ["mirror", "duct-tape", "jelly"], { rng: mulberry(5) });
    expect(session.map.id).toBe("arctic");
    expect(session.items).toHaveLength(SURVIVAL_ITEM_COUNT);
    expect(session.situations).toHaveLength(3);
    expect(session.rounds).toEqual([]);
  });

  it("모르는 지역은 아마존으로, 모르는 아이템은 버린다", () => {
    const session = createSurvivalSession("atlantis", ["mirror", "ghost-item"], { rng: mulberry(5) });
    expect(session.map.id).toBe("amazon");
    expect(session.items.map((item) => item.id)).toEqual(["mirror"]);
  });
});

describe("규칙 기반 폴백", () => {
  it("키워드 방향이 MBTI 축과 맞는다", () => {
    expect(keywordAxes("친구와 함께 소리쳐서 불렀어요").E_I).toBeGreaterThan(0);
    expect(keywordAxes("혼자 조용히 숨었어요").E_I).toBeLessThan(0);
    expect(keywordAxes("상상해서 마법처럼 변신시켰어요").S_N).toBeGreaterThan(0);
    expect(keywordAxes("원래 그대로 붙여서 튼튼하게 했어요").S_N).toBeLessThan(0);
    expect(keywordAxes("친구가 다칠까 봐 걱정했어요").T_F).toBeLessThan(0);
    expect(keywordAxes("미리 계획하고 순서를 정했어요").J_P).toBeLessThan(0);
    expect(keywordAxes("일단 바로 해볼래요").J_P).toBeGreaterThan(0);
  });

  it("점수는 -3~+3 안으로 제한된다", () => {
    const axes = keywordAxes("친구 함께 같이 모여 모두 소리 외쳐 불러 도와 신호 나눠 팀 말해 물어 알려 친구 함께 같이");
    expect(axes.E_I).toBe(3);
    const solo = keywordAxes("혼자 조용 스스로 숨 기다 살금 몰래 집중 천천히 가만히 혼자 조용");
    expect(solo.E_I).toBe(-3);
  });

  it("AI가 없어도 칭찬과 쓴 물건을 돌려준다", () => {
    const result = localEvaluate({
      freeText: "손거울로 햇빛을 반사해서 악어 눈을 부시게 했어요",
      selectedItems: ITEMS,
    });
    expect(result.source).toBe("local");
    expect(result.reason).toContain("손거울");
    expect(result.usedItems).toEqual(["손거울"]);
  });

  it("톡 누른 물건이 있으면 그 물건을 칭찬에 쓴다", () => {
    const result = localEvaluate({ freeText: "그냥 해봤어요", selectedItems: ITEMS, usedItems: [ITEMS[2]] });
    expect(result.reason).toContain("딸기 젤리");
  });
});

describe("서버 응답 정리", () => {
  it("axes·scores_delta 어느 쪽이 와도 읽는다", () => {
    expect(normalizeEvaluation({ axes: { E_I: 2, S_N: -1, T_F: 3, J_P: -4 } })?.axes).toEqual({
      E_I: 2,
      S_N: -1,
      T_F: 3,
      J_P: -3,
    });
    expect(normalizeEvaluation({ scores_delta: { E_I: -3 } })?.axes).toEqual({ E_I: -3, S_N: 0, T_F: 0, J_P: 0 });
  });

  it("문자열·소수·이상한 값도 안전하게 정수로 바꾼다", () => {
    expect(normalizeAxes({ E_I: "2.6" as unknown as number, S_N: "x" as unknown as number, T_F: 9 })).toEqual({
      E_I: 3,
      S_N: 0,
      T_F: 3,
      J_P: 0,
    });
  });

  it("reason·used_items 가 없으면 빈 값으로 두고 source 는 fallback", () => {
    const evaluation = normalizeEvaluation({ axes: {} });
    expect(evaluation).not.toBeNull();
    expect(evaluation?.reason).toBe("");
    expect(evaluation?.source).toBe("fallback");
  });

  it("객체가 아니면 null", () => {
    expect(normalizeEvaluation(null)).toBeNull();
    expect(normalizeEvaluation("nope")).toBeNull();
  });
});

describe("결과 계산", () => {
  it("3라운드 점수를 축별로 합친다", () => {
    const rounds = [round(1, { E_I: 2 }), round(2, { E_I: 1, T_F: -2 }), round(3, { E_I: -1 })];
    expect(totalAxes(rounds)).toEqual({ E_I: 2, S_N: 0, T_F: -2, J_P: 0 });
  });

  it("누적 점수로 16유형 MBTI와 프로필을 만든다", () => {
    const rounds = [
      round(1, { E_I: 2, S_N: 2, T_F: 2, J_P: 2 }),
      round(2, { E_I: 1, S_N: 1, T_F: 1, J_P: 1 }),
      round(3, { E_I: 0, S_N: 0, T_F: 0, J_P: 0 }),
    ];
    const result = buildSurvivalResult(rounds);
    expect(result.mbti).toBe("ENTP");
    expect(result.profile.code).toBe("ENTP");
    expect(result.breakdown.map((axis) => axis.letter).join("")).toBe("ENTP");
    expect(result.highlights).toHaveLength(3);
  });

  it("축이 비어 있으면 기존 계산기의 기본값(INTJ)을 따른다", () => {
    const result = buildSurvivalResult([round(1, {}), round(2, {}), round(3, {})]);
    expect(result.mbti).toBe("INTJ");
  });

  it("막대는 코드 글자와 같은 쪽에서, 가장 센 축을 기준으로 뻗는다", () => {
    const breakdown = buildBreakdown({ E_I: -3, S_N: 0, T_F: 2, J_P: 0 }, {
      E_I: "I",
      S_N: "N",
      T_F: "T",
      J_P: "J",
    });
    // I 쪽 3점 = 이번 판 최대 → 막대 절반을 가득 채운다.
    expect(breakdown[0].letter).toBe("I");
    expect(breakdown[0].strength).toBe(50);
    expect(breakdown[0].plusPercent).toBe(0);
    // 아무 쪽도 움직이지 않은 축은 최소 막대(6)와 반반.
    expect(breakdown[1].strength).toBe(6);
    expect(breakdown[1].plusPercent).toBe(50);
    // T 쪽 2점은 최대의 2/3 → 33
    expect(breakdown[2].strength).toBe(33);
    expect(breakdown[2].plusPercent).toBe(83);
  });

  it("막대 길이는 항상 0~50 이고 가장 센 축이 50 이다", () => {
    const breakdown = buildBreakdown({ E_I: 2, S_N: -1, T_F: 0, J_P: 1 });
    for (const axis of breakdown) {
      expect(axis.strength).toBeGreaterThanOrEqual(6);
      expect(axis.strength).toBeLessThanOrEqual(50);
    }
    expect(breakdown[0].strength).toBe(50);
  });

  it("쓴 물건은 중복 없이 모으고 라운드 이야기를 남긴다", () => {
    const rounds = [
      round(1, { E_I: 1 }, [ITEMS[0], ITEMS[1]]),
      round(2, { E_I: 1 }, [ITEMS[0]]),
      round(3, { E_I: 1 }, [ITEMS[2]]),
    ];
    const result = buildSurvivalResult(rounds);
    expect(result.usedItems.map((item) => item.id)).toEqual(["mirror", "duct-tape", "jelly"]);
    expect(result.highlights[0].items).toHaveLength(2);
  });

  it("아이템 없이도 결과가 만들어진다", () => {
    const result = buildSurvivalResult([round(1, { E_I: 1 }, []), round(2, {}, []), round(3, {}, [])]);
    expect(result.usedItems).toEqual([]);
    expect(result.mbti.length).toBe(4);
  });
});

describe("최근 기록", () => {
  it("중복을 지우고 최근 것만 남긴다", () => {
    expect(mergeRecentIds(["a", "b"], ["b", "c", "d"])).toEqual(["a", "b", "c", "d"]);
    expect(mergeRecentIds(["a", "b", "c"], ["d"], 2)).toEqual(["c", "d"]);
  });
});

describe("아이템 풀", () => {
  it("모든 아이템에 이름이 있다", () => {
    expect(SURVIVAL_ITEMS.every((item) => item.name && item.emoji)).toBe(true);
  });
});

/** 테스트용 결정적 난수 (mulberry32) */
function mulberry(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { describe, expect, it } from "vitest";
import { SURVIVAL_ITEMS, resolveItems } from "../data/survival/items";
import { situationsForMap } from "../data/survival/situations";
import {
  SURVIVAL_ITEM_COUNT,
  SURVIVAL_ROUNDS,
  analyseSessionLocally,
  buildBreakdown,
  buildSurvivalResult,
  createSurvivalSession,
  josa,
  keywordAxes,
  mergeRecentIds,
  normalizeAnalysis,
  normalizeAxes,
  pickSituations,
  roParticle,
} from "./survival";
import type {
  SurvivalAnalysis,
  SurvivalAxes,
  SurvivalItem,
  SurvivalRound,
  SurvivalSituation,
} from "../types/survival";

const ITEMS = resolveItems(["mirror", "duct-tape", "jelly"]);

function situation(id: string): SurvivalSituation {
  return { id, map: "amazon", text: `${id} 위기!`, hints: ["힌트1", "힌트2"] };
}

function round(index: number, freeText: string, items: SurvivalItem[] = [ITEMS[0]]): SurvivalRound {
  return { situation: situation(`s${index}`), usedItems: items, freeText };
}

function analysis(axes: Partial<SurvivalAxes>): SurvivalAnalysis {
  return {
    axes: { E_I: 0, S_N: 0, T_F: 0, J_P: 0, ...axes },
    summary: "세 라운드 요약",
    axisEvidence: { E_I: "E 근거", S_N: "N 근거", T_F: "T 근거", J_P: "J 근거" },
    weaknesses: "아쉬운 점",
    improvements: "보완할 점",
    expectations: "바라는 점",
    itemReview: "물건 분석",
    source: "gemini",
  };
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

  // v3.9.9 — 지역당 50개 풀: 50개를 모두 만나기 전에는 같은 위기가 다시 나오지 않는다.
  it("50개를 다 만날 때까지 같은 위기가 다시 나오지 않는다", () => {
    const pool = situationsForMap("amazon").map((s) => s.id);
    expect(pool.length).toBeGreaterThanOrEqual(50);
    let recent: string[] = [];
    const drawn: string[] = [];
    for (let round = 0; round < 16; round += 1) {
      const picked = pickSituations("amazon", { recentIds: recent, rng: mulberry(100 + round) });
      expect(picked).toHaveLength(3);
      for (const situation of picked) {
        expect(recent, `${situation.id} 가 다시 나왔어요`).not.toContain(situation.id);
        expect(drawn).not.toContain(situation.id);
      }
      drawn.push(...picked.map((s) => s.id));
      recent = mergeRecentIds(recent, picked.map((s) => s.id));
    }
    expect(new Set(drawn).size).toBe(48);
    // 17번째 판 — 아직 안 본 2개 + 오래전에 본 1개(풀을 다 본 뒤에만 반복).
    const last = pickSituations("amazon", { recentIds: recent, rng: mulberry(7) });
    expect(last).toHaveLength(3);
    const unseen = last.filter((situation) => !recent.includes(situation.id));
    expect(unseen.length).toBeGreaterThanOrEqual(2);
    // 17판(51개)이면 50개를 모두 만납니다.
    const all = [...drawn, ...last.map((s) => s.id)];
    expect(new Set(all).size).toBe(pool.length);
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
    // '손거울'의 '울'을 우는 '울'로 잘못 읽지 않는다.
    expect(keywordAxes("손거울로 햇빛을 반사했어요").T_F).toBe(0);
  });

  it("점수는 -3~+3 안으로 제한된다", () => {
    const axes = keywordAxes("친구 함께 같이 모여 모두 소리 외쳐 불러 도와 신호 나눠 팀 말해 물어 알려 친구 함께 같이");
    expect(axes.E_I).toBe(3);
    const solo = keywordAxes("혼자 조용 스스로 숨 기다 살금 몰래 집중 천천히 가만히 혼자 조용");
    expect(solo.E_I).toBe(-3);
  });

  it("조사는 받침에 맞게 붙는다", () => {
    expect(josa("손거울", "을", "를")).toBe("손거울을");
    expect(josa("딸기 젤리", "은", "는")).toBe("딸기 젤리는");
    expect(roParticle("손거울")).toBe("손거울로");
    expect(roParticle("덕트테이프")).toBe("덕트테이프로");
  });
});

describe("세 라운드 종합 분석(규칙 폴백)", () => {
  const ROUNDS = [
    round(1, "친구랑 같이 손거울로 햇빛을 반사해서 악어 눈을 부시게 했어요."),
    round(2, "먼저 구멍을 찾아서 덕트테이프를 여러 겹 붙여 막았어요.", [ITEMS[1]]),
    round(3, "손거울에 비친 빛을 따라 천천히 걸었어요.", []),
  ];

  it("여섯 항목을 모두 채우고 세 라운드 근거를 남긴다", () => {
    const result = analyseSessionLocally(ROUNDS, ITEMS);
    expect(result.source).toBe("local");
    expect(result.summary).toContain("1라운드");
    for (const key of ["E_I", "S_N", "T_F", "J_P"] as const) {
      expect(result.axisEvidence[key].length).toBeGreaterThan(10);
    }
    expect(result.summary + result.axisEvidence.E_I).toContain("친구랑 같이");
    expect(result.weaknesses).toBeTruthy();
    expect(result.improvements).toBeTruthy();
    expect(result.expectations).toBeTruthy();
  });

  it("축 점수는 -3~+3이고 방향이 맞는다", () => {
    const result = analyseSessionLocally(ROUNDS, ITEMS);
    expect(result.axes.E_I).toBeGreaterThan(0);
    for (const value of Object.values(result.axes)) {
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThanOrEqual(3);
    }
  });

  it("물건 활용 분석은 라운드별 물건과 안 쓴 물건을 짚는다", () => {
    const result = analyseSessionLocally(ROUNDS, ITEMS);
    expect(result.itemReview).toContain("1라운드는 손거울로");
    expect(result.itemReview).toContain("2라운드는 덕트테이프로");
    // 3라운드는 톡 누르지 않았지만 글에 '손거울'이 있어 쓴 것으로 읽는다.
    expect(result.itemReview).toContain("3라운드는 손거울로");
    expect(result.itemReview).toContain("딸기 젤리는 이번에는 쓰지 않았어요");
  });

  it("억지 칭찬 표현을 쓰지 않는다", () => {
    const result = analyseSessionLocally(ROUNDS, ITEMS);
    const joined = [
      result.summary,
      ...Object.values(result.axisEvidence),
      result.weaknesses,
      result.improvements,
      result.expectations,
      result.itemReview,
    ].join(" ");
    for (const banned of ["대단해요", "최고예요", "멋져요", "기발해요", "정말"]) {
      expect(joined).not.toContain(banned);
    }
  });

  it("근거가 없는 축은 솔직하게 0점 쪽으로 둔다", () => {
    const result = analyseSessionLocally([round(1, "산으로 갔어요.", [])], ITEMS);
    expect(result.axisEvidence.J_P).toContain("뚜렷한 말이 없어서");
    expect(result.axes.J_P).toBe(0);
  });

  it("톡 누른 물건이 없고 글에도 없으면 '쓴 물건 없이'로 적는다", () => {
    const result = analyseSessionLocally([round(1, "산으로 갔어요.", [])], ITEMS);
    expect(result.itemReview).toContain("1라운드는 쓴 물건 없이");
  });
});

describe("서버 응답 정리", () => {
  const fallback = analysis({ E_I: 1 });

  it("서버 필드를 화면 모양으로 옮긴다", () => {
    const parsed = normalizeAnalysis(
      {
        axes: { E_I: 2, S_N: -1, T_F: 3, J_P: -4 },
        summary: "세 라운드 종합",
        axis_evidence: { E_I: "1라운드 근거", S_N: "2라운드 근거", T_F: "3라운드 근거", J_P: "4라운드 근거" },
        weaknesses: "놓친 점",
        improvements: "다음 방법",
        expectations: "기대점",
        item_review: "물건 활용",
        source: "gemini",
        model: "gemini:gemini-2.5-flash",
      },
      fallback,
    );
    expect(parsed.axes).toEqual({ E_I: 2, S_N: -1, T_F: 3, J_P: -3 });
    expect(parsed.axisEvidence.S_N).toBe("2라운드 근거");
    expect(parsed.weaknesses).toBe("놓친 점");
    expect(parsed.itemReview).toBe("물건 활용");
    expect(parsed.source).toBe("gemini");
    expect(parsed.model).toBe("gemini:gemini-2.5-flash");
  });

  it("빠진 항목은 폴백 문장으로 채운다", () => {
    const parsed = normalizeAnalysis({ axes: { E_I: 3 } }, fallback);
    expect(parsed.axes.E_I).toBe(3);
    expect(parsed.summary).toBe(fallback.summary);
    expect(parsed.axisEvidence.E_I).toBe(fallback.axisEvidence.E_I);
    expect(parsed.improvements).toBe(fallback.improvements);
  });

  it("객체가 아니면 폴백 그대로", () => {
    expect(normalizeAnalysis(null, fallback)).toBe(fallback);
    expect(normalizeAnalysis("nope", fallback)).toBe(fallback);
  });

  it("문자열·소수·이상한 값도 안전하게 정수로 바꾼다", () => {
    expect(normalizeAxes({ E_I: "2.6" as unknown as number, S_N: "x" as unknown as number, T_F: 9 })).toEqual({
      E_I: 3,
      S_N: 0,
      T_F: 3,
      J_P: 0,
    });
  });
});

describe("결과 계산", () => {
  it("종합 분석의 축으로 16유형 MBTI와 프로필을 만든다", () => {
    const rounds = [round(1, "친구와 함께 소리쳤어요"), round(2, "일단 해봤어요"), round(3, "상상해서 만들었어요")];
    const result = buildSurvivalResult(rounds, analysis({ E_I: 2, S_N: 2, T_F: 2, J_P: 2 }));
    expect(result.mbti).toBe("ENTP");
    expect(result.profile.code).toBe("ENTP");
    expect(result.breakdown.map((axis) => axis.letter).join("")).toBe("ENTP");
    expect(result.highlights).toHaveLength(3);
    expect(result.analysis.summary).toBe("세 라운드 요약");
  });

  it("축이 비어 있으면 기존 계산기의 기본값(INTJ)을 따른다", () => {
    const rounds = [round(1, "그냥 했어요"), round(2, "그냥 했어요"), round(3, "그냥 했어요")];
    const result = buildSurvivalResult(rounds, analysis({}));
    expect(result.mbti).toBe("INTJ");
  });

  it("막대는 코드 글자와 같은 쪽에서, 가장 센 축을 기준으로 뻗는다", () => {
    const breakdown = buildBreakdown(
      { E_I: -3, S_N: 0, T_F: 2, J_P: 0 },
      { E_I: "I", S_N: "N", T_F: "T", J_P: "J" },
    );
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
      round(1, "손거울", [ITEMS[0], ITEMS[1]]),
      round(2, "또 손거울", [ITEMS[0]]),
      round(3, "젤리", [ITEMS[2]]),
    ];
    const result = buildSurvivalResult(rounds, analysis({ E_I: 1 }));
    expect(result.usedItems.map((item) => item.id)).toEqual(["mirror", "duct-tape", "jelly"]);
    expect(result.highlights[0].items).toHaveLength(2);
  });

  it("아이템 없이도 결과가 만들어진다", () => {
    const rounds = [round(1, "a", []), round(2, "b", []), round(3, "c", [])];
    const result = buildSurvivalResult(rounds, analysis({ E_I: 1 }));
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

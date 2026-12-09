// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { DEFAULT_PALETTE, type RoomState } from "../lib/taerinRooms";

/**
 * 🏫 학교 · 📚 독서실 화면 흐름.
 *
 * 서버는 가짜 fetch 로 대신합니다. 진짜 `api.hancum.com` 은 테스트에서 부르지 않습니다.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderAt(hash: string) {
  window.history.replaceState({}, "", `/${hash}`);
  act(() => root.render(<App />));
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  } as unknown as Response;
}

function findButton(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll("button")).find((item) =>
    item.textContent?.includes(text),
  );
  if (!button) throw new Error(`버튼을 찾지 못했습니다: ${text}`);
  return button;
}

async function clickAsync(text: string) {
  await act(async () => {
    findButton(text).click();
  });
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function advanceAsync(ms: number, step = 100) {
  for (let elapsed = 0; elapsed < ms; elapsed += step) {
    await act(async () => {
      vi.advanceTimersByTime(step);
    });
    await act(async () => {
      await Promise.resolve();
    });
  }
}

/* ------------------------------------------------------------------ 학교 */
const SUBJECTS = ["국어", "수학", "영어", "상식"];

function schoolState(overrides: Partial<RoomState> = {}): RoomState {
  return {
    code: "AB2C",
    game: "school",
    status: "lobby",
    phase: "lobby",
    round: 0,
    total_rounds: 12,
    deadline_ms: null,
    server_ms: Date.now(),
    max_players: 4,
    host_id: "p1",
    players: [
      {
        id: "p1",
        nickname: "태린",
        nameplate: "5학년 3반 태린",
        grade: 5,
        class_no: 3,
        score: 0,
        ready: false,
        is_host: true,
        picked: false,
        correct: 0,
        total_ms: 0,
        answered: false,
      },
    ],
    tiles: [],
    target: null,
    palette: DEFAULT_PALETTE,
    round_winner_id: null,
    round_result: null,
    result: null,
    school: {
      period: 1,
      periods: 4,
      questions_per_period: 3,
      total_questions: 12,
      question_no: 0,
      subject: null,
      subjects: SUBJECTS,
      question: null,
      answer: null,
      explain: null,
      reveal: null,
      question_sec: 15,
      intro_sec: 3,
      reveal_sec: 3,
    },
    you: {
      id: "p1",
      is_host: true,
      score: 0,
      ready: false,
      picked: false,
      can_start: false,
      correct: 0,
      total_ms: 0,
      answered: false,
      choice: null,
    },
    ...overrides,
  };
}

function twoPlayers(): RoomState["players"] {
  return [
    ...schoolState().players,
    {
      id: "p2",
      nickname: "기남",
      nameplate: "4학년 2반 기남",
      grade: 4,
      class_no: 2,
      score: 0,
      ready: false,
      is_host: false,
      picked: false,
      correct: 0,
      total_ms: 0,
      answered: false,
    },
  ];
}

function introState(): RoomState {
  return schoolState({
    status: "playing",
    phase: "intro",
    round: 1,
    players: twoPlayers(),
    deadline_ms: Date.now() + 3000,
    school: { ...schoolState().school!, question_no: 1, subject: "국어" },
  });
}

function questionState(): RoomState {
  return schoolState({
    status: "playing",
    phase: "question",
    round: 1,
    players: twoPlayers(),
    deadline_ms: Date.now() + 15000,
    school: {
      ...schoolState().school!,
      question_no: 1,
      subject: "국어",
      question: {
        no: 1,
        period: 1,
        subject: "국어",
        prompt: "맞춤법이 바르게 된 것은?",
        choices: ["되요", "돼요", "됬어요", "됄 거예요", "돼었다"],
      },
    },
  });
}

function revealState(): RoomState {
  const base = questionState();
  return {
    ...base,
    phase: "reveal",
    deadline_ms: Date.now() + 3000,
    school: {
      ...base.school!,
      answer: 1,
      explain: "‘되어요’를 줄인 말이 ‘돼요’예요.",
      reveal: {
        question_no: 1,
        period: 1,
        answer: 1,
        explain: "‘되어요’를 줄인 말이 ‘돼요’예요.",
        results: [
          { id: "p1", nickname: "태린", nameplate: "5학년 3반 태린", answered: true, choice: 1, correct: true, ms: 2300, correct_count: 1 },
          { id: "p2", nickname: "기남", nameplate: "4학년 2반 기남", answered: true, choice: 0, correct: false, ms: 4100, correct_count: 0 },
        ],
      },
    },
    you: { ...base.you!, answered: true, choice: 1, correct: 1 },
  };
}

function finishedState(): RoomState {
  return schoolState({
    status: "finished",
    phase: "finished",
    round: 12,
    players: twoPlayers(),
    result: {
      game: "school",
      total_rounds: 12,
      total_questions: 12,
      ranking: [
        { rank: 1, id: "p1", nickname: "태린", score: 0, nameplate: "5학년 3반 태린", correct: 12, total_ms: 24000 },
        { rank: 2, id: "p2", nickname: "기남", score: 0, nameplate: "4학년 2반 기남", correct: 9, total_ms: 41000 },
      ],
    },
  });
}

describe("🏫 학교", () => {
  it("학년·반·이름으로 명찰을 미리 보고 교실을 연다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/taerin/rooms") && init?.method === "POST") {
        return jsonResponse({
          ok: true,
          code: "AB2C",
          player_id: "p1",
          token: "tok",
          state: schoolState({ players: twoPlayers() }),
        });
      }
      return jsonResponse({ ok: true, state: schoolState({ players: twoPlayers() }) });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-school");

    expect(container.textContent).toContain("학교");
    expect(container.textContent).toContain("오늘의 명찰");
    expect(container.textContent).toContain("4교시");
    // 이름을 적기 전에는 명찰이 비어 있다
    expect(container.querySelector(".school-nameplate")?.textContent).toContain("이름을 적어 주세요");

    const nameInput = container.querySelector<HTMLInputElement>(".setup-input:not(select)");
    typeInto(nameInput as HTMLInputElement, "태린");
    expect(container.querySelector(".school-nameplate")?.textContent).toContain("5학년 3반 태린");

    // 학년·반 고르기
    const grade = container.querySelector<HTMLSelectElement>(".school-field--grade select");
    const klass = container.querySelector<HTMLSelectElement>(".school-field--class select");
    expect(grade?.options).toHaveLength(6);
    expect(klass?.options).toHaveLength(15);
    act(() => {
      if (grade) {
        grade.value = "4";
        grade.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(container.querySelector(".school-nameplate")?.textContent).toContain("4학년 3반 태린");

    await clickAsync("교실 열기");

    const createCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).endsWith("/api/taerin/rooms") && (init as RequestInit)?.method === "POST",
    );
    const payload = JSON.parse(String((createCall?.[1] as RequestInit).body));
    expect(payload).toMatchObject({ game: "school", nickname: "태린", grade: 4, class_no: 3 });

    expect(container.textContent).toContain("방 코드");
    expect(container.textContent).toContain("5학년 3반 태린");
    expect(container.textContent).toContain("4학년 2반 기남");
    expect(container.textContent).toContain("시험 시작");
  });

  it("친구가 한 명뿐이면 시작할 수 없다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith("/api/taerin/rooms") && init?.method === "POST") {
          return jsonResponse({ ok: true, code: "AB2C", player_id: "p1", token: "tok", state: schoolState() });
        }
        return jsonResponse({ ok: true, state: schoolState() });
      }),
    );

    renderAt("#/taerin-school");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input:not(select)") as HTMLInputElement, "태린");
    await clickAsync("교실 열기");

    const start = findButton("친구를 기다리는 중");
    expect(start.disabled).toBe(true);
  });

  it("교시 안내 → 문제 → 정답 공개까지 이어진다", async () => {
    let started = false;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/api/taerin/rooms") && init?.method === "POST") {
        return jsonResponse({
          ok: true,
          code: "AB2C",
          player_id: "p1",
          token: "tok",
          state: schoolState({ players: twoPlayers() }),
        });
      }
      if (target.includes("/action")) {
        const body = JSON.parse(String(init?.body));
        if (body.action === "start") {
          started = true;
          return jsonResponse({ ok: true, state: introState() });
        }
        if (body.action === "answer") return jsonResponse({ ok: true, state: revealState() });
        return jsonResponse({ ok: true, state: introState() });
      }
      return jsonResponse({ ok: true, state: started ? questionState() : schoolState({ players: twoPlayers() }) });
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-school");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input:not(select)") as HTMLInputElement, "태린");
    await clickAsync("교실 열기");
    await clickAsync("시험 시작");

    // 1교시 안내
    expect(container.textContent).toContain("1교시가 시작되었습니다!");
    expect(container.textContent).toContain("국어 시간");

    // 다음 폴링에서 문제가 열린다
    await advanceAsync(1100);
    expect(container.textContent).toContain("맞춤법이 바르게 된 것은?");
    expect(container.querySelectorAll(".school-choice")).toHaveLength(5);
    expect(container.textContent).toContain("1교시");
    expect(container.textContent).toContain("1 / 12");

    await clickAsync("돼요");

    // 정답 공개 — 정답 표시·해설·사람별 결과
    expect(container.textContent).toContain("정답이에요!");
    expect(container.textContent).toContain("‘되어요’를 줄인 말이 ‘돼요’예요.");
    expect(container.querySelectorAll(".school-choice.is-answer")).toHaveLength(1);
    expect(container.textContent).toContain("5학년 3반 태린");
    expect(container.textContent).toContain("⭕");
    expect(container.textContent).toContain("❌");
  });

  it("결과 화면에 1·2·3등 명찰과 걸린 시간·맞힌 개수가 나온다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith("/api/taerin/rooms") && init?.method === "POST") {
          return jsonResponse({
            ok: true,
            code: "AB2C",
            player_id: "p1",
            token: "tok",
            state: schoolState({ players: twoPlayers() }),
          });
        }
        return jsonResponse({ ok: true, state: finishedState() });
      }),
    );

    renderAt("#/taerin-school");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input:not(select)") as HTMLInputElement, "태린");
    await clickAsync("교실 열기");
    await advanceAsync(1100);

    expect(container.textContent).toContain("오늘의 명찰");
    expect(container.textContent).toContain("1등");
    expect(container.textContent).toContain("5학년 3반 태린");
    expect(container.textContent).toContain("12개 맞힘");
    expect(container.textContent).toContain("24.0초");
    expect(container.textContent).toContain("2등");
    expect(container.textContent).toContain("9개 맞힘");
    // 동점이면 걸린 시간이 짧은 사람이 앞선다는 안내
    expect(container.textContent).toContain("걸린 시간이 짧은 사람");
  });

  it("지도에서 학교 카드를 누르면 교실 주소로 간다", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    renderAt("#/taerin");
    expect(
      container.querySelector<HTMLAnchorElement>(".taerin-card--school")?.getAttribute("href"),
    ).toBe("#/taerin-school");
    expect(
      container.querySelector<HTMLAnchorElement>(".taerin-card--study")?.getAttribute("href"),
    ).toBe("#/taerin-study");
  });
});

/* ------------------------------------------------------------------ 독서실 */
const LEVELS = [
  { level: 1, name: "Lv.1 초등", short: "초등", emoji: "🌱", points: 10, questions: 28 },
  { level: 2, name: "Lv.2 중등", short: "중등", emoji: "🌿", points: 20, questions: 29 },
  { level: 3, name: "Lv.3 고등", short: "고등", emoji: "🌳", points: 30, questions: 32 },
  { level: 4, name: "Lv.4 대학·심화", short: "대학·심화", emoji: "🚀", points: 50, questions: 34 },
];

function boardBody() {
  return {
    ok: true,
    board: [
      { rank: 1, nickname: "태린", score: 230, max_level: 4, correct_count: 10, solved_total: 30, title: "독서실의 우주 대스타" },
    ],
    total: 1,
    plates: {
      first: { plate: "독서실의 1인자", nickname: "태린", score: 230 },
      star: { plate: "독서실의 우주 대스타", nickname: "기남", solved_total: 40 },
    },
    levels: LEVELS,
  };
}

function studyQuestion(no: number, prompt = "45 + 38 = ?") {
  return {
    id: `st1-0${no}`,
    level: 1,
    level_name: "Lv.1 초등",
    subject: "수학",
    prompt,
    choices: ["73", "78", "83", "88", "93"],
    no,
    total: 10,
  };
}

function studyState(overrides: Record<string, unknown> = {}) {
  return {
    ok: true,
    session_id: "s_test",
    level: 1,
    level_name: "Lv.1 초등",
    best_level: 1,
    score: 0,
    streak: 0,
    correct_count: 0,
    index: 0,
    total: 10,
    done: false,
    question: studyQuestion(1),
    last_result: null,
    levels: LEVELS,
    ...overrides,
  };
}

describe("📚 독서실", () => {
  it("단계 사다리와 명예의 명판을 보여 주고 연습을 시작한다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/leaderboard")) return jsonResponse(boardBody());
      if (target.endsWith("/sessions") && init?.method === "POST") return jsonResponse(studyState());
      return jsonResponse(studyState());
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-study");
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("독서실");
    for (const name of ["Lv.1 초등", "Lv.2 중등", "Lv.3 고등", "Lv.4 대학·심화"]) {
      expect(container.textContent).toContain(name);
    }
    expect(container.textContent).toContain("명예의 명판");
    expect(container.textContent).toContain("독서실의 1인자");
    expect(container.textContent).toContain("독서실의 우주 대스타");
    expect(container.textContent).toContain("태린");

    typeInto(container.querySelector<HTMLInputElement>(".setup-input") as HTMLInputElement, "태린");
    await clickAsync("연습 시작");

    expect(container.textContent).toContain("45 + 38 = ?");
    expect(container.querySelectorAll(".school-choice")).toHaveLength(5);
    expect(container.querySelector(".study-level")?.textContent).toContain("Lv.1 초등");
  });

  it("정답을 고르면 점수·해설이 나오고 다음 문제로 넘어간다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/leaderboard")) return jsonResponse(boardBody());
      if (target.endsWith("/sessions") && init?.method === "POST") return jsonResponse(studyState());
      if (target.includes("/answer")) {
        return jsonResponse(
          studyState({
            score: 10,
            correct_count: 1,
            index: 1,
            streak: 1,
            question: studyQuestion(2, "12 × 12 = ?"),
            result: {
              question_id: "st1-01",
              no: 1,
              level: 1,
              choice: 2,
              answer: 2,
              correct: true,
              explain: "45 + 38 = 83이에요.",
              points: 10,
            },
          }),
        );
      }
      return jsonResponse(studyState());
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-study");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input") as HTMLInputElement, "태린");
    await clickAsync("연습 시작");
    await clickAsync("83");

    expect(container.textContent).toContain("정답! +10점");
    expect(container.textContent).toContain("45 + 38 = 83이에요.");
    expect(container.querySelector(".study-score")?.textContent).toContain("10점");
    expect(container.textContent).toContain("연속 1문제 정답");

    await clickAsync("다음 문제");
    expect(container.textContent).toContain("12 × 12 = ?");
    expect(container.textContent).not.toContain("정답! +10점");
    expect(container.textContent).toContain("2 / 10");
  });

  it("틀리면 ‘한 단계 쉽게’가 나오고 해설을 보여 준다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/leaderboard")) return jsonResponse(boardBody());
      if (target.endsWith("/sessions") && init?.method === "POST") return jsonResponse(studyState());
      if (target.includes("/level")) return jsonResponse(studyState({ level: 1 }));
      if (target.includes("/answer")) {
        return jsonResponse(
          studyState({
            index: 1,
            question: studyQuestion(2, "12 × 12 = ?"),
            result: {
              question_id: "st1-01",
              no: 1,
              level: 1,
              choice: 0,
              answer: 2,
              correct: false,
              explain: "45 + 38 = 83이에요.",
              points: 0,
            },
          }),
        );
      }
      return jsonResponse(studyState());
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-study");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input") as HTMLInputElement, "태린");
    await clickAsync("연습 시작");
    await clickAsync("73");

    expect(container.textContent).toContain("아쉬워요");
    expect(container.textContent).toContain("45 + 38 = 83이에요.");
    expect(container.textContent).toContain("한 단계 쉽게");
    expect(container.textContent).toContain("다음 문제");
  });

  it("10문항을 마치면 기록과 칭호가 결과 화면에 나온다", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const target = String(url);
      if (target.endsWith("/leaderboard")) return jsonResponse(boardBody());
      if (target.endsWith("/sessions") && init?.method === "POST") {
        return jsonResponse(studyState({ index: 9, score: 230, correct_count: 9, question: studyQuestion(10, "마지막 문제") }));
      }
      if (target.includes("/answer")) {
        return jsonResponse(
          studyState({
            index: 10,
            score: 280,
            correct_count: 10,
            best_level: 4,
            level: 4,
            level_name: "Lv.4 대학·심화",
            done: true,
            question: null,
            result: {
              question_id: "st1-10",
              no: 10,
              level: 4,
              choice: 2,
              answer: 2,
              correct: true,
              explain: "마지막 해설이에요.",
              points: 50,
            },
          }),
        );
      }
      if (target.includes("/finish")) {
        return jsonResponse({
          ok: true,
          nickname: "태린",
          score: 280,
          max_level: 4,
          solved_count: 10,
          correct_count: 10,
          title: "독서실의 우주 대스타",
          record: {
            id: 1,
            nickname: "태린",
            score: 280,
            max_level: 4,
            solved_count: 10,
            correct_count: 10,
            created_at: "2026-12-10T00:00:00+09:00",
            duplicate: false,
            rank: 1,
            total: 1,
            best_score: 280,
            best_level: 4,
            solved_total: 10,
            title: "독서실의 우주 대스타",
            is_personal_best: true,
          },
        });
      }
      return jsonResponse(studyState());
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAt("#/taerin-study");
    typeInto(container.querySelector<HTMLInputElement>(".setup-input") as HTMLInputElement, "태린");
    await clickAsync("연습 시작");
    await clickAsync("83");
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.textContent).toContain("오늘의 기록");
    expect(container.textContent).toContain("280");
    expect(container.textContent).toContain("10 / 10");
    expect(container.textContent).toContain("Lv.4 대학·심화");
    expect(container.textContent).toContain("독서실의 우주 대스타");
    expect(container.textContent).toContain("1등 / 1명");
    expect(findButton("한 번 더")).toBeTruthy();

    const finishCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/finish"));
    expect(finishCall).toBeTruthy();
    expect(JSON.parse(String((finishCall?.[1] as RequestInit).body))).toMatchObject({ nickname: "태린" });
  });
});

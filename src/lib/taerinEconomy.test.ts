import { describe, expect, it } from "vitest";
import {
  bonusHint,
  monthCalendar,
  myGameIdentity,
  type Attendance,
} from "./taerinEconomy";

/**
 * ⭐ 별 지갑 도우미 — 출석 달력과 보너스 안내.
 * 서버 응답 모양은 `taerin_economy_store.py` 의 `wallet()` 과 같습니다.
 */

function attendance(overrides: Partial<Attendance> = {}): Attendance {
  return {
    today: "2026-12-10",
    month: "2026-12",
    days: [],
    attended_today: false,
    streak: 3,
    best_streak: 5,
    reward: 1,
    streak_days: 7,
    streak_bonus: 3,
    next_bonus_in: 4,
    ...overrides,
  };
}

describe("출석 달력", () => {
  it("12월 1일은 화요일 칸에서 시작한다", () => {
    const rows = monthCalendar(attendance());
    // 2026-12-01 은 화요일 → 앞 빈 칸 2개(일·월)
    expect(rows[0][0].day).toBeNull();
    expect(rows[0][1].day).toBeNull();
    expect(rows[0][2].day).toBe(1);
    expect(rows[0].length).toBe(7);
    expect(rows.at(-1)?.length).toBe(7);
  });

  it("출석한 날과 오늘이 표시된다", () => {
    const rows = monthCalendar(attendance({ days: ["2026-12-08", "2026-12-09"] }));
    const cells = rows.flat();
    expect(cells.filter((cell) => cell.attended).map((cell) => cell.day)).toEqual([8, 9]);
    expect(cells.find((cell) => cell.today)?.day).toBe(10);
    expect(cells.find((cell) => cell.day === 11)?.future).toBe(true);
  });

  it("말일까지 채우고 남는 칸은 빈 칸으로 둔다", () => {
    const rows = monthCalendar(attendance());
    const days = rows.flat().filter((cell) => cell.day !== null);
    expect(days).toHaveLength(31);
    expect(days.at(-1)?.day).toBe(31);
  });
});

describe("보너스 안내", () => {
  it("연속 3일이면 4일 더라고 알려 준다", () => {
    expect(bonusHint(attendance({ streak: 3 }))).toContain("4일 더");
  });

  it("7일째에는 보너스를 받았다고 알려 준다", () => {
    expect(bonusHint(attendance({ streak: 7 }))).toContain("보너스 별 +3개를 받았어요");
  });
});

describe("게임 이름과 아바타 이름", () => {
  it("아바타가 없으면 별과 연결하지 않는다", () => {
    expect(myGameIdentity("태린")).toBeNull();
  });

  it("이름이 다르면 그 판은 내 별로 치지 않는다", () => {
    // node 환경에는 localStorage 가 없어 아바타 정보가 비어 있습니다.
    expect(myGameIdentity("다른이름")).toBeNull();
  });
});

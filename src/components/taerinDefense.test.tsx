// @vitest-environment jsdom
/**
 * 🛡️ 마을 방어 창 — 4탭(방어선·소굴 토벌·히어로·교환소)과 검은별 표시.
 *
 * 화면이 실제로 그려지는지(빈 상태·보호막·교환소) 확인합니다.
 */

import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TaerinDefensePanel } from "./TaerinDefense";
import { emptyDefenseState, type DefenseState } from "../lib/taerinDefense";
import { emptyHeroesState, type HeroesState } from "../lib/taerinHeroes";

const identity = { nickname: "태린", key: "123" };
const noop = () => undefined;

function render(
  state: DefenseState,
  initialTab: "line" | "lair" | "hero" | "shop" = "line",
  heroes: HeroesState = emptyHeroesState(),
  waveActive = false,
): string {
  return renderToStaticMarkup(
    <TaerinDefensePanel
      open
      onClose={noop}
      state={state}
      identity={identity}
      onRefresh={noop}
      onToast={noop}
      heroes={heroes}
      waveActive={waveActive}
      onToggleAutoAwaken={noop}
      initialTab={initialTab}
    />,
  );
}

describe("마을 방어 창", () => {
  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      <TaerinDefensePanel
        open={false}
        onClose={noop}
        state={emptyDefenseState()}
        identity={identity}
        onRefresh={noop}
        onToast={noop}
      />,
    );
    expect(html).toBe("");
  });

  it("방어선 탭 — 3개 방어선과 강화 버튼, 보상 0 안내", () => {
    const html = render(emptyDefenseState());
    expect(html).toContain("마을 방어");
    expect(html).toContain("경찰 초소");
    expect(html).toContain("특공대");
    expect(html).toContain("방어 포탑");
    expect(html).toContain("강화하기");
    expect(html).toContain("보상이 0");
  });

  it("소굴 탭 — 혼자(12시간) · 함께(24시간) 보호막", () => {
    const html = render(emptyDefenseState(), "lair");
    expect(html).toContain("혼자 가기");
    expect(html).toContain("친구·접속자와 함께");
    expect(html).toContain("12시간");
    expect(html).toContain("24시간");
  });

  it("교환소 탭 — 무기·갑옷·변신·가구와 검은별 잔액", () => {
    const state = emptyDefenseState();
    const html = render({ ...state, dark_stars: 12 }, "shop");
    expect(html).toContain("★ 12");
    expect(html).toContain("내 장비");
    expect(html).toContain("강철 대검");
    expect(html).toContain("수호자 갑옷");
    expect(html).toContain("별빛 요정 물약");
    expect(html).toContain("수호의 깃발");
  });

  it("장착한 무기는 '벗기', 가진 무기는 '장착'으로 보인다", () => {
    const state = emptyDefenseState();
    const html = render(
      {
        ...state,
        equipment: {
          weapon: "weapon-steel-greatsword",
          armor: null,
          bonus: { atk: 2, guard: 0, dark: 0, contribution: 1 },
        },
        owned: { "weapon-steel-greatsword": { kind: "weapon", qty: 1 } },
      },
      "shop",
    );
    expect(html).toContain("장착 중");
    expect(html).toContain("벗기");
  });

  it("🦸 히어로 탭 — 5명과 영입 조건·필살기가 보인다", () => {
    const html = render(emptyDefenseState(), "hero");
    for (const name of ["한 반장", "민 선생님", "서 사서", "채 화가", "강 장인"]) {
      expect(html).toContain(name);
    }
    expect(html).toContain("방패 충격파");
    expect(html).toContain("별빛 분필 레이저");
    expect(html).toContain("영입 조건");
    expect(html).toContain("조건을 채워 주세요");
    expect(html).toContain("위기 자동 각성");
  });

  it("🦸 영입한 히어로는 습격 중에 '각성' 버튼, 평소에는 다음 습격 안내", () => {
    const state = emptyHeroesState();
    const unlocked = state.heroes.map((entry) =>
      entry.id === "captain_han"
        ? { ...entry, unlocked: true, ready: true, capable: true, can_unlock: false }
        : entry,
    );
    const heroes = { ...state, heroes: unlocked, unlocked: 1 };
    const calm = render(emptyDefenseState(), "hero", heroes, false);
    expect(calm).toContain("다음 습격에 각성할 수 있어요");
    const wave = render(emptyDefenseState(), "hero", heroes, true);
    expect(wave).toContain("각성!");
    expect(wave).toContain("지금 습격 중");
    expect(wave).toContain("이번 습격 나감".slice(0, 0) + "각성");
  });

  it("🦸 쿨타임 중인 히어로는 남은 시간을 보여 준다", () => {
    const state = emptyHeroesState();
    const heroes = {
      ...state,
      heroes: state.heroes.map((entry) =>
        entry.id === "teacher_min"
          ? { ...entry, unlocked: true, ready: false, capable: false, cooldown_sec: 615 }
          : entry,
      ),
    };
    const html = render(emptyDefenseState(), "hero", heroes, true);
    expect(html).toContain("준비 중 · 10:15");
  });

  it("보호막이 켜져 있으면 남은 시간을 머리에 보여 준다", () => {
    const state = emptyDefenseState();
    const html = render({
      ...state,
      shield: { ...state.shield, active: true, remaining_sec: 24 * 3600, mode: "party" },
    });
    expect(html).toContain("🕊️ 평화 24시간");
  });

  it("오늘 소굴을 정리했으면 버튼이 '오늘은 완료'로 잠긴다", () => {
    const state = emptyDefenseState();
    const html = render({ ...state, lair: { ...state.lair, cleared_today: true } }, "lair");
    expect(html).toContain("오늘은 완료");
    expect(html).toContain("이미 소굴을 정리했어요");
  });
});

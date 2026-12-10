import { describe, expect, it } from "vitest";
import { EMOTES, EMOTE_HELP, REST_POSE, emoteById, parseEmoteCommand } from "./taerinEmotes";

/**
 * 💃 감정표현 — 슬래시 이름들, 1.5~2.5초 길이, 끝에서 기본 자세로 돌아오기
 */
describe("태린이 마을 감정표현", () => {
  it("요청한 다섯 동작이 모두 있습니다", () => {
    const ids = EMOTES.map((emote) => emote.id);
    expect(ids).toEqual(["bow", "wave", "jump", "dance", "cheer"]);
    for (const emote of EMOTES) {
      expect(emote.duration).toBeGreaterThanOrEqual(1.5);
      expect(emote.duration).toBeLessThanOrEqual(2.5);
      expect(emote.label.length).toBeGreaterThan(0);
      expect(emote.short.length).toBeGreaterThan(0);
      expect(emote.short.length).toBeLessThanOrEqual(3);
    }
  });

  it("/인사 · /안녕 · /손 · /점프 · /춤 · /만세 로 부를 수 있습니다", () => {
    expect(parseEmoteCommand("/인사")?.id).toBe("bow");
    expect(parseEmoteCommand("/안녕")?.id).toBe("bow");
    expect(parseEmoteCommand(" /안녕 ")?.id).toBe("bow");
    expect(parseEmoteCommand("/손")?.id).toBe("wave");
    expect(parseEmoteCommand("/손흔들기")?.id).toBe("wave");
    expect(parseEmoteCommand("/하이")?.id).toBe("wave");
    expect(parseEmoteCommand("/점프")?.id).toBe("jump");
    expect(parseEmoteCommand("/폴짝")?.id).toBe("jump");
    expect(parseEmoteCommand("/춤")?.id).toBe("dance");
    expect(parseEmoteCommand("/댄스")?.id).toBe("dance");
    expect(parseEmoteCommand("/만세")?.id).toBe("cheer");
    expect(parseEmoteCommand("/환호")?.id).toBe("cheer");
  });

  it("슬래시가 없거나 모르는 이름이면 null", () => {
    expect(parseEmoteCommand("안녕")).toBeNull();
    expect(parseEmoteCommand("/")).toBeNull();
    expect(parseEmoteCommand("/춤추기")).toBeNull();
  });

  it("인사는 말풍선 인사를 함께 띄웁니다", () => {
    expect(emoteById("bow")?.say).toBe("안녕하세요! 👋");
  });

  it("춤은 한 바퀴 돌고, 끝에서는 기본 자세로 돌아옵니다", () => {
    const dance = emoteById("dance");
    expect(dance).not.toBeNull();
    const start = dance!.pose(0);
    const end = dance!.pose(1);
    expect(start.spin).toBeCloseTo(0, 5);
    expect(end.spin).toBeCloseTo(Math.PI * 2, 1);
    expect(end.armRZ).toBeLessThan(2.4);
  });

  it("모든 동작은 팔·다리를 크게 벌리되 몸이 뒤집히지 않습니다", () => {
    for (const emote of EMOTES) {
      for (const t of [0.1, 0.35, 0.6, 0.9]) {
        const pose = emote.pose(t);
        expect(Math.abs(pose.bodyPitch)).toBeLessThan(0.7);
        expect(Math.abs(pose.armRZ)).toBeLessThanOrEqual(2.5);
        expect(Math.abs(pose.armLZ)).toBeLessThanOrEqual(2.5);
        // 인사처럼 살짝 몸을 낮추는 동작은 hop 이 아주 조금 음수입니다
        expect(Math.abs(pose.hop)).toBeLessThan(0.6);
      }
    }
  });

  it("점프·만세는 제자리에서 뜁니다", () => {
    for (const id of ["jump", "cheer"]) {
      expect(emoteById(id)!.pose(0.25).hop).toBeGreaterThan(0.1);
    }
    expect(REST_POSE.hop).toBe(0);
  });

  it("도움말에는 다섯 동작이 슬래시로 적힙니다", () => {
    expect(EMOTE_HELP).toContain("/인사");
    expect(EMOTE_HELP).toContain("/춤");
    expect(EMOTE_HELP).toContain("/만세");
  });
});

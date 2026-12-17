/**
 * ⚔️ 필드 양손 조작 — 오른쪽 액션 버튼의 이름·아이콘·도구 규칙 테스트.
 *
 * 2026-12-12 사용자 피드백: "몬스터 앞이면 공격, 광맥 앞이면 채굴, 나무 앞이면 채집,
 * 호수 앞이면 낚시 — 버튼에 그게 딱 떠야 한다. 빈 곳에서는 휘두르기."
 */

import { describe, expect, it } from "vitest";
import {
  ACTION_SECONDS,
  FIELD_TOOL_LABEL,
  actionCaption,
  actionIdForNodeTool,
  fieldAction,
  type ActionNear,
} from "./taerinFieldAction";
import { FALLBACK_MASTER } from "./taerinCraft";

const forest = FALLBACK_MASTER.zones.find((zone) => zone.id === "forest")!;
const mountain = FALLBACK_MASTER.zones.find((zone) => zone.id === "mountain")!;
const ruins = FALLBACK_MASTER.zones.find((zone) => zone.id === "ruins")!;

function nearOf(zone: typeof forest, kind: "node" | "monster", index = 0): ActionNear {
  const entry = kind === "node" ? zone.nodes[index] : zone.monsters[index];
  return { kind, id: entry.id, name: entry.name, emoji: entry.emoji, readyIn: 0 };
}

describe("필드 오른쪽 액션 버튼", () => {
  it("주변이 비면 ⚔️ 휘두르기 — 칼을 든 채 헛스윙", () => {
    const action = fieldAction(null, forest);
    expect(action.id).toBe("swing");
    expect(action.label).toBe("휘두르기");
    expect(action.emoji).toBe("⚔️");
    expect(action.tool).toBe("sword");
    expect(action.targetKind).toBeNull();
    expect(fieldAction(null, null).id).toBe("swing");
  });

  it("몬스터 앞이면 ⚔️ 공격 · 칼", () => {
    const action = fieldAction(nearOf(ruins, "monster", 0), ruins);
    expect(action.id).toBe("attack");
    expect(action.label).toBe("공격");
    expect(action.tool).toBe("sword");
    expect(action.tone).toBe("attack");
    expect(action.targetKind).toBe("monster");
  });

  it("광맥 앞이면 ⛏️ 채굴 · 곡괭이", () => {
    const node = mountain.nodes.find((entry) => entry.tool === "pickaxe")!;
    const action = fieldAction({ kind: "node", id: node.id, name: node.name, emoji: node.emoji, readyIn: 0 }, mountain);
    expect(action.id).toBe("mine");
    expect(action.label).toBe("채굴");
    expect(action.emoji).toBe("⛏️");
    expect(action.tool).toBe("pickaxe");
  });

  it("나무 앞이면 🪓 채집 · 도끼", () => {
    const node = forest.nodes.find((entry) => entry.tool === "axe")!;
    const action = fieldAction({ kind: "node", id: node.id, name: node.name, emoji: node.emoji, readyIn: 0 }, forest);
    expect(action.id).toBe("chop");
    expect(action.label).toBe("채집");
    expect(action.emoji).toBe("🪓");
    expect(action.tool).toBe("axe");
  });

  it("호수 앞이면 🎣 낚시 · 낚싯대", () => {
    const node = forest.nodes.find((entry) => entry.tool === "rod")!;
    const action = fieldAction({ kind: "node", id: node.id, name: node.name, emoji: node.emoji, readyIn: 0 }, forest);
    expect(action.id).toBe("fish");
    expect(action.label).toBe("낚시");
    expect(action.emoji).toBe("🎣");
    expect(action.tool).toBe("rod");
  });

  it("덤불·상자처럼 맨손 노드는 ✋ 채집", () => {
    const node = forest.nodes.find((entry) => entry.tool === "hand")!;
    const action = fieldAction({ kind: "node", id: node.id, name: node.name, emoji: node.emoji, readyIn: 0 }, forest);
    expect(action.id).toBe("gather");
    expect(action.tool).toBe("hand");
    expect(action.label).toBe("채집");
  });

  it("도구 이름은 서버와 같은 네 가지를 쓴다", () => {
    expect(FIELD_TOOL_LABEL.sword.name).toBe("칼");
    expect(FIELD_TOOL_LABEL.pickaxe.name).toBe("곡괭이");
    expect(FIELD_TOOL_LABEL.axe.name).toBe("도끼");
    expect(FIELD_TOOL_LABEL.rod.name).toBe("낚싯대");
    for (const tool of ["axe", "pickaxe", "rod", "hand"] as const) {
      expect(actionIdForNodeTool(tool)).toBe(
        { axe: "chop", pickaxe: "mine", rod: "fish", hand: "gather" }[tool],
      );
    }
  });

  // ⚔️ v3.16.1 — "뚱, 뚱, 뚱" 소리가 나던 0.5초에서 한 단계 올려 **0.34~0.55초**로 끝냅니다.
  it("동작은 0.34~0.55초 안에서 끝나고, 칼질은 0.4초로 빨라졌다", () => {
    for (const seconds of Object.values(ACTION_SECONDS)) {
      expect(seconds).toBeGreaterThanOrEqual(0.34);
      expect(seconds).toBeLessThanOrEqual(0.55);
    }
    expect(ACTION_SECONDS.attack).toBe(0.4);
    // 노드·몬스터·빈 곳 어디서든 그 값이 그대로 버튼에 실린다
    expect(fieldAction(nearOf(forest, "node", 0), forest).seconds).toBe(ACTION_SECONDS.chop);
    expect(fieldAction(null, forest).seconds).toBe(ACTION_SECONDS.swing);
  });

  it("쿨타임 중이면 버튼 설명이 '다시 N초'로 바뀐다", () => {
    const near = { ...nearOf(forest, "node", 0), readyIn: 42 };
    const action = fieldAction(near, forest);
    expect(actionCaption(action, near)).toBe("다시 42초");
    expect(actionCaption(action, { ...near, readyIn: 0 })).toContain("도끼");
    expect(actionCaption(fieldAction(null, forest), null)).toContain("휘둘러");
  });
});

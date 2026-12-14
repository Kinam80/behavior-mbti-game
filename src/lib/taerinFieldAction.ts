/**
 * ⚔️ 필드 양손 조작 — 주변 대상에 따라 **오른쪽 액션 버튼**의 이름·아이콘·도구가 바뀝니다.
 *
 * 2026-12-12 사용자 피드백(사진 `6619`):
 *  - "조이스틱이 가운데 있고 긴 카드에 버튼이 있어서 조작이 어색하다. 조이스틱은 왼쪽 아래로,
 *     오른쪽 아래에 상황별 액션 버튼(몬스터→공격, 광맥→채굴, 나무→채집, 호수→낚시)을."
 *  - "아바타가 칼을 들고 때리고, 곡괭이 내리찍고, 도끼로 찍고, 낚싯대를 쓰는 동작을."
 *
 * 이 파일은 3D(Three)를 모르는 **순수 규칙**만 담습니다 — 화면을 켜지 않고 테스트합니다.
 * 버튼의 글자·아이콘·색과 **손에 드는 도구**, 그리고 동작 길이(초)를 한 곳에서 정합니다.
 * (`taerinField3D.ts` 가 `tool` 로 손 도구를 갈아 끼우고, `TaerinField.tsx` 가 버튼을 그립니다.)
 */

import type { CraftZone, FieldNode } from "./taerinCraft";
import { SWING_SECONDS } from "./taerinSwing";

/** 아바타 오른손에 드는 3D 도구 */
export type FieldToolKind = "sword" | "pickaxe" | "axe" | "rod" | "hand";

/** 액션 버튼이 할 일 */
export type FieldActionId = "attack" | "mine" | "chop" | "fish" | "gather" | "swing";

/** 버튼 색 계열 */
export type FieldActionTone = "attack" | "mine" | "chop" | "fish" | "idle";

export interface FieldAction {
  id: FieldActionId;
  emoji: string;
  label: string;
  /** 버튼 위 작은 배지/설명 — 화면을 가리지 않게 아주 짧게 */
  hint: string;
  tool: FieldToolKind;
  tone: FieldActionTone;
  targetKind: "node" | "monster" | null;
  /** 노드일 때 그 노드의 도구(axe·pickaxe·rod·hand) */
  nodeTool: FieldNode["tool"] | null;
  /** 3D 동작 길이(초) — 0.35~0.5초 안에서 끝납니다 */
  seconds: number;
}

/**
 * 동작 길이(초) — 팔을 들어 내려치는 한 번의 길이.
 * ⚔️ v3.9.3 — 0.36~0.5초는 너무 짧아 팔이 툭툭 끊겨 보였습니다(사용자 제보).
 * 이제 **0.48~0.55초** 한 주기로 `taerinSwing.ts` 의 곡선을 그립니다(한곳에서 정합니다).
 */
export const ACTION_SECONDS: Record<FieldActionId, number> = { ...SWING_SECONDS };

/** 버튼이 받는 최소 정보(3D `NearInfo` 와 같은 모양) */
export interface ActionNear {
  kind: "node" | "monster";
  id: string;
  name: string;
  emoji: string;
  readyIn: number;
}

/** 도구 이름 — 배지에 "⛏️ 곡괭이" 처럼 씁니다 */
export const FIELD_TOOL_LABEL: Record<FieldToolKind, { emoji: string; name: string }> = {
  sword: { emoji: "⚔️", name: "칼" },
  pickaxe: { emoji: "⛏️", name: "곡괭이" },
  axe: { emoji: "🪓", name: "도끼" },
  rod: { emoji: "🎣", name: "낚싯대" },
  hand: { emoji: "✋", name: "맨손" },
};

const NODE_ACTIONS: Record<FieldNode["tool"], Pick<FieldAction, "id" | "emoji" | "label" | "tool" | "tone">> = {
  axe: { id: "chop", emoji: "🪓", label: "채집", tool: "axe", tone: "chop" },
  pickaxe: { id: "mine", emoji: "⛏️", label: "채굴", tool: "pickaxe", tone: "mine" },
  rod: { id: "fish", emoji: "🎣", label: "낚시", tool: "rod", tone: "fish" },
  hand: { id: "gather", emoji: "✋", label: "채집", tool: "hand", tone: "chop" },
};

/** 주변 대상 → 오른쪽 버튼. 대상이 없으면 **⚔️ 휘두르기**(헛스윙) */
export function fieldAction(near: ActionNear | null, zone: CraftZone | null): FieldAction {
  if (near?.kind === "monster") {
    return {
      id: "attack",
      emoji: "⚔️",
      label: "공격",
      hint: "몬스터",
      tool: "sword",
      tone: "attack",
      targetKind: "monster",
      nodeTool: null,
      seconds: ACTION_SECONDS.attack,
    };
  }
  if (near?.kind === "node") {
    const node = zone?.nodes.find((entry) => entry.id === near.id);
    const tool: FieldNode["tool"] = node?.tool ?? "hand";
    const base = NODE_ACTIONS[tool];
    return {
      ...base,
      hint: node?.name ?? near.name,
      targetKind: "node",
      nodeTool: tool,
      seconds: ACTION_SECONDS[base.id],
    };
  }
  return {
    id: "swing",
    emoji: "⚔️",
    label: "휘두르기",
    hint: "주변에 아무것도 없어요",
    tool: "sword",
    tone: "idle",
    targetKind: null,
    nodeTool: null,
    seconds: ACTION_SECONDS.swing,
  };
}

/** 노드 하나에 맞는 동작(채집 호출 뒤에도 애니메이션 이름이 필요합니다) */
export function actionIdForNodeTool(tool: FieldNode["tool"]): FieldActionId {
  return NODE_ACTIONS[tool].id;
}

/** 버튼 아래에 붙는 짧은 설명 한 줄 */
export function actionCaption(action: FieldAction, near: ActionNear | null): string {
  if (near && near.readyIn > 0) return `다시 ${near.readyIn}초`;
  if (action.targetKind === "monster") return "몬스터 · 때리기";
  if (action.targetKind === "node") return `${FIELD_TOOL_LABEL[action.tool].name} · ${action.label}`;
  return "아무 데나 휘둘러 보기";
}

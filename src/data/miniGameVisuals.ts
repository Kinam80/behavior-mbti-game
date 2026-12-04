import type { ChoiceIconId, DeepCode, SceneId } from "../types/game";
import type { MiniGameOption, MiniGameRound } from "../types/minigame";

/**
 * 성향 결단 챌린지 라운드의 그림 메타데이터.
 * 엔진/점수 계산은 그대로 두고, 화면에 그릴 장면·짧은 라벨·아이콘만 붙입니다.
 */

const ROUND_SCENES: Record<string, SceneId> = {
  "i-elevator": "meeting-number",
  "i-friend": "waiting-mail",
  "i-proposal": "proposal-desk",
  "i-party": "party-claim",
  "i-cart": "money-crossroads",
  "i-edit": "team-gap",
  "i-subway": "commute",
  "i-permission": "permission",
  "i-deadline": "proposal-desk",
  "i-late": "party-claim",
  "j-unit-price": "quiz",
  "j-discount": "quiz",
  "j-coin": "quiz",
  "j-pace": "commute",
  "j-dice": "quiz",
  "j-cards": "quiz",
  "j-split": "team-gap",
  "j-return": "quiz",
};

const CODE_ICONS: Record<DeepCode, ChoiceIconId> = {
  LG: "rule",
  UT: "bolt",
  ST: "people",
  AN: "magnifier",
};

const ROUND_ICONS: Record<string, ChoiceIconId> = {
  "j-unit-price": "calculator",
  "j-discount": "calculator",
  "j-coin": "half",
  "j-pace": "clock",
  "j-dice": "box",
  "j-cards": "table",
  "j-split": "people",
  "j-return": "calculator",
};

const SHORT_LABELS: Record<string, string> = {
  /* instinct: LG / UT / ST / AN 순서 */
  "i-elevator-lg": "근거부터 채운다",
  "i-elevator-ut": "핵심만 먼저",
  "i-elevator-st": "예상 답 준비",
  "i-elevator-an": "리스크로 공유",
  "i-friend-lg": "일정 확인",
  "i-friend-ut": "일단 나간다",
  "i-friend-st": "동선 먼저",
  "i-friend-an": "사연부터",
  "i-proposal-lg": "체크리스트",
  "i-proposal-ut": "한 장 요약",
  "i-proposal-st": "경쟁 사례",
  "i-proposal-an": "실패 대안",
  "i-party-lg": "주제 좁히기",
  "i-party-ut": "웃긴 이야기",
  "i-party-st": "질문 던지기",
  "i-party-an": "듣기만",
  "i-cart-lg": "예산 재계산",
  "i-cart-ut": "필수만 결제",
  "i-cart-st": "쿠폰 비교",
  "i-cart-an": "하루 미루기",
  "i-edit-lg": "근거 확인",
  "i-edit-ut": "더 좋으면 OK",
  "i-edit-st": "영향력 확인",
  "i-edit-an": "원본 백업",
  "i-subway-lg": "도착 계산",
  "i-subway-ut": "택시 비교",
  "i-subway-st": "장소 변경",
  "i-subway-an": "먼저 연락",
  "i-permission-lg": "권한 하나씩",
  "i-permission-ut": "필요만 허용",
  "i-permission-st": "리뷰 훑기",
  "i-permission-an": "보안 검색",
  "i-deadline-lg": "이력 합치기",
  "i-deadline-ut": "안전한 부분",
  "i-deadline-st": "결정권자 확인",
  "i-deadline-an": "사본 남기기",
  "i-late-lg": "내일 일정 기준",
  "i-late-ut": "재미있으면 더",
  "i-late-st": "분위기 보고",
  "i-late-an": "교통편 확인",

  /* judgment: A / B */
  "j-unit-price-a": "3개 8,000원",
  "j-unit-price-b": "2개 4,500원",
  "j-discount-a": "3,000원 할인",
  "j-discount-b": "20% 할인",
  "j-coin-a": "앞면이 더 높다",
  "j-coin-b": "둘 다 50%",
  "j-pace-a": "3km 14분",
  "j-pace-b": "1km 5분",
  "j-dice-a": "1/6보다 높다",
  "j-dice-b": "여전히 1/6",
  "j-cards-a": "9+8+4",
  "j-cards-b": "10+7+3",
  "j-split-a": "혼자 30분",
  "j-split-b": "둘 25분",
  "j-return-a": "50%",
  "j-return-b": "33%",
};

export function sceneForRound(round: MiniGameRound): SceneId {
  return ROUND_SCENES[round.id] ?? "quiz";
}

export function shortLabelFor(option: MiniGameOption): string {
  return SHORT_LABELS[option.id] ?? option.label;
}

export function iconForOption(round: MiniGameRound, option: MiniGameOption): ChoiceIconId {
  if (option.code) return CODE_ICONS[option.code];
  return ROUND_ICONS[round.id] ?? "check";
}

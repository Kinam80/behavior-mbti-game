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
  "j-split": "quiz",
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
  /* instinct: LG / UT / ST / AN 순서 — 6초 안에 읽히도록 짧은 행동 문장으로 */
  "i-elevator-lg": "표 다시 열어 근거 채우기",
  "i-elevator-ut": "핵심만 먼저 말하기",
  "i-elevator-st": "누가 물을지 답 준비하기",
  "i-elevator-an": "빈칸 먼저 알리기",
  "i-friend-lg": "일정 확인하고 시간 답하기",
  "i-friend-ut": "일단 나가고 나중에 정리",
  "i-friend-st": "만날 곳 먼저 정하기",
  "i-friend-an": "무슨 일인지 먼저 묻기",
  "i-proposal-lg": "요구사항부터 맞추기",
  "i-proposal-ut": "핵심 한 장으로 먼저 보내기",
  "i-proposal-st": "경쟁 사례 붙여 보여주기",
  "i-proposal-an": "대안까지 함께 붙이기",
  "i-party-lg": "주제 하나로 좁히기",
  "i-party-ut": "아까 웃긴 얘기 다시 꺼내기",
  "i-party-st": "누가 이을지 보고 질문하기",
  "i-party-an": "듣기만 하고 물러서기",
  "i-cart-lg": "예산 다시 계산해 정리",
  "i-cart-ut": "꼭 필요한 것만 결제",
  "i-cart-st": "쿠폰 비교해 총액 낮추기",
  "i-cart-an": "결제 미루고 내일 다시 보기",
  "i-edit-lg": "무엇을 왜 바꿨는지 확인",
  "i-edit-ut": "더 좋으면 그대로 가기",
  "i-edit-st": "누가 영향받는지 보기",
  "i-edit-an": "원본 남겨 되돌릴 준비",
  "i-subway-lg": "몇 분 늦는지 계산해 알리기",
  "i-subway-ut": "택시와 비교해 고르기",
  "i-subway-st": "상대 편한 곳으로 바꾸기",
  "i-subway-an": "먼저 연락해 기다릴지 묻기",
  "i-permission-lg": "약관과 권한 하나씩 확인",
  "i-permission-ut": "필요한 기능만 허용하기",
  "i-permission-st": "리뷰와 평점 먼저 보기",
  "i-permission-an": "출처와 보안 문제 검색",
  "i-deadline-lg": "바뀐 내용 규칙대로 합치기",
  "i-deadline-ut": "문제없는 부분만 먼저 저장",
  "i-deadline-st": "결정권자 확인해 맞추기",
  "i-deadline-an": "덮어쓰기 전에 사본 남기기",
  "i-late-lg": "내일 일정 보고 시간 정하기",
  "i-late-ut": "재미있으면 한 잔 더",
  "i-late-st": "분위기 보고 나갈 때 잡기",
  "i-late-an": "교통편 확인해 두고 정하기",

  /* judgment: A / B — 숫자와 조건을 그대로 */
  "j-unit-price-a": "3개 8,000원",
  "j-unit-price-b": "2개 4,500원",
  "j-discount-a": "3,000원 빼주기",
  "j-discount-b": "20% 빼주기",
  "j-coin-a": "앞면이 나올 것 같다",
  "j-coin-b": "반반 50%",
  "j-pace-a": "3km 14분",
  "j-pace-b": "1km 5분",
  "j-dice-a": "6이 나올 것 같다",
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

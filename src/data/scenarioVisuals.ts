import type { ChoiceIconId, SceneId } from "../types/game";

/**
 * 상황/선택지의 "그림 카드" 메타데이터.
 *
 * 채점 데이터(scenarios.ts)와 분리해 두어, 점수 가중치를 건드리지 않고도
 * 화면의 장면·캡션·아이콘만 빠르게 바꿀 수 있습니다.
 */

export interface ScenarioVisual {
  /** 화면에 크게 보이는 한 줄 캡션 (12~24자) */
  headline: string;
  /** 2D 장면 */
  scene: SceneId;
  /** 장면 속 인물의 짧은 한마디 */
  bubble?: string;
}

export interface ChoiceVisual {
  /** 그림 버튼에 새기는 2~5단어 */
  shortLabel: string;
  /** 그림 버튼 아이콘 */
  icon: ChoiceIconId;
}

export const SCENARIO_VISUALS: Record<string, ScenarioVisual> = {
  "lite-01": {
    headline: "새벽 1시, 서버가 멈췄다!",
    scene: "server-night",
    bubble: "로그는 아직 말이 없어요",
  },
  "lite-02": {
    headline: "3주째 연락이 없다",
    scene: "waiting-mail",
    bubble: "답장이 없어요…",
  },
  "lite-03": {
    headline: "내 아이디어를 가져갔다!",
    scene: "party-claim",
    bubble: "그거 제가 말한 건데요",
  },
  "lite-04": {
    headline: "40만 원, 둘 중 하나",
    scene: "money-crossroads",
    bubble: "둘 다는 무리예요",
  },
  "lite-05": {
    headline: "비행기 30분 전 방문자",
    scene: "office-door",
    bubble: "비행기 30분 전이에요!",
  },
  "lite-06": {
    headline: "발표 10분 전, 노트북 사망",
    scene: "dead-laptop",
    bubble: "자료가 안 열려요!",
  },
  "lite-07": {
    headline: "연봉 15% vs 리더 3번",
    scene: "job-offers",
    bubble: "연봉은 +15%래요",
  },
  "lite-08": {
    headline: "회의에서 틀린 숫자",
    scene: "meeting-number",
    bubble: "잠깐, 그 숫자…",
  },
  "deep-01": {
    headline: "화재경보! 엘리베이터로?",
    scene: "fire-alarm",
    bubble: "계단 불빛이 이상해요",
  },
  "deep-02": {
    headline: "핵심 인력 2명이 사라졌다",
    scene: "team-gap",
    bubble: "다음 주가 첫 납품!",
  },
  "deep-03": {
    headline: "동료의 창업 제안",
    scene: "startup-offer",
    bubble: "계약금 걸었어",
  },
  "deep-04": {
    headline: "지연의 원인이 나라고?",
    scene: "blame-meeting",
    bubble: "모두 나를 보고 있어",
  },
  "deep-05": {
    headline: "내가 만들지 않은 코드",
    scene: "audit-papers",
    bubble: "제출은 내일 오전!",
  },
  "deep-06": {
    headline: "자정까지, 데이터는 절반",
    scene: "midnight-deadline",
    bubble: "11시 10분이야",
  },
  "deep-07": {
    headline: "오퍼와 역제안, 같은 날",
    scene: "two-offers",
    bubble: "금요일까지 답이래",
  },
};

export const CHOICE_VISUALS: Record<string, ChoiceVisual> = {
  /* lite-01 — 새벽 서버 장애 */
  "lite-01-a": { shortLabel: "로그부터 확인", icon: "magnifier" },
  "lite-01-b": { shortLabel: "서비스 재시작", icon: "restart" },
  "lite-01-c": { shortLabel: "고객사에 먼저 알림", icon: "megaphone" },
  "lite-01-d": { shortLabel: "매뉴얼대로 진행", icon: "book" },

  /* lite-02 — 연락을 기다리는 시간 */
  "lite-02-a": { shortLabel: "진행 상황 문의", icon: "mail" },
  "lite-02-b": { shortLabel: "두 회사 비교표", icon: "table" },
  "lite-02-c": { shortLabel: "원래 계획 유지", icon: "calendar" },
  "lite-02-d": { shortLabel: "회사 먼저 조사", icon: "magnifier" },

  /* lite-03 — 아이디어 도둑 */
  "lite-03-a": { shortLabel: "그 자리에서 짚기", icon: "mic" },
  "lite-03-b": { shortLabel: "따로 불러 이야기", icon: "whisper" },
  "lite-03-c": { shortLabel: "넘기고 근거 붙이기", icon: "hand" },
  "lite-03-d": { shortLabel: "자료 공유하기", icon: "docshare" },

  /* lite-04 — 40만 원의 갈림길 */
  "lite-04-a": { shortLabel: "노트북부터 수리", icon: "wrench" },
  "lite-04-b": { shortLabel: "축의금 먼저 챙기기", icon: "heart" },
  "lite-04-c": { shortLabel: "지출 다시 계산", icon: "calculator" },
  "lite-04-d": { shortLabel: "원칙대로 배분", icon: "scale" },

  /* lite-05 — 규정과 방문자 */
  "lite-05-a": { shortLabel: "담당자 기다리게", icon: "clock" },
  "lite-05-b": { shortLabel: "내가 사인하고 입장", icon: "badge" },
  "lite-05-c": { shortLabel: "관리실에 확인", icon: "phone" },
  "lite-05-d": { shortLabel: "짐 대신 전달", icon: "box" },

  /* lite-06 — 발표 직전 노트북 */
  "lite-06-a": { shortLabel: "옛 버전으로 시작", icon: "screen" },
  "lite-06-b": { shortLabel: "노트북 직접 복구", icon: "wrench" },
  "lite-06-c": { shortLabel: "순서 뒤로 미루기", icon: "mic" },
  "lite-06-d": { shortLabel: "핵심 3가지 정리", icon: "note" },

  /* lite-07 — 이직 제안 */
  "lite-07-a": { shortLabel: "나간 사람 인터뷰", icon: "chat" },
  "lite-07-b": { shortLabel: "조건 비교표", icon: "table" },
  "lite-07-c": { shortLabel: "현 회사와 협상", icon: "handshake" },
  "lite-07-d": { shortLabel: "규정부터 확인", icon: "rule" },

  /* lite-08 — 회의의 틀린 숫자 */
  "lite-08-a": { shortLabel: "바로 손 들기", icon: "handup" },
  "lite-08-b": { shortLabel: "끝나고 따로 알리기", icon: "whisper" },
  "lite-08-c": { shortLabel: "근거 화면 띄우기", icon: "screen" },
  "lite-08-d": { shortLabel: "원본 데이터 확인", icon: "database" },

  /* deep-01 — 화재경보 */
  "deep-01-a": { shortLabel: "엘리베이터 막기", icon: "elevator" },
  "deep-01-b": { shortLabel: "비상구부터 확인", icon: "exit" },
  "deep-01-c": { shortLabel: "따라 탑승하기", icon: "people" },
  "deep-01-d": { shortLabel: "역할 나눠 맡기기", icon: "shuffle" },

  /* deep-02 — 빠진 인력 */
  "deep-02-a": { shortLabel: "범위 줄이기", icon: "scissors" },
  "deep-02-b": { shortLabel: "일정 연기 요청", icon: "calendar" },
  "deep-02-c": { shortLabel: "재분배와 외주", icon: "shuffle" },
  "deep-02-d": { shortLabel: "가용 시간 계산", icon: "calculator" },

  /* deep-03 — 창업 제안 */
  "deep-03-a": { shortLabel: "조건부터 협상", icon: "handshake" },
  "deep-03-b": { shortLabel: "자료로 검증", icon: "magnifier" },
  "deep-03-c": { shortLabel: "1년 손익 계산", icon: "calculator" },
  "deep-03-d": { shortLabel: "문서로 합의", icon: "note" },

  /* deep-04 — 지연의 책임 */
  "deep-04-a": { shortLabel: "회의록 근거", icon: "book" },
  "deep-04-b": { shortLabel: "따로 정정 요청", icon: "whisper" },
  "deep-04-c": { shortLabel: "기록 장치 마련", icon: "shield" },
  "deep-04-d": { shortLabel: "만회 방안 제안", icon: "wrench" },

  /* deep-05 — 감사 소명 */
  "deep-05-a": { shortLabel: "근거 정리 제출", icon: "note" },
  "deep-05-b": { shortLabel: "본인 확인서", icon: "badge" },
  "deep-05-c": { shortLabel: "수정안 먼저", icon: "wrench" },
  "deep-05-d": { shortLabel: "증빙 형식 확인", icon: "check" },

  /* deep-06 — 자정 마감 */
  "deep-06-a": { shortLabel: "절반 먼저 전송", icon: "half" },
  "deep-06-b": { shortLabel: "신뢰 구간 명시", icon: "signal" },
  "deep-06-c": { shortLabel: "필요한 것 확인", icon: "phone" },
  "deep-06-d": { shortLabel: "계약 조항 확인", icon: "rule" },

  /* deep-07 — 오퍼와 역제안 */
  "deep-07-a": { shortLabel: "같은 기준 비교", icon: "table" },
  "deep-07-b": { shortLabel: "권한·예산 확정", icon: "docshare" },
  "deep-07-c": { shortLabel: "더 나은 역제안", icon: "handshake" },
  "deep-07-d": { shortLabel: "인사 규정 확인", icon: "rule" },
};

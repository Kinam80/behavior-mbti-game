import type { ChoiceIconId, SceneId } from "../types/game";

/**
 * 상황/선택지의 "그림 카드" 메타데이터.
 *
 * 채점 데이터(scenarios.ts)와 분리해 두어, 점수 가중치를 건드리지 않고도
 * 화면의 장면·캡션·아이콘만 빠르게 바꿀 수 있습니다.
 *
 * 문구 원칙: 화면에서 1초 안에 읽히도록 일상 구어체로 씁니다.
 * - headline: 무슨 상황인지 + 무엇을 고르는지 (한 줄)
 * - bubble: 장면 속 인물의 짧은 한마디
 * - shortLabel: 버튼에 굵게 들어가는 행동 (2~5단어)
 * - detail: 그 행동이 무슨 뜻인지 / 무엇을 포기하는지 (한 줄)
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
  /** 그림 버튼 아래에 작게 붙는 한 줄 설명 */
  detail: string;
  /** 그림 버튼 아이콘 */
  icon: ChoiceIconId;
}

export const SCENARIO_VISUALS: Record<string, ScenarioVisual> = {
  "lite-01": {
    headline: "서버가 멈췄어요, 뭘 먼저 할까요?",
    scene: "server-night",
    bubble: "전화를 안 받아요!",
  },
  "lite-02": {
    headline: "3주째 답이 없어요. 기다릴까요?",
    scene: "waiting-mail",
    bubble: "답장이 없어요…",
  },
  "lite-03": {
    headline: "내 아이디어를 가져갔어요",
    scene: "party-claim",
    bubble: "박수까지 받고 있어요",
  },
  "lite-04": {
    headline: "40만 원, 하나만 골라야 해요",
    scene: "money-crossroads",
    bubble: "둘 다는 무리예요",
  },
  "lite-05": {
    headline: "비행기 30분 전인데 출입이 안 돼요",
    scene: "office-door",
    bubble: "비행기가 30분 뒤예요!",
  },
  "lite-06": {
    headline: "발표 10분 전, 노트북이 안 켜져요",
    scene: "dead-laptop",
    bubble: "자료가 안 열려요!",
  },
  "lite-07": {
    headline: "이직할까요? 월급은 오르는데",
    scene: "job-offers",
    bubble: "월급이 15% 올라요",
  },
  "lite-08": {
    headline: "회의에서 동료가 숫자를 잘못 말했어요",
    scene: "meeting-number",
    bubble: "잠깐, 그 숫자…",
  },
  "deep-01": {
    headline: "화재경보! 엘리베이터로 가도 될까요?",
    scene: "fire-alarm",
    bubble: "계단 쪽 불빛이 이상해요",
  },
  "deep-02": {
    headline: "일 잘하던 2명이 그만뒀어요",
    scene: "team-gap",
    bubble: "다음 주에 처음 넘겨요!",
  },
  "deep-03": {
    headline: "동료가 같이 창업하자고 해요",
    scene: "startup-offer",
    bubble: "사무실 계약금 걸었대요",
  },
  "deep-04": {
    headline: "상사가 지연 원인을 내 탓이라고 해요",
    scene: "blame-meeting",
    bubble: "모두 나를 보고 있어요",
  },
  "deep-05": {
    headline: "내가 만든 게 아닌데 내일 해명하래요",
    scene: "audit-papers",
    bubble: "내 이름으로 올라갔대요",
  },
  "deep-06": {
    headline: "자정까지인데 자료가 절반만 됐어요",
    scene: "midnight-deadline",
    bubble: "11시 10분이에요",
  },
  "deep-07": {
    headline: "새 회사 갈까? 지금 회사 남을까?",
    scene: "two-offers",
    bubble: "금요일까지 답이래요",
  },
};

export const CHOICE_VISUALS: Record<string, ChoiceVisual> = {
  /* lite-01 — 새벽 서버 장애 */
  "lite-01-a": { shortLabel: "원인부터 찾기", detail: "기록을 열어 어디서 멈췄는지 봐요", icon: "magnifier" },
  "lite-01-b": { shortLabel: "일단 다시 켜기", detail: "서비스부터 살려서 불편을 줄여요", icon: "restart" },
  "lite-01-c": { shortLabel: "고객사에 먼저 알리기", detail: "얼마나 걸릴지 미리 알려요", icon: "megaphone" },
  "lite-01-d": { shortLabel: "매뉴얼대로 하기", detail: "정해진 순서대로 도움을 불러요", icon: "book" },

  /* lite-02 — 연락을 기다리는 시간 */
  "lite-02-a": { shortLabel: "먼저 물어보기", detail: "메일로 진행 상황을 물어봐요", icon: "mail" },
  "lite-02-b": { shortLabel: "면접 잡고 비교하기", detail: "두 회사를 조건표로 놓고 봐요", icon: "table" },
  "lite-02-c": { shortLabel: "하던 일 계속하기", detail: "연락 올 때까지 계획대로 가요", icon: "calendar" },
  "lite-02-d": { shortLabel: "그 회사 먼저 알아보기", detail: "요즘 소식과 분위기를 찾아봐요", icon: "magnifier" },

  /* lite-03 — 아이디어 도둑 */
  "lite-03-a": { shortLabel: "그 자리에서 말하기", detail: "아까 내가 먼저 말했다고 알려요", icon: "mic" },
  "lite-03-b": { shortLabel: "따로 불러서 말하기", detail: "자리는 안 깨고 나중에 조용히요", icon: "whisper" },
  "lite-03-c": { shortLabel: "그냥 넘기기", detail: "다음부터 내 말에 자료를 붙여요", icon: "hand" },
  "lite-03-d": { shortLabel: "자료 공유하기", detail: "끝나고 원래 자료를 채팅방에 올려요", icon: "docshare" },

  /* lite-04 — 40만 원의 갈림길 */
  "lite-04-a": { shortLabel: "노트북부터 고치기", detail: "일이 막히면 손해가 더 커요", icon: "wrench" },
  "lite-04-b": { shortLabel: "축의금 먼저 내기", detail: "수리는 다음 달로 미뤄요", icon: "heart" },
  "lite-04-c": { shortLabel: "지출 다시 계산하기", detail: "둘 다 할 방법이 있는지 찾아봐요", icon: "calculator" },
  "lite-04-d": { shortLabel: "내 규칙대로 나누기", detail: "미리 정해 둔 기준대로 나눠요", icon: "scale" },

  /* lite-05 — 규정과 방문자 */
  "lite-05-a": { shortLabel: "담당자 올 때까지 기다리기", detail: "규정대로 하고 늦어지면 양해를 구해요", icon: "clock" },
  "lite-05-b": { shortLabel: "내가 사인하고 들이기", detail: "책임은 내가 지고 바로 들여보내요", icon: "badge" },
  "lite-05-c": { shortLabel: "관리실에 물어보기", detail: "예외가 되는지 먼저 확인해요", icon: "phone" },
  "lite-05-d": { shortLabel: "짐만 대신 받기", detail: "들여보내지 않고 짐을 받아 전해요", icon: "box" },

  /* lite-06 — 발표 직전 노트북 */
  "lite-06-a": { shortLabel: "옛 자료로 시작하기", detail: "한 달 전 자료로 일단 발표해요", icon: "screen" },
  "lite-06-b": { shortLabel: "노트북 직접 고치기", detail: "원인을 찾으며 복구를 시도해요", icon: "wrench" },
  "lite-06-c": { shortLabel: "발표 순서 미루기", detail: "진행자에게 말해 시간을 벌어요", icon: "mic" },
  "lite-06-d": { shortLabel: "말할 내용 정리하기", detail: "자료 없이 핵심 3가지를 적어요", icon: "note" },

  /* lite-07 — 이직 제안 */
  "lite-07-a": { shortLabel: "나간 사람에게 묻기", detail: "그 팀에서 나온 사람 얘기를 들어요", icon: "chat" },
  "lite-07-b": { shortLabel: "조건표로 비교하기", detail: "월급, 복지, 근무 시간을 나란히 봐요", icon: "table" },
  "lite-07-c": { shortLabel: "지금 회사와 협상하기", detail: "이직할 생각을 알리고 다시 물어요", icon: "handshake" },
  "lite-07-d": { shortLabel: "회사 규정 확인하기", detail: "월급 인상 규정대로 정식 요청해요", icon: "rule" },

  /* lite-08 — 회의의 틀린 숫자 */
  "lite-08-a": { shortLabel: "바로 손 들어 말하기", detail: "회의를 멈추고 정확한 숫자를 말해요", icon: "handup" },
  "lite-08-b": { shortLabel: "끝나고 따로 알리기", detail: "동료에게 먼저 말하고 같이 고쳐요", icon: "whisper" },
  "lite-08-c": { shortLabel: "화면만 띄우기", detail: "말없이 맞는 자료를 보여줘요", icon: "screen" },
  "lite-08-d": { shortLabel: "원본 자료 확인하기", detail: "계획이 정해지기 전에 원본을 봐요", icon: "database" },

  /* deep-01 — 화재경보 */
  "deep-01-a": { shortLabel: "엘리베이터 막고 계단으로", detail: "사람들을 계단으로 돌려요", icon: "elevator" },
  "deep-01-b": { shortLabel: "비상구부터 확인하기", detail: "빠져나갈 길과 연기 방향을 봐요", icon: "exit" },
  "deep-01-c": { shortLabel: "사람들 따라 타기", detail: "빨리 빠져나가는 걸 먼저 해요", icon: "people" },
  "deep-01-d": { shortLabel: "역할 나눠 맡기기", detail: "사람 수를 세고 신고와 안내를 나눠요", icon: "shuffle" },

  /* deep-02 — 빠진 인력 */
  "deep-02-a": { shortLabel: "핵심만 남기기", detail: "되는 기능만 골라 먼저 넘겨요", icon: "scissors" },
  "deep-02-b": { shortLabel: "일정 늦춰 달라기", detail: "근거 자료를 붙여 정식으로 요청해요", icon: "calendar" },
  "deep-02-c": { shortLabel: "일 다시 나누기", detail: "남는 일은 다른 곳에 맡겨요", icon: "shuffle" },
  "deep-02-d": { shortLabel: "남은 시간 계산하기", detail: "3명이 실제로 일할 시간을 재요", icon: "calculator" },

  /* deep-03 — 창업 제안 */
  "deep-03-a": { shortLabel: "작게 시작하자고 하기", detail: "기간, 역할, 몫을 먼저 정해요", icon: "handshake" },
  "deep-03-b": { shortLabel: "자료로 확인하기", detail: "시장 자료와 그 사람이 해온 일을 봐요", icon: "magnifier" },
  "deep-03-c": { shortLabel: "1년 생활비 계산하기", detail: "버틸 수 있는지 돈부터 계산해요", icon: "calculator" },
  "deep-03-d": { shortLabel: "역할을 문서로 정하기", detail: "말 대신 글로 써서 합의해요", icon: "note" },

  /* deep-04 — 지연의 책임 */
  "deep-04-a": { shortLabel: "회의록 보여주며 말하기", detail: "그 자리에서 기록을 근거로 설명해요", icon: "book" },
  "deep-04-b": { shortLabel: "끝나고 따로 말하기", detail: "상사에게 따로 가서 정정을 부탁해요", icon: "whisper" },
  "deep-04-c": { shortLabel: "넘기고 대비하기", detail: "앞으로 승인 기록을 꼭 남겨요", icon: "shield" },
  "deep-04-d": { shortLabel: "일단 살리는 방법 말하기", detail: "누가 잘못했는지보다 일을 살려요", icon: "wrench" },

  /* deep-05 — 감사 소명 */
  "deep-05-a": { shortLabel: "내용 정리해 내기", detail: "내일 아침까지 사실과 자료를 내요", icon: "note" },
  "deep-05-b": { shortLabel: "본인 확인서 받기", detail: "그 사람에게 확인서를 받아요", icon: "badge" },
  "deep-05-c": { shortLabel: "고친 것부터 내기", detail: "내 일이 아니어도 먼저 고쳐 넘겨요", icon: "wrench" },
  "deep-05-d": { shortLabel: "담당자에게 형식 묻기", detail: "어떤 서류가 필요한지 먼저 물어요", icon: "check" },

  /* deep-06 — 자정 마감 */
  "deep-06-a": { shortLabel: "절반 먼저 보내기", detail: "확실한 것만 보내고 나머지는 나중에요", icon: "half" },
  "deep-06-b": { shortLabel: "틀릴 부분 밝히기", detail: "어디까지 맞는지 적어서 보내요", icon: "signal" },
  "deep-06-c": { shortLabel: "먼저 전화해 묻기", detail: "오늘 꼭 필요한 게 뭔지 물어봐요", icon: "phone" },
  "deep-06-d": { shortLabel: "계약서 확인하기", detail: "늦었을 때 조항을 먼저 봐요", icon: "rule" },

  /* deep-07 — 새 회사와 지금 회사 */
  "deep-07-a": { shortLabel: "같은 기준으로 비교하기", detail: "돈, 성장, 안정으로 나란히 놓아요", icon: "table" },
  "deep-07-b": { shortLabel: "권한과 예산 확정받기", detail: "좋은 말 대신 문서로 확인해요", icon: "docshare" },
  "deep-07-c": { shortLabel: "더 좋은 조건 제안하기", detail: "남는 조건으로 더 달라고 말해요", icon: "handshake" },
  "deep-07-d": { shortLabel: "인사 규정 확인하기", detail: "그 제안이 실제로 되는지 봐요", icon: "rule" },
};

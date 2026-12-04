import type { ChoiceOption, ScenarioNode } from "../types/game";
import { CHOICE_VISUALS, SCENARIO_VISUALS } from "./scenarioVisuals";

/**
 * 채점 원본 데이터. 화면용 캡션·장면·아이콘은 scenarioVisuals.ts에서 붙입니다.
 * (점수 가중치를 건드리지 않고 그림만 교체할 수 있게 분리했습니다.)
 */
type RawChoice = Omit<ChoiceOption, "shortLabel" | "icon">;
type RawScenario = Omit<ScenarioNode, "headline" | "scene" | "bubble" | "choices"> & {
  choices: RawChoice[];
};

function decorate(raw: RawScenario): ScenarioNode {
  const visual = SCENARIO_VISUALS[raw.id];
  if (!visual) throw new Error(`상황 장면 메타데이터가 없습니다: ${raw.id}`);

  return {
    ...raw,
    ...visual,
    choices: raw.choices.map((choice) => {
      const choiceVisual = CHOICE_VISUALS[choice.id];
      if (!choiceVisual) throw new Error(`선택지 그림 메타데이터가 없습니다: ${choice.id}`);
      return { ...choice, ...choiceVisual };
    }),
  };
}

/**
 * 상황 시나리오 데이터.
 * - lite 8개: MBTI 중심 (1~2분)
 * - deep 7개: 심층 코드(LG/UT/ST/AN) 정밀 산출 (라이트에 이어 총 15상황, 3~4분)
 *
 * 선택지마다 MBTI 축 가중치(mbtiDelta)와 심층 코드 가중치(deepDelta)를 함께 쌓습니다.
 * deepDelta의 주 코드는 3, 보조 코드는 1~2로 두어 "그 선택의 결"이 한 눈에 드러나게 했습니다.
 */

const LITE_RAW: RawScenario[] = [
  {
    id: "lite-01",
    mode: "lite",
    category: "crisis",
    prompt:
      "새벽 1시, 재택 중인데 회사 서비스가 멈췄다는 알림이 연달아 옵니다.\n서버 담당자는 전화를 받지 않고, 고객사 단톡방에는 항의가 쌓이는 중입니다.",
    clue: "로그는 아직 아무 말도 하지 않습니다.",
    choices: [
      {
        id: "lite-01-a",
        label: "일단 로그부터 직접 열어 원인 구간을 좁힌다",
        microFeedback: "확인 없이 손대지 않았습니다.",
        mbtiDelta: { I: 1, T: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "추측으로 조치하기 전에 남아 있는 기록부터 확인하는 쪽을 택했습니다.",
        resourceDelta: { energy: -8, trust: 2 },
      },
      {
        id: "lite-01-b",
        label: "일단 서비스를 재시작해 고객사부터 안심시킨다",
        microFeedback: "먼저 불을 끄고 봤습니다.",
        mbtiDelta: { S: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "원인 규명보다 지금 불편한 사람을 먼저 구하는 쪽을 택했습니다.",
        resourceDelta: { energy: -5, trust: 6 },
      },
      {
        id: "lite-01-c",
        label: "고객사에 상황과 복구 예상 시간을 먼저 알린다",
        microFeedback: "말부터 맞췄습니다.",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 처리하기 전에 이해관계자와 기대치를 먼저 맞췄습니다.",
        resourceDelta: { energy: -3, trust: 8 },
      },
      {
        id: "lite-01-d",
        label: "당직 매뉴얼의 에스컬레이션 절차를 그대로 밟는다",
        microFeedback: "매뉴얼대로 움직였습니다.",
        mbtiDelta: { N: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "당황한 순간에도 정해진 절차를 기준으로 삼아 순서를 지켰습니다.",
        resourceDelta: { energy: -2, trust: 4 },
      },
    ],
  },
  {
    id: "lite-02",
    mode: "lite",
    category: "uncertainty",
    prompt:
      "지원한 회사에서 3주째 연락이 없습니다.\n그 사이 다른 회사에서 최종 면접 제안이 왔고, 면접일은 다음 주 화요일입니다.",
    clue: "기다리는 동안에도 시간은 계속 흐릅니다.",
    choices: [
      {
        id: "lite-02-a",
        label: "기다리는 회사에 진행 상황을 문의하는 메일을 보낸다",
        microFeedback: "먼저 물어봤습니다.",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "돌아오지 않는 답을 기다리기보다 먼저 움직여 판을 열었습니다.",
        resourceDelta: { energy: -2, trust: 2 },
      },
      {
        id: "lite-02-b",
        label: "최종 면접을 확정하고 두 회사를 조건표로 비교해 둔다",
        microFeedback: "선택지를 열어뒀습니다.",
        mbtiDelta: { T: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "하나로 좁히지 않고 실제 조건으로 비교할 수 있게 준비했습니다.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "lite-02-c",
        label: "연락이 올 때까지 하던 일과 계획을 그대로 지킨다",
        microFeedback: "흔들리지 않고 갔습니다.",
        mbtiDelta: { S: 1, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "확정되지 않은 일에 계획을 흔들지 않고 원래 순서를 지켰습니다.",
        resourceDelta: { energy: 1, trust: 1 },
      },
      {
        id: "lite-02-d",
        label: "그 회사의 최근 소식과 조직 상황을 먼저 조사한다",
        microFeedback: "근거부터 모았습니다.",
        mbtiDelta: { I: 2, N: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "감으로 기대하지 않고 확인 가능한 자료를 먼저 모았습니다.",
        resourceDelta: { energy: -4, trust: 0 },
      },
    ],
  },
  {
    id: "lite-03",
    mode: "lite",
    category: "social",
    prompt:
      "모임에서 만난 사람이 방금 내가 꺼낸 아이디어를 자기 생각처럼 다시 말하고 있습니다.\n주변은 박수를 보내고, 그 사람은 나를 보지 않습니다.",
    clue: "지금 아무 말도 하지 않으면 그 이야기는 그 사람 것이 됩니다.",
    choices: [
      {
        id: "lite-03-a",
        label: "웃으면서 \"그거 아까 제가 말한 건데요\" 하고 짚는다",
        microFeedback: "그 자리에서 짚었습니다.",
        mbtiDelta: { E: 2, T: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "분위기가 불편해져도 사실관계를 그 자리에서 바로 세웠습니다.",
        resourceDelta: { energy: -3, trust: 1 },
      },
      {
        id: "lite-03-b",
        label: "나중에 따로 불러 조용히 이야기한다",
        microFeedback: "자리는 깨지 않았습니다.",
        mbtiDelta: { I: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "그 자리의 판을 깨지 않으면서 결과는 바로잡는 순서를 골랐습니다.",
        resourceDelta: { energy: -2, trust: 5 },
      },
      {
        id: "lite-03-c",
        label: "그냥 넘기고 다음부터 내 말에 근거를 붙인다",
        microFeedback: "감정 소모를 줄였습니다.",
        mbtiDelta: { S: 1, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "지금의 손해를 감수하고 더 큰 마찰을 피하는 쪽을 계산했습니다.",
        resourceDelta: { energy: 2, trust: 2 },
      },
      {
        id: "lite-03-d",
        label: "모임이 끝난 뒤 채팅방에 원래 자료를 공유한다",
        microFeedback: "기록으로 남겼습니다.",
        mbtiDelta: { N: 1, J: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "말다툼 대신 확인 가능한 기록으로 내 몫을 남겼습니다.",
        resourceDelta: { energy: -2, trust: 3 },
      },
    ],
  },
  {
    id: "lite-04",
    mode: "lite",
    category: "resource",
    prompt:
      "카드값과 고정 지출을 정리해 보니 이번 달에 쓸 수 있는 돈은 40만 원입니다.\n노트북 수리가 25만 원, 가장 친한 친구 결혼식 축의금도 같은 주입니다.",
    clue: "둘 다 미룰 수는 없는데, 하나만 고를 수 있습니다.",
    choices: [
      {
        id: "lite-04-a",
        label: "노트북부터 고친다. 일이 막히면 손실이 더 크다",
        microFeedback: "버는 일을 먼저 지켰습니다.",
        mbtiDelta: { S: 2, T: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "당장의 손실을 줄이는 쪽에 돈을 먼저 썼습니다.",
        resourceDelta: { energy: -4, trust: 0 },
      },
      {
        id: "lite-04-b",
        label: "축의금을 챙기고 수리는 다음 달로 미룬다",
        microFeedback: "사람을 먼저 챙겼습니다.",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "계산보다 다음에 함께할 관계를 남기는 쪽을 골랐습니다.",
        resourceDelta: { energy: -1, trust: 6 },
      },
      {
        id: "lite-04-c",
        label: "지출을 다시 뜯어보고 둘 다 가능한 조합을 찾는다",
        microFeedback: "숫자를 다시 봤습니다.",
        mbtiDelta: { N: 2, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "포기하기 전에 실제 지출 구조를 다시 계산해 여지를 찾았습니다.",
        resourceDelta: { energy: -5, trust: 1 },
      },
      {
        id: "lite-04-d",
        label: "정해 둔 생활 원칙(경조사·고정비 규칙)대로 배분한다",
        microFeedback: "원칙대로 나눴습니다.",
        mbtiDelta: { I: 2, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "그때그때 기분이 아니라 미리 정한 기준으로 나눴습니다.",
        resourceDelta: { energy: -2, trust: 2 },
      },
    ],
  },
  {
    id: "lite-05",
    mode: "lite",
    category: "rule",
    prompt:
      "출입 규정상 외부인은 직원 동반 없이 사무실에 들어올 수 없습니다.\n마침 담당자는 자리에 없고, 눈앞의 방문자는 30분 뒤 비행기라고 합니다.",
    clue: "규정을 지키면 그 사람의 일정이 무너집니다.",
    choices: [
      {
        id: "lite-05-a",
        label: "규정대로 담당자를 찾을 때까지 기다리게 한다",
        microFeedback: "선을 지켰습니다.",
        mbtiDelta: { S: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "급한 상황에서도 정해진 절차를 먼저 지켰습니다.",
        resourceDelta: { energy: -1, trust: 3 },
      },
      {
        id: "lite-05-b",
        label: "내가 동반자로 사인하고 들여보낸다",
        microFeedback: "책임지고 처리했습니다.",
        mbtiDelta: { E: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "규정보다 지금 눈앞의 일이 풀리도록 빠르게 처리했습니다.",
        resourceDelta: { energy: -2, trust: 5 },
      },
      {
        id: "lite-05-c",
        label: "관리실에 전화해 예외 처리 가능한지 먼저 확인한다",
        microFeedback: "가능한 길을 확인했습니다.",
        mbtiDelta: { I: 1, T: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "예외를 만들기 전에 실제로 허용되는 범위를 확인했습니다.",
        resourceDelta: { energy: -3, trust: 4 },
      },
      {
        id: "lite-05-d",
        label: "방문자에게 짐을 맡아 대신 전달하는 우회안을 제안한다",
        microFeedback: "다른 길을 냈습니다.",
        mbtiDelta: { N: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "정면으로 부딪히지 않고 목적을 이루는 다른 경로를 찾았습니다.",
        resourceDelta: { energy: -1, trust: 6 },
      },
    ],
  },
  {
    id: "lite-06",
    mode: "lite",
    category: "crisis",
    prompt:
      "고객 앞에서 발표할 10분 전, 노트북이 켜지지 않습니다.\n자료는 그 안에만 있고, 클라우드에는 한 달 전 버전이 남아 있습니다.",
    clue: "회의실 문은 5분 뒤에 열립니다.",
    choices: [
      {
        id: "lite-06-a",
        label: "옛 버전으로 열어 발표를 시작할 준비를 한다",
        microFeedback: "일단 시작하게 만들었습니다.",
        mbtiDelta: { S: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "완벽한 자료보다 지금 시작할 수 있는 상태를 먼저 만들었습니다.",
        resourceDelta: { energy: -4, trust: 1 },
      },
      {
        id: "lite-06-b",
        label: "노트북을 뜯어보며 복구를 시도한다",
        microFeedback: "직접 붙들고 씨름했습니다.",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "남에게 넘기기 전에 원인을 직접 확인해 복구를 시도했습니다.",
        resourceDelta: { energy: -8, trust: -1 },
      },
      {
        id: "lite-06-c",
        label: "진행자에게 상황을 알리고 순서를 뒤로 미뤄달라고 한다",
        microFeedback: "시간을 벌었습니다.",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 버티기보다 자리 전체의 순서를 조정해 시간을 확보했습니다.",
        resourceDelta: { energy: -2, trust: 4 },
      },
      {
        id: "lite-06-d",
        label: "자료 없이도 말할 수 있게 핵심 3가지를 종이에 정리한다",
        microFeedback: "말로 갈 준비를 했습니다.",
        mbtiDelta: { N: 2, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "도구가 없어도 흔들리지 않게 내용의 뼈대를 먼저 세웠습니다.",
        resourceDelta: { energy: -3, trust: 5 },
      },
    ],
  },
  {
    id: "lite-07",
    mode: "lite",
    category: "uncertainty",
    prompt:
      "헤드헌터가 제안한 자리는 연봉이 15% 오르지만, 그 팀은 최근 1년 사이에 리더가 세 번 바뀌었습니다.\n면접은 잘 끝났고, 답은 금요일까지입니다.",
    clue: "돈은 확실하고, 사람은 아직 확실하지 않습니다.",
    choices: [
      {
        id: "lite-07-a",
        label: "그 팀에서 최근에 나간 사람을 찾아 이야기를 들어본다",
        microFeedback: "안을 들여다봤습니다.",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "공개된 정보보다 실제로 그 자리에 있던 사람의 말로 검증했습니다.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "lite-07-b",
        label: "연봉·복지·근무 조건을 표로 정리해 지금 회사와 비교한다",
        microFeedback: "숫자로 놓고 봤습니다.",
        mbtiDelta: { S: 1, T: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "느낌보다 실제 조건을 나란히 놓고 손익을 계산했습니다.",
        resourceDelta: { energy: -3, trust: 1 },
      },
      {
        id: "lite-07-c",
        label: "지금 회사에 이직 의사를 밝혀 조건 협상을 시작한다",
        microFeedback: "카드를 다시 냈습니다.",
        mbtiDelta: { N: 1, P: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "주어진 선택지 중에 고르지 않고 조건 자체를 협상의 판으로 올렸습니다.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "lite-07-d",
        label: "회사의 연봉·승진 규정을 확인해 정식으로 요청한다",
        microFeedback: "절차를 밟았습니다.",
        mbtiDelta: { I: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "감정적 통보가 아니라 정해진 절차와 기준으로 요구했습니다.",
        resourceDelta: { energy: -2, trust: 3 },
      },
    ],
  },
  {
    id: "lite-08",
    mode: "lite",
    category: "social",
    prompt:
      "회의에서 친한 동료가 숫자 하나를 잘못 말했습니다.\n그 숫자 때문에 다음 분기 계획이 정해지려 하고, 동료는 아직 눈치채지 못했습니다.",
    clue: "지금 손을 들면 회의는 멈추고, 동료의 표정이 굳습니다.",
    choices: [
      {
        id: "lite-08-a",
        label: "바로 손을 들어 정확한 숫자를 말한다",
        microFeedback: "정확하게 짚었습니다.",
        mbtiDelta: { E: 1, T: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "관계가 불편해져도 틀린 기준으로 결정되는 것을 막았습니다.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "lite-08-b",
        label: "회의가 끝난 뒤 동료에게 먼저 알리고 함께 정정한다",
        microFeedback: "순서를 지켰습니다.",
        mbtiDelta: { I: 2, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "동료의 얼굴을 지키면서도 결과는 바로잡는 순서를 골랐습니다.",
        resourceDelta: { energy: -2, trust: 6 },
      },
      {
        id: "lite-08-c",
        label: "회의 흐름을 끊지 않고 근거 화면만 띄운다",
        microFeedback: "조용히 알렸습니다.",
        mbtiDelta: { N: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "분위기를 깨지 않으면서 사실이 드러나게 하는 쪽을 택했습니다.",
        resourceDelta: { energy: -1, trust: 4 },
      },
      {
        id: "lite-08-d",
        label: "계획이 확정되기 전에 원본 데이터를 다시 확인해 둔다",
        microFeedback: "원본을 봤습니다.",
        mbtiDelta: { S: 1, J: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "말로 된 숫자보다 원본 기록을 기준으로 삼았습니다.",
        resourceDelta: { energy: -4, trust: 1 },
      },
    ],
  },
];

const DEEP_RAW: RawScenario[] = [
  {
    id: "deep-01",
    mode: "deep",
    category: "crisis",
    prompt:
      "야근 중인 8층 사무실에 화재경보가 울립니다.\n복도는 아직 깨끗하지만, 사람들이 엘리베이터 쪽으로 몰리고 있습니다.",
    clue: "계단 쪽 불빛이 평소와 다릅니다.",
    choices: [
      {
        id: "deep-01-a",
        label: "엘리베이터를 막고 계단으로 안내한다",
        microFeedback: "사람들을 돌렸습니다.",
        mbtiDelta: { E: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "익숙한 행동이 위험하다고 판단되면 기준을 세워 막았습니다.",
        resourceDelta: { energy: -6, trust: 5 },
      },
      {
        id: "deep-01-b",
        label: "비상구 위치와 연기 방향을 먼저 확인하고 움직인다",
        microFeedback: "먼저 확인했습니다.",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "뛰어들기 전에 빠져나갈 길과 위험 방향부터 확인했습니다.",
        resourceDelta: { energy: -5, trust: 2 },
      },
      {
        id: "deep-01-c",
        label: "일단 사람들을 따라 엘리베이터에 탄다",
        microFeedback: "빠져나가는 게 먼저였습니다.",
        mbtiDelta: { F: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "지금 가장 빠르게 상황을 벗어나는 쪽을 택했습니다.",
        resourceDelta: { energy: -4, trust: -2 },
      },
      {
        id: "deep-01-d",
        label: "층별 인원을 세며 소방 연락과 안내를 나눠 맡긴다",
        microFeedback: "역할을 나눴습니다.",
        mbtiDelta: { S: 1, N: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 다 하지 않고 사람과 역할을 나눠 판을 정리했습니다.",
        resourceDelta: { energy: -5, trust: 7 },
      },
    ],
  },
  {
    id: "deep-02",
    mode: "deep",
    category: "resource",
    prompt:
      "프로젝트에서 핵심 인력 2명이 갑자기 빠졌습니다.\n남은 3명으로 원래 일정을 지켜 달라는 요청이 왔고, 다음 주가 첫 납품입니다.",
    clue: "일정표는 아직 아무것도 바뀌지 않았습니다.",
    choices: [
      {
        id: "deep-02-a",
        label: "범위를 잘라내고 핵심 기능만 납품하는 안을 만든다",
        microFeedback: "범위를 줄였습니다.",
        mbtiDelta: { S: 2, T: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "지킬 수 없는 약속보다 실제로 넘길 수 있는 결과를 골랐습니다.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "deep-02-b",
        label: "일정 연기를 근거 자료와 함께 공식 요청한다",
        microFeedback: "근거를 갖춰 요청했습니다.",
        mbtiDelta: { F: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "감으로 힘들다고 말하지 않고 계산된 근거로 기준을 세웠습니다.",
        resourceDelta: { energy: -2, trust: 2 },
      },
      {
        id: "deep-02-c",
        label: "3명의 강점으로 일을 다시 쪼개고 남는 일은 외주로 메운다",
        microFeedback: "판을 다시 짰습니다.",
        mbtiDelta: { E: 2, N: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "없는 사람을 아쉬워하기보다 남은 자원으로 판을 다시 짰습니다.",
        resourceDelta: { energy: -6, trust: 4 },
      },
      {
        id: "deep-02-d",
        label: "남은 인원의 실제 가용 시간과 리스크를 먼저 계산한다",
        microFeedback: "숫자로 확인했습니다.",
        mbtiDelta: { I: 1, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "결론을 내기 전에 실제로 쓸 수 있는 시간과 위험을 먼저 계산했습니다.",
        resourceDelta: { energy: -3, trust: 1 },
      },
    ],
  },
  {
    id: "deep-03",
    mode: "deep",
    category: "uncertainty",
    prompt:
      "오래 함께 일한 동료가 창업을 제안합니다.\n시장 자료는 좋은 쪽과 나쁜 쪽이 반반이고, 1년 안에 매출이 나오지 않으면 다시 취업해야 합니다.",
    clue: "동료는 이미 사무실 계약금을 걸어둔 상태라고 합니다.",
    choices: [
      {
        id: "deep-03-a",
        label: "작게 시작하는 조건(기간·역할·지분)을 먼저 협상한다",
        microFeedback: "조건부터 맞췄습니다.",
        mbtiDelta: { E: 1, P: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "결정을 미루지 않고 위험을 줄일 수 있는 조건을 먼저 만들었습니다.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "deep-03-b",
        label: "시장 자료와 동료의 과거 실행력을 검증할 자료를 모은다",
        microFeedback: "근거를 모았습니다.",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "설렘보다 확인 가능한 자료로 판단 기준을 세웠습니다.",
        resourceDelta: { energy: -5, trust: 1 },
      },
      {
        id: "deep-03-c",
        label: "1년 뒤 생활 계획과 손익을 표로 계산한다",
        microFeedback: "생활부터 계산했습니다.",
        mbtiDelta: { N: 1, J: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "하고 싶은 마음과 별개로 실제로 버틸 수 있는지를 계산했습니다.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "deep-03-d",
        label: "역할과 원칙을 문서로 정리해 먼저 합의한다",
        microFeedback: "문서로 남겼습니다.",
        mbtiDelta: { S: 1, F: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "사람 사이의 일도 말이 아니라 합의된 기준으로 남겼습니다.",
        resourceDelta: { energy: -3, trust: 5 },
      },
    ],
  },
  {
    id: "deep-04",
    mode: "deep",
    category: "social",
    prompt:
      "전체 회의에서 상사가 지난달 지연의 원인을 내 결정으로 설명합니다.\n실제로는 상사가 승인한 일정이었고, 회의록에 그 기록이 남아 있습니다.",
    clue: "모두의 시선이 나에게로 옵니다.",
    choices: [
      {
        id: "deep-04-a",
        label: "자리에서 회의록 근거를 들어 정확히 설명한다",
        microFeedback: "기록으로 답했습니다.",
        mbtiDelta: { T: 2, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "감정으로 맞서지 않고 남아 있는 기록으로 사실을 세웠습니다.",
        resourceDelta: { energy: -5, trust: 3 },
      },
      {
        id: "deep-04-b",
        label: "회의가 끝난 뒤 상사에게 따로 이야기하고 정정을 요청한다",
        microFeedback: "자리는 지켰습니다.",
        mbtiDelta: { I: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "공개적 충돌을 피하면서도 결과를 바꿀 순서를 골랐습니다.",
        resourceDelta: { energy: -3, trust: 5 },
      },
      {
        id: "deep-04-c",
        label: "일단 넘기고, 이후 승인 기록을 남기는 방식으로 바꾼다",
        microFeedback: "다음부터 대비했습니다.",
        mbtiDelta: { N: 1, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "한 번의 억울함보다 같은 일이 반복되지 않게 장치를 만들었습니다.",
        resourceDelta: { energy: -2, trust: 1 },
      },
      {
        id: "deep-04-d",
        label: "책임 소재보다 만회 방안을 먼저 제안한다",
        microFeedback: "다음 수를 냈습니다.",
        mbtiDelta: { E: 2, S: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "누가 잘못했는지보다 지금 손실을 줄이는 쪽으로 대화를 돌렸습니다.",
        resourceDelta: { energy: -4, trust: 4 },
      },
    ],
  },
  {
    id: "deep-05",
    mode: "deep",
    category: "rule",
    prompt:
      "감사에서 문제가 된 코드는 내가 만든 것이 아닙니다.\n담당자는 휴가 중이고, 소명 자료 제출 기한은 내일 오전입니다.",
    clue: "결재선에는 내 이름이 남아 있습니다.",
    choices: [
      {
        id: "deep-05-a",
        label: "사실관계와 근거를 정리해 내일 아침까지 제출한다",
        microFeedback: "근거를 정리했습니다.",
        mbtiDelta: { T: 1, J: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "감정적 해명보다 시간과 기록으로 증명할 수 있는 자료를 만들었습니다.",
        resourceDelta: { energy: -6, trust: 2 },
      },
      {
        id: "deep-05-b",
        label: "담당자에게 연락해 본인 확인서를 받는 절차를 밟는다",
        microFeedback: "정해진 순서를 밟았습니다.",
        mbtiDelta: { I: 2, S: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "절차와 서류라는 정해진 기준으로 책임 소재를 정리했습니다.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "deep-05-c",
        label: "내가 수정안을 먼저 내고 이후에 사실을 정리한다",
        microFeedback: "일단 수습했습니다.",
        mbtiDelta: { F: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "내 몫이 아닌 일도 일단 멈추지 않게 처리하는 쪽을 택했습니다.",
        resourceDelta: { energy: -5, trust: 5 },
      },
      {
        id: "deep-05-d",
        label: "감사 담당자에게 먼저 연락해 필요한 증빙과 형식을 확인한다",
        microFeedback: "기준을 물었습니다.",
        mbtiDelta: { E: 1, N: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "추측으로 준비하지 않고 받는 쪽이 원하는 기준을 먼저 확인했습니다.",
        resourceDelta: { energy: -2, trust: 4 },
      },
    ],
  },
  {
    id: "deep-06",
    mode: "deep",
    category: "crisis",
    prompt:
      "고객사가 오늘 자정까지 결과를 달라고 합니다.\n데이터는 절반만 정리됐고, 남은 절반은 지금 손대면 오류가 날 수 있습니다.",
    clue: "11시 10분, 화면에는 아직 절반이 비어 있습니다.",
    choices: [
      {
        id: "deep-06-a",
        label: "정확한 절반만 먼저 보내고 나머지는 일정을 다시 잡는다",
        microFeedback: "되는 것부터 보냈습니다.",
        mbtiDelta: { T: 2, J: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "완벽하지 않아도 확실한 결과를 먼저 넘겨 상황을 멈췄습니다.",
        resourceDelta: { energy: -5, trust: 4 },
      },
      {
        id: "deep-06-b",
        label: "지금 데이터로 낼 수 있는 신뢰 구간을 명시해 함께 보낸다",
        microFeedback: "한계를 밝혔습니다.",
        mbtiDelta: { S: 1, N: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "숨기지 않고 어디까지 믿을 수 있는지 근거와 함께 밝혔습니다.",
        resourceDelta: { energy: -6, trust: 6 },
      },
      {
        id: "deep-06-c",
        label: "고객 담당자와 통화해 지금 꼭 필요한 것이 무엇인지 확인한다",
        microFeedback: "먼저 물었습니다.",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "요구 전체를 맞히려 하기 전에 실제로 필요한 것을 확인했습니다.",
        resourceDelta: { energy: -4, trust: 7 },
      },
      {
        id: "deep-06-d",
        label: "계약서의 납품 조건과 지연 조항을 확인해 대응 기준을 세운다",
        microFeedback: "조항을 봤습니다.",
        mbtiDelta: { I: 1, P: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "말로 떠넘기지 않고 계약에 적힌 기준으로 대응선을 정했습니다.",
        resourceDelta: { energy: -3, trust: 2 },
      },
    ],
  },
  {
    id: "deep-07",
    mode: "deep",
    category: "uncertainty",
    prompt:
      "이직 최종 오퍼가 왔습니다.\n같은 날, 지금 회사에서 남아 달라며 연봉 인상과 새 프로젝트 리드를 제안합니다.",
    clue: "양쪽 대답 기한은 이번 주 금요일입니다.",
    choices: [
      {
        id: "deep-07-a",
        label: "두 제안을 같은 기준(돈·성장·안정)으로 표로 비교한다",
        microFeedback: "같은 잣대로 봤습니다.",
        mbtiDelta: { T: 1, J: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "제안의 크기가 아니라 같은 기준으로 나란히 놓고 비교했습니다.",
        resourceDelta: { energy: -4, trust: 1 },
      },
      {
        id: "deep-07-b",
        label: "새 프로젝트의 실제 권한과 예산을 문서로 확정받는다",
        microFeedback: "말을 문서로 바꿨습니다.",
        mbtiDelta: { E: 1, S: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "좋은 말로 끝내지 않고 실제로 쥘 수 있는 것을 확인했습니다.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "deep-07-c",
        label: "남는 조건으로 더 나은 안을 역제안한다",
        microFeedback: "카드를 다시 냈습니다.",
        mbtiDelta: { N: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "주어진 선택지 중에 고르지 않고 조건 자체를 다시 협상했습니다.",
        resourceDelta: { energy: -3, trust: 4 },
      },
      {
        id: "deep-07-d",
        label: "인사 규정과 승진 절차를 확인해 제안이 실현 가능한지 따진다",
        microFeedback: "규정을 확인했습니다.",
        mbtiDelta: { I: 2, F: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "구두 약속이 실제로 가능한 일인지 정해진 규정으로 확인했습니다.",
        resourceDelta: { energy: -2, trust: 2 },
      },
    ],
  },
];

export const LITE_SCENARIOS: ScenarioNode[] = LITE_RAW.map(decorate);
export const DEEP_SCENARIOS: ScenarioNode[] = DEEP_RAW.map(decorate);

/** 라이트 → 심층 이어하기 시 사용하는 전체 순서 */
export const ALL_SCENARIOS: ScenarioNode[] = [...LITE_SCENARIOS, ...DEEP_SCENARIOS];

export const SCENARIO_BY_ID: Record<string, ScenarioNode> = Object.fromEntries(
  ALL_SCENARIOS.map((scenario) => [scenario.id, scenario]),
);

export const CATEGORY_LABEL: Record<ScenarioNode["category"], string> = {
  crisis: "위기",
  resource: "자원",
  uncertainty: "불확실성",
  social: "관계",
  rule: "규칙",
};

import type { ChoiceOption, ScenarioNode } from "../types/game";
import { CHOICE_VISUALS, SCENARIO_VISUALS } from "./scenarioVisuals";

/**
 * 채점 원본 데이터. 화면용 캡션·장면·아이콘은 scenarioVisuals.ts에서 붙입니다.
 * (점수 가중치를 건드리지 않고 그림만 교체할 수 있게 분리했습니다.)
 *
 * 문구 원칙: 화면에 보이는 모든 상황·선택지는 초등학생도 한 번에 알아듣는
 * 일상 구어체로 씁니다. "vs", "15% 대", "에스컬레이션"처럼 줄여 쓴 말은 쓰지 않습니다.
 */
type RawChoice = Omit<ChoiceOption, "shortLabel" | "icon" | "detail">;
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
    clue: "새벽 1시, 담당자는 전화를 안 받고 고객사 항의만 쌓여요.",
    choices: [
      {
        id: "lite-01-a",
        label: "먼저 기록을 열어 어디서 멈췄는지 원인을 찾는다",
        microFeedback: "원인부터 찾아요",
        mbtiDelta: { I: 1, T: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "손대기 전에 남아 있는 기록부터 확인하기로 했어요.",
        resourceDelta: { energy: -8, trust: 2 },
      },
      {
        id: "lite-01-b",
        label: "일단 서비스를 다시 켜서 고객 불편을 먼저 줄인다",
        microFeedback: "먼저 불부터 껐어요",
        mbtiDelta: { S: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "원인을 찾기 전에 지금 불편한 사람부터 도왔어요.",
        resourceDelta: { energy: -5, trust: 6 },
      },
      {
        id: "lite-01-c",
        label: "고객사에 지금 상황과 복구 시간을 먼저 알린다",
        microFeedback: "말부터 맞췄어요",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 해결하기 전에 고객에게 먼저 알렸어요.",
        resourceDelta: { energy: -3, trust: 8 },
      },
      {
        id: "lite-01-d",
        label: "회사 매뉴얼에 적힌 순서대로 도움을 요청한다",
        microFeedback: "순서대로 움직였어요",
        mbtiDelta: { N: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "당황한 순간에도 정해진 순서를 그대로 지켰어요.",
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
    clue: "면접 본 회사는 3주째 조용하고, 다른 회사 면접은 다음 주예요.",
    choices: [
      {
        id: "lite-02-a",
        label: "기다리던 회사에 진행 상황을 묻는 메일을 보낸다",
        microFeedback: "먼저 물어봤어요",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "답만 기다리지 않고 먼저 물어서 일을 움직였어요.",
        resourceDelta: { energy: -2, trust: 2 },
      },
      {
        id: "lite-02-b",
        label: "다른 회사 면접을 잡고 두 회사를 조건표로 비교한다",
        microFeedback: "비교할 준비를 했어요",
        mbtiDelta: { T: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "하나로 정하기 전에 두 회사를 조건으로 비교했어요.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "lite-02-c",
        label: "연락이 올 때까지 하던 일과 계획을 그대로 지킨다",
        microFeedback: "흔들리지 않았어요",
        mbtiDelta: { S: 1, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "아직 정해지지 않은 일에 계획을 흔들지 않았어요.",
        resourceDelta: { energy: 1, trust: 1 },
      },
      {
        id: "lite-02-d",
        label: "그 회사가 요즘 어떤지 소식과 분위기를 먼저 찾아본다",
        microFeedback: "자료부터 모았어요",
        mbtiDelta: { I: 2, N: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "기분으로 기대하지 않고 찾아볼 수 있는 자료부터 모았어요.",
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
    clue: "방금 내가 낸 아이디어를 그 사람이 자기 것처럼 말하고 있어요.",
    choices: [
      {
        id: "lite-03-a",
        label: "그 자리에서 내가 먼저 말한 거라고 짚는다",
        microFeedback: "바로 짚었어요",
        mbtiDelta: { E: 2, T: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "분위기가 불편해져도 사실을 그 자리에서 알렸어요.",
        resourceDelta: { energy: -3, trust: 1 },
      },
      {
        id: "lite-03-b",
        label: "모임이 끝난 뒤 그 사람을 따로 불러 조용히 이야기한다",
        microFeedback: "자리는 지켰어요",
        mbtiDelta: { I: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "그 자리를 깨지 않으면서 바로잡는 순서를 골랐어요.",
        resourceDelta: { energy: -2, trust: 5 },
      },
      {
        id: "lite-03-c",
        label: "그냥 넘기고 다음부터 내 말에 자료를 붙여서 말한다",
        microFeedback: "기분 상할 일을 줄였어요",
        mbtiDelta: { S: 1, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "지금 손해를 참고 큰 싸움을 피했어요.",
        resourceDelta: { energy: 2, trust: 2 },
      },
      {
        id: "lite-03-d",
        label: "모임이 끝난 뒤 채팅방에 내가 만든 원래 자료를 공유한다",
        microFeedback: "기록으로 남겼어요",
        mbtiDelta: { N: 1, J: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "말다툼 대신 자료로 내 몫을 남겼어요.",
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
    clue: "이번 달 쓸 수 있는 돈은 40만 원. 노트북 수리와 축의금이 같은 주예요.",
    choices: [
      {
        id: "lite-04-a",
        label: "노트북을 먼저 고친다. 일이 막히면 손해가 더 크다",
        microFeedback: "일하는 걸 먼저 지켰어요",
        mbtiDelta: { S: 2, T: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "돈을 버는 일이 막히지 않게 먼저 썼어요.",
        resourceDelta: { energy: -4, trust: 0 },
      },
      {
        id: "lite-04-b",
        label: "축의금을 챙기고 노트북 수리는 다음 달로 미룬다",
        microFeedback: "사람을 먼저 챙겼어요",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "계산보다 오래 갈 관계를 먼저 챙겼어요.",
        resourceDelta: { energy: -1, trust: 6 },
      },
      {
        id: "lite-04-c",
        label: "지출 내역을 다시 보고 둘 다 할 수 있는 방법을 찾는다",
        microFeedback: "숫자를 다시 봤어요",
        mbtiDelta: { N: 2, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "포기하기 전에 지출을 다시 계산해 봤어요.",
        resourceDelta: { energy: -5, trust: 1 },
      },
      {
        id: "lite-04-d",
        label: "미리 정해 둔 내 생활 규칙대로 돈을 나눈다",
        microFeedback: "원칙대로 나눴어요",
        mbtiDelta: { I: 2, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "그때 기분이 아니라 미리 정해 둔 기준으로 나눴어요.",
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
    clue: "규정상 직원과 같이 들어와야 하는데, 담당자는 자리에 없어요.",
    choices: [
      {
        id: "lite-05-a",
        label: "규정대로 담당자를 찾을 때까지 기다리게 한다",
        microFeedback: "선을 지켰어요",
        mbtiDelta: { S: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "급한 상황에서도 정해진 절차를 먼저 지켰어요.",
        resourceDelta: { energy: -1, trust: 3 },
      },
      {
        id: "lite-05-b",
        label: "내가 동행자로 사인하고 방문자를 바로 들여보낸다",
        microFeedback: "책임지고 처리했어요",
        mbtiDelta: { E: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "규정보다 눈앞의 급한 일이 풀리게 먼저 처리했어요.",
        resourceDelta: { energy: -2, trust: 5 },
      },
      {
        id: "lite-05-c",
        label: "관리실에 전화해 예외로 들여보낼 수 있는지 확인한다",
        microFeedback: "길이 있는지 봤어요",
        mbtiDelta: { I: 1, T: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "예외를 만들기 전에 가능한 방법인지 먼저 확인했어요.",
        resourceDelta: { energy: -3, trust: 4 },
      },
      {
        id: "lite-05-d",
        label: "방문자 짐을 대신 받아 담당자에게 전해 주는 방법을 제안한다",
        microFeedback: "다른 길을 냈어요",
        mbtiDelta: { N: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "규정을 깨지 않고도 일이 되게 다른 길을 찾았어요.",
        resourceDelta: { energy: -1, trust: 6 },
      },
    ],
  },
  {
    id: "lite-06",
    mode: "lite",
    category: "crisis",
    prompt:
      "고객 앞에서 발표할 10분 전, 노트북이 켜지지 않습니다.\n자료는 그 안에만 있고, 인터넷 저장소에는 한 달 전 것만 남아 있습니다.",
    clue: "자료는 노트북에만 있고, 인터넷에는 한 달 전 것만 있어요.",
    choices: [
      {
        id: "lite-06-a",
        label: "한 달 전 자료라도 열어서 발표를 시작한다",
        microFeedback: "시작할 수 있게 했어요",
        mbtiDelta: { S: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "완벽한 자료보다 지금 시작할 수 있는 상태를 골랐어요.",
        resourceDelta: { energy: -4, trust: 1 },
      },
      {
        id: "lite-06-b",
        label: "노트북을 뜯어보며 직접 복구를 시도한다",
        microFeedback: "직접 붙들고 씨름했어요",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "남에게 넘기기 전에 원인을 직접 찾아봤어요.",
        resourceDelta: { energy: -8, trust: -1 },
      },
      {
        id: "lite-06-c",
        label: "진행자에게 상황을 알리고 발표 순서를 뒤로 미뤄 달라고 한다",
        microFeedback: "시간을 벌었어요",
        mbtiDelta: { E: 1, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 버티기보다 순서를 바꿔 시간을 벌었어요.",
        resourceDelta: { energy: -2, trust: 4 },
      },
      {
        id: "lite-06-d",
        label: "자료 없이도 말할 수 있게 핵심 세 가지를 종이에 적는다",
        microFeedback: "입으로 갈 준비를 했어요",
        mbtiDelta: { N: 2, J: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "자료가 없어도 흔들리지 않게 말할 뼈대를 잡았어요.",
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
    clue: "월급은 15% 오르지만, 그 팀은 1년에 팀장이 세 번 바뀌었어요.",
    choices: [
      {
        id: "lite-07-a",
        label: "그 팀에서 최근에 나간 사람을 찾아 실제 이야기를 들어본다",
        microFeedback: "안을 들여다봤어요",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "공개된 정보보다 그 자리에 있던 사람 말로 확인했어요.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "lite-07-b",
        label: "월급, 복지, 근무 시간을 표로 정리해 지금 회사와 비교한다",
        microFeedback: "숫자로 놓고 봤어요",
        mbtiDelta: { S: 1, T: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "느낌보다 실제 조건을 나란히 놓고 따져 봤어요.",
        resourceDelta: { energy: -3, trust: 1 },
      },
      {
        id: "lite-07-c",
        label: "지금 회사에 이직 의사를 밝히고 조건 협상을 시작한다",
        microFeedback: "다시 물어봤어요",
        mbtiDelta: { N: 1, P: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "주어진 두 곳 중에 고르지 않고 조건을 다시 물어봤어요.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "lite-07-d",
        label: "회사의 월급과 승진 규정을 확인해 정식으로 올려 달라고 요청한다",
        microFeedback: "절차를 밟았어요",
        mbtiDelta: { I: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "기분으로 말하지 않고 정해진 절차로 요청했어요.",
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
    clue: "그 숫자로 다음 분기 계획이 정해지려 해요. 동료는 아직 몰라요.",
    choices: [
      {
        id: "lite-08-a",
        label: "바로 손을 들어 정확한 숫자를 말한다",
        microFeedback: "정확하게 짚었어요",
        mbtiDelta: { E: 1, T: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "분위기가 불편해도 틀린 숫자로 정해지는 걸 막았어요.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "lite-08-b",
        label: "회의가 끝난 뒤 동료에게 먼저 알리고 함께 고친다",
        microFeedback: "순서를 지켰어요",
        mbtiDelta: { I: 2, F: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "동료 체면을 지키면서 결과도 바로잡았어요.",
        resourceDelta: { energy: -2, trust: 6 },
      },
      {
        id: "lite-08-c",
        label: "회의를 끊지 않고 맞는 자료 화면만 띄운다",
        microFeedback: "조용히 알렸어요",
        mbtiDelta: { N: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "분위기를 깨지 않고 사실이 보이게 했어요.",
        resourceDelta: { energy: -1, trust: 4 },
      },
      {
        id: "lite-08-d",
        label: "계획이 확정되기 전에 원본 자료를 다시 확인한다",
        microFeedback: "원본을 봤어요",
        mbtiDelta: { S: 1, J: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "사람이 말한 숫자보다 원본 자료를 믿었어요.",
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
    clue: "복도는 아직 깨끗한데, 사람들이 엘리베이터로 몰려요.",
    choices: [
      {
        id: "deep-01-a",
        label: "엘리베이터를 막고 사람들을 계단으로 안내한다",
        microFeedback: "사람들을 돌렸어요",
        mbtiDelta: { E: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "익숙한 길이 위험하면 막고 다른 길로 안내했어요.",
        resourceDelta: { energy: -6, trust: 5 },
      },
      {
        id: "deep-01-b",
        label: "비상구 위치와 연기 방향을 먼저 확인하고 움직인다",
        microFeedback: "먼저 확인했어요",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "뛰어들기 전에 빠져나갈 길과 연기 방향부터 봤어요.",
        resourceDelta: { energy: -5, trust: 2 },
      },
      {
        id: "deep-01-c",
        label: "일단 사람들을 따라 엘리베이터에 탄다",
        microFeedback: "먼저 빠져나갔어요",
        mbtiDelta: { F: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "가장 빨리 상황을 벗어나는 쪽을 골랐어요.",
        resourceDelta: { energy: -4, trust: -2 },
      },
      {
        id: "deep-01-d",
        label: "층별 인원을 세면서 소방 신고와 안내를 나눠 맡긴다",
        microFeedback: "역할을 나눴어요",
        mbtiDelta: { S: 1, N: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 다 하지 않고 사람과 역할을 나눠 맡겼어요.",
        resourceDelta: { energy: -5, trust: 7 },
      },
    ],
  },
  {
    id: "deep-02",
    mode: "deep",
    category: "resource",
    prompt:
      "프로젝트에서 일 잘하던 사람 2명이 갑자기 그만뒀습니다.\n남은 3명으로 원래 일정을 지켜 달라는 요청이 왔고, 다음 주가 첫 납품입니다.",
    clue: "남은 3명에게 원래 일정대로 해 달라고 해요. 다음 주에 처음 넘겨요.",
    choices: [
      {
        id: "deep-02-a",
        label: "일을 줄이고 핵심 기능만 먼저 넘기는 안을 만든다",
        microFeedback: "일을 줄였어요",
        mbtiDelta: { S: 2, T: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "지킬 수 없는 약속보다 넘길 수 있는 결과를 골랐어요.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "deep-02-b",
        label: "일정을 늦춰 달라고 근거 자료와 함께 정식으로 요청한다",
        microFeedback: "근거를 갖춰 요청했어요",
        mbtiDelta: { F: 1, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "그냥 힘들다고 하지 않고 근거를 갖춰 요청했어요.",
        resourceDelta: { energy: -2, trust: 2 },
      },
      {
        id: "deep-02-c",
        label: "남은 3명이 잘하는 일로 다시 나누고 남는 일은 바깥 사람에게 맡긴다",
        microFeedback: "일을 다시 짰어요",
        mbtiDelta: { E: 2, N: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "빠진 사람을 아쉬워하기보다 남은 사람으로 다시 짰어요.",
        resourceDelta: { energy: -6, trust: 4 },
      },
      {
        id: "deep-02-d",
        label: "남은 사람들이 실제로 일할 수 있는 시간과 위험을 먼저 계산한다",
        microFeedback: "숫자로 확인했어요",
        mbtiDelta: { I: 1, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "결론을 내기 전에 실제로 쓸 수 있는 시간부터 계산했어요.",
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
    clue: "전망은 반반이고, 1년 안에 돈을 못 벌면 다시 취업해야 해요.",
    choices: [
      {
        id: "deep-03-a",
        label: "기간, 역할, 몫을 작게 잡는 조건부터 정하자고 한다",
        microFeedback: "조건부터 맞췄어요",
        mbtiDelta: { E: 1, P: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "미루지 않고 위험을 줄일 조건부터 정했어요.",
        resourceDelta: { energy: -4, trust: 3 },
      },
      {
        id: "deep-03-b",
        label: "시장 자료와 동료가 그동안 해온 일을 확인할 자료를 모은다",
        microFeedback: "근거를 모았어요",
        mbtiDelta: { I: 2, T: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "설렘보다 확인할 수 있는 자료로 판단했어요.",
        resourceDelta: { energy: -5, trust: 1 },
      },
      {
        id: "deep-03-c",
        label: "1년 뒤 생활 계획과 들어오고 나가는 돈을 표로 계산한다",
        microFeedback: "생활부터 계산했어요",
        mbtiDelta: { N: 1, J: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "하고 싶은 마음과 따로, 실제로 버틸 수 있는지 계산했어요.",
        resourceDelta: { energy: -3, trust: 2 },
      },
      {
        id: "deep-03-d",
        label: "역할과 원칙을 문서로 정리해 먼저 합의한다",
        microFeedback: "문서로 남겼어요",
        mbtiDelta: { S: 1, F: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "사람 사이의 일도 말이 아니라 합의한 글로 남겼어요.",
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
    clue: "그 일정은 상사가 승인한 거였고, 회의록에 기록이 남아 있어요.",
    choices: [
      {
        id: "deep-04-a",
        label: "그 자리에서 회의록 기록을 보여 주며 정확히 설명한다",
        microFeedback: "기록으로 답했어요",
        mbtiDelta: { T: 2, J: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "화내지 않고 남아 있는 기록으로 사실을 밝혔어요.",
        resourceDelta: { energy: -5, trust: 3 },
      },
      {
        id: "deep-04-b",
        label: "회의가 끝난 뒤 상사에게 따로 이야기하고 정정을 부탁한다",
        microFeedback: "자리는 지켰어요",
        mbtiDelta: { I: 1, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "남들 앞에서 부딪히지 않으면서 바로잡을 순서를 골랐어요.",
        resourceDelta: { energy: -3, trust: 5 },
      },
      {
        id: "deep-04-c",
        label: "일단 넘기고 앞으로는 승인 기록을 꼭 남기는 방식으로 바꾼다",
        microFeedback: "다음부터 대비했어요",
        mbtiDelta: { N: 1, P: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "한 번의 억울함보다 같은 일이 반복되지 않게 했어요.",
        resourceDelta: { energy: -2, trust: 1 },
      },
      {
        id: "deep-04-d",
        label: "누가 잘못했는지보다 지금 손해를 줄일 방법을 먼저 제안한다",
        microFeedback: "다음 방법을 냈어요",
        mbtiDelta: { E: 2, S: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "책임을 가리는 대신 손해를 줄이는 쪽으로 말을 돌렸어요.",
        resourceDelta: { energy: -4, trust: 4 },
      },
    ],
  },
  {
    id: "deep-05",
    mode: "deep",
    category: "rule",
    prompt:
      "감사에서 문제가 된 코드는 내가 만든 것이 아닙니다.\n담당자는 휴가 중이고, 해명 자료를 내야 하는 기한은 내일 오전입니다.",
    clue: "문제가 된 코드는 다른 사람이 만들었고, 그 사람은 휴가 중이에요.",
    choices: [
      {
        id: "deep-05-a",
        label: "내가 한 일과 자료를 정리해 내일 아침까지 낸다",
        microFeedback: "자료를 정리했어요",
        mbtiDelta: { T: 1, J: 2 },
        deepDelta: { AN: 3 },
        evidenceTag: "억울하다고만 하지 않고 자료로 증명할 준비를 했어요.",
        resourceDelta: { energy: -6, trust: 2 },
      },
      {
        id: "deep-05-b",
        label: "그 담당자에게 연락해 본인이 만들었다는 확인서를 받는 절차를 밟는다",
        microFeedback: "정해진 순서를 밟았어요",
        mbtiDelta: { I: 2, S: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "정해진 절차와 서류로 책임을 정리했어요.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "deep-05-c",
        label: "내가 먼저 고친 안을 내고, 그다음에 사실을 정리한다",
        microFeedback: "일단 수습했어요",
        mbtiDelta: { F: 2, P: 1 },
        deepDelta: { UT: 3 },
        evidenceTag: "내 일이 아니어도 일이 멈추지 않게 먼저 처리했어요.",
        resourceDelta: { energy: -5, trust: 5 },
      },
      {
        id: "deep-05-d",
        label: "감사 담당자에게 먼저 연락해 어떤 서류를 어떤 형식으로 낼지 확인한다",
        microFeedback: "기준을 물었어요",
        mbtiDelta: { E: 1, N: 2 },
        deepDelta: { ST: 3 },
        evidenceTag: "혼자 짐작하지 않고 받는 쪽이 원하는 형식을 먼저 물었어요.",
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
    clue: "지금 11시 10분. 남은 절반은 급히 하면 틀릴 수 있어요.",
    choices: [
      {
        id: "deep-06-a",
        label: "정확한 절반만 먼저 보내고 나머지는 일정을 다시 잡는다",
        microFeedback: "되는 것부터 보냈어요",
        mbtiDelta: { T: 2, J: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "완벽하지 않아도 확실한 결과를 먼저 넘겼어요.",
        resourceDelta: { energy: -5, trust: 4 },
      },
      {
        id: "deep-06-b",
        label: "지금 자료로 어디까지 맞는지 함께 적어서 보낸다",
        microFeedback: "한계를 밝혔어요",
        mbtiDelta: { S: 1, N: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "숨기지 않고 어디까지 믿을 수 있는지 함께 밝혔어요.",
        resourceDelta: { energy: -6, trust: 6 },
      },
      {
        id: "deep-06-c",
        label: "고객 담당자에게 전화해 오늘 꼭 필요한 게 무엇인지 묻는다",
        microFeedback: "먼저 물었어요",
        mbtiDelta: { E: 2, F: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "전부 다 맞히려 하기 전에 정말 필요한 걸 확인했어요.",
        resourceDelta: { energy: -4, trust: 7 },
      },
      {
        id: "deep-06-d",
        label: "계약서의 납품 조건과 늦었을 때 조항을 확인해 대응 기준을 세운다",
        microFeedback: "조항을 봤어요",
        mbtiDelta: { I: 1, P: 1 },
        deepDelta: { LG: 3 },
        evidenceTag: "말로 피하지 않고 계약에 적힌 기준으로 대응했어요.",
        resourceDelta: { energy: -3, trust: 2 },
      },
    ],
  },
  {
    id: "deep-07",
    mode: "deep",
    category: "uncertainty",
    prompt:
      "새 회사에서 오라고 연락이 왔습니다.\n같은 날, 지금 회사에서 남아 달라며 연봉 인상과 새 프로젝트 리드를 제안합니다.",
    clue: "새 회사로 오라는 연락이 왔는데, 지금 회사도 월급을 올려 준대요.",
    choices: [
      {
        id: "deep-07-a",
        label: "두 제안을 돈, 성장, 안정이라는 같은 기준으로 표로 비교한다",
        microFeedback: "같은 기준으로 봤어요",
        mbtiDelta: { T: 1, J: 1 },
        deepDelta: { AN: 3 },
        evidenceTag: "제안 크기가 아니라 같은 기준으로 나란히 비교했어요.",
        resourceDelta: { energy: -4, trust: 1 },
      },
      {
        id: "deep-07-b",
        label: "새 프로젝트의 실제 권한과 예산을 문서로 확정받는다",
        microFeedback: "말을 문서로 바꿨어요",
        mbtiDelta: { E: 1, S: 1 },
        deepDelta: { ST: 3 },
        evidenceTag: "좋은 말로 끝내지 않고 실제로 맡을 수 있는지 확인했어요.",
        resourceDelta: { energy: -3, trust: 3 },
      },
      {
        id: "deep-07-c",
        label: "남겠다는 조건으로 더 나은 조건을 다시 제안한다",
        microFeedback: "다시 제안했어요",
        mbtiDelta: { N: 1, P: 2 },
        deepDelta: { UT: 3 },
        evidenceTag: "주어진 두 개 중에 고르지 않고 조건을 다시 협상했어요.",
        resourceDelta: { energy: -3, trust: 4 },
      },
      {
        id: "deep-07-d",
        label: "인사 규정과 승진 절차를 확인해 제안이 실제로 가능한지 따져 본다",
        microFeedback: "규정을 확인했어요",
        mbtiDelta: { I: 2, F: 2 },
        deepDelta: { LG: 3 },
        evidenceTag: "말로 한 약속이 실제로 되는 일인지 규정으로 확인했어요.",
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

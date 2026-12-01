# 행동으로 읽는 성향 코드 (Behavior Code)

설문지 대신 **상황 속 선택**으로 성향을 읽는 웹 미니게임입니다.
라이트 모드에서는 8개 상황으로 MBTI 16유형을, 심층 모드에서는 15개 상황으로 MBTI와
**LG / UT / ST / AN 심층 행동 코드 1~5단계**를 함께 산출합니다.

- 순수 정적 웹 앱 (백엔드·로그인·결제 없음)
- Vite + React + TypeScript
- 한국어 우선, 모바일 퍼스트 · 데스크톱 대응
- 자본 리스크·사행성 요소 없음, 결과는 의학적 진단이 아닌 행동 단서 기반 프로파일

## 미리보기

| 시작 화면 | 플레이 화면 | 선택 직후 피드백 |
| --- | --- | --- |
| ![시작 화면](docs/02-landing-mobile.png) | ![플레이 화면](docs/03-game-mobile.png) | ![마이크로 피드백](docs/04-feedback-mobile.png) |

| 라이트 결과 (이어하기 CTA) | 이어서 재개 (9 / 15) | 심층 결과 |
| --- | --- | --- |
| ![라이트 결과](docs/06-result-lite-full.png) | ![이어하기](docs/07-continued-game.png) | ![심층 결과](docs/09-result-deep-full.png) |

## 실행 방법

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # 타입 체크 + 프로덕션 빌드 (dist/)
npm run preview  # 빌드 결과 미리보기
npm test         # vitest (43개 테스트)
```

Node 20 이상을 권장합니다.

## 화면 흐름

1. **시작 / 모드 선택** — 라이트(1~2분 · 8상황 · MBTI) 또는 심층(3~4분 · 15상황 · MBTI + 심층 코드)
2. **플레이** — 상단 HUD(진행률 `3 / 8` + `에너지` `신뢰도` 게이지), 가운데 상황 카드(2~3문장 + 한 줄 단서),
   하단 3~4개 선택지. 선택하면 0.7초 마이크로 피드백 배너가 뜬 뒤 다음 상황으로 넘어갑니다.
3. **라이트 결과** — MBTI 4글자 + 행동 별칭 + 3줄 요약 + 축별 비율.
   아래 **「심층 모드로 이어서 정밀 분석하기 (7상황 추가)」** 버튼을 누르면 지금까지의 선택·점수·게이지를
   그대로 유지한 채 남은 7개 심층 상황으로 이어집니다(9/15부터 시작).
4. **심층 결과** — 주력 코드 + 단계 배지(`ST 4단계 · 강함`), 4개 코드 복합 성향 매트릭스(단계 + 강도 바),
   행동 근거 리포트 2~3줄, 공유용 문구 복사, 추후 광고/연계 슬롯, 면책 문구.

> 심층 모드로 바로 시작하면 라이트 8상황을 포함한 15상황을 처음부터 진행합니다(설계도 기준).

## 심층 행동 코드 4축

| 코드 | 이름 | 의미 |
| --- | --- | --- |
| `LG` | Logic & Rule · 원칙·논리 정합 | 규칙, 기준, 인과관계, 시스템 일관성을 우선 |
| `UT` | Utility & Pragmatism · 실리·효율 실행 | 투입 대비 산출, 지금 쓸 수 있는 이득과 손실 최소화 |
| `ST` | Strategy & Tactical · 판읽기·전략 대응 | 판세·다음 수·변수·타이밍을 읽어 유리한 국면을 만듦 |
| `AN` | Analysis & Risk Control · 검증·리스크 통제 | 근거·단서 확인, 최악의 시나리오 대비, 안전장치 확보 |

### 1~5단계 기준

| 단계 | 라벨 | 정의 |
| --- | --- | --- |
| 1 | 희미함 | 가끔 스치는 정도 (저강도/비주력) |
| 2 | 약함 | 상황 따라 나타나는 편 |
| 3 | 보통 | 뚜렷하게 드러나는 기본 성향 |
| 4 | 강함 | 핵심 판단 기준으로 작동하는 강세 성향 |
| 5 | 압도 | 위기·압박 순간에도 최우선으로 발동하는 최상위 강도 |

## 채점 엔진 (`src/engine/scoring.ts`)

### MBTI

- 선택지의 `mbtiDelta`를 E/I, S/N, T/F, J/P 쌍별로 누적해 큰 쪽을 채택합니다.
- **동점 처리**: ① 점수 비교 → ② 동점이면 가장 최근에 그 축을 실제로 움직인 선택의 방향 →
  ③ 그것도 없으면 결정적 기본값(I · N · T · J). 처리 방식은 결과 화면의 축 바에 그대로 드러납니다.
- 축별 승자 비율(50~100%)을 함께 계산해 결과 화면 바에 표시합니다.
- 16유형의 한국어 별칭과 3줄 요약은 `src/data/mbtiProfiles.ts`.

### 심층 코드

```
원점수 rawScore   = 선택한 deepDelta 누적
일관성 보너 bonus = (delta ≥ 2 를 준 선택의 수) × 1
정규화 normalized = round(100 × (rawScore + bonus) / (해당 코드 최대 획득 가능치 + 답한 상황 수))
단계 stage        = 18 / 36 / 55 / 74 구간 → 2 / 3 / 4 / 5단계 (그 미만은 1단계)
```

- 최대 획득 가능치는 **실제로 답한 상황들**에서 그 코드가 받을 수 있었던 최대치의 합입니다.
  라이트에서 이어하면 8 + 7 = 15상황 전체를 기준으로 다시 계산됩니다.
- 4개 코드를 모두 반환하고 `단계 → 정규화 점수 → 원점수` 순으로 내림차순 정렬합니다.
  한 사람 안에서 여러 코드가 서로 다른 단계로 함께 나타납니다.
- 시나리오 데이터는 상황마다 4개 코드가 모두 최대 3점을 얻을 수 있게 설계해 코드 간 형평을 맞췄습니다.

### 행동 근거 추출

- 기여도가 큰 상위 1~2개 코드에 대해, 그 코드 점수를 가장 많이 올린 선택들을 골라 중복 없이 2~3줄을 만듭니다.
- 문구 형식: `3번 상황 · 「선택지 문구」를 선택 — 근거 문장 (LG +3)`

## 데이터 모델 (`src/types/game.ts`)

설계도에 전달된 인터페이스를 **이름·타입 그대로** 유지했습니다.
화면 표시에만 필요한 두 필드를 optional로 덧붙였습니다.

```ts
export interface ChoiceOption {
  id: string;
  label: string;
  microFeedback: string;
  mbtiDelta: Partial<Record<MbtiAxis, number>>;
  deepDelta: Partial<Record<DeepCode, number>>;
  evidenceTag: string;
  resourceDelta?: { energy?: number; trust?: number }; // 추가: HUD 게이지 변화
}

export interface ScenarioNode {
  id: string;
  mode: "lite" | "deep";
  category: "crisis" | "resource" | "uncertainty" | "social" | "rule";
  prompt: string;
  choices: ChoiceOption[];
  clue?: string; // 추가: 상황 카드 하단 한 줄 단서
}
```

`DeepCodeResult`, `GameResult`는 설계도 정의와 동일합니다.

## 시나리오 (15개)

| # | id | 모드 | 카테고리 | 상황 |
| --- | --- | --- | --- | --- |
| 1 | lite-01 | lite | crisis | 새벽 1시 서비스 장애 알림 |
| 2 | lite-02 | lite | uncertainty | 면접 결과 3주째 무응답 |
| 3 | lite-03 | lite | social | 모임에서 아이디어를 가져간 사람 |
| 4 | lite-04 | lite | resource | 40만 원, 노트북 수리 vs 축의금 |
| 5 | lite-05 | lite | rule | 출입 규정 vs 비행기 시간 |
| 6 | lite-06 | lite | crisis | 발표 10분 전 노트북 사망 |
| 7 | lite-07 | lite | uncertainty | 연봉 15% 인상 이직 제안 |
| 8 | lite-08 | lite | social | 동료의 잘못된 숫자 |
| 9 | deep-01 | deep | crisis | 8층 화재경보, 엘리베이터로 몰리는 사람들 |
| 10 | deep-02 | deep | resource | 핵심 인력 2명 이탈 |
| 11 | deep-03 | deep | uncertainty | 동료의 창업 제안 |
| 12 | deep-04 | deep | social | 회의에서 책임이 나에게로 |
| 13 | deep-05 | deep | rule | 감사 지적, 담당자는 휴가 |
| 14 | deep-06 | deep | crisis | 자정까지 납품 요구 |
| 15 | deep-07 | deep | uncertainty | 카운터오퍼 |

## 폴더 구조

```
src/
├── types/game.ts          # 데이터 모델 (설계도 인터페이스)
├── data/
│   ├── scenarios.ts       # 라이트 8 + 심층 7 시나리오
│   ├── mbtiProfiles.ts    # 16유형 한국어 별칭 + 3줄 요약
│   └── deepCodes.ts       # 4개 코드 정의, 단계 라벨/해설
├── engine/
│   ├── scoring.ts         # MBTI · 심층 코드 채점, 근거 추출, 공유 문구
│   └── session.ts         # 진행 상태(모드·선택·게이지), 라이트→심층 이어하기
├── components/
│   ├── Landing.tsx        # 시작 / 모드 선택
│   ├── GameScreen.tsx     # HUD · 상황 카드 · 선택지 · 피드백 배너
│   └── ResultScreen.tsx   # 라이트/심층 결과, 매트릭스, 근거, 공유, 광고 슬롯
├── lib/clipboard.ts       # 클립보드 복사 (fallback 포함)
├── App.tsx
└── styles.css
```

## 테스트

```bash
npm test
```

43개 테스트가 다음을 검증합니다.

- **MBTI 채점** (`src/engine/scoring.test.ts`): 축 누적, 승자-점수 일치, 동점 처리(직전 선택 / 기본값), 비율 범위, 16유형 프로필
- **심층 코드 단계**: 정규화→단계 경계값, 코드별 5단계 도달, 정렬, 원점수가 같아도 일관성이 높으면 상위 단계, 보너스 계산
- **라이트 → 심층 이어하기** (`src/engine/session.test.ts`): 선택·점수·게이지 보존, 9번째 상황부터 재개, 라운드 번호 연속성, 15상황 결과
- **근거 추출**: 2~3줄, 상위 코드만 사용, 라운드 중복 없음
- **데이터 정합성** (`src/data/scenarios.test.ts`): 8+7 구성, id 중복, 선택지 수, 카테고리 5종, 문장 길이, MBTI 8글자 균형, 코드별 최대치 균형
- **화면 렌더링** (`src/components/render.test.tsx`): 랜딩/플레이/피드백/라이트 결과/심층 결과에 필요한 문구가 실제로 렌더되는지

## 확장 포인트

- **광고·연계 슬롯**: 결과 화면의 `.ad-slot` 한 곳만 교체하면 됩니다.
- **코드 추가**: `DeepCode` 유니온과 `DEEP_CODE_INFO`에 항목을 더하면 매트릭스·단계 계산이 그대로 따라갑니다.
- **시나리오 추가**: `src/data/scenarios.ts`의 `LITE_SCENARIOS` / `DEEP_SCENARIOS`에 같은 형태로 추가하면
  진행 순서·진행률·채점이 자동으로 반영됩니다.

## 면책

이 결과는 의학적·심리학적 진단이 아닙니다. 게임 안에서 관찰된 선택 단서를 바탕으로 만든 성향 프로파일이며,
같은 사람도 상황과 컨디션에 따라 다른 단계가 나올 수 있습니다.

# 행동으로 읽는 성향 코드 (Behavior Code)

설문지 대신 **상황 속 선택**으로 성향을 읽는 웹 미니게임입니다.
라이트 모드에서는 8문항으로 MBTI 16유형을, 심층 모드에서는 15문항으로 MBTI와
**LG / UT / ST / AN 심층 행동 코드 1~5단계**를 함께 산출합니다.
문항은 모드별 문제 은행(라이트 200 · 심층 200 · 어린이 201 · MZ 201, 총 802문항)에서
**EI·SN·TF·JP 네 축을 고르게 맞춰** 매번 새로 뽑습니다.

## 테스트 4종 (입구에서 선택)

| 테스트 | 문항 | 결과 | 주소 |
| --- | --- | --- | --- |
| 🔍 정밀 행동 MBTI | 은행 80/100에서 8/15 | MBTI 16유형 + 심층 코드 1~5단계 | `#/` |
| 🐣 어린이·초등 동물 테스트 | 은행 80에서 10 | 16종 동물 캐릭터 + 칭찬 3줄 | `#/kids` |
| ⚡ MZ 일상·센스 테스트 | 은행 80에서 12 | 16종 별명·강점 + 팩폭 한 꼬침 | `#/mz` |
| 🎒 서바이벌 행동 MBTI | 지역 6 × 위기 14 중 3 (서술형) | 16종 동물 별명 + 4축 행동 근거 + 아쉬운 점·보완할 점·바라는 점 + 물건 활용 분석 | `#/survival` |

- 어린이·MZ 테스트도 MBTI 4축 계산기(`computeMbti`)를 그대로 쓰지만, 화면에는 영어 알파벳 대신
  캐릭터 이름을 앞세우고 MBTI는 참고용으로만 작게 적습니다.
- 정밀·어린이·MZ 테스트는 회원가입·서버 저장이 없고 브라우저 안에서만 계산됩니다.
- 서바이벌 MBTI는 1·2라운드에서 AI를 부르지 않고, 3라운드를 마치면 세 서술 답변과 물건 사용을
  `https://api.hancum.com/api/mbti-survival/evaluate-session`(사무실 서버 → Gemini, 실패 시 Groq →
  그래도 실패하면 브라우저 규칙 폴백)으로 **한 번만** 보내 종합 채점합니다. 서버는 문장을 저장하지
  않습니다. 자세한 내용은 `#/privacy` 1-1 항목에 있습니다.
- `/kids/`·`/mz/`·`/survival/` 정적 HTML도 함께 생성되어 HTTP 200으로 응답합니다(해시 주소로 즉시 이동).

- **2D 플래시 미니게임 화면** — 모든 문항이 SVG 일러스트 장면 + 한 줄 캡션 + 2~5단어 그림 선택지.
  긴 문단 질문 없이, 그림을 보고 1초 안에 고르는 구조입니다.
- 순수 정적 웹 앱 (백엔드·로그인·결제 없음)
- Vite + React + TypeScript
- 한국어 우선, 모바일 퍼스트 · 데스크톱 대응
- 자본 리스크·사행성 요소 없음, 결과는 의학적 진단이 아닌 행동 단서 기반 프로파일

### 진단 이후: 성향 결단 챌린지 · 광고 · 공유

- **🎮 성향 결단 챌린지** — 결과 화면에서 바로 도전하는 5라운드 미니게임(라운드당 6초).
  진단에서 나온 주력 코드(LG/UT/ST/AN)와 MBTI를 기준으로 고르면 기본 점수 + 스피드 보너스 +
  콤보 배율(최대 ×3)이 붙고, 성향 일치율을 **성향 싱크로율**로 돌려줍니다.
  하루 3회 도전, 최고 점수·콤보·싱크로율은 `localStorage`에 저장됩니다.
- **광고** — `VITE_AD_MODE=mock`(기본) 또는 `adsense`. 배너는 결과 하단에만, 전환형 광고는
  미니게임 종료 → 요약 사이에 **90초 쿨다운**으로만 나옵니다. 설문·미니게임 도중에는 절대 끼어들지 않습니다.
  AdSense는 **클라이언트 ID + 슬롯 ID**가 모두 있을 때만 실제 슬롯을 그리고, 목업 모드·승인 전·
  광고 미충전 상태에서는 빈 광고 박스를 남기지 않고 자리를 숨깁니다.
  리워드(도전 +2 / 딥 인사이트 / 기록 보호막)는 **끝까지 시청했을 때만** 지급되고,
  로드 실패·AdBlock·타임아웃에는 "다시 시도 / 광고 없이 계속"으로 조용히 빠져나갑니다.
- **정책·안내 페이지** — 해시 라우터(`#/about`, `#/privacy`, `#/contact`)로 사이트 소개·이용안내,
  개인정보처리방침, 문의 안내를 제공합니다. 모든 화면에 공통 헤더 내비게이션과 푸터가 붙습니다.
  개인정보처리방침은 실제 localStorage 키와 AdSense 쿠키 범위만 기술하며, 없는 사업자·주소 정보는 넣지 않습니다.
  문의 창구는 운영자가 실제로 읽는 이메일(`hancum2@gmail.com`)을 주 창구로, 공개 저장소 이슈를 보조 창구로 쓸니다.
- **공유** — 결과 문구 복사와 `?c=` 도전장 링크 복사. 링크를 받은 사람의 랜딩에는
  친구의 MBTI · 주력 코드 · 최고 점수 · 싱크로율이 담긴 **「친구의 도전장」** 카드가 뜹니다.
  토큰은 base64url이고, 검증에 실패하면 아무것도 표시하지 않습니다(개인 식별 정보 없음).

## 미리보기

| 시작 화면 | 그림 장면 플레이 | 선택 직후 스파클 피드백 |
| --- | --- | --- |
| ![시작 화면](docs/02-landing-mobile.png) | ![그림 장면 플레이](docs/03-game-mobile.png) | ![스파클 피드백](docs/04-feedback-mobile.png) |

| 심층 화재경보 장면 (9 / 15) | 6초 성향 결단 챌린지 |
| --- | --- |
| ![심층 장면](docs/10-flash-scene.png) | ![6초 챌린지](docs/11-flash-challenge.png) |

| 라이트 결과 (이어하기 CTA) | 이어서 재개 (9 / 15) | 심층 결과 |
| --- | --- | --- |
| ![라이트 결과](docs/06-result-lite-full.png) | ![이어하기](docs/07-continued-game.png) | ![심층 결과](docs/09-result-deep-full.png) |

## 실행 방법

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # 타입 체크 + 프로덕션 빌드 (dist/)
npm run preview  # 빌드 결과 미리보기
npm test         # vitest (140개 테스트)
```

Node 20 이상을 권장합니다.

### 광고 모드 전환

`.env.example`을 `.env.local`로 복사한 뒤 값을 바꿉니다.

```bash
# 개발/미설정 기본값: 개발 중에만 목업 카운트다운 모달, 배포 빌드에서는 광고 자리를 숨김
VITE_AD_MODE=mock
npm run dev

# AdSense: 클라이언트 ID와 슬롯 ID가 모두 있어야 켜지고, 없으면 자동으로 mock으로 내려옵니다
VITE_AD_MODE=adsense
VITE_ADSENSE_CLIENT=ca-pub-0000000000000000
VITE_ADSENSE_SLOT=1234567890
npm run dev
```

광고 스크립트가 차단(AdBlock)되거나 로드에 실패해도 앱은 멈추지 않고 폴백 UI를 보여 줍니다.

## 배포 (GitHub Pages)

**라이브 주소: <https://mbti.hancum.com/>** (커스텀 도메인 · DNS: `mbti` CNAME → `kinam80.github.io`)
기본 GitHub Pages 주소 <https://kinam80.github.io/behavior-mbti-game/> 는 커스텀 도메인으로 자동 리다이렉트됩니다.

```bash
npm run deploy:gh-pages     # build → dist/ → gh-pages 브랜치 force push
```

- 워크플로(`.github/workflows/`)를 쓰지 않는 1줄 배포입니다. `scripts/deploy-gh-pages.mjs` 가
  orphan `gh-pages` 브랜치를 만들어 dist/ 를 그대로 올리고, `.nojekyll` 도 넣습니다.
- 커스텀 도메인은 `public/CNAME`(내용: `mbti.hancum.com`)으로 관리합니다. `vite build` 가 이를 `dist/CNAME` 으로
  복사하고, 배포 스크립트가 `gh-pages` 루트에 그대로 올립니다. GitHub 저장소 Settings → Pages 의
  Custom domain 값과 `gh-pages` 의 `CNAME` 파일이 다르면 도메인이 풀리니 둘을 같이 맞춰 주세요.
- `vite.config.ts` 의 `base` 는 `./`(상대 경로)이라 커스텀 도메인 루트(`/`)에서도, 예전
  `/behavior-mbti-game/` 하위 경로에서도 에셋이 깨지지 않습니다.
- 앱은 해시 라우터(`#/about`, `#/privacy`, `#/contact`)입니다. 그래서 `npm run build` 가
  `scripts/prerender-routes.mjs` 로 `dist/about/`, `dist/privacy/`, `dist/contact/` 정적 HTML 을 함께 만들어
  `/about` 같은 직접 주소도 **HTTP 200** 으로 응답하고 즉시 해시 화면으로 넘깁니다.
- `public/robots.txt`·`public/sitemap.xml` 이 빌드에 포함됩니다.
- **처음 한 번만**: 저장소 Settings → Pages → Source `Deploy from a branch`,
  Branch `gh-pages` / `/ (root)` → Save. (CLI: `gh api -X POST repos/Kinam80/behavior-mbti-game/pages -f 'source[branch]=gh-pages' -f 'source[path]=/'`)

### AdSense 심사 받기

1. **adsense.google.com** 에서 구글 계정(`hancum2@gmail.com`)으로 사이트 추가 → URL 에
   `https://mbti.hancum.com/` 입력.
2. 소유 확인은 **ads.txt 와 메타태그 둘 다** 이미 넣어 두었습니다 (게시자 ID `ca-pub-6398827381664797`).
   - `public/ads.txt` — `google.com, pub-6398827381664797, DIRECT, f08c47fec0942fa0`
     → `https://mbti.hancum.com/ads.txt`
   - `index.html` 의 `<head>` — `google-adsense-account` 메타 + `adsbygoogle.js` 로더(async·crossorigin).
     `scripts/prerender-routes.mjs` 가 같은 HTML 을 복사해 `/about/`·`/privacy/`·`/contact/` 에도 넣고,
     태그가 빠져 있으면 빌드를 실패시킵니다.
   - **가짜 publisher ID 는 넣지 마세요.** ID 가 나오기 전에는 ads.txt 를 만들지 않습니다.
3. 심사 신청 후 승인이 나면 `.env.local` 에 `VITE_AD_MODE=adsense`, `VITE_ADSENSE_CLIENT=ca-pub-…`,
   `VITE_ADSENSE_SLOT=…` 을 넣고 다시 `npm run deploy:gh-pages` 합니다. 승인 전에는 광고 자리가
   아예 그려지지 않으므로 빈 광고 박스가 생기지 않습니다.

## 화면 흐름

1. **시작 / 모드 선택** — 라이트(약 1~2분 · 8상황 · MBTI) 또는 심층(약 3분 · 15상황 · MBTI + 심층 코드)
   + 플레이 팁, 4축 안내, 16유형 미리보기, FAQ, 이용안내 링크
2. **플레이** — 상단 HUD(진행률 `3 / 8` + `에너지` `신뢰도` 게이지), 가운데 상황 카드(2~3문장 + 한 줄 단서),
   하단 3~4개 선택지. 선택하면 0.7초 마이크로 피드백 배너가 뜬 뒤 다음 상황으로 넘어갑니다.
3. **라이트 결과** — MBTI 4글자 + 행동 별칭 + 3줄 요약 + 축별 비율 + **유형 상세 해석(강점·주의점·실전 팁)**
   + 한 글자만 다른 이웃 유형 비교 + 전체 16유형 보기.
   아래 **「심층 모드로 이어서 정밀 분석하기 (7상황 추가)」** 버튼을 누르면 지금까지의 선택·점수·게이지를
   그대로 유지한 채 남은 7개 심층 상황으로 이어집니다(9/15부터 시작).
4. **심층 결과** — 주력 코드 + 단계 배지(`ST 4단계 · 강함`), **주력 코드 깊이 읽기(강점·그림자·실전 팁)**, 4개 코드 복합 성향 매트릭스(단계 + 강도 바),
   행동 근거 리포트 2~3줄, 딥 인사이트·궁합 카드(리워드), 공유(결과 문구 / 도전장 링크), 하단 배너, 면책 문구.
5. **성향 결단 챌린지** — 결과 상단의 **「🎮 내 성향 챌린지 도전하기」** 카드에서 시작.
   6초 타이머 · 실시간 콤보/싱크로율 · 5라운드 뒤 점수/등급(S~D)/싱크로율 요약,
   한 번 더 도전 · 결과로 돌아가기 · 공유. 친구의 도전장으로 들어왔다면 친구 기록과 비교해 줍니다.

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

채점에 쓰이는 필드(`prompt`, `mbtiDelta`, `deepDelta`, `evidenceTag`)는 그대로 두고,
화면에 그림을 그리는 필드만 더했습니다. 시각 메타데이터는 `src/data/scenarioVisuals.ts`에
분리되어 있어 점수 가중치를 건드리지 않고 장면·문구를 바꿀 수 있습니다.

```ts
export interface ChoiceOption {
  id: string;
  label: string;      // 결과 리포트·스크린리더용 전체 문장
  shortLabel: string; // 그림 버튼의 2~5단어 라벨
  icon: ChoiceIconId; // 2D 아이콘 키
  microFeedback: string;
  mbtiDelta: Partial<Record<MbtiAxis, number>>;
  deepDelta: Partial<Record<DeepCode, number>>;
  evidenceTag: string;
  resourceDelta?: { energy?: number; trust?: number };
}

export interface ScenarioNode {
  id: string;
  mode: "lite" | "deep";
  category: "crisis" | "resource" | "uncertainty" | "social" | "rule";
  headline: string;   // 화면에 크게 보이는 한 줄 캡션
  scene: SceneId;     // 2D SVG 장면 키 (15개 상황 = 15개 장면)
  bubble?: string;    // 장면 속 인물의 짧은 한마디
  prompt: string;     // 자료용 상세 설명 (게임 화면에는 노출하지 않음)
  choices: ChoiceOption[];
  clue?: string;
}
```

`DeepCodeResult`, `GameResult`는 설계도 정의와 동일합니다.

## 문제 은행 (총 802문항 · 모드마다 축당 50문항 이상)

| 모드 | 문항 수 | 한 판 출제 | 축 분포 (EI / SN / TF / JP) |
| --- | --- | --- | --- |
| 라이트 | 200 | 8 (축당 2) | 50 / 50 / 50 / 50 |
| 심층 | 200 | 15 (축당 3~4) | 50 / 50 / 50 / 50 |
| 어린이 | 201 | 10 (축당 2~3) | 50 / 50 / 51 / 50 |
| MZ | 201 | 12 (축당 3) | 50 / 51 / 50 / 50 |

- 출제는 `src/engine/sampler.ts`의 층화 추출(축별로 먼저 나눠 뽑고 마지막에 섞기)로 합니다.
- 낸 문항은 `localStorage`(`bc:quiz:drawn:v1`)에 모드별로 남겨 **한 바퀴(풀 전체)를 다 풀 때까지 다시 내지 않습니다**
  (v3.9.8 — 예전에는 최근 3판만 기억해 네 판째부터 겹쳤습니다). 그 축의 문항이 다 나갔을 때만 그 축의 가장 오래된
  문항부터 다시 쓰고, 네 축이 한 바퀴를 마치면 기록을 비워 새 바퀴를 시작합니다.
- 한 문항 안의 **보기 순서도 판마다 섞습니다**(첫 번째 보기가 늘 같은 쪽이면 답이 보이기 때문).
- 같은 그림이 한 판에 두 번 나오지 않도록 장면도 함께 겹치지 않게 고릅니다.
- 기존 15상황(`src/data/scenarios.ts`)과 어린이·MZ 22문항은 그대로 은행에 포함되어 있습니다.

### 기존 정밀 테스트 15상황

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
├── types/
│   ├── game.ts            # 데이터 모델 (설계도 인터페이스)
│   └── minigame.ts        # 챌린지 라운드·진행 상태·요약 타입
├── data/
│   ├── scenarios.ts       # 라이트 8 + 심층 7 시나리오(기존 문항, 채점 원본)
│   ├── pool/              # 문제 은행 802문항 (authoring + lite/deep/kids/mz)
│   ├── scenarioVisuals.ts # 상황 캡션·장면·선택지 라벨/아이콘 메타데이터
│   ├── mbtiProfiles.ts    # 16유형 한국어 별칭 + 3줄 요약
│   ├── deepCodes.ts       # 4개 코드 정의, 단계 라벨/해설
│   ├── deepInsight.ts     # 딥 인사이트 문장 + 궁합(최고/최악) MBTI 계산
│   ├── minigameRounds.ts  # 성향 결단 10 + 순간 판단 8 라운드 풀
│   └── miniGameVisuals.ts # 챌린지 라운드 장면·짧은 라벨·아이콘
├── engine/
│   ├── scoring.ts         # MBTI · 심층 코드 채점, 근거 추출, 공유 문구
│   ├── session.ts         # 진행 상태(모드·선택·게이지), 라이트→심층 이어하기
│   └── minigame.ts        # 챌린지 채점(콤보·스피드·실드), 등급, 라운드 구성
├── components/
│   ├── Landing.tsx        # 시작 / 모드 선택 / 친구의 도전장
│   ├── SceneArt.tsx       # 19개 2D SVG 장면 렌더러 (인물·소품·배경)
│   ├── ChoiceIcon.tsx     # 39개 선택지 픽토그램 세트
│   ├── GameScreen.tsx     # 장면 스테이지 · 그림 선택지 · 스파클 피드백
│   ├── ResultScreen.tsx   # 결과, 챌린지 CTA, 딥 인사이트, 공유, 배너
│   ├── MiniGameScreen.tsx # 5라운드 플레이 + 결과 요약
│   └── AdOverlay.tsx      # 전환형/리워드 광고 모달, 배너, 리워드 버튼(폴백)
├── lib/
│   ├── clipboard.ts       # 클립보드 복사 (fallback 포함)
│   ├── storage.ts         # localStorage 안전 래퍼 + 도전 횟수/기록/쿨다운
│   ├── adManager.ts       # 광고 설정·90초 쿨다운·리워드 완료 판정·AdSense 로더
│   └── share.ts           # 도전장 토큰 인코딩/검증, 공유 링크
├── App.tsx
└── styles.css
```

```
public/                    # robots.txt, sitemap.xml (빌드에 그대로 포함)
scripts/
├── prerender-routes.mjs   # 빌드 후처리: /about·/privacy·/contact 정적 HTML(HTTP 200 → 해시 이동)
└── deploy-gh-pages.mjs    # build → dist/ → gh-pages 브랜치 force push
```

## 🗺️ 태린이 지도 (아이들 놀이터)

`#/taerin` — 가운데 세로 길을 따라 마을 카드가 좌우로 놓인 지도입니다. 지도 위에는 실제 녹음된
동물 소리, 주간 왕관 리그, 내가 꾸민 아바타가 함께 있습니다.

| 화면 | 주소 | 내용 |
| --- | --- | --- |
| 지도 | `#/taerin` | 마을 카드 · 오늘의 명찰 · 명예의 명판 · 👑 주간 왕관 리그 · 내 아바타 |
| 내 아바타 | `#/taerin-avatar` | 헤어·눈·입·옷·색·소품·피부·배경을 골라 만드는 파츠 조합형 SVG 아바타 |
| 독서실 | `#/taerin-study` | 계단식 난이도 연습 + 명예의 명판 + 주간 리그 |

### 소리는 실제 녹음 음원(CC0)입니다

`public/taerin-audio/` 에 고양이 야옹·강아지 멍멍·코끼리 뿌오·고릴라 우우·썰매 종소리·짤랑·뿌우
mp3 7개(합계 약 98KB)가 들어 있습니다. 모두 **CC0(퍼블릭 도메인)** 이라 출처 표기 없이 상업적으로도
쓸 수 있고, 원본·작가·편집 내역은 `public/taerin-audio/README.md` 에 적어 두었습니다.
예전의 WebAudio 오실레이터(삐빅 전자음)는 없앴고, 어른 캐릭터 대사는 브라우저 음성 합성
(`speechSynthesis`, ko-KR — 음성을 못 쓰면 짤랑 효과음)으로 읽어 줍니다.

### 🌦️ 실시간 시계 · 24시간 하늘 · 날씨 · 길 위의 소리 (2026-12-10)

3D 마을은 이제 **지금 시각**에 맞춰 하늘과 소리가 바뀝니다.

| 무엇 | 어떻게 |
| --- | --- |
| 🕕 작은 시계 | 위쪽 가운데 배지에 `🌇 오후 6:12`처럼 한국 현재 시각 + 날씨 아이콘이 1초마다 흐릅니다 |
| 24시간 하늘 | 새벽(05~07) 보라·분홍 여명 · 낮(07~17) 화창+해 · 노을(17~19) 주황·금빛 · 밤(19~05) 남색 하늘 + 달·별 |
| 밤의 마을 | 건물 창문 불빛과 가로등이 켜지고, 해·달이 하늘을 가로질러 오릅니다 |
| 날씨 | 5분마다 맑음·바람·비가 바뀝니다 — 구름이 바람에 흘러가고, 비가 오면 3D 빗줄기가 보슬보슬 내립니다 |
| 미리보기 | 시계 배지를 누르면 `맑음·바람·비`와 `새벽·낮·노을·밤`을 바로 볼 수 있습니다(기본은 실제 시각·날씨) |
| 🔊 음량 | 위쪽 🔊 을 누르면 0~100% 슬라이더 + 음소거 판이 열립니다(localStorage 저장, 기본 50%) |

**길 위의 소리 6종** — 모두 `public/taerin-audio/town/` 의 CC0 녹음 음원입니다.

- 🎵 배경음악(`bgm-loop.mp3`, 18초 루프) · 👟 아스팔트 발자국 · 🌿 풀밭 발자국 · 🚗 지나가는 차 · 🌧️ 비 · 🍃 바람
- **발자국은 아바타가 실제로 걸을 때만** 납니다. 돌길·차도·인도·건물 앞 오솔길이면 `step-road`,
  잔디·풀밭이면 `step-grass` 로 부드럽게 바뀌고, 멈추면 약 0.1초 만에 사라집니다(`taerinWorldSurface`).
- 차 소리는 **지나가는 차가 내 자리에 가까울수록** 커지고 멀어지면 0 이 됩니다(`trafficNear`).
- 내부 균형은 BGM 0.25 · 발자국 0.25 · 차/비/바람 0.20 — 기본 50% 에서도 하나도 시끄럽지 않습니다.
- Web Audio 로 **끊김 없이 반복**하고(`taerinWorldMix`), 모바일 자동 재생 잠금은 첫 손가락이 닿을 때 풉니다.
- 음량·음소거는 동물·종소리 효과음(`taerinTownAudio`)에도 같은 값으로 걸립니다.

### 👑 주간 리그 · 왕관 · 별

- 이번 주(월~일) 독서실 점수 **합계**로 1·2·3등 → 금색·은색·동색 왕관.
- 같은 사람이 연속 1위면 금색 왕관 위에 **별 +1**(2주 연속 별 2…).
- **별 5개 → 빨간 별 1개**로 승급.
- 서버: `GET /api/taerin/league` (지도는 `GET /api/taerin/boards` 안에 함께 받습니다).

### 🧑‍🎨 아바타와 접속 키

- 로그인 없음: **닉네임 + 자기만의 접속 키**로 `POST /api/taerin/avatar/save` / `load`.
- 키는 서버 SQLite 에 PBKDF2-SHA256 해시로만 남습니다. 닉네임이 이미 있으면 키가 맞아야 바꿀 수 있습니다.
- 태린 전용(왕관·한복·날개·별머리띠)은 서버 환경변수 **`TAERIN_ADMIN_KEY`**(기본값은 서버에만)로
  인증해야 해금됩니다. 프론트 코드에는 키 값이 없습니다.
- 지도 위에서는 저장한 아바타가 이름표와 함께 길을 걷습니다.

### 🌲 마을 외곽 채집·낚시·사냥 · 🔨 공동 작업실 (2026-12-12, v3.1.0)

| 화면 | 주소 | 내용 |
| --- | --- | --- |
| 외곽 필드 | `#/taerin-field?zone=forest` | 속삭임의 숲 & 호수 — 나무·덤불·낚시 (입문) |
| | `#/taerin-field?zone=mountain` | 거친 돌산 & 광산 — 돌·철·구리·수정 (중급) |
| | `#/taerin-field?zone=ruins` | 고대 유적 외곽 — 금광석·고철·마력 수정 (상급) |
| 공동 작업실 | 마을 `🔨` 문 앞 | 1차 가공 → 가구·전자제품·간식 제작, 만든 가구는 내 집 가방으로 |
| 획득 경로 | 모든 아이템 상세 | 채집·사냥·제작·상점 + 하위 재료 역추적 + `[📍 길 안내]`(핀·바닥 화살표) |

서버는 `office-server-v2` 의 `/api/taerin/craft/{master,state,gather,hunt,process,build,eat}`.
자세한 내용: [docs/TAERIN_STAGE2.md](docs/TAERIN_STAGE2.md)

### ⭐ 별 · 📅 출석부 · 💌 우체통 · 🏠 마이홈 (2026-12-10)

| 화면 | 주소 | 내용 |
| --- | --- | --- |
| 마이홈 | `#/taerin-home` | 벽지·바닥·가구(6×3 자리)·주크박스 BGM, 자동 저장, 별 상점 |
| 친구 집 구경 | `#/taerin-home?who=닉네임` | 구경만(수정 불가) — 친구 집 BGM도 들려요 |

- **별(⭐)은 어렵게 모입니다.** 출석 하루 1개(7일 연속 +3), 건물 첫 이용은 평생 1개씩(최대 4개),
  학교 12문제 만점·독서실 최고 단계·휴게실 1등 업적은 **하루 합쳐 3개**까지.
- 별은 상단 유리 바 `⭐ n`(출석 달력)과 📮(새 편지 배지)에서 씁니다. 별이나 선물을 얻으면
  화면 어디서든 같은 ⭐ 축하 팝업(짤랑 소리)이 뜹니다.
- **아이템은 공짜로 다 주지 않습니다.** 학교·독서실·휴게실·색깔 마을마다 파는 것이 다르고,
  벽지·바닥·음악은 '집 꾸미기 가게'에 있습니다. 별 2~5개라 며칠 모아야 하나를 삽니다.
- **편지**는 아바타를 만든 닉네임끼리. 내 아이템 하나를 선물로 동봉할 수 있고, 받는 사람이
  '선물 받기'를 눌러야 그 사람 가방에 들어갑니다(보낼 때 내 가방에서 빠짐).
- **BGM 4곡은 직접 만든 오리지널 연주곡**(보컬 없음, `public/taerin-audio/bgm/README.md`).
  유저가 자기 파일을 올리는 기능은 없습니다 — 저작권·애드센스 안전.

### 📊 방문자 통계 (관리자 전용, 2026-12-12)

지금 몇 명이 놀고 있는지·오늘 몇 명이 왔는지는 **관리자만** 봅니다. 일반 방문자에게는 단추 자체가
보이지 않고, 서버도 관리자 키 없이는 숫자를 주지 않습니다.

| 무엇 | 어떻게 |
| --- | --- |
| 지금 접속자 | 각 화면이 35초마다 `POST /api/taerin/presence/ping` — 마지막 ping 이 **90초 안**인 세션 수 |
| 오늘 방문자 | 한국 시간(KST) 하루 동안 들어온 **서로 다른 세션 수** |
| 오늘 조회수 | 화면을 열 때마다(화면 이동·새로고침 포함) 한 번 |
| 보는 곳 | 3D 마을 오른쪽 위 유리 바의 **📊** — 관리자 아바타(`관리자`·태린 전용 키)일 때만 보입니다 |
| 통계 API | `GET /api/taerin/presence/stats` — `X-Admin-Pass` 헤더(아바타·옷장과 같은 관리자 키). 없으면 401, 틀리면 403, 8회 실패하면 60초 429 |

- 창에는 지금 접속·오늘 방문자·오늘 조회수, 누적 아바타 수, 활성 초대 방(마을·휴게실),
  오늘 많이 본 화면, 최근 7일 방문자 막대가 나옵니다(열려 있는 동안 15초마다 새로 읽음).
- ping 은 **조용합니다** — 서버가 꺼졌거나 광고 차단기가 막아도 화면·소리·걷기에 아무 일도 없습니다.
- 서버는 `runtime/taerin_presence.sqlite3` 에 하루+세션 한 줄로 남기고, 60일이 지난 줄은 지웁니다.
  아바타·명찰 DB(`taerin.sqlite3`)와 파일을 나눠 ping 이 기록 잠금을 잡지 않게 했습니다.
- 통계 전용으로 더 긴 열쇠를 쓰려면 서버 환경변수 `TAERIN_STATS_KEY`(또는 `office_config.json` 의
  `taerin.stats_key`)를 넣습니다. 기본 관리자 키도 그대로 열립니다.


## 테스트

```bash
npm test
```

140개 테스트가 다음을 검증합니다.

- **MBTI 채점** (`src/engine/scoring.test.ts`): 축 누적, 승자-점수 일치, 동점 처리(직전 선택 / 기본값), 비율 범위, 16유형 프로필
- **심층 코드 단계**: 정규화→단계 경계값, 코드별 5단계 도달, 정렬, 원점수가 같아도 일관성이 높으면 상위 단계, 보너스 계산
- **라이트 → 심층 이어하기** (`src/engine/session.test.ts`): 선택·점수·게이지 보존, 9번째 상황부터 재개, 라운드 번호 연속성, 15상황 결과
- **근거 추출**: 2~3줄, 상위 코드만 사용, 라운드 중복 없음
- **데이터 정합성** (`src/data/scenarios.test.ts`): 8+7 구성, id 중복, 선택지 수, 카테고리 5종, 문장 길이, MBTI 8글자 균형, 코드별 최대치 균형
- **챌린지 엔진** (`src/engine/minigame.test.ts`): 5라운드(3+2) 구성, 같은 seed 재현성, 기본100+스피드60, 콤보 0.1씩·최대 ×3, 오답/시간초과 콤보 리셋, 보호막 1회, 싱크로율, S~D 등급 경계, 만점 900
- **도전 횟수·저장** (`src/lib/storage.test.ts`): 하루 3회, 소진 시 쿨다운, 쿨다운 후 무료 1회, 날짜 변경 리셋, 리워드 상한, 깨진 JSON/저장 실패 방어, SSR(null storage) 폴백
- **광고 정책** (`src/lib/adManager.test.ts`): mock/adsense 설정 해석, 90초 쿨다운, 리워드 completed/canceled/failed, 예외·타임아웃 폴백, force 옵션
- **공유 링크** (`src/lib/share.test.ts`): 인코딩 왕복, URL-safe 문자, 손상/조작 토큰, MBTI·코드·점수·싱크로율 검증, 링크 생성
- **2D 장면 메타데이터** (`src/data/scenarios.test.ts`): 15개 상황의 한 줄 캡션·고유 장면, 선택지 2~5단어 라벨·아이콘, 라벨 중복 없음
- **장면 아트** (`src/components/SceneArt.test.tsx`): 15개 장면 SVG 렌더, 선택지 아이콘 도형 렌더
- **화면 렌더링** (`src/components/render.test.tsx`): 랜딩(도전장 유/무)/그림 장면·긴 문단 미노출/선택 직후 스파클·자원 변화/라이트·심층 결과/챌린지 CTA/횟수 소진 안내/딥 인사이트 잠금·해제/미니게임 첫 라운드/요약/유형 상세·이웃 유형/광고 슬롯 숨김
- **정책 페이지** (`src/components/pages.test.tsx`): 소개·이용안내, 개인정보처리방침(localStorage 키·AdSense 쿠키 링크·문의 이메일 mailto), 문의 안내(이메일 주 창구·GitHub 이슈 보조 창구), 지어낸 이메일·사업자번호 부재, 공통 헤더·푸터
- **해시 라우터** (`src/lib/router.test.ts`): 경로 해석·별칭·알 수 없는 경로 폴백
- **실제 클릭 흐름** (`src/App.test.tsx`, jsdom): 라이트 진단 8상황 → 결과 → 챌린지 5라운드 → 목업 전환 광고 → 요약, localStorage 기록, 공유 링크 진입, 리워드 완료/취소, 해시 경로로 정책 페이지 이동

## 확장 포인트

- **광고**: `src/lib/adManager.ts`의 `resolveAdConfig`와 `src/components/AdOverlay.tsx`만 손보면 됩니다.
  전환형 쿨다운(`AD_INTERSTITIAL_COOLDOWN_MS`)과 리워드 지급 시점(`runRewardedAd`)이 한곳에 모여 있습니다.
- **챌린지 라운드 추가**: `src/data/minigameRounds.ts`에 같은 형태로 추가하면 5라운드 선정에 자동 반영됩니다.
  라운드 수·제한 시간·배점은 `src/engine/minigame.ts`의 `MINI_GAME_RULES`에서 조정합니다.
- **공유 페이로드 확장**: `src/lib/share.ts`의 `SharedChallenge`에 필드를 더하고 `parseChallenge` 검증도 함께 넓히세요.
- **코드 추가**: `DeepCode` 유니온과 `DEEP_CODE_INFO`에 항목을 더하면 매트릭스·단계 계산이 그대로 따라갑니다.
- **시나리오 추가**: `src/data/scenarios.ts`의 `LITE_SCENARIOS` / `DEEP_SCENARIOS`에 같은 형태로 추가하면
  진행 순서·진행률·채점이 자동으로 반영됩니다.

## 면책

이 결과는 의학적·심리학적 진단이 아닙니다. 게임 안에서 관찰된 선택 단서를 바탕으로 만든 성향 프로파일이며,
같은 사람도 상황과 컨디션에 따라 다른 단계가 나올 수 있습니다.

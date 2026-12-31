# 🧩 v3.18.3 — 첫 화면 질문 1번 바로 노출

2027-01-01. `https://mbti.hancum.com/` 은 누적 `hub_view` 9세션(12회) → `test_start` 0건이 유일한 핵심 병목이었습니다.
v3.18.2의 큰 시작 버튼(`1분 만에 가볍게 시작하기 →`)은 한 번 더 눌러야 질문이 보여서 이탈이 컸습니다.
그래서 첫 화면(2D 테스트 허브) 맨 위 히어로 카드에 **가벼운 행동 MBTI(라이트 8문항)의 실제 질문 1번과 보기 3개를 바로** 띄우고,
보기를 하나 누르면 **곧바로 질문 2번(진행률 2 / 8)** 으로 들어가게 했습니다.

## 바뀐 것

1. **히어로 = 질문 1번** (`src/components/Landing.tsx` · `.hero-start`, `.hero-q1-*`)
   - `가벼운 행동 MBTI · 질문 1 / 8` + 한 줄 배지 + 질문 제목(`headline`) + 상황 설명(`clue`) +
     보기 3개(`shortLabel` + `detail`, A/B/C 키) + `하나를 고르면 바로 질문 2번으로 이어져요 · 정답은 없어요`.
   - 보기 버튼 높이 `min-height: 52px`(≥44px), `width: 100%`, `:focus-visible`·`prefers-reduced-motion` 대응.
   - 질문이 아직 없는 정적 렌더(테스트의 단독 `Landing` 렌더)에서는 예전 큰 시작 버튼이 그대로 자리를 지킵니다.
2. **보기 클릭 → 질문 2번(2 / 8)** (`src/App.tsx` · `handleHeroChoose`, `src/engine/session.ts` · `startLiteFromHero`)
   - 허브가 보일 때 `drawQuiz("lite")` 로 8문항을 한 번 뽑고, `heroSequence[0]` 을 질문 1번으로 보여 줍니다.
   - 보기를 고르면 **그 문항 그대로** `createSession("lite", sequence)` + `answerChoice` 로 1번 답변을 채워
     `session` 으로 바로 전환합니다 → 별도 시작 화면 없이 질문 2번(`2 / 8`, `STEP 2`), 1번 문항은 2~8번에 다시 나오지 않습니다.
   - 퍼널 `test_start`(`mode: light`) 는 이 순간 **정확히 1회** 발송. `?qa=1`·관리자 점검 접속은 기존 `isQaVisit` 규칙대로
     `qa: true` 로 실려 집계에서 빠집니다. `hub_view` 는 세션당 1회 그대로.
3. **그대로 유지한 것**
   - 6종 테스트 카드(행동·심층·어린이·MZ·색깔·서바이벌), `🏘️ 3D 태린이 지도 놀러가기` 배너(`#/taerin`),
     `#/world`·`?view=world`·`?room=` 직접 진입, `/about`·`/privacy`·`/contact`, 6단계 퍼널과 관리자 `📊` 통계창.
4. **검증**
   - `npm test` — 새 `src/taerinV3183.test.tsx` 11건 포함 전체 1,383건 통과.
   - `npm run build` 통과.
   - 라이브 `https://mbti.hancum.com/?qa=1` — 데스크톱 1280×720 · 모바일 390×844 에서
     스크롤 없이 질문 1번·보기 3개 노출, 보기 클릭 → `2 / 8` · `test_start(light)` 1회 · 콘솔/페이지 오류 0건,
     3D 메뉴 버전 배지 `v3.18.3`.

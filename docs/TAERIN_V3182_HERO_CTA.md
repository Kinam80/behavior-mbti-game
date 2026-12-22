# ⚡ v3.18.2 — 첫 화면 대표 테스트 즉시 시작 · 3D 지도 배너 아래로

2026-12-22. `https://mbti.hancum.com/` 첫 화면에서 2D 테스트 시작(`test_start`) 전환을 끌어올리려고
맨 위 히어로 영역에 **1분 대표 테스트(`가벼운 행동 MBTI` · 라이트 모드)** 의 큰 즉시 시작 버튼을 올리고,
`🏘️ 3D 태린이 지도 놀러가기` 배너는 테스트 허브 아래로 한 단계 내렸습니다.

## 바뀐 것

1. **대표 테스트 즉시 시작 CTA** (`src/components/Landing.tsx` · `.hero-start`)
   - 히어로 문구 바로 아래에 `1분 대표 테스트 · 무료 · 가입 없음` + `가벼운 행동 MBTI` + 한 줄 설명 +
     큰 버튼 `1분 만에 가볍게 시작하기 →`(라이트 모드 · 8문항 · 약 1~2분).
   - 버튼은 기존 `onStart("lite")` 를 그대로 불러 **바로 1번 문제(1 / 8)** 로 들어갑니다.
     퍼널 `test_start`(`mode: light`) 도 기존 경로 그대로 남습니다.
2. **`🏘️ 3D 태린이 지도 놀러가기` 배너는 아래로 한 단계**
   - 기존: 히어로 → 3D 배너 → 6개 테스트 카드.
   - 변경: 히어로 → 대표 테스트 즉시 시작 → 6개 테스트 카드 → **3D 배너** → 플레이 팁…
   - 배너는 삭제하지 않았고 `#/taerin` 링크·문구·스타일 그대로입니다.
3. **그대로 유지한 것**
   - 6종 테스트 카드(행동·심층·어린이·MZ·색깔·서바이벌), `#/world`·`?view=world`·`?room=` 호환,
     `hancum-track.js` 연동, 6단계 퍼널(`hub_view` → `test_start` → `test_complete` →
     `result_share` / `result_card_save` → `world_enter`), 관리자 `📊` 퍼널 통계창.
4. **CSS** (`src/styles.css` · `.hero-start*`)
   - 모바일 390px·데스크톱 1280px 모두 첫 화면(fold) 안에 버튼이 또렷이 보이도록 `min-height: 64px`,
     `width: 100%`, `clamp()` 글자 크기, `prefers-reduced-motion` 대응.

## 검증
- `npm test` — 새 `src/taerinV3182.test.tsx` 포함 전체 통과.
- `npm run build` 통과.
- 라이브 `https://mbti.hancum.com/?qa=1` — 데스크톱 1280×800 · 모바일 390×844
  스크린샷(`/workspace/downloads/analytics-improve-20261222/`), 즉시 시작 버튼 클릭 → 1번 문제 진입,
  콘솔 오류 0건, 가로 스크롤 없음, 3D 메뉴 버전 배지 `v3.18.2`.

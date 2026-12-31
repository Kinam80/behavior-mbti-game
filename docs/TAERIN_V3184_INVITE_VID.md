# 🔗 v3.18.4 — 결과 초대 링크 `?r=모드:유형` · 공유 링크 버그 수정 · 익명 `vid`

2027-01-01. 직전 `v3.18.3`(첫 화면 질문 1번 바로 노출)에 이어 **재방문·공유 장치 1순위 3가지**를 붙였습니다.
비용 0원 — GitHub Pages 정적 파일 + localStorage + URL 파라미터 + 기존 `POST api.hancum.com/api/taerin/funnel` 만 씁니다.
로그인·회원가입·이름·이메일·IP 수집 없음.

## 1. 공유 링크 버그 수정 — `#/light` · `#/deep` 별칭 (`src/lib/router.ts` · `src/App.tsx`)

- 기존 6종 결과 화면의 공유 링크는 `https://mbti.hancum.com/#/<mode>` 맨 주소였고, 라우트 별칭 표에 `light`·`deep` 이 없어 **`#/light`·`#/deep` 이 home(허브)으로 빠졌습니다.**
- `ROUTES` 에 `light` · `deep` 을 더하고 별칭(`lite`·`lite-mode`·`precision`)을 붙였습니다.
  - `#/light` → 행동 MBTI(라이트 8문항) **1번 문제**가 바로 열립니다(`test_start(light)` 1회).
  - `#/deep` → 심층 MBTI(15문항) **1번 문제**가 바로 열립니다(`test_start(deep)` 1회).
  - `← 처음으로` → 2D 허브 복귀. `다시 해 보기`(처음부터) → 같은 테스트를 새로 시작.
- `#/kids`·`#/mz`·`#/survival`·`#/taerin-color`·`#/world`·`?view=world`·`?room=`·`/about`·`/privacy`·`/contact` 는 그대로.

## 2. 결과 초대 링크 `?r=<mode>:<type>` + 첫 화면 슬림 배너 (`src/lib/invite.ts` · `Landing.tsx` · `App.tsx`)

- 결과 공유 링크가 **결과를 링크 안에** 담습니다: `https://mbti.hancum.com/?r=light:INTJ&utm_source=share`
  - `<mode>` ∈ `light` `deep` `kids` `mz` `color` `survival` (6종), `<type>` ∈ 16가지 MBTI 네 글자(그 모드 결과 표에 실제로 있는 키만).
  - 검증: 모드 허용 목록 + 유형 화이트리스트 + 정규식(`^[a-z]{2,8}:[A-Z]{4}$`) 통과만 인정, 어긋나면 **조용히 null**(`?c=` 도전장과 같은 원칙). 이름·연락처 등 개인정보 0건.
  - 적용 화면: 행동·심층(`ResultScreen`), 어린이·MZ(`ModeResultScreen`), 색깔(`ColorMbtiScreen`), 서바이벌(`SurvivalFlow`).
    결과 표 밖 유형이면 옛 `#/<mode>` 주소로 조용히 물러섭니다. 기존 `?c=` 도전장 링크·공유 창 흐름은 그대로.
- `?r=` 로 들어온 사람의 첫 화면 **맨 위에 아주 슬림한 한 줄 배너**(높이 42px): `친구가 ENFP 나왔대요! 나는 뭐 나올까?`
  - `[나도 해보기 →]` — **클릭할 때만** 그 모드를 시작합니다(자동 시작 없음). 좁은 폰에서는 모드 칩·문구 대신 `→` 하나.
  - `✕` — 오늘 하루만 숨김(`mbti:invite_dismiss:v1`, 날짜+초대 값만 · 다른 초대는 다시 보임).
  - 질문 1번·보기는 모바일 390×844 · 데스크톱 1280×720 모두 **스크롤 없이 첫 화면(fold) 안**에 그대로(보기 4개 최악의 경우도 확인).
  - 도전장(`?c=`)이 함께 있으면 도전장이 먼저(초대 배너는 숨김).
- 퍼널 `ref`: `?r=` 이 화이트리스트를 통과하면 `share` 로 셉니다(기존 `?c=` → `share`, `?room=` → `room`, `utm_*` → `utm_<값>` 그대로).

## 3. 익명 영구 방문자 id `vid` (`src/lib/visitorId.ts` · `lib/taerinFunnel.ts` · `office-server-v2`)

- `localStorage["mbti:vid:v1"]` 에 **무작위 영문 소문자·숫자 20자**를 처음 한 번 만들어 계속 씁니다(개인정보 아님).
  기존 `taerin:presence:v1` 세션 id 는 날마다 새로 → 7일 재방문율을 잴 수 없었던 문제를 해결.
- 퍼널 페이로드에 `vid` 필드를 함께 보냅니다. `?qa=1`·자동화·관리자 접속은 기존대로 `qa: true`(집계 제외).
- 서버(`Kinam80/office-server-v2` `d495a51`): `POST /api/taerin/funnel` 이 `vid` 를 받아 저장(`clean_vid` — 16~32자 소문자·숫자만, 아니면 버림),
  `funnel_summary`·통합 대시보드 퍼널 카드에 **영구 방문자 수 · D1(다음 날) · D7(7일 안) 재방문**을 더했습니다.

## 검증

- `npm test` — 새 `src/taerinV3184.test.tsx` 29건 포함 **111파일 1,412건 통과**.
- `npm run build` 성공(타입 검사 포함).
- 라이브 `scripts/live_check_v3184.py` — 데스크톱 1280×720 · 모바일 390×844에서 `?r=light:INTJ&qa=1` 배너·질문 1번 fold,
  `ref=share`·`qa:true`·`vid` 포함, `#/light`·`#/deep` 바로 열림, ✕ 닫기·새로고침 뒤 vid 유지, 콘솔·네트워크 오류 0건.

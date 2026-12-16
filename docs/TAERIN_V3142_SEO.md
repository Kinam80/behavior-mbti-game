# 🔍 v3.14.2 — 네이버·구글 검색 SEO · 대표 썸네일 · 파비콘

2026-12-16. `행동mbti` 같은 검색에서 `mbti.hancum.com` 이 **회색 지구본 아이콘**과 **딱딱한 내부 용어** 대신,
눌러 보고 싶은 제목·설명·대표 썸네일·브랜드 아이콘으로 보이게 정리했습니다.

## 1. 무엇이 문제였나

| 항목 | 변경 전 | 문제 |
| --- | --- | --- |
| 파비콘 | `<link rel="icon" href="data:image/svg+xml,...">` 인라인 데이터 URI | 검색엔진이 파일로 읽지 못해 **회색 지구본** |
| 대표 썸네일 | `og:image` 없음 · `twitter:card` = `summary` | 검색·공유 카드에 **그림이 아예 없음** |
| 제목 | `행동 MBTI 게임 · 태린이 지도 — 무료 행동 기반 성향 테스트 \| Behavior Code` | 내부 이름(`태린이 지도`)이 앞에 오고 길어서 잘림 |
| 설명 | `LG·UT·ST·AN 심층 성향 코드…` | 처음 보는 사람에게 의미 없는 내부 용어로 시작 |
| 구조화 데이터 | 없음 | 검색엔진이 이 사이트를 '게임/웹앱'으로 인식하지 못함 |
| 사이트맵 | `lastmod` 2026-12-06~10 | 오래된 문서로 판단 |

## 2. 변경 후

### 제목·설명
- `<title>` = `행동 MBTI 테스트 — 설문 없이 상황 선택으로 보는 무료 16유형 성격 검사`
- `description` = `지루한 O/X 설문 대신 3D 마을에서 펼쳐지는 상황 선택으로 진짜 내 성격을 알아보세요. 행동 MBTI·심층 성향·어린이 동물·MZ 센스·AI 서바이벌 테스트까지, 회원가입·설치 없이 무료로 바로 시작!` (110자)
- `og:title` / `og:description` / `twitter:title` / `twitter:description` 도 같은 톤.
- 앱이 화면에서 바꾸는 제목도 같은 문구로 맞췄습니다 — `src/lib/router.ts` 의 `ROUTE_TITLES.home` · `ROUTE_DESCRIPTIONS.home`.
- 키워드는 `행동 MBTI 테스트`·`상황 선택 성격 검사`·`무료 MBTI 테스트` 를 앞세우고 `태린이 지도`·`색깔 MBTI` 는 뒤로.

### 대표 썸네일 `og:image`
- `public/og-image.png` — **1200×630 PNG**, `https://mbti.hancum.com/og-image.png` 절대 URL.
- 구성: 왼쪽에 큰 제목 `행동 MBTI 테스트` + `설문 없이, 상황 선택으로 보는 무료 16유형 성격 검사` + `무료 / 회원가입 없음 / 3D 마을` 칩,
  오른쪽에 **실제 3D 마을 플레이 화면**(노을·간판·집·캐릭터)을 둥근 액자로. 액자 위 `실제 플레이 화면` 배지.
- 화면 캡처의 검사용 이름표(`나 테스트`)는 길 색으로 지워 마케팅 카드에 검사 흔적이 남지 않게 했습니다.

### 파비콘 세트 (모두 실제 파일 · 절대 URL 로 연결)
| 파일 | 크기·용도 |
| --- | --- |
| `public/favicon.ico` | 16/32/48/64 멀티사이즈 (구글 권장 48 포함) |
| `public/favicon.svg` | 벡터(선명한 모든 배율) |
| `public/favicon-64.png` | 64×64 |
| `public/icon-192.png` | 192×192 (안드로이드·매니페스트) |
| `public/icon-512.png` | 512×512 |
| `public/apple-touch-icon.png` | 180×180 (iOS 홈 화면) |
| `public/site.webmanifest` | 이름·테마색·192/512 아이콘 |

- 아이콘 도안: 보라 그라데이션 둥근 사각형 + **흰 지도 핀**(가운데 구멍). 16px 로 줄여도 '지도 핀'으로 읽히도록 얼굴 대신 구멍을 넣었습니다(16px 확대 미리보기로 확인).

### 구조화 데이터(JSON-LD)
- `WebSite` — 이름 `행동 MBTI 테스트 · 태린이 마을`, 대체 이름(행동 MBTI·태린이 지도·Behavior Code), `ko-KR`, 발행처 `한컴 HANCUM`.
- `WebApplication` — `GameApplication`, `offers price 0 KRW`, `isAccessibleForFree: true`, `image`/`screenshot` = og-image, `featureList` 6종.

### 그 밖
- `sitemap.xml` — 14개 주소 `lastmod` 를 **2026-12-16** 으로, 대표 썸네일은 **이미지 사이트맵**(`xmlns:image`)으로도 알림.
- `robots` 메타에 `max-image-preview:large` 추가 → 네이버·구글이 썸네일을 크게 보여 줍니다.
- `scripts/prerender-routes.mjs` — 하위 정적 페이지(`/kids/` 등 16개)도 `twitter:title` 을 각 페이지 제목으로 바꾸도록 보완(v3.14.2).

## 3. 검증

| 검증 | 결과 |
| --- | --- |
| `npm test` | **95파일 1,124건 통과** (신규 `src/taerinV3142.test.ts` 14건 포함) |
| `npx tsc --noEmit` · `npm run build` | 통과 (정적 페이지 16개 생성) |
| 새 테스트가 보는 것 | 제목·설명·og·twitter 문구, og:image 1200×630 실측(파일 헤더), ico 헤더(16/32/48/64), 192·512·180·64 PNG 실측, 매니페스트, JSON-LD 파싱, sitemap lastmod·이미지 사이트맵, prerender 의 twitter:title |
| 라이브 확인 | `https://mbti.hancum.com/` 의 `<title>`·`og:image`(200, image/png, 1200×630)·`favicon.ico`(200)·`icon-192/512`·`apple-touch-icon`·`site.webmanifest` 200 |

## 4. 남은 점(사실대로)
- 검색엔진이 새 제목·설명·아이콘을 **실제로 보여 주기까지 재수집 시간이 필요**합니다(보통 며칠~몇 주).
  구글 서치 콘솔·네이버 서치어드바이저에서 `https://mbti.hancum.com/` URL 검사 → 색인·수집 요청을 하면 더 빨라집니다.
- 네이버는 사이트 아이콘(파비콘)을 자체 기준으로 다시 그리거나 늦게 반영할 수 있습니다.
- 검색 순위는 제목·썸네일만으로 오르지 않습니다 — 콘텐츠·방문자 체류·외부 링크가 함께 쌓여야 합니다.

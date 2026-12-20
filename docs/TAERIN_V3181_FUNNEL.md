# 📈 v3.18.1 — 방문자 행동 퍼널 로그 · 관리자 📊 퍼널 요약

2026-12-20. 사용자가 유입된 1명이라도 **어디서 들어와 무엇을 누르고 어디서 나가는지** 익명으로
쌓아 개선의 근거로 쓰도록, `mbti.hancum.com` 에 **행동 퍼널 로그(Funnel Analytics)** 를 붙였습니다.
수집·집계는 사무실 서버(`api.hancum.com`)의 **한컴 통합 분석**(`data/site_analytics.jsonl`)으로
같이 흘러가고, 다른 한컴 사이트(`hancum.com`·`play.hancum.com`·`kids.hancum.com`·`tools.hancum.com`·
`game.hancum.com`·`resume.hancum.com`)도 같은 파일에 쌓입니다.

## 1. 보내는 사건 6단계

| 사건 | 언제 | `mode` |
| --- | --- | --- |
| `hub_view` | 2D 첫 화면(테스트 허브)이 보일 때 — **세션(탭)당 1회** | — |
| `test_start` | 테스트 시작 — 라이트·심층·어린이·MZ·색깔은 1번 문제/1라운드, 서바이벌은 지역·물건 고르고 출발 | `light` `deep` `kids` `mz` `color` `survival` |
| `test_complete` | 결과 화면이 떴을 때 (라이트→심층 이어하기는 각각 `light`, `deep`) | 같음 |
| `result_share` | 결과 문구 복사 · 도전장/결과 링크 복사 · 공유 창(공유 성공) | 같음 |
| `result_card_save` | `📥 결과 카드 저장` PNG 저장 성공 | 같음 |
| `world_enter` | 3D 태린이 지도(`#/taerin` · `#/world` · `?view=world` · `?room=`)가 뜰 때 | — |

- 전송은 `src/lib/taerinFunnel.ts` — `fetch keepalive` · `text/plain`(프리플라이트 없음) **비동기**.
  실패·오프라인에서도 화면·소리·걷기에 영향이 없고 **콘솔 오류 0건**입니다.
- 보내는 필드: `event` · `mode` · `device`(mobile/tablet/desktop) · `ref` · `session_id` · `path` · `qa`.
  - `session_id` 는 접속 현황(`taerinPresence`)과 같은 **익명 세션 id**(하루 단위, 영숫자).
  - `ref` 는 `?c=` → `share`, `?room=` → `room`, `?utm_source=` → `utm_<source>`,
    다른 사이트 referrer → `ref_<host>`, 없으면 `direct`.
  - IP 원본·이메일·이름 등 **개인정보는 보내지도 저장하지도 않습니다**.
- **QA 제외**: `?qa=1` · 자동화 브라우저(`navigator.webdriver` — Playwright) · 관리자 아바타/관리실
  (`canManageVillage()`) 접속은 `qa: true` 로 보내고, 서버가 집계에서 뺍니다(`excluded_qa` 로만 셈).
  서버는 User-Agent(`HeadlessChrome`·`Playwright` …)로도 한 번 더 거릅니다.

## 2. 서버 (office-server-v2 · `api.hancum.com`)

| 주소 | 무엇 |
| --- | --- |
| `POST /api/taerin/funnel` | MBTI 퍼널 사건 한 줄 (`{event, mode, device, ref, session_id, qa}` · `text/plain` JSON 도 허용) → `{ok, qa, counted}` |
| `GET /api/taerin/funnel-summary?days=7` | 관리자 키(`X-Admin-Pass` — 기존 📊 통계와 같은 열쇠) — `windows.today / week / all` |
| `POST /api/analytics/event` | 모든 hancum 사이트 공용 사건 (`site` · `path` · `event` · `label` · `device` · `ref` · `session_id` · `qa`) |
| `GET /api/analytics/summary` | 전 사이트 통합 요약(관리자 키) |
| `GET /static/hancum-track.js` | 1~2KB 추적 스크립트(1줄 설치) — `hancumTrack(event, label)` · 자동 `page_view`/`outbound_click` |
| `GET /analytics/` | 📈 한컴 통합 분석 컨트롤 타워 (1250 잠금 쿠키 30일) — `📋 요약 복사` · `⬇️ 리포트(.md) 내려받기` |

- 저장: `<office-server-v2>/data/site_analytics.jsonl` (git·자동 업데이트 제외, 90일 보관, 1줄 = 사건 1개).
- `funnel-summary` 의 한 창(window) 모양:
  - `stages` — 단계별 **서로 다른 세션 수**(전환 수): `hub_view` `test_start` `test_complete` `result_share` `result_card_save` `world_enter`
  - `stage_events` — 사건 발생 횟수 · `rates` — `hub_to_start` `start_to_complete` `complete_to_share` `complete_to_card` `hub_to_world`(%)
  - `modes` — 6모드별 `start` `complete` `share` `card_save` `complete_rate`(%)
  - `devices` — `mobile`(태블릿 포함) `desktop` `other` `mobile_pct` · `refs`/`channels` — 유입 경로 · `share_pct` — 공유·초대 링크 유입 비율

## 3. 관리자 `📊` 방문자 통계 창 — “📈 방문자 행동 퍼널 (오늘 / 최근 7일)”

`src/components/TaerinStatsPanel.tsx` 에 `FunnelSummarySection` 을 붙였습니다.

- 단계별 **오늘 / 최근 7일** 전환 수와 전환율 표 (허브 진입 → 테스트 시작 → 완료 → 결과 공유 → 카드 저장 → 3D 마을 입장)
- **모드별 시작 → 완료 (7일)** 6칩 — 행동·심층·어린이·MZ·색깔·서바이벌
- **📱 모바일 % · PC %** · **🔗 공유·초대 링크 유입 %** · 상위 유입 채널(직접·공유·네이버 …)
- 점검·관리자 접속 제외 수(`excluded_qa`) 안내
- 퍼널 통계를 못 읽어도 기존 접속 현황(지금 접속·오늘 방문자·조회수·7일 추이)은 그대로 보입니다.

## 4. 검증

- `npx tsc --noEmit` · `npx vitest run` — 108파일 1365 통과 (새 `src/taerinV3181.test.tsx` 16개:
  버전·기기·유입경로·qa·전송모양·hub_view 1회·App 4모드 흐름·📊 퍼널 섹션·실패해도 기존 창 유지)
- `pytest` (office-server-v2) — 새 `tests/test_site_analytics.py` 27개 + 기존 전체
- `python3 scripts/live_check_v3181.py` — 라이브 `https://mbti.hancum.com/` Playwright 점검
  (콘솔 오류 0건 · 퍼널 POST 전송 확인 · QA 는 집계에서 빠지는지 · 관리자 📊 퍼널 섹션 표시)

# 📺 태린이 마을 5단계 — 오늘의 1일 행동 MBTI · 내 집 TV 방송 (v3.4.0)

> 2026-12-12 · `taerinVersion.ts` **v3.4.0** · `mbti.hancum.com`
> 마을에서 **오늘 무엇을 했는지**(채집·사냥·제작·집 꾸미기·이웃·방어·공부)를 세어
> **E/I · S/N · T/F · J/P** 네 축 비율과 4글자 유형을 내고, **내 집 TV**를 켜면
> `📡 HANCUM TV` 방송 화면으로 리포트가 흐릅니다.
> 5회 미만이면 **"방송 준비 중!"** — 남은 횟수를 알려 줍니다.
> 서버는 `office-server-v2` 의 `/api/taerin/daily-mbti*`.

## 무엇이 열렸나

| 영역 | v3.3.0 | v3.4.0 |
| --- | --- | --- |
| 하루 기록 | (없음) | 마을 행동 7종을 **KST 날짜별로** 센다(`taerin_daily_actions`) |
| 문턱 | (없음) | **5회** — 그 아래는 `unlocked:false` + `needed`(남은 횟수) |
| 결과 | (없음) | **4축 비율(5~95%) · 16유형 · 별명 · 한 줄 해설 · 오늘의 행동 근거** |
| 내 집 TV | 짧은 토스트("마을 소식이 나와요") | **3D TV 화면이 실제로 켜지고**(방송 텍스처·스캔라인·둘레 빛·점광원) **아바타가 TV 쪽을 봄** |
| 방송 화면 | (없음) | `📡 HANCUM TV · 오늘의 행동 MBTI 리포트` 모달 — 아나운서 자막·4축 막대·행동 배지·지난 7일 |
| 집 화면 | (없음) | 도구 줄에 **`📺 오늘 행동 N/5`** 배지 |

## 오늘의 행동 7종

| id | 이름 | 이모지 | 무엇이 셀까 | 서버가 세는 곳 |
| --- | --- | --- | --- | --- |
| `gather` | 채집·채굴·낚시 | 🪓 | 나무·광맥·낚시터 | `TaerinCraftStore.gather` |
| `hunt` | 필드 사냥 | ⚔️ | 울타리 밖 몬스터 | `TaerinCraftStore.hunt` |
| `craft` | 공방 제작 | 🔨 | 가공·제작 | `TaerinCraftStore.make` |
| `home_edit` | 집 꾸미기 | 🛋️ | 가구·벽지·바닥 저장, 방 넓히기 | `TaerinEconomyStore.save_home` · `upgrade_room` |
| `social` | 이웃·방명록·편지 | 👋 | 방명록·편지, 마을 채팅, 이웃 집 방문 | `add_guestbook_entry` · `send_mail` · *(화면)* `/track` |
| `defense` | 마을 방어·히어로 | 🛡️ | 방어선 강화·웨이브·소굴·히어로 영입/각성 | `upgrade` · `wave_complete` · `lair_clear` · `TaerinHeroStore` |
| `study` | 학교·독서실·색깔 마을 | 📚 | 시험·독서실 한 판, 색깔 MBTI | `record_school_result` · `submit_study` · *(화면)* `/track` |

- **서버가 스스로 세는 행동은 화면이 숫자를 보낼 수 없습니다.** 각 저장소가 자기 트랜잭션 안에서
  `taerin_daily_mbti_store.bump(conn, ...)` 를 부릅니다. 실패해도 원래 기능(채집·제작·방어)은 그대로 동작합니다.
- 서버 기록이 없는 행동(마을 채팅·이웃 방문·색깔 마을)만 화면이 `POST /track` 으로 알려 줍니다 — **한 번에 3회까지**.

## 4축 계산 (무료·서버 계산)

행동마다 네 축의 양쪽 기둥에 가중치가 있습니다(일부).

| 행동 | E | I | S | N | T | F | J | P |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 채집 🪓 | | 0.45 | **1.0** | | 0.35 | | 0.8 | |
| 사냥 ⚔️ | 0.35 | | **1.0** | | **1.0** | | 0.45 | |
| 제작 🔨 | | 0.55 | | 0.35 | **1.0** | | 0.85 | |
| 집 꾸미기 🛋️ | | 0.8 | | 0.55 | | 0.85 | | 0.65 |
| 이웃 👋 | **1.0** | | | 0.25 | | **1.0** | | 0.35 |
| 방어 🛡️ | 0.45 | | 0.55 | | **1.0** | | **1.0** | |
| 공부 📚 | | **1.0** | | **1.0** | 0.45 | | 0.7 | |

- 비율 = `100 × (왼쪽 + 0.5) / (왼쪽 + 오른쪽 + 1)` — **라플라스 보정**. 한 종류만 해도 100%가 아니라
  60~90%로 보여, 아이가 "나는 원래 이렇다"고 단정하지 않게 했습니다. 표시는 **5~95%**.
- 동점(50%)이면 왼쪽 기둥(E·S·T·J)으로 정합니다 — 규칙은 `taerin_daily_mbti.py` 한 곳.
- 한 줄 평은 **가장 크게 기운 두 축**을 E/S/T/J 순서로 이어 붙입니다:
  `채집·채굴·낚시 3회·마을 방어·히어로 2회로 현실 감각(S)과 실행력(J)이 돋보였어요!`

## 16유형 별명

| 유형 | 별명 | 유형 | 별명 |
| --- | --- | --- | --- |
| ISTJ | 🧭 한길 반장 | ESTP | 🏃 달려드는 모험가 |
| ISFJ | 🧺 마을 살림꾼 | ESFP | 🎤 마을의 무대 |
| INFJ | 🌙 별을 읽는 사람 | ENFP | 🎆 아이디어 폭죽 |
| INTJ | 📐 설계하는 서재 | ENTP | 💬 말랑 토론가 |
| ISTP | 🔧 조용한 장인 | ESTJ | 🚩 실행 대장 |
| ISFP | 🍂 그림자 산책자 | ESFJ | 💛 다정한 이웃 |
| INFP | 🕊️ 마을의 시인 | ENFJ | 📣 마을 응원단장 |
| INTP | 🔬 호기심 연구소 | ENTJ | 🗺️ 원정대장 |

## 3D TV — 화면이 진짜로 켜집니다

체크리스트 0번(새 기능은 UI 글자로 끝내지 않는다)에 맞춰 **3D 오브젝트가 실제로 변합니다**.

- **화면**: TV 가구를 만들 때 화면을 따로 떼어 `CanvasTexture` 를 입힙니다.
  - 꺼짐 — 어두운 유리(`#2b3450`) + 비스듬한 반사
  - 켜짐 — 밝은 파란 방송 화면(지구본·`HANCUM TV`·`MBTI`·● LIVE·5색 바) + **스캔라인이 위에서 아래로 흐름**(`RepeatWrapping` + `offset.y`)
- **빛**: 화면 둘레에 **가산 혼합 발광 판**(`AdditiveBlending`, opacity 0.4) + 앞쪽 **점광원**(파랑, 6.5m)이
  켜지며 살짝 일렁입니다(0.32초 주기).
- **아바타**: TV 가 있는 자리를 바라보게 몸을 돌립니다(`heading = atan2(dx, dz)`).
- **가구를 바꿔도** 유지됩니다 — `setLayout` 뒤에도 켜져 있으면 화면·빛을 다시 입히고 다시 TV 쪽을 봅니다.
- 검사용 손잡이: `window.__taerinHomeTv()` → `{ on, screens, facing }`, `window.__taerinHit(nx, ny)` → 3D 레이캐스트 결과.

## 방송 화면

- **준비 중(5회 미만)**: `📺 방송 준비 중!` · `방송 준비 중! 오늘 마을 활동을 {N}번만 더 하면 나의 행동 MBTI 방송이 열려요 (현재 {n}/5회)` ·
  5칸 진행 점 · `[🏃 바로 마을로 나가기]` · `[🔄 새로고침]`
- **방송(5회 이상)**:
  - 헤더 `📡 HANCUM TV` `● LIVE` `· 오늘의 행동 MBTI 리포트`
  - 아나운서 자막 `"오늘 {닉네임} 아바타님의 행동 MBTI는 [{유형} · {별명}]입니다!"`
  - 유형 카드(이모지 · 코드 · 별명) → **4축 막대**(왼쪽 금색 / 오른쪽 파랑, 이긴 쪽 글자 강조)
  - **오늘 한 행동 배지** (`🪓 채집·채굴·낚시 3회` …) → 한 줄 평 → 유형 해설
  - **지난 7일** 줄 (일~토, 방송이 열린 날은 유형 이모지)
  - 아래 요약 `오늘 n/5회`
- 닫기: ✕ · 바깥 누르기 · Esc/Enter. **TV 는 방에 남아 있는 동안 켜진 채**입니다
  (3D 도구 줄의 `📺 켜짐` 버튼으로 끌 수 있습니다).
- 집 도구 줄의 **`📺 오늘 행동 N/5`** 배지를 눌러도 같은 방송이 열립니다.
- 친구 집에서 켜면 **보는 사람(내)** 의 방송이 나옵니다 — 남의 리포트는 키가 없어 볼 수 없습니다.

## API (office-server-v2)

| 메서드 | 주소 | 설명 |
| --- | --- | --- |
| GET | `/api/taerin/daily-mbti/today?nickname=&key=` | 오늘 방송(4축·유형·근거) + 최근 7일 + 행동 7종 |
| POST | `/api/taerin/daily-mbti/track` | `{nickname, key, action, count(1~3)}` — 화면이 아는 행동만 |
| GET | `/api/taerin/daily-mbti/catalog` | 행동 7종 마스터(화면 폴백) |
| GET | `/api/taerin/daily-mbti/preview?counts=gather=3,defense=2` | 계산 미리보기(관리·검사용) |

- 응답: `day, total_actions, min_actions, unlocked, needed, axes[4], type, title, emoji, line, summary, message, evidence[], recent[7], actions[]`
- 오류: 닉네임 없음 400 · 키 틀림 403 · 아바타 없음 404 · 없는 행동 400 · 한 번에 4회 이상 422
- 저장 표는 하나뿐입니다: `taerin_daily_actions(nickname, day, action, count, updated_ts)` — 하루 유저당 7행 이하,
  21일이 지난 행은 `track` 때 정리합니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| 서버 `taerin_daily_mbti.py` | 규칙 — 행동 7종·가중치·4축(라플라스)·16유형·근거·요약 문장 |
| 서버 `taerin_daily_mbti_store.py` | SQLite — 오늘/최근 7일, `bump(conn, …)`(다른 저장소가 부름) |
| 서버 `routers/taerin_daily_mbti.py` | `/today` · `/track` · `/catalog` · `/preview` |
| 서버 `taerin_craft_store.py` · `taerin_defense_store.py` · `taerin_hero_store.py` · `taerin_economy_store.py` · `taerin_store.py` | 자기 트랜잭션 안에서 오늘 칸을 올림 |
| `src/lib/taerinDailyMbti.ts` | 타입·API·정규화·마지막 방송 기억(localStorage)·배지/자막/준비 문구 |
| `src/components/TaerinTvReport.tsx` | **HANCUM TV 방송 모달** |
| `src/components/TaerinHome.tsx` | TV 배지·TV 클릭→방송·`tvOn` 상태·이웃 방문 `/track` |
| `src/lib/taerinHome3D.ts` | **TV 화면 텍스처·발광·점광원·아바타 방향**(`setTvOn`·`tvState`) |
| `src/components/TaerinHome3D.tsx` | `tvOn` prop → 엔진 |
| `src/components/TaerinWorld3D.tsx` | 마을 채팅 → `/track(social)` |
| `src/components/ColorMbtiScreen.tsx` | 색깔 MBTI 한 판 → `/track(study)` |
| `src/styles.css` | 방송 모달·스캔라인·LIVE·4축 막대·5칸 점 (`.taerin-tv*`, `.taerin-home-tvchip`) |
| `scripts/check_stage5_tv_mbti.py` | 390·1280 실제 크롬 E2E |

## 검증

```bash
cd behavior-mbti-game
npx tsc --noEmit && npm test        # 2026-12-12 v3.4.0: 62파일 613건
npm run build
python3 -m http.server 8321 --bind 127.0.0.1 --directory dist &
python3 scripts/check_stage5_tv_mbti.py http://127.0.0.1:8321 /workspace/downloads/taerin-stage5-v340
python3 scripts/check_predeploy_world.py http://127.0.0.1:8321
python3 scripts/check_stage3_defense.py http://127.0.0.1:8321 /workspace/downloads/taerin-stage3-v320
python3 scripts/check_stage4_heroes.py http://127.0.0.1:8321 /workspace/downloads/taerin-stage4-v330
npm run deploy:gh-pages
```

`check_stage5_tv_mbti.py` 가 확인하는 것(390·1280 모두 `problems: []`):

1. 집 화면 배지 `📺 오늘 행동 2/5`, 버전 `v3.4.0`, 가로 넘침 0
2. **3D 방에서 TV 를 hitTest 로 찾아 그 자리를 실제로 클릭** → 방송이 열림
3. 준비 화면: `HANCUM TV` 헤더 · `3번만 더` · `(현재 2/5회)` · 5칸 중 2칸 · 화면 안·가운데
4. `__taerinHomeTv()` = `{on:true, screens:1, facing:true}` — 켜짐·화면 1개·TV 를 봄
5. **TV 화면 둘레만 잘라 평균 밝기 비교** — 켜짐이 꺼짐보다 +13~16 (0.8 → 실제 발광 확인용)
6. 방송: 아나운서 자막 · `ISTJ` · 4축 8개 비율(E 43 · I 57 · S 90 · N 10 · T 88 · F 12 · J 91 · P 9) ·
   배지 3개 · 한 줄 평 · 지난 7일 7칸 · `오늘 5/5회` · Esc 로 닫힘

스크린샷(`downloads/taerin-stage5-v340/`, 390·1280):
`1-home-chip` · `1-canvas-off` · `1-tv-off` · `2-tv-prepare` · `3-tv-lit` · `3-tv-on` · `4-tv-report` · `report.json`.

서버(office-server-v2)는 `pytest` **666건** 통과 — 신규 `tests/test_taerin_daily_mbti.py` 19건이
5회 문턱·4축 합 100·16유형·근거 정렬·날짜 넘김·21일 정리·자동 집계(채집·사냥·제작·웨이브·소굴·집·방명록·편지·독서실)·API(키·없는 행동·한도)를 확인합니다.

## 다음 (설계만)

- **주간 행동 MBTI** — 7일을 합친 "이번 주 나는?" 방송.
- 행동별 **칭호**(채집왕·수호자)를 방송 자막에 함께.
- TV 채널 2개 — `HANCUM TV`(내 방송) / `마을 뉴스`(오늘 마을 전체 소식: 습격·새 이웃·리그).

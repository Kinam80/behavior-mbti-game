# 🧾 태린이 지도(3D 마을) 작업 체크리스트

> `Kinam80/behavior-mbti-game` — `TaerinWorld3D.tsx` · `taerinWorld*.ts` · `styles.css` 를 만질 때마다
> **배포 전에 이 목록을 위에서 아래로** 확인합니다.
>
> 2026-12-10~11 이틀 동안 같은 종류의 실수가 반복됐습니다.
> (입장 카드–조이스틱 겹침 · 아바타–조이스틱 겹침 · PC 넓은 화면에서 입장 카드만 오른쪽으로 밀림 ·
> 차도 위 건물·오솔길 나무 겹침 · 우산이 이름표를 덮음 · 횡단보도에서 차가 사람을 뚫고 지나감 ·
> WASD 키가 눌린 채 굳음)
> **원인은 늘 “한 곳만 고치고 다른 화면·다른 요소를 안 봤다”** 였습니다. 그래서 순서를 정해 둡니다.

---

## 0. 5분 요약 (배포 전 필수)

### 🏷️ 버전 표시 — 기능/배포를 바꾸면 **화면 버전 번호를 올리고 UI에 노출**

- 버전은 `src/lib/taerinVersion.ts` 의 `TAERIN_VERSION` **한 곳**에서만 고칩니다(예: `v3.0.0` → `v3.0.1`).
- 그 값이 3D 마을(`TaerinWorld3D`, 상단 바)과 3D 내 집(`TaerinHome`, 제목 옆)에
  작은 알약 배지(`.taerin-version-badge`)로 보여야 합니다 — 다른 버튼과 겹치지 않게.
- 버전을 올리지 않고 배포하면, 사용자는 새 화면이 떴는지 확인할 방법이 없어
  "안 바뀌었는데요"라고 하게 됩니다. **배포 커밋에는 버전 올림을 함께 넣습니다.**
- `index.html` 의 캐시 방지 메타(`Cache-Control: no-cache`)와 함께 봅니다.

```bash
cd behavior-mbti-game
npx tsc --noEmit                 # 타입 오류 0
npm test                         # 전체 통과 (2026-12-12: 53파일 518건)
npm run build                    # 타입 + 빌드 + 안내 페이지(14개, taerin-field 포함)
# ── 아래 세 화면 실측(겹침·밀림 0) ──
python3 -m http.server 8321 --bind 127.0.0.1 --directory dist &
LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu \
  python3 scripts/check_predeploy_world.py http://127.0.0.1:8321
# → pc(1280×800) · mobile(390×844) 모두
#    centers.dock == centers.chat == centers.door == centers.stick
#    overlaps.* 전부 0, overflowX 0, errors []
python3 scripts/check_stage2_field.py http://127.0.0.1:8321
# → 외곽 필드(숲·돌산) · 채집/공격 카드 · 공방 제작 창 · 획득 경로/역추적 · 마을 길 안내
npm run deploy:gh-pages
```

스크린샷은 `downloads/taerin-stage2-v310/` 에 남깁니다 — 390·1280 각각
`1-forest` · `2-gather` · `3-mountain` · `4-craft-process` · `5-craft-build` · `6-item-detail` · `7-village-guide`.

---

## 1. 화면 크기 2종 — 반드시 둘 다 본다 (390×844 · 1280×800)

한 화면만 보고 “됐다”고 하지 않습니다. **모바일은 폭이 좁아 세로로 쌓이고, PC는 넓어서 가운데 420px 로 모입니다.** 두 규칙이 섞이면 아래 중 하나가 반드시 깨집니다.

- [ ] 하단 **독**·**채팅창**·**입장 카드**(`.taerin-world-door`)·**조이스틱**의 중심 x 가 **모두 같다**.
  - 390px: 넷 다 `x=195` (10px 여백 + 370px)
  - 1280px: 넷 다 `x=640` (가운데 420px)
- [ ] 요소끼리 **겹침 0** — `doorDock / doorChat / doorStick / chatDock / stickChat / stickDock` 전부 0.
- [ ] 가로 넘침 0 — `documentElement.scrollWidth === clientWidth`.
- [ ] 화면에 **버전 배지**(`vX.Y.Z`)가 보이고, 이번 배포에서 올린 값과 같다.
- [ ] `index.html` 에 캐시 방지 메타가 그대로 있다(`Cache-Control: no-cache`).
- [ ] 입장 카드가 뜰 때 조이스틱이 카드 위로 비켜선다(`.taerin-world-stick.is-lifted`).
- [ ] 카드·채팅창·독은 **같은 폭(420px)** 이고, 넓은 화면에서는 `margin: 0 auto` 로 가운데.
- [ ] 세로 쌓기 간격은 `--tw-dock-h / --tw-chat-h / --tw-door-h / --tw-stick-h` **한 곳**에서만 고친다.
  (여기 숫자를 바꾸면 네 요소가 같이 움직입니다.)

### ⚠️ 절대 하지 말 것 — `transform: translateX(-50%)` 로 가운데 잡기
입장 카드는 등장 애니메이션 `taerinDoorIn`(`animation-fill-mode: both`)이 마지막에
`transform: translateY(0)` 을 남깁니다. 그래서 **transform 으로 가운데를 잡으면
애니메이션이 끝난 뒤 카드만 오른쪽으로 밀립니다** — 2026-12-11 PC에서 실제로 난 버그입니다.

- 가운데는 `left: 0; right: 0; width: 420px; margin: 0 auto;`
- 등장 애니메이션은 **Y축만** 움직인다.
- 이 규칙은 `src/styles.worldchecklist.test.ts` 가 CSS 원문으로 지킵니다.

---

## 2. 3D 배치 — 차도·횡단보도·오솔길 위에는 아무것도 놓지 않는다

- [ ] **차도(z 10.1~15.5)·인도·횡단보도 위에 건물·나무·수풀·가로등·벤치·돌 금지.**
  자리 상수는 `taerinWorldPlaces.ts` 의 `ROAD_KEEP_OUT`(8.7~16.9)을 쓰고, 장식은
  `taerinWorldDecor.ts` 의 `isOnRoad(z)` 로 거른다.
- [ ] **건물 문 앞 오솔길 중심선 ±1.8m(`DOOR_PATH_CLEAR_HALF`), 문 앞 자리 반경 2.5m(`DOOR_YARD_CLEAR_RADIUS`)** 안에 장식 금지.
  자리가 걸리면 **지우지 말고 비켜 옮긴다**(길가가 휑해지지 않게).
- [ ] 새 건물은 차도 건너편 건물 줄(z ≤ 8.7)에, 좌우 짝을 맞춰 세운다.
- [ ] 문 앞(`doorPointFor`)은 **걸을 수 있는 자리**여야 하고, 충돌 상자에 막히면 안 된다.
- [ ] 길을 막는 큰 나무는 `TREE_SPOTS`(걷기 충돌과 같은 목록)만 쓴다 — 그림과 충돌이 따로 놀면 안 된다.

지키는 테스트: `taerinWorldPlaces.test.ts`(차도 위 건물 금지·문 앞 빈 자리·오솔길),
`taerinWorldDecor.test.ts`(장식 ↔ 오솔길/문 앞 겹침 0).

---

## 2-1. 외곽 3D 필드(v3.1.0) — 노드·몬스터·길 안내

- [ ] 필드의 **노드·몬스터 자리**는 서버 `taerin_craft.py`(x, z)와 프론트 `taerinCraftData.ts` **폴백 마스터**가 같은 값입니다.
  한쪽만 옮기면 3D 노드와 실제 채집 위치가 어긋납니다(테스트: `taerinCraft.test.ts` — 범위·시작점·문 거리).
- [ ] **울타리(±12, -10.5~10) 안**에 노드·몬스터·소품이 모두 들어오고, 가운데 흙길(|x|<2.7)은 비워 둡니다.
- [ ] 노드는 60~120초 리스폰입니다. `[채집]`을 누른 뒤 **"다시 N초"** 로 바뀌고, 새로고침해도 서버 쿨타임이 이어집니다.
- [ ] 몬스터는 제자리 근처(반경 1.6m)만 어슬렁거리고, 쓰러져도 **잃는 것이 없습니다**(리스폰 뒤 다시 나옴).
- [ ] 길 안내 화살표(`taerinGuide3D`)는 **바닥 위 0.14m · depthTest 끔** — 돌길·잔디 어디서나 보여야 합니다.
  목표 2.2m 안에서 스스로 꺼집니다.
- [ ] 마을 안내(`#/taerin?guide=craft`)는 마을 입구에서 시작해도 화살표가 보여야 합니다.
  (집 문 앞에서 시작하면 이미 도착이라 안내가 바로 꺼지는 것이 정상)

## 2-2. 🔨 공동 작업실 창 · 아이템 상세

- [ ] 공방 창은 390px에서 **5탭이 한 줄**에 서고, 가로 넘침이 없습니다.
- [ ] 밝은 시트 위 글자가 **어두운 색**(`#24304a`)으로 또렷합니다 — 다크 테마의 밝은 글자색이 새지 않게.
- [ ] `[📍 길 안내]`는 채집·사냥이면 필드로, 공방·상점이면 마을 화살표로 이어집니다.
- [ ] 역추적 트리에서 **모자란 재료**만 붉게 표시되고, 잎(채집·사냥)마다 길 안내가 있습니다.
- [ ] 만든 가구는 `내 집 가방`에 즉시 보이고, 3D 내 집에서 놓을 수 있습니다(서버 `has_item` 확인).

## 3. 캐릭터·UI 시인성 — 가리지 않게

- [ ] **아바타가 조이스틱·입장 카드에 가리지 않는다.** 카메라 앞당김 `CAMERA_LEAD = 5.0` —
  아바타 발이 화면 **55~62%** 에 오게 유지(77% 아래로 내리지 말 것: 조이스틱 원과 겹침).
- [ ] **우산을 펴면 이름표·말풍선이 지붕 위로 올라간다** — `headTop.y` 1.74 → 2.9, `sayAnchor.y` 2.5 → 3.24.
  비(`rain > 0.03`)이거나 손 소품이 우산일 때 모두 같은 규칙.
- [ ] 이름표 `.taerin-world-label` 은 `translate(-50%, -100%)` 로 머리 **위**에 붙고, 화면 가장자리에서 54px 안쪽으로 당긴다.
- [ ] 상단 유리 버튼(2D·음량·공유·별·편지)과 하단 요소가 겹치지 않는다.
- [ ] 새 UI를 추가하면 **390px에서 먼저** 놓아 보고, 그다음 1280px에서 같은 자리인지 본다.

---

## 4. 입력·물리 안정성

- [ ] **횡단보도 보행자 정지** — `taerinTraffic.ts`
  - 보행자(내 아바타 · 초대 방 친구 · 길 걷는 아이)가 횡단보도 구역(`CROSSWALK_ZONE`: 줄무늬 ±(4.15+1.1)m, 인도 끝까지)에 있으면
    차는 **줄무늬 앞 정지선**(`crosswalkStopX`)에서 0 까지 줄여 서고, 비키면 지수 곡선으로 다시 출발한다.
  - 차도 위에 사람이 서 있으면 그 앞에서도 선다(유령 통과 금지).
  - 같은 차선 앞차와는 `CAR_FOLLOW_GAP` 만큼 떨어져 줄을 선다.
  - 보행자가 건너는 동안 신호등은 **빨간불**(`buildCrossingSignals`).
- [ ] **WASD/방향키가 눌린 채 굳지 않는다** — 아래 순간마다 `pressed` Set 을 비운다.
  - `window` **blur** (창 전환·다른 앱)
  - `document` **visibilitychange** (탭 가림)
  - **focusin** — 입력창/글상자/`contentEditable` 에 포커스가 들어갈 때
  - **모달·창·문 앞 카드·채팅 칩**이 열릴 때(`anyWindowOpen`)
  - keydown/keyup 은 **capture** 로 등록(`true`) — 안쪽 요소가 `stopPropagation` 해도 놓치지 않게.
- [ ] **2터치 핀치(줌) vs 1터치 회전** 이 섞이지 않는다 — 두 손가락이 닿으면 회전을 멈추고 거리만 본다.
  한 손가락이 남으면 새 드래그로 다시 시작(튀는 회전 방지).
- [ ] 마우스 휠 줌은 `passive: false` + `preventDefault` (페이지 스크롤과 겹치지 않게), 배율 0.8~1.25로 부드럽게.
- [ ] `keydown` 처리 전에 `isTyping()`(INPUT/TEXTAREA/contentEditable)을 늘 확인한다.

지키는 테스트: `src/lib/taerinTraffic.test.ts`(정지선·재출발·반대 차선·사람 앞 정지),
`src/styles.worldchecklist.test.ts`(키 초기화·캡처 등록), `taerinWalkSpeed`, `taerinWorldCollision`.

---

## 5. 자동 테스트 · 스크린샷 (사람 눈으로 마지막 확인)

- [ ] `npm test` 전체 통과. 새 규칙을 넣으면 **단위 테스트를 같이** 넣는다.
  - 배치 규칙 → `taerinWorldPlaces.test.ts` / `taerinWorldDecor.test.ts`
  - 차량·횡단보도 → `taerinTraffic.test.ts`
  - CSS 정렬·키 입력 규칙 → `styles.worldchecklist.test.ts`
- [ ] Playwright 2종 뷰포트 스크린샷: **390×844** 와 **1280×800** (`scripts/check_predeploy_world.py`).
- [ ] 스크린샷에서 직접 확인할 것
  1. PC: 문 앞에서 **입장 카드·채팅창·독이 한 줄로 가운데 정렬**
  2. 횡단보도: 아바타가 건널 때 **차가 정지선 앞에서 멈춤**(신호등 빨간불), 비키면 **다시 출발**
  3. 모바일: 하단 4요소가 겹치지 않고, 가로 스크롤 없음
- [ ] 콘솔 오류 0 (광고 404 제외).

> 3D 장면은 기본 카메라에서 **입구 아치문 현판이 횡단보도를 가립니다.** 횡단보도 스크린샷은
> 화면을 옆으로 끌어(360° 회전) 차도가 보이는 각도에서 찍습니다.

- [ ] **📊 방문자 통계는 관리자에게만** — 일반 아바타로 들어오면 상단 유리 바에 📊 단추가 없어야 하고,
      관리자(`관리자` + 전용 키)로 들어오면 있어야 합니다. 창을 열면 390px 에서도
      숫자 3칸이 한 줄에 서고, 7일 막대가 넘치지 않아야 합니다(`scripts/check_stats_panel.py`).
      통계 호출은 `X-Admin-Pass` 헤더로만 보내고, 주소창·기록에 키가 남으면 안 됩니다.

---

## 6. 커밋 전 마지막 한 줄

- [ ] 이번에 고친 것이 **다른 화면 크기/다른 요소**를 깨지 않았는지 위 1~4를 다시 훑었다.
- [ ] 고친 이유를 커밋 메시지에 **현상 → 원인 → 규칙** 순서로 남겼다(다음에 같은 실수를 찾기 쉽게).

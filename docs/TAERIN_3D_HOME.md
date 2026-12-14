# 🏡 3D 내 집(하우징) 1단계 — 방 확장 · 클린 필터 · 관리실

> 2026-12-12 · 버전 `v3.0.3` · `TaerinHome.tsx` → **3D 쿼터뷰 방**으로 전환한 1단계 기록.

## 무엇이 바뀌었나

| 영역 | 전 | 후 |
| --- | --- | --- |
| 내 집 | 2D 격자(12×6) 위 SVG 가구 | **Three.js 쿼터뷰 3D 방**(`taerinHome3D.ts`) + 2D 대체 화면 |
| 방 크기 | 한 가지 | **1단계 10×10 원룸 / 2단계 14×14 통창+테라스**(별 8개로 확장) |
| 가구 크기 | 칸을 꽉 채움(답답) | **칸 대비 0.55배**(`FURNITURE_VIEW_SCALE`) — 바닥·걸어다닐 길이 넓어짐 |
| 가구 | 18종 | **24종**(소파·어항·냉장고·화분·파티션·트로피 추가) |
| 배치 | 항상 격자 보임 | 평소 격자 숨김 → **`[🛋️ 가구 배치]` 모드에서만** 1×1 격자(초록/빨강) |
| 조작 | 클릭 | 핀치/휠 줌 · 끌어서 회전 · **앞벽 숨김/비침** · 시점 초기화 · 실행 취소 |
| 말 | 제한 없음 | **욕설 `*` 마스킹 · 링크 차단 · 5초 쿨타임**(방명록·편지·마을 채팅 공통) |
| 신고 | 없음 | 🚨 방명록 신고 → 관리실 접수 |
| 관리자 | 통계만 | **🛡️ 마을 관리실**(비밀번호 변경·별 선물/회수·신고·제재) |

## 중요 결정 — 집 안에는 **제작대를 두지 않습니다**

집은 **힐링·휴식 공간**으로 깔끔하게 두고, 가구·전자제품을 만드는 곳은
마을 길가의 **🔨 공동 작업실(공방)** 입니다(기존 '공사 중' 자리, `WORLD_PLACES` 의 `craft`).

- 1단계: 공방 **건물·간판·안내 카드**만. 문 앞에서 `들어가기`를 누르면
  “곧 채집 재료로 멋진 가구를 만드는 공방이 열려요! 🔨” 안내.
- 2단계(2026-12-12 v3.1.0): 공방이 문을 열었습니다 — 채집 재료로 가구·전자제품·간식을 만들고,
  만든 가구는 **가방(인벤토리)** 으로 들어와 집에서 배치합니다. [2단계 기록](TAERIN_STAGE2.md)

## 방 단계와 좌표

```
1단계 10×10 (cols 10, rows 10, 가구 16개까지)   기본
2단계 14×14 (cols 14, rows 14, 가구 28개까지) + 오른쪽 유리 난간 너머 테라스
```

- **가구는 칸(footprint)보다 작게(0.55배) 보입니다.** 칸은 서버·저장 규칙이 쓰는 값이고
  (이미 저장된 집·상점·테스트가 같은 값), 화면 메시·부딪히는 범위·선택 테두리·발밑 그림자는
  `viewSizeOf()` 가 주는 **보이는 크기**를 씁니다 → 가구 사이로 실제로 걸어 다닐 수 있습니다.

- 칸 (cx, cy) 가운데: `x = cx + w/2 - cols/2`, `z = cy + h/2 - rows/2` (`TILE = 1`).
- `rot` 90/270 이면 차지 칸의 가로·세로가 바뀝니다(서버 `footprint()` 와 같은 규칙).
- **예전 2D 집(6×3 · 12×6)은 읽을 때 지금 방(1단계 10×10) 안으로 당겨서** 옮깁니다(`layout: 3`).
  방 밖으로 나간 좌표만 안쪽 빈 자리로 밀어 넣고, 가구는 잃지 않습니다.
- 테라스는 **오른쪽 벽의 미닫이 문**(`doorMinZ`~`doorMaxZ`)으로만 나갈 수 있습니다
  (`clampAvatar` — 순수 함수, 테스트로 지킴).

## 파일

| 파일 | 역할 |
| --- | --- |
| `src/lib/taerinHome3DData.ts` | 방 칸·가구 크기·상호작용·벽지/바닥 색(three 없음, 테스트 가능) |
| `src/lib/taerinHome3D.ts` | 3D 방 엔진(방·가구·아바타·카메라·격자·미리보기) |
| `src/components/TaerinHome3D.tsx` | 캔버스·포인터(끌기/핀치/탭)·조이스틱·키보드 |
| `src/components/TaerinHome.tsx` | 꾸미기 상태·미리보기/적용·자동 저장·실행 취소·상점·방명록·신고·관리실 진입 |
| `src/components/TaerinHomeDeco.tsx` | 🛋️ **방 안쪽 아래** 가구·벽지·바닥·음악 슬림 바(v3.9.2, 보여 주기만) |
| `src/components/TaerinAdminPanel.tsx` | 🛡️ 마을 관리실 시트 |
| `src/lib/taerinAdmin.ts` | 관리실 API(`X-Admin-Pass`) |
| `src/lib/taerinVersion.ts` | 화면 버전 배지 값(배포 때 올림) |

## 서버 (office-server-v2)

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| POST | `/api/taerin/home/{닉}/upgrade` | 별 8개로 1→2단계(잔액은 서버가 확인) |
| POST | `/api/taerin/report` | 방명록·편지 신고(글을 복사해 보관, 10분 중복 방지) |
| GET | `/api/taerin/report/state` | 내 침묵·차단 상태 |
| POST | `/api/taerin/admin/password` | 관리자 비밀번호 변경(PBKDF2 해시 저장) |
| POST | `/api/taerin/admin/stars` | 별 선물(＋)/회수(－) + 기록 |
| GET | `/api/taerin/admin/reports` | 신고 목록(open/held/closed/all) |
| POST | `/api/taerin/admin/sanction` | `mute_24h` · `reset_avatar` · `ban` · `unban` |
| GET | `/api/taerin/admin/overview` | 신고·제재·지갑·최근 작업 |

깨끗한 말 규칙은 `taerin_clean.py` 한 곳(욕설 목록·링크 판정·5초 쿨타임)을
방명록·편지·마을 채팅·오락실이 함께 씁니다.

## 검증

```bash
npx tsc --noEmit && npm test && npm run build
python3 -m http.server 8321 --bind 127.0.0.1 --directory dist &
python3 scripts/check_home3d.py http://127.0.0.1:8321       # 3D 내 집 390·1280
python3 scripts/check_village_craft.py http://127.0.0.1:8321 # 공방 카드·버전 배지
python3 scripts/check_predeploy_world.py http://127.0.0.1:8321 <out>  # 마을 겹침·밀림
```

스크린샷은 `downloads/taerin-3d-home-v1/` 에 쌓입니다.


## 🛋️ v3.9.2 — 방을 보면서 꾸미는 바 (2026-12-14)

사용자 제보: *"가구·꾸미기가 방 화면 아래에 있어서 스크롤을 내리면 3D 방이 안 보인다."*

- 상단 `🛋️ 가구 배치` → 3D 영역 **안쪽 아래**에 `가구 · 벽지 · 바닥 · 음악` 가로 한 줄 바가 펼쳐집니다(`TaerinHomeDeco`).
- 고른 탭의 아이템은 가로 스트립으로 나오고, **방에서 즉시 미리보기**로 바뀝니다.
  미리보기 동안에는 자동 저장을 멈추고(`decorOpen`), 접어 두어도 `👀 미리보기 중` 알약이 남습니다.
- `[✅ 적용하기]` = 지금 모습을 서버에 확정 저장(`persist`) · `[↩️ 되돌리기]` = 바를 열 때의 스냅샷으로 복구.
- 놓인 가구를 고르면 `↔️ 옮기기 · 🔄 회전 · 🧺 치우기`, 다른 가구를 누르면 **그 자리에 교체**(자리가 좁으면 손에 들려 안내).
- 바를 펼친 동안에는 걷기 조이스틱·안내 줄을 숨깁니다(겹침 방지).
- 아래 아코디언 `🛋️ 가구·꾸미기` 는 **WebGL 을 못 쓰는 2D 방에서만** 남습니다.
- 검사용 손잡이: `window.__taerinHomeDeco()` → `{open, tab, pending, saving, selected, carry, wallpaper, floor, bgm, furniture}`.

# ⚔️ 태린이 마을 v3.13.0 — 장비 외형 · 강화 스탯 · 밸런스 · 파티 던전

> 2026-12-16 권기남 님 요청(v3.12.0 실기 5가지) + 추가 지시 2건(파티 1인 입장 관리자만 · 캐릭터 창 3D).
> `taerinVersion.ts` 는 `v3.13.0`. 서버는 `office-server-v2` (`/api/taerin/party/**`).
> 실기 확인: `python3 scripts/check_v3130.py` · `python3 scripts/check_v3130_party.py` (390×844)

## 1. 장비가 손과 몸에 실제로 보인다

- **무기**: 던전 보관함(`taerin:dungeon:v1`)에서 장착한 무기가 **손에 그대로** 쥐어집니다.
  - 등급(tier)마다 **모양이 다릅니다** — 검(1) · 도끼(2) · 창(3) · 대검(4) · **성검(5~11)**.
  - 색·광채는 그 장비의 `color`·`glow`, 강화가 오르면 날이 길고 빛(보석·리본)이 강해집니다.
  - VRM 손에는 `aimInHand` 로 쥐고, 인형(로폴리) 손에는 같은 규칙(팔 로컬 -0.34)으로 붙습니다.
- **방어구**: 흉갑 · 견갑(양어깨) · 팔 보호대 · 허리/허벅지 보호대 · **망토(판금·망토 등급)** · 가슴 보석.
  - VRM 은 **발밑이 원점인 `figure.root`** 에 붙이고 `1/vrm.scale()` 로 사람 몸 좌표에 맞춥니다.
    (가슴뼈에 붙이면 갑옷이 머리 위로 떠오릅니다 — 2026-12-16 실기에서 잡았습니다.)
  - 치수는 **키 1.7m · 어깨 0.45m** 사람 비율 기준(`buildDungeonArmor`).
- **어디서 보이나**: `TaerinField` 의 `combatRoom = room === "hunt" || room === "dungeon"` 에서만
  `weaponGear`·`armorGear` 를 3D 에 넘깁니다. **마을 · 채집·낚시 · 꾸미기 스튜디오**는 원래 옷 그대로.
- 검사용 손잡이: `__taerinRoom().gear` = `{ weapon:{baseId,level,shape,pieces,visible}, armor:{…,attached} }`.

## 2. 스탯 — 강화가 실제로 오른다 (한 곳에서만 계산)

`taerinDungeon.gearStats(gear, level)` **하나**를 목록·배지·전투가 같이 씁니다.

| 장비 | 공식 | 예 |
| --- | --- | --- |
| 무기 | `공격 = power + level` | 성검(28) +12 → **40** |
| 방어구 | `방어 = power + level`, `최대 HP += (power+level) × 12` | 서리 판금(11) +6 → 방어 17 · HP +204 |

- 장착 스탯은 **사냥터 방에서도 그대로**(예전에는 던전에서만 더해져 사냥터에서 풀렸습니다).
- HUD(`TaerinVitals`)에 `⚔️공격 · 🛡️방어` 가 표시되고, 실제 몬스터 피해·피격 감소에 쓰입니다.

## 3. 밸런스 (`taerinBalance.ts` 한 곳)

기본 장비 = 공격 4 · HP 60 (교환소 장비 없음). `simulateFight` 가 화면과 같은 규칙(0.5초 휘두르기 ·
보스 1.9초 반격 · 갑옷 70% 상한 · 5초 뒤 회복)으로 검사합니다.

| 존/보스 | HP | 한 대 피해 | 기본 장비 결과 |
| --- | --- | --- | --- |
| 사냥터 존 1 | 24 | 3 | **무난** (2.5초, HP 95%) |
| 사냥터 존 2 | 90 | 10 | 아프고 오래 (9초, HP 33%) |
| 사냥터 존 3 | 420 | 18 | **불가** (던전 3단계 장비 필요) |
| 사냥터 보스 | 1400 | 30 | **불가** (5단계 장비+강화) |

| 던전 보스 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HP | 60 | 100 | 700 | 1100 | 1500 | 2000 | 2600 | 3200 | 3900 | 4800 |
| 공격 | 6 | 10 | 20 | 26 | 32 | 40 | 48 | 56 | 64 | 74 |

- **1번**: 기본 장비로 쉽게(HP 70%) · **2번**: 아슬아슬(HP 17%).
- **3~10번**: 기본 장비 불가 · 바로 앞 단계 장비(+0)로 **혼자 불가** → **2인 파티면 가능** · **+10 강화면 혼자 가능**.
- 검사: `src/lib/taerinBalance.test.ts` (15건).

## 4. 친구와 파티 · 파티 던전 동시 입장

### 화면 (`TaerinPartySheet` · `taerinParty.ts`)
- 던전 입구 상단 `🤝` 버튼(인원 배지) → **파티 만들기 / 코드 6자리 참가 / 열린 파티 목록 / 초대 링크 복사**.
- 초대 링크: `https://mbti.hancum.com/#/taerin-dungeon?party=CODE` — 열면 자동 참가.
- **일반 유저가 혼자 들어오면** `data-party-guard` 안내가 화면을 덮고 파티 창을 엽니다.
  **관리자**(`canManageVillage()`)만 1인 테스트 입장.

### 서버 (`routers/taerin_party.py` · `taerin_party_store.py`)

| 경로 | 하는 일 |
| --- | --- |
| `POST /api/taerin/party` | 파티 만들기(6자리 코드) |
| `POST /api/taerin/party/{code}/join` | 코드로 참가(정원 4명) |
| `POST /api/taerin/party/{code}/state` | 내 자리·걷기·공격·장비 올리기(1.2초) |
| `POST /api/taerin/party/{code}/enter` | 던전 방 입장 — **2명 미만이면 403**(관리자 예외) |
| `POST /api/taerin/party/{code}/attack` | 보스 한 대 — 서버가 HP 를 깎고 **처치 시 각자 드롭** |
| `POST /api/taerin/party/{code}/leave` · `GET /{code}` · `GET /open` | 나가기 · 상태 · 열린 파티 |

- 보스 HP·리젠(45초)·드롭은 **서버가 정합니다**(피해 1~600 클램프, 같은 사람 0.35초 중복 타격 무시).
- 2인 이상 파티에서 내 화면은 **먼저 죽이지 않습니다**(`setServerBossAuthority`) — 서버 HP 로만 쓰러집니다.
- 파티원 아바타는 **인형(`buildAvatarFigure`)** 으로 세우고, 그 사람의 무기·갑옷 외형과 **공격 모션**을 함께 그립니다.
- 요청 제한: `state`·`attack` POST → `play`(분당 360). 하트비트 1.2초 + 공격 0.5초 = 분당 170 으로 한도 안.

## 5. 캐릭터 창은 3D VRM

- `TaerinAvatar3DView` — 아바타 스튜디오와 같은 `createGearPreview`(vrm, `showGear:false`)로 그립니다.
- 성별·머리·머리색·옷·옷색·머리 위/얼굴/등 소품이 **그대로** 보입니다(2D 그림은 WebGL 실패 시에만).
- 검사: `02-profile-3d.png` · `__taerinGearPreview().look`.

## 6. 검증

```bash
cd behavior-mbti-game && npx tsc --noEmit && npm test && npm run build
python3 scripts/check_v3130.py          # 장비 외형 · 사냥터 유지 · 밸런스 · 혼자 입장 안내 · 3D 캐릭터 창
python3 scripts/check_v3130_party.py    # 2인 파티 · 동시 입장 · 보스 HP 공유 · 각자 보상(로컬 서버)
cd ../office-server-v2 && python3 -m pytest -q
```

`check_v3130.py` 의 ⑦ 은 **+0 과 +20 을 같은 보스에 한 대씩** 때려 실제 피해·최대 HP 차이를 비교합니다.
스크린샷: `downloads/taerin-v3130/` (`03c-dungeon-gear-closeup` · `04-hunt-gear-stats` · `02-profile-3d` ·
`05-solo-party-guard` · `10~12-party-*`).

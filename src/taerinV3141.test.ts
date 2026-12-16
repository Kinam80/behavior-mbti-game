/**
 * 🔧 v3.14.1 — 아바타 생성 일원화 · 공용 채널 동기화 · 습격 HUD 정리 규칙 점검.
 *
 * 2026-12-16 두 폰 실기 제보(사진 6858·6859):
 *  ① 스튜디오 [적용하기]만 누르면 서버엔 아바타가 없어 밖에 나오면 또 '아바타 만들기'가 뜸
 *  ② 아바타가 없는 손님은 1채널 배지도 없고 서로의 아바타도 안 보임 · 채널 인원이 1/10명으로 흔들림
 *  ③ 습격 중 손님에게도 HP·휘두르기·조이스틱이 뜨고 '아바타 만들기' 배너와 겹침
 *  ④ 습격 중 3D 간판(`어린이 MBTI` / `색깔 마을`)이 포개짐
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import { guestChannelName } from "./lib/taerinChannels";

const file = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");
const repoFile = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");

const world3d = file("./components/TaerinWorld3D.tsx");
const avatarScreen = file("./components/TaerinAvatar.tsx");
const studio = file("./components/TaerinAvatarStudio.tsx");
const roomHook = file("./lib/useTaerinWorldRoom.ts");
const styles = file("./styles.css");
const serverAvatar = repoFile("../../office-server-v2/taerin_avatar.py");
const serverRooms = repoFile("../../office-server-v2/routers/taerin_world_rooms.py");
const serverChannels = repoFile("../../office-server-v2/routers/taerin_world_channels.py");

function installStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, String(value)),
        removeItem: (key: string) => void store.delete(key),
      },
    },
    configurable: true,
  });
  return store;
}

describe("🏷️ v3.14.1 — 버전", () => {
  it("화면 버전이 최신(v3.14.2)이고 설명에 아바타 생성·채널·HUD 수정이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.15.2");
    expect(TAERIN_VERSION_NOTE).toContain("아바타 생성 일원화");
    expect(TAERIN_VERSION_NOTE).toContain("1채널");
    expect(TAERIN_VERSION_NOTE).toContain("서버에 등록");
    expect(TAERIN_VERSION_NOTE).toContain("v3.14.0");
  });
});

describe("👋 손님도 공용 채널에 들어간다", () => {
  it("손님 이름은 `손님` + 브라우저 4자리이고 같은 기기에서는 그대로다", () => {
    installStorage();
    const first = guestChannelName();
    expect(first).toMatch(/^손님[A-Z0-9]{4}$/);
    expect(guestChannelName()).toBe(first);
  });

  it("마을은 아바타 유무와 상관없이 1채널에 자동 입장하고 배지를 보여 준다", () => {
    expect(world3d).toContain("guestChannelName()");
    expect(world3d).toContain("const channelName = hasAvatar ? name : guestName;");
    expect(world3d).toContain("if (inviteCode || !ready || roomCode) return;");
    expect(world3d).not.toContain("if (inviteCode || !hasAvatar || !ready || roomCode) return;");
    // 상단 배지는 초대 링크로 들어온 방이 아닐 때는 아바타 없이도 보입니다.
    expect(world3d).toContain("{!inviteCode ? (\n          <TaerinChannelBadge");
  });

  it("방 입장 effect 는 자리 객체가 아니라 문자열(memberId·token)에만 반응한다", () => {
    expect(roomHook).toContain('const seatMemberId = options.seat?.memberId ?? "";');
    expect(roomHook).toContain('const seatToken = options.seat?.token ?? "";');
    expect(roomHook).not.toContain("if (seatOverride) {");
    expect(roomHook).toContain("hasSeatOverride, keepOnUnmount, nickname, place, ready, seatMemberId, seatToken");
    expect(world3d).toContain("const roomSeat = useMemo(");
    expect(world3d).toContain("seat: roomSeat,");
  });

  it("손님 초대 문구는 진짜 초대 링크(inviteCode)가 있을 때만 나온다", () => {
    expect(world3d).toContain("{inviteCode && roomCode ? (");
  });
});

describe("⚔️ 아바타가 없는 손님에게는 전투 HUD·조이스틱이 없다", () => {
  it("v3.15.0 — 마을은 방어 타워 HUD 만 그리고, 손님에게는 타워 버튼도 보이지 않는다", () => {
    /* 2026-12-16 확정 사양(#20032)으로 마을에서 휘두르기·HP·공격력·방어력 HUD 를 없앴습니다.
       남은 것은 방어 타워 습격 HUD(raidHud)와 `[방어 타워 강화]` 버튼입니다. */
    expect(world3d).not.toContain("휘두르기\n          </button>");
    expect(world3d).toContain("taerin-world-tower");
    expect(world3d).toContain("taerin-world-hunt is-tower");
    expect(world3d).toContain('<TaerinFaint show={hasAvatar && battleFaint} where="마을 입구" />');
    // 조이스틱·친구 버튼은 예전부터 hasAvatar 조건
    expect(world3d).toContain("{hasAvatar && !chatOpen && !typing ? (\n        <WorldJoystick");
  });

  it("손님 배너는 하단 통제줄 위에 떠서 HUD·채팅과 겹치지 않는다", () => {
    const block = styles.slice(styles.indexOf(".taerin-world-guest {"), styles.indexOf(".taerin-world-guest {") + 400);
    expect(block).toContain("bottom: var(--tw-stick-bottom)");
    expect(styles).toContain(".taerin-world.is-battle .taerin-world-attack {");
  });
});

describe("🏷️ 습격 중 3D 간판 겹침", () => {
  it("이름표를 한 프레임에 모아 겹치면 비켜 세우거나 숨긴다", () => {
    expect(world3d).toContain("const applyBeats = (beats: WorldBeat[]) => {");
    expect(world3d).toContain("frameBeats.length = 0;");
    expect(world3d).toContain("world.syncLabels(width, height, (beat) => frameBeats.push(beat));");
    expect(world3d).toContain("item.lift -= item.h + 6;");
  });
});

describe("✨ 아바타 생성 일원화 (생성 → 서버 등록 → 로컬 확정 → 마을 스폰)", () => {
  it("신규 유저에게는 생성 카드와 [✨ 아바타 생성하기] 버튼이 보인다", () => {
    expect(avatarScreen).toContain('data-edit-id="av-create"');
    expect(avatarScreen).toContain("✨ 아바타 생성하기");
    expect(avatarScreen).toContain("const handleCreate = useCallback(");
    expect(avatarScreen).toContain("const handleCreateLoad = useCallback(");
    expect(avatarScreen).toContain("goToWorldSoon()");
    expect(styles).toContain(".taerin-av-create {");
  });

  it("생성은 서버 저장이 성공한 뒤에만 기기(localStorage)에 확정한다", () => {
    const create = avatarScreen.slice(
      avatarScreen.indexOf("const handleCreate = useCallback("),
      avatarScreen.indexOf("const handleCreateLoad = useCallback("),
    );
    const saveAt = create.indexOf("await saveAvatarToServer(");
    const storeAt = create.indexOf("storeAvatar(next);");
    const rememberAt = create.indexOf("rememberAvatarAccount(");
    expect(saveAt).toBeGreaterThan(-1);
    expect(storeAt).toBeGreaterThan(saveAt);
    expect(rememberAt).toBeGreaterThan(saveAt);
    expect(create).toContain("아바타를 만들지 못했어요");
  });

  it("수정([✅ 적용하기])도 서버 저장 성공 뒤에만 기기에 확정하고, 실패하면 이유를 보여 준다", () => {
    const apply = avatarScreen.slice(
      avatarScreen.indexOf("const handleApply = useCallback("),
      avatarScreen.indexOf("const handleRevert = useCallback("),
    );
    const saveAt = apply.indexOf("await saveAvatarToServer({ nickname, key, config: next, adminKey })");
    const storeAt = apply.indexOf("storeAvatar(next);", saveAt);
    expect(saveAt).toBeGreaterThan(-1);
    expect(storeAt).toBeGreaterThan(saveAt);
    expect(apply).toContain("서버에 저장하지 못했어요");
  });

  it("스튜디오 안에서도 신규 유저는 닉네임·접속 키를 넣고 바로 생성한다", () => {
    expect(studio).toContain("createMode?: boolean;");
    expect(studio).toContain('data-edit-id="av-studio-create"');
    expect(studio).toContain("✨ 아바타 생성하기");
    expect(studio).toContain("✅ 적용하기");
    expect(studio).toContain("onCreate ?? onApply");
    expect(styles).toContain(".taerin-studio-create {");
    expect(styles).toContain(".taerin-studio-apply.is-create {");
  });

  it("아바타가 바뀌면 마을 화면이 즉시 다시 읽는다", () => {
    expect(avatarScreen).toContain('window.dispatchEvent(new Event("taerin:avatar-updated"))');
    expect(world3d).toContain('window.addEventListener("taerin:avatar-updated", refresh)');
  });

  it("신규 유저에게는 아래 [✅ 적용하기] 저장줄을 숨긴다", () => {
    expect(avatarScreen).toContain('{mode === "look" && identity ? (');
  });
});

describe("🗄️ 서버 — 앱의 새 파츠와 기본 옷을 그대로 받는다", () => {
  it("taerin_avatar.py 목록에 v3.10.0 파츠(tee·uniform·braid·face·back·hand)가 있다", () => {
    expect(serverAvatar).toContain('"tee"');
    expect(serverAvatar).toContain('"uniform"');
    expect(serverAvatar).toContain('"braid"');
    expect(serverAvatar).toContain('"milk"');
    expect(serverAvatar).toContain('"face":');
    expect(serverAvatar).toContain('"round-glasses"');
    expect(serverAvatar).toContain('"backpack"');
    expect(serverAvatar).toContain('"umbrella"');
    expect(serverAvatar).toContain('"outfit": "tee"');
  });

  it("관리자 전용은 앱의 admin 파츠와 같다(왕관·고양이 귀·천사 날개는 누구나)", () => {
    const admin = serverAvatar.slice(serverAvatar.indexOf("ADMIN_ONLY:"), serverAvatar.indexOf("class AvatarError"));
    expect(admin).toContain('"hanbok", "princess", "magical"');
    expect(admin).toContain('"accessory": ("tiara",)');
    expect(admin).toContain('"hand": ("wand",)');
    expect(admin).not.toContain("cat-ears");
    expect(admin).not.toContain("angel");
    expect(admin).not.toContain("crown");
  });

  it("채널·방 동기화도 얼굴·등·손 소품과 새 파츠를 받는다", () => {
    expect(serverRooms).toContain('"hair": (');
    expect(serverRooms).toContain('"outfit": (');
    expect(serverRooms).toContain('"face": ("none", "round-glasses"');
    expect(serverRooms).toContain("face: str | None = None");
    expect(serverChannels).toContain("face: str | None = None");
    expect(serverChannels).toContain("back: str | None = None");
    expect(serverChannels).toContain("hand: str | None = None");
  });

  it("다른 폰(다른 client_id)이 같은 닉네임으로 와도 자기 자리를 받는다", () => {
    expect(serverRooms).toContain("found = _find_member_by_client(client_id, moment)\n        if found is None and not str(client_id or \"\").strip():");
    // 손님이 아바타를 만들고 돌아오면 이름표를 새 이름으로 바꿉니다.
    expect(serverRooms).toContain("member.nickname = _unique_nickname(room, name, moment)");
  });
});

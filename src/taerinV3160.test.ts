// @vitest-environment jsdom
/**
 * 🧑‍🤝‍🧑 v3.16.0 — **다른 사람도 자기 VRM 으로** · 눌러서 파티/귓속말/친구 · 말풍선 정리
 *
 * 2026-12-17 사용자 실기 사진 2장(`6904`·`6905`):
 *   "두 폰으로 같은 1채널에 들어왔는데 내 캐릭터만 VRM 이고 상대는 블록 인형이야.
 *    서로가 서로를 꾸민 그대로 보여야지."
 * 그리고 같은 날 추가 요청(사진 `6906`, #20702):
 *   · 상대를 누르면 파티·귓속말·친구 메뉴
 *   · 말풍선이 이름표에 가리지 않게
 *   · 내 말이 상대 화면 머리 위에도
 *   · 입력창 위 3초 미리보기 · 펼친 채팅창 바닥 밀착
 *
 * 실기 픽셀 확인은 `downloads/taerin-v3160/`(2인 브라우저 동시 접속)가 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**을 숫자·구조로 잡습니다.
 */

import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS } from "./lib/taerinAvatar";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import {
  MEMBER_COLLIDER_HEIGHT,
  makeMemberCollider,
  memberLookKey,
} from "./lib/taerinMemberAvatar";
import { inSameParty } from "./lib/taerinMemberActions";
import { readPartyCode, rememberPartyCode } from "./lib/taerinParty";
import type { PartyState } from "./lib/taerinParty";
import worldRaw from "./lib/taerinWorld.ts?raw";
import fieldRaw from "./lib/taerinField3D.ts?raw";
import vrmRaw from "./lib/taerinVrm.ts?raw";
import vrmLookRaw from "./lib/taerinVrmLook.ts?raw";
import memberRaw from "./lib/taerinMemberAvatar.ts?raw";
import actionsRaw from "./lib/taerinMemberActions.ts?raw";
import world3dRaw from "./components/TaerinWorld3D.tsx?raw";
import field3dRaw from "./components/TaerinField.tsx?raw";
import menuRaw from "./components/TaerinMemberMenu.tsx?raw";
import stylesRaw from "./styles.css?raw";

describe("🏷️ v3.16.0 — 버전", () => {
  it("화면 버전이 v3.16.0 이고 설명에 VRM 동기화·터치 메뉴가 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.17.0");
    expect(TAERIN_VERSION_NOTE).toContain("v3.16.0");
    expect(TAERIN_VERSION_NOTE).toContain("VRM");
    expect(TAERIN_VERSION_NOTE).toContain("파티");
    expect(TAERIN_VERSION_NOTE).toContain("귓속말");
    expect(TAERIN_VERSION_NOTE).toContain("말풍선");
  });
});

describe("🧑‍🤝‍🧑 다른 사람 아바타 규칙", () => {
  it("친구 아바타는 **내 옷장을 따라오지 않는다**(lookFollow: false)", () => {
    /* mountVrmAvatar 에 `lookFollow` 옵션이 있고 기본은 따라오기(true)여야 합니다. */
    expect(vrmRaw).toContain("lookFollow?: boolean");
    expect(vrmRaw).toContain("options.lookFollow === false");
    /* 친구 도구는 항상 false 로 부릅니다. */
    expect(memberRaw).toContain("lookFollow: false");
  });

  it("친구·파티원은 성별당 한 번 받은 템플릿을 **복제**해 세운다(사람마다 새로 받지 않음)", () => {
    expect(memberRaw).toContain("mountVrmAvatar");
    /* 12~14MB 파일을 사람 수만큼 받으면 폰에서 못 버팁니다. */
    expect(memberRaw).not.toContain("loadVrmAvatar(");
    expect(vrmRaw).toContain("const templates = new Map<VrmGender, Promise<VrmTemplate>>()");
  });

  it("쳤을 때 소품·재질을 반납한다(releaseVrmLook + dispose)", () => {
    expect(vrmLookRaw).toContain("export function releaseVrmLook(");
    expect(memberRaw).toContain("releaseVrmLook(root)");
    /* 마을: VRM 을 먼저 떼고 기하를 정리(순서가 바뀌면 공용 기하가 지워집니다). */
    const worldRemove = worldRaw.slice(worldRaw.indexOf("function removeFriend"), worldRaw.indexOf("function setFriends"));
    expect(worldRemove.indexOf("entry.vrm?.dispose()")).toBeGreaterThan(-1);
    expect(worldRemove.indexOf("entry.vrm?.dispose()")).toBeLessThan(worldRemove.indexOf("mesh.geometry?.dispose()"));
    const fieldRemove = fieldRaw.slice(fieldRaw.indexOf("function removeMateEntry"), fieldRaw.indexOf("function buildMate"));
    expect(fieldRemove.indexOf("entry.vrm?.dispose()")).toBeLessThan(fieldRemove.indexOf("mesh.geometry?.dispose?.()"));
  });

  it("파츠 지문은 겉모습을 바꾸는 칸을 모두 담는다(옷색·머리색 포함)", () => {
    const base = memberLookKey(AVATAR_DEFAULT_PARTS);
    const changed = memberLookKey({ ...AVATAR_DEFAULT_PARTS, outfitColor: "#ff0000" });
    const hair = memberLookKey({ ...AVATAR_DEFAULT_PARTS, hair: "bob" });
    const gender = memberLookKey({ ...AVATAR_DEFAULT_PARTS, gender: "boy" });
    expect(base).not.toBe(changed);
    expect(base).not.toBe(hair);
    expect(base).not.toBe(gender);
  });

  it("마을·사냥터 모두 친구/파티원을 VRM 으로 세운다", () => {
    expect(worldRaw).toContain("mountMemberAvatar(");
    expect(fieldRaw).toContain("mountMemberAvatar(");
    /* 로드 실패 때만 블록 인형 몸이 돌아옵니다. */
    expect(worldRaw).toContain("blockBody: figure.body");
    expect(fieldRaw).toContain("blockBody: mateFigure.body");
  });
});

describe("👆 터치 — 투명 콜라이더로 상대를 잡는다", () => {
  it("콜라이더는 화면에 안 보이지만 레이캐스트에 잡힌다", () => {
    const root = new THREE.Group();
    const collider = makeMemberCollider({ kind: "member", id: "m1", nickname: "대장" });
    root.add(collider);
    /* 몸통은 화면에 그리지 않습니다(그리면 반투명 상자가 보입니다). */
    expect(collider.visible).toBe(false);
    expect((collider.material as THREE.Material).visible).toBe(false);

    root.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 1.0, 4), new THREE.Vector3(0, 0, -1));
    const hits = raycaster.intersectObjects([root], true);
    expect(hits.length).toBeGreaterThan(0);
    /* 맞은 메시에서 위로 올라가면 그 사람 히트 정보가 나옵니다. */
    let node: THREE.Object3D | null = hits[0]!.object;
    let found: { kind?: string; nickname?: string } | null = null;
    while (node) {
      const data = node.userData?.hit as { kind?: string; nickname?: string } | undefined;
      if (data) {
        found = data;
        break;
      }
      node = node.parent;
    }
    expect(found?.kind).toBe("member");
    expect(found?.nickname).toBe("대장");
    expect(MEMBER_COLLIDER_HEIGHT).toBeGreaterThan(1.5);
  });

  it("이름표도 눌러서 메뉴를 연다(작은 VRM 을 못 맞혀도)", () => {
    expect(world3dRaw).toContain("onClick={() => openMemberMenu(friend.id, friend.nickname)}");
  });

  it("탭과 드래그(시점 회전)를 구분한다 — 마을 12px·700ms / 사냥터 6px", () => {
    expect(world3dRaw).toContain("state.moved < 12 && performance.now() - state.time < 700");
    expect(field3dRaw).toContain('hit?.kind === "member"');
  });
});

describe("🤝 파티 · 🤫 귓속말 · 💛 친구 메뉴", () => {
  it("세 가지가 한 시트에 있다", () => {
    expect(menuRaw).toContain("파티");
    expect(menuRaw).toContain("귓속말하기");
    expect(menuRaw).toContain("친구하기");
    /* 이미 파티원·친구면 버튼이 상태 안내로 바뀝니다(죽은 버튼 금지). */
    expect(menuRaw).toContain("partyEnabled");
    expect(menuRaw).toContain("friendEnabled");
  });

  it("파티 규칙 — 같은 파티면 안내, 내 파티가 있으면 코드를 귓속말로", () => {
    expect(actionsRaw).toContain("export function inSameParty(");
    expect(actionsRaw).toContain("이미 같은 파티예요");
    expect(actionsRaw).toContain("listOpenParties()");
    expect(actionsRaw).toContain("channel: \"whisper\"");
    expect(actionsRaw).toContain("createParty(identity)");
    expect(actionsRaw).toContain("joinParty(theirs.code, identity)");
  });

  it("같은 파티인지 이름으로 판단한다", () => {
    const state = {
      code: "AB12",
      members: [{ id: "1", nickname: "대장" }, { id: "2", nickname: "관리자" }],
      member_count: 2,
    } as unknown as PartyState;
    expect(inSameParty(state, "대장")).toBe(true);
    expect(inSameParty(state, "관리자")).toBe(true);
    expect(inSameParty(state, "낯선사람")).toBe(false);
    expect(inSameParty(null, "대장")).toBe(false);
  });

  it("마을에서 맺은 파티 코드를 기억해 던전까지 이어진다", () => {
    rememberPartyCode("ab12");
    expect(readPartyCode()).toBe("AB12");
    rememberPartyCode("");
    expect(readPartyCode()).toBe("AB12");
    expect(field3dRaw).toContain("readPartyCode()");
  });

  it("던전에는 채팅창이 없으니 시트 안에서 귓속말을 보낸다", () => {
    expect(field3dRaw).toContain("whisper={{");
    expect(field3dRaw).toContain("memberWhisperNow");
    expect(actionsRaw).toContain("export async function whisperMember(");
  });
});

describe("💬 말풍선 · 채팅", () => {
  it("말풍선이 이름표보다 **위에** 그려지고, 겹치면 이름표가 비켜 선다", () => {
    /* 자리 잡는 순서: 내 이름표(6) → 친구 이름표(5) → 말풍선(4) */
    expect(world3dRaw).toContain('beat.key === "player"\n            ? 6');
    expect(world3dRaw).toContain('beat.key.startsWith("friend:")\n              ? 5');
    /* z-index: 말풍선 32 > 내 이름표 26 > 친구 이름표 24 */
    expect(world3dRaw).toContain('priority >= 5 ? "32" : beat.key === "player" ? "26"');
    /* 말풍선·이름표는 겹쳐도 숨기지 않고 위로 비켜 섭니다. */
    expect(world3dRaw).toContain("item.priority >= 2");
  });

  it("내가 보낸 말이 상대 화면 머리 위에도 뜬다(위치 동기화로 함께 전송)", () => {
    expect(world3dRaw).toContain("room.say(message.text)");
    expect(world3dRaw).toContain("if (channel !== \"whisper\") {");
  });

  it("입력창 바로 위 3초 미리보기", () => {
    expect(world3dRaw).toContain("showChatPeek(message.text, true)");
    expect(world3dRaw).toContain("showChatPeek(incomingLine.text, false, incomingLine.from)");
    expect(world3dRaw).toContain("window.setTimeout(() => setChatPeek(null), 3000)");
    expect(stylesRaw).toContain(".taerin-chat-peek");
    expect(stylesRaw).toContain("bottom: calc(100% + 5px)");
  });

  it("펼친 채팅창은 바닥에 딱 붙는다(여백 정리)", () => {
    expect(stylesRaw).toContain(".taerin-world-chatbar.is-open {");
    expect(stylesRaw).toContain(".taerin-world-chatbar.is-open .taerin-chat-channels {");
    const open = stylesRaw.slice(stylesRaw.indexOf(".taerin-world-chatbar.is-open {"));
    expect(open).toContain("gap: 3px");
  });
});

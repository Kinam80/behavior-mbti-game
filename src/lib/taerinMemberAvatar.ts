/**
 * 🧑‍🤝‍🧑 v3.16.0 — **다른 사람(친구·파티원)의 VRM 아바타**를 세우는 공통 도구.
 *
 * 2026-12-17 권기남 님 실기 사진 2장(`6904`·`6905`):
 *   "두 폰으로 같은 1채널에 들어왔는데, 내 캐릭터만 VRM 이고 상대는 옛날 블록 인형이잖아.
 *    서로가 서로를 꾸민 그대로 보여야지."
 *
 * 그때까지 친구·파티원은 `buildAvatarFigure`(로폴리 블록 인형)로만 그려졌습니다.
 * 이제 그 자리에 **그 사람이 고른 파츠 그대로의 VRM**을 세웁니다.
 *
 * 지켜야 할 것(폰에서 10명이 함께 있어도 버터야 합니다)
 * - **모델·기하는 공용**: 12~14MB `.vrm` 은 성별당 한 번만 받고(`taerinVrm` 템플릿),
 *   껍데기는 `SkeletonUtils.clone` 으로 복제합니다. 사람마다 새로 받지 않습니다.
 * - **내 옷장 따라오기 금지**: `lookFollow: false` — 내가 옷을 갈아입어도 친구는 그대로.
 * - **크기는 모두 같은 기본값**: 편집기에서 내 키만 키웠다고 친구가 같이 커지면 안 됩니다.
 * - **실패해도 빈 화면 금지**: 로드가 실패하면 블록 인형 몸을 다시 보여 줍니다(`onFail`).
 * - **치울 때 소품까지 반납**: `releaseVrmLook` + `dispose` 로 재질·소품을 정리합니다.
 * - **손가락이 잘 닿게**: 투명 원기둥 콜라이더(`visible=false`)를 함께 세웁니다.
 *   (Three 의 레이캐스트는 `visible` 을 보지 않으므로 화면에는 안 보이고 터치만 잡힙니다.)
 */

import * as THREE from "three";
import type { AvatarParts } from "./taerinAvatar";
import { VRM_SCALE_DEFAULT, mountVrmAvatar, type VrmAnimInput, type VrmRig } from "./taerinVrm";
import { releaseVrmLook } from "./taerinVrmLook";

/** 손가락이 잡아야 하는 몸통 반지름(m) — 인형·VRM 어깨보다 조금 넉넉하게 */
export const MEMBER_COLLIDER_RADIUS = 0.42;
/** 콜라이더 높이(m) — 발밑부터 머리 끝까지 */
export const MEMBER_COLLIDER_HEIGHT = 1.9;

/** `userData.hit` 에 넣을 값 — 화면(마을·사냥터)이 각자 정합니다. */
export type MemberHitData = { kind: "member"; id: string; nickname: string };

export interface MemberAvatar {
  /** VRM 이 실제로 섰는가(검사·디버그용) */
  ready: () => boolean;
  /** 뼈·손에 장비를 붙이려고 쓰는 리그(없으면 null) */
  rig: () => VrmRig | null;
  /** 걷기·자세 — 친구의 위치·걷기 값을 그대로 넘깁니다 */
  update: (input: VrmAnimInput) => void;
  /** 씬에서 치우기 — 소품·재질·콜라이더까지 반납 */
  dispose: () => void;
}

/**
 * 투명 콜라이더 하나 — 몸통을 감싸 **터치만** 받습니다.
 * `visible = false` 라 그려지지 않고, 재질도 공용이라 사람마다 메모리를 거의 쓰지 않습니다.
 */
const colliderGeometry = new THREE.CylinderGeometry(
  MEMBER_COLLIDER_RADIUS * 0.82,
  MEMBER_COLLIDER_RADIUS,
  MEMBER_COLLIDER_HEIGHT,
  10,
  1,
  true,
);
const colliderMaterial = new THREE.MeshBasicMaterial({ visible: false });

export function makeMemberCollider(hit: MemberHitData): THREE.Mesh {
  const mesh = new THREE.Mesh(colliderGeometry, colliderMaterial);
  mesh.position.y = MEMBER_COLLIDER_HEIGHT / 2;
  mesh.visible = false;
  /* 색을 그리지 않는 재질 — 화면에는 보이지 않지만 레이캐스트는 잡습니다. */
  mesh.userData.hit = hit;
  mesh.name = `member-collider:${hit.id}`;
  return mesh;
}

export interface MemberAvatarOptions {
  /** 그 사람의 인형 root(위치·회전이 붙는 그룹) — VRM 을 여기에 붙입니다. */
  parent: THREE.Object3D;
  /** 그 사람이 꾸민 파츠(서버가 준 값) */
  parts: AvatarParts;
  /** VRM 이 서면 감출 로폴리 몸 — 로드에 실패하면 이 몸이 그대로 보입니다. */
  blockBody?: THREE.Object3D | null;
  /** 터치용 히트 정보 — 넘기면 투명 콜라이더를 함께 세웁니다. */
  hit?: MemberHitData | null;
  /** 크기 배율 — 기본은 **모두 같은 값**(내 편집기 설정을 따라가지 않음) */
  scale?: number;
  onReady?: (rig: VrmRig) => void;
  onFail?: () => void;
}

/**
 * 다른 사람 한 명의 VRM 을 세웁니다.
 *
 * 부르는 즉시(템플릿이 이미 받아져 있으면 첫 프레임에) 서고, 그동안에는 블록 인형이
 * 서 있습니다. `parts` 의 성별·머리·옷·소품은 `applyVrmLook` 이 그대로 입힙니다.
 */
export function mountMemberAvatar(options: MemberAvatarOptions): MemberAvatar {
  const { parts } = options;
  let collider: THREE.Mesh | null = null;
  let disposed = false;

  if (options.hit) {
    collider = makeMemberCollider(options.hit);
    options.parent.add(collider);
  }

  let mounted: VrmRig | null = null;

  const inner = mountVrmAvatar({
    parent: options.parent,
    gender: parts.gender === "boy" ? "boy" : "girl",
    parts,
    /* 🧑‍🤝‍🧑 친구 아바타는 **내 옷장을 따라오지 않습니다.** */
    lookFollow: false,
    /* 키는 모두 같은 기본값 — 내 편집기 배율(0.8~1.6)이 남에게 번지지 않게. */
    scale: options.scale ?? VRM_SCALE_DEFAULT,
    delayMs: 0,
    onReady: (ready) => {
      if (disposed) {
        ready.dispose();
        return;
      }
      mounted = ready;
      /* VRM 이 섰으니 블록 인형 몸은 감춥니다(그림자·우산은 root 에 남습니다). */
      if (options.blockBody) options.blockBody.visible = false;
      options.onReady?.(ready);
    },
    onFail: () => {
      /* 실패 — 블록 인형이 그대로 서서 같이 놀 수 있습니다. */
      if (options.blockBody) options.blockBody.visible = true;
      options.onFail?.();
    },
  });

  return {
    ready: () => Boolean(mounted?.ready()),
    rig: () => (mounted?.ready() ? mounted : null),
    update: (input: VrmAnimInput) => mounted?.update(input),
    dispose: () => {
      disposed = true;
      const root = mounted?.root() ?? null;
      if (root) releaseVrmLook(root);
      inner.dispose();
      mounted = null;
      if (collider) {
        collider.parent?.remove(collider);
        collider = null;
      }
    },
  };
}

/**
 * 그 사람의 파츠가 실제로 겉모습을 바꾸는가 — 인형을 다시 지을지 판단하는 지문.
 *
 * 마을(`taerinWorld`)·사냥터(`taerinField3D`)가 같은 규칙을 쓰도록 여기에 둡니다.
 * (색만 바뀌어도 VRM 옷·머리를 다시 입혀야 하므로 색까지 넣습니다.)
 */
export function memberLookKey(parts: AvatarParts): string {
  return [
    parts.gender,
    parts.skin,
    parts.hair,
    parts.hairColor,
    parts.outfit,
    parts.outfitColor,
    parts.accessory,
    parts.face,
    parts.back,
    parts.hand,
  ]
    .map((value) => String(value ?? ""))
    .join("|");
}

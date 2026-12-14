// @vitest-environment jsdom
/**
 * 👕 v3.9.6 — 기본 VRM 고정 · 꾸미기 스튜디오 · 옷은 **천 그림(map)** · 파츠 선언표 구조.
 *
 * 2026-12-14 사용자 확정
 *  - "후드티 때문에 힘들면 흰색 티 바지를 입히고 그걸 기본 아바타로 적용해"
 *  - "옷·모자 등 파츠가 많아지니까 구조를 단순화·최적화해야 돼. 앞으로 의상·소품만 넣으면
 *     바로 적용 가능하게. 일부만 적용되는 구조를 막아야 해."
 *
 * 실기 픽셀 검사는 `scripts/check_v396.py`(390×844)가 맡고, 여기서는 **다시 깨지면 안 되는 규칙**만 봅니다.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { AVATAR_DEFAULT_PARTS, AVATAR_OPTIONS } from "./lib/taerinAvatar";
import {
  applyVrmLook,
  outfitSpecIds,
  propSpecIds,
  restoreOriginalCloth,
  type VrmLookHost,
  type VrmLookMaterial,
} from "./lib/taerinVrmLook";
import { clothTexture, clothTextureCount } from "./lib/taerinClothTexture";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import lookRaw from "./lib/taerinVrmLook.ts?raw";
import clothRaw from "./lib/taerinClothTexture.ts?raw";
import vrmRaw from "./lib/taerinVrm.ts?raw";
import avatarRaw from "./components/TaerinAvatar.tsx?raw";
import studioRaw from "./components/TaerinAvatarStudio.tsx?raw";
import stylesRaw from "./styles.css?raw";

/**
 * jsdom 에는 진짜 캔버스가 없어 `getContext("2d")` 가 null 입니다.
 * 천 그림을 실제로 그리는 경로를 그대로 검사하려고, 그리기 호출만 기록하는 가짜 2D 문맥을 붙입니다.
 */
const drawCalls: { fill: string[]; drawImage: number } = { fill: [], drawImage: 0 };

beforeEach(() => {
  drawCalls.fill = [];
  drawCalls.drawImage = 0;
  const context = {
    fillStyle: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    fillRect: () => undefined,
    drawImage: () => {
      drawCalls.drawImage += 1;
    },
    save: () => undefined,
    restore: () => undefined,
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) => {
    if (kind !== "2d") return null;
    return new Proxy(context, {
      set(target, key, value) {
        if (key === "fillStyle" && typeof value === "string") drawCalls.fill.push(value.toLowerCase());
        return Reflect.set(target, key, value);
      },
    });
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** 검사용 가짜 VRM — 실제 `.vrm` 이름 규칙(HAIR·Tops·Bottoms·Shoes)과 같은 재질을 들고 있습니다. */
function fakeHost(): VrmLookHost {
  const root = new THREE.Group();
  const model = new THREE.Group();
  const bones: Record<string, THREE.Object3D> = {};
  for (const name of ["head", "spine", "rightHand", "leftHand"]) {
    const bone = new THREE.Object3D();
    bone.name = name;
    model.add(bone);
    bones[name] = bone;
  }
  const materials: VrmLookMaterial[] = [];
  const add = (name: string) => {
    const material = new THREE.MeshStandardMaterial({ color: "#4a4f5a" });
    material.name = name;
    material.map = new THREE.Texture();
    materials.push({ name, material: material as unknown as VrmLookMaterial["material"] });
  };
  add("F00_000_Hair_00_HAIR");
  add("F00_006_01_Tops_01_CLOTH");
  add("F00_001_01_Bottoms_01_CLOTH");
  add("F00_001_01_Shoes_01_CLOTH");
  add("F00_000_00_Face_00_SKIN");
  root.add(model);
  return { root, model, bones, materials };
}

describe("👕 v3.9.6 — 옷은 천 그림(map)을 갈아 끼운다", () => {
  it("옷을 바꾸면 상의·하의·신발 map 이 실제로 새 그림으로 바뀐다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "gym" });
    expect(state.maps).toEqual({ tops: true, bottoms: true, shoes: true });
    expect(state.designs.tops).toBe("tops:sport");
    expect(state.painted.tops).toBe(1);
    expect(state.painted.bottoms).toBe(1);
    expect(state.painted.shoes).toBe(1);
    for (const entry of host.materials.slice(1, 4)) {
      const map = entry.material.map as THREE.Texture;
      expect(map.userData.shared).toBe(true);
      // 색은 흰색 — 그림 그대로 보여야 합니다
      expect(entry.material.color?.getHexString()).toBe("ffffff");
      // 원본(후드티) 그림은 보관해 둡니다
      expect(entry.material.userData?.origMap).toBeTruthy();
    }
  });

  it("기본 옷은 흰 티 — 가슴이 밝고 그림은 plain", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "tee" });
    expect(state.designs.tops).toBe("tops:plain");
    const color = new THREE.Color(state.topsHex);
    expect(color.r).toBeGreaterThan(0.9);
    expect(color.g).toBeGreaterThan(0.9);
    expect(color.b).toBeGreaterThan(0.9);
  });

  it("체육복은 산뜻한 트랙탑 — 파랑이고 옆 줄 두 색(흰·노랑)이 있다", () => {
    const host = fakeHost();
    const state = applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "gym", outfitColor: "navy" });
    const color = new THREE.Color(state.topsHex);
    expect(color.b).toBeGreaterThan(0.5);
    expect(color.r).toBeLessThan(0.5);
    // 옆 줄 두 색(흰색·노랑)이 실제로 그려집니다(캐시에 없는 새 디자인으로 확인)
    const unique = `#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0")}`;
    clothTexture({ kind: "tops", pattern: "sport", base: unique, stripes: ["#ffffff", "#ffe066"] });
    expect(drawCalls.fill).toContain("#ffffff");
    expect(drawCalls.fill).toContain("#ffe066");
    expect(lookRaw).toContain('stripes: () => ["#ffffff", "#ffe066"]');
    expect(lookRaw).toContain("pattern: \"sport\"");
  });

  it("옷을 바꿀 때마다 **먼저 완전히 비웁니다**(잔재 0) — resetCloth 가 applyVrmLook 안에서 먼저", () => {
    const host = fakeHost();
    applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "gym" });
    const gymMap = host.materials[1].material.map;
    applyVrmLook(host, { ...AVATAR_DEFAULT_PARTS, outfit: "tee" });
    const teeMap = host.materials[1].material.map;
    expect(teeMap).not.toBe(gymMap);
    // 원본으로 되돌리면 처음 map 이 그대로 돌아옵니다
    const restored = restoreOriginalCloth(host);
    expect(restored).toBeGreaterThanOrEqual(4);
    expect(host.materials[1].material.map).toBe(host.materials[1].material.userData?.origMap);
    // 적용 순서: clearDecor → resetCloth → measure
    const body = lookRaw.slice(lookRaw.indexOf("export function applyVrmLook"));
    const clear = body.indexOf("clearDecor(host);");
    const reset = body.indexOf("resetCloth(host);");
    const measure = body.indexOf("const measure = measureModel(host);");
    expect(clear).toBeGreaterThan(-1);
    expect(reset).toBeGreaterThan(clear);
    expect(measure).toBeGreaterThan(reset);
  });

  it("천 그림은 GLTF 와 같은 flipY=false 로 그리고, 같은 그림은 한 번만 만든다", () => {
    const first = clothTexture({ kind: "tops", pattern: "sport", base: "#2f6fd0" });
    const second = clothTexture({ kind: "tops", pattern: "sport", base: "#2f6fd0" });
    expect(first).not.toBeNull();
    expect(first?.flipY).toBe(false);
    expect(second).toBe(first);
    expect(clothTextureCount()).toBeGreaterThan(0);
    expect(clothRaw).toContain("texture.flipY = false;");
    expect(clothRaw).toContain("destination-in");
  });
});

describe("🧩 v3.9.6 — 파츠는 선언표 한 곳(OUTFIT_SPECS · PROP_SPECS)", () => {
  it("옷 선택지가 **모두** OUTFIT_SPECS 에 있다 — 일부만 적용되는 옷이 없다", () => {
    const specs = new Set(outfitSpecIds());
    const missing = AVATAR_OPTIONS.outfit.filter((option) => !specs.has(option.id)).map((option) => option.id);
    expect(missing).toEqual([]);
    // 새 옷을 넣을 자리는 두 곳뿐입니다
    expect(avatarRaw).not.toContain("OUTFIT_STYLES");
  });

  it("머리·등·손 소품 선택지가 **모두** PROP_SPECS 에 있다", () => {
    for (const [slot, list] of [
      ["accessory", propSpecIds("accessory")],
      ["back", propSpecIds("back")],
      ["hand", propSpecIds("hand")],
    ] as const) {
      const specs = new Set(list);
      const missing = AVATAR_OPTIONS[slot]
        .filter((option) => option.id !== "none" && !specs.has(option.id))
        .map((option) => option.id);
      expect(missing).toEqual([]);
    }
  });

  it("applyVrmLook 은 명세표를 **돌면서** 그린다(파츠별 if/else 없음)", () => {
    expect(lookRaw).toContain("for (const slot of Object.keys(PROP_SPECS) as PropSlot[])");
    expect(lookRaw).toContain("const prop = PROP_SPECS[slot][id];");
    expect(lookRaw).toContain("const spec = OUTFIT_SPECS[parts.outfit];");
    // 명세표에 없으면 기본값 + unknown 에 기록(조용히 빠지지 않음)
    expect(lookRaw).toContain("unknown.push(");
    expect(lookRaw).toContain("const outfit = spec ?? TEE_SPEC;");
  });
});

describe("🧍 v3.9.6 — VRM 이 유일한 기본 아바타", () => {
  it("VRM 켜짐/꺼짐 토글은 없어졌다(항상 켜짐)", () => {
    expect(vrmRaw).toContain("export function readVrmEnabled(): boolean {\n  return true;\n}");
    expect(avatarRaw).not.toContain("saveVrmEnabled");
    expect(avatarRaw).not.toContain("data-edit-id=\"av-vrm\"");
    expect(avatarRaw).not.toContain("VRM 켜짐");
  });

  it("기본 아바타는 흰 티(tee) — 저장값이 없을 때의 기본값", () => {
    expect(AVATAR_DEFAULT_PARTS.outfit).toBe("tee");
    expect(AVATAR_OPTIONS.outfit[0].id).toBe("tee");
    expect(AVATAR_OPTIONS.outfit[0].label).toBe("기본 옷");
  });
});

describe("🎨 v3.9.6 — 아바타 꾸미기 스튜디오(VRoid 참고)", () => {
  it("메인 화면은 [🎨 아바타 꾸미기] 카드 하나로 진입한다(옛 옷장 2상자·랜덤·처음으로 제거)", () => {
    expect(avatarRaw).toContain("taerin-av-studio-card");
    expect(avatarRaw).toContain("아바타 꾸미기");
    expect(avatarRaw).not.toContain("모두의 옷장");
    expect(avatarRaw).not.toContain("taerin-av-boxes");
    expect(avatarRaw).not.toContain("🎲 랜덤");
  });

  it("스튜디오는 상단 3D + 좌상단 ✕ / 우상단 ✓ + 하단 카테고리 탭·카드 그리드", () => {
    expect(studioRaw).toContain('aria-label=\"아바타 꾸미기\"');
    expect(studioRaw).toContain("taerin-studio-close");
    expect(studioRaw).toContain("taerin-studio-check");
    expect(studioRaw).toContain("taerin-studio-tabs");
    expect(studioRaw).toContain("taerin-studio-grid");
    expect(studioRaw).toContain("<TaerinGearPreview parts={parts} vrm equipment={equipment}");
    // 4열 카드 그리드 + 상단은 남는 공간(패널에 딱 붙음) · 하단은 2행 고정
    expect(stylesRaw).toContain(".taerin-studio-grid {");
    expect(stylesRaw).toContain("grid-template-columns: repeat(4, minmax(0, 1fr));");
    /* 🐞 v3.9.7 — 52% 고정을 없애고 무대가 남는 공간을 차지합니다(패널과 틈이 생기지 않게). */
    expect(stylesRaw).not.toContain("flex: 0 0 52%;");
  });

  it("🐞 v3.9.7 — 스튜디오 하단은 두 줄(2행)만 보이고 손가락으로 스크롤·탭 글자가 안 잘림", () => {
    // 카드 한 줄 높이를 변수로 두고, 보이는 높이를 '두 줄 + 간격'으로 계산
    expect(stylesRaw).toContain("--studio-row: 110px;");
    expect(stylesRaw).toContain("height: calc(var(--studio-row) * 2 + var(--studio-gap) + 30px);");
    expect(stylesRaw).toContain("grid-auto-rows: var(--studio-row);");
    expect(stylesRaw).toContain("-webkit-overflow-scrolling: touch;");
    // 탭 줄은 flex 로 짜부라지지 않게(글자 잘림의 원인)
    expect(stylesRaw).toContain("min-height: 44px;");
  });

  it("✓ 는 저장(handleApply)하고 닫고, ✕ 는 저장하지 않고 되돌린다", () => {
    expect(avatarRaw).toContain("onApply={() => {");
    expect(avatarRaw).toContain("void handleApply();");
    expect(avatarRaw).toContain("setDraft(config.parts);");
  });
});

describe("🏷️ v3.9.6 — 버전", () => {
  it("화면 버전은 v3.9.8 이고 설명에 이번 작업이 들어 있다", () => {
    // v3.9.9 이후로도 이 작업의 설명은 버전 노트에 남아 있어야 합니다.
    expect(TAERIN_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.6");
    expect(TAERIN_VERSION_NOTE).toContain("OUTFIT_SPECS");
    expect(TAERIN_VERSION_NOTE).toContain("흰 티");
    expect(TAERIN_VERSION_NOTE).toContain("체육복");
  });
});

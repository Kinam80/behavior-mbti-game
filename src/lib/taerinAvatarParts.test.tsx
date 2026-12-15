// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  AVATAR_DEFAULT_PARTS,
  AVATAR_OPTIONS,
  AVATAR_OUTFIT_SETS,
  AVATAR_SLOTS,
  applyOutfitSet,
  describeAvatarParts,
  hasAdminPart,
  isAdminPart,
  randomAvatar,
  sanitizeAvatar,
} from "./taerinAvatar";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { TaerinAvatarArt } from "../components/TaerinAvatarArt";

/**
 * 🧑‍🎨 2026-12-10 작화 업그레이드 — 파츠 목록·저장 호환·세트 검사.
 *
 * - 모든 칸의 파츠 이름이 겹치지 않고, 기본값이 목록 안에 있다
 * - 태린 전용 파츠는 잠긴 채로는 저장·표시되지 않는다
 * - 예전 `accessory: "wings"` 아바타는 등 뒤 날개로 옮겨진다
 * - 어떤 조합이라도 그림이 깨지지 않고 그려진다
 */

describe("아바타 파츠 목록", () => {
  it("모든 칸의 기본값이 목록에 있다", () => {
    for (const slot of AVATAR_SLOTS) {
      expect(AVATAR_OPTIONS[slot].length).toBeGreaterThan(0);
      expect(AVATAR_OPTIONS[slot].some((option) => option.id === AVATAR_DEFAULT_PARTS[slot])).toBe(true);
    }
  });

  it("같은 칸 안에서 파츠 이름과 이름표가 겹치지 않는다", () => {
    for (const slot of AVATAR_SLOTS) {
      const ids = AVATAR_OPTIONS[slot].map((option) => option.id);
      const labels = AVATAR_OPTIONS[slot].map((option) => option.label);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });

  it("새로 그린 파츠가 모두 들어 있다", () => {
    expect(AVATAR_OPTIONS.hair.map((option) => option.id)).toEqual(
      expect.arrayContaining(["long", "wave", "twin", "pony", "bob", "bobcurl", "braid", "short", "dandy", "wolf"]),
    );
    expect(AVATAR_OPTIONS.eyes.map((option) => option.id)).toEqual(
      expect.arrayContaining(["sparkle", "star", "cat", "wink"]),
    );
    expect(AVATAR_OPTIONS.outfit.map((option) => option.id)).toEqual(
      expect.arrayContaining([
        "sailor",
        "hoodie",
        "cardigan",
        "denim",
        "overalls",
        "dress",
        "coat",
        "princess",
        "idol",
        "magical",
        "hanbok",
      ]),
    );
    /* 🎨 v3.10.0 — 머리 위(accessory)와 얼굴(face)은 **다른 칸**입니다(같이 착용). */
    expect(AVATAR_OPTIONS.accessory.map((option) => option.id)).toEqual(
      expect.arrayContaining(["ribbon", "headphones", "beret", "cap", "crown", "tiara", "cat-ears", "bunny-ears", "halo", "devil-horns", "sprout"]),
    );
    expect(AVATAR_OPTIONS.face.map((option) => option.id)).toEqual([
      "none",
      "round-glasses",
      "horn-glasses",
      "heart-sunglasses",
      "nose-patch",
      "cheek-star",
      "mask",
    ]);
    expect(AVATAR_OPTIONS.back.map((option) => option.id)).toEqual([
      "none",
      "backpack",
      "angel",
      "devil-wings",
      "cat-tail",
      "butterfly",
      "fairy",
    ]);
    expect(AVATAR_OPTIONS.hand.map((option) => option.id)).toEqual([
      "none",
      "umbrella",
      "balloon",
      "flower",
      "book",
      "bag",
      "wand",
    ]);
    expect(AVATAR_OPTIONS.background.map((option) => option.id)).toEqual(
      expect.arrayContaining(["starlight", "cherry", "heart", "aurora"]),
    );
  });

  it("태린 전용 파츠는 정해진 칸에만 있다", () => {
    expect(isAdminPart("outfit", "princess")).toBe(true);
    expect(isAdminPart("outfit", "magical")).toBe(true);
    expect(isAdminPart("accessory", "tiara")).toBe(true);
    expect(isAdminPart("back", "angel")).toBe(false);
    expect(isAdminPart("hand", "wand")).toBe(true);
    expect(isAdminPart("hand", "umbrella")).toBe(false);
    expect(isAdminPart("outfit", "cardigan")).toBe(false);
    expect(isAdminPart("hair", "wolf")).toBe(false);
    /* 🎨 v3.10.0 — 아이돌 의상은 누구나 고를 수 있게 열었습니다(전용은 공주·마법소녀·한복). */
    expect(hasAdminPart({ ...AVATAR_DEFAULT_PARTS, outfit: "idol" })).toBe(false);
    expect(hasAdminPart({ ...AVATAR_DEFAULT_PARTS, outfit: "princess" })).toBe(true);
    expect(hasAdminPart(AVATAR_DEFAULT_PARTS)).toBe(false);
  });
});

describe("저장된 아바타 호환", () => {
  it("예전 날개 소품은 등 뒤 날개 칸으로 옮겨진다", () => {
    const legacy = { version: 1, parts: { ...AVATAR_DEFAULT_PARTS, accessory: "wings" } };
    const open = sanitizeAvatar(legacy, true);
    expect(open.parts.accessory).toBe("none");
    expect(open.parts.back).toBe("angel");
    // 🎨 v3.10.0 — 천사 날개는 누구나 쓰는 소품이라 잠겨 있어도 그대로 남습니다.
    const locked = sanitizeAvatar(legacy, false);
    expect(locked.parts.back).toBe("angel");
  });

  it("모르는 파츠는 기본값으로 돌아간다", () => {
    const broken = { version: 1, parts: { ...AVATAR_DEFAULT_PARTS, hair: "우주인", outfit: "로봇" } };
    const fixed = sanitizeAvatar(broken, true);
    expect(fixed.parts.hair).toBe(AVATAR_DEFAULT_PARTS.hair);
    expect(fixed.parts.outfit).toBe(AVATAR_DEFAULT_PARTS.outfit);
  });

  it("잠긴 상태에서는 태린 전용 파츠를 입을 수 없다", () => {
    const princess = { version: 1, parts: { ...AVATAR_DEFAULT_PARTS, outfit: "princess", accessory: "tiara" } };
    const locked = sanitizeAvatar(princess, false);
    expect(locked.parts.outfit).toBe(AVATAR_DEFAULT_PARTS.outfit);
    expect(locked.parts.accessory).toBe("none");
    const open = sanitizeAvatar(princess, true);
    expect(open.parts.outfit).toBe("princess");
    expect(open.parts.accessory).toBe("tiara");
  });

  it("랜덤 아바타도 새 칸을 채운다", () => {
    for (let index = 0; index < 30; index += 1) {
      const parts = randomAvatar(true).parts;
      for (const slot of AVATAR_SLOTS) {
        expect(AVATAR_OPTIONS[slot].some((option) => option.id === parts[slot])).toBe(true);
      }
    }
  });

  it("파츠 설명에 날개·손 소품 칸이 나온다", () => {
    const badges = describeAvatarParts({ ...AVATAR_DEFAULT_PARTS, back: "angel", hand: "wand" });
    expect(badges.find((badge) => badge.slot === "back")?.label).toBe("천사 날개");
    expect(badges.find((badge) => badge.slot === "hand")?.label).toBe("요술봉");
  });
});

describe("특별 세트", () => {
  it("세트는 옷·소품·배경을 함께 바꾸고 머리·얼굴은 그대로 둔다", () => {
    const base = { ...AVATAR_DEFAULT_PARTS, hair: "twin", eyes: "cat", skin: "tan" };
    const princess = AVATAR_OUTFIT_SETS.find((set) => set.id === "princess");
    expect(princess).toBeTruthy();
    const next = applyOutfitSet(base, princess!);
    expect(next.outfit).toBe("princess");
    expect(next.accessory).toBe("tiara");
    expect(next.back).toBe("angel");
    expect(next.hand).toBe("wand");
    expect(next.background).toBe("starlight");
    expect(next.hair).toBe("twin");
    expect(next.eyes).toBe("cat");
    expect(next.skin).toBe("tan");
  });

  it("모든 세트는 실제로 있는 파츠만 쓴다", () => {
    for (const set of AVATAR_OUTFIT_SETS) {
      for (const [slot, value] of Object.entries(set.parts)) {
        const options = AVATAR_OPTIONS[slot as keyof typeof AVATAR_OPTIONS];
        expect(options.some((option) => option.id === value), `${set.id}.${slot}=${value}`).toBe(true);
      }
    }
  });
});

describe("그림이 어떤 조합에서도 그려진다", () => {
  it("모든 파츠를 하나씩 넣어도 SVG 가 나온다", () => {
    for (const slot of AVATAR_SLOTS) {
      for (const option of AVATAR_OPTIONS[slot]) {
        const parts = { ...AVATAR_DEFAULT_PARTS, [slot]: option.id };
        const svg = renderToStaticMarkup(createElement(TaerinAvatarArt, { parts, decorative: true }));
        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg.length).toBeGreaterThan(1200);
        expect(svg).not.toContain("NaN");
        expect(svg).not.toContain("undefined");
      }
    }
  });

  it("여자 아바타에는 볼터치가 있고 남자에게는 없다", () => {
    const girl = renderToStaticMarkup(createElement(TaerinAvatarArt, { parts: { ...AVATAR_DEFAULT_PARTS, gender: "girl" }, decorative: true }));
    const boy = renderToStaticMarkup(createElement(TaerinAvatarArt, { parts: { ...AVATAR_DEFAULT_PARTS, gender: "boy" }, decorative: true }));
    expect(girl).toContain("#ff9fb3");
    expect(boy).not.toContain("#ff9fb3");
  });
});

import { describe, expect, it } from "vitest";
import { AVATAR_DEFAULT_PARTS, describeAvatarParts } from "./taerinAvatar";

/** 🧑‍🎨 캐릭터 창에 보여 줄 파츠 목록 */
describe("캐릭터 창 파츠 목록", () => {
  it("성별부터 배경까지 모든 칸을 사람이 읽는 이름으로 돌려줍니다", () => {
    const badges = describeAvatarParts(AVATAR_DEFAULT_PARTS);
    expect(badges.map((badge) => badge.slot)).toEqual([
      "gender",
      "hair",
      "hairColor",
      "eyes",
      "mouth",
      "outfit",
      "outfitColor",
      "accessory",
      "face",
      "back",
      "hand",
      "skin",
      "background",
    ]);
    expect(badges[0].label).toBe("여자");
    expect(badges.find((badge) => badge.slot === "hairColor")?.label).toBe("갈색");
    expect(badges.find((badge) => badge.slot === "hairColor")?.color).toBe("#6b4a35");
    expect(badges.every((badge) => badge.title.length > 0 && badge.label.length > 0)).toBe(true);
  });

  it("색 칸은 색을, 나머지는 글자만 돌려줍니다", () => {
    const badges = describeAvatarParts({ ...AVATAR_DEFAULT_PARTS, hair: "twin", accessory: "crown" });
    expect(badges.find((badge) => badge.slot === "hair")?.label).toBe("양갈래 트윈테일");
    expect(badges.find((badge) => badge.slot === "hair")?.color).toBeUndefined();
    expect(badges.find((badge) => badge.slot === "accessory")?.label).toBe("미니 왕관");
  });
});

/**
 * 🌲 2단계 — 채집·사냥·제작 마스터 · 획득 경로 역추적 테스트.
 *
 * 화면을 켜지 않고 **값과 규칙**만 확인합니다(서버 `taerin_craft.py` 와 같은 모양).
 */

import { describe, expect, it } from "vitest";
import {
  FALLBACK_MASTER,
  describePath,
  fieldHref,
  guideTargetFor,
  itemById,
  missingFor,
  parseFieldQuery,
  recipeByOut,
  traceTree,
  villageGuideHref,
  type CraftRecipe,
} from "./taerinCraft";
import { FIELD_BOUNDS, FIELD_GATE, FIELD_SPAWN } from "./taerinCraftData";

describe("기본 마스터", () => {
  it("구역 3곳에 노드 8~12곳 · 몬스터 6~10마리, 리스폰은 10~20초 (v3.5.0)", () => {
    // 2026-12-13 사용자 피드백: "노드·몬스터가 한두 개뿐이고 몇 분씩 기다린다".
    expect(FALLBACK_MASTER.zones.map((zone) => zone.id)).toEqual(["forest", "mountain", "ruins"]);
    for (const zone of FALLBACK_MASTER.zones) {
      expect(zone.nodes.length, `${zone.id} nodes`).toBeGreaterThanOrEqual(8);
      expect(zone.nodes.length, `${zone.id} nodes`).toBeLessThanOrEqual(12);
      expect(zone.monsters.length, `${zone.id} monsters`).toBeGreaterThanOrEqual(6);
      expect(zone.monsters.length, `${zone.id} monsters`).toBeLessThanOrEqual(10);
      for (const node of zone.nodes) {
        expect(node.respawn, node.id).toBeGreaterThanOrEqual(10);
        expect(node.respawn, node.id).toBeLessThanOrEqual(20);
        expect(node.zone).toBe(zone.id);
      }
      for (const monster of zone.monsters) {
        expect(monster.respawn, monster.id).toBeGreaterThanOrEqual(10);
        expect(monster.respawn, monster.id).toBeLessThanOrEqual(20);
      }
    }
  });

  it("도구(장비)는 처음부터 가지는 것으로 표시된다", () => {
    for (const id of ["tool-axe", "tool-pickaxe", "tool-rod", "tool-hands"]) {
      const item = itemById(FALLBACK_MASTER, id);
      expect(item, id).toBeDefined();
      expect(item?.kind).toBe("tool");
      expect(item?.paths[0]?.kind).toBe("basic");
    }
  });

  it("모든 레시피의 재료·결과가 아이템 목록에 있다", () => {
    for (const recipe of FALLBACK_MASTER.recipes) {
      expect(itemById(FALLBACK_MASTER, recipe.out), recipe.id).toBeDefined();
      expect(recipe.cost.length).toBeGreaterThan(0);
      for (const cost of recipe.cost) {
        expect(itemById(FALLBACK_MASTER, cost.item), `${recipe.id} → ${cost.item}`).toBeDefined();
      }
    }
  });

  it("가구를 만드는 레시피는 모두 가구를 낸다(집 가방으로 들어감)", () => {
    const furnitureRecipes = FALLBACK_MASTER.recipes.filter(
      (recipe) => itemById(FALLBACK_MASTER, recipe.out)?.kind === "furniture",
    );
    expect(furnitureRecipes.length).toBeGreaterThanOrEqual(9);
    for (const recipe of furnitureRecipes) {
      expect(itemById(FALLBACK_MASTER, recipe.out)?.kind).toBe("furniture");
      expect(recipe.station).toBe("build");
    }
  });

  /* 🏠 v3.9.2 — 만든 것이 종류에 맞는 보관함으로 **바로** 들어가는지(가방을 거치지 않음) */
  it("옷·소품과 무기·갑옷도 만들 수 있고, 각자 자기 보관함으로 간다", () => {
    const outfitRecipes = FALLBACK_MASTER.recipes.filter(
      (recipe) => itemById(FALLBACK_MASTER, recipe.out)?.kind === "outfit",
    );
    const gearRecipes = FALLBACK_MASTER.recipes.filter((recipe) => {
      const kind = itemById(FALLBACK_MASTER, recipe.out)?.kind;
      return kind === "weapon" || kind === "armor";
    });
    expect(outfitRecipes.length).toBeGreaterThanOrEqual(3);
    expect(gearRecipes.length).toBeGreaterThanOrEqual(4);
    for (const recipe of outfitRecipes) {
      const item = itemById(FALLBACK_MASTER, recipe.out)!;
      expect(item.storage?.id).toBe("closet");
      expect(item.part).toBeTruthy();
      expect(item.value).toBeTruthy();
    }
    for (const recipe of gearRecipes) {
      const item = itemById(FALLBACK_MASTER, recipe.out)!;
      expect(item.storage?.id).toBe("gear");
      expect(item.gear).toBeTruthy();
    }
  });
});

describe("획득 경로", () => {
  it("철광석은 '거친 돌산 · 철광맥'에서 캔다", () => {
    const ore = itemById(FALLBACK_MASTER, "iron-ore");
    expect(ore).toBeDefined();
    const gather = ore!.paths.find((path) => path.kind === "gather");
    expect(gather?.zone).toBe("mountain");
    expect(gather?.node).toBe("mountain-iron");
    expect(describePath(gather!)).toContain("거친 돌산");
    expect(describePath(gather!)).toContain("철광맥");
  });

  it("사냥 부품은 몬스터 이름까지 보여 준다", () => {
    const core = itemById(FALLBACK_MASTER, "cool-core");
    const hunt = core!.paths.find((path) => path.kind === "hunt");
    expect(hunt?.monster_name).toBe("바위 골렘");
  });

  it("만든 가구는 '공방 제작' 경로를 가진다", () => {
    const tv = itemById(FALLBACK_MASTER, "craft-tv-wall");
    expect(tv?.paths.some((path) => path.kind === "craft")).toBe(true);
  });

  it("길 안내 목적지 — 채집은 필드, 제작은 공방, 상점은 그 건물", () => {
    const gather = guideTargetFor(
      { kind: "gather", zone: "mountain", node: "mountain-iron", node_name: "철광맥", zone_name: "거친 돌산 & 광산" },
      "철광석",
    );
    expect(gather).toEqual({ zone: "mountain", node: "mountain-iron", label: "철광맥 (거친 돌산 & 광산)" });

    expect(guideTargetFor({ kind: "craft", recipe: "plank", station: "process" }, "판자")).toEqual({
      place: "craft",
      label: "🔨 공동 작업실",
    });
    expect(
      guideTargetFor({ kind: "shop", counter: "school", counter_name: "학교 매점", price: 3 }, "원목 책장"),
    ).toEqual({ place: "school", label: "🏪 학교 매점" });
  });

  it("방·마을 주소를 만든다", () => {
    /* 🏞️ v3.11.0 — 노드는 채집·낚시 방, 몬스터는 사냥터 방으로 데려갑니다. */
    expect(fieldHref({ zone: "forest", node: "forest-oak", label: "큰 참나무" })).toBe(
      "#/taerin-gather?zone=forest&target=node%3Aforest-oak&label=%ED%81%B0+%EC%B0%B8%EB%82%98%EB%AC%B4",
    );
    expect(fieldHref({ zone: "ruins", monster: "ruins-guardian", label: "유적 수호자" })).toBe(
      "#/taerin-hunt?zone=ruins&target=monster%3Aruins-guardian&label=%EC%9C%A0%EC%A0%81+%EC%88%98%ED%98%B8%EC%9E%90",
    );
    expect(villageGuideHref("craft")).toBe("#/taerin?guide=craft");
  });
});

describe("역추적 트리", () => {
  it("벽걸이 TV → 판자·강화 유리·회로 기판·구리선", () => {
    const tree = traceTree(FALLBACK_MASTER, "craft-tv-wall");
    expect(tree.children.map((child) => child.item)).toEqual(["plank", "glass", "circuit", "copper-wire"]);
    const plank = tree.children.find((child) => child.item === "plank")!;
    expect(plank.children.map((child) => child.item)).toEqual(["log"]);
  });

  it("철괴 → 철광석 → 채집 위치(철광맥)까지 내려간다", () => {
    const tree = traceTree(FALLBACK_MASTER, "iron-ingot");
    const ore = tree.children.find((child) => child.item === "iron-ore")!;
    expect(ore.children).toHaveLength(0);
    expect(ore.paths.some((path) => path.node === "mountain-iron")).toBe(true);
  });

  it("깊이를 넘기면 더 펼치지 않는다", () => {
    const shallow = traceTree(FALLBACK_MASTER, "craft-tv-wall", 1);
    for (const child of shallow.children) {
      expect(child.children).toHaveLength(0);
    }
  });
});

describe("레시피 부족 계산", () => {
  it("가진 수량과 필요한 수량의 차이를 알려 준다", () => {
    const recipe: CraftRecipe = recipeByOut(FALLBACK_MASTER, "plank")!;
    expect(missingFor(recipe, { log: 1 })).toEqual({ log: 1 });
    expect(missingFor(recipe, { log: 2 })).toEqual({});
  });
});

describe("필드 주소 해석", () => {
  it("zone·target·label 을 읽는다", () => {
    const parsed = parseFieldQuery("#/taerin-field?zone=mountain&target=node:mountain-iron&label=%EC%B2%A0%EA%B4%91%EB%A7%A5");
    expect(parsed.zone).toBe("mountain");
    expect(parsed.target).toEqual({ kind: "node", id: "mountain-iron" });
    expect(parsed.label).toBe("철광맥");
  });

  it("아무것도 없으면 숲에서 시작한다", () => {
    expect(parseFieldQuery("#/taerin-field").zone).toBe("forest");
    expect(parseFieldQuery("#/taerin-field").target).toBeNull();
  });
});

describe("필드 배치", () => {
  it("모든 노드·몬스터가 걸을 수 있는 범위 안에 있다", () => {
    for (const zone of FALLBACK_MASTER.zones) {
      for (const entry of [...zone.nodes, ...zone.monsters]) {
        expect(entry.x).toBeGreaterThan(FIELD_BOUNDS.minX);
        expect(entry.x).toBeLessThan(FIELD_BOUNDS.maxX);
        expect(entry.z).toBeGreaterThan(FIELD_BOUNDS.minZ);
        expect(entry.z).toBeLessThan(FIELD_BOUNDS.maxZ);
      }
    }
  });

  it("시작 자리와 마을 문이 노드와 겹치지 않는다", () => {
    for (const zone of FALLBACK_MASTER.zones) {
      for (const node of zone.nodes) {
        expect(Math.hypot(node.x - FIELD_SPAWN.x, node.z - FIELD_SPAWN.z)).toBeGreaterThan(1.8);
        expect(Math.hypot(node.x - FIELD_GATE.x, node.z - FIELD_GATE.z)).toBeGreaterThan(1.8);
      }
    }
  });

  it("id 는 필드 전체에서 하나뿐이다", () => {
    const ids = FALLBACK_MASTER.zones.flatMap((zone) => [
      ...zone.nodes.map((node) => node.id),
      ...zone.monsters.map((monster) => monster.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

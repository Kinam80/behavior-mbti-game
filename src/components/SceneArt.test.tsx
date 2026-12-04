import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "../data/scenarios";
import { ChoiceIcon } from "./ChoiceIcon";
import { SceneArt } from "./SceneArt";

describe("2D 장면 아트", () => {
  it("상황마다 서로 다른 장면 SVG를 그린다", () => {
    const seen = new Set<string>();

    for (const scenario of ALL_SCENARIOS) {
      const html = renderToStaticMarkup(<SceneArt scene={scenario.scene} />);
      expect(html).toContain(`data-scene="${scenario.scene}"`);
      expect(html).toContain('viewBox="0 0 320 180"');
      expect(html.length).toBeGreaterThan(800);
      seen.add(scenario.scene);
    }

    expect(seen.size).toBe(15);
  });

  it("모든 선택지 아이콘이 실제 도형을 그린다", () => {
    const names = new Set(ALL_SCENARIOS.flatMap((scenario) => scenario.choices.map((choice) => choice.icon)));

    for (const name of names) {
      const html = renderToStaticMarkup(<ChoiceIcon name={name} />);
      expect(html).toContain(`data-icon="${name}"`);
      const shapes = html.match(/<(path|circle|rect|ellipse|line|polyline)/g) ?? [];
      expect(shapes.length).toBeGreaterThanOrEqual(1);
      expect(html.length).toBeGreaterThan(120);
    }
  });
});

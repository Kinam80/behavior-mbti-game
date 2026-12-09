import { describe, expect, it } from "vitest";
import { parseRoute, routeHref, ROUTE_TITLES, ROUTES } from "./router";

describe("해시 라우터", () => {
  it("기본은 홈이다", () => {
    expect(parseRoute("")).toBe("home");
    expect(parseRoute("#")).toBe("home");
    expect(parseRoute("#/")).toBe("home");
    expect(parseRoute("#/home")).toBe("home");
  });

  it("정책 페이지 경로를 읽는다", () => {
    expect(parseRoute("#/about")).toBe("about");
    expect(parseRoute("#/privacy")).toBe("privacy");
    expect(parseRoute("#/contact")).toBe("contact");
    expect(parseRoute("#/guide")).toBe("about");
    expect(parseRoute("#/policy/")).toBe("privacy");
  });

  it("태린이 지도와 색깔 MBTI 경로를 읽는다", () => {
    expect(parseRoute("#/taerin")).toBe("taerin");
    expect(parseRoute("#/taerin/")).toBe("taerin");
    expect(parseRoute("#/taerin-color")).toBe("taerin-color");
    expect(parseRoute("#/taerin/color")).toBe("taerin-color");
    expect(parseRoute("#/taerin/color-mbti")).toBe("taerin-color");
    expect(routeHref("taerin")).toBe("#/taerin");
    expect(routeHref("taerin-color")).toBe("#/taerin-color");
    expect(ROUTE_TITLES.taerin).toContain("태린이 지도");
    expect(ROUTE_TITLES["taerin-color"]).toContain("색깔 MBTI");
  });

  it("알 수 없는 경로는 홈으로 돌린다", () => {
    expect(parseRoute("#/unknown")).toBe("home");
    expect(parseRoute("#/about?x=1")).toBe("about");
  });

  it("경로마다 링크와 제목이 있다", () => {
    for (const route of ROUTES) {
      expect(routeHref(route)).toMatch(/^#\//);
      expect(ROUTE_TITLES[route].length).toBeGreaterThan(0);
    }
    expect(routeHref("privacy")).toBe("#/privacy");
  });
});

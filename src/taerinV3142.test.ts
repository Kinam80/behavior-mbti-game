/**
 * 🔍 v3.14.2 — 네이버·구글 검색에 잡히는 이름표(제목·설명)와 대표 썸네일(og:image)·파비콘 점검.
 *
 * 2026-12-16 요청: 검색 결과(`행동mbti`)에서 `mbti.hancum.com` 이
 *  ① 회색 지구본 기본 아이콘 대신 브랜드 파비콘으로 보이고
 *  ② 딱딱한 내부 용어(`태린이 지도`, `LG·UT·ST·AN`) 대신 눌러 보고 싶은 제목·설명으로 보이고
 *  ③ 1200×630 대표 썸네일이 뜨게.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ROUTE_DESCRIPTIONS, ROUTE_TITLES } from "./lib/router";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";

const text = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("utf8");
const raw = (path: string) => readFileSync(new URL(path, import.meta.url)).toString("latin1");

const indexHtml = text("../index.html");
const sitemap = text("../public/sitemap.xml");
const manifest = JSON.parse(text("../public/site.webmanifest"));
const prerender = text("../scripts/prerender-routes.mjs");

/** <meta property|name="..." content="..."> 값 꺼내기 */
function meta(html: string, attr: "name" | "property", key: string): string {
  const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`, "i");
  return html.match(re)?.[1] ?? "";
}

function link(html: string, rel: string, extra = ""): string {
  const re = new RegExp(`<link\\s+rel="${rel}"${extra}[^>]*href="([^"]*)"`, "i");
  return html.match(re)?.[1] ?? "";
}

/** 이진 파일을 한 바이트씩 읽기(테스트 환경에 Buffer 타입이 없어 latin1 문자열로 읽는다) */
const byte = (raw: string, i: number) => raw.charCodeAt(i) & 0xff;
const u32be = (raw: string, i: number) =>
  ((byte(raw, i) << 24) | (byte(raw, i + 1) << 16) | (byte(raw, i + 2) << 8) | byte(raw, i + 3)) >>> 0;
const u16le = (raw: string, i: number) => byte(raw, i) | (byte(raw, i + 1) << 8);

/** PNG IHDR 에서 가로·세로 (파일 앞 24바이트) */
function pngSize(raw: string) {
  return { width: u32be(raw, 16), height: u32be(raw, 20) };
}

const TITLE = "행동 MBTI 테스트 — 설문 없이 상황 선택으로 보는 무료 16유형 성격 검사";

describe("🏷️ v3.14.2 — 버전", () => {
  it("화면 버전이 v3.14.2 이고 설명에 검색·썸네일·파비콘이 적혀 있다", () => {
    expect(TAERIN_VERSION).toBe("v3.18.1");
    expect(TAERIN_VERSION_NOTE).toContain("검색에 잡히는 이름표");
    expect(TAERIN_VERSION_NOTE).toContain("og:image");
    expect(TAERIN_VERSION_NOTE).toContain("favicon.ico");
    expect(TAERIN_VERSION_NOTE).toContain("v3.14.1");
  });
});

describe("🔍 검색 제목·설명 — 내부 용어 대신 검색어와 혜택", () => {
  it("제목이 `행동 MBTI 테스트` 로 시작하고 내부 용어를 앞세우지 않는다", () => {
    const title = indexHtml.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
    expect(title).toBe(TITLE);
    expect(title.startsWith("행동 MBTI 테스트")).toBe(true);
    expect(title).toContain("상황 선택");
    expect(title).toContain("무료");
    expect(title).toContain("16유형");
    // 딱딱한 내부 용어는 제목에 넣지 않는다.
    expect(title).not.toContain("태린이 지도");
    expect(title).not.toContain("LG");
    expect(title).not.toContain("UT");
    expect(title).not.toContain("Behavior Code");
  });

  it("설명이 3D 마을·상황 선택·여러 모드·무료를 앞세우고 길지 않다(검색 결과 잘림 방지)", () => {
    const description = meta(indexHtml, "name", "description");
    expect(description).toContain("3D 마을");
    expect(description).toContain("상황 선택");
    expect(description).toContain("행동 MBTI");
    expect(description).toContain("무료");
    expect(description).not.toContain("LG·UT·ST·AN");
    expect(description.length).toBeGreaterThan(60);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("앱이 화면에서 바꾸는 제목·설명도 같은 문구를 쓴다(탭 제목이 검색 제목과 어긋나지 않게)", () => {
    expect(ROUTE_TITLES.home).toBe(TITLE);
    expect(ROUTE_DESCRIPTIONS.home).toBe(meta(indexHtml, "name", "description"));
  });
});

describe("🖼️ 대표 썸네일 og:image 1200×630", () => {
  it("절대 URL 로 1200×630 PNG 를 가리키고, 파일이 실제로 그 크기다", () => {
    expect(meta(indexHtml, "property", "og:image")).toBe("https://mbti.hancum.com/og-image.png");
    expect(meta(indexHtml, "property", "og:image:width")).toBe("1200");
    expect(meta(indexHtml, "property", "og:image:height")).toBe("630");
    expect(meta(indexHtml, "property", "og:image:type")).toBe("image/png");
    const size = pngSize(raw("../public/og-image.png"));
    expect(size).toEqual({ width: 1200, height: 630 });
  });

  it("og·twitter 제목·설명이 새 카피로 채워져 있다", () => {
    expect(meta(indexHtml, "property", "og:title")).toBe(TITLE);
    expect(meta(indexHtml, "property", "og:description")).toContain("상황 선택");
    expect(meta(indexHtml, "name", "twitter:card")).toBe("summary_large_image");
    expect(meta(indexHtml, "name", "twitter:title")).toContain("행동 MBTI 테스트");
    expect(meta(indexHtml, "name", "twitter:description")).toContain("무료");
    expect(meta(indexHtml, "name", "twitter:image")).toBe("https://mbti.hancum.com/og-image.png");
    expect(meta(indexHtml, "property", "og:image:alt")).toContain("행동 MBTI 테스트");
    expect(meta(indexHtml, "name", "twitter:image:alt")).toContain("행동 MBTI");
  });
});

describe("🎨 파비콘 세트 — 회색 지구본 대신 브랜드 아이콘", () => {
  it("인라인 data URI 대신 실제 파일을 절대 URL 로 연결한다", () => {
    expect(indexHtml).not.toContain("href=\"data:image/svg+xml");
    expect(indexHtml).toContain('rel="icon" href="https://mbti.hancum.com/favicon.ico"');
    expect(link(indexHtml, "icon", '\\s+type="image/svg\\+xml"')).toBe("https://mbti.hancum.com/favicon.svg");
    expect(link(indexHtml, "apple-touch-icon")).toBe("https://mbti.hancum.com/apple-touch-icon.png");
    expect(link(indexHtml, "manifest")).toBe("https://mbti.hancum.com/site.webmanifest");
  });

  it("파일이 실제로 있고 크기가 맞다(ico 16/32/48/64 · 192 · 512 · 180)", () => {
    const ico = raw("../public/favicon.ico");
    // ICO 헤더: reserved=0, type=1, count>=4
    expect(u16le(ico, 0)).toBe(0);
    expect(u16le(ico, 2)).toBe(1);
    expect(u16le(ico, 4)).toBeGreaterThanOrEqual(4);
    expect(pngSize(raw("../public/icon-192.png"))).toEqual({ width: 192, height: 192 });
    expect(pngSize(raw("../public/icon-512.png"))).toEqual({ width: 512, height: 512 });
    expect(pngSize(raw("../public/apple-touch-icon.png"))).toEqual({ width: 180, height: 180 });
    expect(pngSize(raw("../public/favicon-64.png"))).toEqual({ width: 64, height: 64 });
    const svg = text("../public/favicon.svg");
    expect(svg).toContain("<svg");
    expect(svg).toContain('aria-label="행동 MBTI 테스트');
    expect(text("../public/site.webmanifest")).toContain("행동 MBTI");
  });

  it("웹 앱 매니페스트에 192·512 아이콘과 이름·테마색이 있다", () => {
    expect(manifest.name).toContain("행동 MBTI 테스트");
    expect(manifest.short_name).toBe("행동 MBTI");
    expect(manifest.lang).toBe("ko-KR");
    expect(manifest.theme_color).toBe("#0b0d15");
    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of manifest.icons) expect(icon.src.startsWith("https://mbti.hancum.com/")).toBe(true);
  });
});

describe("🧾 구조화 데이터(JSON-LD)", () => {
  const json = indexHtml.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )?.[1] ?? "{}";
  const data = JSON.parse(json);
  const graph: Array<Record<string, unknown>> = data["@graph"] ?? [];

  it("WebSite 와 WebApplication(무료 게임) 두 가지를 알려 준다", () => {
    const types = graph.map((node) => node["@type"]);
    expect(types).toContain("WebSite");
    expect(types).toContain("WebApplication");
    const app = graph.find((node) => node["@type"] === "WebApplication")!;
    expect(app.name).toContain("행동 MBTI 테스트");
    expect(app.applicationCategory).toBe("GameApplication");
    expect(app.isAccessibleForFree).toBe(true);
    expect((app.offers as { price: string }).price).toBe("0");
    expect(app.image).toBe("https://mbti.hancum.com/og-image.png");
    expect((app.featureList as string[]).length).toBeGreaterThanOrEqual(4);
  });

  it("WebSite 는 사이트 이름·주소·발행처·언어를 담는다", () => {
    const site = graph.find((node) => node["@type"] === "WebSite")!;
    expect(site.url).toBe("https://mbti.hancum.com/");
    expect(site.name).toContain("행동 MBTI 테스트");
    expect(site.inLanguage).toBe("ko-KR");
    expect((site.publisher as { name: string }).name).toContain("한컴");
  });
});

describe("🗺️ 사이트맵·정적 페이지 메타", () => {
  it("모든 sitemap lastmod 가 2026-12-16 이다", () => {
    const mods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
    expect(mods.length).toBeGreaterThanOrEqual(14);
    expect(new Set(mods)).toEqual(new Set(["2026-12-16"]));
  });

  it("이미지 사이트맵으로 대표 썸네일도 함께 알린다(네이버·구글 이미지 수집)", () => {
    expect(sitemap).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(sitemap).toContain("<image:loc>https://mbti.hancum.com/og-image.png</image:loc>");
    expect(sitemap).toContain("<image:title>행동 MBTI 테스트");
  });

  it("하위 정적 페이지에도 twitter:title 을 그 페이지 제목으로 바꾼다", () => {
    expect(prerender).toContain('name="twitter:title"');
    expect(prerender).toContain("v3.15.2");
  });
});

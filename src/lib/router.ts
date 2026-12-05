import { useEffect, useState } from "react";

/**
 * 의존성 없는 해시 라우터.
 *
 * 정적 호스팅(GitHub Pages, S3 등)에서 새로고침해도 404가 나지 않도록
 * `#/privacy` 같은 해시 경로만 사용합니다.
 *  - `#/` 또는 빈 해시 → 게임(홈)
 *  - `#/about` → 사이트 소개 / 이용안내
 *  - `#/privacy` → 개인정보처리방침
 *  - `#/contact` → 문의 안내
 */

export const ROUTES = ["home", "about", "privacy", "contact"] as const;
export type Route = (typeof ROUTES)[number];

const ALIASES: Record<string, Route> = {
  "": "home",
  home: "home",
  game: "home",
  about: "about",
  guide: "about",
  intro: "about",
  privacy: "privacy",
  policy: "privacy",
  contact: "contact",
  support: "contact",
};

export function parseRoute(hash: string): Route {
  const cleaned = hash
    .replace(/^#/, "")
    .replace(/^\/+/, "")
    .split("?")[0]
    .replace(/\/+$/, "")
    .trim()
    .toLowerCase();
  return ALIASES[cleaned] ?? "home";
}

export function routeHref(route: Route): string {
  return route === "home" ? "#/" : `#/${route}`;
}

export function currentHash(): string {
  if (typeof window === "undefined") return "";
  return window.location.hash;
}

/** 해시가 바뀔 때마다 현재 경로를 돌려줍니다. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(currentHash()));

  useEffect(() => {
    const handleChange = () => setRoute(parseRoute(currentHash()));
    window.addEventListener("hashchange", handleChange);
    // 다른 화면에서 돌아올 때 해시가 이미 바뀌어 있을 수 있어 한 번 맞춰 둡니다.
    handleChange();
    return () => window.removeEventListener("hashchange", handleChange);
  }, []);

  return route;
}

export const ROUTE_TITLES: Record<Route, string> = {
  home: "행동으로 읽는 성향 코드 · Behavior MBTI",
  about: "사이트 소개 · 이용안내 | Behavior Code",
  privacy: "개인정보처리방침 | Behavior Code",
  contact: "문의 안내 | Behavior Code",
};

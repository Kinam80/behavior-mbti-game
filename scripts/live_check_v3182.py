"""⚡ v3.18.2 — 첫 화면 대표 테스트 즉시 시작 + 3D 지도 배너 아래로 라이브 실기 점검.

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3182.py --base https://mbti.hancum.com/ --out /workspace/downloads/analytics-improve-20261222

확인하는 것 (데스크톱 1280×800 + 모바일 390×844, 항상 `?qa=1` 로 통합 분석 오염 방지)
  ① HTTP 200 · 첫 화면(2D 허브) · `hub_view` POST(qa:true)
  ② 맨 위 대표 테스트 즉시 시작 CTA(`.hero-start-btn`) 가 첫 화면(fold) 안에 또렷이 보이고
     가려진 곳·겹침·잘림·가로 스크롤 없음
  ③ DOM 순서: `.hero-start` → `.mode-picker`(6종 테스트 카드) → `.hub-world-banner`(3D 배너, 삭제 안 됨)
  ④ 즉시 시작 버튼 클릭 → 바로 라이트 1번 문제(`1 / 8`, `.scene-headline`) · `test_start(light)` POST(qa:true)
  ⑤ `← 처음으로` → 허브 복귀(hub_view 는 세션당 1회) → 3D 배너 클릭 → 3D 마을 · 메뉴 버전 배지 `v3.18.2`
  ⑥ 콘솔 오류 0건 · `?qa=1` 이 모든 퍼널 POST 에 qa:true 로 실림
"""

from __future__ import annotations

import argparse
import json
import os
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

LAUNCH = [
    "--use-gl=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
]

DESKTOP = {"width": 1280, "height": 800}
MOBILE = {"width": 390, "height": 844}
MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
)

report: dict = {"checks": {}, "shots": [], "events": {}, "problems": []}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report["checks"][name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
        report["problems"].append(name)
    return ok


def noise(error: str) -> bool:
    tokens = (
        "Failed to load resource",
        "favicon",
        "adsbygoogle",
        "googlesyndication",
        "pagead2",
        "doubleclick",
        "net::ERR_ABORTED",
        "ERR_BLOCKED_BY_CLIENT",
    )
    return any(token in error for token in tokens)


def real_errors(errors: list[str]) -> list[str]:
    return [error for error in errors if not noise(error)]


def shot(page, out: Path, name: str, full: bool = False) -> str:
    path = str(out / name)
    page.screenshot(path=path, full_page=full)
    report["shots"].append(path)
    return path


def http_status(url: str) -> int:
    request = urllib.request.Request(url, headers={"User-Agent": MOBILE_UA})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310
            return response.status
    except Exception as error:  # noqa: BLE001
        return int(getattr(error, "code", 0) or 0)


def wait_hub(page) -> None:
    page.wait_for_selector(".hero-start-btn", timeout=30000)
    page.wait_for_selector(".mode-picker .picker-card", timeout=30000)
    page.wait_for_function("() => Boolean(document.querySelector('.hub-world-banner'))", timeout=30000)


def wait_world(page) -> None:
    page.wait_for_selector(".taerin-world", timeout=120000)
    try:
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    except Exception:  # noqa: BLE001
        page.wait_for_timeout(1500)
    page.wait_for_timeout(2200)


def attach_page(page, errors: list[str], posts: list[dict], statuses: list[int], docs: list[int]) -> None:
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    def on_request(request) -> None:
        if "/api/taerin/funnel" in request.url and request.method == "POST":
            try:
                payload = json.loads(request.post_data or "{}")
            except ValueError:
                payload = {"_raw": request.post_data}
            posts.append({"url": request.url, "payload": payload})

    def on_response(response) -> None:
        if "/api/taerin/funnel" in response.url and response.request.method == "POST":
            statuses.append(response.status)
        if response.request.resource_type == "document":
            docs.append(response.status)

    page.on("request", on_request)
    page.on("response", on_response)


def wait_event(page, posts: list[dict], event: str, timeout: float = 8.0, count: int = 1, **match):
    deadline = time.time() + timeout
    while time.time() < deadline:
        hits = [
            post["payload"]
            for post in posts
            if post["payload"].get("event") == event
            and all(post["payload"].get(key) == value for key, value in match.items())
        ]
        if len(hits) >= count:
            return hits[count - 1]
        page.wait_for_timeout(120)
    return None


def count_event(posts: list[dict], event: str, **match) -> int:
    return sum(
        1
        for post in posts
        if post["payload"].get("event") == event
        and all(post["payload"].get(key) == value for key, value in match.items())
    )


def geometry(page) -> dict:
    return page.evaluate(
        """() => {
          const rect = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
          };
          const btn = document.querySelector('.hero-start-btn');
          let topmost = false;
          if (btn) {
            const r = btn.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            topmost = Boolean(hit && (hit === btn || btn.contains(hit)));
          }
          const order = (a, b) => {
            const ea = document.querySelector(a);
            const eb = document.querySelector(b);
            if (!ea || !eb) return null;
            return Boolean(ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING);
          };
          const b = document.querySelector('.hub-world-banner');
          const p = document.querySelector('.mode-picker');
          return {
            vw: window.innerWidth,
            vh: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            hero: rect('.hero-start'),
            heroBtn: rect('.hero-start-btn'),
            heroTitle: rect('.hero-start-title'),
            heroFacts: rect('.hero-facts'),
            modePicker: rect('.mode-picker'),
            banner: rect('.hub-world-banner'),
            heroBtnTopmost: topmost,
            heroBeforePicker: order('.hero-start', '.mode-picker'),
            pickerBeforeBanner: order('.mode-picker', '.hub-world-banner'),
            cards: document.querySelectorAll('.mode-picker .picker-card').length,
            bannerBelowPicker: b && p ? b.getBoundingClientRect().top >= p.getBoundingClientRect().bottom - 1 : null,
          };
        }"""
    )


def overlap(a: dict | None, b: dict | None) -> bool:
    if not a or not b:
        return False
    return not (a["bottom"] <= b["top"] or b["bottom"] <= a["top"] or a["right"] <= b["left"] or b["right"] <= a["left"])


# ------------------------------------------------------------------ ① 데스크톱
def run_desktop(browser, base: str, out: Path, check_world: bool = True) -> list[dict]:
    print("\n=== 데스크톱 1280×800 — 첫 화면 · 즉시 시작 · 3D 배너 · 버전 ===", flush=True)
    context = browser.new_context(viewport=DESKTOP, device_scale_factor=1, accept_downloads=True)
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    docs: list[int] = []
    attach_page(page, errors, posts, statuses, docs)

    url = f"{base}?qa=1"
    response = page.goto(url, wait_until="domcontentloaded")
    wait_hub(page)
    check("desktop-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
    check("desktop-주소에 ?qa=1 적용", "qa=1" in page.url, page.url)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("desktop-hub_view 전송 · qa:true", hub is not None and hub.get("qa") is True, [p["payload"] for p in posts])
    if hub:
        report["events"]["desktop-hub_view"] = hub
    page.wait_for_timeout(500)

    g = geometry(page)
    report["events"]["desktop_geometry"] = g
    shot(page, out, "mbti-desktop-01-hub-fold.png")
    shot(page, out, "mbti-desktop-02-hub-full.png", full=True)

    check("desktop-대표 테스트 CTA 존재·크기", bool(g["heroBtn"]) and g["heroBtn"]["height"] >= 56 and g["heroBtn"]["width"] >= 400, g["heroBtn"])
    check(
        "desktop-CTA 가 첫 화면(fold) 안에 보임",
        bool(g["heroBtn"]) and g["heroBtn"]["top"] >= 0 and g["heroBtn"]["bottom"] <= g["vh"],
        {"btn": g["heroBtn"], "vh": g["vh"]},
    )
    check("desktop-CTA 가 가려지지 않음(최상단 히트)", g["heroBtnTopmost"] is True, g["heroBtnTopmost"])
    check(
        "desktop-hero-start 안에 버튼이 잘림 없이 들어감",
        bool(g["hero"]) and bool(g["heroBtn"]) and g["heroBtn"]["left"] >= g["hero"]["left"] - 1 and g["heroBtn"]["right"] <= g["hero"]["right"] + 1 and g["heroBtn"]["bottom"] <= g["hero"]["bottom"] + 1,
        {"hero": g["hero"], "btn": g["heroBtn"]},
    )
    check("desktop-hero-start 와 hero-facts 겹침 없음", not overlap(g["hero"], g["heroFacts"]), {"hero": g["hero"], "facts": g["heroFacts"]})
    check("desktop-가로 스크롤 없음", g["scrollWidth"] <= g["vw"] + 1, [g["scrollWidth"], g["vw"]])
    check("desktop-DOM 순서 hero → 6종 카드 → 3D 배너", g["heroBeforePicker"] is True and g["pickerBeforeBanner"] is True and g["bannerBelowPicker"] is True, g)
    check("desktop-6종 테스트 카드 유지", g["cards"] >= 6, g["cards"])
    hero_text = page.locator(".hero-start").inner_text()
    check("desktop-CTA 문구(1분 대표 테스트·가벼운 행동 MBTI)", "1분 대표 테스트" in hero_text and "가벼운 행동 MBTI" in hero_text and "가볍게 시작하기" in hero_text, hero_text)

    print("... 대표 테스트 즉시 시작 버튼 클릭 → 라이트 1번 문제", flush=True)
    page.locator(".hero-start-btn").click()
    start = wait_event(page, posts, "test_start", timeout=6, mode="light")
    check("desktop-즉시 시작 → test_start(light) · qa:true", start is not None and start.get("qa") is True, start)
    if start:
        report["events"]["desktop-test_start"] = start
    page.wait_for_selector(".scene-headline", timeout=20000)
    page.wait_for_timeout(400)
    hud = page.locator(".hud-count").inner_text()
    check("desktop-즉시 시작 → 라이트 1번 문제(1 / 8)", "1 / 8" in hud, hud)
    check("desktop-1번 문제에 가로 스크롤 없음", page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(page, out, "mbti-desktop-03-lite-q1.png")

    print("... ← 처음으로 → 허브 복귀(hub_view 1회) → 3D 배너 → 3D 마을 메뉴 버전", flush=True)
    page.locator(".taerin-exit.is-floating").click()
    wait_hub(page)
    page.wait_for_timeout(700)
    check("desktop-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    page.locator(".hub-world-banner").scroll_into_view_if_needed()
    page.wait_for_timeout(250)
    shot(page, out, "mbti-desktop-04-banner-below-cards.png")
    banner_text = page.locator(".hub-world-banner").inner_text()
    check("desktop-3D 배너 유지(삭제 안 됨)", "3D 태린이 지도 놀러가기" in banner_text, banner_text)
    check("desktop-3D 배너 링크 #/taerin", page.locator(".hub-world-banner").get_attribute("href") == "#/taerin", page.locator(".hub-world-banner").get_attribute("href"))

    if check_world:
        page.locator(".hub-world-banner").click()
        wait_world(page)
        world = wait_event(page, posts, "world_enter", timeout=8)
        check("desktop-3D 마을 world_enter · qa:true", world is not None and world.get("qa") is True and world.get("path") == "/#/taerin", world)
        if world:
            report["events"]["desktop-world_enter"] = world
        page.locator(".taerin-world-menu-toggle").click()
        page.wait_for_timeout(450)
        menu_text = page.locator(".taerin-world-menu").inner_text()
        badge = page.locator(".taerin-world-menu .taerin-version-badge").inner_text() if page.locator(".taerin-world-menu .taerin-version-badge").count() else ""
        check("desktop-3D 메뉴 버전 배지 v3.18.2", "v3.18.2" in menu_text and "v3.18.2" in badge, {"badge": badge, "menu": [line for line in menu_text.splitlines() if "v3.1" in line][:2]})
        shot(page, out, "mbti-desktop-05-world-menu-v3182.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)

    check("desktop-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check("desktop-콘솔 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    report["events"]["desktop-posts"] = [post["payload"] for post in posts]
    context.close()
    return posts


# ------------------------------------------------------------------ ② 모바일
def run_mobile(browser, base: str, out: Path) -> list[dict]:
    print("\n=== 모바일 390×844 — 첫 화면(fold) · 즉시 시작 ===", flush=True)
    context = browser.new_context(
        viewport=MOBILE, device_scale_factor=2, has_touch=True, accept_downloads=True, user_agent=MOBILE_UA
    )
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    docs: list[int] = []
    attach_page(page, errors, posts, statuses, docs)

    url = f"{base}?qa=1"
    response = page.goto(url, wait_until="domcontentloaded")
    wait_hub(page)
    check("mobile-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
    check("mobile-주소에 ?qa=1 적용", "qa=1" in page.url, page.url)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("mobile-hub_view 전송(device=mobile · qa:true)", hub is not None and hub.get("device") == "mobile" and hub.get("qa") is True, hub)
    if hub:
        report["events"]["mobile-hub_view"] = hub
    page.wait_for_timeout(500)

    g = geometry(page)
    report["events"]["mobile_geometry"] = g
    shot(page, out, "mbti-mobile-01-hub-fold.png")
    shot(page, out, "mbti-mobile-02-hub-full.png", full=True)

    check("mobile-대표 테스트 CTA 존재·크기", bool(g["heroBtn"]) and g["heroBtn"]["height"] >= 56 and g["heroBtn"]["width"] >= 300, g["heroBtn"])
    check(
        "mobile-CTA 가 첫 화면(fold) 안에 보임",
        bool(g["heroBtn"]) and g["heroBtn"]["top"] >= 0 and g["heroBtn"]["bottom"] <= g["vh"],
        {"btn": g["heroBtn"], "vh": g["vh"]},
    )
    check("mobile-CTA 가 가려지지 않음(최상단 히트)", g["heroBtnTopmost"] is True, g["heroBtnTopmost"])
    check(
        "mobile-hero-start 안에 버튼이 잘림 없이 들어감",
        bool(g["hero"]) and bool(g["heroBtn"]) and g["heroBtn"]["left"] >= g["hero"]["left"] - 1 and g["heroBtn"]["right"] <= g["hero"]["right"] + 1 and g["heroBtn"]["bottom"] <= g["hero"]["bottom"] + 1,
        {"hero": g["hero"], "btn": g["heroBtn"]},
    )
    check("mobile-hero-start 와 hero-facts 겹침 없음", not overlap(g["hero"], g["heroFacts"]), {"hero": g["hero"], "facts": g["heroFacts"]})
    check("mobile-가로 스크롤 없음", g["scrollWidth"] <= g["vw"] + 1 and g["bodyScrollWidth"] <= g["vw"] + 1, [g["scrollWidth"], g["bodyScrollWidth"], g["vw"]])
    check("mobile-DOM 순서 hero → 6종 카드 → 3D 배너", g["heroBeforePicker"] is True and g["pickerBeforeBanner"] is True and g["bannerBelowPicker"] is True, g)
    check("mobile-6종 테스트 카드 유지", g["cards"] >= 6, g["cards"])
    hero_text = page.locator(".hero-start").inner_text()
    check("mobile-CTA 문구", "1분 대표 테스트" in hero_text and "가벼운 행동 MBTI" in hero_text and "가볍게 시작하기" in hero_text, hero_text)

    page.locator(".hero-start-btn").click()
    start = wait_event(page, posts, "test_start", timeout=6, mode="light")
    check("mobile-즉시 시작 → test_start(light) · qa:true", start is not None and start.get("qa") is True, start)
    if start:
        report["events"]["mobile-test_start"] = start
    page.wait_for_selector(".scene-headline", timeout=20000)
    page.wait_for_timeout(400)
    hud = page.locator(".hud-count").inner_text()
    check("mobile-즉시 시작 → 라이트 1번 문제(1 / 8)", "1 / 8" in hud, hud)
    check("mobile-1번 문제에 가로 스크롤 없음", page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(page, out, "mbti-mobile-03-lite-q1.png")

    page.locator(".taerin-exit.is-floating").click()
    wait_hub(page)
    page.wait_for_timeout(500)
    check("mobile-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    page.locator(".hub-world-banner").scroll_into_view_if_needed()
    page.wait_for_timeout(250)
    shot(page, out, "mbti-mobile-04-banner-below-cards.png")
    bg = geometry(page)
    check("mobile-허브 복귀 후 가로 스크롤 없음", bg["scrollWidth"] <= bg["vw"] + 1, [bg["scrollWidth"], bg["vw"]])
    check("mobile-3D 배너 유지", "3D 태린이 지도 놀러가기" in page.locator(".hub-world-banner").inner_text())

    check("mobile-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check("mobile-콘솔 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    report["events"]["mobile-posts"] = [post["payload"] for post in posts]
    context.close()
    return posts


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads/analytics-improve-20261222")
    parser.add_argument("--skip-world", action="store_true")
    parser.add_argument("--name", default="report-mbti-v3182")
    args = parser.parse_args()
    if not args.base.endswith("/"):
        args.base += "/"
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    status = http_status(args.base + "?qa=1")
    check("live-HTTP 200 (Python UA)", status == 200, status)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        run_desktop(browser, args.base, out, check_world=not args.skip_world)
        run_mobile(browser, args.base, out)
        browser.close()

    report["problems"] = problems
    with open(out / f"{args.name}.json", "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ v3.18.2 모두 통과' if not problems else '❌ v3.18.2 실패: ' + ', '.join(problems)}")
    print(f"   스크린샷 {len(report['shots'])}장 · {out}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

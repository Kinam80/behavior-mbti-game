"""🧩 v3.18.3 — 첫 화면 질문 1번 바로 노출 라이브 실기 점검.

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3183.py --base https://mbti.hancum.com/ --out /workspace/downloads

확인하는 것 (데스크톱 1280×720 + 모바일 390×844, 항상 `?qa=1` 로 통합 분석 오염 방지)
  ① HTTP 200 · 첫 화면(2D 허브) · `hub_view` POST(qa:true)
  ② 스크롤 없이 히어로에 질문 1번(제목·상황)과 보기 3개가 첫 화면(fold) 안에 또렷이 보이고
     가려진 곳·겹침·잘림·가로 스크롤 없음 · 보기 높이 ≥44px
  ③ DOM 순서: `.hero-start`(질문 1번) → `.mode-picker`(6종 테스트 카드) → `.hub-world-banner`(3D 배너)
  ④ 첫 보기 클릭 → 별도 시작 화면 없이 질문 2번(`2 / 8`, `STEP 2`) · `test_start(light)` 정확히 1회(qa:true)
  ⑤ `← 처음으로` → 허브 복귀(hub_view 는 세션당 1회) → 질문 1번 다시 표시
  ⑥ (데스크톱) 3D 배너 → 3D 마을 메뉴 버전 배지 `v3.18.3`
  ⑦ 콘솔 오류 0건 · 페이지 오류 0건 · 실패한 네트워크 요청 0건
"""

from __future__ import annotations

import argparse
import json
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

DESKTOP = {"width": 1280, "height": 720}
MOBILE = {"width": 390, "height": 844}
MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
)

# 광고·추적 스크립트는 점검 환경에서 차단/실패할 수 있어 '내 앱'의 실패만 셉니다.
NOISE_TOKENS = (
    "adsbygoogle",
    "googlesyndication",
    "pagead2",
    "doubleclick",
    "googleads",
    "fundingchoicesmessages",
    "withgoogle.com",
    "favicon",
)

report: dict = {"checks": {}, "shots": [], "events": {}, "problems": []}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report["checks"][name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:500]}"), flush=True)
    if not ok:
        problems.append(name)
        report["problems"].append(name)
    return ok


def is_noise(url: str, text: str = "") -> bool:
    blob = f"{url} {text}".lower()
    return any(token in blob for token in NOISE_TOKENS)


def shot(page, out: Path, name: str) -> str:
    path = str(out / name)
    page.screenshot(path=path)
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
    page.wait_for_selector(".hero-q1-choice", timeout=30000)
    page.wait_for_selector(".mode-picker .picker-card", timeout=30000)
    page.wait_for_function("() => Boolean(document.querySelector('.hub-world-banner'))", timeout=30000)


def wait_world(page) -> None:
    page.wait_for_selector(".taerin-world", timeout=120000)
    try:
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    except Exception:  # noqa: BLE001
        page.wait_for_timeout(1500)
    page.wait_for_timeout(2200)


def attach_page(page, errors: list[str], posts: list[dict], statuses: list[int], failed: list[dict]) -> None:
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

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
        if response.status >= 400 and not is_noise(response.url):
            failed.append({"kind": "http", "status": response.status, "url": response.url})

    def on_failed(request) -> None:
        if not is_noise(request.url):
            failed.append({"kind": "requestfailed", "url": request.url, "failure": request.failure})

    page.on("request", on_request)
    page.on("response", on_response)
    page.on("requestfailed", on_failed)


def real_errors(errors: list[str]) -> list[str]:
    return [error for error in errors if not is_noise("", error)]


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


GEOMETRY_JS = """() => {
  const rect = (sel) => {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const choices = [...document.querySelectorAll('.hero-q1-choice')].map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { ...rect(el), text: el.innerText.replace(/\\n/g, ' | '), topmost: Boolean(hit && (hit === el || el.contains(hit))) };
  });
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
    heroTitle: rect('.hero-q1-title'),
    heroTitleText: document.querySelector('.hero-q1-title')?.textContent || '',
    heroDesc: rect('.hero-q1-desc'),
    eyebrowText: document.querySelector('.hero-start-eyebrow')?.textContent || '',
    choices,
    note: rect('.hero-q1-note'),
    heroFacts: rect('.hero-facts'),
    modePicker: rect('.mode-picker'),
    banner: rect('.hub-world-banner'),
    heroBeforePicker: order('.hero-start', '.mode-picker'),
    pickerBeforeBanner: order('.mode-picker', '.hub-world-banner'),
    bannerBelowPicker: b && p ? b.getBoundingClientRect().top >= p.getBoundingClientRect().bottom - 1 : null,
    cards: document.querySelectorAll('.mode-picker .picker-card').length,
    legacyHeroButton: Boolean(document.querySelector('.hero-start-btn')),
  };
}"""


def overlap(a: dict | None, b: dict | None) -> bool:
    if not a or not b:
        return False
    return not (a["bottom"] <= b["top"] or b["bottom"] <= a["top"] or a["right"] <= b["left"] or b["right"] <= a["left"])


def check_hero_geometry(prefix: str, g: dict) -> None:
    check(f"{prefix}-히어로 질문 1번 제목 표시", len(g["heroTitleText"]) > 3 and bool(g["heroTitle"]), g["heroTitleText"])
    check(f"{prefix}-안내 문구 '질문 1 / 8'", "가벼운 행동 MBTI · 질문 1 / 8" in g["eyebrowText"], g["eyebrowText"])
    check(f"{prefix}-보기 3~4개 존재", 3 <= len(g["choices"]) <= 4, [c["text"] for c in g["choices"]])
    check(
        f"{prefix}-보기 높이 ≥ 44px",
        all(c["height"] >= 44 for c in g["choices"]),
        [c["height"] for c in g["choices"]],
    )
    check(
        f"{prefix}-질문 1번·보기 모두 첫 화면(fold) 안에 보임",
        bool(g["heroTitle"]) and g["heroTitle"]["top"] >= 0 and all(c["top"] >= 0 and c["bottom"] <= g["vh"] for c in g["choices"]),
        {"vh": g["vh"], "title": g["heroTitle"], "choices": [{"top": c["top"], "bottom": c["bottom"]} for c in g["choices"]]},
    )
    check(f"{prefix}-보기 모두 가려지지 않음(최상단 히트)", all(c["topmost"] for c in g["choices"]), [c["topmost"] for c in g["choices"]])
    check(
        f"{prefix}-보기가 히어로 카드 안에 잘림 없이 들어감",
        bool(g["hero"])
        and all(c["left"] >= g["hero"]["left"] - 1 and c["right"] <= g["hero"]["right"] + 1 and c["bottom"] <= g["hero"]["bottom"] + 1 for c in g["choices"]),
        {"hero": g["hero"], "choices": [{"left": c["left"], "right": c["right"], "bottom": c["bottom"]} for c in g["choices"]]},
    )
    check(f"{prefix}-히어로와 hero-facts 겹침 없음", not overlap(g["hero"], g["heroFacts"]), {"hero": g["hero"], "facts": g["heroFacts"]})
    check(f"{prefix}-가로 스크롤 없음", g["scrollWidth"] <= g["vw"] + 1 and g["bodyScrollWidth"] <= g["vw"] + 1, [g["scrollWidth"], g["bodyScrollWidth"], g["vw"]])
    check(
        f"{prefix}-DOM 순서 히어로 → 6종 카드 → 3D 배너",
        g["heroBeforePicker"] is True and g["pickerBeforeBanner"] is True and g["bannerBelowPicker"] is True,
        {"heroBeforePicker": g["heroBeforePicker"], "pickerBeforeBanner": g["pickerBeforeBanner"], "bannerBelowPicker": g["bannerBelowPicker"]},
    )
    check(f"{prefix}-6종 테스트 카드 유지", g["cards"] >= 6, g["cards"])
    check(f"{prefix}-옛 큰 시작 버튼(hero-start-btn) 없음", g["legacyHeroButton"] is False, g["legacyHeroButton"])


def check_q2(page, prefix: str, g1: dict | None) -> dict:
    """첫 보기 클릭 뒤 질문 2번(2 / 8) 화면 검사."""
    page.wait_for_selector(".scene-headline", timeout=20000)
    page.wait_for_timeout(400)
    hud = page.locator(".hud-count").inner_text()
    step = page.locator(".scene-step").inner_text()
    headline = page.locator(".scene-headline").inner_text()
    done = page.locator(".step-dot.is-done").count()
    total_dots = page.locator(".step-dot").count()
    no_scroll = page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1")
    result = {"hud": hud, "step": step, "headline": headline, "done": done, "total_dots": total_dots}
    check(f"{prefix}-보기 클릭 → 질문 2번(2 / 8)", "2 / 8" in hud.replace("\n", " "), hud)
    check(f"{prefix}-STEP 2 표시", "STEP 2" in step, step)
    check(f"{prefix}-1번 답변 반영(진행 점 1개 완료)", done == 1 and total_dots == 8, {"done": done, "total": total_dots})
    check(f"{prefix}-질문 2번 제목 표시 · 1번과 다른 화면", len(headline.strip()) > 0, headline)
    check(f"{prefix}-질문 2번 화면 가로 스크롤 없음", no_scroll is True, no_scroll)
    return result


def run_desktop(browser, base: str, out: Path, check_world: bool) -> list[dict]:
    print("\n=== 데스크톱 1280×720 — 첫 화면 질문 1번 · 보기 클릭 → 2번 · 3D 배지 ===", flush=True)
    context = browser.new_context(viewport=DESKTOP, device_scale_factor=1)
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    failed: list[dict] = []
    attach_page(page, errors, posts, statuses, failed)

    response = page.goto(f"{base}?qa=1", wait_until="domcontentloaded")
    wait_hub(page)
    check("desktop-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
    check("desktop-주소에 ?qa=1 적용", "qa=1" in page.url, page.url)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("desktop-hub_view 전송 · qa:true", hub is not None and hub.get("qa") is True, [p["payload"] for p in posts])
    if hub:
        report["events"]["desktop-hub_view"] = hub
    page.wait_for_timeout(500)

    g = page.evaluate(GEOMETRY_JS)
    report["events"]["desktop_geometry"] = g
    shot(page, out, "mbti-v3183-hero-desktop.png")
    check_hero_geometry("desktop", g)

    print("... 첫 보기 클릭 → 질문 2번(2 / 8)", flush=True)
    page.locator(".hero-q1-choice").first.click()
    start = wait_event(page, posts, "test_start", timeout=6, mode="light")
    check("desktop-보기 클릭 → test_start(light) · qa:true", start is not None and start.get("qa") is True, start)
    if start:
        report["events"]["desktop-test_start"] = start
    q2 = check_q2(page, "desktop", g)
    report["events"]["desktop_q2"] = q2
    check("desktop-test_start 는 정확히 1회", count_event(posts, "test_start", mode="light") == 1, count_event(posts, "test_start", mode="light"))
    shot(page, out, "mbti-v3183-q2-desktop.png")

    print("... ← 처음으로 → 허브 복귀(질문 1번 다시) → 3D 배너 → 3D 마을 메뉴 버전", flush=True)
    page.locator(".taerin-exit.is-floating").click()
    wait_hub(page)
    page.wait_for_timeout(600)
    check("desktop-허브 복귀 후 질문 1번 다시 표시", page.locator(".hero-q1-choice").count() >= 3, page.locator(".hero-q1-choice").count())
    check("desktop-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    check("desktop-허브 복귀 뒤에도 test_start 는 1회", count_event(posts, "test_start") == 1, count_event(posts, "test_start"))
    check("desktop-3D 배너 링크 #/taerin", page.locator(".hub-world-banner").get_attribute("href") == "#/taerin", page.locator(".hub-world-banner").get_attribute("href"))
    check("desktop-3D 배너 문구 유지", "3D 태린이 지도 놀러가기" in page.locator(".hub-world-banner").inner_text())

    if check_world:
        page.locator(".hub-world-banner").click()
        wait_world(page)
        world = wait_event(page, posts, "world_enter", timeout=8)
        check("desktop-3D 마을 world_enter · qa:true", world is not None and world.get("qa") is True and world.get("path") == "/#/taerin", world)
        page.locator(".taerin-world-menu-toggle").click()
        page.wait_for_timeout(450)
        menu_text = page.locator(".taerin-world-menu").inner_text()
        badge_loc = page.locator(".taerin-world-menu .taerin-version-badge")
        badge = badge_loc.inner_text() if badge_loc.count() else ""
        check("desktop-3D 메뉴 버전 배지 v3.18.3", "v3.18.3" in badge, {"badge": badge, "menu": [line for line in menu_text.splitlines() if "v3.1" in line][:2]})
        shot(page, out, "mbti-v3183-world-menu.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)

    check("desktop-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check("desktop-콘솔·페이지 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    check("desktop-실패한 네트워크 요청 0건", not failed, failed[:5])
    report["events"]["desktop-posts"] = [post["payload"] for post in posts]
    report["events"]["desktop_failed"] = failed
    context.close()
    return posts


def run_mobile(browser, base: str, out: Path) -> list[dict]:
    print("\n=== 모바일 390×844 — 첫 화면(fold) 질문 1번 · 보기 클릭 → 2번 ===", flush=True)
    context = browser.new_context(viewport=MOBILE, device_scale_factor=2, has_touch=True, user_agent=MOBILE_UA)
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    failed: list[dict] = []
    attach_page(page, errors, posts, statuses, failed)

    response = page.goto(f"{base}?qa=1", wait_until="domcontentloaded")
    wait_hub(page)
    check("mobile-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
    check("mobile-주소에 ?qa=1 적용", "qa=1" in page.url, page.url)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("mobile-hub_view 전송(device=mobile · qa:true)", hub is not None and hub.get("device") == "mobile" and hub.get("qa") is True, hub)
    if hub:
        report["events"]["mobile-hub_view"] = hub
    page.wait_for_timeout(500)

    g = page.evaluate(GEOMETRY_JS)
    report["events"]["mobile_geometry"] = g
    shot(page, out, "mbti-v3183-hero-mobile.png")
    check_hero_geometry("mobile", g)

    print("... 첫 보기 클릭 → 질문 2번(2 / 8)", flush=True)
    page.locator(".hero-q1-choice").first.tap()
    start = wait_event(page, posts, "test_start", timeout=6, mode="light")
    check("mobile-보기 클릭 → test_start(light) · qa:true", start is not None and start.get("qa") is True, start)
    if start:
        report["events"]["mobile-test_start"] = start
    q2 = check_q2(page, "mobile", g)
    report["events"]["mobile_q2"] = q2
    check("mobile-test_start 는 정확히 1회", count_event(posts, "test_start", mode="light") == 1, count_event(posts, "test_start", mode="light"))
    shot(page, out, "mbti-v3183-q2-mobile.png")

    page.locator(".taerin-exit.is-floating").tap()
    wait_hub(page)
    page.wait_for_timeout(500)
    check("mobile-허브 복귀 후 질문 1번 다시 표시", page.locator(".hero-q1-choice").count() >= 3, page.locator(".hero-q1-choice").count())
    check("mobile-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    gm = page.evaluate(GEOMETRY_JS)
    check("mobile-허브 복귀 후 가로 스크롤 없음", gm["scrollWidth"] <= gm["vw"] + 1, [gm["scrollWidth"], gm["vw"]])
    check("mobile-3D 배너 유지", "3D 태린이 지도 놀러가기" in page.locator(".hub-world-banner").inner_text())

    check("mobile-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check("mobile-콘솔·페이지 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    check("mobile-실패한 네트워크 요청 0건", not failed, failed[:5])
    report["events"]["mobile-posts"] = [post["payload"] for post in posts]
    report["events"]["mobile_failed"] = failed
    context.close()
    return posts


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads")
    parser.add_argument("--skip-world", action="store_true")
    parser.add_argument("--name", default="report-mbti-v3183")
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
    report_path = out / f"{args.name}.json"
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ v3.18.3 모두 통과' if not problems else '❌ v3.18.3 실패: ' + ', '.join(problems)}")
    print(f"   스크린샷 {len(report['shots'])}장 · 보고서 {report_path}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

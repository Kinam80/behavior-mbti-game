"""📈 v3.18.1 — 방문자 행동 퍼널 로그 · 관리자 📊 퍼널 요약 라이브 실기 점검.

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3181.py --base https://mbti.hancum.com/ --api https://api.hancum.com \
        --admin-pass 123 --out /workspace/downloads/taerin-v3181/live

확인하는 것 (데스크톱 1280×800 + 모바일 390×844)
  ① 첫 화면(허브)에서 hub_view 가 실제로 POST 된다(익명 session_id · device · ref · qa:true — Playwright 는 QA)
  ② 라이트 테스트 시작 test_start(light) → 8문항 → test_complete(light)
  ③ 결과 화면: 도전장 링크 복사·결과 문구 복사 result_share(light) · 결과 카드 저장 result_card_save(light)
  ④ 3D 마을 입장 world_enter · 3D 메뉴 버전 v3.18.1 · ← 나가기 → 2D 허브( hub_view 는 세션당 1회라 다시 안 보냄 )
  ⑤ 모바일: hub_view(device=mobile) → 색깔 MBTI test_start/test_complete(color) → 공유 result_share(color)
  ⑥ 콘솔 오류 0건 · 가로 넘침 없음
  ⑦ 라이브 집계: Playwright(QA) 사건은 funnel-summary 에서 제외(excluded_qa 만 증가),
     일반 UA 로 보낸 임시 세션(livecheck-…) 사건은 오늘 단계별 전환 수에 정확히 +1 → 관리자 세션 삭제 API 로 정리 → 원상복구
"""

from __future__ import annotations

import argparse
import json
import os
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

DESKTOP = {"width": 1280, "height": 800}
MOBILE = {"width": 390, "height": 844}
MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
)
NORMAL_UA = (
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/128.0.0.0 Mobile Safari/537.36"
)

report: dict = {"checks": {}, "shots": [], "downloads": [], "events": {}, "problems": []}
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


def shot(page, out, name: str, full: bool = False) -> str:
    path = str(out / name)
    page.screenshot(path=path, full_page=full)
    report["shots"].append(path)
    return path


def wait_hub(page) -> None:
    page.wait_for_selector(".mode-picker .picker-card", timeout=30000)
    page.wait_for_function("() => Boolean(document.querySelector('.hub-world-banner'))", timeout=30000)


def wait_world(page) -> None:
    page.wait_for_selector(".taerin-world", timeout=120000)
    try:
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    except Exception:  # noqa: BLE001
        page.wait_for_timeout(1500)
    page.wait_for_timeout(2200)


def attach_page(page, errors: list[str], posts: list[dict], statuses: list[int]) -> None:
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

    page.on("request", on_request)
    page.on("response", on_response)


def wait_event(page, posts: list[dict], event: str, timeout: float = 8.0, count: int = 1, **match) -> dict | None:
    """posts 안에 조건에 맞는 사건이 ``count`` 번째로 들어올 때까지 기다린다.

    ``page.wait_for_timeout`` 으로 기다려야 그동안 들어온 네트워크 사건이 posts 에 쌓인다(time.sleep 은 안 됨).
    """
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


# ------------------------------------------------------------------ 관리자 API
def api_json(url: str, *, method: str = "GET", body: dict | None = None, headers: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    # Cloudflare 가 Python-urllib 기본 UA 를 막아 403 을 주므로 브라우저 UA 를 붙인다(관리자 GET 만).
    if not request.has_header("User-agent"):
        request.add_header("User-Agent", NORMAL_UA)
    if body is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        try:
            payload = json.loads(error.read().decode("utf-8"))
        except Exception:  # noqa: BLE001
            payload = {"detail": str(error)}
        return error.code, payload


def funnel_summary(api: str, admin_pass: str) -> dict:
    status, payload = api_json(f"{api}/api/taerin/funnel-summary?days=7", headers={"X-Admin-Pass": admin_pass})
    if status != 200:
        raise RuntimeError(f"funnel-summary HTTP {status}: {payload}")
    return payload


def stage_snapshot(summary: dict) -> dict:
    today = summary["windows"]["today"]
    week = summary["windows"]["week"]
    total = summary["windows"]["all"]
    return {
        "today_sessions": today["sessions"],
        "today_stages": today["stages"],
        "today_stage_events": today["stage_events"],
        "week_stages": week["stages"],
        "all_stages": total["stages"],
        "modes_light": week["modes"]["light"],
        "devices_mobile": today["devices"]["mobile"],
        "devices_desktop": today["devices"]["desktop"],
        "refs_share": today["refs"].get("share", 0),
        "share_pct": today["share_pct"],
    }


def verify_summary_shape(summary: dict, label: str) -> None:
    check(f"{label}-funnel-summary 최상위", summary.get("ok") is True and summary.get("site") == "mbti.hancum.com", list(summary)[:8])
    windows = summary.get("windows") or {}
    check(f"{label}-오늘/7일/누적 창", set(windows) == {"today", "week", "all"}, list(windows))
    today = windows.get("today") or {}
    check(
        f"{label}-단계 6종 키",
        set(today.get("stages") or {}) == {"hub_view", "test_start", "test_complete", "result_share", "result_card_save", "world_enter"},
        list((today.get("stages") or {}).keys()),
    )
    check(f"{label}-모드 6종 키", set(today.get("modes") or {}) == {"light", "deep", "kids", "mz", "color", "survival"}, list((today.get("modes") or {}).keys()))
    check(f"{label}-전환율/기기/유입 키", all(key in today for key in ("rates", "devices", "refs", "share_pct")), sorted(today)[:12])


# ------------------------------------------------------------------ ① 데스크톱
def run_desktop(browser, args, out) -> list[dict]:
    print("\n=== 데스크톱 1280×800 — 라이트 테스트 전체 흐름 ===", flush=True)
    context = browser.new_context(viewport=DESKTOP, device_scale_factor=1, accept_downloads=True)
    try:
        context.grant_permissions(["clipboard-read", "clipboard-write"], origin=args.base.rstrip("/"))
    except Exception:  # noqa: BLE001
        pass
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    attach_page(page, errors, posts, statuses)

    print("... ① 2D 허브 → hub_view", flush=True)
    page.goto(args.base, wait_until="domcontentloaded")
    wait_hub(page)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("desktop-hub_view 전송", hub is not None, [p["payload"] for p in posts])
    if hub:
        report["events"]["desktop-hub_view"] = hub
        check("desktop-hub_view 필드", hub.get("mode") == "" and hub.get("ref") == "direct" and hub.get("device") == "desktop", hub)
        check("desktop-hub_view 익명 세션 id", len(str(hub.get("session_id", ""))) >= 6 and " " not in str(hub.get("session_id", "")), hub.get("session_id"))
        check("desktop-hub_view 경로", hub.get("path") == "/", hub.get("path"))
        check("desktop-QA(Playwright) 표시 qa:true", hub.get("qa") is True, hub.get("qa"))
    page.wait_for_timeout(500)
    shot(page, out, "desktop-01-hub.png")

    print("... ② 라이트 시작 → 8문항 → 결과", flush=True)
    page.locator(".picker-card--lite .mode-btn").click()
    start = wait_event(page, posts, "test_start", timeout=6)
    check("desktop-test_start(light) 전송", start is not None and start.get("mode") == "light", start)
    if start:
        report["events"]["desktop-test_start"] = start
    page.wait_for_selector(".scene-headline", timeout=20000)
    page.wait_for_timeout(400)
    shot(page, out, "desktop-02-lite-q1.png")
    for index in range(8):
        page.locator(".choice").first.click()
        page.wait_for_timeout(820 if index < 7 else 950)
    page.wait_for_selector(".result-shell", timeout=20000)
    complete = wait_event(page, posts, "test_complete", timeout=6)
    check("desktop-test_complete(light) 전송", complete is not None and complete.get("mode") == "light", complete)
    if complete:
        report["events"]["desktop-test_complete"] = complete
    page.wait_for_timeout(500)
    result_text = page.locator(".result").inner_text()
    check("desktop-라이트 분석 결과", "라이트 분석 결과" in result_text, result_text[:80])
    shot(page, out, "desktop-03-result.png")

    print("... ③ 결과 공유·카드 저장 → result_share · result_card_save", flush=True)
    # 도전장 링크 복사
    page.locator(".share-actions button", has_text="도전장 링크 복사").click()
    page.wait_for_timeout(450)
    toast = page.locator(".toast").inner_text() if page.locator(".toast").count() else ""
    check("desktop-링크 복사 토스트", "도전장 링크를 복사했어요" in toast, toast)
    share1 = wait_event(page, posts, "result_share", timeout=5)
    check("desktop-result_share(도전장 링크 복사)", share1 is not None and share1.get("mode") == "light", share1)
    # 결과 문구 복사
    page.locator(".share-actions button", has_text="결과 문구 복사").click()
    share2 = wait_event(page, posts, "result_share", timeout=5, count=2)
    check("desktop-result_share(결과 문구 복사)", share2 is not None and share2.get("mode") == "light", share2)
    page.wait_for_timeout(300)
    # 결과 카드 저장
    try:
        with page.expect_download(timeout=15000) as download_info:
            page.locator(".share-actions button", has_text="결과 카드 저장").click()
        download = download_info.value
        card_path = out / "desktop-04-result-card.png"
        download.save_as(str(card_path))
        report["downloads"].append({"path": str(card_path), "name": download.suggested_filename})
        size = card_path.stat().st_size if card_path.exists() else 0
        check("desktop-결과 카드 PNG 저장", size > 8000 and card_path.read_bytes()[:4] == b"\x89PNG", size)
        card_save = wait_event(page, posts, "result_card_save", timeout=5)
        check("desktop-result_card_save(light) 전송", card_save is not None and card_save.get("mode") == "light", card_save)
        if card_save:
            report["events"]["desktop-result_card_save"] = card_save
    except Exception as error:  # noqa: BLE001
        check("desktop-결과 카드 PNG 저장", False, str(error)[:300])
        check("desktop-result_card_save(light) 전송", False, "카드 저장 실패")

    print("... ④ ← 처음으로 → 허브(hub_view 다시 안 보냄) → 3D 마을 world_enter", flush=True)
    page.locator(".taerin-exit.is-floating").click()
    wait_hub(page)
    page.wait_for_timeout(800)
    check("desktop-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    shot(page, out, "desktop-05-hub-after-test.png")

    page.locator(".hub-world-banner").click()
    wait_world(page)
    world = wait_event(page, posts, "world_enter", timeout=8)
    check("desktop-world_enter 전송", world is not None and world.get("path") == "/#/taerin", world)
    if world:
        report["events"]["desktop-world_enter"] = world
    shot(page, out, "desktop-06-world.png")
    page.locator(".taerin-world-menu-toggle").click()
    page.wait_for_timeout(450)
    menu_text = page.locator(".taerin-world-menu").inner_text()
    check("desktop-3D 메뉴 버전 v3.18.1", "v3.18.1" in menu_text, [line for line in menu_text.splitlines() if "v3.1" in line][:2])
    page.keyboard.press("Escape")
    page.wait_for_timeout(250)

    all_200 = bool(statuses) and all(code == 200 for code in statuses)
    check("desktop-퍼널 POST 모두 200", all_200, statuses)
    check("desktop-콘솔 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    report["events"]["desktop-posts"] = [post["payload"] for post in posts]
    context.close()
    return posts


# ------------------------------------------------------------------ ② 모바일
def run_mobile(browser, args, out) -> list[dict]:
    print("\n=== 모바일 390×844 — 색깔 MBTI ===", flush=True)
    context = browser.new_context(
        viewport=MOBILE, device_scale_factor=2, has_touch=True, accept_downloads=True, user_agent=MOBILE_UA
    )
    try:
        context.grant_permissions(["clipboard-read", "clipboard-write"], origin=args.base.rstrip("/"))
    except Exception:  # noqa: BLE001
        pass
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    attach_page(page, errors, posts, statuses)

    page.goto(args.base, wait_until="domcontentloaded")
    wait_hub(page)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check("mobile-hub_view 전송(device=mobile)", hub is not None and hub.get("device") == "mobile", hub)
    if hub:
        report["events"]["mobile-hub_view"] = hub
    page.wait_for_timeout(400)
    check(
        "mobile-허브 가로 넘침 없음",
        page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"),
        page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"),
    )
    shot(page, out, "mobile-01-hub.png")

    print("... 색깔 MBTI 카드 → 1라운드 → 결과", flush=True)
    page.locator(".picker-card--color").click()
    page.wait_for_selector(".color-tile", timeout=20000)
    color_start = wait_event(page, posts, "test_start", timeout=6, mode="color")
    check("mobile-test_start(color) 전송", color_start is not None, [p["payload"].get("event") for p in posts])
    page.wait_for_timeout(400)
    shot(page, out, "mobile-02-color-round1.png")
    for round_index in range(4):
        page.locator(".color-tile").first.click()
        page.wait_for_timeout(380 if round_index < 3 else 650)
    page.wait_for_selector(".color-result", timeout=15000)
    color_complete = wait_event(page, posts, "test_complete", timeout=6, mode="color")
    check("mobile-test_complete(color) 전송", color_complete is not None, color_complete)
    page.wait_for_timeout(400)
    shot(page, out, "mobile-03-color-result.png")

    page.locator(".color-shell button", has_text="결과 공유하기").click()
    color_share = wait_event(page, posts, "result_share", timeout=5, mode="color")
    check("mobile-result_share(color) 전송", color_share is not None, color_share)
    page.wait_for_timeout(400)

    # 다른 테스트 보기 → 2D 허브 (hub_view 또 안 보냄)
    page.locator(".color-result-actions a", has_text="다른 테스트 보기").click()
    wait_hub(page)
    page.wait_for_timeout(800)
    check("mobile-허브 복귀 hub_view 는 세션당 1회", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))
    check(
        "mobile-허브 가로 넘침 없음(복귀)",
        page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"),
    )
    shot(page, out, "mobile-04-hub-after-color.png")

    check("mobile-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check("mobile-콘솔 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    report["events"]["mobile-posts"] = [post["payload"] for post in posts]
    context.close()
    return posts


# ------------------------------------------------------------------ ③ 라이브 집계 검증
def verify_live_aggregation(api: str, admin_pass: str, before: dict, after_browser: dict, qa_posts: int) -> None:
    print("\n=== 라이브 funnel-summary 집계 검증 ===", flush=True)
    before_snap = stage_snapshot(before)
    browser_snap = stage_snapshot(after_browser)

    # --- QA(Playwright) 사건은 집계에 넣지 않는다
    check(
        "live-QA(Playwright) 사건은 단계 수를 바꾸지 않는다",
        browser_snap["today_stages"] == before_snap["today_stages"]
        and browser_snap["today_sessions"] == before_snap["today_sessions"]
        and qa_posts > 0,
        {"before": before_snap["today_stages"], "after_browser": browser_snap["today_stages"], "qa_posts": qa_posts},
    )
    check(
        "live-QA 제외 수(excluded_qa) 증가",
        int(after_browser.get("excluded_qa") or 0) >= int(before.get("excluded_qa") or 0) + qa_posts,
        [before.get("excluded_qa"), after_browser.get("excluded_qa"), qa_posts],
    )

    # --- 일반 UA·비QA 임시 세션으로 실제 집계가 오르는지 확인
    session_id = "livecheck-" + time.strftime("%Y%m%d%H%M%S")
    events = [
        ("hub_view", "", "direct"),
        ("test_start", "light", "direct"),
        ("test_complete", "light", "direct"),
        ("result_share", "light", "direct"),
        ("result_card_save", "light", "direct"),
    ]
    sent = 0
    for event, mode, ref in events:
        status, payload = api_json(
            f"{api}/api/taerin/funnel",
            method="POST",
            body={"event": event, "mode": mode, "device": "mobile", "ref": ref, "session_id": session_id, "path": "/", "qa": False},
            headers={"User-Agent": NORMAL_UA},
        )
        if status == 200 and payload.get("counted") is True:
            sent += 1
    check("live-일반 UA 사건 5건 counted:true", sent == len(events), sent)

    during = funnel_summary(api, admin_pass)
    during_snap = stage_snapshot(during)
    delta_today = {
        key: during_snap["today_stages"].get(key, 0) - before_snap["today_stages"].get(key, 0)
        for key in before_snap["today_stages"]
    }
    check(
        "live-오늘 단계별 전환 수가 정확히 +1",
        all(delta_today.get(key) == 1 for key in ("hub_view", "test_start", "test_complete", "result_share", "result_card_save")),
        delta_today,
    )
    check(
        "live-오늘 세션 +1 · 모바일 +1 · light 모드 +1",
        during_snap["today_sessions"] - before_snap["today_sessions"] == 1
        and during_snap["devices_mobile"] - before_snap["devices_mobile"] == 1
        and during_snap["modes_light"]["start"] - before_snap["modes_light"]["start"] == 1
        and during_snap["modes_light"]["complete"] - before_snap["modes_light"]["complete"] == 1,
        {
            "sessions": [before_snap["today_sessions"], during_snap["today_sessions"]],
            "mobile": [before_snap["devices_mobile"], during_snap["devices_mobile"]],
        },
    )

    # --- 임시 세션 정리(관리자 삭제 API)
    status, payload = api_json(
        f"{api}/api/analytics/sessions/{session_id}", method="DELETE", headers={"X-Admin-Pass": admin_pass}
    )
    check("live-임시 세션 삭제 API", status == 200 and payload.get("removed") == len(events), {"status": status, "payload": payload})

    after = funnel_summary(api, admin_pass)
    after_snap = stage_snapshot(after)
    check(
        "live-정리 후 단계 수가 원상복구",
        after_snap["today_stages"] == before_snap["today_stages"]
        and after_snap["today_sessions"] == before_snap["today_sessions"],
        {"before": before_snap["today_stages"], "after": after_snap["today_stages"]},
    )
    report["summary"] = {
        "before": before_snap,
        "after_browser": browser_snap,
        "during": during_snap,
        "after": after_snap,
        "excluded_qa_before": before.get("excluded_qa"),
        "excluded_qa_after_browser": after_browser.get("excluded_qa"),
        "excluded_qa_after": after.get("excluded_qa"),
        "today": after.get("today"),
        "server_time": after.get("server_time"),
    }
    check(
        "live-정리 후에도 QA 제외 수는 유지",
        int(after.get("excluded_qa") or 0) == int(after_browser.get("excluded_qa") or 0),
        [after_browser.get("excluded_qa"), after.get("excluded_qa")],
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--api", default="https://api.hancum.com")
    parser.add_argument("--admin-pass", default="123")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3181/live")
    parser.add_argument("--skip-aggregation", action="store_true")
    args = parser.parse_args()
    if not args.base.endswith("/"):
        args.base += "/"
    args.api = args.api.rstrip("/")
    out = __import__("pathlib").Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    before_summary = None
    if not args.skip_aggregation:
        before_summary = funnel_summary(args.api, args.admin_pass)
        verify_summary_shape(before_summary, "live")

    desktop_posts: list[dict] = []
    mobile_posts: list[dict] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        desktop_posts = run_desktop(browser, args, out)
        mobile_posts = run_mobile(browser, args, out)
        browser.close()

    qa_posts = len(desktop_posts) + len(mobile_posts)
    if not args.skip_aggregation and before_summary is not None:
        after_browser = funnel_summary(args.api, args.admin_pass)
        verify_summary_shape(after_browser, "live")
        verify_live_aggregation(args.api, args.admin_pass, before_summary, after_browser, qa_posts)

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v3181.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ v3.18.1 모두 통과' if not problems else '❌ v3.18.1 실패: ' + ', '.join(problems)}")
    print(f"   퍼널 POST: 데스크톱 {len(desktop_posts)}건 · 모바일 {len(mobile_posts)}건 (모두 QA로 집계 제외)")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

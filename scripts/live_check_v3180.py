"""🧭 v3.18.0 — 2D 첫 화면 입구 전환 + 3D 마을 선택 입장 실기 확인.

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3180.py --base https://mbti.hancum.com/ --out /workspace/downloads/taerin-v3180/live
    python3 scripts/live_check_v3180.py --base http://127.0.0.1:43180/ --out /workspace/downloads/taerin-v3180/local --mock-api

확인하는 것 (데스크톱 1280×800 + 모바일 390×844)
  ① 첫 화면(`#/`)이 3D 캔버스 없는 2D 테스트 허브 — 6가지 테스트 카드 + 선택 3D 배너
  ② 첫 로드에서 3D 청크(TaerinWorld3D)·VRM 파일을 미리 받지 않는다(가벼운 입구)
  ③ 행동 MBTI 카드를 누르면 바로 1번 문제 → 8문항 → 결과
  ④ 결과 화면의 친구에게 공유하기(링크 복사) + 📥 결과 카드 저장(PNG 다운로드)
  ⑤ 3D 태린이 지도 배너 입장 → ← 나가기 → 2D 첫 화면 복귀
  ⑥ 기존 링크 호환: #/world · ?view=world · #/?room=WXYZ · ?c= 공유 링크(2D 허브)
  ⑦ 콘솔 오류 0건 · 모바일 가로 넘침 없음
"""

from __future__ import annotations

import argparse
import base64
import json
import os
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

DESKTOP = {"width": 1280, "height": 800}
MOBILE = {"width": 390, "height": 844}

HUB_CARDS = [
    "행동 MBTI",
    "심층 MBTI",
    "어린이·초등 동물 테스트",
    "MZ 일상·센스 테스트",
    "색깔 MBTI",
    "서바이벌 행동 MBTI",
]

report: dict = {"checks": {}, "shots": [], "downloads": [], "requests": {}}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report["checks"][name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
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


class MockApi:
    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if "/presence" in path:
            return ok({"ok": True})
        if "/economy/wallet" in path:
            return ok({"nickname": "검사3180", "stars": 3, "earned_total": 3, "spent_total": 0, "streak": 0,
                       "best_streak": 0, "attended_today": False, "today_stars": 0, "buildings": {},
                       "inventory": [], "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}}})
        if "/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/defense" in path or "world-sync" in path:
            return ok({"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600})
        return ok({"ok": True})


def attach_errors(page, errors: list[str]) -> None:
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def share_token() -> str:
    payload = json.dumps({"v": 1, "m": "ENFP", "c": "ST", "s": 845, "y": 80}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")


def shot(page, out: Path, name: str, full: bool = False) -> str:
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


def run_view(browser, args, label: str, viewport: dict, touch: bool, full_flow: bool) -> None:
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    print(f"\n=== {label} {viewport['width']}×{viewport['height']} ===", flush=True)
    context = browser.new_context(
        viewport=viewport,
        device_scale_factor=2 if touch else 1,
        has_touch=touch,
        accept_downloads=True,
    )
    try:
        context.grant_permissions(["clipboard-read", "clipboard-write"], origin=args.base.rstrip("/"))
    except Exception:  # noqa: BLE001
        pass
    page = context.new_page()
    errors: list[str] = []
    requests: list[str] = []
    attach_errors(page, errors)
    page.on("request", lambda r: requests.append(r.url))
    mock = MockApi()
    if args.mock_api:
        page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))

    # --- ① 첫 화면 = 2D 테스트 허브
    print("... ① 2D 첫 화면", flush=True)
    page.goto(args.base, wait_until="domcontentloaded")
    wait_hub(page)
    page.wait_for_timeout(700)
    shot(page, out, f"{label}-01-hub.png")
    shot(page, out, f"{label}-01b-hub-full.png", full=True)

    body = page.evaluate("() => document.body.innerText")
    for card in HUB_CARDS:
        check(f"{label}-허브 카드 '{card}'", card in body, body[:120])
    banner = page.locator(".hub-world-banner")
    banner_text = banner.inner_text()
    check(
        f"{label}-3D 배너 문구",
        "3D 태린이 지도 놀러가기" in banner_text and "아바타·사냥·파티 던전" in banner_text,
        banner_text[:160],
    )
    check(f"{label}-3D 배너 링크", banner.get_attribute("href") == "#/taerin", banner.get_attribute("href"))
    check(
        f"{label}-3D 캔버스 없음",
        page.evaluate("() => document.querySelectorAll('canvas').length === 0 && !document.querySelector('.taerin-world')"),
    )
    check(f"{label}-허브 머리글·바닥글", page.evaluate("() => Boolean(document.querySelector('.site-header') && document.querySelector('.site-footer'))"))
    check(
        f"{label}-허브 가로 넘침 없음",
        page.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"),
        page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]"),
    )
    world_chunk = [url for url in requests if "TaerinWorld3D" in url]
    vrm_files = [url for url in requests if url.lower().endswith(".vrm")]
    report["requests"][f"{label}-first-hub"] = {"world_chunk": world_chunk, "vrm": vrm_files}
    check(f"{label}-첫 화면에서 3D 청크 안 받음", len(world_chunk) == 0, world_chunk[:3])
    check(f"{label}-첫 화면에서 VRM 안 받음", len(vrm_files) == 0, vrm_files[:3])

    # --- ②-0 색깔 MBTI 카드 → 인트로 없이 바로 1라운드 (모바일에서 확인)
    if label == "mobile":
        print("... ②-0 색깔 MBTI 카드 → 바로 1라운드", flush=True)
        page.locator(".picker-card--color").click()
        page.wait_for_selector(".color-tile", timeout=20000)
        page.wait_for_timeout(400)
        check(
            f"{label}-색깔 MBTI 카드 → 바로 1라운드",
            "1라운드" in page.locator(".color-shell").inner_text()
            and page.locator(".color-tile").count() == 20,
        )
        check(f"{label}-색깔 주소 start=1", "taerin-color?start=1" in page.url, page.url)
        shot(page, out, f"{label}-02-color-round1.png")
        for round_index in range(4):
            page.locator(".color-tile").first.click()
            page.wait_for_timeout(380 if round_index < 3 else 600)
        page.wait_for_selector(".color-result", timeout=15000)
        page.wait_for_timeout(300)
        color_text = page.locator(".color-shell").inner_text()
        check(
            f"{label}-색깔 MBTI 결과 공유·카드 저장 버튼",
            "색깔 MBTI 결과" in color_text
            and "결과 공유하기 (링크 복사)" in color_text
            and "📥 결과 카드 저장" in color_text,
            color_text[:120],
        )
        shot(page, out, f"{label}-02b-color-result.png")
        try:
            with page.expect_download(timeout=15000) as color_download_info:
                page.locator(".color-shell button", has_text="결과 카드 저장").click()
            color_download = color_download_info.value
            color_card_path = out / f"{label}-02c-color-card.png"
            color_download.save_as(str(color_card_path))
            report["downloads"].append({"path": str(color_card_path), "name": color_download.suggested_filename})
            color_size = color_card_path.stat().st_size if color_card_path.exists() else 0
            check(f"{label}-색깔 결과 카드 PNG 저장", color_size > 8000 and color_card_path.read_bytes()[:4] == b"\x89PNG", color_size)
        except Exception as error:  # noqa: BLE001
            check(f"{label}-색깔 결과 카드 PNG 저장", False, str(error)[:300])
        page.goto(args.base, wait_until="domcontentloaded")
        wait_hub(page)

    # --- ② 행동 MBTI 시작 → 1번 문제 → 8문항 → 결과
    if full_flow:
        print("... ② 행동 MBTI → 8문항 → 결과", flush=True)
        page.locator(".picker-card--lite .mode-btn").click()
        page.wait_for_selector(".scene-headline", timeout=20000)
        page.wait_for_timeout(400)
        count = page.locator(".hud-count").inner_text()
        check(f"{label}-바로 1번 문제(1 / 8)", "1 / 8" in count, count)
        shot(page, out, f"{label}-02-lite-q1.png")
        for index in range(8):
            page.locator(".choice").first.click()
            page.wait_for_timeout(820 if index < 7 else 950)
        page.wait_for_selector(".result-shell", timeout=20000)
        page.wait_for_timeout(500)
        result_text = page.locator(".result").inner_text()
        check(f"{label}-라이트 분석 결과", "라이트 분석 결과" in result_text, result_text[:80])
        check(
            f"{label}-결과 공유 버튼들",
            "도전장 링크 복사" in result_text and "📥 결과 카드 저장" in result_text and "결과 문구 복사" in result_text,
        )
        shot(page, out, f"{label}-03-result.png")
        shot(page, out, f"{label}-03b-result-full.png", full=True)

        # 링크 복사
        page.locator(".share-actions button", has_text="도전장 링크 복사").click()
        page.wait_for_timeout(500)
        toast = page.locator(".toast").inner_text() if page.locator(".toast").count() else ""
        check(f"{label}-도전장 링크 복사 토스트", "도전장 링크를 복사했어요" in toast, toast)
        try:
            clip = page.evaluate("() => navigator.clipboard.readText()")
        except Exception:  # noqa: BLE001
            clip = ""
        check(f"{label}-복사한 링크에 ?c=", "?c=" in clip, clip[:120])

        # 결과 카드 저장 (실제 다운로드 캡처)
        try:
            with page.expect_download(timeout=15000) as download_info:
                page.locator(".share-actions button", has_text="결과 카드 저장").click()
            download = download_info.value
            card_path = out / f"{label}-04-result-card.png"
            download.save_as(str(card_path))
            report["downloads"].append({"path": str(card_path), "name": download.suggested_filename})
            size = card_path.stat().st_size if card_path.exists() else 0
            magic = card_path.read_bytes()[:8] if card_path.exists() else b""
            check(f"{label}-결과 카드 PNG 저장", size > 8000 and magic.startswith(b"\x89PNG"), {"size": size, "magic": magic.hex()})
            shot(page, out, f"{label}-04b-after-card-save.png")
        except Exception as error:  # noqa: BLE001
            check(f"{label}-결과 카드 PNG 저장", False, str(error)[:300])

        # ← 처음으로 (테스트 흐름 종료) → 2D 첫 화면
        page.locator(".taerin-exit.is-floating").click()
        wait_hub(page)
        page.wait_for_timeout(400)
        check(f"{label}-테스트 종료 후 2D 허브 복귀", page.evaluate("() => !document.querySelector('.taerin-world') && Boolean(document.querySelector('.picker-grid .picker-card'))"))
        shot(page, out, f"{label}-04c-hub-after-test.png")

    # --- ③ 3D 태린이 지도 입장 → 나가기 복귀
    print("... ③ 3D 태린이 지도 선택 입장 → 나가기 복귀", flush=True)
    page.goto(args.base, wait_until="domcontentloaded")
    wait_hub(page)
    page.locator(".hub-world-banner").click()
    wait_world(page)
    check(f"{label}-3D 마을 열림(#/taerin)", page.evaluate("() => Boolean(document.querySelector('.taerin-world')) && location.hash.startsWith('#/taerin')"), page.url)
    exit_btn = page.locator('[data-edit-id="world-exit"]')
    check(f"{label}-3D ← 나가기 버튼", exit_btn.count() == 1 and "나가기" in exit_btn.inner_text(), exit_btn.inner_text() if exit_btn.count() else "없음")
    shot(page, out, f"{label}-05-world.png")
    # 3D 마을 메뉴에 버전 v3.18.0
    page.locator(".taerin-world-menu-toggle").click()
    page.wait_for_timeout(450)
    menu_text = page.locator(".taerin-world-menu").inner_text()
    check(f"{label}-3D 메뉴 버전 v3.18.0", "v3.18.0" in menu_text, [line for line in menu_text.splitlines() if "v3.1" in line][:2])
    page.keyboard.press("Escape")
    page.wait_for_timeout(250)

    exit_btn.click()
    wait_hub(page)
    page.wait_for_timeout(500)
    check(
        f"{label}-← 나가기 → 2D 첫 화면 복귀",
        page.evaluate("() => !document.querySelector('.taerin-world') && Boolean(document.querySelector('.hub-world-banner')) && location.hash === '#/'"),
        page.url,
    )
    shot(page, out, f"{label}-06-hub-after-world-exit.png")

    # --- ④ 기존 3D 링크 호환 (#/world · ?view=world · #/?room=WXYZ)
    print("... ④ 기존 3D·초대 링크 호환", flush=True)
    for suffix, name in (("#/world", "hash-world"), ("?view=world", "view-world"), ("#/?room=WXYZ", "room-hash"), ("?room=WXYZ", "room-search")):
        page.goto(args.base.rstrip("/") + "/" + suffix, wait_until="domcontentloaded")
        wait_world(page)
        ok = page.evaluate("() => Boolean(document.querySelector('.taerin-world'))")
        check(f"{label}-링크 호환 {suffix}", ok, page.url)
        page.locator('[data-edit-id="world-exit"]').click()
        wait_hub(page)
        page.wait_for_timeout(300)
        check(f"{label}-{suffix} 나가기 → 2D 허브", page.evaluate("() => !document.querySelector('.taerin-world') && Boolean(document.querySelector('.hub-world-banner')) && !location.search"), page.url)

    # --- ⑤ 공유 링크(?c=) → 아바타 장벽 없이 2D 허브 + 친구 도전장
    print("... ⑤ 공유 링크 → 2D 허브", flush=True)
    page.goto(f"{args.base}?c={share_token()}", wait_until="domcontentloaded")
    wait_hub(page)
    page.wait_for_timeout(400)
    friend_text = page.locator(".friend-challenge").inner_text() if page.locator(".friend-challenge").count() else ""
    check(f"{label}-공유 링크 친구 도전장", "친구의 도전장" in friend_text and "845" in friend_text, friend_text[:120])
    check(f"{label}-공유 링크 2D 허브(3D 없음)", page.evaluate("() => !document.querySelector('.taerin-world') && !document.querySelector('.village-flat')"))
    shot(page, out, f"{label}-07-share-link-hub.png")

    check(f"{label}-콘솔 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    context.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3180/live")
    parser.add_argument("--mock-api", action="store_true")
    parser.add_argument("--only", choices=["desktop", "mobile"], default=None)
    args = parser.parse_args()
    if not args.base.endswith("/"):
        args.base += "/"
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        if args.only != "mobile":
            run_view(browser, args, "desktop", DESKTOP, touch=False, full_flow=True)
        if args.only != "desktop":
            run_view(browser, args, "mobile", MOBILE, touch=True, full_flow=True)
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v3180.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ v3.18.0 모두 통과' if not problems else '❌ v3.18.0 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

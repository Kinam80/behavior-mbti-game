"""🌐 v3.9.9 라이브 2인 확인 — 서로 다른 닉네임 두 명이 **같은 1채널**에서 만나는지.

    python3 scripts/live_check_v399_pair.py [--base https://mbti.hancum.com/]

공용 채널·마을 동기화만 진짜 서버(`api.hancum.com`)로 보내고, 나머지 저장 API 는 가짜 route 입니다
(실제 아바타·가계정을 만들지 않습니다). 두 사람은 이름만 다르고 아바타는 기기에만 있습니다.

확인
  ① 두 사람 모두 **1채널**로 자동 배정(초대 코드 없이)
  ② 서버 상태에 두 사람이 함께 있고, 서로의 이름표가 화면에 뜸(같은 채널 = 광장에서 만남)
  ③ 한 사람이 2채널로 옮기면 1채널 사람 화면에서 사라짐(채널 분리)
"""
from __future__ import annotations

import argparse
import json
import os
import time
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown",
    "eyes": "sparkle", "mouth": "smile", "outfit": "tee", "outfitColor": "navy",
    "accessory": "none", "back": "none", "hand": "none", "background": "sky",
}

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


class MockApi:
    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)
        if "/world-channels" in path or "/world-rooms" in path:
            return route.continue_()
        payload: dict = {"ok": True}
        if "/economy/wallet" in path:
            payload = {"nickname": "", "stars": 3, "earned_total": 3, "spent_total": 0, "streak": 0,
                       "best_streak": 0, "attended_today": False, "today_stars": 0, "buildings": {},
                       "inventory": [], "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}}}
        elif "/home" in path:
            payload = {"ok": True, "level": 1, "furniture": [], "guestbook": [], "visit_allowed": True}
        elif "/defense/state" in path or "world-sync/village" in path:
            payload = {"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600}
        elif "/daily-mbti" in path:
            payload = {"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""}
        elif "/world-chat/poll" in path:
            payload = {"ok": True, "me": "", "server_ms": int(time.time() * 1000),
                       "channel": {"world": True, "party": True, "whisper": True},
                       "party_place": "world", "messages": [], "online": []}
        elif "/mail/count" in path:
            payload = {"ok": True, "total": 0, "unread": 0}
        elif "/friends" in path:
            payload = {"ok": True, "friends": [], "invites": [], "online": [], "locked": False}
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(payload))


def open_person(browser, base: str, nickname: str, key: str, out: str, tag: str):
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    mock = MockApi()
    errors: list[str] = []
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("pageerror", lambda e: errors.append(str(e)))
    config = {"version": 1, "parts": PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(nickname)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(key)});"
        "})()"
    )
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(2800)
    page.screenshot(path=os.path.join(out, f"399-pair-{tag}.png"))
    return context, page, errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v399-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        try:
            print("... 두 사람 접속(같은 1채널이어야 함)", flush=True)
            first_ctx, first, first_errors = open_person(browser, args.base, "검사하나", "1111a", args.out, "one")
            second_ctx, second, second_errors = open_person(browser, args.base, "검사둘", "2222b", args.out, "two")

            one_pill = first.locator(".taerin-channel-pill").first.inner_text()
            two_pill = second.locator(".taerin-channel-pill").first.inner_text()
            print(f"     · 하나: {one_pill} / 둘: {two_pill}", flush=True)
            check("①두 사람 모두 1채널", "1채널" in one_pill and "1채널" in two_pill, [one_pill, two_pill])

            first.wait_for_timeout(2200)
            second.wait_for_timeout(600)
            first_names = first.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((el) => el.textContent)")
            second_names = second.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((el) => el.textContent)")
            print(f"     · 하나가 보는 사람: {first_names} / 둘이 보는 사람: {second_names}", flush=True)
            check("②검사하나 화면에 검사둘", any("검사둘" in str(name) for name in first_names), first_names)
            check("②검사둘 화면에 검사하나", any("검사하나" in str(name) for name in second_names), second_names)
            first.screenshot(path=os.path.join(args.out, "399-pair-one-sees-two.png"))
            second.screenshot(path=os.path.join(args.out, "399-pair-two-sees-one.png"))

            print("... 둘이 2채널로 이동하면 1채널에서는 사라져야", flush=True)
            second.locator(".taerin-channel-pill").first.click()
            second.wait_for_timeout(500)
            second.locator(".taerin-channel-row", has_text="2채널").first.click()
            second.wait_for_timeout(1500)
            moved = second.locator(".taerin-channel-pill").first.inner_text()
            check("②2채널로 이동", "2채널" in moved, moved)
            first.wait_for_timeout(2600)
            names_after = first.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((el) => el.textContent)")
            print(f"     · 이동 뒤 하나가 보는 사람: {names_after}", flush=True)
            check("③채널이 다르면 서로 안 보임", not any("검사둘" in str(name) for name in names_after), names_after)
            first.screenshot(path=os.path.join(args.out, "399-pair-after-move.png"))
            check("③콘솔오류없음", not first_errors and not second_errors, (first_errors + second_errors)[:3])
        finally:
            browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v399-pair.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 2인 통과' if not problems else '❌ 2인 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

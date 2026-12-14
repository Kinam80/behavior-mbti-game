"""🌐 v3.9.9 라이브 확인 — https://mbti.hancum.com/ 에 v3.9.9 이 실제로 떠 있는지.

    python3 scripts/live_check_v399.py [--base https://mbti.hancum.com/] [--out /workspace/downloads/taerin-v399-live]

무엇을 보나 (390×844)
  ① 서버(`api.hancum.com`)의 **공용 채널 API 가 살아 있습니다** — 1채널·2채널, 정원 10명
     (이 요청만 진짜 서버로 보냅니다. 나머지 저장 API 는 가짜 route — 실제 계정을 건드리지 않음)
  ② 라이브 화면의 상단에 `n채널 (n/10명)` 이 뜨고, 눌러서 채널 목록(1채널·2채널)이 열립니다
  ③ ☰ 메뉴의 버전 배지가 v3.9.9
  ④ 받은 귓속말이 분홍 카드로 뜨고 눌러서 답장 모드
  ⑤ 하단 채팅창·친구·조이스틱·장소가 겹치지 않음
"""
from __future__ import annotations

import argparse
import json
import os
import urllib.request
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
NICK = "검사"
KEY = "1111a"
FRIEND = "친구"
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown",
    "eyes": "sparkle", "mouth": "smile", "outfit": "tee", "outfitColor": "navy",
    "accessory": "none", "back": "none", "hand": "none", "background": "sky",
}
API = "https://api.hancum.com/api/taerin/world-channels"

report: dict = {}
problems: list[str] = []
WHISPER = {"pending": True}


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def api_json(url: str) -> dict:
    # Cloudflare 가 브라우저가 아닌 기본 파이썬 User-Agent 를 403 으로 막습니다 — 같은 모양으로 보냅니다.
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (taerin-v399-live-check)"})
    with urllib.request.urlopen(request, timeout=15) as response:  # noqa: S310 - 고정 주소
        return json.loads(response.read().decode("utf-8"))


class MockApi:
    """저장 API 는 가짜 — 채널·마을 동기화만 진짜 서버로 보냅니다."""

    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)
        if "/world-channels" in path or "/world-rooms" in path:
            return route.continue_()
        if path.endswith("/world-chat/poll"):
            import time

            now = int(time.time() * 1000)
            messages = []
            if WHISPER["pending"]:
                messages.append(
                    {
                        "id": "m_whisper_live",
                        "channel": "whisper",
                        "from": FRIEND,
                        "to": NICK,
                        "room": "",
                        "text": "라이브 확인 — 우리 2채널에서 만나자!",
                        "at": now + 1,
                        "mine": False,
                    }
                )
                WHISPER["pending"] = False
            return route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps(
                    {
                        "ok": True,
                        "me": NICK,
                        "server_ms": now,
                        "channel": {"world": True, "party": True, "whisper": True},
                        "party_place": "world",
                        "messages": messages,
                        "online": [],
                    }
                ),
            )
        if path.endswith("/mail/count"):
            return route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, "total": 1, "unread": 1}))
        payload: dict = {"ok": True}
        if "/economy/wallet" in path:
            payload = {"nickname": NICK, "stars": 3, "earned_total": 3, "spent_total": 0, "streak": 0,
                       "best_streak": 0, "attended_today": False, "today_stars": 0, "buildings": {},
                       "inventory": [], "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}}}
        elif "/home" in path:
            payload = {"ok": True, "owner": NICK, "level": 1, "furniture": [], "guestbook": [], "visit_allowed": True}
        elif "/avatar/load" in path and request.method == "POST":
            payload = {"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False}
        elif "/defense/state" in path or "world-sync/village" in path:
            payload = {"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600}
        elif "/daily-mbti" in path:
            payload = {"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""}
        elif "/friends" in path:
            payload = {"ok": True, "friends": [], "invites": [], "online": [], "locked": False}
        elif "/mail/inbox" in path:
            payload = {"ok": True, "nickname": NICK, "unread": 0, "letters": [
                {"id": 1, "sender": FRIEND, "recipient": NICK, "title": "같이 놀자", "body": "2채널에서 만나",
                 "item": None, "read": False, "claimed": False, "created_at": "2026-12-15T08:00:00+09:00"}]}
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(payload))


def real_errors(errors: list[str]) -> list[str]:
    noise = ("503", "Failed to load resource", "favicon", "adsbygoogle", "googlesyndication")
    return [error for error in errors if not any(token in error for token in noise)]


def seed(page) -> None:
    config = {"version": 1, "parts": PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(NICK)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(KEY)});"
        "})()"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v399-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    print("... ① 라이브 공용 채널 API", flush=True)
    try:
        body = api_json(API)
        channels = body.get("channels") or []
        numbers = [row.get("number") for row in channels]
        check("①채널 API 응답", body.get("ok") is True, body)
        check("①정원 10명", body.get("max_members") == 10, body.get("max_members"))
        check("①1채널·2채널이 열려 있음", 1 in numbers and 2 in numbers, numbers)
        report["channels"] = channels
        print(f"     · 채널: {channels}", flush=True)
    except Exception as error:  # noqa: BLE001 - 서버가 아직 안 올라왔으면 그대로 알립니다
        check("①채널 API 응답", False, f"{type(error).__name__}: {error}")

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        page = context.new_page()
        errors: list[str] = []
        mock = MockApi()
        page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        seed(page)
        try:
            print("... ② 라이브 화면 상단 채널 표시", flush=True)
            page.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
            page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
            page.wait_for_timeout(3200)
            page.screenshot(path=os.path.join(args.out, "399-live-01-world.png"))

            pill = page.locator(".taerin-channel-pill")
            text = pill.first.inner_text() if pill.count() else ""
            print(f"     · 알약: {text}", flush=True)
            check("②상단 채널 표시", "/10명" in text and "채널" in text, text)

            page.locator(".taerin-channel-pill").first.click()
            page.wait_for_timeout(600)
            rows = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-channel-row')).map((el) => el.innerText.replace(/\\n/g, ' '))")
            print(f"     · 목록: {rows}", flush=True)
            check("②채널 목록이 열림", any("1채널" in row for row in rows), rows)
            check("②2채널도 고를 수 있음", any("2채널" in row for row in rows), rows)
            page.screenshot(path=os.path.join(args.out, "399-live-02-channel-sheet.png"))
            page.locator(".taerin-channel-sheet .taerin-channel-head button").first.click()
            page.wait_for_timeout(400)

            print("... ③ 버전 배지", flush=True)
            page.locator(".taerin-world-menu-toggle").first.click()
            page.wait_for_timeout(600)
            menu = page.evaluate("() => document.body.innerText")
            check("③버전 v3.9.9", "v3.9.9" in menu, [line for line in menu.splitlines() if "v3.9" in line][:3])
            page.screenshot(path=os.path.join(args.out, "399-live-03-menu.png"))
            page.locator(".taerin-world-menu-close").first.click()
            page.wait_for_timeout(400)

            print("... ④ 귓속말 분홍 카드", flush=True)
            # 검사하는 바로 이 순간에 귓속말을 보냅니다(카드는 9초만 떠 있습니다).
            WHISPER["pending"] = True
            page.wait_for_timeout(2600)
            alert = page.locator(".taerin-whisper-alert")
            check("④분홍 귓속말 카드", alert.count() > 0, alert.count())
            if alert.count():
                page.screenshot(path=os.path.join(args.out, "399-live-04-whisper.png"))
                alert.first.click()
                page.wait_for_timeout(800)
                placeholder = page.evaluate("() => { const el = document.querySelector('.taerin-world-chat-form input'); return el ? el.placeholder : ''; }")
                check("④누르면 답장 모드", f"{FRIEND} 님에게 귓속말" in placeholder, placeholder)

            print("... ⑤ 하단 비겹침", flush=True)
            boxes = page.evaluate(
                """() => {
                  const one = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return {l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom)}; };
                  return { chat: one('.taerin-world-chatbar'), friends: one('.taerin-world-friends-btn'), stick: one('.taerin-world-stick, .taerin-stick, [aria-label="이동 조이스틱"]'), dock: one('.taerin-world-dock-toggle, [data-edit-id="world-dock"]') };
                }"""
            )

            def overlap(a, b):
                if not a or not b:
                    return 0
                dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
                dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
                return max(0, dx) * max(0, dy)

            for left, right in (("chat", "friends"), ("chat", "stick"), ("chat", "dock"), ("friends", "stick")):
                check(f"⑤{left} ↔ {right} 안 겹침", overlap(boxes.get(left), boxes.get(right)) == 0, boxes)
            page.screenshot(path=os.path.join(args.out, "399-live-05-layout.png"))
            check("⑤콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
        finally:
            context.close()
            browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v399-live.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 통과' if not problems else '❌ 라이브 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

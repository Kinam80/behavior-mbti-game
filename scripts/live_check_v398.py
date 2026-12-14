"""🧠 v3.9.8 라이브 확인 — https://mbti.hancum.com/ 에 v3.9.8 이 실제로 떠 있는지.

    python3 scripts/live_check_v398.py [--base https://mbti.hancum.com/] [--out /workspace/downloads/taerin-v398-live]

무엇을 보나 (390×844 · 서버 API 는 가짜 route — 실제 계정을 건드리지 않습니다)
  ① ☰ 메뉴의 버전 배지가 v3.9.8
  ② 3D 마을 길 간판 5종이 MBTI 이름(행동·심층·MZ·어린이·서바이벌 행동 MBTI)
  ③ 서바이벌 화면에 `태린` 0건, 이름은 `서바이벌 행동 MBTI`
  ④ 행동 MBTI 3판(24문항)을 이어 풀어도 같은 문제가 다시 나오지 않고, 기록이 24개까지 쌓임
"""
from __future__ import annotations

import argparse
import json
import os
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
NICK = "검사"
KEY = "1111a"
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown",
    "eyes": "sparkle", "mouth": "smile", "outfit": "tee", "outfitColor": "navy",
    "accessory": "none", "back": "none", "hand": "none", "background": "sky",
}
SIGNS = ["행동 MBTI", "심층 MBTI", "MZ MBTI", "어린이 MBTI", "서바이벌 행동 MBTI"]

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

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        if "/economy/wallet" in path:
            return ok({"nickname": NICK, "stars": 3, "earned_total": 3, "spent_total": 0, "streak": 0,
                       "best_streak": 0, "attended_today": False, "today_stars": 0, "buildings": {},
                       "inventory": [], "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}}})
        if "/home" in path:
            return ok({"ok": True, "owner": NICK, "level": 1, "furniture": [], "guestbook": [], "visit_allowed": True})
        if "/avatar/load" in path and request.method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False})
        if "/defense/state" in path or "world-sync/village" in path:
            return ok({"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600})
        if "/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        return ok({"ok": True})


def attach(page, errors: list[str], mock: MockApi) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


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
    parser.add_argument("--out", default="/workspace/downloads/taerin-v398-live")
    parser.add_argument("--rounds", type=int, default=3)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        page = context.new_page()
        errors: list[str] = []
        attach(page, errors, MockApi())
        seed(page)

        # --- ① 버전 + ② 간판
        print("... 라이브 · ① 버전 · ② 간판", flush=True)
        page.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
        page.wait_for_timeout(2400)
        page.screenshot(path=os.path.join(args.out, "live-398-01-signs.png"))
        page.locator(".taerin-world-menu-toggle").click()
        page.wait_for_timeout(400)
        menu = page.locator(".taerin-world-menu").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check("라이브-버전 v3.9.8", "v3.9.8" in menu, [line for line in menu.splitlines() if "v3.9" in line][:2])

        texts = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-label')).map((el) => el.textContent.trim())")
        joined = " | ".join(texts)
        for sign in SIGNS:
            check(f"라이브-간판 '{sign}'", any(sign in text for text in texts), texts)
        old = [word for word in ("마음 연구소", "심층 연구소", "센스 클럽", "동물 파크", "서술형 언덕") if word in joined]
        check("라이브-옛 이름 없음", not old, old)

        # --- ③ 서바이벌
        print("... 라이브 · ③ 서바이벌 이름", flush=True)
        page.goto(f"{args.base}#/survival", wait_until="domcontentloaded")
        page.wait_for_selector(".picker-card--survival", timeout=30000)
        page.locator(".picker-card--survival").click()
        page.wait_for_selector(".survival", timeout=30000)
        page.wait_for_timeout(800)
        page.screenshot(path=os.path.join(args.out, "live-398-02-survival.png"))
        text = page.evaluate("() => document.body.innerText")
        check("라이브-이름 '서바이벌 행동 MBTI'", "서바이벌 행동 MBTI" in text, text[:120])
        check("라이브-'태린' 0건", "태린" not in text, [line for line in text.splitlines() if "태린" in line][:3])

        # --- ④ 중복 없는 출제
        print(f"... 라이브 · ④ 행동 MBTI {args.rounds}판", flush=True)
        seen: list[str] = []
        for round_index in range(args.rounds):
            page.goto(f"{args.base}#/", wait_until="domcontentloaded")
            page.reload(wait_until="domcontentloaded")
            page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
            page.locator('[data-edit-id="world-exit"]').click()
            page.wait_for_selector(".mode-btn", timeout=20000)
            page.locator(".mode-btn").first.click()
            page.wait_for_selector(".scene-headline", timeout=20000)
            page.wait_for_timeout(300)
            for _ in range(8):
                seen.append(page.locator(".scene-headline").first.inner_text().strip())
                page.locator(".choice").first.click()
                page.wait_for_timeout(950)
            if round_index == 0:
                page.screenshot(path=os.path.join(args.out, "live-398-03-lite.png"))
        check(f"라이브-{args.rounds}판 {len(seen)}문항 서로 다름", len(set(seen)) == len(seen), {"seen": len(seen), "unique": len(set(seen))})
        stored = page.evaluate("() => localStorage.getItem('bc:quiz:drawn:v1')")
        ids = (json.loads(stored or "{}").get("lite", {}) or {}).get("ids", [])
        check("라이브-기록 누적(3판 24개)", len(ids) >= args.rounds * 8, {"stored": len(ids)})

        check("라이브-콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
        page.close()
        context.close()
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v398-live.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 모두 통과' if not problems else '❌ 라이브 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

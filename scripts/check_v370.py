"""🧪 v3.7.0 검사 — 390·1280 헤드리스 크롬.

python3 scripts/check_v370.py [dist경로] [포트] [스크린샷경로] [API주소]

확인
  1) 마을: v3.7.0 배지 · 조이스틱 왼쪽 · 👥 친구 버튼이 조이스틱과 **함께** 오르내림(겹침 0)
  2) 건물 안 3D: 공동 작업실·마을 상점 — 문·NPC 데스크·[말 걸기]
  3) 🛒 마을 상점: ⭐ 별 상점 · 💗 우정 상점 · ★ 교환소 한 곳
  4) 🎣 호수 낚시터: 찌 던지기 → 대기/입질 · 3D 캔버스
  5) 🧑‍🎨 아바타: 재화 4종 · 일반 의상 ↔ 무기·갑옷
  6) 🏠 내 집: 패널 접힘 · 👗 옷장 열기 · 자세 버튼
  7) 콘솔 오류 0
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import sys
import threading
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/behavior-mbti-game/dist-e2e"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8370
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v370"
API = (sys.argv[4] if len(sys.argv) > 4 else "http://127.0.0.1:8399").rstrip("/")
os.makedirs(OUT, exist_ok=True)

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

SEED = """
(nickname) => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", nickname);
  localStorage.setItem("taerin:avatar:key", "1234");
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 0, z: 6 }));
}
"""

problems: list[str] = []
report: dict = {}


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(("  ✓ " if ok else "  ✗ ") + name + ("" if ok else f": {detail}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def api(path: str, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{API}{path}", data=data, method="POST" if data else "GET",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        return json.loads(response.read().decode())


def ensure_avatar(nickname: str) -> None:
    api("/api/taerin/avatar/save", {"nickname": nickname, "key": "1234", "avatar": {"version": 1, "parts": {}}})


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Quiet(socketserver.TCPServer):
        allow_reuse_address = True

    httpd = Quiet(("127.0.0.1", PORT), handler)
    httpd.RequestHandlerClass.log_message = lambda *a, **k: None
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def open_page(context, hash_path: str, nickname: str = "태린"):
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{PORT}/", wait_until="domcontentloaded")
    page.evaluate(SEED, nickname)
    page.goto(f"http://127.0.0.1:{PORT}/{hash_path}", wait_until="domcontentloaded")
    page.wait_for_timeout(1600)
    return page, errors


def geo(page) -> dict:
    return page.evaluate(
        """() => {
          const rect = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; };
          const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          const stick = rect('.taerin-world-stick');
          const friends = rect('.taerin-world-friends-btn');
          return {
            stick: stick && { left: Math.round(stick.left), top: Math.round(stick.top), bottom: Math.round(stick.bottom) },
            friends: friends && { left: Math.round(friends.left), top: Math.round(friends.top), bottom: Math.round(friends.bottom) },
            overlap: overlap(stick, friends),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            version: document.body.innerText.includes('v3.7.0'),
          };
        }"""
    )


def main() -> int:
    httpd = serve()
    for nickname in ("태린", "친구"):
        ensure_avatar(nickname)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        for width, height in ((390, 844), (1280, 800)):
            tag = f"{width}"
            print(f"... 마을 {tag}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page, errors = open_page(context, "#/taerin")
            page.wait_for_function("() => Boolean(window.__taerinPose)", timeout=40000)
            page.wait_for_timeout(800)
            base = geo(page)
            page.locator(".taerin-world-menu-toggle").click()
            page.wait_for_timeout(350)
            badge = "v3.7.0" in page.locator(".taerin-world-menu").inner_text()
            page.keyboard.press("Escape")
            page.wait_for_timeout(250)
            check(f"v3.7.0 배지 ({tag})", badge, badge)
            check(f"가로 넘침 0 ({tag})", base["overflow"] == 0, base["overflow"])
            check(f"조이스틱 왼쪽 아래 ({tag})", bool(base["stick"]) and base["stick"]["left"] < width / 2 - 20, base["stick"])
            check(f"👥 친구 버튼 ↔ 조이스틱 겹침 0 ({tag})", not base["overlap"], base)
            # 문 앞 카드처럼 조이스틱을 올렸을 때 — 친구 버튼도 같이 올라가야 합니다.
            page.evaluate("document.querySelector('.taerin-world-stick')?.classList.add('is-lifted')")
            page.wait_for_timeout(420)
            lifted = geo(page)
            check(f"카드 뜰 때 친구 버튼이 함께 상승 ({tag})", lifted["friends"]["bottom"] < base["friends"]["bottom"] - 30, {"base": base, "lifted": lifted})
            check(f"카드 뜰 때도 겹침 0 ({tag})", not lifted["overlap"], lifted)
            page.evaluate("document.querySelector('.taerin-world-stick')?.classList.remove('is-lifted')")
            page.screenshot(path=f"{OUT}/world-{tag}.png")

            # 🏛️ 공동 작업실 안 3D
            page.evaluate("window.__taerinOpenInterior && window.__taerinOpenInterior('craft')")
            page.wait_for_timeout(900)
            check(f"건물 안 3D 캔버스 ({tag})", page.locator(".taerin-interior-canvas").count() == 1)
            page.keyboard.down("ArrowUp")
            page.wait_for_timeout(700)
            page.keyboard.up("ArrowUp")
            page.keyboard.down("ArrowRight")
            page.wait_for_timeout(650)
            page.keyboard.up("ArrowRight")
            page.wait_for_timeout(500)
            check(f"NPC [말 걸기] ({tag})", page.locator(".taerin-interior-desk").count() >= 1)
            page.screenshot(path=f"{OUT}/interior-craft-{tag}.png")
            if page.locator(".taerin-interior-desk").count():
                page.locator(".taerin-interior-desk").first.click()
                page.wait_for_timeout(700)
                check(f"데스크 → 제작 창 ({tag})", page.locator(".taerin-craft-sheet").count() >= 1)
                page.keyboard.press("Escape")
                page.wait_for_timeout(200)

            # 🛒 마을 상점
            page.evaluate("window.__taerinOpenMarket && window.__taerinOpenMarket('star')")
            page.wait_for_timeout(1100)
            tabs = page.locator(".taerin-market-tabs button").all_inner_texts()
            check(f"상점 3탭 (별·우정·교환소) ({tag})", len(tabs) == 3 and "교환소" in " ".join(tabs), tabs)
            check(f"상점 아이템 ({tag})", page.locator(".taerin-shop-item").count() > 0)
            page.screenshot(path=f"{OUT}/market-{tag}.png")
            page.keyboard.press("Escape")

            # 💗 하트 · ⭐ 친구 별
            page.evaluate("document.querySelector('.taerin-world-menu-close')?.click()")
            page.wait_for_timeout(300)
            check(f"콘솔 오류 0 ({tag})", len(errors) == 0, errors[:4])
            context.close()

        # 🎣 호수
        for width, height in ((390, 844), (1280, 800)):
            tag = f"{width}"
            print(f"... 호수 {tag}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page, errors = open_page(context, "#/taerin-lake")
            page.wait_for_timeout(1200)
            check(f"호수 캔버스 ({tag})", page.locator(".taerin-lake-canvas").count() == 1)
            page.locator(".taerin-lake-action").click()
            page.wait_for_timeout(1000)
            state = page.evaluate("window.__taerinLake ? window.__taerinLake() : null")
            check(f"찌 던지기 → 대기/입질 ({tag})", bool(state) and state.get("phase") in ("casting", "waiting", "bite"), state)
            page.screenshot(path=f"{OUT}/lake-{tag}.png")
            check(f"호수 콘솔 오류 0 ({tag})", len(errors) == 0, errors[:4])
            context.close()

        # 🧑‍🎨 아바타
        for width, height in ((390, 844), (1280, 800)):
            tag = f"{width}"
            print(f"... 아바타 {tag}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page, errors = open_page(context, "#/taerin-avatar")
            page.wait_for_timeout(900)
            money = page.locator(".taerin-av-money span").count()
            check(f"재화 4종 상시 표시 ({tag})", money == 4, money)
            check(f"의상 ↔ 장비 전환 ({tag})", page.locator(".taerin-av-mode button").count() == 2)
            page.locator(".taerin-av-mode button").nth(1).click()
            page.wait_for_timeout(700)
            check(f"무기·갑옷 목록 ({tag})", page.locator(".taerin-av-gear-list li").count() >= 4)
            page.screenshot(path=f"{OUT}/avatar-gear-{tag}.png", full_page=True)
            check(f"아바타 콘솔 오류 0 ({tag})", len(errors) == 0, errors[:4])
            context.close()

        # 🏠 내 집
        for width, height in ((390, 844), (1280, 800)):
            tag = f"{width}"
            print(f"... 내 집 {tag}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page, errors = open_page(context, "#/taerin-home")
            page.wait_for_timeout(1400)
            hidden_guest = page.evaluate("document.querySelector('.taerin-home-guestbook')?.hasAttribute('hidden') ?? false")
            check(f"방명록은 접힌 채 시작 ({tag})", hidden_guest)
            check(f"내 집 패널 버튼 4개 ({tag})", page.locator(".taerin-home-panels button").count() == 4)
            page.locator(".taerin-home-panels button", has_text="옷장").first.click()
            page.wait_for_timeout(600)
            check(f"👗 옷장 펼침 ({tag})", page.locator(".taerin-closet").count() == 1)
            check(f"자세 버튼 (앉기·눕기·포옹) ({tag})", page.locator(".taerin-home-3d-bar button", has_text="앉기").count() >= 1)
            page.screenshot(path=f"{OUT}/home-{tag}.png", full_page=True)
            check(f"내 집 콘솔 오류 0 ({tag})", len(errors) == 0, errors[:4])
            context.close()

        browser.close()

    httpd.shutdown()
    report["problems"] = problems
    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'ALL OK' if not problems else 'PROBLEMS: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())

"""📊 방문자 통계 창 검증 — 390×844 · 1280×800.

- 관리자 아바타(관리자/123)로 들어오면 상단 둘째 줄에 📊 단추가 보인다
- 일반 방문자(손님/자기키)에게는 그 단추가 **보이지 않는다**
- 단추를 누르면 통계 창이 열리고 숫자·7일 막대·닫기가 390px 에서도 넘치지 않는다
- taber(하단 독·채팅·입장 카드·조이스틱)와 겹침 0, 가로 넘침 0

통계 API 는 가로채서 고정 응답을 씁니다 — **실제 방문자 수를 테스트로 부풀리지 않기 위해서**이고,
실서버 확인은 `curl -H 'X-Admin-Pass: 123' https://api.hancum.com/api/taerin/presence/stats` 로 합니다.
"""

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stats"
os.makedirs(OUT, exist_ok=True)

STATS_BODY = {
    "ok": True,
    "scope": "admin",
    "concurrent": 3,
    "today_visitors": 12,
    "today_pageviews": 41,
    "today_pages": [
        {"page": "world", "hits": 20},
        {"page": "taerin-school", "hits": 9},
        {"page": "taerin-lounge", "hits": 7},
        {"page": "taerin-study", "hits": 5},
    ],
    "daily": [
        {"day": "2026-12-06", "visitors": 4, "pageviews": 8},
        {"day": "2026-12-07", "visitors": 6, "pageviews": 11},
        {"day": "2026-12-08", "visitors": 2, "pageviews": 3},
        {"day": "2026-12-09", "visitors": 8, "pageviews": 15},
        {"day": "2026-12-10", "visitors": 5, "pageviews": 9},
        {"day": "2026-12-11", "visitors": 10, "pageviews": 22},
        {"day": "2026-12-12", "visitors": 12, "pageviews": 41},
    ],
    "avatars": 27,
    "rooms": {"lounge": 1, "world": 1, "total": 2},
    "active_rooms": 2,
    "window_sec": 90,
    "today": "2026-12-12",
}

SEED_ADMIN = """
(() => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "관리자");
  localStorage.setItem("taerin:avatar:key", "123");
  localStorage.setItem("taerin:avatar:admin", "1");
  sessionStorage.setItem("taerin:avatar:admin-key", "123");
})();
"""

SEED_GUEST = """
(() => {
  const parts = {
    gender: "boy", skin: "honey", hair: "short", hairColor: "black",
    eyes: "calm", mouth: "smile", outfit: "hoodie", outfitColor: "green",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "손님");
  localStorage.setItem("taerin:avatar:key", "내비밀키7");
})();
"""

MEASURE = """
() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
      return { hidden: true };
    }
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, bottom: r.bottom };
  };
  const overlap = (a, b) => {
    if (!a || !b || a.hidden || b.hidden) return 0;
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 1 && h > 1 ? Math.round(w * h) : 0;
  };
  const sheet = box('.taerin-stats-sheet');
  const dock = box('.taerin-world-dock');
  const chat = box('.taerin-world-chatbar');
  const stick = box('.taerin-world-stick');
  const btn = document.querySelector('[aria-label="방문자 통계 보기 (관리자)"]');
  const doc = document.documentElement;
  const bars = Array.from(document.querySelectorAll('.taerin-stats-chart li')).length;
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    statsButton: Boolean(btn),
    sheet,
    sheetScroll: (() => {
      const el = document.querySelector('.taerin-stats-sheet');
      return el ? { scrollH: el.scrollHeight, clientH: el.clientHeight } : null;
    })(),
    overlaps: {
      sheetDock: overlap(sheet, dock),
      sheetChat: overlap(sheet, chat),
      sheetStick: overlap(sheet, stick),
      chatDock: overlap(chat, dock),
      stickChat: overlap(stick, chat),
    },
    overflowX: doc.scrollWidth - doc.clientWidth,
    bars,
    text: document.querySelector('.taerin-stats-sheet')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
  };
}
"""


def run(browser, width, height, mobile, tag):
    result = {"size": f"{width}x{height}"}

    # 1) 관리자 — 단추가 보이고 창이 열린다
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=1,
        is_mobile=mobile,
        has_touch=mobile,
    )
    context.add_init_script(SEED_ADMIN)
    page = context.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    calls = []

    def handle_stats(route):
        calls.append({"url": route.request.url, "pass": route.request.headers.get("x-admin-pass")})
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps(STATS_BODY, ensure_ascii=False),
        )

    page.route("**/api/taerin/presence/stats**", handle_stats)
    # 실제 방문자 수를 부풀리지 않게 ping 은 가로채 '받았다'로만 답합니다(콘솔 오류도 남기지 않음).
    page.route(
        "**/api/taerin/presence/ping**",
        lambda route: route.fulfill(
            status=200, content_type="application/json", body='{"ok": true}'
        ),
    )

    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=30000)
    page.wait_for_timeout(2200)

    result["admin_button"] = page.evaluate(
        "() => Boolean(document.querySelector('[aria-label=\\'방문자 통계 보기 (관리자)\\']'))"
    )
    page.screenshot(path=f"{OUT}/{tag}-1-world.png")

    if result["admin_button"]:
        page.click('[aria-label="방문자 통계 보기 (관리자)"]')
        page.wait_for_selector(".taerin-stats-sheet", timeout=8000)
        page.wait_for_timeout(600)
        result["open"] = page.evaluate(MEASURE)
        result["calls"] = calls
        page.screenshot(path=f"{OUT}/{tag}-2-stats.png")
        page.locator(".taerin-stats-sheet").screenshot(path=f"{OUT}/{tag}-3-stats-sheet.png")

        page.click('[aria-label="통계 창 닫기"]')
        page.wait_for_timeout(400)
        result["closed"] = page.evaluate("() => !document.querySelector('.taerin-stats-sheet')")

    result["errors"] = [e for e in errors if "404" not in e][:10]
    context.close()

    # 2) 일반 방문자 — 단추가 없어야 한다
    context = browser.new_context(
        viewport={"width": width, "height": height},
        device_scale_factor=1,
        is_mobile=mobile,
        has_touch=mobile,
    )
    context.add_init_script(SEED_GUEST)
    page = context.new_page()
    page.route(
        "**/api/taerin/presence/**",
        lambda route: route.fulfill(
            status=200, content_type="application/json", body='{"ok": true}'
        ),
    )
    page.goto(BASE + "/#/", wait_until="networkidle")
    page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=30000)
    page.wait_for_timeout(1500)
    result["guest_button"] = page.evaluate(
        "() => Boolean(document.querySelector('[aria-label=\\'방문자 통계 보기 (관리자)\\']'))"
    )
    page.screenshot(path=f"{OUT}/{tag}-4-guest.png")
    context.close()
    return result


with sync_playwright() as p:
    browser = p.chromium.launch(
        args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
    )
    out = {
        "mobile": run(browser, 390, 844, True, "mobile"),
        "pc": run(browser, 1280, 800, False, "pc"),
    }
    browser.close()

print(json.dumps(out, ensure_ascii=False, indent=2))

"""🔧 v3.9.7 라이브 확인 — https://mbti.hancum.com/ 에 v3.9.7 이 실제로 떠 있는지.

    python3 scripts/live_check_v397.py [--base https://mbti.hancum.com/] [--out /workspace/downloads/taerin-v397-live]

무엇을 보나 (390×844 · 서버 API 는 가짜 route — 실제 계정을 건드리지 않습니다)
  ① 버전 배지가 v3.9.7
  ② 옷 6번 연속 전환 — 천 그림(map) 알파 살아 있음
  ③ 스튜디오 두 줄·탭 글자 잘림 0
  ④ 건물 안 의자 근처에서만 앉기 → 일어서기
  ⑤ 유적 [휘두르기] — 큰 호(120° 이상) + 궤적 표시 + 스파크
"""

from __future__ import annotations

import argparse
import json
import os
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown",
    "eyes": "sparkle", "mouth": "smile", "outfit": "tee", "outfitColor": "navy",
    "accessory": "none", "back": "none", "hand": "none", "background": "sky",
}
NICK = "검사"
KEY = "1111a"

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
            return ok({"nickname": NICK, "stars": 3, "attended_today": False, "buildings": {}, "inventory": []})
        if "/home" in path:
            return ok({"ok": True, "owner": NICK, "level": 1, "furniture": [], "guestbook": []})
        if "/avatar/load" in path:
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False})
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
    parser.add_argument("--out", default="/workspace/downloads/taerin-v397-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # --- ① 마을: 버전 배지 + 상시 앉기/눕기 없음
        print("... 라이브 · ① 마을 버전·앉기 버튼", flush=True)
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        page = context.new_page()
        errors: list[str] = []
        attach(page, errors, MockApi())
        seed(page)
        page.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
        page.wait_for_timeout(2000)
        page.screenshot(path=os.path.join(args.out, "live-397-01-world.png"))
        text = page.evaluate("() => document.body.innerText")
        # 마을에서는 버전 배지가 ☰ 메뉴 안에 있습니다(캐시 확인용 규칙 그대로).
        page.locator(".taerin-world-menu-toggle").click()
        page.wait_for_timeout(400)
        menu = page.locator(".taerin-world-menu").inner_text()
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        check(
            "라이브-버전 v3.9.7",
            "v3.9.7" in menu,
            [line for line in menu.splitlines() if "v3.9" in line][:2],
        )
        check("라이브-마을 앉기·눕기 버튼 없음", "앉기" not in text and "눕기" not in text, text[:100])
        look = (page.evaluate("() => window.__taerinVrm()") or {}).get("look") or {}
        check(
            "라이브-마을 옷 그림 살아 있음",
            float((look.get("mapAlpha") or {}).get("tops", 0)) > 0.5,
            look.get("mapAlpha"),
        )

        # --- ② 아바타 꾸미기: 옷 전환·2행
        print("... 라이브 · ② 옷 전환 · 스튜디오 두 줄", flush=True)
        page.goto(f"{args.base}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
        page.wait_for_timeout(800)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=15000)
        page.wait_for_timeout(1200)
        for index, outfit in enumerate(["sailor", "gym", "hoodie", "coat", "gym", "tee"]):
            page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click()
            page.wait_for_timeout(320)
            state = page.evaluate("() => window.__taerinGearPreview()")
            alpha = (look := (state.get("look") or {})).get("mapAlpha") or {}
            check(
                f"라이브-옷 {index + 1} {outfit}",
                float(alpha.get("tops", 0)) > 0.5 and float(alpha.get("bottoms", 0)) > 0.5 and not look.get("unknown"),
                alpha,
            )
        data = page.evaluate(
            """() => {
              const body = document.querySelector('.taerin-studio-body');
              const bodyRect = body.getBoundingClientRect();
              const rows = {};
              for (const card of document.querySelectorAll('.taerin-studio-grid .taerin-studio-card')) {
                const r = card.getBoundingClientRect();
                rows[Math.round(r.top)] = r;
              }
              const list = Object.values(rows).sort((a, b) => a.top - b.top);
              const tabs = Array.from(document.querySelectorAll('.taerin-studio-tab'));
              return {
                fully: list.filter((r) => r.top >= bodyRect.top - 1 && r.bottom <= bodyRect.bottom + 1).length,
                tabsClip: tabs.some((t) => t.scrollHeight > t.clientHeight + 1),
                scrollable: body.scrollHeight > body.clientHeight + 4,
              };
            }"""
        )
        page.screenshot(path=os.path.join(args.out, "live-397-02-studio.png"))
        check("라이브-스튜디오 두 줄", data["fully"] == 2, data)
        check("라이브-탭 글자 잘림 없음", not data["tabsClip"], data)
        check("라이브-손가락 스크롤", data["scrollable"], data)
        page.close()
        context.close()

        # --- ③ 건물 안 앉기 + ④ 유적 휘두르기
        print("... 라이브 · ③ 건물 안 앉기 · ④ 유적 휘두르기", flush=True)
        context2 = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        page = context2.new_page()
        errors2: list[str] = []
        attach(page, errors2, MockApi())
        seed(page)
        page.goto(f"{args.base}#/taerin", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
        page.wait_for_timeout(1400)
        page.evaluate("() => window.__taerinOpenInterior && window.__taerinOpenInterior('craft')")
        page.wait_for_selector(".taerin-interior-canvas", timeout=15000)
        page.wait_for_timeout(1200)
        check("라이브-건물 상시 앉기 버튼 없음", page.locator('[data-edit-id="interior-pose"]').count() == 0, None)
        check("라이브-건물 기본 앉기칩 없음", page.locator('[data-edit-id="seat-chip"]').count() == 0, None)
        page.evaluate("() => window.__taerinInterior && window.__taerinInterior.go(0, 1.8)")
        page.wait_for_timeout(1900)
        chip = page.locator('[data-edit-id="seat-chip"]')
        check("라이브-의자 근처 앉기칩", chip.count() == 1 and chip.get_attribute("data-seat-state") == "sit", chip.inner_text() if chip.count() else None)
        page.screenshot(path=os.path.join(args.out, "live-397-03-interior-seat.png"))
        if chip.count():
            chip.click()
            page.wait_for_timeout(800)
            standing = page.locator('[data-edit-id="seat-chip"]')
            check(
                "라이브-앉으면 일어서기",
                standing.count() == 1 and standing.get_attribute("data-seat-state") == "stand",
                standing.inner_text() if standing.count() else None,
            )
            page.screenshot(path=os.path.join(args.out, "live-397-04-interior-sitting.png"))

        page.goto(f"{args.base}#/taerin-field?zone=ruins", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-field-action", timeout=90000)
        page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm && window.__taerinField().vrm.ready", timeout=120000)
        page.wait_for_timeout(2000)
        page.evaluate("() => window.__taerinFieldResetArm && window.__taerinFieldResetArm()")
        page.click(".taerin-field-action", force=True)
        try:
            page.wait_for_selector("[data-slash]", timeout=3000)
            shown = True
        except Exception:  # noqa: BLE001
            shown = False
        page.wait_for_timeout(700)
        state = page.evaluate("() => window.__taerinField()")
        vrm = state.get("vrm") or {}
        peak = vrm.get("armPeak") or {}
        slash = vrm.get("slash") or {}
        wide = (peak.get("max", 0) - peak.get("min", 0)) if peak else 0
        page.screenshot(path=os.path.join(args.out, "live-397-05-field-swing.png"))
        check("라이브-큰 호(120° 이상)", wide >= 120, {"peak": peak, "wide": wide})
        check("라이브-칼 궤적 표시", shown and (slash.get("count", 0) > 0), {"shown": shown, "slash": slash})
        check("라이브-스파크", (state.get("fx") or {}).get("sparks", 0) > 0, (state.get("fx") or {}).get("sparks"))
        check("라이브-콘솔오류없음", not real_errors(errors2), real_errors(errors2)[:3])
        page.close()
        context2.close()
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v397-live.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 모두 통과' if not problems else '❌ 라이브 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

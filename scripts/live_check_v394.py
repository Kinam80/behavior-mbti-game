"""🕹️ v3.9.4 라이브 확인 — 배포된 `mbti.hancum.com` 이 이번 작업을 담고 있는지.

    python3 scripts/live_check_v394.py [--out /workspace/downloads/taerin-v394]

**읽기만 합니다** — 실서버에 아바타를 만들거나 저장하지 않습니다.

무엇을 보나
  1) 마을 `☰ ▾` 메뉴의 버전 배지가 `v3.9.4`
  2) 배포본 CSS 에 이번 모달 표준(`86dvh` · 관리실 제목 sticky · 닫기 히트 영역 `inset: -6px`)이 있다
  3) 라이브 조이스틱이 **데드존 9%** 로 동작한다(반경 8% 입력 → 0, 50% → 중간 세기)
  4) 라이브 상점 창이 390×844 에서 **86dvh 안**에 들어오고 닫기 단추가 화면 안(히트 40px 이상)
  5) 습격 타이머에 `NaN`·`undefined` 가 없다
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
VERSION = "v3.9.4"

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v394")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        assets: list[str] = []
        page.on(
            "response",
            lambda r: assets.append(r.url) if r.request.resource_type in ("script", "stylesheet") else None,
        )

        # 조이스틱은 아바타가 있을 때만 그려집니다 — 기기에만 이름을 심습니다(서버 저장 없음, qa=1 은 통계 제외).
        page.add_init_script(
            "(() => {"
            "localStorage.setItem('taerin:avatar:name', 'qa');"
            "localStorage.setItem('taerin:avatar:key', 'qa');"
            "localStorage.setItem('taerin:avatar:config', JSON.stringify({version:1, parts:{gender:'girl'}}));"
            "})()"
        )
        page.goto(f"{SITE}?qa=1#/taerin", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-world.is-ready .taerin-world-canvas", timeout=90000)
        page.wait_for_function("() => Boolean(window.__taerinTouch)", timeout=90000)
        page.wait_for_timeout(2500)

        # 1) 버전 배지
        try:
            page.evaluate(
                """() => {
                    const button = [...document.querySelectorAll('button')].find((el) =>
                      (el.textContent || '').includes('☰'));
                    button?.click();
                }"""
            )
            page.wait_for_timeout(900)
        except Exception:  # noqa: BLE001
            pass
        body = page.inner_text("body")
        check("라이브-버전배지", VERSION in body, VERSION if VERSION in body else "본문에 없음")
        page.screenshot(path=os.path.join(args.out, "live-v394-01-world.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(600)

        # 2) 배포본 CSS
        css_text = ""
        for url in [u for u in assets if u.endswith(".css")]:
            try:
                css_text += page.request.get(url).text()
            except Exception:  # noqa: BLE001
                pass
        check("라이브-CSS-86dvh", "86dvh" in css_text, None)
        check("라이브-CSS-관리실제목sticky", ".taerin-admin-head" in css_text, None)
        # 배포본은 압축(minify)되어 `inset:-6px` 처럼 띄어쓰기가 빠집니다.
        check("라이브-CSS-닫기히트영역", "inset:-6px" in css_text or "inset: -6px" in css_text, None)

        # 3) 조이스틱 데드존 — 실제 값으로
        stick = page.evaluate(
            """() => {
              const base = document.querySelector('.taerin-world-stick-base');
              const knob = document.querySelector('.taerin-world-stick-knob');
              if (!base) return null;
              const rect = base.getBoundingClientRect();
              const kw = knob ? knob.offsetWidth : 0;
              return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
                      width: rect.width, travel: Math.max(16, (rect.width - kw) / 2)};
            }"""
        )
        check("라이브-조이스틱찾음", bool(stick), stick)
        if stick:
            page.mouse.move(stick["x"], stick["y"])
            page.mouse.down()
            page.mouse.move(stick["x"], stick["y"] - stick["travel"] * 0.08, steps=3)
            page.wait_for_timeout(260)
            tremor = page.evaluate("() => window.__taerinTouch().magnitude")
            page.mouse.move(stick["x"], stick["y"] - stick["travel"] * 0.5, steps=4)
            page.wait_for_timeout(260)
            half = page.evaluate("() => window.__taerinTouch().magnitude")
            page.mouse.up()
            page.wait_for_timeout(80)
            released = page.evaluate("() => window.__taerinTouch().magnitude")
            check("라이브-데드존8%(입력0)", tremor == 0, tremor)
            check("라이브-반경50%(중간세기)", isinstance(half, (int, float)) and 0.1 < half < 0.75, half)
            check("라이브-손떼면0", released == 0, released)
            page.screenshot(path=os.path.join(args.out, "live-v394-02-stick.png"))

        # 4) 상점 창 — 390×844 에서 잘리지 않는지
        page.evaluate("() => window.__taerinOpenMarket('star')")
        page.wait_for_selector(".taerin-world-sheet.taerin-market", timeout=30000)
        page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(args.out, "live-v394-03-shop.png"))
        dialog = page.evaluate(
            """() => {
              const el = document.querySelector('.taerin-world-sheet.taerin-market');
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return {top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height)};
            }"""
        )
        close = page.evaluate(
            """() => {
              const el = document.querySelector('.taerin-world-sheet-head button');
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return {top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height)};
            }"""
        )
        check(
            "라이브-상점창86dvh안",
            bool(dialog) and dialog["top"] >= 0 and dialog["bottom"] <= 844 and dialog["h"] <= round(844 * 0.86) + 3,
            dialog,
        )
        check(
            "라이브-상점닫기화면안(히트40px)",
            bool(close) and close["top"] >= 0 and close["bottom"] <= 844 and close["w"] + 12 >= 40 and close["h"] + 12 >= 40,
            close,
        )
        page.mouse.click(4, 420)
        page.wait_for_timeout(500)
        closed = page.evaluate("() => Boolean(document.querySelector('.taerin-world-sheet.taerin-market'))")
        check("라이브-상점바깥눌러닫힘", not closed, closed)

        # 5) 습격 타이머 글자
        pill = page.evaluate(
            "() => { const el = document.querySelector('.taerin-world-defense'); return el ? el.textContent.trim() : null; }"
        )
        text = pill or ""
        check("라이브-습격타이머NaN없음", "NaN" not in text and "undefined" not in text, text)
        check("라이브-콘솔오류-0", len(errors) == 0, errors[:3])
        page.close()
        browser.close()

    with open(os.path.join(args.out, "live-v394.json"), "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

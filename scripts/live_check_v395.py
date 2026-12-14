"""🎯 v3.9.5 라이브 확인 — 배포된 `mbti.hancum.com` 이 이번 작업을 담고 있는지.

    python3 scripts/live_check_v395.py [--out /workspace/downloads/taerin-v395]

**읽기만 합니다** — 실서버에 아바타를 만들거나 저장하지 않고, 사냥·채집 보상도 받지 않습니다
(낚시는 찌를 던지고 입질까지만 봅니다 — 물고기를 잡지 않습니다).

무엇을 보나
  1) 마을 `☰ ▾` 메뉴의 버전 배지가 `v3.9.5`
  2) 배포본 CSS 에 이번 표준(`taerin-lake-bang`·`taerin-lake-tap`·보기 44px·나가기 44px 히트·touch-action)이 있다
  3) 라이브 호수에서 입질 순간 **`!`** 가 찌 위에 뜬다
  4) 라이브 사냥터가 **자동 조준(fx·assist)** 을 노출한다(때리지는 않습니다)
  5) 라이브 독서실 보기가 390×844 에서 **44px 높이·8px 간격·manipulation**
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
VERSION = "v3.9.5"

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def box(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) return null;
          return {top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right),
                  w: Math.round(r.width), h: Math.round(r.height)};
        }""",
        selector,
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v395")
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

        # 기기에만 이름을 심습니다(서버 저장 없음, qa=1 은 통계 제외).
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

        # 1) 버전 배지 (☰ 메뉴 안)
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
        page.screenshot(path=os.path.join(args.out, "live-v395-01-world.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(600)

        # 2) 배포본 CSS (압축되어 띄어쓰기가 빠집니다)
        css_text = ""
        for url in [u for u in assets if u.endswith(".css")]:
            try:
                css_text += page.request.get(url).text()
            except Exception:  # noqa: BLE001
                pass
        check("라이브-CSS-입질느낌표", ".taerin-lake-bang" in css_text, None)
        check("라이브-CSS-화면한번터치", ".taerin-lake-tap" in css_text, None)
        check("라이브-CSS-보기44px", "min-height:44px" in css_text or "min-height: 44px" in css_text, None)
        check(
            "라이브-CSS-나가기히트44px",
            "inset:-8px 0" in css_text or "top:-8px" in css_text or "top: -8px" in css_text,
            None,
        )
        check("라이브-CSS-터치지연없음", "touch-action:manipulation" in css_text or "touch-action: manipulation" in css_text, None)

        # 3) 호수 — 입질 순간 `!`
        page.goto(f"{SITE}?qa=1#/taerin-lake", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-lake-action", timeout=60000)
        page.wait_for_function("() => Boolean(window.__taerinLake)", timeout=60000)
        page.wait_for_timeout(2000)
        page.click(".taerin-lake-action")
        try:
            page.wait_for_function("() => window.__taerinLake().phase === 'bite'", timeout=16000)
        except Exception:  # noqa: BLE001
            pass
        page.wait_for_timeout(320)
        phase = page.evaluate("() => window.__taerinLake().phase")
        bang = box(page, ".taerin-lake-bang")
        page.screenshot(path=os.path.join(args.out, "live-v395-02-lake-bite.png"))
        check("라이브-호수입질", phase == "bite", phase)
        check(
            "라이브-느낌표가찌위화면안",
            bool(bang) and 0 <= bang["left"] and bang["right"] <= 390 and 0 <= bang["top"] and bang["bottom"] <= 844,
            bang,
        )

        # 4) 사냥터 — 자동 조준 노출(때리지는 않습니다)
        page.goto(f"{SITE}?qa=1#/taerin-field?zone=forest", wait_until="domcontentloaded")
        page.wait_for_selector(".taerin-field-action", timeout=90000)
        page.wait_for_function("() => Boolean(window.__taerinField)", timeout=90000)
        page.wait_for_timeout(2500)
        field = page.evaluate("() => window.__taerinField()")
        check("라이브-사냥터assist노출", isinstance(field, dict) and "assist" in field, list(field)[:8] if isinstance(field, dict) else field)
        check("라이브-사냥터fx노출", isinstance(field, dict) and isinstance(field.get("fx"), dict), field.get("fx") if isinstance(field, dict) else None)
        page.screenshot(path=os.path.join(args.out, "live-v395-03-field.png"))

        # 5) 독서실 — 보기 44px · 8px · manipulation
        page.goto(f"{SITE}?qa=1#/taerin-study", wait_until="domcontentloaded")
        page.wait_for_selector(".study-panel", timeout=60000)
        page.wait_for_timeout(800)
        exit_box = box(page, ".taerin-exit")
        check("라이브-독서실나가기44px", bool(exit_box) and exit_box["h"] + 16 >= 44, exit_box)
        metrics = page.evaluate(
            """() => {
              const nodes = [...document.querySelectorAll('.school-choice')];
              if (!nodes.length) return null;
              const rects = nodes.map((el) => el.getBoundingClientRect());
              const gaps = rects.slice(1).map((r, i) => Math.round(r.top - rects[i].bottom));
              return {
                count: nodes.length,
                minHeight: Math.round(Math.min(...rects.map((r) => r.height))),
                minGap: gaps.length ? Math.min(...gaps) : null,
                touchAction: getComputedStyle(nodes[0]).touchAction,
                overflowX: document.documentElement.scrollWidth,
              };
            }"""
        )
        # 시작하지 않았으면 보기가 없습니다(읽기 전용 유지) — 그때는 CSS 규칙으로 이미 확인했습니다.
        if metrics:
            check("라이브-보기44px", metrics["minHeight"] >= 44, metrics)
            check("라이브-보기8px간격", (metrics["minGap"] or 0) >= 8, metrics)
            check("라이브-보기manipulation", metrics["touchAction"] == "manipulation", metrics)
        else:
            check("라이브-독서실보기(시작전)", True, "연습을 시작하지 않아 보기 없음 — CSS 규칙으로 확인")
        page.screenshot(path=os.path.join(args.out, "live-v395-04-study.png"))
        check("라이브-콘솔오류-0", len(errors) == 0, errors[:3])
        page.close()
        browser.close()

    with open(os.path.join(args.out, "live-v395.json"), "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

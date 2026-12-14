"""⚔️ v3.9.3 라이브 확인 — 배포된 `mbti.hancum.com` 이 이번 작업을 담고 있는지.

    python3 scripts/live_check_v393.py [--out /workspace/downloads/taerin-v393]

**읽기만 합니다** — 실서버에 아바타를 만들거나 집을 저장하지 않습니다(저장·초기화 요청 없음).

무엇을 보나
  1) 화면 버전 배지가 `v3.9.3` (마을 `☰ ▾` 메뉴)
  2) 배포본 CSS 에 `.taerin-home-float`(든 가구 1줄 바) · `.taerin-home-3d-press`(꾹 누르기 원)·
     `.taerin-home-3d-stage`(패널을 캔버스 아래로) 규칙이 있다 — 새 배포가 올라갔다는 증거
  3) 배포본 JS 에 새 문구(`0.18m`·`꾹 누르면`)가 있다
  4) 서버 `GET /api/taerin/craft/master` 가 게임 콘솔·별빛 소파를 그대로 준다(아이콘 표와 같은 id)
"""

from __future__ import annotations

import argparse
import json
import os

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
SITE = "https://mbti.hancum.com/"
API = "https://api.hancum.com"
VERSION = "v3.9.3"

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
    parser.add_argument("--out", default="/workspace/downloads/taerin-v393")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        assets: list[str] = []
        page.on("response", lambda r: assets.append(r.url) if r.request.resource_type in ("script", "stylesheet") else None)

        page.goto(f"{SITE}?qa=1#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(6000)

        # 1) 마을 ☰ 메뉴 안의 버전 배지
        try:
            page.evaluate(
                """() => {
                    const button = [...document.querySelectorAll('button')].find((el) =>
                      (el.textContent || '').includes('☰'));
                    button?.click();
                }"""
            )
            page.wait_for_timeout(800)
        except Exception:  # noqa: BLE001 - 이미 열려 있으면 본문에서 찾습니다
            pass
        body = page.inner_text("body")
        check("라이브-버전배지", VERSION in body, VERSION if VERSION in body else "본문에 없음")
        page.screenshot(path=os.path.join(args.out, "393-50-live-world-390.png"))

        # 2) 배포본 CSS — 새 규칙이 올라갔는지
        css_urls = [url for url in assets if url.endswith(".css")]
        css_text = ""
        for url in css_urls:
            try:
                css_text += page.request.get(url).text()
            except Exception:  # noqa: BLE001
                pass
        check("라이브-CSS-든가구1줄바", ".taerin-home-float" in css_text, [url.split("/")[-1] for url in css_urls])
        check("라이브-CSS-꾹누르기원", ".taerin-home-3d-press" in css_text, None)
        check("라이브-CSS-패널캔버스아래", ".taerin-home-3d-stage" in css_text, None)

        # 3) 배포본 JS — 새 문구
        js_urls = [url for url in assets if url.endswith(".js")]
        js_text = ""
        for url in js_urls:
            try:
                js_text += page.request.get(url).text()
            except Exception:  # noqa: BLE001
                pass
        check("라이브-JS-들린높이0.18", "0.18" in js_text, [url.split("/")[-1] for url in js_urls[:3]])
        check("라이브-JS-꾹누르면들려요", "꾹 누르면 들려요" in js_text, None)
        check("라이브-콘솔오류-0", len(errors) == 0, errors[:3])
        page.close()

        # 4) 서버 — 아이콘 표와 같은 가구 id 가 라이브에 있다
        page = browser.new_page(viewport={"width": 390, "height": 844})
        try:
            response = page.request.get(f"{API}/api/taerin/craft/master")
            master = response.json()
            text = json.dumps(master, ensure_ascii=False)
            check("서버-가구id-게임콘솔", "craft-console" in text, response.status)
            check("서버-가구id-별빛소파", "craft-sofa-star" in text, None)
        except Exception as caught:  # noqa: BLE001
            check("서버-가구id-게임콘솔", False, str(caught)[:200])
            check("서버-가구id-별빛소파", False, None)
        page.close()
        browser.close()

    with open(os.path.join(args.out, "live-v393.json"), "w", encoding="utf-8") as handle:
        json.dump({"problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 확인 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

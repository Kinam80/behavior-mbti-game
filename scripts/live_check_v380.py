"""🎨 v3.8.0 라이브 확인 — 배포된 `mbti.hancum.com` + `api.hancum.com`.

python3 scripts/live_check_v380.py [스크린샷경로]

확인
  1) `편집자` / `1234` 로 아바타 화면에서 불러오면 편집자로 들어온다(서버 is_editor)
  2) 마을에 `🎨 편집` 이 뜨고, 편집 바에서 요소를 골라 옮길 수 있다
  3) VRM 아바타가 로드되고 팔을 내리고 서 있다(T포즈 아님)
  4) 버전 배지 v3.8.0
  5) `태린` 계정에는 🎨 편집 이 없다 · 콘솔 오류 0

읽기·편집만 합니다(집 저장·별 소비 없음). 편집자 아바타는 서버에 기본 모습으로 저장될 수 있습니다.
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = "https://mbti.hancum.com/"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/taerin-v380-live"
os.makedirs(OUT, exist_ok=True)
LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

problems: list[str] = []
report: dict = {}


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    if not ok:
        problems.append(name)
        print(f"  ✗ {name}: {str(detail)[:300]}", flush=True)
    else:
        print(f"  ✓ {name}", flush=True)
    return ok


def main() -> int:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # ---------------------------------------------------------------- 편집자
        print("... 편집자 라이브", flush=True)
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_timeout(3000)
        page.click(".taerin-av-account-toggle")
        page.wait_for_timeout(400)
        page.fill(".taerin-av-account-fields input[type=text]", "편집자")
        page.fill(".taerin-av-account-fields input[type=password]", "1234")
        page.click("text=📥 불러오기")
        page.wait_for_timeout(3500)
        status = page.inner_text(".taerin-av-status") if page.locator(".taerin-av-status").count() else ""
        report["status"] = status
        check("편집자-로그인", "편집자" in status, status)
        session = page.evaluate("() => localStorage.getItem('taerin:editor:session')")
        check("편집자-세션", session == "1", session)
        page.screenshot(path=os.path.join(OUT, "live-avatar-390.png"))

        # 마을로
        page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(5000)
        toggle = page.locator(".taerin-editor-toggle").count()
        check("마을-편집토글", toggle == 1, {"count": toggle})
        try:
            page.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().loaded", timeout=45000)
            page.wait_for_timeout(800)
            vrm = page.evaluate("() => ({ state: window.__taerinVrm(), arms: window.__taerinVrmArms() })")
            report["vrm"] = vrm
            arms = vrm.get("arms") or {}
            down = all(float((arms.get(side) or {}).get("y", 1)) < -0.85 for side in ("left", "right"))
            check("라이브-VRM-팔내림", down, arms)
        except Exception as exc:  # noqa: BLE001 - VRM 로드 실패
            check("라이브-VRM-팔내림", False, str(exc)[:200])
        page.screenshot(path=os.path.join(OUT, "live-world-390.png"))

        # 편집기 열고 요소 고르기
        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(400)
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        page.click('[data-edit-id="world-friends"]')
        page.wait_for_timeout(300)
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        hint = page.inner_text(".taerin-editor-hint")
        check("라이브-2D선택", "친구" in hint, hint)
        for _ in range(3):
            page.click('.taerin-editor-arrows button[aria-label="왼쪽"]')
        page.wait_for_timeout(300)
        translate = page.evaluate(
            "() => getComputedStyle(document.querySelector('[data-edit-id=\"world-friends\"]')).translate"
        )
        check("라이브-2D이동", translate not in ("none", "0px"), translate)
        page.click("text=📄 JSON 보기")
        page.wait_for_timeout(400)
        code = page.input_value(".taerin-editor-code textarea")
        try:
            payload = json.loads(code)
        except json.JSONDecodeError:
            payload = {}
        check("라이브-내보내기", "world-friends" in (payload.get("ui") or {}), list((payload.get("ui") or {}).keys()))
        page.screenshot(path=os.path.join(OUT, "live-editor-390.png"))
        page.click(".taerin-editor-code header button")

        # 버전 배지
        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(300)
        page.click(".taerin-world-menu-toggle")
        page.wait_for_timeout(500)
        menu = page.inner_text("#taerin-world-menu")
        check("라이브-버전v3.8.0", "v3.8.0" in menu, menu[:120])
        page.keyboard.press("Escape")
        # 새 계정(`편집자`)은 별·하트·편지 기록이 아직 없어 각 API 가 404 를 돌려줍니다(화면은 0 으로 표시).
        # 그것 말고 다른 오류가 없어야 합니다.
        real_errors = [
            e for e in errors if "favicon" not in e and "status of 404" not in e
        ]
        report["api_404"] = len([e for e in errors if "status of 404" in e])
        check("라이브-콘솔오류없음", len(real_errors) == 0, real_errors[:4])
        context.close()

        # ---------------------------------------------------------------- 태린(일반)
        print("... 태린 계정", flush=True)
        context = browser.new_context(viewport={"width": 390, "height": 844})
        page = context.new_page()
        page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        page.click(".taerin-av-account-toggle")
        page.wait_for_timeout(300)
        page.fill(".taerin-av-account-fields input[type=text]", "태린")
        page.fill(".taerin-av-account-fields input[type=password]", "123")
        page.click("text=📥 불러오기")
        page.wait_for_timeout(3000)
        page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(4500)
        toggles = page.locator(".taerin-editor-toggle").count()
        check("태린-편집토글없음", toggles == 0, {"count": toggles})
        page.screenshot(path=os.path.join(OUT, "live-world-taerin-390.png"))
        context.close()

        browser.close()

    with open(os.path.join(OUT, "report.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'실패 ' + str(len(problems)) + '건: ' + ', '.join(problems) if problems else '모두 통과'}", flush=True)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())

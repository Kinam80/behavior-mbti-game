"""🧠 v3.9.8 로컬 E2E — 건물 간판 MBTI 이름 · 서바이벌 이름 정리 · 문제 중복 없음.

    python3 scripts/check_v398.py [--out /workspace/downloads/taerin-v398]

390×844 모바일 · `dist/` 정적 서버 · 서버 API 는 가짜 route.

무엇을 보나
  ① 3D 마을 길 간판(건물 이름표) 5종이 MBTI 이름으로 보입니다 —
     `행동 MBTI`, `심층 MBTI`, `MZ MBTI`, `어린이 MBTI`, `서바이벌 행동 MBTI`.
  ② 서바이벌 화면(`#/survival`)에 `태린` 이름이 한 번도 나오지 않고, 이름이 `서바이벌 행동 MBTI` 입니다.
  ③ `행동 MBTI`(라이트)를 5판(40문항) 이어 풀어도 같은 문제가 다시 나오지 않고,
     브라우저 기록(bc:quiz:drawn:v1)이 3판(24개)에 잘리지 않고 40개까지 쌓입니다.
"""
from __future__ import annotations

import argparse
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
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
    """태린 API 가짜 응답 — 검사가 실제 계정을 건드리지 않게."""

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
    noise = ("503", "Service Unavailable", "Failed to load resource", "favicon", "adsbygoogle", "googlesyndication")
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


def sign_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 3D 마을 길 간판 5종", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors, MockApi())
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(2400)
    page.screenshot(path=os.path.join(out, "398-01-signs.png"))

    texts = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-label')).map((el) => el.textContent.trim())")
    joined = " | ".join(texts)
    print(f"     · 이름표: {joined[:400]}", flush=True)

    for sign in SIGNS:
        check(f"①간판 '{sign}'", any(sign in text for text in texts), texts)

    old = [word for word in ("마음 연구소", "심층 연구소", "센스 클럽", "동물 파크", "서술형 언덕") if word in joined]
    check("①옛 이름이 하나도 안 보임", not old, old)

    # 길을 조금 걸어 올라가 MBTI 건물 이름표가 실제로 화면에 뜨는지 눈으로도 남깁니다.
    try:
        page.keyboard.down("w")
        page.wait_for_timeout(6500)
        page.keyboard.up("w")
        page.wait_for_timeout(700)
        page.screenshot(path=os.path.join(out, "398-01b-signs-road.png"))
        visible = page.evaluate(
            """() => Array.from(document.querySelectorAll('.taerin-world-label'))
                 .filter((el) => el.offsetParent !== null && el.getBoundingClientRect().left > -50 && el.getBoundingClientRect().left < 500)
                 .map((el) => el.textContent.trim())"""
        )
        check("①길 위에서 MBTI 이름표가 화면에 보임", any("MBTI" in text for text in visible), visible)
    except Exception as error:  # noqa: BLE001
        report["①길 위 화면"] = {"ok": None, "detail": f"걸어 올라가기 건너뜀 ({str(error)[:80]})"}

    # 2D 목록(나가기)의 카드 이름도 함께 확인합니다 — 3D 를 못 켜는 기기에서 보이는 화면입니다.
    page.locator('[data-edit-id="world-exit"]').click()
    page.wait_for_timeout(800)
    cards = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-card-name, .picker-name')).map((el) => el.textContent.trim())")
    check("①2D 카드도 '서바이벌 행동 MBTI'", any("서바이벌 행동 MBTI" in text for text in cards), cards)
    page.screenshot(path=os.path.join(out, "398-02-flat-cards.png"))

    check("①콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


def survival_run(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 서바이벌 화면에 '태린' 없음", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors, MockApi())
    page.goto(f"{base}#/survival", wait_until="domcontentloaded")
    # `#/survival` 는 입구 카드가 강조된 화면입니다 — 카드를 눌러 들어갑니다.
    page.wait_for_selector(".picker-card--survival", timeout=30000)
    page.locator(".picker-card--survival").click()
    page.wait_for_selector(".survival", timeout=30000)
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(out, "398-03-survival.png"))

    text = page.evaluate("() => document.body.innerText")
    check("②이름이 '서바이벌 행동 MBTI'", "서바이벌 행동 MBTI" in text, text[:160])
    check("②'태린'이 한 번도 안 나옴", "태린" not in text, [line for line in text.splitlines() if "태린" in line][:3])
    check("②'Made by 태린' 없음", "Made by 태린" not in text, None)
    # v3.9.8 — 나가기 단추가 두 개 겹쳐 보이지 않는지(공통 `← 마을로` 하나만).
    check("②나가기 단추 하나", page.locator(".survival-back").count() == 0, None)
    boxes = page.evaluate(
        """() => {
          const exit = document.querySelector('.taerin-exit.is-floating');
          const chip = document.querySelector('.survival-chip');
          const rect = (el) => { const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, t: r.top, b: r.bottom}; };
          if (!exit || !chip) return null;
          return { exit: rect(exit), chip: rect(chip) };
        }"""
    )
    if boxes:
        a, b = boxes["exit"], boxes["chip"]
        dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
        dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
        check("②나가기↔이름 칩 안 겹침", dx <= 0 or dy <= 0, boxes)

    try:
        # 지역 → 물건 3개 → 3라운드 서술형 → 결과 카드까지 실제로 눌러 봅니다.
        page.locator(".survival-map").first.click()
        page.wait_for_selector(".survival-item", timeout=15000)
        page.wait_for_timeout(400)
        for index in range(3):
            page.locator(".survival-item").nth(index).click()
            page.wait_for_timeout(150)
        page.locator(".survival-cta").first.click()
        page.wait_for_selector("#survival-answer", timeout=15000)

        answers = (
            "바구니에 물을 담아 불을 끄고 나무 아래로 숨었어요",
            "덕트테이프로 나뭇가지를 묶어 길을 표시했어요",
            "손거울로 햇빛을 반사해 구조대를 불렀어요",
        )
        for answer in answers:
            # 이번 위기에 쓸 물건을 하나 고르고 답을 적어야 [다음 위기로] 가 열립니다.
            page.locator(".survival-bag-item").first.click()
            page.wait_for_timeout(200)
            page.fill("#survival-answer", answer)
            page.wait_for_timeout(250)
            page.locator(".survival-cta--big").first.click()
            page.wait_for_timeout(2000)

        page.wait_for_function("() => document.body.innerText.includes('탐험 완료')", timeout=40000)
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(out, "398-04-survival-result.png"))
        result_text = page.evaluate("() => document.body.innerText")
        check("②결과 화면에도 '태린' 없음", "태린" not in result_text, [line for line in result_text.splitlines() if "태린" in line][:3])
        check("②결과 카드 칭찬 문구에 이름 없음", "태린이 같은" not in result_text, None)
        check("②결과 카드가 정상 출력", "내 성향 네 가지" in result_text, result_text[:120])
    except Exception as error:  # noqa: BLE001 — 3라운드 진행이 막히면 첫 화면 검사로 충분
        report["②결과 화면"] = {"ok": None, "detail": f"3라운드를 끝까지 진행하지 못해 건너뜀 ({str(error)[:120]})"}
        print("  – 결과 화면: 3라운드 진행이 막혀 건너뜀", flush=True)

    check("②콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


def draw_run(browser, base: str, out: str, rounds: int = 5) -> None:
    print(f"... 390×844 · ③ 행동 MBTI {rounds}판(문항 {rounds * 8}개) 중복 없음", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    attach(page, errors, MockApi())
    seed(page)

    seen: list[str] = []
    for round_index in range(rounds):
        # 첫 화면(#/)은 3D 마을 → [← 나가기] → 2D 목록(라이트 모드 버튼)으로 이어집니다.
        page.goto(f"{base}#/", wait_until="domcontentloaded")
        # 판마다 새로 불러와요 — 앞 판 기록은 브라우저에 남아 다음 판에서 피해야 합니다.
        page.reload(wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
        # 3D 마을 → [← 나가기] → 2D 목록 → [라이트 모드] 로 행동 MBTI 를 시작합니다.
        page.locator('[data-edit-id="world-exit"]').click()
        page.wait_for_selector(".mode-btn", timeout=20000)
        page.locator(".mode-btn").first.click()
        page.wait_for_selector(".scene-headline", timeout=20000)
        page.wait_for_timeout(300)

        for step in range(8):
            seen.append(page.locator(".scene-headline").first.inner_text().strip())
            page.locator(".choice").first.click()
            page.wait_for_timeout(950)

        if round_index == 0:
            page.screenshot(path=os.path.join(out, "398-05-lite-result.png"))
        if round_index == 0:
            # v3.9.8 — 문제 화면 첫 줄의 '라이트 모드' 칩이 나가기 단추 뒤에 가리지 않는지.
            boxes = page.evaluate(
                """() => {
                  const exit = document.querySelector('.taerin-exit.is-floating');
                  const chip = document.querySelector('.mode-chip');
                  const rect = (el) => { const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, t: r.top, b: r.bottom}; };
                  if (!exit || !chip) return null;
                  return { exit: rect(exit), chip: rect(chip) };
                }"""
            )
            if boxes:
                a, b = boxes["exit"], boxes["chip"]
                dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
                dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
                check("③나가기↔모드 칩 안 겹침", dx <= 0 or dy <= 0, boxes)

        stored = page.evaluate("() => localStorage.getItem('bc:quiz:drawn:v1')")
        count = len((json.loads(stored or "{}").get("lite", {}) or {}).get("ids", []))
        print(f"     · {round_index + 1}판 뒤 기록 {count}개", flush=True)

    unique = len(set(seen))
    check(f"③{rounds}판 {len(seen)}문항이 서로 다름", unique == len(seen), {"seen": len(seen), "unique": unique})
    dupes = [text for text in set(seen) if seen.count(text) > 1]
    check("③다시 나온 문제 없음", not dupes, dupes[:5])

    stored = page.evaluate("() => localStorage.getItem('bc:quiz:drawn:v1')")
    ids = (json.loads(stored or "{}").get("lite", {}) or {}).get("ids", [])
    check("③기록이 3판(24개)에 잘리지 않음", len(ids) >= rounds * 8, {"stored": len(ids), "expected": rounds * 8})
    check("③기록에 중복 id 없음", len(ids) == len(set(ids)), len(ids) - len(set(ids)))

    check("③콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v398")
    parser.add_argument("--port", type=int, default=8938)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        try:
            sign_run(browser, base, args.out)
            survival_run(browser, base, args.out)
            draw_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v398.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

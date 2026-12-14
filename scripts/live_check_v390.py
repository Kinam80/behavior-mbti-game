"""⚡ v3.9.0 라이브 검사 — 폰 390×844 에서 3D·통신 최적화와 VRM 제보 3건·방향 결함을 확인합니다.

python3 scripts/live_check_v390.py [출력폴더]   (로컬 미리보기: V390_BASE=http://127.0.0.1:8321/)

무엇을 보나 (실서버에 아바타를 만들거나 바꾸지 않습니다 — 브라우저 저장소만 채웁니다)
  1) 배포 버전이 `v3.9.0` (번들 문자열 + 화면 배지)
  2) 폰(dpr 3)인데 pixelRatio 가 1.5 이하 — 픽셀 4배 부담 제거
  3) VRM 발이 바닥에: `foot.minY ≈ groundY + 0.004` (돌길·잔디 모두)
  4) VRM 이 걷는 방향을 본다: `facing.dot == 1` (서 있을 때·걸을 때)
  5) 칼이 정방향: `weaponAim.y > 0.9`, 앞쪽 부호
  6) 모달을 열면 `overlayOpen: true` (3D 15fps 절전)
  7) 탭이 가려지면 폴링을 쉰다 — `skippedHidden` 증가·`requests` 그대로
  8) 429 를 받으면 그 폴링의 간격이 늘고(백오프) 안내 토스트가 뜨며 화면은 멈추지 않는다
  9) 내 집·낚시터·아바타 미리보기까지 콘솔 오류 0, 미리보기는 정면(`facing.z > 0`)
 10) 스크린샷 — 뒤(서 있음)·걷는 중·카메라 쪽으로 걸어오기·미리보기·모달
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.request

from playwright.sync_api import sync_playwright

BASE = os.environ.get("V390_BASE", "https://mbti.hancum.com/")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/taerin-v390"
os.makedirs(OUT, exist_ok=True)
LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
PHONE_UA = (
    "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
)

PARTS = {
    "gender": "boy",
    "skin": "peach",
    "hair": "short",
    "hairColor": "black",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "hoodie",
    "outfitColor": "white",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> None:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(("  ✓ " if ok else "  ✗ ") + name + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)


def seed(page) -> None:
    parts = json.dumps(json.dumps({"version": 1, "parts": PARTS}))
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {parts});"
        "localStorage.setItem('taerin:avatar:name', '검증390');"
        "localStorage.setItem('taerin:avatar:key', 'v390');"
        "localStorage.setItem('taerin:avatar:vrm', '1');"
        "localStorage.setItem('taerin:defense:gear', JSON.stringify("
        "{weapon: 'weapon-thunder-blade', armor: null, bonus: {atk: 5, guard: 2, dark: 0, contribution: 0}}));"
        "})()"
    )


def deployed_version() -> str:
    """배포된 JS 번들에 박힌 버전 문자열."""
    try:
        html = urllib.request.urlopen(BASE, timeout=30).read().decode("utf-8", "ignore")
        assets = re.findall(r'(?:src|href)="([^"]+\.js)"', html)
        for asset in assets[:8]:
            url = asset if asset.startswith("http") else BASE.rstrip("/") + "/" + asset.lstrip("./")
            try:
                text = urllib.request.urlopen(url, timeout=90).read().decode("utf-8", "ignore")
            except Exception:
                continue
            # 버전 설명문(NOTE)에는 옛 버전이 많이 들어 있으므로, 지금 버전 상수를 먼저 찾습니다.
            if "v3.9.0" in text:
                return "v3.9.0"
            found = re.findall(r"v3\.\d+\.\d+", text)
            if found:
                return max(set(found), key=found.count)
    except Exception as error:  # noqa: BLE001
        return f"error: {error}"
    return "unknown"


def wait_vrm(page, timeout_ms: int = 90000) -> dict | None:
    try:
        page.wait_for_function(
            "() => window.__taerinVrm && window.__taerinVrm().foot && window.__taerinVrm().foot.ready",
            timeout=timeout_ms,
        )
    except Exception:
        return None
    page.wait_for_timeout(800)
    return page.evaluate("() => window.__taerinVrm()")


def perf(page) -> dict | None:
    return page.evaluate("() => (window.__taerinPerf ? window.__taerinPerf() : null)")


def total_requests(state: dict | None) -> int:
    if not state:
        return -1
    return sum(int(entry.get("requests", 0)) for entry in state.get("polls", []))


def total_skipped(state: dict | None) -> int:
    if not state:
        return -1
    return sum(int(entry.get("skippedHidden", 0)) for entry in state.get("polls", []))


def phone_world(browser) -> None:
    print("... 폰 390×844 · 마을", flush=True)
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=3, user_agent=PHONE_UA, is_mobile=True, has_touch=True
    )
    page = context.new_page()
    errors: list[str] = []
    # 네트워크 404(서버에 없는 선택 API·정적 파일)는 앱 오류가 아니므로 따로 셉니다.
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not m.text.startswith("Failed to load resource") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)
    page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
    vrm = wait_vrm(page)
    check("폰-VRM도착", vrm is not None, vrm)
    state = perf(page)
    check("폰-perf노출", state is not None, state)
    if state:
        check("폰-pixelRatio상한1.5", float(state.get("pixelRatio", 9)) <= 1.5 + 1e-6, state)
        check("폰-모바일판정", bool(state.get("mobile")), state)
        check("폰-fps수집", float(state.get("fps", 0)) > 0, state)
    page.screenshot(path=os.path.join(OUT, "390-01-world-back.png"))

    # ① 발이 바닥에 · ④ 걷는 방향 · ⑤ 칼 방향
    if vrm:
        foot = vrm.get("foot") or {}
        facing = vrm.get("facing") or {}
        aim = vrm.get("weaponAim") or {}
        check(
            "VRM-발이바닥위",
            abs(float(foot.get("minY", -9)) - (float(foot.get("groundY", 0)) + 0.004)) <= 0.02,
            foot,
        )
        check("VRM-서있을때정면", float(facing.get("dot", -1)) >= 0.99, facing)
        check("VRM-칼이위로", float(aim.get("y", 0)) > 0.9, aim)
        check("VRM-칼이앞으로", float(aim.get("z", 1)) <= 0.0, aim)

    # ② 조이스틱으로 앞으로 걷기 — 걷는 동안에도 정면
    page.mouse.move(58, 713)
    page.mouse.down()
    for y in range(713, 655, -6):
        page.mouse.move(58, y)
        page.wait_for_timeout(16)
    page.wait_for_timeout(900)
    walking = page.evaluate("() => window.__taerinVrm()")
    page.screenshot(path=os.path.join(OUT, "390-02-world-walk.png"))
    page.mouse.up()
    page.wait_for_timeout(400)
    walk_facing = (walking or {}).get("facing") or {}
    check("VRM-걸을때정면", float(walk_facing.get("dot", -1)) >= 0.99, walking)

    # 카메라 쪽으로 걸어오게 (조이스틱 아래로) — 얼굴·칼을 눈으로 확인
    page.mouse.move(58, 713)
    page.mouse.down()
    for y in range(713, 775, 5):
        page.mouse.move(58, y)
        page.wait_for_timeout(16)
    page.wait_for_timeout(600)
    toward = page.evaluate("() => window.__taerinVrm()")
    page.screenshot(path=os.path.join(OUT, "390-03-world-toward-camera.png"))
    page.mouse.up()
    toward_facing = (toward or {}).get("facing") or {}
    check("VRM-카메라쪽으로걸을때정면", float(toward_facing.get("dot", -1)) >= 0.99, toward)

    # ③ 모달을 열면 3D 15fps 절전
    page.click(".taerin-world-menu-toggle")
    page.wait_for_timeout(700)
    modal = perf(page)
    page.screenshot(path=os.path.join(OUT, "390-04-modal.png"))
    check("모달-overlayOpen", bool(modal and modal.get("overlayOpen")), modal)
    badge = page.evaluate("() => { const el = document.querySelector('.taerin-world-menu'); return el ? el.textContent : ''; }")
    check("화면배지-v3.9.0", "v3.9.0" in (badge or ""), (badge or "")[:160])
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)
    closed = perf(page)
    check("모달-닫으면복귀", bool(closed and closed.get("overlayOpen") is False), closed)

    # ④ 탭이 가려지면 폴링을 쉰다
    before = perf(page)
    page.evaluate(
        """() => {
            Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
            Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
            document.dispatchEvent(new Event('visibilitychange'));
        }"""
    )
    page.wait_for_timeout(3600)
    hidden_state = perf(page)
    page.evaluate(
        """() => {
            delete document.hidden;
            delete document.visibilityState;
            document.dispatchEvent(new Event('visibilitychange'));
        }"""
    )
    page.wait_for_timeout(1400)
    resumed = perf(page)
    check(
        "가려짐-요청멈춤",
        total_requests(hidden_state) <= total_requests(before) + 0
        or total_requests(hidden_state) - total_requests(before) <= 1,
        {"before": total_requests(before), "hidden": total_requests(hidden_state)},
    )
    check(
        "가려짐-건너뜀기록",
        total_skipped(hidden_state) > total_skipped(before),
        {"before": total_skipped(before), "hidden": total_skipped(hidden_state)},
    )
    check("돌아옴-다시받음", total_requests(resumed) > total_requests(hidden_state), {"hidden": total_requests(hidden_state), "resumed": total_requests(resumed)})

    # ⑤ 429 — 서버를 두드리지 않고, 페이지 안에서 응답만 429 로 바꿔 봅니다
    page.evaluate(
        """() => {
            window.__v390Toasts = [];
            const observer = new MutationObserver(() => {
                const node = document.querySelector('.taerin-world-toast');
                if (node && node.textContent) window.__v390Toasts.push(node.textContent);
            });
            observer.observe(document.body, { subtree: true, childList: true, characterData: true });
            const original = window.fetch;
            window.__v390Fetch = original;
            let once = false;
            window.fetch = (input, init) => {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                if (!once && url.includes('/api/taerin/world-chat')) {
                    once = true;
                    return Promise.resolve(new Response(
                        JSON.stringify({ detail: '요청이 너무 많아요 (v3.9.0 검사)' }),
                        { status: 429, headers: { 'Content-Type': 'application/json' } },
                    ));
                }
                return original(input, init);
            };
        }"""
    )
    page.wait_for_timeout(4200)
    limited_state = perf(page)
    toasts = page.evaluate("() => (window.__v390Toasts || []).join(' | ')")
    backoff = [entry for entry in (limited_state or {}).get("polls", []) if int(entry.get("limited", 0)) > 0]
    check("429-백오프작동", bool(backoff), limited_state)
    check("429-간격늘어남", bool(backoff) and any(int(entry.get("delayMs", 0)) > 2000 for entry in backoff), backoff)
    check("429-안내토스트", "요청이 너무 많아요" in (toasts or ""), (toasts or "")[:200])
    page.evaluate("() => { if (window.__v390Fetch) window.fetch = window.__v390Fetch; }")
    page.wait_for_timeout(2600)
    after_limit = perf(page)
    check("429-멈추지않음", total_requests(after_limit) > total_requests(limited_state), {"limited": limited_state, "after": after_limit})
    check("마을-콘솔오류0", len(errors) == 0, errors[:6])
    context.close()


def phone_other(browser) -> None:
    print("... 폰 390×844 · 내 집 · 낚시터 · 아바타", flush=True)
    context = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=3, user_agent=PHONE_UA, is_mobile=True, has_touch=True
    )
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not m.text.startswith("Failed to load resource") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)

    # 🏠 실서버에 집을 만들지 않도록, 이 검사에서만 `GET /home/검증390` 응답을 **브라우저 안에서** 대신합니다.
    page.route(
        "**/api/taerin/home/**",
        lambda route: route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps(
                {
                    "nickname": "검증390",
                    "wallpaper": "wall-cream",
                    "floor": "floor-wood",
                    "bgm": "none",
                    "furniture": [],
                    "room_level": 1,
                    "allow_visit": True,
                    "inventory": [],
                    "grid": {"cols": 10, "rows": 10, "max_furniture": 16, "level": 1, "terrace": False},
                }
            ),
        )
        if "/home/" in route.request.url and "/home/random" not in route.request.url
        and route.request.method == "GET"
        else route.continue_(),
    )
    page.goto(f"{BASE}#/taerin-home", wait_until="domcontentloaded")
    try:
        page.wait_for_function(
            "() => window.__taerinHomeAvatar && window.__taerinHomeAvatar().vrmReady", timeout=90000
        )
        home = page.evaluate("() => window.__taerinHomeAvatar()")
    except Exception:
        home = None
    check("내집-VRM도착", bool(home and home.get("vrmReady")), home)
    check("내집-인형숨김", bool(home and home.get("bodyVisible") is False), home)
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(OUT, "390-05-home.png"))

    page.goto(f"{BASE}#/taerin-lake", wait_until="domcontentloaded")
    try:
        page.wait_for_function(
            "() => window.__taerinLake && window.__taerinLake().vrmReady === true", timeout=90000
        )
        lake = page.evaluate("() => window.__taerinLake()")
    except Exception:
        lake = None
    check("낚시터-VRM도착", bool(lake and lake.get("vrmReady")), lake)
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(OUT, "390-06-lake.png"))

    page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
    try:
        page.wait_for_function(
            "() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=90000
        )
        preview = page.evaluate("() => window.__taerinGearPreview()")
    except Exception:
        preview = None
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, "390-07-avatar-preview.png"))
    check("아바타-VRM도착", bool(preview and preview.get("vrmReady")), preview)
    check("아바타-인형숨김", bool(preview and preview.get("bodyVisible") is False), preview)
    facing = (preview or {}).get("facing") or {}
    check("아바타-정면이카메라쪽", float(facing.get("z", -9)) > 0.5, preview)
    foot = (preview or {}).get("foot") or {}
    check("아바타-발이바닥위", abs(float(foot.get("minY", 9)) - 0.024) <= 0.03, preview)
    aim = (preview or {}).get("weaponAim") or {}
    if aim:
        check("아바타-칼이위로", float(aim.get("y", 0)) > 0.9, aim)
    check("다른화면-콘솔오류0", len(errors) == 0, errors[:6])
    context.close()


def main() -> None:
    version = deployed_version()
    check("배포버전-v3.9.0", version == "v3.9.0", version)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        phone_world(browser)
        phone_other(browser)
        browser.close()

    total = len(report)
    failed = len(problems)
    report["_summary"] = {"total": total, "failed": failed, "problems": problems, "version": version}
    with open(os.path.join(OUT, "report.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{total - failed}/{total} 통과 · 실패 {failed} · 스크린샷 {OUT}", flush=True)
    if problems:
        print("실패: " + ", ".join(problems), flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()

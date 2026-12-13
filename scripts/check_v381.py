"""🔧 v3.8.1 로컬 검사 — 아바타가 사라지지 않는지 (390×844 · 1280×800).

python3 scripts/check_v381.py [--base http://127.0.0.1:8123/] [--out /workspace/downloads/taerin-v381]

무엇을 보나
  1) `내 아바타` 에 들어가면 아바타(VRM)가 실제로 서 있다(캔버스 픽셀·`__taerinGearPreview`)
  2) 옷·머리·얼굴·소품·배경을 **하나씩 장착한 뒤에도** 그대로 서 있다 (v3.8.1 의 핵심)
  3) `⚔️ 무기·갑옷` ↔ `👕 일반 의상` 왕복, 성별·랜덤·처음으로·VRM 켬/끔 뒤에도 서 있다
  4) 탭을 4번 왕복해도 캔버스가 1개이고 컨텍스트가 쌓이지 않는다
  5) 편집기의 `👁️ 숨김` 저장값이 **일반 화면에서** 아바타를 지우지 않는다(편집 중에만 숨김)
  6) 3D 를 못 그리는 기기(WebGL 없음)에서는 빈 캔버스 대신 2D 아바타가 보인다
  7) 콘솔 오류 0

이 스크립트는 `dist/` 를 정적 서버로 띄워 검사합니다(서버 API 는 부르지 않음 — 아바타 계정을 만들지 않습니다).
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

PARTS = {
    "gender": "girl",
    "skin": "peach",
    "hair": "long",
    "hairColor": "brown",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "sailor",
    "outfitColor": "navy",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}
LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    mark = "✓" if ok else "✗"
    print(f"  {mark} {name}" + ("" if ok else f"   {str(detail)[:280]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def ink(path: str) -> float:
    """미리보기 가운데 위쪽(머리·몸통)에 배경이 아닌 픽셀 비율(%) — 0 이면 '사라진' 화면."""
    if not os.path.exists(path):
        return -1
    image = Image.open(path).convert("RGB")
    width, height = image.size
    x0, x1 = int(width * 0.34), int(width * 0.66)
    y0, y1 = int(height * 0.04), int(height * 0.66)
    count = total = 0
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            r, g, b = image.getpixel((x, y))
            total += 1
            if abs(r - 238) > 26 or abs(g - 246) > 26 or abs(b - 255) > 26:
                count += 1
    return round(100 * count / max(1, total), 1)


def seed(page, extra: str = "") -> None:
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': PARTS}))});"
        f"{extra}"
        "})()"
    )


def preview(page, out: str, name: str) -> dict:
    path = os.path.join(out, f"{name}.png")
    box = page.locator(".taerin-av-preview").bounding_box()
    if box:
        page.locator(".taerin-av-preview").screenshot(path=path)
    state = page.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)")
    return {"ink": ink(path), "state": state, "box": box}


def wait_vrm(page) -> bool:
    try:
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=45000)
        return True
    except Exception:
        return False


def phone_run(browser, base: str, out: str) -> None:
    print("... 390×844", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    check("입장-VRM도착", wait_vrm(page))
    page.wait_for_timeout(500)
    entry = preview(page, out, "avatar-01-entry")
    check("입장-아바타보임", entry["ink"] > 5 and entry["box"] is not None, entry)
    page.screenshot(path=os.path.join(out, "avatar-01-entry-390.png"))

    steps = [("옷", 1, "outfit"), ("머리", 2, "hair"), ("얼굴", 1, "eyes"), ("소품", 1, "accessory"), ("배경", 2, "background")]
    for index, (label, chip_index, slot) in enumerate(steps):
        page.click(f".taerin-av-cats >> text={label}")
        page.wait_for_timeout(220)
        chips = page.locator(".taerin-av-box--common .taerin-av-chip")
        visible = [i for i in range(chips.count()) if chips.nth(i).is_visible()]
        if not visible:
            check(f"{label}-칩있음", False, chips.count())
            continue
        before = page.evaluate("() => window.__taerinGearPreview().parts")
        pick = visible[min(chip_index, len(visible) - 1)]
        picked = chips.nth(pick).inner_text()
        chips.nth(pick).click()
        page.wait_for_timeout(900)
        after = preview(page, out, f"avatar-0{index + 2}-{slot}")
        changed = after["state"]["parts"].get(slot) != before.get(slot) if after["state"] else False
        check(
            f"{label}-장착후아바타보임",
            after["ink"] > 5 and bool(after["state"]) and after["state"]["vrmReady"] and changed,
            {"picked": picked, "changed": changed, **after},
        )
        page.screenshot(path=os.path.join(out, f"avatar-0{index + 2}-{slot}-390.png"))

    page.click("text=⚔️ 무기·갑옷")
    page.wait_for_timeout(3500)
    gear_path = os.path.join(out, "avatar-07-gear.png")
    page.locator(".taerin-av-gear").screenshot(path=gear_path)
    gear_state = page.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)")
    check("무기갑옷탭-아바타보임", ink(gear_path) > 4 and bool(gear_state and gear_state["vrmReady"]), gear_state)
    page.screenshot(path=os.path.join(out, "avatar-07-gear-390.png"))

    page.click("text=👕 일반 의상")
    page.wait_for_timeout(3500)
    back = preview(page, out, "avatar-08-look-back")
    check("의상탭복귀-아바타보임", back["ink"] > 5 and back["state"]["vrmReady"], back)

    page.click(".taerin-av-gender-btn:has-text('남자')")
    page.wait_for_timeout(5000)
    boy = preview(page, out, "avatar-09-boy")
    check("남자전환-아바타보임", boy["ink"] > 5 and boy["state"]["vrmReady"] and boy["state"]["parts"]["gender"] == "boy", boy)

    page.click("text=🎲 랜덤")
    page.wait_for_timeout(3000)
    rand = preview(page, out, "avatar-10-random")
    check("랜덤-아바타보임", rand["ink"] > 5 and rand["state"]["vrmReady"], rand)

    page.click("text=↩️ 처음으로")
    page.wait_for_timeout(2500)
    reset = preview(page, out, "avatar-11-reset")
    check("처음으로-아바타보임", reset["ink"] > 5 and reset["state"]["vrmReady"], reset)

    page.click(".taerin-av-actions--mini button:has-text('VRM')")
    page.wait_for_timeout(1200)
    off = preview(page, out, "avatar-12-vrm-off")
    check("VRM끔-2D아바타보임", off["ink"] > 15, off)
    page.click(".taerin-av-actions--mini button:has-text('VRM')")
    page.wait_for_timeout(5000)
    on = preview(page, out, "avatar-13-vrm-on")
    check("VRM켬-아바타보임", on["ink"] > 5 and on["state"]["vrmReady"], on)

    for _ in range(4):
        page.click("text=⚔️ 무기·갑옷")
        page.wait_for_timeout(700)
        page.click("text=👕 일반 의상")
        page.wait_for_timeout(1500)
    page.wait_for_timeout(3500)
    toggled = preview(page, out, "avatar-14-tab-toggles")
    check("탭4회왕복-아바타보임", toggled["ink"] > 5 and toggled["state"]["vrmReady"], toggled)
    canvases = page.evaluate("() => document.querySelectorAll('canvas').length")
    check("캔버스-1개", canvases == 1, canvases)
    check("콘솔오류-0", len(errors) == 0, errors[:5])
    page.screenshot(path=os.path.join(out, "avatar-14-tab-toggles-390.png"))
    page.close()


def editor_run(browser, base: str, out: str) -> None:
    """편집기의 숨김 저장값이 일반 화면에서 아바타를 지우지 않는지."""
    print("... 편집기 숨김 저장값 (390×844)", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    seed(
        page,
        "localStorage.setItem('taerin:avatar:name','편집자');"
        "localStorage.setItem('taerin:avatar:key','1234');"
        "localStorage.setItem('taerin:editor:session','1');"
        f"localStorage.setItem('taerin:editor:ui', {json.dumps(json.dumps({'av-preview': {'dx': 0, 'dy': 0, 'scale': 1, 'z': 0, 'hidden': True}}))});",
    )
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_timeout(4500)
    css = page.evaluate(
        "() => { const el = document.querySelector('.taerin-av-preview'); if (!el) return null; const s = getComputedStyle(el); return { display: s.display, box: el.getBoundingClientRect().width }; }"
    )
    check("편집숨김-일반화면에서는보임", bool(css) and css["display"] != "none" and css["box"] > 0, css)
    page.screenshot(path=os.path.join(out, "avatar-20-editor-hidden-off-390.png"))
    page.close()


def no_webgl_run(browser_launcher, base: str, out: str) -> None:
    """3D 를 못 그리는 기기 — 빈 캔버스가 아니라 2D 아바타가 보여야 한다."""
    print("... WebGL 끈 기기 (390×844)", flush=True)
    browser = browser_launcher.launch(args=["--disable-3d-apis", "--disable-webgl", "--disable-gpu"])
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    flat = page.locator(".taerin-gear-preview--flat").count()
    box = page.locator(".taerin-av-preview").bounding_box()
    path = os.path.join(out, "avatar-21-no-webgl.png")
    if box:
        page.locator(".taerin-av-preview").screenshot(path=path)
    check("WebGL없음-2D아바타보임", flat >= 1 and ink(path) > 10, {"flat": flat, "ink": ink(path)})
    page.screenshot(path=os.path.join(out, "avatar-21-no-webgl-390.png"))
    browser.close()


def home_closet_run(browser, base: str, out: str) -> None:
    """👗 내 집 옷장 — 옷장을 열고 [입기] 를 눌러도 3D 방의 아바타가 그대로 있는지.

    서버(`api.hancum.com`)는 **가로채서** 가짜 옷장을 돌려줍니다 — 실제 아바타를 만들거나 바꾸지 않습니다.
    """
    print("... 내 집 옷장 (390×844)", flush=True)
    nickname = "검사v381"
    closet_item = {
        "id": "cos-outfit-hoodie-mint",
        "name": "민트 후드",
        "emoji": "👕",
        "slot": "outfit",
        "source": "shop",
        "price": 0,
        "part": "outfit",
        "value": "hoodie",
        "desc": "검사용",
    }
    fake_all = {
        "nickname": nickname,
        "stars": 0,
        "hearts": 0,
        "friendship_stars": 0,
        "dark_stars": 0,
        "closet": [closet_item],
        "bag": [],
        "equipment": {"weapon": None, "armor": None, "bonus": {"atk": 0, "guard": 0, "dark": 0, "contribution": 0}},
        "owned": {},
        "is_admin": False,
        "is_editor": False,
        "created": False,
        "wardrobe": False,
    }
    home_state = {
        "nickname": nickname,
        "wallpaper": "cream",
        "floor": "wood",
        "bgm": "",
        "furniture": [],
        "room_level": 1,
        "allow_visit": True,
        "inventory": [],
    }

    def handle(route, request):
        url = request.url
        if "/home/" in url:
            body = home_state
        elif url.endswith("/closet/wear"):
            body = {"part": "outfit", "value": "hoodie", "color": "mint", "item": closet_item, "message": "👕 민트 후드를 입었어요"}
        else:
            body = fake_all
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body, ensure_ascii=False))

    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.route("**/api/taerin/**", handle)
    seed(page, f"localStorage.setItem('taerin:avatar:name','{nickname}');localStorage.setItem('taerin:avatar:key','1234');")
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    try:
        page.wait_for_function("() => window.__taerinHomeAvatar && window.__taerinHomeAvatar().vrmReady", timeout=45000)
        ready = True
    except Exception:
        ready = False
    before = page.evaluate("() => (window.__taerinHomeAvatar ? window.__taerinHomeAvatar() : null)")
    check("내집-아바타섬", ready and bool(before and before["inScene"]), before)

    page.click(".taerin-home-acc-head:has-text('옷장')")
    page.wait_for_timeout(1200)
    item_count = page.locator(".taerin-closet-item").count()
    check("옷장-아이템보임", item_count >= 1, item_count)
    if item_count:
        page.locator(".taerin-closet-item button:has-text('입기')").first.click()
        page.wait_for_timeout(2000)
        after = page.evaluate("() => (window.__taerinHomeAvatar ? window.__taerinHomeAvatar() : null)")
        notice = page.inner_text(".taerin-closet-notice") if page.locator(".taerin-closet-notice").count() else ""
        parts = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:avatar:config') || '{}').parts || {}")
        check("옷장-입기후아바타그대로", bool(after and after["inScene"] and after["vrmReady"]), {"after": after, "notice": notice})
        check("옷장-입은옷저장됨", parts.get("outfit") == "hoodie", parts)
        page.screenshot(path=os.path.join(out, "avatar-22-home-closet-390.png"))
    check("내집-콘솔오류0", len(errors) == 0, errors[:5])
    page.close()


def desktop_run(browser, base: str, out: str) -> None:
    print("... 1280×800", flush=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.on("pageerror", lambda e: problems.append(f"desktop pageerror {e}"))
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    check("데스크톱-VRM도착", wait_vrm(page))
    page.click(".taerin-av-cats >> text=머리")
    page.wait_for_timeout(250)
    page.locator(".taerin-av-box--common .taerin-av-chip").nth(2).click()
    page.wait_for_timeout(1200)
    state = page.evaluate("() => window.__taerinGearPreview()")
    path = os.path.join(out, "avatar-30-desktop.png")
    page.locator(".taerin-av-preview").screenshot(path=path)
    check("데스크톱-머리장착후아바타보임", ink(path) > 5 and state["vrmReady"], state)
    page.screenshot(path=os.path.join(out, "avatar-30-desktop-1280.png"))
    page.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8123/")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v381")
    parser.add_argument("--serve-dist", default="/workspace/behavior-mbti-game/dist")
    args = parser.parse_args()
    base = args.base if args.base.endswith("/") else args.base + "/"
    os.makedirs(args.out, exist_ok=True)

    server = None
    if "127.0.0.1" in base or "localhost" in base:
        server = subprocess.Popen(
            ["python3", "-m", "http.server", "8123", "--bind", "127.0.0.1"],
            cwd=args.serve_dist,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        time.sleep(1.2)
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=LAUNCH)
            phone_run(browser, base, args.out)
            editor_run(browser, base, args.out)
            home_closet_run(browser, base, args.out)
            desktop_run(browser, base, args.out)
            browser.close()
            no_webgl_run(playwright.chromium, base, args.out)
    finally:
        if server:
            server.terminate()

    with open(os.path.join(args.out, "check-v381.json"), "w", encoding="utf-8") as handle:
        json.dump({"base": base, "problems": problems, "checks": report}, handle, ensure_ascii=False, indent=2)
    print(json.dumps({"problems": problems, "out": args.out}, ensure_ascii=False))
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())

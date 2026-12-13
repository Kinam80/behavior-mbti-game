"""🔧 v3.8.1 라이브 검사 — https://mbti.hancum.com/ 에서 아바타가 사라지지 않는지.

python3 scripts/live_check_v381.py [출력폴더]

무엇을 보나 (실서버 아바타를 만들거나 바꾸지 않습니다 — 계정을 부르지 않는 화면만 씁니다)
  1) 배포된 버전이 `v3.8.1` 인지 (번들 + 화면 배지)
  2) `내 아바타` 에 들어가면 아바타(VRM)가 서 있다 — 캔버스 픽셀 + `__taerinGearPreview`
  3) 옷·머리·얼굴·소품·배경을 하나씩 장착한 뒤에도 그대로 서 있다
  4) `⚔️ 무기·갑옷` ↔ `👕 일반 의상` 왕복, 성별·랜덤·처음으로·VRM 켬/끔
  5) 390px·1280px, 콘솔 오류 0
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.request

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = "https://mbti.hancum.com/"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/taerin-v381"
os.makedirs(OUT, exist_ok=True)
LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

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

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> None:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(("  ✓ " if ok else "  ✗ ") + name + ("" if ok else f"   {str(detail)[:280]}"), flush=True)
    if not ok:
        problems.append(name)


def ink(path: str) -> float:
    if not os.path.exists(path):
        return -1
    image = Image.open(path).convert("RGB")
    width, height = image.size
    count = total = 0
    for y in range(int(height * 0.04), int(height * 0.66), 2):
        for x in range(int(width * 0.34), int(width * 0.66), 2):
            r, g, b = image.getpixel((x, y))
            total += 1
            if abs(r - 238) > 26 or abs(g - 246) > 26 or abs(b - 255) > 26:
                count += 1
    return round(100 * count / max(1, total), 1)


def seed(page) -> None:
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': PARTS}))});"
        "localStorage.removeItem('taerin:avatar:name');"
        "localStorage.removeItem('taerin:avatar:key');"
        "})()"
    )


def preview(page, name: str) -> dict:
    path = os.path.join(OUT, f"{name}.png")
    page.locator(".taerin-av-preview").screenshot(path=path)
    state = page.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)")
    return {"ink": ink(path), "state": state}


def deployed_version() -> str:
    """배포된 JS 번들에 박힌 버전 문자열."""
    try:
        html = urllib.request.urlopen(BASE, timeout=30).read().decode("utf-8", "ignore")
        assets = re.findall(r'(?:src|href)="([^"]+\.js)"', html)
        for asset in assets[:6]:
            url = asset if asset.startswith("http") else BASE.rstrip("/") + "/" + asset.lstrip("./")
            try:
                text = urllib.request.urlopen(url, timeout=60).read().decode("utf-8", "ignore")
            except Exception:
                continue
            found = re.findall(r'v3\.\d+\.\d+', text)
            if found:
                return max(set(found), key=found.count)
    except Exception as error:  # noqa: BLE001
        return f"error: {error}"
    return "unknown"


def wait_vrm(page) -> bool:
    try:
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=60000)
        return True
    except Exception:
        return False


def phone_run(browser) -> None:
    print("... 라이브 390×844", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)
    page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
    check("라이브-VRM도착", wait_vrm(page))
    page.wait_for_timeout(600)
    entry = preview(page, "live-01-entry-390")
    check("라이브-입장아바타보임", entry["ink"] > 5, entry)
    page.screenshot(path=os.path.join(OUT, "live-01-entry-390-full.png"))

    steps = [("옷", 1, "outfit"), ("머리", 2, "hair"), ("얼굴", 1, "eyes"), ("소품", 1, "accessory"), ("배경", 2, "background")]
    for index, (label, chip_index, slot) in enumerate(steps):
        page.click(f".taerin-av-cats >> text={label}")
        page.wait_for_timeout(250)
        chips = page.locator(".taerin-av-box--common .taerin-av-chip")
        visible = [i for i in range(chips.count()) if chips.nth(i).is_visible()]
        if not visible:
            check(f"라이브-{label}칩있음", False, chips.count())
            continue
        before = page.evaluate("() => window.__taerinGearPreview().parts")
        chips.nth(visible[min(chip_index, len(visible) - 1)]).click()
        page.wait_for_timeout(1000)
        after = preview(page, f"live-0{index + 2}-{slot}-390")
        changed = after["state"]["parts"].get(slot) != before.get(slot) if after["state"] else False
        check(
            f"라이브-{label}장착후아바타보임",
            after["ink"] > 5 and bool(after["state"] and after["state"]["vrmReady"]) and changed,
            {"changed": changed, **after},
        )

    page.click("text=⚔️ 무기·갑옷")
    page.wait_for_timeout(4500)
    gear_path = os.path.join(OUT, "live-07-gear-390.png")
    page.locator(".taerin-av-gear").screenshot(path=gear_path)
    gear = page.evaluate("() => (window.__taerinGearPreview ? window.__taerinGearPreview() : null)")
    check("라이브-무기갑옷탭아바타보임", ink(gear_path) > 4 and bool(gear and gear["vrmReady"]), gear)

    page.click("text=👕 일반 의상")
    page.wait_for_timeout(4000)
    back = preview(page, "live-08-look-back-390")
    check("라이브-의상탭복귀아바타보임", back["ink"] > 5 and back["state"]["vrmReady"], back)

    page.click(".taerin-av-gender-btn:has-text('남자')")
    page.wait_for_timeout(6000)
    boy = preview(page, "live-09-boy-390")
    check("라이브-남자전환아바타보임", boy["ink"] > 5 and boy["state"]["vrmReady"], boy)

    page.click("text=🎲 랜덤")
    page.wait_for_timeout(3500)
    rand = preview(page, "live-10-random-390")
    check("라이브-랜덤아바타보임", rand["ink"] > 5 and rand["state"]["vrmReady"], rand)

    page.click("text=↩️ 처음으로")
    page.wait_for_timeout(3000)
    reset = preview(page, "live-11-reset-390")
    check("라이브-처음으로아바타보임", reset["ink"] > 5 and reset["state"]["vrmReady"], reset)

    page.click(".taerin-av-actions--mini button:has-text('VRM')")
    page.wait_for_timeout(1200)
    off = preview(page, "live-12-vrm-off-390")
    check("라이브-VRM끔2D보임", off["ink"] > 15, off)
    page.click(".taerin-av-actions--mini button:has-text('VRM')")
    page.wait_for_timeout(6000)
    on = preview(page, "live-13-vrm-on-390")
    check("라이브-VRM켬아바타보임", on["ink"] > 5 and on["state"]["vrmReady"], on)

    page.screenshot(path=os.path.join(OUT, "live-13-vrm-on-390-full.png"))
    check("라이브-콘솔오류0", len(errors) == 0, errors[:5])
    page.close()


def desktop_run(browser) -> None:
    print("... 라이브 1280×800", flush=True)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    seed(page)
    page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
    check("라이브-데스크톱VRM도착", wait_vrm(page))
    page.click(".taerin-av-cats >> text=소품")
    page.wait_for_timeout(400)
    chips = page.locator(".taerin-av-box--common .taerin-av-chip")
    visible = [i for i in range(chips.count()) if chips.nth(i).is_visible()]
    if not visible:
        check("라이브-데스크톱칩있음", False, chips.count())
    else:
        chips.nth(visible[min(1, len(visible) - 1)]).click()
    page.wait_for_timeout(1400)
    state = page.evaluate("() => window.__taerinGearPreview()")
    path = os.path.join(OUT, "live-30-desktop-1280.png")
    page.locator(".taerin-av-preview").screenshot(path=path)
    check("라이브-데스크톱소품장착후아바타보임", ink(path) > 5 and state["vrmReady"], state)
    page.screenshot(path=os.path.join(OUT, "live-30-desktop-full-1280.png"))
    page.close()


def main() -> int:
    version = deployed_version()
    check("배포버전-v3.8.1", version == "v3.8.1", version)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        phone_run(browser)
        desktop_run(browser)
        browser.close()
    with open(os.path.join(OUT, "live-check-v381.json"), "w", encoding="utf-8") as handle:
        json.dump({"base": BASE, "problems": problems, "checks": report}, handle, ensure_ascii=False, indent=2)
    print(json.dumps({"version": version, "problems": problems, "out": OUT}, ensure_ascii=False))
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())

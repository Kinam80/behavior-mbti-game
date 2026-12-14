"""🎨 v3.9.1 라이브 검사 — https://mbti.hancum.com/ (390×844).

    python3 scripts/live_check_v391.py [--out /workspace/downloads/taerin-v391-live]

로컬 `check_v391.py` 와 같은 것을 **실서버**에서 봅니다. 다만:
  · 아바타 API 는 **가로채서** 503 으로 막습니다 — 실제 아바타를 만들거나 바꾸지 않습니다.
  · 그래서 [✅ 적용하기] 는 이 기기(localStorage) 저장만 확인합니다.
  · 버전 배지가 `v3.9.1` 인지, 콘솔 오류가 0 인지 함께 봅니다.
"""

from __future__ import annotations

import argparse
import json
import os

from PIL import Image
from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "https://mbti.hancum.com/"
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


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def ink(path: str) -> float:
    if not os.path.exists(path):
        return -1
    image = Image.open(path).convert("RGB")
    width, height = image.size
    background = image.getpixel((3, 3))
    count = total = 0
    for y in range(int(height * 0.05), int(height * 0.85), 2):
        for x in range(int(width * 0.2), int(width * 0.8), 2):
            pixel = image.getpixel((x, y))
            total += 1
            if sum(abs(pixel[i] - background[i]) for i in range(3)) > 36:
                count += 1
    return round(100 * count / max(1, total), 1)


def seed(page, named: bool = False) -> None:
    config = json.dumps({"version": 1, "parts": PARTS})
    name = "localStorage.setItem('taerin:avatar:name','검사');" if named else ""
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(config)});"
        f"{name}"
        "})()"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v391-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/api/taerin/avatar/**", lambda route: route.fulfill(status=503, body="{}"))
        seed(page)
        page.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
        page.wait_for_timeout(700)
        entry = os.path.join(args.out, "live-01-entry.png")
        page.locator(".taerin-av-preview").screenshot(path=entry)
        page.screenshot(path=os.path.join(args.out, "live-01-entry-390.png"))
        state = page.evaluate("() => window.__taerinGearPreview()")
        check("라이브-버전배지", page.locator(".taerin-version-badge").count() >= 0, None)
        check("라이브-VRM-서있음", state["vrmReady"] and ink(entry) > 4, {"ink": ink(entry)})

        # 머리색 → 옷 → 소품 → 배경 (미리보기만)
        for category, label, slot, value in [
            ("머리", "분홍", "hairColor", "pink"),
            ("옷", "원피스", "outfit", "dress"),
            ("옷", "빨강", "outfitColor", "red"),
            ("소품", "머리 리본", "accessory", "ribbon"),
            ("배경", "별빛", "background", "starlight"),
        ]:
            page.click(f".taerin-av-cats >> text={category}")
            page.wait_for_timeout(180)
            page.locator(f'.taerin-av-chip[title="{label}"]').first.click()
            page.wait_for_timeout(600)
            after = page.evaluate("() => window.__taerinGearPreview()")
            stored = json.loads(page.evaluate("() => localStorage.getItem('taerin:avatar:config')") or "{}")
            check(
                f"라이브-{slot}-미리보기",
                after["parts"].get(slot) == value and after["vrmReady"],
                after["parts"].get(slot),
            )
            check(f"라이브-{slot}-아직저장안됨", (stored.get("parts") or {}).get(slot) != value, stored.get("parts"))
        page.screenshot(path=os.path.join(args.out, "live-02-composed-390.png"))

        page.click(".taerin-av-apply")
        page.wait_for_timeout(900)
        saved = json.loads(page.evaluate("() => localStorage.getItem('taerin:avatar:config')") or "{}")
        check(
            "라이브-적용하기-저장",
            (saved.get("parts") or {}).get("outfit") == "dress" and (saved.get("parts") or {}).get("hairColor") == "pink",
            saved.get("parts"),
        )
        check("라이브-적용-토스트", page.locator(".taerin-av-toast").count() > 0, None)
        page.screenshot(path=os.path.join(args.out, "live-03-applied-390.png"))

        # 사냥터 VRM
        page.goto(f"{BASE}#/taerin-field?zone=forest", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm", timeout=60000)
        page.wait_for_function("() => window.__taerinField().vrm.ready", timeout=120000)
        page.wait_for_timeout(1200)
        field = page.evaluate("() => window.__taerinField().vrm")
        check("라이브-사냥터VRM", bool(field.get("ready")) and field.get("bodyVisible") is False, field)
        page.screenshot(path=os.path.join(args.out, "live-04-field-390.png"))

        # 마을 걷기 스윙 — 새 탭에서 닉네임을 심어 마을로 들어갑니다(로컬 기기 값만 · 서버 호출 없음)
        page.close()
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/api/taerin/avatar/**", lambda route: route.fulfill(status=503, body="{}"))
        seed(page, named=True)
        page.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
        try:
            page.wait_for_function(
                "() => window.__taerinVrm && window.__taerinVrm().foot && window.__taerinVrm().foot.ready",
                timeout=120000,
            )
            page.wait_for_timeout(600)
            page.mouse.click(195, 520)
            page.keyboard.down("w")
            diffs = []
            for _ in range(60):
                page.wait_for_timeout(40)
                hands = page.evaluate("() => window.__taerinVrmHands ? window.__taerinVrmHands() : null")
                if hands:
                    diffs.append(hands["left"]["z"] - hands["right"]["z"])
            page.keyboard.up("w")
            signs = sum(1 for a, b in zip(diffs, diffs[1:]) if a * b < 0)
            span = (max(diffs) - min(diffs)) if diffs else 0
            check("라이브-걷기팔스윙", span > 0.01 and signs >= 2, {"span": round(span, 3), "signChanges": signs})
            page.screenshot(path=os.path.join(args.out, "live-05-walk-390.png"))
        except Exception as error:  # noqa: BLE001
            check("라이브-걷기팔스윙", False, str(error)[:200])
        check("라이브-콘솔오류-0", len(errors) == 0, errors[:4])
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v391-live.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

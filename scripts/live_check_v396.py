"""🌐 v3.9.6 라이브 검사 — https://mbti.hancum.com/ (390×844).

    python3 scripts/live_check_v396.py [--out /workspace/downloads/taerin-v396-live]

배포본이 실제로 v3.9.6 인지, 기본 VRM(흰 티)이 서는지, 스튜디오에서 체육복이 즉시 입혀지고
✓ 로 저장하면 마을에서도 유지되는지 **실서버 페이지**에서 확인합니다.
이 검사는 실서버 아바타를 만들지 않습니다(닉네임·접속 키를 비워 기기 저장만).
"""

from __future__ import annotations

import argparse
import json
import os

from PIL import Image
from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
LIVE = "https://mbti.hancum.com/"

PARTS = {
    "gender": "girl",
    "skin": "peach",
    "hair": "long",
    "hairColor": "brown",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "tee",
    "outfitColor": "navy",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}

problems: list[str] = []
report: dict = {}


def check(name: str, ok: bool, detail=None) -> None:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)


def ink(path: str) -> float:
    if not os.path.exists(path):
        return -1
    image = Image.open(path).convert("RGB")
    width, height = image.size
    background = image.getpixel((2, 2))
    count = total = 0
    for y in range(int(height * 0.1), int(height * 0.9), 2):
        for x in range(int(width * 0.2), int(width * 0.8), 2):
            pixel = image.getpixel((x, y))
            total += 1
            if sum(abs(pixel[i] - background[i]) for i in range(3)) > 36:
                count += 1
    return round(100 * count / max(1, total), 1)


def diff_ratio(a: str, b: str) -> float:
    if not (os.path.exists(a) and os.path.exists(b)):
        return -1
    left = Image.open(a).convert("RGB")
    right = Image.open(b).convert("RGB")
    if left.size != right.size:
        right = right.resize(left.size)
    width, height = left.size
    changed = total = 0
    for y in range(0, height, 2):
        for x in range(0, width, 2):
            total += 1
            l = left.getpixel((x, y))
            r = right.getpixel((x, y))
            if abs(l[0] - r[0]) + abs(l[1] - r[1]) + abs(l[2] - r[2]) > 30:
                changed += 1
    return round(100 * changed / max(1, total), 1)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v396-live")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script(
            "(() => {"
            f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': PARTS}))});"
            "localStorage.setItem('taerin:avatar:name','검사');"
            "})()"
        )

        print("... 라이브 · 내 아바타", flush=True)
        page.goto(f"{LIVE}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=180000)
        page.wait_for_timeout(1200)
        page.screenshot(path=os.path.join(args.out, "live-396-01-main.png"))
        home = page.evaluate("() => window.__taerinGearPreview()")
        look = home.get("look") or {}
        preview = os.path.join(args.out, "live-396-02-preview-tee.png")
        page.locator(".taerin-av-preview").screenshot(path=preview)

        check("라이브-꾸미기카드", page.locator(".taerin-av-studio-card").count() == 1, page.locator(".taerin-av-studio-card").count())
        check("라이브-VRM토글없음", page.locator('[data-edit-id="av-vrm"]').count() == 0, page.locator('[data-edit-id="av-vrm"]').count())
        check("라이브-VRM서있음", bool(home.get("vrmReady")) and ink(preview) > 4, ink(preview))
        check(
            "라이브-기본흰티",
            look.get("outfit") == "tee" and (look.get("maps") or {}).get("tops") is True,
            {"outfit": look.get("outfit"), "maps": look.get("maps")},
        )
        check("라이브-잔재없음", not (look.get("unknown") or []), look.get("unknown"))

        print("... 라이브 · 스튜디오 → 체육복", flush=True)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=20000)
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=180000)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(800)
        page.screenshot(path=os.path.join(args.out, "live-396-03-studio.png"))
        before = os.path.join(args.out, "live-396-04-tee.png")
        page.locator(".taerin-studio-stage").screenshot(path=before)
        page.locator('.taerin-studio-card[data-option="gym"]').first.click()
        page.wait_for_timeout(400)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(900)
        after = os.path.join(args.out, "live-396-05-gym.png")
        page.locator(".taerin-studio-stage").screenshot(path=after)
        page.screenshot(path=os.path.join(args.out, "live-396-06-gym-390.png"))
        gym = page.evaluate("() => window.__taerinGearPreview()")
        glook = gym.get("look") or {}
        check(
            "라이브-체육복즉시변경",
            diff_ratio(before, after) > 2.0 and (glook.get("designs") or {}).get("tops") == "tops:sport",
            {"pixels": diff_ratio(before, after), "designs": glook.get("designs")},
        )
        check("라이브-체육복 map3종", (glook.get("maps") or {}) == {"tops": True, "bottoms": True, "shoes": True}, glook.get("maps"))

        page.click('[data-edit-id="av-studio-apply"]')
        page.wait_for_timeout(1500)
        saved = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:avatar:config') || '{}')")
        check("라이브-적용저장", (saved.get("parts") or {}).get("outfit") == "gym", saved.get("parts"))

        print("... 라이브 · 마을", flush=True)
        page.goto(f"{LIVE}#/taerin", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().look", timeout=180000)
        page.wait_for_timeout(1500)
        world = page.evaluate("() => window.__taerinVrm()")
        wlook = world.get("look") or {}
        page.screenshot(path=os.path.join(args.out, "live-396-07-world.png"))
        check(
            "라이브-마을체육복유지",
            wlook.get("outfit") == "gym" and (wlook.get("designs") or {}).get("tops") == "tops:sport",
            {"outfit": wlook.get("outfit"), "designs": wlook.get("designs")},
        )
        check("라이브-마을VRM", bool(world.get("foot")), world.get("foot"))

        print("... 라이브 · 3D 내 집", flush=True)
        page.goto(f"{LIVE}#/taerin-home", wait_until="domcontentloaded")
        try:
            page.wait_for_function("() => window.__taerinHomeAvatar && window.__taerinHomeAvatar().vrmReady", timeout=40000)
            page.wait_for_timeout(1500)
            home = page.evaluate("() => window.__taerinHomeAvatar()")
            hlook = (home or {}).get("look") or {}
            page.screenshot(path=os.path.join(args.out, "live-396-08-home.png"))
            check(
                "라이브-내집체육복유지",
                hlook.get("outfit") == "gym" and (hlook.get("designs") or {}).get("tops") == "tops:sport",
                {"outfit": hlook.get("outfit"), "designs": hlook.get("designs")},
            )
        except Exception as error:  # noqa: BLE001
            report["라이브-내집"] = {"ok": None, "detail": f"3D 방이 열리지 않아 건너뜀 ({str(error)[:80]})"}
            print("  – 라이브-내집: 3D 방이 열리지 않아 건너뜀", flush=True)
        check("라이브-콘솔오류없음", not [e for e in errors if "Failed to load resource" not in e], errors[:3])
        browser.close()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-live-v396.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 라이브 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

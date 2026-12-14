"""🎨 v3.9.1 로컬 검사 — VRM 실시간 꾸미기 · [✅ 적용하기]/[↩️ 되돌리기] · 사냥터 VRM · 걷기 팔 스윙.

    python3 scripts/check_v391.py [--out /workspace/downloads/taerin-v391]

무엇을 보나 (390×844 모바일)
  1) `내 아바타` — 머리 → 옷(교복+색) → 소품 → 배경 탭을 옮겨 다니며 조합할 때
     **미리보기 VRM 픽셀이 실제로 바뀌고** 아바타가 계속 서 있는지 (`__taerinGearPreview`)
  2) 조합 중에는 **저장되지 않고**(localStorage 그대로 · "미리보기 중"),
     `[✅ 적용하기]` 를 눌렀을 때만 저장 + 토스트, `[↩️ 되돌리기]` 는 마지막 적용 상태로 복구
  3) 🌲 사냥터(`#/taerin-field?zone=forest`)에도 VRM 이 서고(인형 숨김) 손에 도구가 정방향
  4) 마을에서 걸을 때 **왼손·오른손 z 가 앞뒤로 교차**(팔 스윙)
  5) 콘솔 오류 0 · 스크린샷 저장

이 스크립트는 `dist/` 를 정적 서버로 띄워 검사합니다. **실서버 아바타를 만들거나 바꾸지 않습니다**
(닉네임·접속 키를 비워 두어 [✅ 적용하기] 가 기기 저장만 합니다).
"""

from __future__ import annotations

import argparse
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from PIL import Image
from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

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


def diff_ratio(a: str, b: str) -> float:
    """두 스크린샷에서 색이 다른 픽셀 비율(%) — 0 이면 같은 그림."""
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


def ink(path: str) -> float:
    """아바타가 서 있는지 — 배경(가장자리 색)과 다른 픽셀 비율(%)."""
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


def seed(page, parts=None, named: bool = False) -> None:
    """기기에 아바타를 심습니다. `named=True` 면 마을에 들어갈 수 있는 닉네임도 함께(서버는 부르지 않음)."""
    config = {"version": 1, "parts": parts or PARTS}
    name = "localStorage.setItem('taerin:avatar:name','검사');" if named else ""
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"{name}"
        "})()"
    )


def stored_parts(page) -> dict:
    raw = page.evaluate("() => localStorage.getItem('taerin:avatar:config')")
    return (json.loads(raw) or {}).get("parts", {}) if raw else {}


def preview_shot(page, out: str, name: str) -> str:
    path = os.path.join(out, f"{name}.png")
    page.locator(".taerin-av-preview").screenshot(path=path)
    return path


def open_avatar(browser, base: str, out: str) -> None:
    print("... 390×844 · 내 아바타 (미리보기 → 적용하기)", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    # 서버 저장을 막습니다 — 이 검사는 실제 아바타를 건드리지 않습니다.
    page.route("**/api/taerin/avatar/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=90000)
    page.wait_for_timeout(600)

    entry = preview_shot(page, out, "391-01-entry")
    page.screenshot(path=os.path.join(out, "391-01-entry-390.png"))
    start = page.evaluate("() => window.__taerinGearPreview()")
    check("입장-VRM-정면", start["vrmReady"] and (start.get("facing") or {}).get("z", -1) > 0, start.get("facing"))
    check("입장-아바타보임", ink(entry) > 4, {"ink": ink(entry)})
    check("입장-머리색-저장값", start["look"]["hairHex"].lower() == "#6b4a35", start["look"]["hairHex"])

    # 1) 머리 → 옷(교복+색) → 소품 → 배경 탭을 옮겨 다니며 조합
    steps = [
        ("머리", "분홍", "hairColor", "pink", "head"),
        ("옷", "원피스", "outfit", "dress", "outfit"),
        ("옷", "빨강", "outfitColor", "red", "outfit"),
        ("소품", "머리 리본", "accessory", "ribbon", "head"),
        ("소품", "우산", "hand", "umbrella", "hand"),
        ("배경", "별빛", "background", "starlight", None),
    ]
    previous = entry
    for index, (category, label, slot, value, decor_kind) in enumerate(steps):
        page.click(f".taerin-av-cats >> text={category}")
        page.wait_for_timeout(180)
        chip = page.locator(f'.taerin-av-chip[title="{label}"]').first
        chip.click()
        page.wait_for_timeout(750)
        shot = preview_shot(page, out, f"391-0{index + 2}-{slot}")
        state = page.evaluate("() => window.__taerinGearPreview()")
        look = state.get("look") or {}
        changed_pixels = diff_ratio(previous, shot)
        names = look.get("decorNames", [])
        if slot == "hairColor":
            applied = look.get("hairHex")
        elif slot == "outfit":
            applied = look.get("outfit")
        elif slot == "outfitColor":
            applied = look.get("outfitColor")
        elif slot in ("accessory", "hand"):
            applied = ", ".join(name for name in names if name.startswith(f"{'head' if slot == 'accessory' else 'hand'}:"))
        else:
            applied = page.evaluate("() => document.querySelector('.taerin-av-preview').style.background")
        check(
            f"{slot}-미리보기반영",
            state["vrmReady"] and state["parts"].get(slot) == value and changed_pixels > 0.4 and ink(shot) > 4,
            {"picked": value, "pixels": changed_pixels, "ink": ink(shot), "applied": applied},
        )
        check(f"{slot}-VRM외형", bool(applied), {"applied": applied, "decor": names})
        check(f"{slot}-아직저장안됨", stored_parts(page).get(slot) != value, stored_parts(page).get(slot))
        check(f"{slot}-미리보기중표시", "미리보기 중" in page.locator(".taerin-av-savebar").inner_text(), None)
        previous = shot
    page.screenshot(path=os.path.join(out, "391-08-composed-390.png"))

    # 2) [✅ 적용하기] → 확정 저장 + 토스트
    page.click(".taerin-av-apply")
    page.wait_for_timeout(900)
    saved = stored_parts(page)
    toast = page.locator(".taerin-av-toast")
    check("적용-토스트", toast.count() > 0 and "적용" in toast.inner_text(), toast.inner_text() if toast.count() else None)
    check(
        "적용-저장됨",
        saved.get("outfit") == "dress" and saved.get("hairColor") == "pink" and saved.get("accessory") == "ribbon",
        saved,
    )
    check("적용-미리보기중해제", "미리보기 중" not in page.locator(".taerin-av-savebar").inner_text(), None)
    page.screenshot(path=os.path.join(out, "391-09-applied-390.png"))

    # 3) 다시 바꾼 뒤 [↩️ 되돌리기] → 마지막 적용 상태로
    page.click(".taerin-av-cats >> text=옷")
    page.wait_for_timeout(150)
    page.locator('.taerin-av-chip[title="코트"]').first.click()
    page.wait_for_timeout(600)
    check("되돌리기-전-미리보기", page.evaluate("() => window.__taerinGearPreview().parts.outfit") == "coat", None)
    page.click(".taerin-av-revert")
    page.wait_for_timeout(800)
    state = page.evaluate("() => window.__taerinGearPreview()")
    check(
        "되돌리기-마지막적용상태",
        state["parts"]["outfit"] == "dress" and stored_parts(page).get("outfit") == "dress",
        {"preview": state["parts"]["outfit"], "saved": stored_parts(page).get("outfit")},
    )
    check("되돌리기-아바타유지", state["vrmReady"] and ink(preview_shot(page, out, "391-10-reverted")) > 4, None)

    page.close()

    # 4) 지도 → 마을에서도 **적용본**이 나오는지(새 탭 · 닉네임을 심어 마을 입장)
    print("... 390×844 · 마을 VRM(적용본) · 걷기 팔 스윙", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page, {**PARTS, "hairColor": "pink", "outfit": "dress", "outfitColor": "red", "accessory": "ribbon", "hand": "umbrella"}, named=True)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function(
        "() => window.__taerinVrm && window.__taerinVrm().foot && window.__taerinVrm().foot.ready", timeout=90000
    )
    page.wait_for_timeout(900)
    world = page.evaluate("() => window.__taerinVrm()")
    look = world.get("look") or {}
    check("마을-VRM-서있음", bool(world.get("foot")), world)
    check(
        "마을-적용본반영",
        look.get("outfit") == "dress" and look.get("hairColor") == "pink" and "head:ribbon" in (look.get("decorNames") or []),
        look,
    )
    page.screenshot(path=os.path.join(out, "391-11-world-390.png"))

    # 5) 걷기 — 왼손·오른손이 앞뒤로 교차(팔 스윙)
    page.mouse.click(195, 520)
    page.keyboard.down("w")
    samples = []
    for _ in range(70):
        page.wait_for_timeout(40)
        hands = page.evaluate("() => window.__taerinVrmHands ? window.__taerinVrmHands() : null")
        pose = page.evaluate("() => window.__taerinPose ? window.__taerinPose() : null")
        if hands:
            samples.append((hands["left"]["z"] - hands["right"]["z"], hands["left"]["y"] - hands["right"]["y"], bool(pose and pose.get("walking"))))
    page.keyboard.up("w")
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(out, "391-12-walk-390.png"))
    diffs = [s[0] for s in samples]
    signs = sum(1 for a, b in zip(diffs, diffs[1:]) if a * b < 0)
    span = (max(diffs) - min(diffs)) if diffs else 0
    check("걷기-양팔교차스윙", bool(diffs) and span > 0.02 and signs >= 2, {"span": round(span, 3), "signChanges": signs})
    check("걷기-다리도움직임", any(s[2] for s in samples), None)
    check("마을-콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def field_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 🌲 사냥터 VRM", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    seed(page)
    page.goto(f"{base}#/taerin-field?zone=forest", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm", timeout=60000)
    page.wait_for_function("() => window.__taerinField().vrm.ready", timeout=90000)
    page.wait_for_timeout(1200)
    state = page.evaluate("() => window.__taerinField()")
    vrm = state.get("vrm") or {}
    check("사냥터-VRM-서있음", bool(vrm.get("ready")), vrm)
    check("사냥터-인형숨김", vrm.get("bodyVisible") is False, vrm.get("bodyVisible"))
    check("사냥터-발이지면", vrm.get("foot") is not None and abs(vrm["foot"]["minY"]) < 0.08, vrm.get("foot"))
    check("사냥터-정면", (vrm.get("facing") or {}).get("z", 0) < -0.8, vrm.get("facing"))
    check("사냥터-손도구정방향", (vrm.get("toolAim") or {}).get("y", 0) > 0.7, vrm.get("toolAim"))
    page.screenshot(path=os.path.join(out, "391-20-field-390.png"))

    # 돌산·유적도 같은 엔진
    for zone in ("stone", "ruins"):
        page.goto(f"{base}?zone={zone}#/taerin-field?zone={zone}", wait_until="domcontentloaded")
        try:
            page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm && window.__taerinField().vrm.ready", timeout=90000)
            ok = True
        except Exception:
            ok = False
        page.wait_for_timeout(400)
        check(f"사냥터-{zone}-VRM", ok, None)
        page.screenshot(path=os.path.join(out, f"391-21-field-{zone}-390.png"))
    check("사냥터-콘솔오류-0", len(errors) == 0, errors[:4])
    page.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v391")
    parser.add_argument("--port", type=int, default=8931)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        try:
            open_avatar(browser, base, args.out)
            field_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v391.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

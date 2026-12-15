"""🎨 v3.10.0 로컬 E2E — 아바타 꾸미기 대확장(옷·머리·머리색·소품) · 화질 · 무기 숨김.

    python3 scripts/check_v3100.py [--out /workspace/downloads/taerin-v3100]

390×844 모바일 · `dist/` 정적 서버 · 서버 API 는 전부 503(실서버에 아바타를 만들지 않습니다).

무엇을 보나
  ① 스튜디오 탭 8개(옷·머리·머리색·머리 위·얼굴·등/몸·배경·태린 전용) · 카드 2행 스크롤
  ② **머리 모양 14종**을 고르면 3D 머리가 실제로 바뀝니다(`look.hairStyle`·`hairPieces` + 픽셀 차이)
  ③ **머리색 8색** 팔레트 — 색을 고르면 3D 머리카락 색이 바뀝니다(`look.hairHex`)
  ④ **옷 12종+** — 옷마다 3D 부속이 붙어 실루엣이 바뀝니다(`look.decorNames` + 픽셀 차이)
  ⑤ **얼굴 소품**이 눈높이에 옵니다(`look.faceAnchor` — 눈 뼈 실측과 렌즈 z 비교)
  ⑥ 머리 위·얼굴·등 소품을 **동시에** 착용할 수 있습니다(칸이 서로 덮어쓰지 않음)
  ⑦ 꾸미기 화면에 **무기가 없습니다**(`status.gear === false`) · 화질(antialias·pixelRatio ≥ 2)
  ⑧ ✓/[✅ 적용하기] 로 저장 → 마을에서도 같은 모습 · 콘솔 오류 0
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
    "outfit": "tee",
    "outfitColor": "navy",
    "accessory": "none",
    "face": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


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
            if abs(l[0] - r[0]) + abs(l[1] - r[1]) + abs(l[2] - r[2]) > 24:
                changed += 1
    return round(100 * changed / max(1, total), 1)


def head_diff(a: str, b: str, box=(0.30, 0.05, 0.70, 0.34)) -> float:
    """머리 영역만 비교 — 전신 프레임에서 머리는 전체의 3% 남짓이라 머리 칸만 봅니다."""
    if not (os.path.exists(a) and os.path.exists(b)):
        return -1
    left = Image.open(a).convert("RGB")
    right = Image.open(b).convert("RGB")
    if left.size != right.size:
        right = right.resize(left.size)
    width, height = left.size
    x0, y0, x1, y1 = (int(box[0] * width), int(box[1] * height), int(box[2] * width), int(box[3] * height))
    changed = total = 0
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            total += 1
            l = left.getpixel((x, y))
            r = right.getpixel((x, y))
            if abs(l[0] - r[0]) + abs(l[1] - r[1]) + abs(l[2] - r[2]) > 24:
                changed += 1
    return round(100 * changed / max(1, total), 1)


def region_color(path: str, box: tuple[float, float, float, float]) -> tuple[int, int, int]:
    if not os.path.exists(path):
        return (-1, -1, -1)
    image = Image.open(path).convert("RGB")
    width, height = image.size
    x0, y0, x1, y1 = (int(box[0] * width), int(box[1] * height), int(box[2] * width), int(box[3] * height))
    total = [0, 0, 0]
    count = 0
    for y in range(y0, y1, 2):
        for x in range(x0, x1, 2):
            pixel = image.getpixel((x, y))
            for index in range(3):
                total[index] += pixel[index]
            count += 1
    return tuple(round(value / max(1, count)) for value in total)


def real_errors(errors: list[str]) -> list[str]:
    noise = ("503 (Service Unavailable)", "Failed to load resource")
    return [error for error in errors if not any(token in error for token in noise)]


def seed(page, parts=None) -> None:
    config = {"version": 1, "parts": parts or PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        "localStorage.setItem('taerin:avatar:name', '검사');"
        "})()"
    )


def stored_parts(page) -> dict:
    raw = page.evaluate("() => localStorage.getItem('taerin:avatar:config')")
    return (json.loads(raw) or {}).get("parts", {}) if raw else {}


def open_studio(page) -> None:
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=20000)
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(700)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(500)


def pick(page, category: str, option: str) -> None:
    tab = page.locator(".taerin-studio-tab", has_text=category).first
    tab.click()
    page.wait_for_timeout(250)
    page.locator(f'.taerin-studio-card[data-option="{option}"]').first.click()
    page.wait_for_timeout(350)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(450)


def look(page) -> dict:
    return (page.evaluate("() => window.__taerinGearPreview()") or {}).get("look") or {}


def run(browser, base: str, out: str) -> None:
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e) + " @ " + (getattr(e, "stack", "") or "")[:300].replace("\n", " / ")))
    page.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(900)
    open_studio(page)
    page.screenshot(path=os.path.join(out, "v3100-01-studio-390.png"))

    # ① 탭 · 화질 · 무기
    tabs = [tab.inner_text().strip() for tab in page.locator(".taerin-studio-tab").all()]
    check("탭-8개", len(tabs) == 8, tabs)
    check(
        "탭-이름",
        all(name in tabs[index] for index, name in enumerate(["옷", "머리", "머리색", "머리 위", "얼굴", "등/몸", "배경"])),
        tabs,
    )
    state = page.evaluate("() => window.__taerinGearPreview()")
    quality = state.get("quality") or {}
    check("화질-antialias", bool(quality.get("antialias")), quality)
    check("화질-pixelRatio2이상", float(quality.get("pixelRatio") or 0) >= 2, quality)
    css = quality.get("css") or [0, 0]
    buf = quality.get("buffer") or [0, 0]
    ratio = float(quality.get("pixelRatio") or 1)
    check(
        "화질-버퍼=CSS×배율",
        css[0] > 0 and abs(buf[0] - css[0] * ratio) <= ratio * 2 and abs(buf[1] - css[1] * ratio) <= ratio * 2,
        {"css": css, "buffer": buf, "ratio": ratio},
    )
    check("무기-없음", state.get("gear") is False and state.get("weapon") in ("", None), {"gear": state.get("gear"), "weapon": state.get("weapon")})

    # ② 머리 14종 — 3D 가 실제로 바뀐다
    page.locator(".taerin-studio-tab", has_text="머리").first.click()
    page.wait_for_timeout(300)
    hair_cards = page.locator(".taerin-studio-grid .taerin-studio-card").all()
    check("머리-카드14종", len(hair_cards) >= 14, len(hair_cards))
    base_shot = os.path.join(out, "v3100-02-hair-long.png")
    page.locator(".taerin-studio-stage").screenshot(path=base_shot)
    check("머리-기본스타일", look(page).get("hairStyle") == "long", look(page).get("hairStyle"))

    styles = ["short", "twin", "pony", "bun", "hime", "wolf", "bob", "braid", "bangs", "wave", "dandy", "swept", "bobcurl"]
    results = {}
    for style in styles:
        page.locator(f'.taerin-studio-card[data-option="{style}"]').first.click()
        page.wait_for_timeout(300)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(420)
        shot = os.path.join(out, f"v3100-hair-{style}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = look(page)
        results[style] = {
            "hairStyle": state.get("hairStyle"),
            "pieces": state.get("hairPieces"),
            "head_vs_long": head_diff(base_shot, shot),
        }
    report["머리-결과"] = results
    changed = all(item["hairStyle"] == style and (item["pieces"] or 0) >= 2 and item["head_vs_long"] > 3.0 for style, item in results.items())
    check("머리-13종모두3D가바뀜", changed, {key: value["head_vs_long"] for key, value in results.items()})
    pieces = {value["pieces"] for value in results.values()}
    check("머리-스타일마다메쉬수가다름", len(pieces) >= 6, sorted(pieces))

    # ③ 머리색 8색
    page.locator(".taerin-studio-tab", has_text="머리색").first.click()
    page.wait_for_timeout(300)
    dots = page.locator(".taerin-studio-dot").all()
    check("머리색-팔레트8색이상", len(dots) >= 8, len(dots))
    palette_hit = {}
    for color, label in [("blonde", "금발"), ("sky", "하늘색"), ("violet", "보라색"), ("black", "검정")]:
        page.locator(f'.taerin-studio-dot[data-option="{color}"]').first.click()
        page.wait_for_timeout(320)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(400)
        shot = os.path.join(out, f"v3100-haircolor-{color}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = look(page)
        palette_hit[color] = {
            "hairHex": state.get("hairHex"),
            "hairColor": state.get("hairColor"),
            "head_vs_long": head_diff(base_shot, shot),
            "hair_pixel": region_color(shot, (0.4, 0.16, 0.6, 0.3)),
        }
    report["머리색-결과"] = palette_hit
    check(
        "머리색-실제로바뀜",
        all(item["hairColor"] == color and item["head_vs_long"] > 3.0 for color, item in palette_hit.items()),
        {key: value["head_vs_long"] for key, value in palette_hit.items()},
    )

    # ④ 옷 12종+ — 3D 부속이 붙는다
    page.locator(".taerin-studio-tab", has_text="옷").first.click()
    page.wait_for_timeout(300)
    outfit_cards = page.locator(".taerin-studio-grid .taerin-studio-card").all()
    check("옷-카드12종이상", len(outfit_cards) >= 12, len(outfit_cards))
    page.locator('.taerin-studio-card[data-option="tee"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(450)
    tee_shot = os.path.join(out, "v3100-03-outfit-tee.png")
    page.locator(".taerin-studio-stage").screenshot(path=tee_shot)
    outfits = ["uniform", "sailor", "gym", "wizard", "hoodie", "varsity", "denim", "overalls", "cardigan", "animal", "labcoat", "idol"]
    outfit_results = {}
    for outfit in outfits:
        page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click()
        page.wait_for_timeout(320)
        page.click('[data-edit-id="av-studio-turn-reset"]')
        page.wait_for_timeout(430)
        shot = os.path.join(out, f"v3100-outfit-{outfit}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = look(page)
        outfit_results[outfit] = {
            "outfit": state.get("outfit"),
            "decor": [name for name in (state.get("decorNames") or []) if name.startswith("outfit:")],
            "pixels_vs_tee": diff_ratio(tee_shot, shot),
        }
    report["옷-결과"] = outfit_results
    check(
        "옷-12종모두실루엣바뀜",
        all(
            item["outfit"] == outfit and len(item["decor"]) >= 1 and item["pixels_vs_tee"] > 1.5
            for outfit, item in outfit_results.items()
        ),
        {key: (len(value["decor"]), value["pixels_vs_tee"]) for key, value in outfit_results.items()},
    )

    # ⑤⑥ 얼굴 소품 — 눈높이 + 칸 동시 착용
    page.locator('.taerin-studio-card[data-option="uniform"]').first.click()
    page.wait_for_timeout(300)
    page.locator(".taerin-studio-tab", has_text="얼굴").first.click()
    page.wait_for_timeout(250)
    page.locator('.taerin-studio-card[data-option="round-glasses"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(500)
    glasses_shot = os.path.join(out, "v3100-04-face-glasses.png")
    page.locator(".taerin-studio-stage").screenshot(path=glasses_shot)
    state = look(page)
    anchor = state.get("faceAnchor") or {}
    decor = state.get("decorNames") or []
    check("얼굴-안경붙음", "face:round-glasses" in decor, decor)
    check(
        "얼굴-눈높이정확",
        abs(float(anchor.get("eyeY") or 0) - 1.4484) < 0.03 and float(anchor.get("lensZ") or 0) < float(anchor.get("eyeZ") or 0),
        anchor,
    )

    page.locator(".taerin-studio-tab", has_text="머리 위").first.click()
    page.wait_for_timeout(250)
    page.locator('.taerin-studio-card[data-option="cat-ears"]').first.click()
    page.wait_for_timeout(300)
    page.locator(".taerin-studio-tab", has_text="등/몸").first.click()
    page.wait_for_timeout(250)
    page.locator('.taerin-studio-card[data-option="backpack"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(500)
    all_shot = os.path.join(out, "v3100-05-all-parts.png")
    page.locator(".taerin-studio-stage").screenshot(path=all_shot)
    page.screenshot(path=os.path.join(out, "v3100-06-studio-all-390.png"))
    decor = look(page).get("decorNames") or []
    check(
        "칸-동시착용",
        all(name in decor for name in ["head:cat-ears", "face:round-glasses", "back:backpack"]),
        decor,
    )
    check("칸-실루엣바뀜", head_diff(glasses_shot, all_shot) > 2.0, head_diff(glasses_shot, all_shot))

    # ⑦ ✓ 저장 → 마을
    page.click('[data-edit-id="av-studio-apply"]')
    page.wait_for_timeout(1200)
    saved = stored_parts(page)
    check(
        "저장-파츠남음",
        saved.get("hair") == "bobcurl"
        and saved.get("outfit") == "uniform"
        and saved.get("face") == "round-glasses"
        and saved.get("accessory") == "cat-ears"
        and saved.get("back") == "backpack",
        saved,
    )

    world = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    world.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(world, saved)
    world.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    world.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().look", timeout=120000)
    world.wait_for_timeout(1500)
    world_shot = os.path.join(out, "v3100-07-world-390.png")
    world.screenshot(path=world_shot)
    world_look = (world.evaluate("() => window.__taerinVrm()") or {}).get("look") or {}
    check(
        "마을-같은모습",
        world_look.get("hairStyle") == "bobcurl" and world_look.get("outfit") == "uniform" and "face:round-glasses" in (world_look.get("decorNames") or []),
        {"hair": world_look.get("hairStyle"), "outfit": world_look.get("outfit"), "decor": world_look.get("decorNames")},
    )
    world.close()

    # ⑧ 남자 VRM — 같은 머리·얼굴이 제자리에
    boy = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    boy.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(boy, {**PARTS, "gender": "boy", "hair": "pony", "face": "round-glasses", "outfit": "varsity"})
    boy.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    boy.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    boy.wait_for_timeout(1000)
    open_studio(boy)
    boy_shot = os.path.join(out, "v3100-08-boy-390.png")
    boy.locator(".taerin-studio-stage").screenshot(path=boy_shot)
    boy_look = look(boy)
    boy_anchor = boy_look.get("faceAnchor") or {}
    check(
        "남자-포니테일안경",
        boy_look.get("hairStyle") == "pony" and "face:round-glasses" in (boy_look.get("decorNames") or []),
        boy_look.get("decorNames"),
    )
    check("남자-눈높이", abs(float(boy_anchor.get("eyeY") or 0) - 1.6096) < 0.04, boy_anchor)

    check("콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    boy.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3100")
    parser.add_argument("--port", type=int, default=8941)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        try:
            run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v3100.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

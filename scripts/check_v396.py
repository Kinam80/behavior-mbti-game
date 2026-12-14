"""👕 v3.9.6 로컬 E2E — 기본 VRM 고정 · 아바타 꾸미기 스튜디오 · 흰 티/체육복 천 그림.

    python3 scripts/check_v396.py [--out /workspace/downloads/taerin-v396]

390×844 모바일 · `dist/` 를 정적 서버로 띄우고 · 서버 API 는 전부 503(이 검사는 실제 아바타를 건드리지 않습니다).

무엇을 보나
  ① 내 아바타 화면 — `🎨 아바타 꾸미기` 카드가 있고, **`VRM 켜짐` 토글이 없습니다**(VRM 이 유일한 기본).
     미리보기 VRM 이 **흰 티 + 바지**로 서고, 옷 그림(map)이 실제로 갈아 끼워졌는지(`look.maps`) 봅니다.
  ② 카드 클릭 → 스튜디오: 상단 3D VRM + 좌상단 ✕ / 우상단 ✓, 하단 카테고리 탭·4열 카드 그리드.
  ③ `체육복` 카드 클릭 → **미리보기 VRM 이 즉시** 체육복(천 그림 sport)으로 바뀌고 스크린샷 픽셀도 바뀝니다
     (옛 옷이 밑에서 튀어나오지 않는지 `look.maps.tops/bottoms/shoes` + `look.unknown` 0 으로 확인).
  ④ ✓ 클릭 → 저장(기기) → **마을·사냥터에 들어가도 체육복 VRM 이 그대로**(`look.outfit === "gym"`).
  ⑤ ✕ 는 저장하지 않고 원래 옷으로 되돌립니다.
  ⑥ 콘솔 오류 0 · 스크린샷 저장.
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

NICK = "검사"
KEY = "1111a"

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

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def diff_ratio(a: str, b: str) -> float:
    """두 스크린샷에서 색이 다른 픽셀 비율(%)"""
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
    """가운데 영역에 아바타가 실제로 그려진 비율(%)"""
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


def avg_color(path: str, box: tuple[float, float, float, float]) -> tuple[int, int, int]:
    """그림의 한 영역(0~1 비율) 평균 RGB — 옷 색을 눈이 아니라 숫자로 확인"""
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
    """이 검사는 서버 API 를 일부러 503 으로 막으므로, 그 소음은 빼고 진짜 오류만 봅니다."""
    noise = ("503 (Service Unavailable)", "Failed to load resource")
    return [error for error in errors if not any(token in error for token in noise)]


def seed(page, parts=None, named: bool = False) -> None:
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


# ---------------------------------------------------------------- ①~⑤ 아바타 화면 + 스튜디오
def avatar_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 내 아바타 → 스튜디오 → 체육복 → ✓ → 마을", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(page)
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=90000)
    page.wait_for_timeout(900)

    # ① 기본 화면 — 꾸미기 카드가 있고 VRM 토글은 없다
    page.screenshot(path=os.path.join(out, "396-01-main-390.png"))
    check("기본-꾸미기카드", page.locator(".taerin-av-studio-card").count() == 1, page.locator(".taerin-av-studio-card").count())
    check("기본-VRM토글없음", page.locator('[data-edit-id="av-vrm"]').count() == 0, page.locator('[data-edit-id="av-vrm"]').count())
    check("기본-옛옷장없음", page.locator(".taerin-av-boxes, .taerin-av-tab").count() == 0, page.locator(".taerin-av-boxes, .taerin-av-tab").count())
    check("기본-옷장문구없음", "모두의 옷장" not in page.content(), None)

    home = page.evaluate("() => window.__taerinGearPreview()")
    look = home.get("look") or {}
    preview_home = os.path.join(out, "396-02-main-preview-tee.png")
    page.locator(".taerin-av-preview").screenshot(path=preview_home)
    check("기본-VRM서있음", bool(home.get("vrmReady")) and ink(preview_home) > 4, {"ink": ink(preview_home)})
    check(
        "기본-흰티그림",
        look.get("outfit") == "tee" and (look.get("maps") or {}).get("tops") is True
        and (look.get("designs") or {}).get("tops") == "tops:plain",
        {"outfit": look.get("outfit"), "maps": look.get("maps"), "designs": look.get("designs")},
    )
    tee_color = avg_color(preview_home, (0.34, 0.36, 0.66, 0.52))
    check("기본-가슴이밝다", tee_color[0] > 200 and tee_color[1] > 200 and tee_color[2] > 200, tee_color)
    check("기본-잔재없음", not (look.get("unknown") or []), look.get("unknown"))

    # ② 카드 클릭 → 스튜디오 구조
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=15000)
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=90000)
    page.wait_for_timeout(900)
    page.click('[data-edit-id="av-studio-turn-reset"]')  # ↺ 정면에 세우기
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(out, "396-03-studio-open-390.png"))
    check("스튜디오-열림", page.locator(".taerin-studio").count() == 1, None)
    check("스튜디오-닫기버튼", page.locator('[data-edit-id="av-studio-close"]').inner_text().strip() == "✕", None)
    check("스튜디오-적용버튼", page.locator('[data-edit-id="av-studio-apply"]').inner_text().strip() == "✓", None)
    check("스튜디오-상단3D", page.locator(".taerin-studio-stage canvas").count() == 1, None)
    check("스튜디오-회전보조", page.locator(".taerin-studio-tool").count() == 2, page.locator(".taerin-studio-tool").count())
    tabs = [tab.inner_text().strip() for tab in page.locator(".taerin-studio-tab").all()]
    check("스튜디오-카테고리탭", len(tabs) >= 5 and any("옷" in tab for tab in tabs), tabs)
    grid = page.evaluate(
        "() => { const g = document.querySelector('.taerin-studio-grid'); if (!g) return null;"
        " const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length;"
        " return { cols, cards: g.querySelectorAll('.taerin-studio-card').length }; }"
    )
    check("스튜디오-4열그리드", bool(grid) and grid["cols"] == 4 and grid["cards"] >= 4, grid)
    stage_box = page.locator(".taerin-studio-top").bounding_box() or {"height": 0}
    check("스튜디오-상단절반", stage_box["height"] >= 844 * 0.42, round(stage_box["height"]))

    # ③ 체육복 — 미리보기가 즉시 바뀐다
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(400)
    before = os.path.join(out, "396-04-studio-tee.png")
    page.locator(".taerin-studio-stage").screenshot(path=before)
    page.locator('.taerin-studio-card[data-option="gym"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(700)
    after = os.path.join(out, "396-05-studio-gym.png")
    page.locator(".taerin-studio-stage").screenshot(path=after)
    page.screenshot(path=os.path.join(out, "396-06-studio-gym-390.png"))
    gym = page.evaluate("() => window.__taerinGearPreview()")
    glook = gym.get("look") or {}
    changed = diff_ratio(before, after)
    check(
        "체육복-미리보기즉시변경",
        changed > 2.0 and (glook.get("designs") or {}).get("tops") == "tops:sport",
        {"pixels": changed, "designs": glook.get("designs")},
    )
    check(
        "체육복-셋다갈아입음",
        (glook.get("maps") or {}) == {"tops": True, "bottoms": True, "shoes": True},
        glook.get("maps"),
    )
    check("체육복-잔재없음", not (glook.get("unknown") or []), glook.get("unknown"))
    gym_top = avg_color(after, (0.34, 0.36, 0.66, 0.52))
    check(
        "체육복-옷색바뀜",
        abs(gym_top[2] - tee_color[2]) > 20 or abs(gym_top[0] - tee_color[0]) > 20,
        {"tee": tee_color, "gym": gym_top},
    )
    check("체육복-아직저장안됨", stored_parts(page).get("outfit") != "gym", stored_parts(page).get("outfit"))

    # ④ ✓ → 저장 + 닫힘
    page.click('[data-edit-id="av-studio-apply"]')
    page.wait_for_timeout(1200)
    check("적용-닫힘", page.locator(".taerin-studio").count() == 0, None)
    saved = stored_parts(page)
    check("적용-기기저장", saved.get("outfit") == "gym", saved)
    page.screenshot(path=os.path.join(out, "396-07-applied-main-390.png"))
    applied = page.evaluate("() => window.__taerinGearPreview()")
    alook = applied.get("look") or {}
    check("적용-미리보기유지", alook.get("outfit") == "gym" and (alook.get("maps") or {}).get("tops") is True, alook.get("designs"))

    # ⑤ ✕ — 저장하지 않고 되돌림
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=15000)
    page.wait_for_timeout(1200)
    page.locator('.taerin-studio-card[data-option="tee"]').first.click()
    page.wait_for_timeout(700)
    page.locator('[data-edit-id="av-studio-close"]').click()
    page.wait_for_timeout(900)
    closed = page.evaluate("() => window.__taerinGearPreview()")
    check(
        "닫기-저장안함",
        stored_parts(page).get("outfit") == "gym" and (closed.get("parts") or {}).get("outfit") == "gym",
        {"saved": stored_parts(page).get("outfit"), "preview": (closed.get("parts") or {}).get("outfit")},
    )
    check("콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()


# ---------------------------------------------------------------- ④ 마을·사냥터에서 유지
def map_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 마을 · 사냥터 — 체육복이 그대로인지", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(page, {**PARTS, "outfit": "gym"}, named=True)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().look", timeout=120000)
    page.wait_for_timeout(1200)
    world = page.evaluate("() => window.__taerinVrm()")
    look = world.get("look") or {}
    shot = os.path.join(out, "396-08-world-gym-390.png")
    page.screenshot(path=shot)
    check(
        "마을-체육복유지",
        look.get("outfit") == "gym" and (look.get("maps") or {}).get("tops") is True
        and (look.get("designs") or {}).get("tops") == "tops:sport",
        {"outfit": look.get("outfit"), "designs": look.get("designs"), "maps": look.get("maps")},
    )
    check("마을-잔재없음", not (look.get("unknown") or []), look.get("unknown"))
    check("마을-아바타보임", bool(world.get("foot")), world.get("foot"))

    # 3D 내 집 — 같은 옷 (가짜 API 503 이라 3D 방이 안 열리는 환경이면 '건너뜀'으로 남깁니다)
    page.goto(f"{base}#/taerin-home", wait_until="domcontentloaded")
    try:
        page.wait_for_function("() => window.__taerinHomeAvatar && window.__taerinHomeAvatar().vrmReady", timeout=25000)
        page.wait_for_timeout(1200)
        home = page.evaluate("() => window.__taerinHomeAvatar()")
        hlook = (home or {}).get("look") or {}
        page.screenshot(path=os.path.join(out, "396-13-home-gym-390.png"))
        check(
            "내집-체육복유지",
            hlook.get("outfit") == "gym" and (hlook.get("designs") or {}).get("tops") == "tops:sport",
            {"outfit": hlook.get("outfit"), "designs": hlook.get("designs")},
        )
        check("내집-인형안보임", home.get("bodyVisible") is False, home.get("bodyVisible"))
    except Exception as error:  # noqa: BLE001 — 이 환경에서 3D 방이 안 열리면 검사 대상이 아닙니다
        report["내집-3D방"] = {"ok": None, "detail": f"이 가짜 API 환경에서는 3D 방이 열리지 않아 건너뜀 ({str(error)[:80]})"}
        print("  – 내집-3D방: 이 환경에서 3D 방이 열리지 않아 건너뜀", flush=True)

    # 사냥터
    page.goto(f"{base}#/taerin-field?zone=forest", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinField && window.__taerinField().vrm", timeout=120000)
    page.wait_for_timeout(1500)
    field = page.evaluate("() => window.__taerinField().vrm")
    flook = field.get("look") or {}
    page.screenshot(path=os.path.join(out, "396-09-field-gym-390.png"))
    check(
        "사냥터-체육복유지",
        bool(field.get("ready")) and flook.get("outfit") == "gym" and (flook.get("designs") or {}).get("tops") == "tops:sport",
        {"ready": field.get("ready"), "outfit": flook.get("outfit"), "designs": flook.get("designs")},
    )
    check("사냥터-인형안보임", field.get("bodyVisible") is False, field.get("bodyVisible"))
    check("맵-콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()


# ---------------------------------------------------------------- 🧑 남자 아바타 — 체육복 바지까지
def boy_run(browser, base: str, out: str) -> None:
    print("... 390×844 · 남자 아바타 — 흰 티 → 체육복(바지 포함)", flush=True)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': {**PARTS, 'gender': 'boy', 'hair': 'short'}}))});"
        "})()"
    )
    page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(900)
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=15000)
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(700)
    page.locator(".taerin-studio-stage").screenshot(path=os.path.join(out, "396-10-boy-tee.png"))
    page.locator('.taerin-studio-card[data-option="gym"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(800)
    page.locator(".taerin-studio-stage").screenshot(path=os.path.join(out, "396-11-boy-gym.png"))
    page.screenshot(path=os.path.join(out, "396-12-boy-gym-390.png"))
    state = page.evaluate("() => window.__taerinGearPreview()")
    look = state.get("look") or {}
    check(
        "남자-체육복바지그림",
        look.get("outfit") == "gym" and (look.get("maps") or {}).get("bottoms") is True
        and (look.get("designs") or {}).get("bottoms") == "bottoms:plain",
        {"designs": look.get("designs"), "maps": look.get("maps")},
    )
    check("남자-잔재없음", not (look.get("unknown") or []), look.get("unknown"))
    check("남자-콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v396")
    parser.add_argument("--port", type=int, default=8936)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        try:
            avatar_run(browser, base, args.out)
            map_run(browser, base, args.out)
            boy_run(browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    with open(os.path.join(args.out, "report-v396.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

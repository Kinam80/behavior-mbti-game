"""👕 v3.10.1 실기 검증 — 옷을 고르면 **3D 의상이 통째로 갈아입는지** 390×844 로 확인.

    python3 scripts/check_v3101.py [--out /workspace/downloads/taerin-v3101]

무엇을 보나 (사용자 제보 #19371 — "후드 위에 조각만 뜬다")
  ① VRM 기본 후드티·바지 메쉬를 **감췄는지**(`hiddenBase`)
  ② 옷마다 **실측 옷 통·소매·바지·치마**가 붙는지(`garmentNames`) + 화면 픽셀이 실제로 바뀌는지
  ③ 필수 4종 — 가디건+치마 · 동물 잠옷 · 아이돌 무대 의상 · 연구원 가운 스크린샷
  ④ 옷 색(`outfitColor`)을 바꾸면 **3D 의상 색**이 바뀌는지
  ⑤ 남자 VRM 에서도 옷 교체 + 마을 화면 반영
  ⑥ 소매가 '날개'처럼 부풀지 않았는지(조각 상자 크기) · 콘솔 오류 0

서버 API(`/api/taerin/**`)는 전부 503 — 실서버에 테스트 아바타를 만들지 않습니다.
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


def look(page) -> dict:
    return (page.evaluate("() => window.__taerinGearPreview()") or {}).get("look") or {}


def open_studio(page) -> None:
    page.click(".taerin-av-studio-card")
    page.wait_for_selector(".taerin-studio", timeout=20000)
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(700)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(500)


def pick(page, category: str, option: str) -> None:
    page.locator(".taerin-studio-tab", has_text=category).first.click()
    page.wait_for_timeout(250)
    selector = (
        f'.taerin-studio-dot[data-option="{option}"]' if category == "머리색" else f'.taerin-studio-card[data-option="{option}"]'
    )
    page.locator(selector).first.click()
    page.wait_for_timeout(380)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(450)


def piece_boxes(page) -> dict:
    """화면에 붙은 옷 조각의 상자(모델 좌표) — 소매가 '날개'로 부풀지 않았는지 봅니다."""
    return page.evaluate(
        """() => {
        const host = (window.__taerinLookHosts || [])[0];
        if (!host) return {};
        const out = {};
        host.root.updateMatrixWorld(true);
        host.root.traverse((node) => {
          if (!node.isMesh || !node.name || !node.name.startsWith('garment:')) return;
          node.geometry.computeBoundingBox();
          const b = node.geometry.boundingBox;
          out[node.name] = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => Number(v.toFixed(3)));
        });
        return out;
      }"""
    )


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
    page.screenshot(path=os.path.join(out, "v3101-00-studio-390.png"))

    # ① 기본 옷 — 후드티 감춤
    state = look(page)
    check("기본옷-후드감춤", len(state.get("hiddenBase") or []) >= 2, state.get("hiddenBase"))
    check("기본옷-3D의상", len(state.get("garmentNames") or []) >= 5, state.get("garmentNames"))
    tee_shot = os.path.join(out, "v3101-01-tee.png")
    page.locator(".taerin-studio-stage").screenshot(path=tee_shot)

    # ② ③ 옷 16벌 — 조각이 실제로 바뀐다 + 필수 4종 스크린샷
    required = ["cardigan", "animal", "idol", "labcoat"]
    # `suit`(작은 정장)는 상점에서 사야 열리는 옷이라 검사에서 뺍니다(눌러도 잠금 안내만)
    outfits = [
        "uniform", "sailor", "gym", "wizard", "hoodie", "varsity", "denim", "overalls",
        "cardigan", "animal", "labcoat", "idol", "dress", "coat", "tee",
    ]
    results = {}
    for outfit in outfits:
        pick(page, "옷", outfit)
        shot = os.path.join(out, f"v3101-02-outfit-{outfit}.png")
        page.locator(".taerin-studio-stage").screenshot(path=shot)
        state = look(page)
        boxes = piece_boxes(page)
        widest = max((box[3] - box[0] for key, box in boxes.items() if "sleeve" in key), default=0)
        results[outfit] = {
            "outfit": state.get("outfit"),
            "garment": state.get("garmentNames"),
            "hidden": state.get("hiddenBase"),
            "pieces": len(boxes),
            "widest_sleeve": round(widest, 3),
            "pixels_vs_tee": diff_ratio(tee_shot, shot),
        }
    report["옷-결과"] = results
    check(
        "옷-15벌 모두 3D의상교체",
        all(
            item["outfit"] == outfit and len(item["garment"] or []) >= 4 and item["pieces"] >= 4
            for outfit, item in results.items()
        ),
        {key: (value["outfit"], value["pieces"], len(value["garment"] or [])) for key, value in results.items()},
    )
    check(
        "옷-15벌 모두 화면이 바뀜",
        all(item["pixels_vs_tee"] > 1.0 for outfit, item in results.items() if outfit != "tee"),
        {key: value["pixels_vs_tee"] for key, value in results.items()},
    )
    check(
        "옷-소매가날개아님",
        all(item["widest_sleeve"] < 0.24 for item in results.values()),
        {key: value["widest_sleeve"] for key, value in results.items()},
    )
    for outfit in required:
        check(f"필수-{outfit}", results[outfit]["pixels_vs_tee"] > 3.0, results[outfit])

    # ④ 옷 색 — 3D 의상 색이 바뀐다
    pick(page, "옷", "cardigan")
    navy_shot = os.path.join(out, "v3101-03-cardigan-navy.png")
    page.locator(".taerin-studio-stage").screenshot(path=navy_shot)
    navy = look(page)
    # 옷 색은 **같은 '옷' 탭 안의 색 동그라미**로 고릅니다
    page.locator('.taerin-studio-card[data-option="pink"]').first.click()
    page.wait_for_timeout(400)
    page.click('[data-edit-id="av-studio-turn-reset"]')
    page.wait_for_timeout(500)
    pink_shot = os.path.join(out, "v3101-04-cardigan-pink.png")
    page.locator(".taerin-studio-stage").screenshot(path=pink_shot)
    pink = look(page)
    report["옷색-결과"] = {
        "navy_hex": navy.get("topsHex"),
        "pink_hex": pink.get("topsHex"),
        "pixels": diff_ratio(navy_shot, pink_shot),
        "chest_navy": region_color(navy_shot, (0.42, 0.3, 0.58, 0.42)),
        "chest_pink": region_color(pink_shot, (0.42, 0.3, 0.58, 0.42)),
    }
    check("옷색-3D반영", navy.get("topsHex") != pink.get("topsHex"), report["옷색-결과"])
    check("옷색-화면바뀜", diff_ratio(navy_shot, pink_shot) > 2.0, report["옷색-결과"])

    # ⑤ 저장 → 마을
    page.click('[data-edit-id="av-studio-apply"]')
    page.wait_for_timeout(1200)
    saved = stored_parts(page)
    check("저장-옷남음", saved.get("outfit") == "cardigan" and saved.get("outfitColor") == "pink", saved)

    world = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    world.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(world, saved)
    world.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    world.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().look", timeout=120000)
    world.wait_for_timeout(1800)
    world_shot = os.path.join(out, "v3101-05-world-390.png")
    world.screenshot(path=world_shot)
    # 마을 화면은 첫 프레임에서 잠깐 비었다가 채워집니다 — 준비될 때까지 다시 기다립니다
    world.wait_for_function("() => typeof window.__taerinVrm === 'function' && window.__taerinVrm() && window.__taerinVrm().look", timeout=60000)
    world.wait_for_timeout(600)
    world_look = (world.evaluate("() => (window.__taerinVrm ? window.__taerinVrm() : null)") or {}).get("look") or {}
    check(
        "마을-같은옷",
        world_look.get("outfit") == "cardigan"
        and len(world_look.get("garmentNames") or []) >= 4
        and len(world_look.get("hiddenBase") or []) >= 2,
        {"outfit": world_look.get("outfit"), "garment": world_look.get("garmentNames"), "hidden": world_look.get("hiddenBase")},
    )
    world.close()

    # ⑥ 남자 VRM — 옷 교체
    boy = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    boy.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
    seed(boy, {**PARTS, "gender": "boy", "hair": "short", "outfit": "uniform"})
    boy.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
    boy.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    boy.wait_for_timeout(1000)
    open_studio(boy)
    pick(boy, "옷", "uniform")
    boy_shot = os.path.join(out, "v3101-06-boy-uniform.png")
    boy.locator(".taerin-studio-stage").screenshot(path=boy_shot)
    boy_look = look(boy)
    pick(boy, "옷", "gym")
    boy_gym = os.path.join(out, "v3101-07-boy-gym.png")
    boy.locator(".taerin-studio-stage").screenshot(path=boy_gym)
    boy_gym_look = look(boy)
    report["남자-결과"] = {
        "uniform": {"hidden": boy_look.get("hiddenBase"), "garment": boy_look.get("garmentNames")},
        "pixels": diff_ratio(boy_shot, boy_gym),
    }
    check(
        "남자-옷교체",
        len(boy_look.get("garmentNames") or []) >= 4
        and len(boy_gym_look.get("garmentNames") or []) >= 4
        and diff_ratio(boy_shot, boy_gym) > 3.0,
        report["남자-결과"],
    )

    check("콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    boy.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3101")
    parser.add_argument("--port", type=int, default=8945)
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
    with open(os.path.join(args.out, "report-v3101.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())

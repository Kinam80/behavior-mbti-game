"""390×844 로컬 빌드 확인 — 아바타 꾸미기 화면(미리보기·세트·옷장)."""

import json
import os
import subprocess
import time

from playwright.sync_api import sync_playwright

OUT = "/workspace/preview-shots/taerin-avatar-v3"
os.makedirs(OUT, exist_ok=True)

BASE_PARTS = {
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

PRINCESS = dict(
    BASE_PARTS,
    hair="wave",
    hairColor="caramel",
    eyes="star",
    mouth="grin",
    outfit="princess",
    outfitColor="pink",
    accessory="tiara",
    back="angel",
    hand="wand",
    background="starlight",
)

BOY = dict(
    BASE_PARTS,
    gender="boy",
    skin="light",
    hair="dandy",
    hairColor="black",
    eyes="round",
    mouth="smile",
    outfit="cardigan",
    outfitColor="navy",
    accessory="glasses",
    background="mint",
)


def seed(page, parts, name, admin):
    page.add_init_script(
        "(() => {"
        f"window.localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': parts}))});"
        f"window.localStorage.setItem('taerin:avatar:name', '{name}');"
        "window.localStorage.setItem('taerin:avatar:key', '123');"
        f"window.localStorage.setItem('taerin:avatar:admin', '{'1' if admin else '0'}');"
        "})()"
    )


server = subprocess.Popen(
    ["python3", "-m", "http.server", "8123", "--bind", "127.0.0.1"],
    cwd="/workspace/behavior-mbti-game/dist",
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
time.sleep(1.2)

report = {}
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ① 태린(123) — 공주 세트
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        seed(page, PRINCESS, "태린", True)
        page.goto("http://127.0.0.1:8123/#/taerin-avatar", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=f"{OUT}/1-taerin-princess.png")
        report["taerin"] = page.evaluate(
            """() => ({
                figure: (() => { const el = document.querySelector('.taerin-av-figure'); if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
                preview: (() => { const el = document.querySelector('.taerin-av-preview'); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height) }; })(),
                tabs: Array.from(document.querySelectorAll('.taerin-av-tab')).map((el) => Math.round(el.getBoundingClientRect().top)),
                scrollWidth: document.documentElement.scrollWidth,
            })"""
        )

        # ② 관리자(123) — 남자 아바타
        page2 = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        seed(page2, BOY, "관리자", False)
        page2.goto("http://127.0.0.1:8123/#/taerin-avatar", wait_until="networkidle")
        page2.wait_for_timeout(700)
        page2.screenshot(path=f"{OUT}/2-admin-boy.png")

        # ③ 태린 전용 옷장 — 세트와 새 파츠
        page3 = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        seed(page3, PRINCESS, "태린", True)
        page3.goto("http://127.0.0.1:8123/#/taerin-avatar", wait_until="networkidle")
        page3.wait_for_timeout(600)
        page3.evaluate(
            """() => {
                const tab = Array.from(document.querySelectorAll('.taerin-av-tab')).find((el) => el.textContent.includes('태린 전용'));
                tab?.click();
            }"""
        )
        page3.wait_for_timeout(500)
        page3.screenshot(path=f"{OUT}/3-taerin-closet.png")
        page3.evaluate("() => { const el = document.querySelector('.taerin-av-sets'); el?.scrollIntoView({ block: 'center' }); }")
        page3.wait_for_timeout(300)
        page3.screenshot(path=f"{OUT}/4-taerin-sets.png")

        browser.close()
finally:
    server.terminate()

print(json.dumps(report, ensure_ascii=False, indent=2))

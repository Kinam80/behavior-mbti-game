"""3D 마을 — 새 파츠(공주 드레스·티아라·천사 날개·요술봉)가 인형에 반영되는지 확인."""

import json
import os

from playwright.sync_api import sync_playwright

OUT = "/workspace/preview-shots/taerin-world3d-v3"
os.makedirs(OUT, exist_ok=True)

BASE = {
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

PRINCESS = dict(BASE, hair="wave", hairColor="caramel", outfit="princess", outfitColor="pink",
                accessory="tiara", back="angel", hand="wand", background="starlight")
BOY = dict(BASE, gender="boy", skin="light", hair="wolf", hairColor="black", outfit="denim",
           outfitColor="sky", accessory="cap")


def seed(page, parts, name):
    page.add_init_script(
        "(() => {"
        f"window.localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': parts}))});"
        f"window.localStorage.setItem('taerin:avatar:name', '{name}');"
        "window.localStorage.setItem('taerin:avatar:key', '123');"
        "window.localStorage.setItem('taerin:avatar:admin', '1');"
        "})()"
    )


report = {}
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])

    for label, parts, name in (("girl-princess", PRINCESS, "태린"), ("boy-wolf", BOY, "관리자")):
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        seed(page, parts, name)
        page.goto("https://mbti.hancum.com/#/taerin", wait_until="networkidle")
        page.wait_for_timeout(3500)
        page.screenshot(path=f"{OUT}/{label}.png")
        report[label] = page.evaluate(
            """() => {
                const canvas = document.querySelector('canvas');
                const fig = document.querySelector('.taerin-player');
                return {
                    canvas: canvas ? { w: canvas.width, h: canvas.height } : null,
                    player: Boolean(fig),
                    webgl: (() => { try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; } })(),
                };
            }"""
        )
        page.close()

    browser.close()

print(json.dumps(report, ensure_ascii=False, indent=2))

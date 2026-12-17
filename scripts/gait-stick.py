"""🚶 v3.16.2 — `gait-preview.mts` 가 낸 옆모습 좌표로 보행 스틱 그림을 그립니다.

화면: 왼쪽이 뒤, 오른쪽이 앞(모델이 보는 쪽). 한 주기 12프레임을 나란히 놓아
무릎이 **뒤로만** 굽는지, 발이 바닥 근처에 머무는지 눈으로 확인합니다.
"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

src = sys.argv[1] if len(sys.argv) > 1 else "downloads/taerin-v3162/gait-preview.json"
out = sys.argv[2] if len(sys.argv) > 2 else "downloads/taerin-v3162/gait-preview.png"

data = json.load(open(src))
frames = data["frames"]

CELL_W, CELL_H = 150, 300
GROUND_Y = 275
SCALE = 150  # 1m = 150px
X0 = 55  # 셀 안에서 골반의 x

img = Image.new("RGB", (CELL_W * len(frames), CELL_H + 30), "white")
draw = ImageDraw.Draw(img)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 11)
except Exception:  # noqa: BLE001
    font = ImageFont.load_default()


def px(pt, ox):
    return (ox + pt[0] * SCALE, GROUND_Y - (pt[1] - 0.02) * SCALE)


for i, frame in enumerate(frames):
    ox = i * CELL_W + X0
    j = frame["joints"]
    draw.line([(i * CELL_W, GROUND_Y + 1), ((i + 1) * CELL_W, GROUND_Y + 1)], fill=(200, 200, 200))
    draw.text((i * CELL_W + 6, 4), f"p={frame['phase']:.2f}", fill=(20, 20, 20), font=font)
    draw.text(
        (i * CELL_W + 6, 18),
        f"knee {frame['kneeBackL']:.0f}°/{frame['kneeBackR']:.0f}°",
        fill=(150, 30, 30),
        font=font,
    )

    torso = [j["hips"], j["spine"], j["chest"], j["neck"], j["head"]]
    torso = [p for p in torso if p]
    for a, b in zip(torso, torso[1:]):
        draw.line([px(a, ox), px(b, ox)], fill=(40, 60, 120), width=4)
    # 머리
    if j["head"]:
        hx, hy = px(j["head"], ox)
        r = 0.11 * SCALE
        draw.ellipse([hx - r, hy - r * 1.15, hx + r, hy + r * 1.15], outline=(40, 60, 120), width=3)

    for side, color in (("L", (20, 130, 60)), ("R", (200, 120, 20))):
        hip, knee, ankle, toe = j[f"hip{side}"], j[f"knee{side}"], j[f"ankle{side}"], j[f"toe{side}"]
        draw.line([px(hip, ox), px(knee, ox)], fill=color, width=5)
        draw.line([px(knee, ox), px(ankle, ox)], fill=color, width=4)
        draw.line([px(ankle, ox), px(toe, ox)], fill=color, width=3)
        for pt in (knee, ankle):
            x, y = px(pt, ox)
            draw.ellipse([x - 3, y - 3, x + 3, y + 3], fill=color)

    for side, color in (("L", (120, 120, 200)), ("R", (200, 120, 160))):
        sh, el, hd = j[f"shoulder{side}"], j[f"elbow{side}"], j[f"hand{side}"]
        draw.line([px(sh, ox), px(el, ox)], fill=color, width=3)
        draw.line([px(el, ox), px(hd, ox)], fill=color, width=2)

img.save(out)
print(out)

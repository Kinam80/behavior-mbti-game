"""UV 섬(연결된 삼각형 묶음)마다 UV 상자 + 몸의 위치(3D)를 표로 뽑습니다."""
import json
import struct
from collections import defaultdict

import numpy as np
from PIL import Image, ImageDraw

CT = {5126: ("f", 4), 5123: ("H", 2), 5125: ("I", 4), 5121: ("B", 1)}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    b = open(path, "rb").read()
    off, js, bin_ = 12, None, None
    while off < len(b):
        ln = struct.unpack_from("<I", b, off)[0]
        ty = struct.unpack_from("<I", b, off + 4)[0]
        ch = b[off + 8: off + 8 + ln]
        if ty == 0x4E4F534A:
            js = json.loads(ch)
        elif ty == 0x004E4942:
            bin_ = ch
        off += 8 + ln
    return js, bin_


def get(js, bin_, i):
    acc = js["accessors"][i]
    bv = js["bufferViews"][acc["bufferView"]]
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt, size = CT[acc["componentType"]]
    n = NC[acc["type"]]
    stride = bv.get("byteStride") or size * n
    out = np.zeros((acc["count"], n))
    for k in range(acc["count"]):
        out[k] = struct.unpack_from("<" + fmt * n, bin_, base + k * stride)
    return out


def islands(js, bin_, mesh_index, label, size=512):
    prim = js["meshes"][mesh_index]["primitives"][0]
    a = prim["attributes"]
    pos = get(js, bin_, a["POSITION"])
    uv = get(js, bin_, a["TEXCOORD_0"])
    idx = get(js, bin_, prim["indices"]).astype(int).ravel()

    keyed = [tuple(np.round(p, 4)) for p in uv]
    parent = {}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(x, y):
        rx, ry = find(x), find(y)
        if rx != ry:
            parent[ry] = rx

    for k in keyed:
        parent.setdefault(k, k)
    tris = [(idx[t], idx[t + 1], idx[t + 2]) for t in range(0, len(idx) - 2, 3)]
    for t in tris:
        union(keyed[t[0]], keyed[t[1]])
        union(keyed[t[0]], keyed[t[2]])

    groups = defaultdict(list)
    for t in tris:
        groups[find(keyed[t[0]])].append(t)

    print(f"\n=== {label} — 섬 {len(groups)}개 ===")
    canvas = Image.new("RGB", (size, size), (18, 18, 26))
    draw = ImageDraw.Draw(canvas)
    palette = [(255, 99, 99), (99, 199, 255), (120, 240, 140), (250, 220, 90), (220, 120, 255), (255, 160, 60)]
    rows = []
    for gindex, (root, tris_in) in enumerate(sorted(groups.items(), key=lambda kv: -len(kv[1]))):
        verts = sorted({i for t in tris_in for i in t})
        sel = uv[verts]
        mean = pos[verts].mean(axis=0)
        yrange = (pos[verts][:, 1].min(), pos[verts][:, 1].max())
        xrange = (pos[verts][:, 0].min(), pos[verts][:, 0].max())
        color = palette[gindex % len(palette)]
        for t in tris_in:
            pts = [(float(uv[i, 0]) * size, (1 - float(uv[i, 1])) * size) for i in t]
            draw.polygon(pts, fill=color)
        rows.append((len(tris_in), gindex, sel[:, 0].min(), sel[:, 0].max(), sel[:, 1].min(), sel[:, 1].max(),
                     mean, xrange, yrange))
    for r in rows:
        n, gi, u0, u1, v0, v1, mean, xr, yr = r
        print(f"  #{gi:2d} tris={n:4d} u[{u0:.3f},{u1:.3f}] v[{v0:.3f},{v1:.3f}] "
              f"xyz=({mean[0]:.2f},{mean[1]:.2f},{mean[2]:.2f}) x[{xr[0]:.2f},{xr[1]:.2f}] y[{yr[0]:.2f},{yr[1]:.2f}]")
    canvas.save(f"scratch-v396/islands-{label}.png")


girl = read_glb("public/avatars/taerin-girl.vrm")
islands(*girl, 5, "girl-tops")
islands(*girl, 4, "girl-body")
boy = read_glb("public/avatars/taerin-boy.vrm")
islands(*boy, 6, "boy-tops")
islands(*boy, 5, "boy-bottoms")
islands(*boy, 7, "boy-shoes")

#!/usr/bin/env python3
"""Generate extension icons for AiPass Auto Model.

A four-point "spark" (AI) plus a small orb, on a rounded gradient tile —
echoing the reference art but saturated enough to read at 16px.
Outputs icons/icon{16,32,48,128}.png and icons/icon.svg.
"""
import math
import os
import cairo

OUT = os.path.join(os.path.dirname(__file__), "icons")
os.makedirs(OUT, exist_ok=True)

# palette (diagonal gradient) + accents
C0 = (0.36, 0.66, 1.00)   # sky blue
C1 = (0.45, 0.40, 0.95)   # indigo
ORB = (1.00, 0.86, 0.55)  # warm orb, nod to the reference's yellow


def spark(ctx, cx, cy, rx, ry, k=0.28):
    """Concave 4-point star centred at (cx, cy), horiz/vert tip radii rx, ry."""
    ctx.new_path()
    for i in range(4):
        a = i * math.pi / 2
        tx, ty = cx + rx * math.cos(a), cy + ry * math.sin(a)
        ma = a + math.pi / 4
        mx, my = cx + rx * k * math.cos(ma), cy + ry * k * math.sin(ma)
        if i == 0:
            ctx.move_to(tx, ty)
        else:
            ctx.line_to(tx, ty)
        ctx.line_to(mx, my)
    ctx.close_path()


def rounded_rect(ctx, x, y, w, h, rad):
    ctx.new_path()
    ctx.arc(x + w - rad, y + rad, rad, -math.pi / 2, 0)
    ctx.arc(x + w - rad, y + h - rad, rad, 0, math.pi / 2)
    ctx.arc(x + rad, y + h - rad, rad, math.pi / 2, math.pi)
    ctx.arc(x + rad, y + rad, rad, math.pi, 1.5 * math.pi)
    ctx.close_path()


def draw(size):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    ctx = cairo.Context(surf)
    s = size / 128.0

    # background tile
    rounded_rect(ctx, 0, 0, size, size, 28 * s)
    g = cairo.LinearGradient(0, 0, size, size)
    g.add_color_stop_rgb(0, *C0)
    g.add_color_stop_rgb(1, *C1)
    ctx.set_source(g)
    ctx.fill()

    # main spark
    ctx.set_source_rgba(1, 1, 1, 0.97)
    spark(ctx, 58 * s, 68 * s, 40 * s, 48 * s)
    ctx.fill()

    # small orb, top-right
    ctx.set_source_rgb(*ORB)
    ctx.arc(94 * s, 34 * s, 13 * s, 0, 2 * math.pi)
    ctx.fill()

    surf.write_to_png(os.path.join(OUT, f"icon{size}.png"))


SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#5ca8ff"/>
      <stop offset="1" stop-color="#7366f2"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#g)"/>
  <path fill="#ffffff" fill-opacity="0.97"
    d="M58 20 L69.2 54.6 L98 68 L69.2 81.4 L58 116 L46.8 81.4 L18 68 L46.8 54.6 Z"/>
  <circle cx="94" cy="34" r="13" fill="#ffdb8c"/>
</svg>
'''

for sz in (16, 32, 48, 128):
    draw(sz)
with open(os.path.join(OUT, "icon.svg"), "w") as f:
    f.write(SVG)
print("wrote", os.listdir(OUT))

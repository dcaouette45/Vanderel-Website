"""Builds the search-friendly favicon set: a white Vanderel V on solid black.

The mark is drawn from the same polygons used in index.html (541 x 461
units), rendered 8x oversized and downsampled for smooth edges. It is
padded so that Google's circular favicon crop never clips the V's corners.

Outputs:
  favicon.ico                 16/32/48 px, served from the site root
  assets/favicon-192.png      multiple of 48 px, as Google Search recommends
  assets/apple-touch-icon.png 180 px for iOS home screens
  assets/logo-512.png         large logo for Organization structured data

Run from the repo root:  python tools/make_favicon.py
"""
from PIL import Image, ImageDraw

BLACK = (0, 0, 0)
WHITE = (255, 255, 255)

# Artwork from index.html, in mark units
MARK_W, MARK_H = 541, 461
LEFT = [(0, 0), (197, 0), (250, 91), (212, 159), (158, 69), (119, 69), (311, 395), (271, 461)]
RIGHT = [(344, 0), (541, 0), (331, 360), (291, 293), (423, 69), (383, 69), (271, 258), (232, 192)]

# Square canvas in mark units. At 800, the farthest corner of the V sits at
# about 44% of the width from the center, safely inside a circular crop.
CANVAS = 800
SUPERSAMPLE = 8


def render(size):
    big = size * SUPERSAMPLE
    scale = big / CANVAS
    ox = (CANVAS - MARK_W) / 2
    oy = (CANVAS - MARK_H) / 2
    img = Image.new("RGB", (big, big), BLACK)
    draw = ImageDraw.Draw(img)
    for poly in (LEFT, RIGHT):
        draw.polygon([((x + ox) * scale, (y + oy) * scale) for x, y in poly], fill=WHITE)
    return img.resize((size, size), Image.LANCZOS)


def save_png(size, dst):
    render(size).save(dst, optimize=True)
    print(dst, (size, size))


save_png(192, "assets/favicon-192.png")
save_png(180, "assets/apple-touch-icon.png")
save_png(512, "assets/logo-512.png")

ico_sizes = [16, 32, 48]
render(48).save("favicon.ico", sizes=[(s, s) for s in ico_sizes],
                append_images=[render(s) for s in ico_sizes[:-1]])
print("favicon.ico", ico_sizes)

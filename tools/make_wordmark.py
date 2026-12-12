"""Builds transparent PNGs from the supplied black-background logo JPEGs.

White artwork becomes opaque bone (#ECE8E1); black becomes transparent,
with anti-aliased edges preserved via luminance -> alpha.
Run from the repo root:  python tools/make_wordmark.py
"""
from PIL import Image

BONE = (236, 232, 225)


def to_transparent(src, dst, target_height):
    gray = Image.open(src).convert("L")
    bbox = gray.point(lambda p: 255 if p > 60 else 0).getbbox()
    pad = 4
    box = (bbox[0] - pad, bbox[1] - pad, bbox[2] + pad, bbox[3] + pad)
    gray = gray.crop(box)
    # Stretch levels so JPEG noise in the black field becomes fully clear
    alpha = gray.point(lambda p: 0 if p < 24 else min(255, int((p - 24) * 255 / (235 - 24))))
    out = Image.new("RGBA", gray.size, BONE + (0,))
    out.putalpha(alpha)
    w = round(out.width * target_height / out.height)
    out = out.resize((w, target_height), Image.LANCZOS)
    out.save(dst, optimize=True)
    print(dst, out.size)


to_transparent("public/logowithtextdark.jpeg", "public/wordmark.png", 96)

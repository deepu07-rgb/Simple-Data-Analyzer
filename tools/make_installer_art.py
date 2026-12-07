#!/usr/bin/env python3
"""Draws the two pictures the Windows installer shows (installer/wizard-welcome.bmp 164x314, installer/wizard-header.bmp 150x57)
from the logo in branding/active. Needs Pillow.   python3 tools/make_installer_art.py"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
LOGO = Image.open(ROOT / 'branding' / 'active' / 'logo-512.png').convert('RGBA')


def gradient(w, h, top, bottom):
    img = Image.new('RGB', (w, h)); px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(w): px[x, y] = c
    return img


def put(base, size, xy):
    logo = LOGO.resize((size, size), Image.LANCZOS); base.paste(logo, xy, logo)


welcome = gradient(164, 314, (46, 29, 110), (18, 12, 52))
d = ImageDraw.Draw(welcome)
for i, (x, y, r) in enumerate(((20, 40, 1), (140, 70, 1), (30, 250, 1), (125, 290, 1), (90, 20, 1), (150, 180, 1), (12, 150, 1))):
    d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 235, 170))
put(welcome, 112, (26, 70))
welcome.save(ROOT / 'installer' / 'wizard-welcome.bmp')

header = Image.new('RGB', (150, 57), (255, 255, 255))
put(header, 44, (98, 6))
header.save(ROOT / 'installer' / 'wizard-header.bmp')
print('wrote installer/wizard-welcome.bmp and installer/wizard-header.bmp')

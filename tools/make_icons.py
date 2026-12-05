"""Builds the Windows icon files (.ico, every size 16-256) from the rendered logo PNGs, and picks the logo the app uses.

  python3 tools/make_icons.py build <png_dir>     # <png_dir> holds logo-<name>-<size>.png (see tools/render_svg.js)
  python3 tools/make_icons.py use A|B|C           # copies that logo's icons into branding/active/ and static/brand/ (what the app shows)

An .ico is just a header plus one PNG per size, so no imaging library is needed.
"""
import os, shutil, struct, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BR = os.path.join(ROOT, 'branding')
LOGOS = {'A': 'A-constellation', 'B': 'B-s-star', 'C': 'C-orbit'}
SIZES = (256, 128, 64, 48, 32, 24, 16)


def write_ico(pngs, out):
    blobs = [open(p, 'rb').read() for p in pngs]
    head = struct.pack('<HHH', 0, 1, len(blobs)); off = 6 + 16 * len(blobs); entries = b''
    for p, b in zip(pngs, blobs):
        sz = int(os.path.basename(p).rsplit('-', 1)[1].split('.')[0])
        entries += struct.pack('<BBBBHHII', 0 if sz >= 256 else sz, 0 if sz >= 256 else sz, 0, 0, 1, 32, len(b), off); off += len(b)
    with open(out, 'wb') as f:
        f.write(head + entries + b''.join(blobs))


def build(png_dir):
    os.makedirs(os.path.join(BR, 'icons'), exist_ok=True); os.makedirs(os.path.join(BR, 'png'), exist_ok=True)
    for k, name in LOGOS.items():
        for suffix, tag in (('', 'app'), ('-installer', 'installer')):
            pngs = [os.path.join(png_dir, 'logo-%s%s-%d.png' % (name, suffix, s)) for s in SIZES]
            write_ico(pngs, os.path.join(BR, 'icons', 'Stellura-%s-%s.ico' % (k, tag)))
            shutil.copy(os.path.join(png_dir, 'logo-%s%s-512.png' % (name, suffix)), os.path.join(BR, 'png', 'Stellura-%s-%s-512.png' % (k, tag)))
    print('built icons in', os.path.join(BR, 'icons'))


def use(k):
    k = k.upper(); name = LOGOS[k]; act = os.path.join(BR, 'active'); os.makedirs(act, exist_ok=True)
    shutil.copy(os.path.join(BR, 'icons', 'Stellura-%s-app.ico' % k), os.path.join(act, 'stellura.ico'))
    shutil.copy(os.path.join(BR, 'icons', 'Stellura-%s-installer.ico' % k), os.path.join(act, 'stellura-setup.ico'))
    shutil.copy(os.path.join(BR, 'logo-%s.svg' % name), os.path.join(act, 'logo.svg'))
    shutil.copy(os.path.join(BR, 'png', 'Stellura-%s-app-512.png' % k), os.path.join(act, 'logo-512.png'))
    br = os.path.join(ROOT, 'static', 'brand'); os.makedirs(br, exist_ok=True)   # what the running app serves
    shutil.copy(os.path.join(act, 'stellura.ico'), os.path.join(br, 'stellura.ico'))
    shutil.copy(os.path.join(act, 'logo.svg'), os.path.join(br, 'logo.svg'))
    shutil.copy(os.path.join(act, 'logo-512.png'), os.path.join(br, 'logo-512.png'))
    print('the app now uses logo', k)


if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == 'build': build(sys.argv[2])
    elif len(sys.argv) >= 3 and sys.argv[1] == 'use': use(sys.argv[2])
    else: print(__doc__)

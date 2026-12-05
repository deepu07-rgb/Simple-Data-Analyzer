# Stellura logo and icons

Three logo options, each as an SVG, a 512 px PNG and two Windows icons:

| Option | Look | Files |
|---|---|---|
| **A — Constellation Bars** (the one in use) | purple tile, rising white bars joined by a teal line, gold star | `icons/Stellura-A-app.ico`, `icons/Stellura-A-installer.ico` |
| **B — S-Star** | dark navy tile, glowing gradient "S" with a gold sparkle | `icons/Stellura-B-*.ico` |
| **C — Orbit** | teal-indigo hexagon with an orbit ring around a white star | `icons/Stellura-C-*.ico` |

* `*-app.ico` — the icon for the **desktop shortcut**, Start menu and the program.
* `*-installer.ico` — the same logo with a green "install" arrow, for the **Setup .exe** file.
* `preview.png` — all options side by side, at real sizes, on light and dark.
* Each `.ico` holds 16, 24, 32, 48, 64, 128 and 256 px pictures, so it stays sharp at every Windows size.

## Choosing the logo

```bash
python3 tools/make_icons.py use B     # A, B or C
python3 tools/build.py                # rebuild the app page
```

This copies the chosen logo to `branding/active/` (used by the installer) and `static/brand/` (used by the app: header logo, browser-tab icon, Terms screen, desktop shortcut). Then rebuild the installer.

## Making the pictures again

The sources are the `*.svg` files in this folder.

```bash
NODE_PATH=/opt/node-tools/node_modules node tools/render_svg.js out_dir 1024 branding/logo-A-constellation.svg   # sizes: 1024 512 256 128 64 48 32 24 16
python3 tools/make_icons.py build out_dir
```

## Desktop icon without the installer

Double-click **Create Desktop Shortcut.bat** (next to `start.bat`). It puts a "Stellura" icon on the Desktop using `static/brand/stellura.ico`.

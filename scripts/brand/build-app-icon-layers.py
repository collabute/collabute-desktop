"""Builds the Liquid Glass layer of the app icon from public/logo.png.

The mark is one glass layer. Split into a disc and a tab, macOS drew a rim
and shadow on the tab's edge, and that showed as a grey seam across the white
where the two meet. The circle was fitted from the logo's edge (centre and
radius below); the tab outline is drawn as vector geometry on the same circle,
so the layer's edge stays clean.

Run from the repo root with Pillow and numpy installed, then run
scripts/brand/build-app-icon.sh.
"""
from PIL import Image, ImageDraw
import numpy as np
CX, CY, R = 2047.5, 2097.9, 1368.5          # fitted from public/logo.png
TOP, RIGHT = CY - R, CX + R                  # tab top and right edges sit on the circle
rgba = Image.open('public/logo.png').convert('RGBA')
bg = Image.new('RGBA', rgba.size, (0, 0, 0, 255)); bg.alpha_composite(rgba)
src = np.array(bg).astype(float); lum = src[..., :3].mean(axis=2)

# Fit the tab's bottom-right corner radius from its measured right edge.
white = lum > 200
samples = [(y, np.where(white[y, int(CX):])[0].max() + int(CX)) for y in range(1700, 2095, 5)
           if np.where(white[y, int(CX):])[0].size]
def err(rc):
    ccx, ccy = RIGHT - rc, CY - rc
    e = 0
    for y, x in samples:
        dy = y - ccy
        pred = RIGHT if dy <= 0 else (ccx + np.sqrt(max(rc * rc - dy * dy, 0)))
        e += (pred - x) ** 2
    return e
RC = min(range(200, 1100, 2), key=err)
print('corner radius', RC)

SS = 4  # supersample the vector tab for clean edges
size = rgba.size[0]
m = Image.new('L', (size * SS, size * SS), 0); d = ImageDraw.Draw(m)
d.rounded_rectangle([CX * SS, TOP * SS, RIGHT * SS, CY * SS], radius=RC * SS, fill=255,
                    corners=(False, False, True, False))
tab_alpha = np.array(m.resize((size, size), Image.LANCZOS)).astype(float) / 255

yy, xx = np.mgrid[0:size, 0:size] + 0.5
dist = np.hypot(xx - CX, yy - CY)
circle_alpha = np.clip(R - dist + 0.5, 0, 1)
# Under the tab, fill the disc from the mirrored lower-right quadrant (same dark
# grain) wherever the tab touches, so the logo's own anti-aliased tab edge can't
# show through as a light line along the curve. Not on the tab's left edge:
# the disc there is the white top of the gradient, and dark grain would draw a seam.
mirror_y = np.clip((2 * CY - yy).astype(int), 0, size - 1)
mirrored = src[mirror_y, xx.astype(int)]
under_tab = (tab_alpha > 0) & (xx > CX + 1)
disc_rgb = np.where(under_tab[..., None], mirrored[..., :3], src[..., :3])
# White tab over the disc ("over" compositing), as one layer.
mark_alpha = tab_alpha + circle_alpha * (1 - tab_alpha)
weight = (circle_alpha * (1 - tab_alpha))[..., None]
mark_rgb = (255.0 * tab_alpha[..., None] + disc_rgb * weight) / np.maximum(mark_alpha[..., None], 1e-6)

def place(rgb, alpha, path, mark_px=720, canvas=1024):
    out = np.zeros((size, size, 4)); out[..., :3] = rgb; out[..., 3] = alpha * 255
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8))
    half = R + 6
    img = img.crop((int(CX - half), int(CY - half), int(CX + half), int(CY + half))).resize((mark_px, mark_px), Image.LANCZOS)
    c = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0)); c.alpha_composite(img, ((canvas - mark_px) // 2,) * 2)
    c.save(path)
    return c
place(mark_rgb, mark_alpha, 'assets/icons/AppIcon.icon/Assets/mark.png')


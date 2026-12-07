"""tools/make_icon.py — JazzTown CityLifer: the app icon (art-deco sunburst, gold JT monogram, a stepped skyline).
Writes live/assets/icon.png (512), desktop/icon.png (512) and desktop/icon.ico (16..256). Prints ICON OK."""
import math, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
gold, gold2, ink, wine = (232, 194, 104, 255), (255, 211, 106, 255), (14, 11, 8, 255), (158, 27, 50, 255)
d.rounded_rectangle([24, 24, S - 24, S - 24], radius=150, fill=ink, outline=gold, width=18)
d.rounded_rectangle([64, 64, S - 64, S - 64], radius=120, outline=(232, 194, 104, 120), width=6)
cx, cy = S // 2, int(S * 0.62)
for i in range(19):   # the sunburst fan
    a = math.pi + i * math.pi / 18
    r0, r1 = 120, 470
    w = 10 if i % 2 else 4
    d.line([(cx + math.cos(a) * r0, cy + math.sin(a) * r0), (cx + math.cos(a) * r1, cy + math.sin(a) * r1)], fill=(232, 194, 104, 150 if i % 2 else 90), width=w)
d.pieslice([cx - 120, cy - 120, cx + 120, cy + 120], 180, 360, fill=wine)
# a stepped skyline along the bottom
x = 120; heights = [140, 210, 170, 300, 240, 360, 260, 190, 230, 150]
bw = (S - 240) // len(heights)
for h in heights:
    top = int(S * 0.86) - h
    d.rectangle([x, top, x + bw - 10, int(S * 0.86)], fill=(30, 24, 16, 255), outline=gold, width=4)
    for wy in range(top + 18, int(S * 0.86) - 20, 34):
        for wx in range(x + 12, x + bw - 22, 22): d.rectangle([wx, wy, wx + 10, wy + 14], fill=(255, 198, 107, 255) if (wx + wy) % 3 else (60, 50, 30, 255))
    x += bw
d.rectangle([110, int(S * 0.86), S - 110, int(S * 0.86) + 16], fill=gold)
font = None
for f in ('BOD_B.TTF', 'georgiab.ttf', 'georgia.ttf', 'times.ttf'):
    try: font = ImageFont.truetype(os.path.join('C:/Windows/Fonts', f), 330); break
    except OSError: continue
font = font or ImageFont.load_default()
tx = 'JT'; bb = d.textbbox((0, 0), tx, font=font); tw, th = bb[2] - bb[0], bb[3] - bb[1]
pos = (cx - tw // 2 - bb[0], int(S * 0.13) - bb[1])
d.text((pos[0] + 8, pos[1] + 8), tx, font=font, fill=(0, 0, 0, 200))
d.text(pos, tx, font=font, fill=gold2, stroke_width=6, stroke_fill=(120, 80, 20, 255))
out = im.resize((512, 512), Image.LANCZOS)
os.makedirs(os.path.join(ROOT, 'live', 'assets'), exist_ok=True); os.makedirs(os.path.join(ROOT, 'desktop'), exist_ok=True)
out.save(os.path.join(ROOT, 'live', 'assets', 'icon.png')); out.save(os.path.join(ROOT, 'desktop', 'icon.png'))
im.resize((256, 256), Image.LANCZOS).save(os.path.join(ROOT, 'desktop', 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('ICON OK live/assets/icon.png desktop/icon.png desktop/icon.ico')

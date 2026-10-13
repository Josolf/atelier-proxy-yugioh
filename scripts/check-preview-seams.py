"""Regression for white preview corners and right/bottom joins.

Run after: node scripts/bleed-e2e.mjs --edge --strips
The screenshot has guides hidden so their ink does not affect this check.
"""
from PIL import Image

image = Image.open("tmp/qa/edge-seam-preview.png").convert("RGB")
scale = image.width / 210
checked = 0
for row in range(3):
    for col in range(3):
        # Coordinates are in the A4 viewBox (210 × 297 mm). The preview grid
        # starts at 11.5 mm and uses 59 mm cards with a 3 mm gap.
        x, y = 11.5 + col * 62, 16.5 + row * 89
        # Across each join and inside every formerly clipped corner.
        for offset in [-.2, 0, .2]:
            points = [(x + 58.7 + offset, y + n) for n in range(2, 85)]
            points += [(x + n, y + 85.7 + offset) for n in range(2, 58)]
            for dx in [.35, 58.65]:
                for dy in [.15, 85.85]:
                    points.append((x + dx, y + dy))
            for px, py in points:
                pixel = image.getpixel((round(px * scale), round(py * scale)))
                assert not all(v > 245 for v in pixel), (row, col, px, py, pixel)
                checked += 1
print(f"PASS: {checked} non-white samples on right/bottom joins and all four corners of nine cards")

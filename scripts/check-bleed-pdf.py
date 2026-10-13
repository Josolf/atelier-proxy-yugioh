"""Check real image, bleed and cut geometry in exported and browser-printed PDFs."""
import pdfplumber

MM = 25.4 / 72
for filename, counts, tolerance in [
    ("tmp/qa/bleed-export.pdf", [9, 1], 0.001),
    ("tmp/qa/bleed-planche-01.pdf", [9], 0.001),
    ("tmp/qa/bleed-planche-02.pdf", [1], 0.001),
    ("tmp/qa/bleed-print.pdf", [9, 1], 0.15),
]:
    with pdfplumber.open(filename) as doc:
        assert len(doc.pages) == len(counts)
        for page, count in zip(doc.pages, counts):
            assert abs(page.width * MM - 210) < tolerance
            assert abs(page.height * MM - 297) < tolerance
            assert len(page.images) == count
            # Chromium represents SVG rectangles as rects; pdf-lib uses curves.
            shapes = page.rects + page.curves
            bleeds = [s for s in shapes if abs(s["width"] * MM - 61) < 0.03
                      and abs(s["height"] * MM - 88) < 0.03 and s.get("fill")]
            assert len(bleeds) == count, (filename, len(bleeds))
            for img, bleed in zip(page.images, sorted(bleeds, key=lambda s: (round(s["top"], 1), s["x0"]))):
                assert abs(img["width"] * MM - 59) < 0.03
                assert abs(img["height"] * MM - 86) < 0.03
                assert abs((img["x0"] - bleed["x0"]) * MM - 1) < 0.03
                assert abs((img["top"] - bleed["top"]) * MM - 1) < 0.03
                assert bleed["non_stroking_color"] in [(0, 0, 0), 0, (0,)]
            for i, b in enumerate(bleeds):
                for other in bleeds[i + 1:]:
                    assert b["x1"] < other["x0"] or other["x1"] < b["x0"] or b["bottom"] < other["top"] or other["bottom"] < b["top"]
        print(f"PASS {filename}: A4, {sum(counts)} unchanged 59x86 mm cards, 61x88 mm black bleed, no overlap")

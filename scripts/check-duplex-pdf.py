"""Measure real exported/Chromium PDFs, not just the layout functions."""
import pdfplumber

MM = 25.4 / 72
for filename, counts, flip, bleed, tolerance in [
    ("tmp/qa/duplex-export.pdf", [9, 9, 1, 1], "long", 1, .001),
    ("tmp/qa/duplex-planche-01.pdf", [9, 9], "long", 1, .001),
    ("tmp/qa/duplex-planche-02.pdf", [1, 1], "long", 1, .001),
    ("tmp/qa/duplex-short.pdf", [9, 9, 1, 1], "short", .5, .001),
    ("tmp/qa/duplex-print.pdf", [9, 9, 1, 1], "short", .5, .15),
]:
    with pdfplumber.open(filename) as doc:
        assert len(doc.pages) == len(counts)
        for n, (page, count) in enumerate(zip(doc.pages, counts)):
            assert abs(page.width * MM - 210) < tolerance
            assert abs(page.height * MM - 297) < tolerance
            assert len(page.images) == count, (filename, n, len(page.images))
            shapes = page.rects + page.curves
            ink = [s for s in shapes if abs(s["width"] * MM - 59 - 2 * bleed) < .03
                   and abs(s["height"] * MM - 86 - 2 * bleed) < .03 and s.get("fill")]
            assert len(ink) == count, (filename, n, len(ink))
            for img in page.images:
                assert abs(img["width"] * MM - 59) < .03
                assert abs(img["height"] * MM - 86) < .03
                # Match geometrically: back painting order is intentionally reflected.
                matches = [r for r in ink if abs((img["x0"] - r["x0"]) * MM - bleed) < .03
                           and abs((img["top"] - r["top"]) * MM - bleed) < .03]
                assert len(matches) == 1, (filename, n, img)
                assert matches[0]["non_stroking_color"] in [(0, 0, 0), 0, (0,)]
            if n % 2:
                for front, back in zip(doc.pages[n - 1].images, page.images):
                    # Registration should be accurate independently of A4 rounding.
                    x = (210 - back["x1"] * MM) if flip == "long" else back["x0"] * MM
                    y = (297 - back["bottom"] * MM) if flip == "short" else back["top"] * MM
                    assert abs(x - front["x0"] * MM) < .03, (filename, x)
                    assert abs(y - front["top"] * MM) < .03, (filename, y)
            elif "print" not in filename:
                assert all(img["srcsize"] == (2787, 4063) for img in page.images)
        print(f"PASS {filename}: A4, {counts}, exact 59x86 mm, bleed {bleed} mm, duplex {flip}, registration <0.03 mm")

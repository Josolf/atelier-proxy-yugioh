"""Read-only geometry verification of the generated end-to-end artifacts."""
import pdfplumber

for filename, expected in [
    ('output/pdf/deck-decouverte-v2.pdf', [9]),
    ('tmp/qa/print-v2.pdf', [9]),
    ('tmp/qa/print-path.pdf', [9, 4]),
    ('tmp/qa/variants-600.pdf', [9]),
]:
    with pdfplumber.open(filename) as doc:
        assert len(doc.pages) == len(expected), filename
        for page, count in zip(doc.pages, expected):
            mm = 25.4 / 72
            # Chromium rounds its A4 media box to integer layout units. Card
            # geometry is checked separately to a tighter 0.03 mm tolerance.
            paper_tolerance = 0.15 if 'print-' in filename else 0.001
            assert abs(page.width * mm - 210) < paper_tolerance
            assert abs(page.height * mm - 297) < paper_tolerance
            assert len(page.images) == count, (filename, len(page.images))
            for i, image in enumerate(page.images):
                assert abs(image['width'] * mm - 59) < 0.03, image
                assert abs(image['height'] * mm - 86) < 0.03, image
                for other in page.images[i+1:]:
                    assert (image['x1'] <= other['x0'] or other['x1'] <= image['x0']
                            or image['y1'] <= other['y0'] or other['y1'] <= image['y0'])
        print(f'PASS: {filename}: A4, {sum(expected)} cards 59 x 86 mm, no overlap.')

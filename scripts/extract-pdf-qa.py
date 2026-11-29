import json
import sys
from pathlib import Path
from pypdf import PdfReader
from pypdf.generic import ContentStream

# Usage: python scripts/extract-pdf-qa.py chemin/vers/decks-regroupes.pdf
reader = PdfReader(sys.argv[1])
target = Path('tmp/pdfs/lag-qa')
target.mkdir(parents=True, exist_ok=True)
manifest = []
for index, page in enumerate(reader.pages):
    names = [args[0] for args, op in ContentStream(page.get_contents(), reader).operations if op == b'Do']
    for number, name in enumerate(names[8::9]):
        image = page.images[name]
        path = target / f'page-{index}-card-{number}.png'
        image.image.save(path)
        manifest.append({'page': index, 'path': str(path), 'key': f'{index}-{number}'})
(target / 'manifest.json').write_text(json.dumps(manifest))
print('Extracted', len(manifest), 'full-resolution card images')

from pathlib import Path
from PIL import Image, ImageChops, ImageStat
root = Path('tmp/pdfs/lag-qa')
sheet = Image.new('RGB', (850 * 2, 1200 * 2), 'white')
for i in range(1, 5):
    after = Image.open(root / f'after-{i}.png').convert('RGB')
    before = Image.open(root / f'before-{i}.png').convert('RGB')
    diff = ImageChops.difference(before, after)
    print('page', i, 'mean RGB error', ImageStat.Stat(diff).mean, 'bbox', diff.getbbox())
    sheet.paste(after, (((i-1)%2)*850, ((i-1)//2)*1200))
sheet.save(root / 'comparison.png')

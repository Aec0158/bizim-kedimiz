"""Join two unmodified Playwright phone captures for the implementation report."""
from pathlib import Path
from PIL import Image
for game in ('xox', 'kule', 'yumak'):
    left = Image.open(Path(f'test-results/ortak-{game}-oyun-ahmet.png')).convert('RGB')
    right = Image.open(Path(f'test-results/ortak-{game}-oyun-eda.png')).convert('RGB')
    combined = Image.new('RGB', (left.width + right.width, max(left.height, right.height)))
    combined.paste(left, (0, 0))
    combined.paste(right, (left.width, 0))
    combined.save(f'test-results/ortak-{game}.png')

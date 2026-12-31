"""Turns the renders in studio/out into the WebP files the site uses."""
import glob, os
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
source, target = f'{here}/out', f'{here}/../public/images'
os.makedirs(target, exist_ok=True)

def save(path, name, widths):
    image = Image.open(path).convert('RGB')
    for w in widths:
        image.resize((w, round(image.height * w / image.width)), Image.LANCZOS).save(f'{target}/{name}-{w}.webp', quality=84, method=6)

for path in glob.glob(f'{source}/[px]-*.png'):
    save(path, os.path.basename(path)[2:-4], (500, 1000))
for path in glob.glob(f'{source}/t-*.png'):
    save(path, os.path.basename(path)[2:-4] + '-tall', (700,))
if os.path.exists(f'{source}/campaign.png'):
    save(f'{source}/campaign.png', 'campaign', (1000, 2000))

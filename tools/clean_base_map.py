"""Build the web base map from the source PNG and blank out the baked-in IMPORTANT NOTES box (bottom-left);
the legend stays on the map."""
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
SRC = 'source/FINAL_METRO MANILA BUS MAP.png'
OUT = 'assets/map.webp'
im = Image.open(SRC).convert('RGB')
w, h = im.size
half = im.resize(((w + 1) // 2, (h + 1) // 2), Image.LANCZOS)
hw, hh = half.size
d = ImageDraw.Draw(half)
# baked important notes box (bottom-left)
d.rectangle([150, 7290, 1710, 7910], fill=(255, 255, 255))
half.save(OUT, 'WEBP', quality=90, method=6)
print('cleaned map saved', half.size)

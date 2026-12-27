"""Build web assets (base map + per-route highlight cutouts) from the source PNG."""
from PIL import Image, ImageFilter, ImageDraw
import numpy as np, json, os, sys, time
from pathlib import Path
Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'source' / 'FINAL_METRO MANILA BUS MAP.png'
OUT = ROOT / 'assets'
ROUTES_DIR = OUT / 'routes'
ROUTES_DIR.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- route table
# code, name, via, swatch (legend) color, map base color, extra map colors
ROUTES = [
 ('1',  'EDSA CAROUSEL', '', '#ee2126', (238,30,36), []),
 ('2',  'TAYTAY - QUIAPO', '', '#72dce0', (114,220,224), [(114,205,224)]),
 ('3',  'ANTIPOLO - CUBAO', '', '#2eb24c', (47,178,77), []),
 ('6',  'SAPANG PALAY - PITX', '', '#00b45d', (35,180,94), []),
 ('6A', 'SAPANG PALAY - NIA', '', '#67a06f', (103,160,111), []),
 ('7',  'SM FAIRVIEW - PITX', '', '#4c08b3', (103,23,195), []),
 ('8',  'ANGAT - DIVISORIA', '', '#9e2344', (158,35,68), []),
 ('9',  'ANGAT - MONUMENTO', '', '#546c4d', (84,108,76), []),
 ('10', 'AYALA - ALABANG', '', '#b0ee4b', (176,238,75), []),
 ('11', 'LRT/AYALA - BALIBAGO', '', '#efa900', (239,169,0), []),
 ('12', 'LRT/AYALA - BIÑAN', '', '#ac7747', (172,119,71), []),
 ('14', 'BALAGTAS - PITX', '', '#ffcb75', (252,203,117), []),
 ('15', 'BGC - ALABANG', '', '#006116', (13,99,24), []),
 ('18', 'SM NORTH - BGC - PITX', '', '#ffe4b7', (253,228,184), []),
 ('19', 'S. PALAY - STA. CRUZ', 'via Marilao Exit, Muzon', '#996e3a', (153,110,58), []),
 ('21', 'S. PALAY - STA. CRUZ', 'via Bocaue Exit, Sta. Maria', '#c6b5d5', (198,181,213), []),
 ('23', 'ALABANG - PITX/LAWTON', 'via Zapote, Coastal Rd', '#737373', (115,115,115), []),
 ('24', 'ALABANG - LAWTON', 'via SSH, Quirino Ave', '#aa1919', (170,25,25), []),
 ('26', 'CAVITE CITY - PITX', '', '#9870ad', (152,111,173), []),
 ('27', 'DASMARIÑAS - PITX/LAWTON', '', '#4c08b3', (18,45,179), []),
 ('28', 'NAIC - PITX', '', '#fbaa1e', (251,170,30), []),
 ('30', 'BALIBAGO - PITX', '', '#ee5b21', (238,92,34), []),
 ('31', 'TRECE MARTIRES - PITX', '', '#ed4592', (237,69,142), []),
 ('32', 'GEN. MARIANO ALVAREZ - PITX', '', '#216400', (33,100,0), []),
 ('33', 'NORTH EDSA - FAIRVIEW', '', '#500088', (80,1,136), []),
 ('37', 'VGC - MONUMENTO', '', '#44b4e7', (68,180,231), []),
 ('39', 'PACITA - MARKET MARKET', '', '#d5e7a9', (213,231,169), []),
 ('40', 'BUENDIA - ALABANG', 'via Mantrade Ibabaw, Ayala', '#e60000', (230,9,2), []),
 ('42', 'MARILAO - AYALA', '', '#ff784b', (251,120,75), []),
 ('45', 'BUENDIA - FTI', 'via Ayala', '#103100', (20,52,5), []),
 ('48', 'PACITA - LAWTON', '', '#803838', (129,57,57), []),
 ('55', 'LANCASTER - PITX', '', '#000000', (0,0,0), []),
 ('59', 'CUBAO - DASMARIÑAS', 'via SLEX, Carmona', '#cc6d6d', (204,109,109), []),
 ('64', 'STA. MARIA - SM NORTH', 'via A. Bonifacio, Quezon Ave', '#1c6695', (28,102,149), []),
 ('65', 'ANTIPOLO - PITX', 'via C-5, Ortigas Ave', '#00c380', (39,195,128), [(0,191,99)]),
 ('AP', 'ANTIPOLO - PITX', 'via C-6, Barkadahan', '#6b7722', (107,119,34), []),
 ('DA', 'DASMARIÑAS - AYALA', '', '#004098', (16,63,152), []),
 ('KA', 'KAWIT - ALABANG', 'via SM Bacoor, Longos', '#bc3c3c', (188,60,60), []),
 ('TA', 'TRECE MARTIRES - ONE AYALA', '', '#ed4592', (237,69,142), [(249,101,133),(226,121,146)]),
 ('TF', 'TIMOG - FAIRVIEW', 'via East Ave, Commonwealth Ave', '#4a3b73', (74,59,115), []),
]
WATER = np.array([169.0,171.0,178.0]); ALPHA_W = 2.0/7.0
def blend(rgb):
    b = np.array(rgb, dtype=float)
    return tuple(int(round(v)) for v in ((1-ALPHA_W)*b + ALPHA_W*WATER))

# materials per route (base + watermark blend + extras + blends of extras)
mats = {}
for code,name,via,sw,base,extras in ROUTES:
    cols = {tuple(base), blend(base)}
    for e in extras:
        cols.add(tuple(e)); cols.add(blend(e))
    mats[code] = sorted(cols)


def _hex_to_rgb(hexstr):
    h = hexstr.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

HALO_PAD = 6
HALO_DARK = (18, 15, 45)

def add_halo(img, swatch_hex):
    """Bake a soft coloured glow + subtle dark outline around the cutout."""
    img = img.convert('RGBA')
    w, h = img.size
    arr = np.asarray(img)
    A = Image.fromarray(arr[:, :, 3], 'L')
    glow_a = A.filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(2.0))
    line_a = A.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.9))
    W2, H2 = w + 2 * HALO_PAD, h + 2 * HALO_PAD
    cr, cg, cb = _hex_to_rgb(swatch_hex)
    def layer(color, alpha_img, mult):
        lay = Image.new('RGBA', (W2, H2), color + (0,))
        a = Image.new('L', (W2, H2), 0)
        a.paste(alpha_img, (HALO_PAD, HALO_PAD))
        a = a.point(lambda v: int(v * mult))
        lay.putalpha(a)
        return lay
    glow = layer((cr, cg, cb), glow_a, 0.38)
    outline = layer(HALO_DARK, line_a, 0.58)
    base_layer = Image.alpha_composite(glow, outline)
    orig = Image.new('RGBA', (W2, H2), (0, 0, 0, 0))
    orig.paste(img, (HALO_PAD, HALO_PAD))
    return Image.alpha_composite(base_layer, orig)

t0=time.time()
im = Image.open(SRC).convert('RGB')
W0,H0 = im.size
arr = np.asarray(im)
H,W,_ = arr.shape
enc = (arr[:,:,0].astype(np.uint32)<<16)|(arr[:,:,1].astype(np.uint32)<<8)|arr[:,:,2].astype(np.uint32)
print('loaded', W, H, 'in', round(time.time()-t0,1),'s', flush=True)

# ---------------------------------------------------------------- LUT assignment
codes = [r[0] for r in ROUTES]
code2idx = {c:i+1 for i,c in enumerate(codes)}
# materials used for LUT (skip 23 and 55, handled spatially)
lut_mats = []
for code in codes:
    if code in ('23','55'): continue
    for c in mats[code]:
        lut_mats.append((code,c))
def dist(a,b): return ((a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2)**0.5
lut = np.zeros(1<<24, dtype=np.uint8)
vals, counts = np.unique(enc, return_counts=True)
for c,n in zip(vals,counts):
    if n < 100: continue
    c=int(c); col=((c>>16)&255,(c>>8)&255,c&255)
    ds = sorted((dist(col,m[1]), m[0]) for m in lut_mats)
    d0, code0 = ds[0]
    if d0 > 4: continue
    # nearest non-pink
    if code0 in ('31','TA'):
        pink_near = [d for d,cc in ds if cc in ('31','TA') and d <= d0+1.5]
        if not pink_near: continue
        other = [d for d,cc in ds if cc not in ('31','TA')]
        # TA has extra colors that are exclusive: decide by which route owns nearest material
        nearest_codes = {cc for d,cc in ds if d <= d0+0.01}
        if 'TA' in nearest_codes and '31' not in nearest_codes:
            # could be an extra TA color (if far from pink base mats)
            pass
        else:
            nearest_codes = {'PINK'}
        if other and other[0] <= d0 + 1.5:
            continue
        if 'TA' in nearest_codes and 'PINK' not in nearest_codes:
            lut[c] = code2idx['TA']
        else:
            lut[c] = code2idx['31']
    else:
        d1, code1 = ds[1]
        if d1 - d0 <= 4 and code1 not in ('31','TA'):
            continue
        # if second nearest is pink route but next non-pink is far, still fine
        lut[c] = code2idx[code0]
labels = lut[enc]
del lut, enc
print('labels built', round(time.time()-t0,1),'s', flush=True)

# Exclusions (title, compass, legend panel, notes box)
labels[:1700, :5600] = 0
labels[:3200, 7900:] = 0
labels[11800:, 6000:] = 0
labels[14500:, :3600] = 0

# ---------------------------------------------------------------- custom route 23 (grey)
idx23 = code2idx['23']
labels[labels==idx23] = 0
m23 = np.zeros((H,W), dtype=bool)
for r,g,b in [(115,115,115),(130,131,133)]:
    m23 |= (arr[:,:,0]==r)&(arr[:,:,1]==g)&(arr[:,:,2]==b)
roi = np.zeros((H,W), dtype=bool)
roi[7800:13300, 2500:7300] = True
m23 &= roi
m23 &= (labels==0)
m23[:1700,:5600]=False; m23[11800:,6000:]=False; m23[14500:,:3600]=False
labels[m23] = idx23

# ---------------------------------------------------------------- custom route 55 (black line via morphology)
idx55 = code2idx['55']
labels[labels==idx55] = 0
x0,y0,x1,y1 = 1600,10400,3300,13400
sub = arr[y0:y1, x0:x1]
mx = sub.max(axis=2); mn = sub.min(axis=2)
dark = (mx < 110) & ((mx-mn) < 25)
mi = Image.fromarray((dark*255).astype(np.uint8), 'L')
er = mi.filter(ImageFilter.MinFilter(19)).filter(ImageFilter.MaxFilter(19))
m55roi = np.asarray(er) > 128
labels[y0:y1, x0:x1][m55roi] = idx55
print('custom 23/55 done', round(time.time()-t0,1),'s', flush=True)

# ---------------------------------------------------------------- helper: pink split
pink_i = code2idx['31']; ta_i = code2idx['TA']
def route_mask(code):
    if code == '31':
        m = (labels==pink_i)
        ys,xs = np.nonzero(m)
        # shared south + 31 badges; computed lazily below via full mask
        out = m.copy()
        # zero everything north of split except the two 31 badge boxes
        out[:10780, :] = False
        out[10670:10770, 3000:3120] |= m[10670:10770, 3000:3120]
        out[8145:8235, 3770:3860] |= m[8145:8235, 3770:3860]
        return out
    if code == 'TA':
        out = (labels==pink_i) | (labels==ta_i)
        # drop 31's badge boxes
        out[10670:10770, 3000:3120] = False
        out[8145:8235, 3770:3860] = False
        return out
    return labels==code2idx[code]

# ---------------------------------------------------------------- base map (half res)
half_w, half_h = (W+1)//2, (H+1)//2
base_path = OUT / 'map.webp'
im_half = im.resize((half_w, half_h), Image.LANCZOS)
# blank out the baked-in LEGEND panel (bottom-right) and IMPORTANT NOTES box (bottom-left);
# both are rendered as UI panels in the app instead.
_d = ImageDraw.Draw(im_half)
_d.rectangle([2970, 5800, half_w, half_h], fill=(255, 255, 255))
_d.rectangle([150, 7290, 1710, 7910], fill=(255, 255, 255))
im_half.save(base_path, 'WEBP', quality=90, method=6)
print('base map', base_path, base_path.stat().st_size, round(time.time()-t0,1),'s', flush=True)

# ---------------------------------------------------------------- per-route cutouts
meta_routes = []
for i,(code,name,via,sw,base,extras) in enumerate(ROUTES):
    t1=time.time()
    mask = route_mask(code)
    ys,xs = np.nonzero(mask)
    if len(xs)==0:
        print('WARNING empty mask', code); continue
    bx0,bx1,by0,by1 = int(xs.min()), int(xs.max())+1, int(ys.min()), int(ys.max())+1
    # pad
    bx0=max(0,bx0-6); by0=max(0,by0-6); bx1=min(W,bx1+6); by1=min(H,by1+6)
    mcrop = mask[by0:by1, bx0:bx1]
    # close small holes (badge digits etc.) then dilate 3px for anti-aliased edge coverage
    mi = Image.fromarray((mcrop*255).astype(np.uint8), 'L')
    # opening (drop 1-4px stray specks), closing (fill badge digits/holes), then dilate edge
    mi = mi.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    mi = mi.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(13))
    mi = mi.filter(ImageFilter.MaxFilter(7))
    # downscale to half res
    hx0, hy0 = bx0//2, by0//2
    hx1, hy1 = (bx1+1)//2, (by1+1)//2
    mh = mi.resize((hx1-hx0, hy1-hy0), Image.BOX)
    alpha = np.asarray(mh)
    # trim alpha==0 margins
    ays, axs = np.nonzero(alpha > 4)
    if len(axs)==0:
        print('WARNING empty half mask', code); continue
    ax0, ax1, ay0, ay1 = int(axs.min()), int(axs.max())+1, int(ays.min()), int(ays.max())+1
    pad=2
    ax0=max(0,ax0-pad); ay0=max(0,ay0-pad); ax1=min(alpha.shape[1],ax1+pad); ay1=min(alpha.shape[0],ay1+pad)
    alpha_c = alpha[ay0:ay1, ax0:ax1]
    rgb = np.asarray(im_half)[hy0+ay0:hy0+ay1, hx0+ax0:hx0+ax1]
    rgba = np.dstack([rgb, alpha_c])
    cutout = add_halo(Image.fromarray(rgba, 'RGBA'), sw)
    fname = code.replace(' ','') + '.webp'
    cutout.save(ROUTES_DIR / fname, 'WEBP', lossless=True, quality=100, method=6)
    mx = hx0 + ax0 - HALO_PAD; my = hy0 + ay0 - HALO_PAD
    mw = (ax1 - ax0) + 2 * HALO_PAD; mh_ = (ay1 - ay0) + 2 * HALO_PAD
    if mx < 0 or my < 0 or mx + mw > half_w or my + mh_ > half_h:
        raise SystemExit(f'cutout out of bounds for {code}: {mx},{my},{mw},{mh_}')
    meta_routes.append({
        'code': code, 'name': name, 'via': via, 'color': sw,
        'file': 'assets/routes/'+fname,
        'x': mx, 'y': my, 'w': mw, 'h': mh_,
        'pixels': int(len(xs)),
    })
    print(f'{code:>3} cutout {(ax1-ax0)}x{(ay1-ay0)} {(ROUTES_DIR/fname).stat().st_size//1024}KB  {round(time.time()-t1,1)}s', flush=True)

# ---------------------------------------------------------------- metadata json/js
data = {
    'title': 'Greater Manila Area City Bus System',
    'subtitle': 'As of December 2026',
    'map': {'file': 'assets/map.webp', 'width': half_w, 'height': half_h},
    'routes': meta_routes,
}
with open(OUT/'routes.json','w',encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, indent=1)
with open(OUT/'routes.js','w',encoding='utf-8') as f:
    f.write('window.MAP_DATA = ')
    json.dump(data, f, ensure_ascii=False, separators=(',',':'))
    f.write(';\n')
print('DONE in', round(time.time()-t0,1),'s; total routes', len(meta_routes))

from PIL import Image, ImageDraw, ImageFilter
import numpy as np, json, os
from pathlib import Path
ROOT=Path('.')
os.makedirs('assets/labels', exist_ok=True)
base=Image.open('assets/map.webp').convert('RGB'); arr=np.asarray(base); H,W,_=arr.shape
data=json.load(open('assets/route-stops.json',encoding='utf-8'))
routes_meta=json.load(open('assets/routes.json',encoding='utf-8'))['routes']
code2color={r['code']:r['color'] for r in routes_meta}
def rounded_mask(w,h,r):
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).rounded_rectangle([0,0,w-1,h-1],radius=min(r,max(1,w//2),max(1,h//2)),fill=255); return m
labels={}
for code,rows in data['routes'].items():
    # unique boxes
    boxes=[]
    for r in rows:
        b=r['box']; key=(round(b[0]/4),round(b[1]/4),round(b[2]/4),round(b[3]/4))
        if not any(key==k for k in [b_[4] for b_ in boxes]):
            boxes.append([b[0],b[1],b[2],b[3],key])
    # merge boxes with very high overlap? keep all; dedupe exact-ish
    uniq=[]
    for b in boxes:
        if any(abs(b[0]-u[0])<6 and abs(b[1]-u[1])<6 for u in uniq): continue
        uniq.append(b)
    pad=6
    x0=max(0,min(int(b[0]-pad) for b in uniq)); y0=max(0,min(int(b[1]-pad) for b in uniq))
    x1=min(W,max(int(b[0]+b[2]+pad) for b in uniq)); y1=min(H,max(int(b[1]+b[3]+pad) for b in uniq))
    if x1<=x0 or y1<=y0: continue
    w=x1-x0; h=y1-y0
    # start with transparent; draw each box
    canvas_rgb=np.zeros((h,w,3),dtype=np.uint8)
    canvas_a=np.zeros((h,w),dtype=np.uint8)
    for b in uniq:
        bx0=max(0,int(b[0]-pad)); by0=max(0,int(b[1]-pad)); bx1=min(W,int(b[0]+b[2]+pad)); by1=min(H,int(b[1]+b[3]+pad))
        bw=bx1-bx0; bh=by1-by0
        if bw<=0 or bh<=0: continue
        crop=arr[by0:by1,bx0:bx1].copy()
        mx=crop.max(axis=2).astype(int); mn=crop.min(axis=2).astype(int)
        is_bg=(mn>222)&((mx-mn)<18)
        # highlight fill yellow; keep non-background pixels (text/colored labels)
        crop[is_bg]=[255,226,96]
        mask=np.asarray(rounded_mask(bw,bh,10))>128
        # round corners become transparent
        tx0=bx0-x0; ty0=by0-y0
        region_a=canvas_a[ty0:ty0+bh, tx0:tx0+bw]
        region_rgb=canvas_rgb[ty0:ty0+bh, tx0:tx0+bw]
        region_a[mask]=255
        region_rgb[mask]=crop[mask]
    img=Image.fromarray(np.dstack([canvas_rgb,canvas_a]),'RGBA')
    fname=f'{code}.webp'; img.save(f'assets/labels/{fname}','WEBP',lossless=True,quality=100,method=6)
    labels[code]={'file':f'assets/labels/{fname}','x':x0,'y':y0,'w':w,'h':h}
    print(code, w,h, f"{os.path.getsize(f'assets/labels/{fname}')//1024}KB")
data['labels']=labels
json.dump(data, open('assets/route-stops.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
with open('assets/route-stops.js','w',encoding='utf-8') as f:
    f.write('window.ROUTE_STOPS = '); json.dump(data,f,ensure_ascii=False,separators=(',',':')); f.write(';\n')
print('done')

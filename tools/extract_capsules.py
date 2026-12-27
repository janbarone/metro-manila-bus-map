from PIL import Image, ImageDraw
import numpy as np, json, time
Image.MAX_IMAGE_PIXELS = None
MAP='assets/map.webp'
im=Image.open(MAP).convert('RGB')
arr=np.asarray(im)
H,W,_=arr.shape
mx=arr.max(axis=2); mn=arr.min(axis=2)
light=(arr.min(axis=2)>242)&((mx-mn)<8)
# RLE of light runs
row_start=np.zeros(H+1,dtype=np.int64)
runs=[]
for y in range(H):
    row=light[y]
    d=np.flatnonzero(np.diff(np.concatenate(([0],row.view(np.int8),[0]))))
    row_start[y]=len(runs)
    for s,e in zip(d[0::2],d[1::2]):
        runs.append((y,int(s),int(e)))
row_start[H]=len(runs)
n=len(runs); parent=list(range(n))
def find(a):
    while parent[a]!=a:
        parent[a]=parent[parent[a]]; a=parent[a]
    return a
def union(a,b):
    ra,rb=find(a),find(b)
    if ra!=rb: parent[rb]=ra
for y in range(1,H):
    p0,p1=int(row_start[y-1]),int(row_start[y]); c0,c1=int(row_start[y]),int(row_start[y+1])
    if p0==p1 or c0==c1: continue
    prev=runs[p0:p1]; j=0
    for ci in range(c0,c1):
        _,s,e=runs[ci]
        while j<len(prev) and prev[j][2]<=s: j+=1
        k=j
        while k<len(prev) and prev[k][1]<e:
            union(ci,p0+k); k+=1
bg=find(0)
from collections import defaultdict
comps=defaultdict(lambda: {'x0':10**9,'x1':-1,'y0':10**9,'y1':-1,'area':0,'sx':0,'sy':0})
for i,(y,s,e) in enumerate(runs):
    r=find(i)
    if r==bg: continue
    c=comps[r]; L=e-s; c['area']+=L
    c['x0']=min(c['x0'],s); c['x1']=max(c['x1'],e-1); c['y0']=min(c['y0'],y); c['y1']=max(c['y1'],y)
    c['sx'] += L*(s+e-1)/2; c['sy'] += L*y
caps=[]
def in_excluded(x,y):
    return (x<2800 and y<850) or (x>3950 and y<1600) or (x>3000 and y>5900) or (x<1800 and y>7250)
for c in comps.values():
    w=c['x1']-c['x0']+1; h=c['y1']-c['y0']+1
    if w<=0 or h<=0: continue
    area=c['area']; fill=area/(w*h)
    mn_,mx_=min(w,h),max(w,h); aspect=mx_/max(1,mn_)
    if not (50<=area<=5200 and 3<=mn_<=36 and 16<=mx_<=250 and fill>=0.55): continue
    if aspect<1.55 and area>2200: continue
    cx=c['sx']/area; cy=c['sy']/area
    if in_excluded(cx,cy): continue
    # require a mostly dark/black outline just outside the white interior (rejects badge-digit holes & gaps)
    x0,y0,x1,y1=c['x0'],c['y0'],c['x1'],c['y1']
    px0=max(0,x0-4); py0=max(0,y0-4); px1=min(W-1,x1+4); py1=min(H-1,y1+4)
    ring = arr[py0:py1+1, px0:px1+1]
    inner = np.zeros(ring.shape[:2], bool)
    inner[(y0-py0):(y1-py0+1), (x0-px0):(x1-px0+1)] = True
    ring_px = ring[~inner]
    if len(ring_px):
        dark_frac = float((ring_px.max(axis=1) < 110).mean())
        if dark_frac < 0.45: continue
    # center coordinates may extend; filter obvious long thin badge gaps? keep; orientation by bbox
    caps.append({'x0':c['x0'],'x1':c['x1'],'y0':c['y0'],'y1':c['y1'],'w':w,'h':h,'area':area,'fill':round(fill,2),'cx':round(cx,1),'cy':round(cy,1)})
caps.sort(key=lambda c:(c['y0'],c['x0']))
print('capsules',len(caps))
json.dump(caps, open('tools/capsules.json','w',encoding='utf-8'), indent=0)
# overlay
pi=im.copy(); d=ImageDraw.Draw(pi)
for c in caps:
    d.rectangle([c['x0'],c['y0'],c['x1'],c['y1']], outline=(255,0,0), width=2)
pi.resize((1367,1996), Image.LANCZOS).save('C:/Users/Jan/AppData/Local/Temp/capsules_overlay.png')
for name,box in [('center',(1200,3300,2600,5200)),('south',(900,5100,2300,7200))]:
    pi.crop(box).save(f'C:/Users/Jan/AppData/Local/Temp/capsules_{name}.png')
# print examples
for c in caps[:15]: print(c)

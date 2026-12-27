from PIL import Image, ImageDraw, ImageFilter
import numpy as np, json, math, time
from collections import defaultdict
ROOT='.'
OUT='assets/symbols'
import os; os.makedirs(OUT, exist_ok=True)
im=Image.open('assets/map.webp').convert('RGB')
arr=np.asarray(im); H,W,_=arr.shape
mx=arr.max(axis=2); mn=arr.min(axis=2)
def excluded(cx,cy):
    return (cx<2800 and cy<850) or (cx>3950 and cy<1600) or (cx>3000 and cy>5900) or (cx<1800 and cy>7250)
def rle_components(binary, min_area=1):
    row_start=np.zeros(H+1,dtype=np.int64); runs=[]
    for y in range(H):
        row=binary[y]
        d=np.flatnonzero(np.diff(np.concatenate(([0],row.view(np.int8),[0]))))
        row_start[y]=len(runs)
        for s,e in zip(d[0::2],d[1::2]): runs.append((y,int(s),int(e)))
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
    comps=defaultdict(lambda:[10**9,-1,10**9,-1,0])
    for i,(y,s,e) in enumerate(runs):
        r=find(i); c=comps[r]
        c[0]=min(c[0],s); c[1]=max(c[1],e-1); c[2]=min(c[2],y); c[3]=max(c[3],y); c[4]+=e-s
    return [(c[0],c[1],c[2],c[3],c[4]) for c in comps.values() if c[4]>=min_area]
print('map',W,H)

# ---------- badge boxes (connecting stops) from dark outline components ----------
dark=(mx<80)
dark_comps=rle_components(dark,200)
print('dark comps', len(dark_comps))
def has_badge_square(x0,x1,y0,y1):
    # find a solid colored component inside bbox with min dim >=40, area>=1500
    sub=arr[y0:y1+1,x0:x1+1]
    s=mx[y0:y1+1,x0:x1+1]-mn[y0:y1+1,x0:x1+1]
    col=(s>45)&(sub.max(axis=2)>80)
    # simple downsample check: find rows/cols or use flood fill on col via BFS on small crop
    ys,xs=np.nonzero(col)
    if len(xs)<400: return False
    # BFS components on crop coordinates
    pts=set(zip(xs.tolist(),ys.tolist()))
    while pts:
        p=pts.pop(); stack=[p]; minx=maxx=p[0]; miny=maxy=p[1]; n=0
        while stack:
            x,y=stack.pop(); n+=1
            if x<minx: minx=x
            if x>maxx: maxx=x
            if y<miny: miny=y
            if y>maxy: maxy=y
            for dx in (-1,0,1):
                for dy in (-1,0,1):
                    q=(x+dx,y+dy)
                    if q in pts:
                        pts.remove(q); stack.append(q)
        dimx=maxx-minx+1; dimy=maxy-miny+1; dim=min(dimx,dimy)
        if 24<=dim and max(dimx,dimy)<=66 and n>=450 and n/(dimx*dimy)>=0.5:
            return True
    return False
badge_boxes=[]
for x0,x1,y0,y1,area in dark_comps:
    w=x1-x0+1; h=y1-y0+1
    if excluded((x0+x1)/2,(y0+y1)/2): continue
    if not (50<=w<=560 and 34<=h<=260 and area>=600 and area/(w*h)<0.38): continue
    if has_badge_square(x0,x1,y0,y1):
        badge_boxes.append({'x0':x0,'x1':x1,'y0':y0,'y1':y1,'w':w,'h':h})
# merge boxes that are duplicates/overlapping (multiple dark components around same box unlikely)
badge_boxes.sort(key=lambda b:(b['y0'],b['x0']))
print('badge boxes', len(badge_boxes))
for b in badge_boxes[:8]: print(' ',b)

# ---------- enclosed white components for circles & capsules ----------
light=(arr.min(axis=2)>242)&((mx-mn)<8)
white_comps=rle_components(light,40)
# background component is huge; skip area>30000
enclosed=[c for c in white_comps if c[4]<=30000]
print('enclosed white comps', len(enclosed))
# capsules from tools/capsules.json (already filtered)
caps=json.load(open('tools/capsules.json',encoding='utf-8'))
# origin circles: circular enclosed whites, surrounded by colored/dark ring
circles=[]
for x0,x1,y0,y1,area in enclosed:
    w=x1-x0+1; h=y1-y0+1
    if excluded((x0+x1)/2,(y0+y1)/2): continue
    if not (18<=w<=52 and 18<=h<=52 and 0.72<=w/h<=1.38 and 220<=area<=1500): continue
    fill=area/(w*h)
    if not (0.45<=fill<=0.9): continue
    # ring check: expand 4px, count non-white non-background colored/dark pixels
    rx0=max(0,x0-4); rx1=min(W-1,x1+4); ry0=max(0,y0-4); ry1=min(H-1,y1+4)
    ring=arr[ry0:ry1+1,rx0:rx1+1].reshape(-1,3)
    # exclude interior white? count pixels dark or saturated
    sat=(ring.max(axis=1)-ring.min(axis=1)>35)|(ring.max(axis=1)<100)
    frac=float(sat.mean())
    if frac<0.35: continue
    # not inside a badge box
    cx=(x0+x1)/2; cy=(y0+y1)/2
    inside=False
    for b in badge_boxes:
        if b['x0']<=cx<=b['x1'] and b['y0']<=cy<=b['y1']: inside=True; break
    if inside: continue
    circles.append({'x0':x0,'x1':x1,'y0':y0,'y1':y1,'w':w,'h':h,'area':area,'fill':round(fill,2),'cx':cx,'cy':cy})
print('origin circles', len(circles))
for c in circles[:25]: print(' ', (round(c['cx']),round(c['cy'])), c['w'],c['h'],c['area'],c['fill'])

# ---------- colored icon clusters (base + watermark-blend colours) ----------
def color_components(rgbs, tol=10, dilate=4, min_area=150):
    m=np.zeros((H,W),bool)
    for (r,g,b) in rgbs:
        m |= (np.abs(arr[:,:,0].astype(int)-r)<=tol)&(np.abs(arr[:,:,1].astype(int)-g)<=tol)&(np.abs(arr[:,:,2].astype(int)-b)<=tol)
    mi=Image.fromarray((m*255).astype(np.uint8),'L')
    if dilate>0: mi=mi.filter(ImageFilter.MaxFilter(2*dilate+1))
    mm=np.asarray(mi)>128
    comps=rle_components(mm,min_area)
    out=[]
    for x0,x1,y0,y1,area in comps:
        if excluded((x0+x1)/2,(y0+y1)/2): continue
        x0+=dilate; x1-=dilate; y0+=dilate; y1-=dilate
        w=x1-x0+1; h=y1-y0+1
        if w<18 or h<18: continue
        out.append({'x0':x0,'x1':x1,'y0':y0,'y1':y1,'w':w,'h':h,'area':area})
    return out
def filt_icons(lst):
    return [c for c in lst if 24<=c['w']<=58 and 24<=c['h']<=58 and 0.62<=c['w']/c['h']<=1.55]
lrt1=filt_icons(color_components([(4,116,67),(51,132,99)], tol=9, dilate=4))
lrt2=filt_icons(color_components([(162,0,235),(164,50,219)], tol=10, dilate=4))
yellow_raw=color_components([(255,214,0),(230,202,52),(253,205,2)], tol=7, dilate=4)
yellow_icons=filt_icons(yellow_raw)
airport=[]; mrt3=[]
for c in yellow_icons:
    cx=(c['x0']+c['x1'])/2; cy=(c['y0']+c['y1'])/2
    if cx<2250 and cy>5300: airport.append(c)
    else: mrt3.append(c)
print('lrt1 icons', len(lrt1), 'lrt2', len(lrt2), 'mrt3', len(mrt3), 'airport', len(airport))
for name,lst in [('lrt1',lrt1),('lrt2',lrt2),('mrt3',mrt3),('airport',airport)]:
    print(name, [(round((c['x0']+c['x1'])/2),round((c['y0']+c['y1'])/2),c['w'],c['h']) for c in lst[:25]])

# ferry logos: detect blue wave clusters (1,53,154); each logo is ~44x50 half-res
blue=(arr[:,:,0]<=9)&(arr[:,:,1]>=44)&(arr[:,:,1]<=62)&(arr[:,:,2]>=142)&(arr[:,:,2]<=166)
blue_cell=defaultdict(list)
ys,xs=np.nonzero(blue)
for x,y in zip(xs.tolist(),ys.tolist()): blue_cell[(x//40,y//40)].append((x,y))
seen=set(); ferry=[]
for cell in list(blue_cell):
    if cell in seen: continue
    stack=[cell]; seen.add(cell); pts=[]
    while stack:
        q=stack.pop(); pts+=blue_cell[q]
        for dx in (-1,0,1):
            for dy in (-1,0,1):
                nb=(q[0]+dx,q[1]+dy)
                if nb in blue_cell and nb not in seen: seen.add(nb); stack.append(nb)
    if not (250<=len(pts)<=800): continue
    px=[p[0] for p in pts]; py=[p[1] for p in pts]
    cx=(min(px)+max(px))/2; cy=(min(py)+max(py))/2
    if excluded(cx,cy): continue
    # logo box ~52x52 around blue wave (blue is right side of logo); adjust center slightly left
    half=29
    ferry.append({'x0':int(cx-half),'x1':int(cx+half),'y0':int(cy-half),'y1':int(cy+half),'w':2*half+1,'h':2*half+1,'blue':len(pts),'cx':round(cx),'cy':round(cy)})
print('ferry icons', len(ferry), [(c['cx'],c['cy'],c['blue']) for c in ferry])

# origin/destination circles from numeric OCR tokens outside badge boxes
import re
ocr_half=json.load(open('C:/Users/Jan/AppData/Local/Temp/ocr_half.json',encoding='utf-8-sig'))
ocr_tiles=json.load(open('C:/Users/Jan/AppData/Local/Temp/ocr_tiles.json',encoding='utf-8-sig'))
codes=set('1 2 3 6 6A 7 8 9 10 11 12 14 15 18 19 21 23 24 26 27 28 30 31 32 33 37 39 40 42 45 48 55 59 64 65 AP DA KA TA TF'.split())
def inside_box(bx,by):
    for b in badge_boxes:
        if b['x0']-4<=bx<=b['x1']+4 and b['y0']-4<=by<=b['y1']+4: return True
    return False
tokens=[]
for src,scale in [(ocr_half,1),(ocr_tiles,2)]:
    for l in src:
        for w in l.get('words',[]):
            t=w['t'].strip()
            if t in codes:
                x=(w['x']+w['w']/2)/scale; y=(w['y']+w['h']/2)/scale
                ww=w['w']/scale; hh=w['h']/scale
                if ww>45 or hh>40: continue
                if excluded(x,y): continue
                tokens.append((round(x),round(y),t,round(ww),round(hh)))
# cluster nearby tokens
circles=[]
for t in sorted(tokens,key=lambda t:-t[3]*t[4]):
    x,y,txt,ww,hh=t
    if any(abs(x-c['cx'])<28 and abs(y-c['cy'])<28 for c in circles): continue
    if inside_box(x,y): continue
    # must be a circular ring around this center: sample at radius 20..26, ring coloured/dark; inner gap white at radius 13? 
    yy,xx=np.ogrid[:H,:W]
    # quick local box
    bx0=max(0,x-32); bx1=min(W,x+33); by0=max(0,y-32); by1=min(H,y+33)
    sub=arr[by0:by1,bx0:bx1]
    gy,gx=np.ogrid[by0:by1,bx0:bx1]
    rr=np.sqrt((gx-x)**2+(gy-y)**2)
    ring=sub[(rr>=20)&(rr<=27)]
    if len(ring)==0: continue
    sat=(ring.max(axis=1)-ring.min(axis=1)>30)|(ring.max(axis=1)<110)
    if sat.mean()<0.35: continue
    circles.append({'cx':x,'cy':y,'num':txt,'w':ww,'h':hh,'x0':x-26,'x1':x+26,'y0':y-26,'y1':y+26,'route_ring':round(float(sat.mean()),2)})
print('origin circles', len(circles), [(c['cx'],c['cy'],c['num'],c['route_ring']) for c in circles])

# ---------- build symbol cutouts ----------
def hex_to_rgb(h):
    h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))
HALO_PAD=6; HALO_DARK=(18,15,45)
def add_halo_rgba(img, swatch_hex):
    img=img.convert('RGBA'); w,h=img.size
    a=np.asarray(img)[:,:,3]
    A=Image.fromarray(a,'L')
    glow_a=A.filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(2.0))
    line_a=A.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(0.9))
    W2,H2=w+2*HALO_PAD,h+2*HALO_PAD
    cr,cg,cb=hex_to_rgb(swatch_hex)
    def layer(color, alpha_img, mult):
        lay=Image.new('RGBA',(W2,H2),color+(0,)); al=Image.new('L',(W2,H2),0)
        al.paste(alpha_img,(HALO_PAD,HALO_PAD)); al=al.point(lambda v:int(v*mult)); lay.putalpha(al); return lay
    glow=layer((cr,cg,cb),glow_a,0.38); outline=layer(HALO_DARK,line_a,0.58)
    base=Image.alpha_composite(glow,outline)
    orig=Image.new('RGBA',(W2,H2),(0,0,0,0)); orig.paste(img,(HALO_PAD,HALO_PAD))
    return Image.alpha_composite(base,orig)
def make_symbol(sid, name, theme, boxes, shape='rect', radius=6, pad=3):
    if not boxes: print('EMPTY symbol',sid); return None
    x0=max(0,min(b[0] for b in boxes)-pad); y0=max(0,min(b[1] for b in boxes)-pad)
    x1=min(W,max(b[2] for b in boxes)+pad); y1=min(H,max(b[3] for b in boxes)+pad)
    w=x1-x0; h=y1-y0
    mask=Image.new('L',(w,h),0); dr=ImageDraw.Draw(mask)
    for bx0,by0,bx1,by1 in boxes:
        ax0=bx0-x0; ay0=by0-y0; ax1=bx1-x0; ay1=by1-y0
        if shape=='ellipse':
            dr.ellipse([ax0,ay0,ax1,ay1], fill=255)
        else:
            dr.rounded_rectangle([ax0,ay0,ax1,ay1], radius=min(radius,max(1,(ax1-ax0)//2),(ay1-ay0)//2), fill=255)
    mask=mask.filter(ImageFilter.GaussianBlur(0.5))
    alpha=np.asarray(mask)
    rgb=arr[y0:y1,x0:x1]
    rgba=np.dstack([rgb,alpha])
    cut=add_halo_rgba(Image.fromarray(rgba,'RGBA'), theme)
    fname=f'{sid}.webp'
    cut.save(f'assets/symbols/{fname}','WEBP',lossless=True,quality=100,method=6)
    return {'id':sid,'name':name,'color':theme,'file':f'assets/symbols/{fname}',
            'x':x0-HALO_PAD,'y':y0-HALO_PAD,'w':w+2*HALO_PAD,'h':h+2*HALO_PAD,'count':len(boxes)}
# prepare box lists (x0,y0,x1,y1)
def circle_boxes(cs, rad=27):
    out=[]
    for c in cs:
        cx=c['cx']; cy=c['cy']
        out.append((int(cx-rad),int(cy-rad),int(cx+rad),int(cy+rad)))
    return out
def rect_boxes(cs, pad=0):
    return [(int(c['x0'])-pad,int(c['y0'])-pad,int(c['x1'])+pad,int(c['y1'])+pad) for c in cs]
symbols=[]
# origin circles: use valid route code tokens only, exclude circles near impossible? filter list
circles=[c for c in circles if c['num'] in codes]
symbols.append(make_symbol('origin','Origin / Destination','#e11d74',circle_boxes(circles,27),shape='ellipse'))
symbols.append(make_symbol('bus_stops','Bus Stops','#0ea5a4',rect_boxes(caps,7),shape='rect',radius=7))
symbols.append(make_symbol('connecting_stops','Connecting Stops','#1d4ed8',rect_boxes(badge_boxes,2),shape='rect',radius=10))
symbols.append(make_symbol('lrt1','LRT-1','#047443',rect_boxes(lrt1,3),shape='rect',radius=5))
symbols.append(make_symbol('lrt2','LRT-2','#a200eb',rect_boxes(lrt2,3),shape='rect',radius=5))
symbols.append(make_symbol('mrt3','MRT-3','#eab308',rect_boxes(mrt3,3),shape='rect',radius=5))
symbols.append(make_symbol('airport','Airport','#f59e0b',rect_boxes(airport,3),shape='rect',radius=5))
symbols.append(make_symbol('ferry','Pasig River Ferry','#0b64a8',rect_boxes(ferry,0),shape='ellipse'))
# save json & js
symbols=[x for x in symbols if x]
json.dump(symbols, open('assets/symbols.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
with open('assets/symbols.js','w',encoding='utf-8') as f:
    f.write('window.SYMBOLS_DATA = '); json.dump(symbols,f,ensure_ascii=False,separators=(',',':')); f.write(';\n')
print('SYMBOLS:', [(x['id'],x['count'],x['file']) for x in symbols])
json.dump({'badge_boxes':badge_boxes,'circles':circles,'lrt1':lrt1,'lrt2':lrt2,'mrt3':mrt3,'airport':airport,'ferry':ferry,'capsules':caps}, open('tools/symbols_detected.json','w',encoding='utf-8'))
# overlay preview
pi=im.copy(); dr=ImageDraw.Draw(pi)
for b in badge_boxes: dr.rectangle([b['x0'],b['y0'],b['x1'],b['y1']], outline=(255,0,0), width=2)
for c in circles: dr.ellipse([c['cx']-27,c['cy']-27,c['cx']+27,c['cy']+27], outline=(255,0,255), width=2)
for name,lst,col in [('lrt1',lrt1,(0,120,0)),('lrt2',lrt2,(130,0,200)),('mrt3',mrt3,(180,150,0)),('airport',airport,(255,140,0)),('ferry',ferry,(0,0,255))]:
    for c in lst: dr.rectangle([c['x0'],c['y0'],c['x1'],c['y1']], outline=col, width=2)
for c in caps: dr.rectangle([c['x0'],c['y0'],c['x1'],c['y1']], outline=(0,180,255), width=1)
pi.resize((1367,1996), Image.LANCZOS).save('C:/Users/Jan/AppData/Local/Temp/symbols_overlay.png')

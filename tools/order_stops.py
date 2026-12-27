from PIL import Image, ImageFilter
import numpy as np, json, math, heapq, time, re
from pathlib import Path
d=json.load(open('assets/routes.json',encoding='utf-8'))
routes={r['code']:r for r in d['routes']}
draft=json.load(open('tools/stops_draft.json',encoding='utf-8'))
route_items=draft['route_items']
blocks=json.load(open('tools/ocr_blocks.json',encoding='utf-8'))
HALF_W,HALF_H=5469,7985
SC=6
GW,GH=HALF_W//SC, HALF_H//SC
START_END={
 '1':('Monumento','PITX'), '2':('Taytay Terminal','Quiapo'), '3':('Robinsons Antipolo','Cubao'),
 '6':('Sapang Palay','PITX'), '6A':('Sapang Palay','Heart Center / PSA / LTO'), '7':('Fairview','PITX'),
 '8':('Angat','Tutuban'), '9':('Angat','Monumento'), '10':('Ayala','Alabang'),
 '11':('Ayala','Balibago'), '12':('Ayala','Biñan'), '14':('Balagtas','PITX'),
 '15':('Market! Market!','Alabang'), '18':('SM North','PITX'), '19':('Sapang Palay','Doroteo Jose'),
 '21':('Sapang Palay','Doroteo Jose'), '23':('Alabang','Lawton'), '24':('Alabang','Lawton'),
 '26':('Cavite City','PITX'), '27':('Pala-Pala','Lawton'), '28':('Naic','PITX'), '30':('Balibago','PITX'),
 '31':('Trece Martires','PITX'), '32':('Gen. Mariano Alvarez','PITX'), '33':('SM North','Fairview'),
 '37':('VGC','Monumento'), '39':('Pacita','Market! Market!'), '40':('Buendia','Alabang'),
 '42':('SM Marilao','Ayala'), '45':('Buendia','Arca South'), '48':('Pacita','Lawton'),
 '55':('Lancaster','PITX'), '59':('Cubao','Pala-Pala'), '64':('Sta. Maria','SM North'),
 '65':('Robinsons Antipolo','PITX'), 'AP':('Robinsons Antipolo','PITX'), 'DA':('Pala-Pala','Ayala'),
 'KA':('Island Cove','Alabang'), 'TA':('Trece Martires','Ayala'), 'TF':('Heart Center / PSA / LTO','Fairview'),
}
# manual synthetic endpoints/items
EXTRA_ITEMS={
 'Fairview': {'text':'Fairview','x':3095,'y':2004,'w':150,'h':36,'cx':3170,'cy':2022},
 'Market! Market!': {'text':'Market! Market!','x':3307,'y':4701,'w':165,'h':97,'cx':3389,'cy':4750},
 'Buendia': {'text':'Buendia','x':2738,'y':4715,'w':98,'h':22,'cx':2787,'cy':4726},
 'Arca South': {'text':'Arca South','x':2577,'y':5556,'w':116,'h':19,'cx':2635,'cy':5566},
}
# merge extra items into route_items if applicable
def find_item(text, near_x=None):
    if text in EXTRA_ITEMS: return EXTRA_ITEMS[text]
    for it in draft['items']:
        if it['text'].lower()==text.lower():
            return it
    return None
def clean_route_items(code):
    items=route_items.get(code,[])
    # normalize text aliases
    out=[]
    for it in items:
        t=it['text']
        t=t.replace('Market!','Market! Market!') if t=='Market!' else t
        if t in ('aan',''): continue
        it=dict(it); it['text']=t
        out.append(it)
    # dedupe by normalized text keep first (closest d / capsule)
    seen={}
    for it in out:
        k=re.sub(r'[^a-z0-9]','',it['text'].lower())
        if not k: continue
        # merge near duplicates like Tandang Sora twice
        if k in seen:
            # prefer capsule assoc or lower d
            if it.get('d',99) < seen[k].get('d',99): seen[k]=it
        else: seen[k]=it
    arr=list(seen.values())
    # sort by y for now; ordering will reorder
    return arr

# corridor / astar
def get_corridor(code, blur=4):
    r=routes[code]
    im=Image.open(r['file']).convert('RGBA')
    a=np.asarray(im)[:,:,3]
    # global mask resized to grid
    m=Image.fromarray(((a>200)*255).astype(np.uint8),'L')
    canvas=Image.new('L',(HALF_W,HALF_H),0)
    canvas.paste(m,(r['x'],r['y']))
    small=canvas.resize((GW,GH), Image.BOX)
    corr=small.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(corr).astype(np.float32)/255.0
def nearest_corr(corr, x, y, radius=60):
    gx=int(round(x/SC)); gy=int(round(y/SC))
    x0=max(0,gx-radius); x1=min(GW,gx+radius+1); y0=max(0,gy-radius); y1=min(GH,gy+radius+1)
    sub=corr[y0:y1,x0:x1]
    idx=np.unravel_index(np.argmax(sub), sub.shape)
    return (x0+idx[1], y0+idx[0]), float(sub[idx])
def astar(corr, start, goal):
    gh,gw=corr.shape
    # restrict bbox generously around start/goal + corridor
    ys,xs=np.nonzero(corr>0.04)
    if len(xs):
        bx0=max(0,xs.min()-15); bx1=min(gw,xs.max()+16); by0=max(0,ys.min()-15); by1=min(gh,ys.max()+16)
    else:
        bx0,by0,bx1,by1=0,0,gw,gh
    h=lambda p: math.hypot(p[0]-goal[0], p[1]-goal[1])
    openh=[(h(start)*0.02,0.0,start)]
    gscore={start:0.0}; came={}; closed=set()
    while openh:
        f,g,p=heapq.heappop(openh)
        if p in closed: continue
        if p==goal:
            path=[p]
            while p in came: p=came[p]; path.append(p)
            return path[::-1]
        closed.add(p)
        x,y=p
        for dx,dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)):
            nx,ny=x+dx,y+dy
            if nx<bx0 or ny<by0 or nx>=bx1 or ny>=by1: continue
            if (nx,ny) in closed: continue
            c=float(corr[ny,nx])
            step=math.hypot(dx,dy)*(0.05 + 1.0/(c*c + 0.05))
            ng=g+step
            if ng < gscore.get((nx,ny), 1e18):
                gscore[(nx,ny)]=ng; came[(nx,ny)]=p
                heapq.heappush(openh,(ng + h((nx,ny))*0.03, ng, (nx,ny)))
    return None
t0=time.time()
final={}
for code in routes:
    items=clean_route_items(code)
    s_txt,e_txt=START_END[code]
    si=find_item(s_txt); ei=find_item(e_txt)
    # ensure endpoints in items
    for nm,it in [(s_txt,si),(e_txt,ei)]:
        if it is None: continue
        if not any(re.sub(r'[^a-z0-9]','',x['text'].lower())==re.sub(r'[^a-z0-9]','',it['text'].lower()) for x in items):
            items.append({**it,'text':nm,'assoc':'endpoint','d':0})
    corr=get_corridor(code,4)
    path=None
    if si and ei:
        s,sv=nearest_corr(corr, si['cx'], si['cy'], 40)
        e,ev=nearest_corr(corr, ei['cx'], ei['cy'], 40)
        if sv>0.01 and ev>0.01:
            path=astar(corr,s,e)
    if not path:
        print('NO PATH',code,'start',s_txt,si,'end',e_txt,ei)
        # fallback sort by y
        ordered=sorted(items,key=lambda t:(t['cy'],t['cx']))
    else:
        # sample path points
        pxs=np.array([p[0]*SC for p in path]); pys=np.array([p[1]*SC for p in path])
        # cumulative arc length along path for ordering
        seg=np.hypot(np.diff(pxs), np.diff(pys)); cum=np.concatenate(([0],np.cumsum(seg)))
        # for each item find nearest path point
        keyed=[]
        for it in items:
            dx=pxs-it['cx']; dy=pys-it['cy']; d2=dx*dx+dy*dy
            j=int(np.argmin(d2))
            keyed.append((cum[j], it, math.sqrt(float(d2[j]))))
        keyed.sort(key=lambda t:t[0])
        ordered=[it for _,it,_ in keyed]
    # dedupe consecutive same names after ordering
    dedup=[]; seen_near={}
    for it in ordered:
        k=re.sub(r'[^a-z0-9]','',it['text'].lower())
        if not k: continue
        if dedup and re.sub(r'[^a-z0-9]','',dedup[-1]['text'].lower())==k: continue
        dedup.append(it)
    final[code]=[{ 'name':it['text'],'x':round(it['x'],1),'y':round(it['y'],1),'w':round(it.get('w',120),1),'h':round(it.get('h',24),1),'cx':round(it['cx'],1),'cy':round(it['cy'],1),'parent':it.get('parent')} for it in dedup]
    print(f"{code:>3} ({len(dedup):>2}) path={len(path) if path else 0}: " + ' > '.join(it['text'] for it in dedup))
json.dump(final, open('tools/route_stops_auto.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
print('done', round(time.time()-t0,1),'s')

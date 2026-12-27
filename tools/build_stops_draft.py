from PIL import Image
import numpy as np, json, re, math
from pathlib import Path
ROOT=Path('.')
data=json.load(open('assets/routes.json',encoding='utf-8'))
routes={r['code']:r for r in data['routes']}
caps=json.load(open('tools/capsules.json',encoding='utf-8'))
blocks=json.load(open('tools/ocr_blocks.json',encoding='utf-8'))

# ---------- manual OCR cleanup ----------
ALIAS={
 'VGC Valenzuela Gateway Complex':'VGC','Tutuban O':'Tutuban','14 Quiapo':'Quiapo','2 Taytay Terminal':'Taytay Terminal',
 'o Alabang':'Alabang','sm ATC':'ATC','sm Marila':'SM Marilao','Cubaoe':'Cubao','Blument Blumentritt':'Blumentritt',
 'Carriedo/Esc Carriedo/Escolta':'Carriedo/Escolta','Bamban Bambang':'Bambang','i Puyate':'Gil Puyat',
 'eart Center PSA LTO':'Heart Center / PSA / LTO','andang Sora':'Tandang Sora','amuning NIA':'Kamuning NIA',
 'Iliptical':'Elliptical','Pa a-Pala':'Pala-Pala','Birian':'Biñan','Manila Me orial':'Manila Memorial',
 'acoor City Hall':'Bacoor City Hall','Islan Cove':'Island Cove','Oor':'Niog','BGC&S, @':'BGC','Lan':'Langkaan','kaan':'',
 'Niog':'Niog','elcome Rotonda':'Welcome Rotonda','Manggahan':'Manggahan','Tayu':'Tayuman','ayuman':'Tayuman',
 'Blumentritt':'Blumentritt','Guadalupe':'Guadalupe','Mendiola':'Mendiola','Quiapo':'Quiapo','UST':'UST','Cubaoe':'Cubao',
 'Dapitan Dangwa':'Dapitan / Dangwa','Mendiola 14 Quiapo':'Mendiola',
 'aguig-Pateros Hospital':'Taguig-Pateros Hospital','Redemptorist/ParqaI/ DFA/BacIaran':'Redemptorist / Park / DFA / Baclaran',
 'SM Molino/ somo':'SM Molino / SOMO','Camg Bagong':'Camp Bagong Diwa','Park':'TLC Park','Ospital ng':'Ospital ng Maynila',
 'E15thAve oa':'5th Ave','R.':'R. Papa','Market!':'Market! Market!','Tandang Sora':'Tandang Sora',
}
DROP_EXACT={
 'C0','coo','nil','Qi','(9','.00','i','SOD7L//',"/e/71'VQ",'tnggahan','Harris','Complex','Road 1/2','Ave',
 'Manila Bay','Laguna de Bay','Pasig River','LEGEND','ROUTES','IMPORTANT NOTES','Greater Manila Area','CITY BUS SYSTEM','-san oseRoad','21 Q',
 'As of December 2026','Rizal Stadium Rizal Stadium Gil Puyat Ave Gil Puyat Ave',
 'Alabang-Zapote Rd','P. Ocampo St','Gil Puyat Ave',
 'Quirino Ave','Governor\'s Drive','Cainta Brookside Ave','Ortigas Ave','Marcos Highway',
}
# merged labels to split: name -> list of (name, fx, fy) fractions (x from left, y from top)
SPLIT={
 'Caysio Guyong Caypombo Homes Buhangn': [('Caysio',0.10,0.5),('Guyong',0.30,0.5),('Caypombo',0.52,0.5),('Homes',0.75,0.5),('Buhangin',0.92,0.5)],
 'Fairview Zabarte Nova Stop': [('Fairview',0.35,0.25),('Zabarte Nova Stop',0.55,0.8)],
 'Loma de Mountain Gato': [('Loma de Gato',0.25,0.5),('Mountain View',0.75,0.5)],
 'Cabuco Hospital Catmon': [('Cabuco Hospital',0.25,0.5),('Catmon',0.75,0.5)],
 'Talaba Vefitpual Casimiro Marcos': [('Talaba',0.10,0.5),('Perpetual Help',0.35,0.5),('Casimiro',0.58,0.5),('Marcos Alvarez',0.78,0.5),('South Station',0.93,0.5)],
 'Paseo de Napocor Olivarez': [('Paseo de Carmona',0.18,0.5),('Napocor',0.5,0.5),('Olivarez',0.83,0.5)],
 'Bancal Terraverde Carmona': [('Bancal',0.15,0.5),('Terraverde',0.45,0.5),('Carmona',0.8,0.5)],
 'H. Perez Manggahan': [('H. Perez',0.22,0.5),('Manggahan',0.62,0.5)],
 'Manila South Road Sto. Niño Tunasan San Pedro': [('Sto. Niño',0.15,0.75),('Tunasan',0.48,0.75),('San Pedro',0.8,0.75)],
 'Coca-Cola Enchanted Kingdom/ Factory Waltermart Sta. Rosa': [('Coca-Cola Factory',0.18,0.5),('Enchanted Kingdom / Waltermart Sta. Rosa',0.66,0.5)],
 'SM Rosario East Ortigas': [('SM Rosario',0.35,0.5),('East Ortigas',0.75,0.5)],
 'Junction Cainta': [('Junction',0.22,0.5),('Cainta',0.65,0.5)],
 'Don Tuazon': [('Don Tuazon Ave',0.5,0.5)],
 'Sierra Valley Taytay': [('Sierra Valley',0.42,0.5),('Waltermart Taytay',0.85,0.5)],
 'Waltermart': [('Waltermart Taytay',0.5,0.5)],
 'Sta. Maria San Jose Road':[],
}
ROAD_WORDS=re.compile(r'\b(Road|Rd|Highway|Hwy|Expressway|Blvd|Boulevard|Skyway|SLEX|NLEX|CAVITEX|Bridge|St)\b', re.I)
ROAD_EXACT={
 'EDSA','Commonwealth Ave','Quirino Highway','Taft Ave','Rizal Ave','Rizal Avenue','A. Bonifacio','A.H. Lacson Ave',
 'España Blvd','Espana Blvd','E. Rodriguez Sr. Ave','Aurora Blvd','Marcos Highway','Sumulong Highway','Ortigas Ave',
 'C5 Road','C-5 Road','C6 Road','C-6 Road','SLEX','Skyway / SLEX','NLEX','CAVITEX','Aguinaldo Highway','Molino-Paliparan Rd',
 'Governor\'s Drive','Manila South Road','Alabang-Zapote Rd','Sta. Rosa Tagaytay Road','Norzagaray-Santa Maria Road',
 'Sta. Maria San Jose Road','Magsaysay Blvd','C3 Road','A. Soriano Highway','Tirona Highway','Quirino Ave','Taft Ave',
 'Gil Puyat Ave','Mindanao Ave','Congressional Ave','Katipunan Ave','A. Bonifacio','Dr. Jose P. Rizal Ave',
}
def clean_text(t):
    t=re.sub(r'\s+',' ',t.replace('\u2019',"'")).strip()
    t=ALIAS.get(t,t)
    return t
def is_road_label(t):
    if t in ROAD_EXACT: return True
    if ROAD_WORDS.search(t):
        # allow stop-ish names containing Ave/Drive/St? by default drop roads
        return True
    return False

# build label items
items=[]
for b in blocks:
    t=clean_text(b['text'])
    if not t or t in DROP_EXACT: continue
    if t in SPLIT:
        sp=SPLIT[t]
        if not sp: continue
        n=len(sp)
        horiz = len({round(fy,2) for _,_,fy in sp})==1
        for k,(name,fx,fy) in enumerate(sp):
            cx=b['x']+b['w']*fx; cy=b['y']+b['h']*fy
            if horiz:
                iw=max(20,b['w']/(n*1.08)); ih=max(12,b['h'])
                ix=cx-iw/2; iy=b['y']
            else:
                iw=max(20,b['w']); ih=max(12,b['h']/(n*1.08))
                ix=b['x']; iy=cy-ih/2
            items.append({'text':name,'x':ix,'y':iy,'w':iw,'h':ih,'cx':cx,'cy':cy,'parent':t})
        continue
    if is_road_label(t): continue
    items.append({'text':t,'x':b['x'],'y':b['y'],'w':b['w'],'h':b['h'],'cx':b['x']+b['w']/2,'cy':b['y']+b['h']/2,'parent':None})
print('label items', len(items))

# route masks
masks={}
for code,r in routes.items():
    a=np.asarray(Image.open(r['file']).convert('RGBA'))[:,:,3]>200
    masks[code]=(a,r['x'],r['y'])

def capsule_routes(c,margin=14):
    x0=c['x0']-margin; y0=c['y0']-margin; x1=c['x1']+1+margin; y1=c['y1']+1+margin
    counts={}
    for code,(m,mx,my) in masks.items():
        ax0=max(0,x0-mx); ay0=max(0,y0-my); ax1=min(m.shape[1],x1-mx); ay1=min(m.shape[0],y1-my)
        if ax1<=ax0 or ay1<=ay0: continue
        sub=m[ay0:ay1,ax0:ax1]
        ix0=c['x0']-2-mx-ax0; iy0=c['y0']-2-my-ay0; ix1=c['x1']+3-mx-ax0; iy1=c['y1']+3-my-ay0
        if ix1>0 and iy1>0 and ix0<sub.shape[1] and iy0<sub.shape[0]:
            sub=sub.copy(); sub[max(0,iy0):max(0,iy1):1, max(0,ix0):max(0,ix1)]=False
        cnt=int(sub.sum())
        if cnt>8: counts[code]=cnt
    return counts
cap_routes=[capsule_routes(c) for c in caps]
for c,cr in zip(caps,cap_routes): c['routes']=sorted(cr)
print('capsule routes sample', [(c['cx'],c['cy'],c['routes']) for c in caps[:3]])

def bbox_dist(a,b):
    ax0,ay0,ax1,ay1=a['x'],a['y'],a['x']+a['w'],a['y']+a['h']
    bx0,by0,bx1,by1=b['x0'],b['y0'],b['x1'],b['y1']
    dx=max(ax0-bx1,bx0-ax1,0); dy=max(ay0-by1,by0-ay1,0)
    return math.hypot(dx,dy)
def route_dist_mask(code,item,margin=70):
    m,mx,my=masks[code]; mh,mw=m.shape
    x0=int(item['x']-margin); y0=int(item['y']-margin); x1=int(item['x']+item['w']+margin); y1=int(item['y']+item['h']+margin)
    ax0=max(0,x0-mx); ay0=max(0,y0-my); ax1=min(mw,x1-mx); ay1=min(mh,y1-my)
    if ax1<=ax0 or ay1<=ay0: return None
    sub=m[ay0:ay1,ax0:ax1]
    if not sub.any(): return None
    ys,xs=np.nonzero(sub); xs=xs+ax0+mx; ys=ys+ay0+my
    dx=np.maximum(np.maximum(item['x']-xs,0),xs-(item['x']+item['w']))
    dy=np.maximum(np.maximum(item['y']-ys,0),ys-(item['y']+item['h']))
    return float(np.sqrt(dx*dx+dy*dy).min())
# associate items
route_items={code:[] for code in routes}
unassigned=[]
for it in items:
    # nearest capsule
    bestcap=min(caps,key=lambda c:bbox_dist(it,c))
    dc=bbox_dist(it,bestcap)
    if dc<=45 and bestcap['routes']:
        for code in bestcap['routes']:
            route_items[code].append({**it,'assoc':'capsule','d':round(dc,1),'capsule':(bestcap['cx'],bestcap['cy'])})
        continue
    # nearest route
    ds=[]
    for code in routes:
        d=route_dist_mask(code,it,60)
        if d is not None and d<=55: ds.append((d,code))
    if not ds: unassigned.append(it); continue
    ds.sort(); dmin=ds[0][0]
    if dmin<=50:
        for d,code in ds:
            if d<=min(52, dmin+22):
                route_items[code].append({**it,'assoc':'route','d':round(d,1)})
    else:
        unassigned.append(it)
print('unassigned items', len(unassigned))
for it in unassigned[:80]: print('  ?',it['text'],round(it['cx']),round(it['cy']))
# print route lists sorted by y
for code in routes:
    arr=sorted(route_items[code], key=lambda t:(t['cy'],t['cx']))
    print(f"===== {code} {routes[code]['name']} ({len(arr)})")
    print('  ' + ' | '.join(t['text'] for t in arr))
json.dump({'capsules':caps,'route_items':route_items,'items':items}, open('tools/stops_draft.json','w',encoding='utf-8'), ensure_ascii=False, indent=0)

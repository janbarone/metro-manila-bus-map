import json, re, os
from pathlib import Path
ROOT=Path('.')
auto=json.load(open('tools/route_stops_auto.json',encoding='utf-8'))
draft=json.load(open('tools/stops_draft.json',encoding='utf-8'))
blocks=json.load(open('tools/ocr_blocks.json',encoding='utf-8'))
block_by_text={b['text']:b for b in blocks}
# pool of all item metadata by normalized name, prefer items with real bbox/parent
pool={}
for it in draft['items']:
    k=re.sub(r'[^a-z0-9]','',it['text'].lower())
    if not k: continue
    if k not in pool or (pool[k].get('parent') is None and it.get('parent') is not None):
        pool[k]=it
EXTRA={
 'Fairview': {'text':'Fairview','x':3095,'y':2004,'w':150,'h':36,'cx':3170,'cy':2022,'parent':'Fairview Zabarte Nova Stop'},
 'Market! Market!': {'text':'Market! Market!','x':3307,'y':4701,'w':165,'h':97,'cx':3389,'cy':4750,'parent':None},
 'Buendia': {'text':'Buendia','x':2738,'y':4715,'w':98,'h':22,'cx':2787,'cy':4726,'parent':None},
 'Arca South': {'text':'Arca South','x':2577,'y':5556,'w':116,'h':19,'cx':2635,'cy':5566,'parent':None},
 'PITX': {'text':'PITX','x':1307,'y':5335,'w':109,'h':39,'cx':1361,'cy':5354,'parent':None},
 'Ayala': {'text':'Ayala','x':2397,'y':4947,'w':125,'h':40,'cx':2460,'cy':4967,'parent':None},
 'Alabang': {'text':'Alabang','x':2257,'y':5955,'w':237,'h':50,'cx':2375,'cy':5980,'parent':None},
 'Lawton': {'text':'Lawton','x':1669,'y':4098,'w':161,'h':38,'cx':1750,'cy':4117,'parent':None},
}
# Disambiguated / corrected stops (same names at different physical locations must stay separate)
CUSTOM={
 'Malanday (SJDM)': {'text':'Malanday (SJDM)','x':3313,'y':1637,'w':87,'h':22,'cx':3356.5,'cy':1648.0,'parent':None},
 'Malanday (Valenzuela)': {'text':'Malanday (Valenzuela)','x':1726,'y':2011,'w':119,'h':29,'cx':1785.5,'cy':2025.5,'parent':None},
 'Manggahan (Quezon City)': {'text':'Manggahan (Quezon City)','x':3640,'y':2561,'w':140,'h':30,'cx':3710.0,'cy':2576.0,'parent':None},
 'Manggahan (Trece Martires)': {'text':'Manggahan (Trece Martires)','x':1230.2,'y':7027,'w':96.8,'h':25,'cx':1278.6,'cy':7039.5,'parent':'H. Perez Manggahan'},
 'Central (Quezon City)': {'text':'Central (Quezon City)','x':3093,'y':3126,'w':87,'h':22,'cx':3136.5,'cy':3137.0,'parent':None},
 'Central (Manila)': {'text':'Central (Manila)','x':2025,'y':3789,'w':59,'h':16,'cx':2054.5,'cy':3797.0,'parent':None},
 'Blumentritt (España)': {'text':'Blumentritt (España)','x':2315,'y':3753,'w':115,'h':19,'cx':2372.5,'cy':3762.5,'parent':None},
 'Blumentritt (LRT)': {'text':'Blumentritt (LRT)','x':1695,'y':3500,'w':138,'h':22,'cx':1764.0,'cy':3511.0,'parent':None},
 'Tandang Sora (Congressional Ave)': {'text':'Tandang Sora (Congressional Ave)','x':2810,'y':2800,'w':96,'h':45,'cx':2858.0,'cy':2822.5,'parent':None},
 'Tandang Sora (Commonwealth Ave)': {'text':'Tandang Sora (Commonwealth Ave)','x':3149,'y':3070,'w':82,'h':45,'cx':3190.0,'cy':3092.5,'parent':None},
 'Tandang Sora (Mindanao Ave)': {'text':'Tandang Sora (Mindanao Ave)','x':2521,'y':2807,'w':167,'h':29,'cx':2604.5,'cy':2821.5,'parent':None},
 'SM Southmall': {'text':'SM Southmall','x':1820.2,'y':6022,'w':60.2,'h':39,'cx':1850.2,'cy':6041.5,'parent':None},
 'North EDSA / SM North': {'text':'North EDSA / SM North','x':2555,'y':3175,'w':134,'h':25,'cx':2622.0,'cy':3187.5,'parent':None},
 'Doroteo Jose / Recto': {'text':'Doroteo Jose / Recto','x':1538,'y':3894,'w':289,'h':46,'cx':1682.5,'cy':3917.0,'parent':None},
 'V. Mapa': {'text':'V. Mapa','x':2431,'y':3828,'w':97,'h':28,'cx':2479.5,'cy':3842.0,'parent':None},
 'Cainta Junction': {'text':'Cainta Junction','x':3734,'y':4079,'w':100,'h':26,'cx':3784.0,'cy':4092.0,'parent':None},
 'Quezon Memorial Circle': {'text':'Quezon Memorial Circle','x':2947,'y':3273,'w':73,'h':26,'cx':2983.5,'cy':3286.0,'parent':None},
}
def lookup(name):
    k=re.sub(r'[^a-z0-9]','',name.lower())
    for kk,v in CUSTOM.items():
        if k==re.sub(r'[^a-z0-9]','',kk.lower()): return v
    if k in pool: return pool[k]
    for kk,v in pool.items():
        if k==kk: return v
    for kk,v in EXTRA.items():
        if k==re.sub(r'[^a-z0-9]','',kk.lower()): return v
    return None
def auto_items(code):
    return auto.get(code,[])
def names(code): return [x['name'] for x in auto_items(code)]

# per-route display-name corrections for duplicate place names / OCR misreads
RENAMES={
 ('6','Malanday'): 'Malanday (SJDM)',
 ('6A','Malanday'): 'Malanday (SJDM)',
 ('14','Malanday'): 'Malanday (Valenzuela)',
 ('42','Malanday'): 'Malanday (Valenzuela)',
 ('6A','Manggahan'): 'Manggahan (Quezon City)',
 ('TF','Manggahan'): 'Manggahan (Quezon City)',
 ('31','Manggahan'): 'Manggahan (Trece Martires)',
 ('TA','Manggahan'): 'Manggahan (Trece Martires)',
 ('6A','Central'): 'Central (Quezon City)',
 ('TF','Central'): 'Central (Quezon City)',
 ('14','Central'): 'Central (Manila)',
 ('6','Blumentritt'): 'Blumentritt (España)',
 ('7','Blumentritt'): 'Blumentritt (España)',
 ('8','Blumentritt'): 'Blumentritt (LRT)',
 ('14','Blumentritt'): 'Blumentritt (LRT)',
 ('42','Blumentritt'): 'Blumentritt (LRT)',
 ('33','Tandang Sora'): 'Tandang Sora (Mindanao Ave)',
 ('TF','Tandang Sora'): 'Tandang Sora (Commonwealth Ave)',
 ('23','South Station'): 'SM Southmall',
 ('KA','South Station'): 'SM Southmall',
 ('1','SM North'): 'North EDSA / SM North',
 ('18','SM North'): 'North EDSA / SM North',
 ('33','SM North'): 'North EDSA / SM North',
 ('64','SM North'): 'North EDSA / SM North',
 ('19','Doroteo Jose'): 'Doroteo Jose / Recto',
 ('21','Doroteo Jose'): 'Doroteo Jose / Recto',
 ('42','Doroteo Jose'): 'Doroteo Jose / Recto',
 ('2','Mapa'): 'V. Mapa',
 ('2','Junction'): 'Cainta Junction',
 ('65','Junction'): 'Cainta Junction',
 ('6A','Elliptical'): 'Quezon Memorial Circle',
 ('TF','Elliptical'): 'Quezon Memorial Circle',
}

# per-route full ordered overrides
OVR={
 '3': ['Robinsons Antipolo','Olalia','Dela Paz','Cloud','Xentro Mall','Masinag','Filinvest East','Sta. Lucia Tropical','Ayala Malls Feliz','Santolan','Katipunan','Aurora','Anonas Ave','Cubao'],
 '6': ['Sapang Palay','Starmall Kaypian','Francisco Homes','SM Tungko','Malanday','Pangarap','Amparo','Lagro','Fairview','Zabarte Nova Stop','Pearl Drive','Doña Carmen','Litex','Sandiganbayan Batasan','Ever/Don Antonio','Kamuning NIA','Fisher Mall Tomas','Sto. Domingo','Banawe','Welcome Rotonda','Blumentritt','Lacson','UST','Morayta','Quiapo','Lawton','United Nations','Pedro Gil','Quirino','Vito Cruz','Cityland Dela Rosa','Rizal Stadium','Harrison Leveriza','SM Mall of Asia','PITX'],
 '7': ['Fairview','Zabarte Nova Stop','Atherton','FCM','Pearl Drive','Doña Carmen','Litex','Sandiganbayan Batasan','Ever/Don Antonio','Kamuning NIA','Delta','Fisher Mall Tomas','Banawe','Blumentritt','Lacson','UST','Morayta','Quiapo','United Nations','Pedro Gil','Quirino','Cityland Dela Rosa','Vito Cruz','Rizal Stadium','Harrison Leveriza','Double Dragon/ Taft Ave Tramo','Heritage','Ayala Malls Manila Bay/ City of Dreams','PITX'],
 '8': [n for n in names('8') if n!='Doroteo Jose'],
 '9': ['Angat','Partida','Garden','Buhangin','Homes','Caypombo','Guyong','Caysio','Sta. Maria','5th Ave','Monumento'],
 '18': ['SM North','Shorthorn Drive','Senatorial','Visayas Ave','Tandang Sora (Congressional Ave)','Luzon Ave','Diliman Doctors','Tandang Sora (Commonwealth Ave)','Matandang Balara','MWSS/Nawasa','UP Town Center','Miriam College','Ateneo de Manila','Katipunan','Quirino Memorial Medical Center','Eastwood','Green Meadows','Bridgetowne','c-5 Ortigas','Tiendesitas','Julia Vargas','Arcovia','Market! Market!','McKinley','Venice','Gate','Redemptorist / Park / DFA / Baclaran','Domestic','PITX'],
 '27': ['Pala-Pala','Walter Dasma/ Dasma Bayan','Salitran','The District Imus','Robinsons Imus','Lumina','Palico','Angelus','Habay','Niog','Talaba','Ayala Malls Manila Bay/ City of Dreams','Heritage','Double Dragon/ Taft Ave Tramo','Harrison Leveriza','Rizal Stadium','Manila Zoo','Quirino','Pedro Gil','Lawton'],
 '32': ['Gen. Mariano Alvarez','Puregold Paliparan','Salawag','The District Dasma','SM Molino / SOMO','Avenida Rizal','Bacoor City Hall','NOMO','Niog','Talaba','PITX'],
 '40': ['Buendia','Ayala','Alabang'],
 '59': ['Cubao','Anonas Ave','Aurora','Katipunan','Quirino Memorial Medical Center','Eastwood','Green Meadows','Bridgetowne','c-5 Ortigas','Tiendesitas','Julia Vargas','Arcovia','Market! Market!','Villamor','Bicutan','Sucat','Carmona','Terraverde','Bancal','Unitop Paliparan','Manila Memorial','Pala-Pala'],
 '64': ['Sta. Maria','Caysio','Guyong','Caypombo','Homes','Buhangin','Garden','Balintawak','Bagong Barrio','Del Monte','Rivera','Shorthorn Drive','Senatorial','SM North'],
 '65': ['Robinsons Antipolo','SM Cherry Sumulong','Shopwise Antipolo','Evergreen','Tikling','Waltermart Taytay','Sierra Valley','Don Tuazon Ave','Junction','East Ortigas','SM Rosario','c-5 Ortigas','Tiendesitas','Julia Vargas','Arcovia','Market! Market!','McKinley','Venice','Gate','Domestic','PITX'],
 'AP': ['Robinsons Antipolo','SM Cherry Sumulong','Shopwise Antipolo','Evergreen','Taytay Tiangge','Loyola Memorial','Rizal Technopark','Barkadahan Floodway','Greenwoods','Lupang Arenda','Kenneth','Napindan','Earthville','Calzada','Santa Ana','DATEM Yard','C-6 Hagonoy','TLC Park','Lower Bicutan','Camp Bagong Diwa','DOST','Arca South','Taguig-Pateros Hospital','Gate','Villamor','NAIA T3','Domestic','PITX'],
 'KA': ['Island Cove','Habay','Niog','Talaba','Longos','Perpetual Help','Casimiro','Marcos Alvarez','South Station','ATC','Alabang'],
}
out={}
warnings=[]
for code,items in auto.items():
    order = OVR.get(code, names(code))
    rows=[]
    seen=set()
    for nm in order:
        nm=RENAMES.get((code,nm),nm)
        k=re.sub(r'[^a-z0-9]','',nm.lower())
        if not k or k in seen: continue
        item=lookup(nm)
        if item is None:
            warnings.append((code,nm)); continue
        seen.add(k)
        parent=item.get('parent')
        box=None
        if parent and parent in block_by_text:
            pb=block_by_text[parent]
            box=[round(pb['x'],1),round(pb['y'],1),round(pb['w'],1),round(pb['h'],1)]
        else:
            box=[round(item.get('x',item['cx']-10),1),round(item.get('y',item['cy']-6),1),round(item.get('w',20),1),round(item.get('h',12),1)]
        rows.append({'name':nm,'cx':round(item['cx'],1),'cy':round(item['cy'],1),'box':box,'parent':parent})
    out[code]=rows
print('warnings',warnings)
# canonical stop index for From/To planner
stop_index={}
for code,rows in out.items():
    for r in rows:
        k=re.sub(r'[^a-z0-9]','',r['name'].lower())
        e=stop_index.setdefault(k,{'name':r['name'],'routes':[]})
        if code not in e['routes']: e['routes'].append(code)
# sort stops by display name
stops=sorted(stop_index.values(), key=lambda e:e['name'].lower())
data={'routes':out,'stops':stops}
json.dump(data, open('assets/route-stops.json','w',encoding='utf-8'), ensure_ascii=False, indent=1)
with open('assets/route-stops.js','w',encoding='utf-8') as f:
    f.write('window.ROUTE_STOPS = '); json.dump(data,f,ensure_ascii=False,separators=(',',':')); f.write(';\n')
print('routes',len(out),'stops',len(stops),'file bytes',os.path.getsize('assets/route-stops.json'))
for code in out: print(code, len(out[code]), '|', ' > '.join(r['name'] for r in out[code]))

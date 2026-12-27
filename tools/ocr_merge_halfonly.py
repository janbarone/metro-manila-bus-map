import json, re, math
HALF = json.load(open('C:/Users/Jan/AppData/Local/Temp/ocr_half.json', encoding='utf-8-sig'))
TILES = json.load(open('C:/Users/Jan/AppData/Local/Temp/ocr_tiles.json', encoding='utf-8-sig'))
MAN = json.load(open('C:/Users/Jan/AppData/Local/Temp/ocr_manifest.json', encoding='utf-8'))
TS=3600
tile_boxes=[{'x':t['x'],'y':t['y'],'w':TS,'h':TS} for t in MAN]
ROUTE_CODES=set('1 2 3 6 6A 7 8 9 10 11 12 14 15 18 19 21 23 24 26 27 28 30 31 32 33 37 39 40 42 45 48 55 59 64 65 AP DA KA TA TF'.split())
ALLOW_NO_VOWEL={'SM','DPWH','LRT','MRT','PITX','NIA','BGC','ATC','DOST','SSS','PSG','PNP','NLEX','SLEX','CAVITEX','HK','FCM','FMC','COA','UST','SM','LTO','LRT','MRT','PNR','C5','C6','ST','STA','SR','JR','MR','MS','DR','STO','NSTP','FTI','DMW','POEA','UST','UP','UST','VGC','BOC','BIR','DFA','NAIA','T1','T2','T3','T4','2','3','4','5','6','7','8','9'}
ALIASES={
 'Doha Carmen':'Doña Carmen','Pearl Driv':'Pearl Drive','Buhangn':'Buhangin','Malaria':'Malanday',
 'Mendiola 14 Quiapo':'Mendiola / Quiapo','Balagtas 14':'Balagtas','sm marila':'SM Marilao','SM Marilao 14':'SM Marilao',
 'Sta. Maria Proper':'Sta. Maria Proper','Monumento 0014':'Monumento',
}
def norm(s):
    s=s.replace('\u2019',"'").replace('–','-').strip()
    return re.sub(r'\s+',' ',s)
def valid_word(w):
    t=norm(w)
    if not t: return False
    if not re.search(r'[A-Za-z0-9]', t): return False
    core=re.sub(r'[^A-Za-z0-9]','',t)
    if not core: return False
    if core.isdigit():
        return len(core)<=2 or core in {'5TH','15TH','7TH','12TH','3RD','2ND','1ST'}
    if len(core)==1: return core.upper() in set('ABCDEFGHIJKLMNOPQRSTUVWXYZ') and (t.endswith('.') or len(t)==1)
    if not re.search(r'[AEIOUYaeiouy]', core) and core.upper() not in ALLOW_NO_VOWEL and len(core)>2:
        return False
    if len(core)>=4 and len(set(core.lower()))<=2: return False
    if re.search(r'(.)\1{2,}', core): return False
    # garbled lowercase words with no normal vowel ratio / mixed weird? skip for now
    return True
def clean_line_text(t):
    t=norm(t).replace('€','').replace('=','').replace(':','').strip()
    t=re.sub(r'^[O0°]\s+(?=[A-Z])','',t)
    toks=t.split()
    good=[w for w in toks if valid_word(w)]
    if not good: return ''
    t=' '.join(good)
    # strip trailing route codes when preceded by a word with letters
    for _ in range(4):
        m=re.search(r'^(.*[A-Za-z]{2}.*?)\s+((?:[0-9]{1,2}[A-Z]?|AP|DA|KA|TA|TF))$', t)
        if m:
            tok=m.group(2)
            if tok in ROUTE_CODES or re.fullmatch(r'[0-9]{1,2}',tok):
                t=m.group(1).strip()
            else: break
        else: break
    t=norm(t)
    t=ALIASES.get(t,t)
    return t
def score_text(t):
    if not t: return -1e9
    letters=sum(ch.isalpha() for ch in t)
    digits=sum(ch.isdigit() for ch in t)
    s=letters*1.2 + min(digits,4)*0.3 + len(t)*0.3
    s-=t.count('.')*2 + t.count('/')*1
    if re.search(r'[^A-Za-z0-9 .,\'/&\-()]', t): s-=20
    return s
def area(b): return max(1,b['w'])*max(1,b['h'])
def inter(a,b):
    x0=max(a['x'],b['x']); y0=max(a['y'],b['y'])
    x1=min(a['x']+a['w'],b['x']+b['w']); y1=min(a['y']+a['h'],b['y']+b['h'])
    return max(0,x1-x0)*max(0,y1-y0)
def excluded(x,y,w,h):
    cx=x+w/2; cy=y+h/2
    if cx<5600 and cy<1700: return True
    if cx>7900 and cy<3200: return True
    if cx>6000 and cy>11800: return True
    if cx<3600 and cy>14500: return True
    return False
cands=[]
for l in HALF:
    ws=l.get('words') or []
    if not ws: continue
    x0=min(w['x'] for w in ws); y0=min(w['y'] for w in ws)
    x1=max(w['x']+w['w'] for w in ws); y1=max(w['y']+w['h'] for w in ws)
    x,y,w,h=x0,y0,x1-x0,y1-y0
    if excluded(x*2,y*2,w*2,h*2): continue
    # validate using word boxes
    valid_ws=[w for w in ws if valid_word(w['t'])]
    raw=' '.join(w['t'] for w in valid_ws)
    t=clean_line_text(raw)
    if not t: continue
    cands.append({'text':t,'x':x,'y':y,'w':w,'h':h,'score':score_text(t)+22,'source':'half','words':valid_ws})
for l in []: # TILES
    box={'x':l['x']/2,'y':l['y']/2,'w':l['w']/2,'h':l['h']/2}
    if excluded(l['x'],l['y'],l['w'],l['h']): continue
    valid_ws=[w for w in l['words'] if valid_word(w['t'])]
    if not valid_ws: continue
    raw=' '.join(w['t'] for w in valid_ws)
    t=clean_line_text(raw)
    if not t: continue
    tb=tile_boxes[l.get('tile',0)]
    clipped=(l['x']-tb['x']<12) or (l['y']-tb['y']<12) or (tb['x']+tb['w']-(l['x']+l['w'])<12) or (tb['y']+tb['h']-(l['y']+l['h'])<12)
    sc=score_text(t) - (35 if clipped else 0)
    cands.append({'text':t,'x':box['x'],'y':box['y'],'w':box['w'],'h':box['h'],'score':sc,'source':'tile','words':[{'t':w['t'],'x':w['x']/2,'y':w['y']/2,'w':w['w']/2,'h':w['h']/2} for w in valid_ws]})
cands.sort(key=lambda c:-c['score'])
print('raw candidates', len(cands))
accepted=[]
for c in cands:
    b={'x':c['x'],'y':c['y'],'w':c['w'],'h':c['h']}
    dup=False
    for a in accepted:
        ov=inter(a,b)
        if ov > 0.32*min(area(a),area(b)):
            dup=True; break
        if ov > 0.15*min(area(a),area(b)):
            # overlapping boxes w/ different text: likely same label OCR variants
            dup=True; break
    if not dup:
        accepted.append(c)
print('accepted', len(accepted))
def is_badge(t):
    toks=t.replace('/',' ').split()
    if not toks: return True
    if all(tok in ROUTE_CODES or re.fullmatch(r'[0-9]{1,2}[A-Z]?',tok) for tok in toks): return True
    return False
accepted=[c for c in accepted if not is_badge(c['text'])]
accepted=[c for c in accepted if c['h']>=10 and c['w']>=10 and len(c['text'])>=2]
print('after filters', len(accepted))
# conservative vertical merge: exactly stacked lines of same label
accepted.sort(key=lambda c:(c['y'],c['x']))
used=[False]*len(accepted)
blocks=[]
for i,c in enumerate(accepted):
    if used[i]: continue
    lines=[c]; used[i]=True
    while True:
        last=lines[-1]; bestj=None; bestgap=1e9
        for j,d in enumerate(accepted):
            if used[j]: continue
            gap=d['y']-(last['y']+last['h'])
            if -0.25*min(last['h'],d['h']) <= gap <= min(10.0, 0.38*min(last['h'],d['h'])):
                # center alignment and similar width/font
                if 0.6 <= d['h']/last['h'] <= 1.7:
                    c1=last['x']+last['w']/2; c2=d['x']+d['w']/2
                    if abs(c1-c2) <= 0.35*max(last['w'],d['w']):
                        if gap < bestgap: bestgap=gap; bestj=j
        if bestj is not None:
            lines.append(accepted[bestj]); used[bestj]=True
        else: break
    lines.sort(key=lambda c:c['y'])
    x0=min(l['x'] for l in lines); y0=min(l['y'] for l in lines)
    x1=max(l['x']+l['w'] for l in lines); y1=max(l['y']+l['h'] for l in lines)
    blocks.append({'text':' '.join(l['text'] for l in lines),'x':x0,'y':y0,'w':x1-x0,'h':y1-y0})
print('blocks', len(blocks))
json.dump(blocks, open('tools/ocr_blocks.json','w',encoding='utf-8'), ensure_ascii=False, indent=0)
for b in blocks:
    print(f"{b['x']:.0f},{b['y']:.0f},{b['w']:.0f},{b['h']:.0f} | {b['text']}")

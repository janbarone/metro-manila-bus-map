"""Build ordered route centerline polylines for clipping itinerary segments."""
from PIL import Image, ImageFilter
import numpy as np, json, math, heapq, time
ROUTES_META = json.load(open('assets/routes.json', encoding='utf-8'))
ROUTES = {r['code']: r for r in ROUTES_META['routes']}
STOPS = json.load(open('assets/route-stops.json', encoding='utf-8'))['routes']
HALF_W, HALF_H = ROUTES_META['map']['width'], ROUTES_META['map']['height']
SC = 6
GW, GH = HALF_W // SC, HALF_H // SC
def get_corridor(code, blur=4):
    r = ROUTES[code]
    im = Image.open(r['file']).convert('RGBA')
    a = np.asarray(im)[:, :, 3]
    m = Image.fromarray(((a > 200) * 255).astype(np.uint8), 'L')
    canvas = Image.new('L', (HALF_W, HALF_H), 0)
    canvas.paste(m, (r['x'], r['y']))
    small = canvas.resize((GW, GH), Image.BOX)
    return np.asarray(small.filter(ImageFilter.GaussianBlur(blur))).astype(np.float32) / 255.0
def nearest_corr(corr, x, y, radius=50):
    gx, gy = int(round(x / SC)), int(round(y / SC))
    x0 = max(0, gx - radius); x1 = min(GW, gx + radius + 1)
    y0 = max(0, gy - radius); y1 = min(GH, gy + radius + 1)
    sub = corr[y0:y1, x0:x1]
    idx = np.unravel_index(int(np.argmax(sub)), sub.shape)
    return (x0 + int(idx[1]), y0 + int(idx[0])), float(sub[idx])
def astar(corr, start, goal):
    ys, xs = np.nonzero(corr > 0.04)
    if len(xs) == 0: return None
    bx0 = max(0, int(xs.min()) - 15); bx1 = min(GW, int(xs.max()) + 16)
    by0 = max(0, int(ys.min()) - 15); by1 = min(GH, int(ys.max()) + 16)
    h = lambda p: math.hypot(p[0] - goal[0], p[1] - goal[1])
    openh = [(h(start) * 0.03, 0.0, start)]
    gscore = {start: 0.0}; came = {}; closed = set()
    while openh:
        f, g, p = heapq.heappop(openh)
        if p in closed: continue
        if p == goal:
            path = [p]
            while p in came:
                p = came[p]; path.append(p)
            return path[::-1]
        closed.add(p)
        x, y = p
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)):
            nx, ny = x + dx, y + dy
            if nx < bx0 or ny < by0 or nx >= bx1 or ny >= by1: continue
            if (nx, ny) in closed: continue
            c = float(corr[ny, nx])
            step = math.hypot(dx, dy) * (0.05 + 1.0 / (c * c + 0.05))
            ng = g + step
            if ng < gscore.get((nx, ny), 1e18):
                gscore[(nx, ny)] = ng; came[(nx, ny)] = p
                heapq.heappush(openh, (ng + h((nx, ny)) * 0.03, ng, (nx, ny)))
    return None
out = {}
t0 = time.time()
for code, r in ROUTES.items():
    stops = STOPS.get(code, [])
    if len(stops) < 2:
        print('skip', code); continue
    corr = get_corridor(code, 4)
    a, av = nearest_corr(corr, stops[0]['cx'], stops[0]['cy'], 60)
    b, bv = nearest_corr(corr, stops[-1]['cx'], stops[-1]['cy'], 60)
    path = astar(corr, a, b) if av > 0.01 and bv > 0.01 else None
    pts = None
    if path and len(path) > 2:
        pts = [[int(p[0] * SC), int(p[1] * SC)] for p in path]
        # decimate very dense straight bits lightly: keep every point if < 1200, else every 2nd
        if len(pts) > 1200:
            pts = pts[::2] + ([pts[-1]] if pts[-1] != pts[::2][-1] else [])
    else:
        print('FALLBACK stops line', code)
        pts = [[int(round(s['cx'])), int(round(s['cy']))] for s in stops]
    pa = np.array(pts, dtype=np.float32)
    # monotonic dynamic-programming projection of ordered stops onto the path
    n = len(pa)
    m = len(stops)
    dist = np.empty((m, n), dtype=np.float64)
    for i, s in enumerate(stops):
        dist[i] = np.hypot(pa[:, 0] - s['cx'], pa[:, 1] - s['cy'])
    dp = np.empty((m, n), dtype=np.float64)
    prev = np.zeros((m, n), dtype=np.int32)
    dp[0] = dist[0]
    for i in range(1, m):
        best_val = np.inf; best_k = 0
        pref_val = np.empty(n); pref_idx = np.empty(n, dtype=np.int32)
        for j in range(n):
            if dp[i-1, j] < best_val:
                best_val = dp[i-1, j]; best_k = j
            pref_val[j] = best_val; pref_idx[j] = best_k
        dp[i] = dist[i] + pref_val
        prev[i] = pref_idx
    j = int(np.argmin(dp[m-1]))
    stop_idx = [0] * m
    for i in range(m-1, -1, -1):
        stop_idx[i] = j
        if i > 0: j = int(prev[i, j])
    out[code] = {'points': pts, 'stopIdx': stop_idx}
    print(f'{code:>3} path={len(pts)} stops={len(stops)} t={round(time.time()-t0,1)}s')
json.dump(out, open('assets/route-paths.json', 'w', encoding='utf-8'), separators=(',', ':'))
with open('assets/route-paths.js', 'w', encoding='utf-8') as f:
    f.write('window.ROUTE_PATHS = '); json.dump(out, f, separators=(',', ':')); f.write(';\n')
print('done', round(time.time() - t0, 1), 's')

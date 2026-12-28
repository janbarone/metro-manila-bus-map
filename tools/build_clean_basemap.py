"""Build assets/map-clean.webp: bus-free basemap for the "Bus routes" off setting.

Removes baked bus route ribbons (colored pixels listed in route-index.png) plus
enclosed route-number boxes (white regions bounded by dark borders that contain
route-color pixels), then fills masked pixels by iterative neighbour diffusion
from the surrounding map. Run from the project root:

    python tools/build_clean_basemap.py
"""
from pathlib import Path
import time

from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'


def dilate(a: np.ndarray, n: int) -> np.ndarray:
    d = a.copy()
    for _ in range(n):
        m = d.copy()
        m[1:, :] |= d[:-1, :]
        m[:-1, :] |= d[1:, :]
        m[:, 1:] |= d[:, :-1]
        m[:, :-1] |= d[:, 1:]
        d = m
    return d


def main() -> None:
    t0 = time.time()
    base = Image.open(ASSETS / 'map.webp').convert('RGB')
    W, H = base.size
    idx = Image.open(ASSETS / 'route-index.png').convert('RGBA')
    iw, ih = idx.size
    route_q = np.asarray(idx)[:, :, 3] > 0

    # Quarter-resolution non-dark mask: dark neutral pixels are borders/text;
    # colored route fills are treated as part of the enclosed badge interior.
    q = np.asarray(base.resize((iw, ih), Image.Resampling.NEAREST)).astype(np.int16)
    mx = q.max(axis=2)
    mn = q.min(axis=2)
    non_dark = ~((mx < 135) & ((mx - mn) < 40))

    # Run-length union-find connected components of non-dark regions.
    parent: list[int] = []
    touches: list[bool] = []

    def find(a: int) -> int:
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra
            touches[ra] = touches[ra] or touches[rb]

    prev: list[tuple[int, int, int]] = []
    runs_by_row: list[list[tuple[int, int, int]]] = []
    for y in range(ih):
        row = non_dark[y]
        d = np.diff(np.concatenate(([0], row.view(np.int8), [0])))
        starts = np.where(d == 1)[0]
        ends = np.where(d == -1)[0] - 1
        cur: list[tuple[int, int, int]] = []
        p = 0
        L = len(prev)
        for s, e in zip(starts.tolist(), ends.tolist()):
            lab = None
            while p < L and prev[p][1] < s:
                p += 1
            k = p
            while k < L and prev[k][0] <= e:
                pl = prev[k][2]
                if lab is None:
                    lab = pl
                else:
                    union(lab, pl)
                k += 1
            edge = y == 0 or y == ih - 1 or s == 0 or e == iw - 1
            if lab is None:
                lab = len(parent)
                parent.append(lab)
                touches.append(edge)
            else:
                lab = find(lab)
                if edge:
                    touches[lab] = True
            cur.append((s, e, lab))
        prev = cur
        runs_by_row.append(cur)

    touching = set()
    for i in range(len(parent)):
        r = find(i)
        if touches[i] or touches[r]:
            touching.add(r)

    # Enclosed components that contain route colors are route-number boxes.
    box_roots = set()
    for y in range(ih):
        row_route = route_q[y]
        if not row_route.any():
            continue
        for s, e, lab in runs_by_row[y]:
            if row_route[s:e + 1].any():
                r = find(lab)
                if r not in touching:
                    box_roots.add(r)

    erase_q = np.zeros((ih, iw), dtype=bool)
    for y in range(ih):
        row_route = route_q[y]
        if not row_route.any():
            continue
        for s, e, lab in runs_by_row[y]:
            if find(lab) in box_roots:
                erase_q[y, s:e + 1] = True

    # Upsample to base resolution (route-index is half of map.webp).
    erase2 = np.repeat(np.repeat(erase_q, 2, axis=0), 2, axis=1)[:H, :W]
    route2 = np.repeat(np.repeat(route_q, 2, axis=0), 2, axis=1)[:H, :W]
    mask = dilate(erase2, 6) | dilate(route2, 3)

    out = np.asarray(base).astype(np.float32)
    out[mask] = 247.0
    for _ in range(42):
        pad = np.pad(out, ((1, 1), (1, 1), (0, 0)), mode='edge')
        avg = (
            pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
            + pad[1:-1, :-2] + pad[1:-1, 1:-1] + pad[1:-1, 2:]
            + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
        ) / 9.0
        out[mask] = avg[mask]

    out = np.clip(out, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(ASSETS / 'map-clean.webp', 'WEBP', quality=88, method=6)
    print(f'wrote {ASSETS / "map-clean.webp"} ({mask.sum():,} masked px) in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    main()

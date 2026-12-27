# Greater Manila Area City Bus System — Route Explorer

An interactive web version of the **Greater Manila Area City Bus System** map (as of December 2026). Pick routes, map symbols or a trip origin/destination and the map highlights the relevant parts while everything else fades back.

## Features

- **Route slicer for every legend entry** — all 40 routes with their original colour badges, names and "via" descriptions.
- **Highlight selected routes** — selected routes stay in full colour with a glow/outline; the rest of the map fades. Multiple routes can be selected at once.
- **Highlight places along a route** — when a route is selected, the names of stops/places along it are highlighted in yellow right on the map.
- **Clickable routes on the map** — hover a route line to see its name, click it to highlight it and open its details.
- **Route detail panel** — selecting a route opens a panel on the right with:
  - the actual route shape at the top (the isolated route cutout),
  - an ordered list of station names along the route below,
  - a **Show on map** button that zooms to the route, and clickable stops that jump to each stop.
- **No highlight option** — the "No highlight · Show the full original map" option (active by default) shows the untouched original map with no highlights.
- **Symbols slicer** — eight extra layers that can be highlighted independently or together with routes:
  - Origin / Destination circles
  - Bus stops (stop markers)
  - Connecting stops (badge/interchange boxes)
  - LRT-1, LRT-2, MRT-3 station icons
  - Airport icons
  - Pasig River Ferry terminals
- **Plan a trip (From → To)** — choose an origin and destination from the dropdowns. The explorer automatically highlights the best route(s) and lists optional itineraries (direct or with transfers); click any optional itinerary to preview/highlight it. Transfers are shown as "via [stop]".
- **Search** — filter routes and symbols by code, destination, "via" street or symbol name (accent-insensitive, so `dasmarinas` matches `DASMARIÑAS`).
- **Select all / Clear / Reset**, keyboard shortcuts (`/` focuses search, `Esc` clears highlights), shareable URL hash (`#routes=7,65&symbols=bus_stops,ferry`).
- **Pan & zoom** — drag, wheel/pinch zoom, double-click zoom, zoom buttons, fit-to-screen and fullscreen.
- **Responsive** — sidebar becomes a drawer on mobile and the route detail panel becomes a slide-over on small screens.
- **Runs from disk** — no build step or server required to view; open `index.html` directly.

## View locally

Open `index.html` in a modern browser, or serve the folder:

```bash
python -m http.server 8765
# then open http://127.0.0.1:8765/
```

## Project structure

```
index.html              Page shell + accessible controls
styles.css              Layout, sidebar, planner, detail panel, responsive styles
app.js                  Selection, search, symbols, trip planner, map interaction
assets/
  map.webp              Base map, 5469 × 7985 (half of the 10938 × 15969 source)
  route-index.png       Compact route-ID index used for click/hover hit-testing
  routes.json / .js     Route metadata (names, colours, cutout positions)
  routes/<code>.webp    Transparent route highlight cutouts with baked outline/glow
  labels/<code>.webp    Yellow place-name highlight cutouts for each route
  symbols.json / .js    Symbol metadata
  symbols/<id>.webp     Symbol highlight cutouts (8 symbols)
  route-stops.json / .js  Ordered stop names per route + canonical stop index
  favicon.svg
source/
  FINAL_METRO MANILA BUS MAP.png   Original source image
tools/
  build_assets.py       Builds map.webp + route cutouts + routes metadata
  extract_capsules.py   Detects white stop markers (bus stops)
  symbols_build.py      Detects and builds the 8 symbol cutouts
  ocr_merge_halfonly.py Cleans and merges OCR labels from the map
  build_stops_draft.py  Associates labels with routes via stop markers/proximity
  order_stops.py        Orders each route's stops along the route shape
  build_route_data.py   Applies manual clean-up and writes route-stops data
  build_label_cuts.py   Builds the yellow place-name highlight cutouts
```

## Notes on the data

- The highlight cutouts are generated from the source map by colour-segmenting each route's line colour, accounting for the large semi-transparent grey watermark over the map (≈ 2/7 overlay blend), which would otherwise break routes into fragments.
- **23 (Alabang – PITX/Lawton)** uses grey (which also appears in antialiased text), so it is restricted to its corridor and stray specks are removed.
- **55 (Lancaster – PITX)** is black; it is isolated from text/outlines with morphology inside its corridor.
- **31 (Trece Martires – PITX)** and **TA (Trece Martires – One Ayala)** share the same pink line. Route 31 covers the shared southern section up to PITX; TA covers the full route to One Ayala.
- Route **2** and route **65** use two shades in different sections; both are included.
- **Station names** are read from the map labels with OCR and then cleaned/ordered automatically, with manual corrections for the routes where needed. Some minor omissions or merged names are possible — the map itself notes that not all stops are included. The trip planner is built on these mapped stops and route sequences; it is a guide, not an official routing engine.
- **Symbol detections**:
  - Bus stops = white capsule stop markers (96 markers).
  - Connecting stops = outlined route-badge/interchange boxes.
  - Origin/destination = numbered terminal circles.
  - LRT-1 / LRT-2 / MRT-3 / Airport / Ferry icons are detected by their fill colours (including their watermark-blended shades) or logo colours.

## Regenerating the assets

Requires Python 3 with Pillow and NumPy.

```bash
python tools/build_assets.py       # base map + route cutouts (takes several minutes)
python tools/extract_capsules.py   # stop markers
python tools/symbols_build.py      # symbol overlays
# OCR-based stop data (requires the OCR JSON files and manual route overrides):
python tools/ocr_merge_halfonly.py
python tools/build_stops_draft.py
python tools/order_stops.py
python tools/build_route_data.py
python tools/build_label_cuts.py
```

`build_assets.py` reads `source/FINAL_METRO MANILA BUS MAP.png`. The OCR scripts expect the OCR JSON outputs described in the script headers / temporary folder used during extraction.

## Disclaimer

Unofficial map for informational purposes only. Based on the user-supplied map "FINAL_METRO MANILA BUS MAP.png" — not drawn to scale; actual routes may vary and not all stops are included. The Greater Capital Region Railway System, P2P bus routes, BGC bus, ferries and train services are not shown on the original map.

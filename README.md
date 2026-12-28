# Greater Manila Area Commuter System — Route Explorer

An interactive web version of the **Greater Manila Area Commuter System** map (as of December 2026), combining the City Bus System map with the Metro Manila rail network. Select routes, map symbols or a trip origin/destination and the map highlights the relevant parts while everything else fades back.

> Full architecture, data pipeline, issue/fix history and testing documentation: [`DOCUMENTATION.md`](DOCUMENTATION.md).
>
> Live site (Vercel): https://metro-manila-bus-map.vercel.app/

## Features

- **Map in a fixed frame, pan/zoom inside it** — the map viewport stays fixed on screen; dragging moves the map content only inside its clipped box. Zoom in / Zoom out / Fit buttons sit at the bottom-right, and the mouse wheel zooms around the cursor. Selecting a route automatically zooms to capture the whole route; zooming out (buttons, wheel, or Fit) is always available.
- **Route slicer for every legend entry** — all 40 routes with original colour badges, names and "via" descriptions.
- **Highlight selected routes** — selected routes stay full colour with a glow/outline; everything else fades. Multiple routes can be selected at once. Map callouts for trip endpoints show the role before the name (`FROM PITX`, `TO Katipunan`), and active itineraries automatically zoom to the used route segment(s) rather than the whole route extent.
- **Clickable routes on the map** — hover a route line to see its name; click to highlight it and click the same route again to deselect it.
- **Place labels as interactive callouts** — selected routes show their stop/place names as bold, slightly larger callouts (no highlight by default) for easy reading. Clicking a callout highlights that stop, opens its details and scrolls to it in the station list. Clicking a stop in the details panel highlights its callout on the map in yellow.
- **Route detail panel (hidden initially, opens automatically)** — selecting any route (from the route list, search results, trip planner, map click or a callout) opens the details pane and auto-zooms the map to the route. It can still be toggled with the **Details / Hide** arrow on the right edge of the map. It shows:
  - an ordered list of stations along the route below,
  - **Available route to transfer:** labels — plain grayed-out text with colored route badges for other routes serving that stop (no highlight); each badge shows a small bus/train icon plus a `(BUS)` / `(TRAIN)` note, and the detail header notes `Bus route` or `Train line`,
  - **TRANSFER HERE** labels — a highlighted green pill at the transfer point(s) of the active planner itinerary,
  - clickable transfer-route badges that open a **draggable, wheel-zoomable map popout**, highlighting that route and the station; the selected station label itself turns bold/larger/yellow and reads e.g. "Fairview transferring to SAPANG PALAY - PITX",
  - stop dots and panel accents coloured by the active route,
  - a **⇅ direction toggle** beside the Stations title to reverse the station order; trip itineraries automatically orient each route's list to follow the trip direction.
- **No highlight option** — "No highlight · Show the full original map" (active by default) clears every highlight, planner result and details panel, restoring the untouched full map.
- **Select all / Deselect all / Clear** — select or deselect all currently filtered routes and symbols; **Clear** also resets the search filter, planner and all highlights. Disabled states update automatically.
- **Symbols slicer (collapsible)** — a collapsed Symbols section expands to eight independently highlightable layers: Origin/Destination circles, Bus stops, Connecting stops (interchange boxes), LRT-1, LRT-2, MRT-3, Airport icons and Pasig River Ferry terminals.
- **Rail network integration** — Metro Manila rail lines from the supplied December 2026 rail map (LRT-1, LRT-2, MRT-3, MRT-4, MRT-7, MRT-9 and NSCR, with NAIA/PITX and Tutuban branches) are overlaid on the bus map and listed in a **Rail lines** sidebar section. They can be highlighted, inspected in the details panel, clicked on the map, and shown as callout stations. A **Rail map** button (sidebar or map controls) opens the full supplied rail map as a zoomable reference photo. When a suggested route contains no train leg, train lines are automatically hidden on the map.
- **Collapsible sidebar sections** — Rail lines, Routes and Symbols are collapsed by default and expand on click; typing in search temporarily reveals matching entries.
- **Always-visible display controls** — no settings icon is needed:
  - **Train settings panel** (top-left of the map area, outside the left pane) with **Trains** on top and its two sub-options indented underneath: **Operational** (LRT-1, LRT-2, MRT-3) and **Under construction / planned** (MRT-4, MRT-7, MRT-9, NSCR and extensions). Operational rail is ticked by default; planned/under-construction rail is unticked by default. Bus lines are always shown, and these controls also filter planner options and stop lists.
  - **Night mode** button at the bottom of the map-controls column (bottom-right).
- **Plan a trip (From → To)** — searchable From and To comboboxes:
  - a **Best route** toggle switches between **Buses only** and **Include trains** (the default includes trains); the selected mode is applied to the planner graph, best route and optional routes. Planned/under-construction rail lines and future rail extension stops are excluded unless **Under construction / planned** is ticked in the train panel, and disabled bus/train layers are excluded dynamically,
  - pressing the field or its search icon opens route groups collapsed by default; click a route header to expand/collapse its stops (with a stop count and chevron),
  - typing filters directly, with matching stop names shown cleanly without route badges (matching stops first and route-name matches after),
  - each leg in **Best route** and **Optional routes** is labelled with its mode in text, e.g. `MRT-3 (TRAIN) via Santolan- Annapolis to 1 (BUS)`, with a route-coloured dot so bus↔bus, bus↔train, train↔train and train↔bus transfers are easy to spot; best and optional routes are clickable to switch the map highlight. Whenever an enabled train route can serve the trip, at least one train option is guaranteed to appear in the suggestions (even if shorter bus options fill the list),
  - transfers are shown as "via [stop]".
- **Reset** — the planner's Reset resets From/To, planner results, highlights and route details.
- **Search** — filter routes and symbols by code, destination, "via" street or symbol name (accent-insensitive), with a working clear (×) button in the search box.
- **Cleaner map canvas** — the baked-in IMPORTANT NOTES box is removed from the base map and moved back to the sidebar's **Important notes** section (including a Station data subsection), with an **About** button below it that opens an in-page credits dialog (credits to **u/peenoiseAF__**, **u/IceStatus4090** and **u/rubyemerald16**; created by **u/JJJJJQQQQ2229**; includes the Reddit post link). The map legend stays on the map at bottom-right.
- **Trip segment focus** — during a transfer plan, each bus route shape stays visible at 25% opacity while the portion actually used between boarding and alighting/transfer is highlighted at 100% (using clipped route-segment overlays); rail lines follow the same rule: selected train lines stay faint as context, only the used rail segment is highlighted at 100%, unused rail stations/callouts fade to 25%, and other train lines fade to 12%. For an active trip plan, the Stations list shows the complete journey from origin to final destination across all legs, in travel order: transfer points are merged into one row marked **TRANSFER HERE** with the connecting route badge, unused stations are hidden, and the final stop is tagged **Destination**. The trip header shows the origin → destination and route sequence. Available-transfer rows are only shown in single-route mode (not during an active trip) to avoid confusing them with required transfers.
- **Shareable URL hash** — `#routes=7,65&symbols=bus_stops,ferry`.
- **Responsive** — sidebar and route details become slide-over drawers on mobile.
- **Runs from disk** — no build step or server needed to view; open `index.html` directly.

## View locally

Open `index.html` in a modern browser, or serve the folder:

```bash
python -m http.server 8765
# then open http://127.0.0.1:8765/
```

The project is deployed as a static site on Vercel (`https://metro-manila-bus-map.vercel.app/`); `.vercelignore` limits uploads to the public site files (`index.html`, `styles.css`, `app.js`, `assets/`).

## Project structure

```
index.html              Page shell + accessible controls
styles.css              Layout, sidebar, planner, callouts, detail panel, responsive styles
app.js                  Selection, search, symbols, callouts, trip planner, route details
assets/
  map.webp              Base map, 5469 × 7985 (half of the 10938 × 15969 source)
  route-index.png       Compact route-ID index used for click/hover hit-testing
  routes.json / .js     Route metadata (names, colours, cutout positions)
  routes/<code>.webp    Transparent route highlight cutouts with baked outline/glow
  symbols.json / .js    Symbol metadata
  symbols/<id>.webp     Symbol highlight cutouts (8 symbols)
  route-stops.json / .js  Ordered stop names per route + canonical stop index
  route-paths.json / .js  Ordered route centerlines used to clip used trip segments
  rail-lines.json / .js  Curated rail lines, services and planner stops on the bus-map coords
  rail-map.webp          Full rail map reference photo (half-resolution)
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
  build_route_paths.py  Builds route centerline polylines for segment clipping
  build_rail_data.py    Builds rail-lines data, matching shared bus/rail stations
  clean_base_map.py     Rebuilds map.webp with the baked notes box removed
```

## Notes on the data

- The highlight cutouts are generated from the source map by colour-segmenting each route's line colour, accounting for the large semi-transparent grey watermark over the map (≈ 2/7 overlay blend), which would otherwise break routes into fragments.
- **23 (Alabang – PITX/Lawton)** uses grey (which also appears in antialiased text), so it is restricted to its corridor and stray specks are removed.
- **55 (Lancaster – PITX)** is black; it is isolated from text/outlines with morphology inside its corridor.
- **31 (Trece Martires – PITX)** and **TA (Trece Martires – One Ayala)** share the same pink line. Route 31 covers the shared southern section up to PITX; TA covers the full route to One Ayala.
- Route **2** and route **65** use two shades in different sections; both are included.
- **Station names** are read from map labels with OCR, then cleaned and ordered automatically, with manual corrections for routes where needed. Duplicate place names at different physical locations are disambiguated (for example `Malanday (SJDM)` / `Malanday (Valenzuela)`, `Manggahan (Quezon City)` / `Manggahan (Trece Martires)`, `Central (Manila)` / `Central (Quezon City)`, `Blumentritt (LRT)` / `Blumentritt (España)`, and three separate `Tandang Sora` stops). Transfers are only offered at stops that physically match on both routes, and itineraries that simply split a direct route into more rides are filtered out. Minor omissions or merged names are still possible — the original map notes that not all stops are included. The trip planner is built from these mapped stops and route sequences; it is a guide, not an official routing engine.
- **Map callouts** are generated from route-stop coordinates in `assets/route-stops.js`, positioned in screen space with collision avoidance so labels stay readable at fit-to-screen scale.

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
python tools/build_rail_data.py
python tools/build_route_paths.py
```

`build_assets.py` reads `source/FINAL_METRO MANILA BUS MAP.png`. The OCR scripts expect the OCR JSON outputs described in the script headers / temporary folder used during extraction.

## Disclaimer

Unofficial map for informational purposes only. Based on the user-supplied map "FINAL_METRO MANILA BUS MAP.png" — not drawn to scale; actual routes may vary and not all stops are included. The Greater Capital Region Railway System, P2P bus routes, BGC bus, ferries and train services are not shown on the original map.

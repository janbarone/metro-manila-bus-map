# Metro Manila Bus Map Explorer — Project Documentation

## 1. Overview

The **Greater Manila Area Commuter System Explorer** is an interactive web version of the bus map titled **“Greater Manila Area City Bus System — As of December 2026”**, combined with the December 2026 Metro Manila rail map. It lets a user browse the original map, highlight one or several of the 40 bus routes, toggle map symbol layers, inspect a route's station list, and plan a trip with origin/destination comboboxes or by clicking station names directly on the map.

- **Repository:** `janbarone/metro-manila-bus-map`
- **Live site:** https://janbarone.github.io/metro-manila-bus-map/
- **Source map:** `source/FINAL_METRO MANILA BUS MAP.png` (10938 × 15969)
- **Runtime:** static HTML/CSS/JavaScript — no framework, no bundler, no runtime server required
- **Local preview:** `python -m http.server 8765 --bind 127.0.0.1` then open `http://127.0.0.1:8765/`

The project is unofficial and is based on the supplied map image. It is an informational guide, not an official LTFRB/operator routing engine.

---

## 2. Project Goals

1. Preserve the original map's visual language: route colors, route badges, stop labels, legend, and symbols.
2. Make the large, dense map readable on a normal screen by turning selected routes and stops into interactive overlays instead of relying only on the baked-in raster image.
3. Provide a practical trip planner that uses the stops actually shown on the map.
4. Keep the map frame fixed while allowing pan and zoom inside it.
5. Make transfer information honest: only offer a transfer where two routes physically share the same mapped stop.
6. Remain deployable as a purely static GitHub Pages site.

---

## 3. Current Feature Set

### 3.1 Map and viewport

- The map is displayed in a fixed frame. The page itself does not scroll the map away.
- Pan by dragging, zoom by mouse wheel or the **+ / − / Fit / Fullscreen** controls at the bottom-right.
- Zoom is clamped and the map is clamped to the viewport so it cannot be lost off-screen.
- Selecting one or more routes automatically zooms the view to fit the selected route geometry. During an active itinerary, auto-zoom instead fits only the used leg segments (bus centerline points and used stop boxes/rail station coordinates, plus label padding) rather than the whole route extents.
- The map is rendered at half the source resolution (`assets/map.webp`, 5469 × 7985) with the baked-in **IMPORTANT NOTES** box removed; the legend stays on the map at bottom-right.

### 3.2 Route slicer

- All **40 routes** appear in the sidebar with their original map badge colors, codes, names, and any “via” description.
- Click a route to select/highlight it; click it again to deselect.
- Multiple routes can be selected at once.
- **Select all / Deselect all / Clear** operate on the currently filtered visible routes and symbols.
- **No highlight** clears highlights and restores the untouched map view.
- Selected routes are shown as removable colored chips in a bar over the map.

### 3.3 Map symbols slicer

The Symbols section is a collapsible group that exposes eight independent map layers:

| Layer | Count on map |
|---|---:|
| Origin / Destination | 9 |
| Bus Stops | 96 |
| Connecting Stops | 55 |
| LRT-1 | 22 |
| LRT-2 | 9 |
| MRT-3 | 11 |
| Airport | 2 |
| Pasig River Ferry | 4 |

Symbols can be toggled independently of routes; their cutouts are composite transparent WebP images.

### 3.4 Map overlays and clickable routes

- Every route has a transparent cutout with a baked glow/outline (`assets/routes/<code>.webp`) so highlighted routes remain crisp against the base map, including when the map is scaled.
- Hovering the map shows a tooltip with the route name under the cursor; the hit test uses `assets/route-index.png`, where pixel channel `R = route index × 5`.
- Clicking a route line on the map toggles that route, matching the sidebar behavior.

### 3.5 Interactive place/station callouts

- For selected routes, every mapped stop is rendered as a DOM button in `#callout-layer`:
  - Bold, readable dark text with a white text-shadow, positioned in screen space and collision-avoided so labels do not cover one another.
  - Labels stay at fixed sizes independent of map zoom, so they remain readable when zoomed out.
  - Deterministic placement order (sorted by map Y/X/key) means highlighting a stop never moves other labels.
  - Clicking a stop label fills the trip planner **From/To** field as described below; selected stops get blue **FROM** / green **TO** styling.
  - Context stops during an itinerary are faded to 25% opacity; stops on the used part of the journey are full opacity.
  - While picking a From/To stop on the map, all highlighted-route callouts become full opacity so they are easy to pick.

### 3.6 Route detail panel

- Hidden initially; opens automatically when a route is selected from the sidebar, search, map, trip result, or callout, and can be toggled with the right-edge **Details / Hide** tab.
- Shows the active route's badge, name, “via” description, station count, and an ordered station list.
- The **⇅** direction toggle beside “Stations” reverses the list.
- In single-route mode, each stop can show **Available route to transfer:** in plain gray text followed by route-colored badges for other routes serving the same mapped stop. Each badge includes a small bus/train icon and a `(BUS)` / `(TRAIN)` note, and the detail header labels the active route as `Bus route` or `Train line`. Clicking a badge opens the zoomed popout map at that stop/route.
- A stop in the list can be clicked to highlight its callout on the map.
- The popout map is draggable and wheel/button-zoomable, shows all stop labels for the focused route, uses a highlighted ring, and styles the selected label in bold/yellow with a sub-label such as `Fairview transferring to SAPANG PALAY - PITX`.

### 3.7 Trip planner

- **From** and **To** comboboxes support:
  - grouped stops by route in collapsible accordion sections (collapsed by default),
  - flat filtered results while typing, matching stop names first and route-name matches after,
  - keyboard navigation (`ArrowUp/Down`, `Enter`, `Escape`).
- **Select from the map** appears at the top of both dropdowns (both grouped and search modes). Choosing it:
  - closes the menu,
  - highlights the target field and shows a banner: “Click a station label on the map to set From/To” with **Cancel** (Esc also cancels),
  - reveals all mapped route labels of currently highlighted routes (if no route is highlighted, the banner asks the user to highlight a route first),
  - does **not** add extra labels over the baked map.
- Clicking a station label on the map in normal mode fills From first, then To, following the currently active/focused field. Clicking the same label again clears it. If a station already in the opposite field is chosen for the explicit field, the values swap so From and To stay distinct.
- The planner shows:
  - **Best route** (automatic map highlight),
  - up to five **Optional routes** (also clickable to switch the map highlight),
  - each leg chip displays the route code plus an explicit `(BUS)` / `(TRAIN)` mode label and a route-coloured dot, with `via <stop> to` between transfer legs to visualise bus↔bus, bus↔train, train↔train and train↔bus connections (text labels are used instead of ambiguous mode icons),
  - rail-using candidates are exempt from bus-only dominance pruning, and the result chooser guarantees at least one train option is shown whenever an enabled train itinerary exists for the trip,
  - ride count, intermediate stop count, and `via [transfer stop]` labels.
- **⇅ Swap** exchanges From/To and recomputes the itinerary in the new direction.
- Stop search dropdowns show only stop names (no route badges) for both From and To fields.
- **Reset** clears From/To, the result, route highlights, details, and filters where applicable.

### 3.8 Itinerary visualization

- When an itinerary is active:
  - selected routes' full shapes are kept at **25% opacity** as context,
  - the actually used segment of each leg is drawn at **100% opacity** using a clipped copy of the route cutout (`canvas.leg-used-overlay`) derived from the ordered route centerline in `assets/route-paths.json`;
  - for rail legs, the whole selected train line stays at 22% opacity (`rail-group.context`) while a full-opacity SVG polyline draws only the used station span (`rail-used-group`), unused rail station dots/callouts fade to ~25%, and other rail lines fade to 12% (`rail-group.itinerary-dim`). Planner leg indices are translated to full stop-array indices so future rail stops excluded from the planner graph (e.g., LRT-2 future extensions) do not shift the highlighted segment or station list.
- **Map picking exception:** while the user is in “Select from the map” mode for either From or To, the 25% context fade is temporarily suppressed so all highlighted routes and their station labels remain fully visible.
- The detail panel switches to **TRIP** mode:
  - title: `Origin → Destination`,
  - route sequence (e.g., `Route 2 → Route 65`),
  - one combined station list spanning every leg in travel order,
  - transfer stations merged into a single row with a green **TRANSFER HERE** pill and the connecting route badge,
  - the final stop tagged **Destination**, the first stop tagged **Origin**,
  - stale per-leg “destination” tags from the old segmented view no longer appear at intermediate transfer stops,
  - available-transfer helper rows are hidden while a trip is active.

### 3.9 Rail network integration

- The supplied December 2026 rail map was analyzed and integrated as:
  - **Interactive rail overlays on the bus map** (`assets/rail-lines.json/.js` + `#rail-layer` SVG):
    - LRT-1, LRT-2, MRT-3, MRT-4, MRT-7, MRT-9 (main + NAIA/PITX branch), NSCR (main + Tutuban branch).
    - Operational sections are drawn solid; under-construction/proposed lines and future extensions (LRT-1 Cavite extension, LRT-2 west/east extensions) are dashed.
    - Station dots and line hit areas are clickable from the map; selected lines get brighter lines/glow and DOM station callouts.
    - Shared bus/rail stations reuse the bus-map coordinates and canonical names so transfers line up and callouts merge.
  - **Rail lines sidebar section** with selectable line rows, colored badges, operational/planned status text, and a **Rail map ↗** button.
  - **Rail map reference modal** (also opened by the train button in the map controls): full supplied rail map photo with zoom 100–400%, scroll/pan, Fit, backdrop/Esc close.
  - **Planner rail toggle** in the trip planner: **Buses only** vs **Include trains** (default). The toggle filters the planner graph (including best/optional routes and all legs) and recomputes an active plan immediately.
  - **Rails in planner details/itinerary**: rail legs are shown in chips/badges with their line codes, route detail panel lists only the used rail station span in travel order, available-transfer badges include bus and rail routes, used rail segments are highlighted on the map SVG (with halo/100% overlay) while full rail routes stay as context at 22% opacity and non-selected rail lines drop to 12%, and rail transfer badges open the zoomed popout rendered as an inline SVG line on the bus base map.
  - URL hash selection now accepts rail service codes too (e.g., `#routes=6,LRT-2,MRT-7`).
- PNR Inter-Provincial Commuter is outside the Metro Manila panel coverage and remains available in the rail map reference photo; the Metro Manila panel lines are in the interactive planner.

### 3.10 Collapsible lists, always-visible controls and night mode

- **Rail lines**, **Routes** and **Symbols** are collapsible sections in the sidebar (collapsed by default). Each header shows a chevron, count and `aria-expanded`; typing in the search box temporarily reveals matching rows, then restores the collapsed state when the query is cleared.
- There is **no settings icon**; controls are always visible:
  - **Train settings panel** (`#quick-settings`) sits at the top-left of the map area, outside the sidebar. **Trains** is the top-level checkbox and **Operational** / **Under construction / planned** are indented beneath it in a nested column (not on the same level), connected by a subtle branch rule. Default states: **Trains** on; **Operational** rail lines on (LRT-1, LRT-2, MRT-3); **Under construction / planned** off (MRT-4, MRT-7, MRT-9 both services, NSCR both services, plus future segments/extensions of LRT-1/LRT-2). Sub-options disable when **Trains** is off. The train panel floats over the map area; map fit retains the original viewport dimensions and padding.
  - **Night mode** (`#quick-night`, `aria-pressed`) is the bottom button in the map-controls column at the bottom-right. It switches a dark interface theme across the sidebar, planner, details, modals, popout, map chrome, train panel and controls (`body.night-mode`).
- Bus lines are always displayed; there is no hide-bus option or alternate bus-free basemap.
- Settings changes rebuild the planner graph (filtering future rail stops when planned rail is off), prune selections that are no longer visible, refresh search/visibility state, re-render the rail SVG and combo groups, and recompute an active itinerary if needed. With the default settings, trip results only use operational rail lines and bus routes; **Buses only** mode excludes all rail lines dynamically.
- The sidebar footer under **Important notes** has an **About** button (`.about-btn`) that opens the `#about-modal` in-page dialog with credits to **u/peenoiseAF__**, **u/IceStatus4090** and **u/rubyemerald16**, “This page is created by u/JJJJJQQQQ2229”, and the Reddit post link (`https://www.reddit.com/r/commutersph/s/xxNiagdM3c`). Close via ×, backdrop, or Esc.
- **Train lines follow the suggested route:** if an active suggested itinerary contains no rail leg, the rail SVG layer and rail callouts are hidden; they reappear when the suggestion includes a train or when the planner is reset. Manually selecting a rail line while a bus-only plan is active still lets that selected rail line show.

### 3.11 Search, URL hash, responsive layout

- Sidebar search filters routes and symbols by code, destination, via street, or symbol name (accent-insensitive).
- State is reflected in the URL hash: `#routes=7,65&symbols=bus_stops,ferry`.
- On narrow screens the sidebar and detail panel become slide-over drawers.
- Runs from disk or static hosting; all data assets are plain JS/JSON/images.

---

## 4. Architecture

### 4.1 File layout

```
index.html                  Page shell, controls, planner, detail panel, popout modal
styles.css                  Layout, sidebar, planner, callouts, detail panel, responsive rules
app.js                      All runtime logic in one IIFE
assets/
  map.webp                  Half-resolution base map (5469 × 7985)
  route-index.png           Compact route hit-test index (R = route index × 5)
  routes.json / .js         Route metadata: code, name, via, color, cutout file/bbox
  routes/<code>.webp        Route cutouts with baked glow/outline
  symbols.json / .js        Symbol metadata and bboxes
  symbols/<id>.webp         Symbol cutout layers (8 composite layers)
  route-stops.json / .js    Ordered stop names/coordinates per route + canonical stop list
  route-paths.json / .js    Ordered route centerlines + stop projection indices
  favicon.svg
source/
  FINAL_METRO MANILA BUS MAP.png
tools/
  build_assets.py           Base map + route cutouts + routes metadata
  extract_capsules.py       Detects white stop markers
  symbols_build.py          Builds symbol cutout layers
  ocr_merge_halfonly.py     Cleans/merges OCR labels from the map
  build_stops_draft.py      Associates OCR labels with routes
  order_stops.py            Orders stops along each route corridor
  build_route_data.py       Final clean-up and route-stops writer
  build_route_paths.py      Route centerlines and monotonic stop projection
  clean_base_map.py         Rebuilds map.webp without the baked notes box
README.md                   User-facing overview and asset regeneration notes
DOCUMENTATION.md            This document
```

Current data size: **40 routes**, **637 route-stop entries**, **290 unique mapped stops**, **8 symbol layers**.

### 4.2 Runtime data loading

`index.html` loads, in order:

1. `assets/routes.js` → `window.MAP_DATA`
2. `assets/symbols.js` → `window.SYMBOLS_DATA`
3. `assets/route-stops.js` → `window.ROUTE_STOPS`
4. `assets/route-paths.js` → `window.ROUTE_PATHS`
5. `app.js`

`app.js` runs as one IIFE. It reads those globals into `routes`, `SYMBOLS`, `ROUTE_STOPS`, and `ROUTE_PATHS`; there is no module system or external dependency.

### 4.3 Runtime state model

Key state variables:

- `selectedRoutes: Set<code>` and `selectedSymbols: Set<id>`
- `activeRoute`: route shown in the detail panel
- `detailOpen`: whether the detail panel is open
- `highlightedStopKey`: stop currently highlighted from the detail list
- `tripFrom`, `tripTo`: planner stops
- `tripActiveField`: which planner field should receive a map click
- `tripMapPickField`: non-null while “Select from the map” is waiting for a map click
- `tripItineraries`, `activeTripBest`, `activeItinerary`
- `scale`, `tx`, `ty`, `zoomFactor`, `baseFitScale`: map transform and zoom
- `popState`: zoomed popout route/stop view state
- `stationReversed`: detail station direction toggle

`updateUI()` is the central render coordinator. It updates sidebar selections, chips, overlay classes, `syncOverlays()`, `renderDetail()`, `renderCallouts()`, `syncMapPickUI()`, quick-action states, and the URL hash.

### 4.4 Map coordinate and overlay model

- `#map-world` contains the base map, `#dim-layer`, and `#overlay-layer`; it is transformed with `translate3d(...) scale(...)`.
- When any route/symbol is selected, `#dim-layer` fades the base map so cutout overlays stand out.
- Route cutout overlay `<img>` elements are created lazily per route and positioned from `routes.json` bounding boxes.
- Because the cutouts include a baked glow/outline, no CSS drop-shadow/filter is required; this was chosen for rendering reliability in headless Chrome and performance.
- Callout labels live in a separate screen-space layer (`#callout-layer`) so they stay legible at any zoom level and can be positioned with collision avoidance independent of the map raster.

### 4.5 Callout layout

- Stop keys combine normalized name and rounded map coordinates: `normalize(name)|round(cx/20)|round(cy/20)`.
- Callouts are sorted by map Y, map X, and key before placement.
- Each label tries a spiral of screen-pixel offsets until it finds a position that does not collide with already-placed labels or leave the viewport.
- Placement is deterministic, so highlighting a label or changing active route does not cause other labels to jump.
- Coordinates come from OCR label centers; the actual route centerline projection for itinerary clipping uses the route paths built by the tools.

### 4.6 Used-segment clipping

`buildUsedLegOverlay(leg)` creates a `<canvas>` for a route leg:

1. Draw the route's extracted cutout image into the canvas at the route's bbox offset.
2. Build a mask on a separate canvas containing only the centerline polyline points between the leg's projected `fromIndex` and `toIndex`.
3. Add circular masks at each stop along that segment to include stop markers/badge blocks.
4. Apply `destination-in` to clip the route cutout to the mask.
5. Append the clipped canvas as `.leg-used-overlay` at 100% opacity over the 25% context route image.

The stop projection indices are generated offline by dynamic programming so they are monotonic along the route centerline.

### 4.7 Planner graph and itinerary search

`buildPlannerGraph()` creates:

- `stopByKey`: canonical normalized stop name → display name
- `routeKeysByCode`: ordered normalized stop list per route
- `stopRoutesIndex`: normalized stop → set of routes serving it

Itinerary search in `computeItineraries(fromKey, toKey)`:

1. **Direct routes:** every route containing both origin and destination.
2. **One-transfer routes:** for every route `r1` from origin, every stop `s` on `r1`, and every route `r2` at `s` (`r2 ≠ r1`), combine `r1: origin → s` and `r2: s → destination`.
3. **Two-transfer routes:** if fewer than four distinct direct/one-transfer route sequences exist, search up to 300 candidate 3-leg sequences (`r1 ≠ r2 ≠ r3`).
4. Sort by `(number of legs, total stops)`.
5. Deduplicate identical route sequences, keeping the shortest version.
6. **Dominance filter:** drop any candidate that has strictly more rides while visiting at least as many stops as an already-kept simpler option. This removes nonsensical options such as splitting a direct route into two buses at an intermediate stop or taking a long detour with more transfers than the direct trip.

A transfer is only possible when both routes contain the exact same canonical mapped stop. The route-stop data cleanup (Section 6) ensures that identical names at different physical locations are no longer merged.

### 4.8 Planner map picking

Two related mechanisms exist:

1. **Normal map click on a callout:** `pickStopForTrip(name)` chooses the next appropriate field (active field if empty, otherwise From then To, alternating after picks). Clicking a station already in From or To clears it. Clicking the station currently in the opposite field while an explicit map-pick field is active swaps From/To so the two fields stay distinct.
2. **Explicit dropdown action:** `startMapPick(which)` sets `tripMapPickField`, closes the menu, closes the mobile sidebar, blurs the input, and updates the UI:
   - `syncMapPickUI()` shows the floating pick banner and highlights the target field.
   - `renderCallouts()` shows only callouts for highlighted routes; it does not create extra labels for every stop on the map.
   - If no callout exists yet, the banner asks the user to highlight a route first.
   - On success/cancel/escape, `tripMapPickField` clears and the banner/field highlight disappear.
3. **Visual restoration while picking:** `syncOverlays()` omits `.context-route` while `tripMapPickField` is set, and `renderCallouts()` omits `.context-callout` while picking, so routes and labels are fully visible during selection instead of being faded by the previous itinerary.

### 4.9 Detail panel rendering

`renderDetail()` handles both modes:

- **Single-route mode:** station list from `ROUTE_STOPS.routes[activeRoute]`, optional reverse toggle, available transfer routes computed from `stopRoutesIndex`.
- **Itinerary mode:**
  - builds combined entries by walking each leg's stop slice in actual travel direction,
  - merges consecutive shared transfer stops into one entry carrying `transferTo`,
  - hides unused stations from the list rather than only fading them,
  - sets `stationReversed` false when entering a new itinerary so the list defaults to origin → destination order (fixing a swap-direction bug where the list could remain reversed),
  - shows a green **TRANSFER HERE** pill at transfer rows and tags the final row **Destination**.

### 4.10 Popout zoom map

`openPopout(code, stop)` displays a zoomed preview of a specific route around a station:

- uses the route cutout clipped/zoomed around the stop,
- renders all stop labels of the route as DOM labels repositioned with the popout transform,
- supports drag, wheel zoom, +/−/reset buttons,
- keeps the selected stop label readable with a ring and a yellow/bold label that includes `transferring to <route name>`.

---

## 5. Asset Generation Pipeline

All static assets are produced offline with Python 3 + Pillow + NumPy.

### 5.1 Base map and route cutouts — `tools/build_assets.py`

- Loads the source PNG.
- Defines a route table with legend swatch color, base map line color, and optional extra map shades:
  - **23** is grey and handled spatially with corridor restrictions.
  - **55** is black and isolated by morphology inside its corridor.
  - **31/TA** share pink; special masks split the shared south section and assign TA-only extra shades.
  - **2 and 65** use two shades in different sections; both are included.
- Assigns each source pixel to a route index using nearest-material color matching and the watermark blend model (watermark ≈ 2/7 grey overlay `[169,171,178]`).
- Removes title/legend/notes regions.
- Writes `assets/map.webp` (half resolution, notes box blanked) and `route-index.png`.
- For each route, crops its mask, closes small holes, dilates for edge coverage, downsamples, and bakes a soft colored glow + dark outline into `assets/routes/<code>.webp`.
- Writes `assets/routes.json/.js`.

### 5.2 Symbols — `tools/symbols_build.py`

Detects/creates composite cutout layers for the eight symbol categories (origin/destination, bus stops, connecting stops, LRT-1, LRT-2, MRT-3, airport, ferry), and writes `symbols.json/.js` and `assets/symbols/*.webp`.

### 5.3 OCR and stop ordering

- `tools/ocr_merge_halfonly.py` cleans/merges OCR labels from the source map.
- `tools/extract_capsules.py` detects white capsule/connecting-stop markers.
- `tools/build_stops_draft.py` associates cleaned labels with routes via nearest capsule or route corridor proximity and writes `tools/stops_draft.json`.
- `tools/order_stops.py` extracts each route corridor and orders stops along it with A* + nearest corridor projection, writing `tools/route_stops_auto.json`.
- `tools/build_route_data.py` applies manual overrides, stop disambiguation, corrections, and writes `assets/route-stops.json/.js`.
- `tools/build_route_paths.py` extracts a route centerline with A* over a blurred corridor mask, then uses monotonic dynamic programming to project ordered stops onto the path and writes `assets/route-paths.json/.js`.

### 5.4 Data cleanup rules in `build_route_data.py`

- **`CUSTOM`** entries provide explicit coordinates and display names for disambiguated stops.
- **`RENAMES`** maps `(route code, old name)` to a corrected display name.
- **`OVR`** holds manually ordered stop lists for routes whose OCR/automatic ordering needed correction.
- Shared stops must use one canonical display name; physically different stops that happened to share a name are renamed with a parenthetical area.

### 5.5 Rebuild commands

```bash
# full asset rebuild from the source map (slow)
python tools/build_assets.py
python tools/extract_capsules.py
python tools/symbols_build.py

# OCR/stop data (needs the OCR JSON files in the tool pipeline)
python tools/ocr_merge_halfonly.py
python tools/build_stops_draft.py
python tools/order_stops.py
python tools/build_route_data.py
python tools/build_route_paths.py
```

---

## 6. Issues Found and Fixes Applied

### 6.1 Map interaction and rendering

| Issue | Fix |
|---|---|
| Map scrolled/zoomed the whole page and moved out of view | Fixed map frame; pan/zoom applied only inside the clipped viewport |
| Selected routes were hard to see against the busy map | Added transparent cutout overlays with baked glow/outline and dim layer |
| Callouts overlapped and moved whenever a stop was highlighted | Deterministic placement sorted by map coordinates with spiral collision avoidance |
| Clicking a map station label did not reliably open/highlight | Made callouts real DOM buttons; later repurposed label clicks for trip picking |
| Selected route cutout size/position drifted at zoom | Cutout metadata bbox + `translate3d/scale` world transform; Fit/re-fit logic recalculates bounds |
| Station list in itinerary mode was sometimes reversed after swap | Combined entries are assembled in travel order; `defaultStationReversed` now always returns false and a new itinerary resets direction |
| Route label click during map pick duplicated every label on the map | Removed "show all stops" pick-mode rendering; only normal selected-route callouts are shown. Banner tells the user to highlight a route if none are visible |
| During To-section map pick, routes looked faded compared with From pick | While `tripMapPickField` is active, `syncOverlays()` suppresses `.context-route` (25% fade) and callout context fading, then restores it after the pick |
| Large clickable station labels made dense maps noisy when picking | Pick mode keeps labels of highlighted routes only; no extra labels are generated over the baked map |

### 6.2 Trip planner / From–To UX

| Issue | Fix |
|---|---|
| Long route lists were hard to scan | Grouped stops by route in collapsed-by-default accordions; flat filtered list while typing |
| Typing did not find stops/route names reliably | Added accented/normalized search matching stop names first then route names |
| Selecting a route option was inconsistent | Best route and optional routes both clickable and re-apply itinerary highlighting |
| Available transfer routes looked like required transfers | Styled **Available route to transfer:** as gray text + colored badges; only active itinerary shows green **TRANSFER HERE** |
| Some routes chosen from planner/click opened details closed | Details auto-open on route/trip selection; still toggleable with arrow |
| Clicking station names on the map did not fill From/To | Added map-label click → fill From/To with toggle/deselect and blue/green FROM/TO badges |
| User wanted an explicit way to choose From or To from the map | Added **Select from the map** at the top of both From and To dropdowns (also in search mode), with floating pick banner, field highlight, Cancel/Esc |
| Choosing a station already in the other field could make From = To | Explicit map pick swaps values when the clicked station is currently in the opposite field |
| Deselecting a field cleared route highlights/callouts and prevented further map picking | Planner now keeps selected routes/callouts when an incomplete From/To field is cleared; only the itinerary/result is cleared |
| Map picking hid all labels when no route was highlighted | Banner shows "Highlight a route first to show station labels on the map"; highlighting a route while pick mode is active immediately shows its labels and enables picking |
| Swap From/To left station list in old direction | Rebuilt itinerary on swap and reset station list orientation to origin → destination |

### 6.3 Route and transfer data issues

A full audit of all 40 routes and 290 unique mapped stops found that several planner oddities were caused by duplicate place names at different physical locations and OCR/order mistakes.

#### Duplicate stop names at different physical places (false connections)

| Stop name | Problem | Fix |
|---|---|---|
| `Malanday` | Routes 6/6A stopped at Malanday on Quirino Highway (SJDM), while 14/42 stopped at Malanday on MacArthur Highway (Valenzuela). Planner treated them as one interchange | Split into **`Malanday (SJDM)`** and **`Malanday (Valenzuela)`** with correct per-route coordinates |
| `Manggahan` | Routes 6A/TF stopped at Manggahan on Commonwealth Ave (Quezon City), while 31/TA stopped at Manggahan on Governor’s Drive (Trece Martires). False 6A↔31 transfer was offered | Split into **`Manggahan (Quezon City)`** and **`Manggahan (Trece Martires)`** |
| `Central` | Route 14 stopped near UST/Morayta (Manila); 6A/TF stopped at Central on Commonwealth (Quezon City) | Split into **`Central (Manila)`** and **`Central (Quezon City)`** |
| `Blumentritt` | Routes 6/7 stopped on España Blvd; routes 8/14/42 stopped at LRT Blumentritt | Split into **`Blumentritt (España)`** and **`Blumentritt (LRT)`** |
| `Tandang Sora` | Three separate physical locations: route 33 on Mindanao Ave, route 18 on Congressional/Visayas, route 18 + TF on Commonwealth Ave | Split into three labels: **`Tandang Sora (Mindanao Ave)`**, **`Tandang Sora (Congressional Ave)`**, **`Tandang Sora (Commonwealth Ave)`**; route 18 now includes both of its Tandang Sora stops in order |
| `Sta. Maria` (OCR duplicate) | Two OCR labels (“Puregold Sta. Maria” and “Waltermart Sta. Maria”) collapsed to one canonical stop | Kept one shared canonical `Sta. Maria` for routes 8/9/21/64 (same route group, not a cross-route false transfer) |
| `Niog` (OCR duplicate) | One OCR item was actually the rotated “SM Bacoor” label | Kept the real shared Niog stop used by routes 27/31/32/DA/KA/TA; route 32 uses the canonical Niog capsule |

#### Wrong/missing stops and orders

| Route(s) | Issue | Fix |
|---|---|---|
| Route 3 | `Anonas Ave` and `Aurora` were swapped relative to travel order | Corrected to `… Santolan → Katipunan → Aurora → Anonas Ave → Cubao` |
| Route 59 | `Cubao` appeared after Anonas/Aurora; missing Eastwood, Green Meadows, Market! Market! | Reordered full list: `Cubao → Anonas Ave → Aurora → Katipunan → QMMC → Eastwood → Green Meadows → Bridgetowne → … → Arcovia → Market! Market! → Villamor → Bicutan → Sucat → … → Pala-Pala` |
| Route 18 | Missing Market! Market!; only one Tandang Sora; Shorthorn/Senatorial order corrected | Added Market! Market! between Arcovia and McKinley; added both Tandang Sora stops; corrected stop order |
| Route 65 | Included false `Double Dragon/ Taft Ave Tramo` stop from a nearby label/corridor; missed Gate | Removed Double Dragon; added Gate; kept actual chain `… Arcovia → Market! Market! → McKinley → Venice → Gate → Domestic → PITX` |
| Route AP | Wrong order after Taytay; false stop `General Santos Ave` (a road label); missing FTI/Arca South, Gate, Villamor, Domestic | Rebuilt correct order: `… DATEM Yard → C-6 Hagonoy → TLC Park → Lower Bicutan → Camp Bagong Diwa → DOST → Arca South → Taguig-Pateros Hospital → Gate → Villamor → NAIA T3 → Domestic → PITX` |
| Route 32 | `Niog` appeared before `NOMO`; OCR mislabeled “SM Bacoor” | Corrected order to `… Bacoor City Hall → NOMO → Niog → Talaba → PITX` |
| Routes 23 / KA | OCR split “SM Southmall” into a fake `South Station` stop | Renamed to **`SM Southmall`** with the correct map position |
| Route KA | Included `Evo City` from OCR proximity even though it is not on the KA path | Removed Evo City; list now `Island Cove → Habay → Niog → Talaba → Longos → Perpetual Help → Casimiro → Marcos Alvarez → SM Southmall → ATC → Alabang` |
| Route 14/42 | Wrong pooled coordinates for Malanday/Central/Blumentritt | Per-route corrected coordinates via `CUSTOM` |
| Route 6/7 | Wrong pooled Blumentritt coordinate (used LRT version) | Corrected to España version |
| Route 6A/TF | Wrong pooled Manggahan coordinate (used Cavite version) | Corrected to Quezon City version |
| Route 33 | Wrong pooled Tandang Sora coordinate | Corrected to Mindanao Ave version |
| Route 18/TF | Wrong pooled Tandang Sora coordinate | Corrected to Commonwealth Ave version |

#### Planner option pruning

| Issue | Fix |
|---|---|
| Optional routes suggested splitting a direct trip into two rides (e.g., direct `23` plus `23 via ATC → KA` for the same 2 stops, or `23 via Quirino → 24` detour) | Added dominance filtering in `computeItineraries()`: an itinerary is discarded if a simpler kept itinerary has fewer rides **and** no more total stops |
| Duplicate sequence options with different transfer points could appear directly as best choices | Dedupe by route sequence, keeping lowest stop count |
| Rebuilt stop lists no longer matched old route centerline stop indices | Regenerated `assets/route-paths.json/.js` from corrected stop order; verified monotonic `stopIdx` for every route |

### 6.4 Rail integration fixes and validation

| Issue | Fix |
|---|---|
| Rail map is a separate landscape sheet with its own projection and multiple panels | Kept the photo as a zoomable in-app reference modal and extracted its Metro Manila rail network into structured data; overlaid rail lines are drawn on the bus-map coordinate system (shared stations use exact bus-map stop coordinates; rail-only stations use curated approximate positions) |
| Bus/rail transfers needed to share stops without duplicating labels or creating false connections | Common interchanges use canonical names shared by bus and rail (`North EDSA / SM North`, `Cubao`, `Doroteo Jose / Recto`, `EDSA Ortigas`, `Meralco City`, `Arca South`, `Senate-DepEd`, `NAIA T3`, `PITX`, `Blumentritt (LRT)`, `Magallanes/ Mantrade`, etc.). Bus stops were renamed/canonicalized where needed (`SM North` → `North EDSA / SM North`, `Doroteo Jose` → `Doroteo Jose / Recto`, `Mapa` → `V. Mapa`, `Junction` → `Cainta Junction`, `Elliptical` → `Quezon Memorial Circle`) |
| MRT-9 and NSCR have branches | Modeled as separate planner services with the same line badge (`MRT-9` main + `MRT-9N` NAIA/PITX branch; `NSCR` main + `NSCR-T` Tutuban branch) sharing trunk stops |
| Rail lines/dots rendered as images would lose detail when selecting/using legs | Rendered rail network as an in-world SVG layer (`#rail-layer`) with solid/dashed operational vs future segments, station dots, click targets and used-leg highlight polylines |
| Planner needed to ignore trains when requested | Added `plannerIncludeTrains` toggle and filtered route search/graph at every leg-generation stage (`allowedRoute`) |
| Popout assumed every route has a raster cutout | Rail popout generates an inline SVG data URI from rail station coordinates and the route bbox |
| Future rail stations could collide with bus stop names | Kept distinct names where physical locations differ (e.g., `Quirino (Mindanao Ave)` on MRT-7 vs bus/LRT-1 `Quirino`; `Buendia (PNR)` on NSCR vs EDSA bus/MRT-3 `Buendia`; `Biñan`/`Pacita` shared where aligned) |
| Station data verification | Audited shared bus/rail stop names; verified all 9 rail services load in map SVG, planner toggle switches best routes (e.g. North EDSA / SM North → PITX: MRT-9 with trains vs Route 1 with buses only), mixed bus+rail plan (Fairview → Alabang: Route 6A → MRT-9), rail map modal zoom/close, rail transfer popout, map-pick on rail stations, URL hash restore |

### 6.5 Data rebuild and validation

After the data fixes:

- `route-stops.json`: **40 routes, 637 route-stop entries, 290 unique stops**.
- Rebuilt `route-paths.json` with no fallback routes.
- Audited every route pair sharing stops: all remaining shared stop names correspond to the same mapped interchange/terminal (no duplicate-location collisions remain).
- Checked all direct stop pairs on every route: every route still offers a direct planner leg between its own stops.
- Ran 250 randomized all-pairs itinerary validations: no invalid legs/transfers; all consecutive legs connect at identical stop keys.
- Browser regression tests (headless Chrome via CDP) covered:
  - Taytay Tiangge → Market! Market! (Route 2 → 65, combined 11-stop itinerary, destination tag, 2 leg canvases)
  - Fairview → Valenzuela City Hall (6 → 14 via Morayta, no Malanday/Blumentritt false transfer)
  - Manggahan (Trece Martires) → Manggahan (Quezon City) (no direct Manggahan transfer; valid TA → 1 → 6A path)
  - Central (Manila) → Central (Quezon City) (valid 3-route path, no `Central` shared transfer)
  - Blumentritt (España) ↔ Blumentritt (LRT), Tandang Sora variants
  - Cubao → Market! Market! (Route 59 direct, includes Eastwood/Green Meadows)
  - Bacoor City Hall → Niog (Route 32 direct with NOMO between)
  - SM Southmall → Alabang (Route 23/KA direct alternatives; no split-route nonsense)
  - TLC Park → Gate (Route AP direct including Arca South/Taguig-Pateros Hospital)
  - Route 65 map picking/fade behavior and From/To map-pick fixes
- No browser console errors on the tested scenarios; GitHub Pages builds completed for every pushed revision.

---

## 7. Revision History (Commit Summary)

| Commit | Summary |
|---|---|
| `a40f3a5` | Initial interactive map explorer: routes, symbols, callouts, planner, details |
| `cd10d20` | Fixed map frame, interactive callouts, grouped trip picker, transfer details |
| `2bc0790` | Zoom controls, auto-open details, transfer labels, zoomed route popout |
| `0336d89` | In-frame drag/zoom, auto-zoom selected routes, stable callouts, popout improvements |
| `593ef95` | Planner route groups as collapsible accordions |
| `9f0b5bb` | Gray available transfers, green TRANSFER HERE, reversible station direction |
| `b30d811` | Cleaned map chrome into UI, segment trip stations, fade context routes, colored badges |
| `37b2144` | Collapsible symbols, restore legend modal, move notes to sidebar, fade unused route portions/stations |
| `c4496b0` | Hide unused stations per leg; align route clipping to monotonic stop order |
| `7bef773` | Combined journey station list across transfers, final Destination tag, clear transfer markers |
| `27032b8` | Click map station labels to fill From/To; toggle/clear; role badges; swap direction fixes |
| `0d2aeee` | Added “Select from the map” to From/To dropdowns with pick banner |
| `ccf336a` | Removed duplicated map labels during map picking |
| `02d8c2b` | Keep highlighted routes fully visible while picking From/To on the map |
| `a5e354f` | Disambiguated duplicated stops, corrected route stop data, rebuilt route paths, pruned nonsensical transfer options |

---

## 8. Testing and Verification Workflow

Development used a local Python static server plus headless Chrome through the DevTools Protocol (CDP):

- Launch Chrome with remote debugging on port 9333, then drive the page from Node scripts using WebSocket.
- Scripts check DOM state, planner output, station rows, map callout classes, canvas sizes, and console errors.
- Key regression checks:
  - no `Runtime.exceptionThrown` / console errors
  - selected route chips and route list state match planner legs
  - details station list starts at Origin and ends at Destination in travel order
  - transfer rows show `TRANSFER HERE` and connecting badges
  - used-segment canvases exist for multi-leg itineraries
  - map-pick mode hides/shows banner and restores route opacity
  - new disambiguated stop names exist in `window.ROUTE_STOPS.stops` and old bad names (`South Station`, `General Santos Ave`) do not
- Data-level verification is done with Python scripts directly over `assets/route-stops.json` and `assets/route-paths.json`.

Commands used for deployment verification:

```bash
git add <files>
git commit -m "..."
git push origin master
gh api repos/janbarone/metro-manila-bus-map/pages/builds/latest \
  --jq '{status,commit,error}'
```

---

## 9. Known Limitations

- **Unofficial data:** stops and route geometry are derived from the supplied map image via OCR and color segmentation, with manual fixes. The original map itself notes that not all stops are shown.
- **Mapped stops only:** the planner only knows stops that exist in `route-stops.json`; it does not model every real-world stop, walking transfers, schedules, fares, or one-way restrictions.
- **Bidirectional route assumption:** each route is modeled as an ordered stop sequence that can be traveled in either direction between stops on that route.
- **Maximum two transfers:** the search considers direct, 1-transfer, and (when needed) 2-transfer itineraries; it is not an arbitrary-depth journey planner.
- **Route 65 two color shades:** the source map uses two shades for Route 65; the route cutout includes both, which is why one shade appears on some map sections.
- **Duplicate display names:** where the same place name occurs in different locations, the app intentionally appends an area qualifier (e.g., `Malanday (SJDM)`) so the planner can distinguish them.
- **Mobile drawers:** the sidebar and detail panel are slide-overs on narrow screens; map labels are dense at phone width.
- **No Google Maps API integration:** routing/transfer validation is based on the supplied map's own route graph and manual corrections, not live Google Maps transit data.
- **Asset regeneration dependencies:** the OCR pipeline scripts depend on intermediate JSON files created during the original extraction; normal site updates only need `route-stops`/`route-paths` regeneration or direct JS changes.

---

## 10. Future Improvement Ideas

- Add a small stop-data editor/validator UI for reviewing shared stops and coordinates.
- Store explicit canonical stop IDs in the data layer instead of relying on unique display names.
- Add route-direction variants if one-way operations are confirmed.
- Add export/import of planner URLs (currently only selected routes/symbols are serialized in the hash).
- Optional soft validation against OpenStreetMap/Overpass or a manually supplied Google Maps check for real-world stop names and transfers.
- Expand test automation for every route/stop pair rather than sampled pair checks.

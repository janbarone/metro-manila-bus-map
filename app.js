/* Greater Manila Area City Bus System — interactive route explorer */
(function () {
  'use strict';

  const DATA = window.MAP_DATA;
  const SYMBOLS = window.SYMBOLS_DATA || [];
  const ROUTE_STOPS = window.ROUTE_STOPS || { routes: {}, stops: [], labels: {} };
  if (!DATA) { console.error('MAP_DATA missing'); return; }

  const routes = DATA.routes;
  const W = DATA.map.width;
  const H = DATA.map.height;
  const routeByCode = new Map(routes.map(r => [r.code, r]));
  const routeIndexByCode = new Map(routes.map((r, i) => [r.code, i + 1]));
  const routeCodeByIndex = new Map(routes.map((r, i) => [i + 1, r.code]));
  const symbolById = new Map(SYMBOLS.map(s => [s.id, s]));

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ── colour helpers ────────────────────────────────────────────────
  function hexToRgb(hex) {
    const h = String(hex || '#000').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
  }
  function contrastText(hex) {
    const [r, g, b] = hexToRgb(hex);
    const lin = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.52 ? '#16132f' : '#ffffff';
  }
  const normKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

  // ── DOM refs ──────────────────────────────────────────────────────
  const viewport = $('#viewport');
  const world = $('#map-world');
  const baseMap = $('#base-map');
  const labelLayer = $('#label-layer');
  const overlayLayer = $('#overlay-layer');
  const routeRowsEl = $('#route-rows');
  const symbolRowsEl = $('#symbol-rows');
  const searchInput = $('#route-search');
  const noResults = $('#no-results');
  const summaryText = $('#summary-text');
  const summaryHint = $('.summary-hint');
  const selectedBar = $('#selected-bar');
  const selectedChips = $('#selected-chips');
  const mapHint = $('#map-hint');
  const tooltip = $('#map-tooltip');
  const sidebar = $('#sidebar');
  const sidebarToggle = $('#sidebar-toggle');
  const sidebarBackdrop = $('#sidebar-backdrop');
  const selectAllBtn = $('#select-all');
  const clearAllBtn = $('#clear-all');
  const selectedClearBtn = $('#selected-clear');
  const overviewRow = $('#no-highlight');
  const routeCountLabel = $('#route-count-label');
  const symbolCountLabel = $('#symbol-count-label');
  const detail = $('#detail');
  const detailBadge = $('#detail-badge');
  const detailName = $('#detail-name');
  const detailVia = $('#detail-via');
  const detailShape = $('#detail-shape');
  const detailFocus = $('#detail-focus');
  const detailClose = $('#detail-close');
  const detailStops = $('#detail-stops');
  const detailStopCount = $('#detail-stop-count');
  const fromSelect = $('#from-stop');
  const toSelect = $('#to-stop');
  const planSwap = $('#plan-swap');
  const planClear = $('#plan-clear');
  const plannerResult = $('#planner-result');

  world.style.width = W + 'px';
  world.style.height = H + 'px';
  baseMap.width = W;
  baseMap.height = H;
  baseMap.src = DATA.map.file;
  $('#route-total').textContent = routes.length;
  routeCountLabel.textContent = routes.length;
  symbolCountLabel.textContent = SYMBOLS.length;

  // ── state ─────────────────────────────────────────────────────────
  const selectedRoutes = new Set();
  const selectedSymbols = new Set();
  let activeRoute = null;
  const rowsByCode = new Map();
  const symbolRowsById = new Map();
  const visibleRoutes = new Set(routes.map(r => r.code));
  const visibleSymbols = new Set(SYMBOLS.map(s => s.id));
  const routeOverlays = new Map();
  const labelOverlays = new Map();
  const symbolOverlays = new Map();
  let tripItineraries = [];
  let activeTripBest = null;

  // ── build route list ──────────────────────────────────────────────
  const routeFrag = document.createDocumentFragment();
  for (const r of routes) {
    const row = document.createElement('div');
    row.className = 'route-row';
    row.dataset.code = r.code;
    row.tabIndex = 0;
    row.setAttribute('role', 'checkbox');
    row.setAttribute('aria-checked', 'false');
    row.style.setProperty('--row-color', r.color);
    row.style.setProperty('--check-color', contrastText(r.color));

    const badge = document.createElement('span');
    badge.className = 'route-badge';
    badge.textContent = r.code;
    badge.style.background = r.color;
    badge.style.color = contrastText(r.color);

    const text = document.createElement('span');
    text.className = 'route-text';
    const name = document.createElement('span');
    name.className = 'route-name';
    name.textContent = r.name;
    text.appendChild(name);
    if (r.via) {
      const via = document.createElement('span');
      via.className = 'route-via';
      via.textContent = r.via;
      text.appendChild(via);
    }

    const hint = document.createElement('span');
    hint.className = 'route-detail-hint';
    hint.textContent = 'Details';

    const check = document.createElement('span');
    check.className = 'route-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    row.append(badge, text, hint, check);
    row.addEventListener('click', () => handleRouteRowClick(r.code));
    row.addEventListener('keydown', ev => {
      if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        handleRouteRowClick(r.code);
      }
    });
    rowsByCode.set(r.code, row);
    routeFrag.appendChild(row);
  }
  routeRowsEl.appendChild(routeFrag);

  // ── build symbol list ─────────────────────────────────────────────
  const SYMBOL_UI = {
    origin: { glyph: '◎', sub: 'Origin / destination circles' },
    bus_stops: { glyph: '▭', sub: 'Bus stop markers along routes' },
    connecting_stops: { glyph: '▣', sub: 'Interchange boxes at transfer points' },
    lrt1: { glyph: 'L1', sub: 'LRT-1 station icons' },
    lrt2: { glyph: 'L2', sub: 'LRT-2 station icons' },
    mrt3: { glyph: 'M3', sub: 'MRT-3 station icons' },
    airport: { glyph: '✈', sub: 'Airport icons' },
    ferry: { glyph: '⛴', sub: 'Pasig River Ferry terminals' },
  };
  const symbolFrag = document.createDocumentFragment();
  for (const s of SYMBOLS) {
    const ui = SYMBOL_UI[s.id] || { glyph: '•', sub: 'Map symbol' };
    const row = document.createElement('div');
    row.className = 'symbol-row';
    row.dataset.id = s.id;
    row.tabIndex = 0;
    row.setAttribute('role', 'checkbox');
    row.setAttribute('aria-checked', 'false');
    row.style.setProperty('--sym-color', s.color);
    row.style.setProperty('--check-color', contrastText(s.color));

    const badge = document.createElement('span');
    badge.className = 'symbol-badge';
    badge.textContent = ui.glyph;
    badge.style.background = s.color;
    badge.style.color = contrastText(s.color);

    const text = document.createElement('span');
    text.className = 'symbol-text';
    const nm = document.createElement('span');
    nm.className = 'symbol-name';
    nm.textContent = s.name;
    const sub = document.createElement('span');
    sub.className = 'symbol-sub';
    sub.textContent = `${ui.sub} · ${s.count}`;
    text.append(nm, sub);

    const check = document.createElement('span');
    check.className = 'route-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    row.append(badge, text, check);
    row.addEventListener('click', () => toggleSymbol(s.id));
    row.addEventListener('keydown', ev => {
      if (ev.key === ' ' || ev.key === 'Enter') {
        ev.preventDefault();
        toggleSymbol(s.id);
      }
    });
    symbolRowsById.set(s.id, row);
    symbolFrag.appendChild(row);
  }
  symbolRowsEl.appendChild(symbolFrag);

  // ── overlays ──────────────────────────────────────────────────────
  function ensureRouteOverlay(code) {
    if (routeOverlays.has(code)) return routeOverlays.get(code);
    const r = routeByCode.get(code);
    if (!r) return null;
    const img = document.createElement('img');
    img.className = 'route-overlay';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = r.file;
    img.style.left = r.x + 'px';
    img.style.top = r.y + 'px';
    img.style.width = r.w + 'px';
    img.style.height = r.h + 'px';
    img.dataset.code = code;
    img.addEventListener('load', () => { if (selectedRoutes.has(code)) img.classList.add('loaded'); });
    img.addEventListener('error', () => console.warn('Could not load route overlay', code));
    routeOverlays.set(code, img);
    overlayLayer.appendChild(img);
    return img;
  }

  function ensureLabelOverlay(code) {
    if (labelOverlays.has(code)) return labelOverlays.get(code);
    const meta = ROUTE_STOPS.labels && ROUTE_STOPS.labels[code];
    if (!meta) return null;
    const img = document.createElement('img');
    img.className = 'label-overlay';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = meta.file;
    img.style.left = meta.x + 'px';
    img.style.top = meta.y + 'px';
    img.style.width = meta.w + 'px';
    img.style.height = meta.h + 'px';
    img.dataset.code = code;
    img.addEventListener('load', () => { if (selectedRoutes.has(code)) img.classList.add('loaded'); });
    labelOverlays.set(code, img);
    labelLayer.appendChild(img);
    return img;
  }

  function ensureSymbolOverlay(sym) {
    if (symbolOverlays.has(sym.id)) return symbolOverlays.get(sym.id);
    const img = document.createElement('img');
    img.className = 'symbol-overlay';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = sym.file;
    img.style.left = sym.x + 'px';
    img.style.top = sym.y + 'px';
    img.style.width = sym.w + 'px';
    img.style.height = sym.h + 'px';
    img.dataset.id = sym.id;
    img.addEventListener('load', () => { if (selectedSymbols.has(sym.id)) img.classList.add('loaded'); });
    symbolOverlays.set(sym.id, img);
    overlayLayer.appendChild(img);
    return img;
  }

  function syncOverlays() {
    for (const code of selectedRoutes) {
      ensureRouteOverlay(code);
      ensureLabelOverlay(code);
    }
    for (const id of selectedSymbols) {
      const sym = symbolById.get(id);
      if (sym) ensureSymbolOverlay(sym);
    }
    for (const [code, img] of routeOverlays) {
      if (selectedRoutes.has(code) && img.complete && img.naturalWidth) img.classList.add('loaded');
      else if (!selectedRoutes.has(code)) img.classList.remove('loaded');
    }
    for (const [code, img] of labelOverlays) {
      if (selectedRoutes.has(code) && img.complete && img.naturalWidth) img.classList.add('loaded');
      else if (!selectedRoutes.has(code)) img.classList.remove('loaded');
    }
    for (const [id, img] of symbolOverlays) {
      if (selectedSymbols.has(id) && img.complete && img.naturalWidth) img.classList.add('loaded');
      else if (!selectedSymbols.has(id)) img.classList.remove('loaded');
    }
  }

  // ── selection logic ───────────────────────────────────────────────
  function handleRouteRowClick(code) {
    if (!selectedRoutes.has(code)) {
      selectedRoutes.add(code);
      activeRoute = code;
    } else if (activeRoute === code) {
      selectedRoutes.delete(code);
      activeRoute = lastSelectedRoute();
    } else {
      activeRoute = code;
    }
    updateUI();
  }

  function removeRoute(code) {
    if (!selectedRoutes.has(code)) return;
    selectedRoutes.delete(code);
    if (activeRoute === code) activeRoute = lastSelectedRoute();
    updateUI();
  }

  function lastSelectedRoute() {
    let last = null;
    for (const r of routes) if (selectedRoutes.has(r.code)) last = r.code;
    return last;
  }

  function toggleSymbol(id, force) {
    const next = force === undefined ? !selectedSymbols.has(id) : !!force;
    if (next) selectedSymbols.add(id); else selectedSymbols.delete(id);
    updateUI();
  }

  function clearSelection(keepTripResult = true) {
    selectedRoutes.clear();
    selectedSymbols.clear();
    activeRoute = null;
    if (!keepTripResult) {
      tripItineraries = [];
      activeTripBest = null;
      plannerResult.hidden = true;
    }
    updateUI();
  }

  function selectVisible() {
    for (const code of visibleRoutes) {
      if (!selectedRoutes.has(code)) {
        selectedRoutes.add(code);
        if (!activeRoute) activeRoute = code;
      }
    }
    for (const id of visibleSymbols) selectedSymbols.add(id);
    if (!activeRoute) activeRoute = lastSelectedRoute();
    updateUI();
  }

  function readHash() {
    const routeCodes = [], symbolIds = [];
    try {
      const m = location.hash.match(/routes=([^&]+)/);
      if (m) routeCodes.push(...decodeURIComponent(m[1]).split(',').map(s => s.trim()).filter(Boolean));
      const s = location.hash.match(/symbols=([^&]+)/);
      if (s) symbolIds.push(...decodeURIComponent(s[1]).split(',').map(s => s.trim()).filter(Boolean));
    } catch (_) { /* ignore */ }
    return { routeCodes, symbolIds };
  }
  function writeHash() {
    try {
      const parts = [];
      if (selectedRoutes.size) parts.push('routes=' + routes.filter(r => selectedRoutes.has(r.code)).map(r => encodeURIComponent(r.code)).join(','));
      if (selectedSymbols.size) parts.push('symbols=' + SYMBOLS.filter(s => selectedSymbols.has(s.id)).map(s => encodeURIComponent(s.id)).join(','));
      history.replaceState(null, '', location.pathname + location.search + (parts.length ? '#' + parts.join('&') : ''));
    } catch (_) { /* file:// or sandboxed */ }
  }

  function updateUI() {
    const q = searchInput.value.trim();
    const hasSelection = selectedRoutes.size + selectedSymbols.size > 0;

    for (const [code, row] of rowsByCode) {
      const on = selectedRoutes.has(code);
      row.classList.toggle('selected', on);
      row.classList.toggle('active', activeRoute === code);
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      row.classList.toggle('dimmed', q !== '' && !visibleRoutes.has(code));
    }
    for (const [id, row] of symbolRowsById) {
      const on = selectedSymbols.has(id);
      row.classList.toggle('selected', on);
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      row.classList.toggle('dimmed', q !== '' && !visibleSymbols.has(id));
    }
    overviewRow.classList.toggle('active', !hasSelection);
    overviewRow.setAttribute('aria-pressed', !hasSelection ? 'true' : 'false');

    // summary
    const nr = selectedRoutes.size, ns = selectedSymbols.size;
    if (!nr && !ns) {
      summaryText.textContent = 'All routes visible';
    } else {
      const bits = [];
      if (nr) bits.push(nr + (nr === 1 ? ' route' : ' routes'));
      if (ns) bits.push(ns + (ns === 1 ? ' symbol' : ' symbols'));
      summaryText.textContent = bits.join(' + ') + ' highlighted';
    }
    if (q) {
      summaryHint.textContent = `${visibleRoutes.size} of ${routes.length} routes shown`;
    } else {
      summaryHint.textContent = hasSelection ? 'Click to toggle more' : 'Click a route to highlight it';
    }

    // chips
    selectedChips.textContent = '';
    for (const r of routes) {
      if (!selectedRoutes.has(r.code)) continue;
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.background = r.color;
      chip.style.color = contrastText(r.color);
      chip.title = `Route ${r.code} — ${r.name}`;
      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'chip-main';
      main.title = activeRoute === r.code ? 'Active route in details' : 'Show this route in details';
      const codeSpan = document.createElement('span');
      codeSpan.textContent = r.code;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'chip-name';
      nameSpan.textContent = r.name;
      main.append(codeSpan, nameSpan);
      main.addEventListener('click', () => {
        activeRoute = r.code;
        updateUI();
      });
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'chip-x';
      x.textContent = '×';
      x.title = `Remove route ${r.code}`;
      x.setAttribute('aria-label', `Remove route ${r.code}`);
      x.addEventListener('click', () => removeRoute(r.code));
      chip.append(main, x);
      selectedChips.appendChild(chip);
    }
    for (const s of SYMBOLS) {
      if (!selectedSymbols.has(s.id)) continue;
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.background = s.color;
      chip.style.color = contrastText(s.color);
      chip.title = `Remove symbol ${s.name}`;
      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'chip-main';
      main.textContent = s.name;
      main.addEventListener('click', () => toggleSymbol(s.id, false));
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'chip-x';
      x.textContent = '×';
      x.setAttribute('aria-label', `Remove symbol ${s.name}`);
      x.addEventListener('click', () => toggleSymbol(s.id, false));
      chip.append(main, x);
      selectedChips.appendChild(chip);
    }
    selectedBar.hidden = !hasSelection;
    viewport.classList.toggle('has-selection', hasSelection);

    syncOverlays();
    renderDetail();
    writeHash();
  }

  // ── detail panel ──────────────────────────────────────────────────
  function renderDetail() {
    if (!activeRoute || !selectedRoutes.has(activeRoute)) {
      detail.classList.remove('open');
      return;
    }
    const r = routeByCode.get(activeRoute);
    if (!r) { detail.classList.remove('open'); return; }
    detail.classList.add('open');
    detailBadge.textContent = r.code;
    detailBadge.style.background = r.color;
    detailBadge.style.color = contrastText(r.color);
    detailName.textContent = r.name;
    detailVia.textContent = r.via || 'City bus route';
    if (detailShape.getAttribute('src') !== r.file) detailShape.src = r.file;
    detailShape.alt = `Shape of route ${r.code} — ${r.name}`;

    const stops = (ROUTE_STOPS.routes && ROUTE_STOPS.routes[activeRoute]) || [];
    detailStops.textContent = '';
    stops.forEach((s, i) => {
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.style.setProperty('--stop-color', r.color);
      li.title = `Zoom to ${s.name}`;
      const rail = document.createElement('span');
      rail.className = 'stop-rail';
      const dot = document.createElement('span');
      dot.className = 'stop-dot';
      rail.appendChild(dot);
      const txt = document.createElement('span');
      txt.className = 'stop-text';
      txt.textContent = s.name;
      if (i === 0) {
        const tag = document.createElement('span');
        tag.className = 'stop-tag';
        tag.textContent = 'Origin';
        txt.appendChild(tag);
      }
      if (i === stops.length - 1) {
        const tag = document.createElement('span');
        tag.className = 'stop-tag';
        tag.textContent = 'Destination';
        txt.appendChild(tag);
      }
      li.append(rail, txt);
      const go = () => focusStop(s.cx, s.cy);
      li.addEventListener('click', go);
      li.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      detailStops.appendChild(li);
    });
    detailStopCount.textContent = stops.length ? `${stops.length} stations` : 'No station labels found';
    if (window.matchMedia('(max-width: 880px)').matches) closeSidebar();
  }

  detailClose.addEventListener('click', () => {
    activeRoute = null;
    updateUI();
  });
  detailFocus.addEventListener('click', () => {
    if (activeRoute) focusRoute(activeRoute);
  });

  // ── trip planner ──────────────────────────────────────────────────
  const stopByKey = new Map();
  const routeKeysByCode = new Map();
  const stopRoutesIndex = new Map();
  (function buildPlannerGraph() {
    for (const r of routes) {
      const list = (ROUTE_STOPS.routes && ROUTE_STOPS.routes[r.code]) || [];
      const keys = [];
      for (const s of list) {
        const k = normKey(s.name);
        if (!k) continue;
        if (!stopByKey.has(k)) stopByKey.set(k, s.name);
        if (!keys.includes(k)) keys.push(k);
        if (!stopRoutesIndex.has(k)) stopRoutesIndex.set(k, new Set());
        stopRoutesIndex.get(k).add(r.code);
      }
      routeKeysByCode.set(r.code, keys);
    }
  })();

  function populateStopSelects() {
    const names = Array.from(new Set(Array.from(stopByKey.values()))).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    const makeOpt = (placeholder) => {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = placeholder;
      return o;
    };
    fromSelect.appendChild(makeOpt('Select origin…'));
    toSelect.appendChild(makeOpt('Select destination…'));
    for (const n of names) {
      for (const sel of [fromSelect, toSelect]) {
        const o = document.createElement('option');
        o.value = n;
        o.textContent = n;
        sel.appendChild(o);
      }
    }
  }
  populateStopSelects();

  function legInfo(route, fromKey, toKey) {
    const arr = routeKeysByCode.get(route);
    if (!arr) return null;
    const i = arr.indexOf(fromKey), j = arr.indexOf(toKey);
    if (i < 0 || j < 0 || i === j) return null;
    return { route, fromKey, toKey, stops: Math.abs(j - i), fromIndex: i, toIndex: j };
  }

  function computeItineraries(fromKey, toKey) {
    const candidates = [];
    const seen = new Set();
    const add = legs => {
      const sig = legs.map(l => `${l.route}:${l.fromKey}>${l.toKey}`).join('|');
      if (seen.has(sig)) return;
      seen.add(sig);
      const totalStops = legs.reduce((a, l) => a + l.stops, 0);
      candidates.push({ legs, totalStops, sig });
    };
    const routesFrom = Array.from(stopRoutesIndex.get(fromKey) || []);
    // direct
    for (const r of routesFrom) {
      const leg = legInfo(r, fromKey, toKey);
      if (leg) add([leg]);
    }
    // 1 transfer
    for (const r1 of routesFrom) {
      const keys1 = routeKeysByCode.get(r1) || [];
      for (const s of keys1) {
        if (s === fromKey || s === toKey) continue;
        const r2s = stopRoutesIndex.get(s);
        if (!r2s) continue;
        for (const r2 of r2s) {
          if (r2 === r1 || !routeKeysByCode.has(r2)) continue;
          const leg2 = legInfo(r2, s, toKey);
          if (!leg2) continue;
          const leg1 = legInfo(r1, fromKey, s);
          if (!leg1) continue;
          add([leg1, leg2]);
        }
      }
    }
    // 2 transfers (only if no direct/1-transfer or to enrich optional list, capped)
    if (!candidates.length) {
      let count = 0;
      outer:
      for (const r1 of routesFrom) {
        const keys1 = routeKeysByCode.get(r1) || [];
        for (const s1 of keys1) {
          if (s1 === fromKey || s1 === toKey) continue;
          const r2s = stopRoutesIndex.get(s1);
          if (!r2s) continue;
          for (const r2 of r2s) {
            if (r2 === r1) continue;
            const keys2 = routeKeysByCode.get(r2) || [];
            for (const s2 of keys2) {
              if (s2 === s1 || s2 === fromKey || s2 === toKey) continue;
              const r3s = stopRoutesIndex.get(s2);
              if (!r3s) continue;
              for (const r3 of r3s) {
                if (r3 === r2 || r3 === r1) continue;
                const leg3 = legInfo(r3, s2, toKey);
                if (!leg3) continue;
                const leg1 = legInfo(r1, fromKey, s1); if (!leg1) continue;
                const leg2 = legInfo(r2, s1, s2); if (!leg2) continue;
                add([leg1, leg2, leg3]);
                if (++count > 300) break outer;
              }
            }
          }
        }
      }
    }
    candidates.sort((a, b) => (a.legs.length - b.legs.length) || (a.totalStops - b.totalStops));
    const uniqueRoutes = [];
    const seenRouteSeq = new Set();
    for (const c of candidates) {
      const seq = c.legs.map(l => l.route).join('>');
      if (seenRouteSeq.has(seq)) continue;
      seenRouteSeq.add(seq);
      uniqueRoutes.push(c);
    }
    return uniqueRoutes;
  }

  function editRouteChip(code) {
    const r = routeByCode.get(code);
    const span = document.createElement('span');
    span.className = 'plan-chip';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r ? r.color : '#888';
    const txt = document.createElement('span');
    txt.textContent = code;
    span.append(dot, txt);
    return span;
  }

  function itineraryNode(it, interactive) {
    const wrap = document.createElement(interactive ? 'button' : 'div');
    if (interactive) wrap.type = 'button';
    wrap.className = interactive ? 'plan-optional-item' : '';
    const line = document.createElement('div');
    line.className = 'plan-itinerary';
    it.legs.forEach((leg, i) => {
      if (i > 0) {
        const via = document.createElement('span');
        via.className = 'via';
        const transferName = stopByKey.get(leg.fromKey) || leg.fromKey;
        via.textContent = `via ${transferName}`;
        line.appendChild(via);
        const arrow = document.createElement('span');
        arrow.className = 'plan-arrow';
        arrow.textContent = '→';
        line.appendChild(arrow);
      }
      line.appendChild(editRouteChip(leg.route));
    });
    const meta = document.createElement('div');
    meta.className = 'plan-stops-meta';
    meta.textContent = `${it.legs.length === 1 ? 'Direct' : it.legs.length + ' rides'} · ${it.totalStops} stops`;
    if (interactive) {
      wrap.append(line, meta);
      wrap.addEventListener('click', () => {
        applyItinerary(it);
        plannerResult.querySelectorAll('.plan-optional-item').forEach(el => el.classList.remove('active'));
        wrap.classList.add('active');
      });
    } else {
      wrap.append(line, meta);
    }
    return wrap;
  }

  function applyItinerary(it) {
    if (!it) return;
    selectedRoutes.clear();
    selectedSymbols.clear();
    for (const leg of it.legs) selectedRoutes.add(leg.route);
    activeRoute = it.legs[0].route;
    updateUI();
    if (window.matchMedia('(max-width: 880px)').matches) closeSidebar();
  }

  function renderPlannerResult() {
    const fromName = fromSelect.value;
    const toName = toSelect.value;
    if (!fromName || !toName) {
      plannerResult.hidden = true;
      plannerResult.textContent = '';
      return;
    }
    const fromKey = normKey(fromName), toKey = normKey(toName);
    if (fromKey === toKey) {
      plannerResult.hidden = false;
      plannerResult.innerHTML = '<div class="plan-empty plan-error">Choose two different places.</div>';
      return;
    }
    const all = computeItineraries(fromKey, toKey);
    plannerResult.hidden = false;
    plannerResult.textContent = '';
    if (!all.length) {
      tripItineraries = [];
      activeTripBest = null;
      selectedRoutes.clear();
      selectedSymbols.clear();
      activeRoute = null;
      updateUI();
      plannerResult.innerHTML = `<div class="plan-empty plan-error">No bus route found between <strong>${escapeHtml(fromName)}</strong> and <strong>${escapeHtml(toName)}</strong> using the mapped stops.</div>`;
      return;
    }
    tripItineraries = all.slice(0, 6);
    activeTripBest = tripItineraries[0];

    const bestLabel = document.createElement('div');
    bestLabel.className = 'plan-best-label';
    bestLabel.textContent = 'Best route' + (activeTripBest.legs.length === 1 ? ' · direct' : ` · ${activeTripBest.legs.length} rides`);
    plannerResult.appendChild(bestLabel);
    plannerResult.appendChild(itineraryNode(activeTripBest, false));

    if (tripItineraries.length > 1) {
      const optLabel = document.createElement('div');
      optLabel.className = 'plan-best-label optional';
      optLabel.textContent = 'Optional routes';
      plannerResult.appendChild(optLabel);
      for (const it of tripItineraries.slice(1, 6)) {
        plannerResult.appendChild(itineraryNode(it, true));
      }
    }
    applyItinerary(activeTripBest);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  fromSelect.addEventListener('change', renderPlannerResult);
  toSelect.addEventListener('change', renderPlannerResult);
  planSwap.addEventListener('click', () => {
    const a = fromSelect.value, b = toSelect.value;
    fromSelect.value = b; toSelect.value = a;
    renderPlannerResult();
  });
  planClear.addEventListener('click', () => {
    fromSelect.value = '';
    toSelect.value = '';
    plannerResult.hidden = true;
    plannerResult.textContent = '';
    const hadTripHighlight = !!activeTripBest;
    tripItineraries = [];
    activeTripBest = null;
    if (hadTripHighlight) clearSelection(true);
  });

  // ── search ────────────────────────────────────────────────────────
  const normSearch = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const routeSearchIndex = routes.map(r => ({ code: r.code, text: normSearch(`${r.code} ${r.name} ${r.via || ''}`) }));
  const symbolSearchIndex = SYMBOLS.map(s => {
    const ui = SYMBOL_UI[s.id] || { sub: '' };
    return { id: s.id, text: normSearch(`${s.name} ${ui.sub}`) };
  });
  searchInput.addEventListener('input', () => {
    const q = normSearch(searchInput.value).trim();
    const tokens = q ? q.split(/\s+/) : [];
    visibleRoutes.clear(); visibleSymbols.clear();
    for (const item of routeSearchIndex) {
      const ok = tokens.length === 0 || tokens.every(t => item.text.includes(t));
      rowsByCode.get(item.code).hidden = !ok;
      if (ok) visibleRoutes.add(item.code);
    }
    for (const item of symbolSearchIndex) {
      const ok = tokens.length === 0 || tokens.every(t => item.text.includes(t));
      symbolRowsById.get(item.id).hidden = !ok;
      if (ok) visibleSymbols.add(item.id);
    }
    noResults.hidden = !(visibleRoutes.size === 0 && visibleSymbols.size === 0);
    noResults.textContent = 'No routes or symbols match your search.';
    routeCountLabel.textContent = visibleRoutes.size === routes.length ? routes.length : `${visibleRoutes.size}/${routes.length}`;
    symbolCountLabel.textContent = visibleSymbols.size === SYMBOLS.length ? SYMBOLS.length : `${visibleSymbols.size}/${SYMBOLS.length}`;
    updateUI();
  });
  searchInput.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
      searchInput.blur();
    }
  });

  selectAllBtn.addEventListener('click', selectVisible);
  clearAllBtn.addEventListener('click', () => clearSelection(true));
  selectedClearBtn.addEventListener('click', () => clearSelection(true));
  overviewRow.addEventListener('click', () => clearSelection(true));

  // ── route index for click / hover hit-testing ────────────────────
  const routeIndex = { data: null, w: 0, h: 0 };
  (function loadRouteIndex() {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      try {
        routeIndex.data = ctx.getImageData(0, 0, c.width, c.height).data;
        routeIndex.w = c.width; routeIndex.h = c.height;
      } catch (err) { console.warn('route index unavailable', err); }
    };
    img.onerror = () => console.warn('Could not load route index');
    img.src = 'assets/route-index.png';
  })();

  const HIT_OFFSETS = (() => {
    const out = [[0, 0]];
    for (let r = 1; r <= 6; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r) out.push([dx, dy]);
      }
    }
    return out;
  })();

  function hitRouteWorld(wx, wy) {
    if (!routeIndex.data) return null;
    const ix = Math.floor(wx / 2), iy = Math.floor(wy / 2);
    // first try exact, then nearby in increasing radius
    for (const [dx, dy] of HIT_OFFSETS) {
      const x = ix + dx, y = iy + dy;
      if (x < 0 || y < 0 || x >= routeIndex.w || y >= routeIndex.h) continue;
      const idx4 = (y * routeIndex.w + x) * 4;
      if (routeIndex.data[idx4 + 3] < 20) continue;
      const idx = Math.round(routeIndex.data[idx4] / 5);
      const code = routeCodeByIndex.get(idx);
      if (code) return code;
    }
    return null;
  }

  function worldFromClient(clientX, clientY) {
    const rect = viewport.getBoundingClientRect();
    return { x: (clientX - rect.left - tx) / scale, y: (clientY - rect.top - ty) / scale };
  }

  function showTooltip(code, clientX, clientY) {
    const r = routeByCode.get(code);
    if (!r) { hideTooltip(); return; }
    tooltip.textContent = '';
    const codeEl = document.createElement('span');
    codeEl.className = 'tt-code';
    codeEl.textContent = r.code;
    codeEl.style.background = r.color;
    codeEl.style.color = contrastText(r.color);
    const nameEl = document.createElement('span');
    nameEl.textContent = r.name;
    tooltip.append(codeEl, nameEl);
    if (r.via) {
      const sub = document.createElement('span');
      sub.className = 'tt-sub';
      sub.textContent = r.via;
      tooltip.appendChild(sub);
    }
    const rect = viewport.getBoundingClientRect();
    tooltip.style.left = (clientX - rect.left) + 'px';
    tooltip.style.top = (clientY - rect.top) + 'px';
    tooltip.hidden = false;
  }
  function hideTooltip() { tooltip.hidden = true; }

  function handleMapRouteClick(code) {
    if (!selectedRoutes.has(code)) selectedRoutes.add(code);
    activeRoute = code;
    updateUI();
  }

  // ── map pan / zoom ────────────────────────────────────────────────
  const MIN_FACTOR = 0.55;
  const MAX_SCALE = 2.0;
  let scale = 1, tx = 0, ty = 0;
  let fitScale = 1;
  let fitted = true;
  let interacted = false;
  let raf = 0;
  let tempMarker = null;

  function applyTransform() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    });
  }

  function animateTransform(ns, ntx, nty, ms = 320) {
    world.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1)`;
    scale = ns; tx = ntx; ty = nty;
    applyTransform();
    setTimeout(() => { world.style.transition = ''; }, ms + 30);
  }

  function computeFit(animate) {
    const rect = viewport.getBoundingClientRect();
    const mobile = window.matchMedia('(max-width: 880px)').matches;
    const padTop = mobile ? 64 : 26;
    const padSide = mobile ? 18 : 30;
    const padBottom = mobile ? 76 : 30;
    const availW = Math.max(120, rect.width - padSide * 2);
    const availH = Math.max(120, rect.height - padTop - padBottom);
    fitScale = Math.min(availW / W, availH / H);
    const ns = fitScale;
    const ntx = padSide + (availW - W * ns) / 2;
    const nty = mobile ? padTop : padTop + (availH - H * ns) / 2;
    fitted = true;
    world.style.transition = animate ? 'transform .25s cubic-bezier(.2,.8,.2,1)' : '';
    scale = ns; tx = ntx; ty = nty;
    applyTransform();
    if (animate) setTimeout(() => { world.style.transition = ''; }, 280);
  }

  function markInteracted() {
    interacted = true;
    fitted = false;
    mapHint.classList.add('hidden');
    if (world.style.transition) {
      world.style.transition = '';
    }
  }

  function clampScale(s) {
    const min = fitScale * MIN_FACTOR;
    return Math.max(min, Math.min(MAX_SCALE, s));
  }

  function zoomAt(clientX, clientY, factor, isInteraction = true) {
    const rect = viewport.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const ns = clampScale(scale * factor);
    if (ns === scale) return;
    const wx = (cx - tx) / scale;
    const wy = (cy - ty) / scale;
    scale = ns;
    tx = cx - wx * ns;
    ty = cy - wy * ns;
    if (isInteraction) markInteracted();
    applyTransform();
  }

  function zoomCenter(factor) {
    const rect = viewport.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  function focusRoute(code) {
    const r = routeByCode.get(code);
    if (!r) return;
    const rect = viewport.getBoundingClientRect();
    const pad = 44;
    const availW = Math.max(160, rect.width - pad * 2);
    const availH = Math.max(160, rect.height - pad * 2 - 54);
    const ns = clampScale(Math.min(availW / r.w, availH / r.h, 0.95));
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const ntx = rect.width / 2 - cx * ns;
    const nty = rect.height / 2 - cy * ns + 8;
    markInteracted();
    animateTransform(ns, ntx, nty);
  }

  function focusStop(cx, cy) {
    const rect = viewport.getBoundingClientRect();
    const ns = clampScale(Math.max(scale, 0.6));
    const ntx = rect.width / 2 - cx * ns;
    const nty = rect.height / 2 - cy * ns;
    markInteracted();
    animateTransform(ns, ntx, nty);
    // brief pulse marker around the stop
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;left:${cx - 30}px;top:${cy - 30}px;width:60px;height:60px;border-radius:50%;border:4px solid ${activeRoute ? routeByCode.get(activeRoute).color : '#320090'};box-shadow:0 0 0 4px rgba(255,255,255,.85),0 0 16px rgba(0,0,0,.35);z-index:5;pointer-events:none;opacity:1;transition:opacity .5s;`;
    overlayLayer.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; }, 1100);
    setTimeout(() => el.remove(), 1700);
  }

  // wheel zoom
  viewport.addEventListener('wheel', ev => {
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 0.045 : ev.deltaMode === 2 ? 1 : 0.0016;
    const factor = Math.exp(-ev.deltaY * unit);
    zoomAt(ev.clientX, ev.clientY, factor);
    hideTooltip();
  }, { passive: false });

  // pointer pan + pinch + click + hover
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let hoverTimer = 0;

  function isUiTarget(t) {
    return !!(t.closest && t.closest('button, a, input, select, .selected-bar, .map-controls, .sidebar-toggle, .detail-panel, .planner'));
  }

  viewport.addEventListener('pointerdown', ev => {
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (isUiTarget(ev.target)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    try { viewport.setPointerCapture(ev.pointerId); } catch (_) {}
    if (pointers.size === 1) {
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, tx, ty, moved: false, pointerType: ev.pointerType, startTime: performance.now() };
      pinch = null;
      viewport.classList.add('dragging');
    } else if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const rect = viewport.getBoundingClientRect();
      const mx = mid.x - rect.left, my = mid.y - rect.top;
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale, wx: (mx - tx) / scale, wy: (my - ty) / scale };
      drag = null;
    }
    hideTooltip();
  });

  viewport.addEventListener('pointermove', ev => {
    const p = pointers.get(ev.pointerId);
    if (!p) {
      // hover tooltip when not dragging
      if (routeIndex.data && !isUiTarget(ev.target)) {
        const now = performance.now();
        if (now - hoverTimer > 45) {
          hoverTimer = now;
          const w = worldFromClient(ev.clientX, ev.clientY);
          const code = hitRouteWorld(w.x, w.y);
          if (code) {
            viewport.classList.add('route-hover');
            showTooltip(code, ev.clientX, ev.clientY);
          } else {
            viewport.classList.remove('route-hover');
            hideTooltip();
          }
        }
      }
      return;
    }
    p.x = ev.clientX; p.y = ev.clientY;
    if (pointers.size === 1 && drag && drag.id === ev.pointerId) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 5) {
        drag.moved = true;
        markInteracted();
        hideTooltip();
      }
      if (drag.moved) {
        tx = drag.tx + dx;
        ty = drag.ty + dy;
        applyTransform();
      }
    } else if (pointers.size === 2 && pinch) {
      const [a, b] = Array.from(pointers.values());
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const ns = clampScale(pinch.scale * (dist / pinch.dist));
      const rect = viewport.getBoundingClientRect();
      scale = ns;
      tx = (mid.x - rect.left) - pinch.wx * ns;
      ty = (mid.y - rect.top) - pinch.wy * ns;
      markInteracted();
      applyTransform();
    }
  });

  function endPointer(ev) {
    if (!pointers.has(ev.pointerId)) return;
    const wasDrag = drag && drag.id === ev.pointerId ? drag : null;
    pointers.delete(ev.pointerId);
    try { viewport.releasePointerCapture(ev.pointerId); } catch (_) {}
    if (pointers.size === 0) {
      drag = null; pinch = null;
      viewport.classList.remove('dragging');
      if (wasDrag && !wasDrag.moved && wasDrag.pointerType !== 'touch' && (performance.now() - wasDrag.startTime) < 700 && ev.type === 'pointerup') {
        if (!isUiTarget(ev.target)) {
          const w = worldFromClient(ev.clientX, ev.clientY);
          const code = hitRouteWorld(w.x, w.y);
          if (code) handleMapRouteClick(code);
        }
      } else if (wasDrag && !wasDrag.moved && wasDrag.pointerType === 'touch' && ev.type === 'pointerup') {
        const w = worldFromClient(ev.clientX, ev.clientY);
        const code = hitRouteWorld(w.x, w.y);
        if (code) handleMapRouteClick(code);
      }
    } else if (pointers.size === 1) {
      pinch = null;
      const [id, p] = Array.from(pointers.entries())[0];
      drag = { id, x: p.x, y: p.y, tx, ty, moved: true, pointerType: 'touch', startTime: performance.now() };
    }
  }
  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', ev => {
    if (pointers.has(ev.pointerId)) { pointers.delete(ev.pointerId); }
    if (pointers.size === 0) { drag = null; pinch = null; viewport.classList.remove('dragging'); }
  });
  viewport.addEventListener('pointerleave', () => {
    viewport.classList.remove('route-hover');
    hideTooltip();
  });

  viewport.addEventListener('dblclick', ev => {
    if (isUiTarget(ev.target)) return;
    zoomAt(ev.clientX, ev.clientY, 1.7);
  });

  $('#zoom-in').addEventListener('click', () => zoomCenter(1.35));
  $('#zoom-out').addEventListener('click', () => zoomCenter(1 / 1.35));
  $('#zoom-fit').addEventListener('click', () => computeFit(true));
  $('#fullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        const p = document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } else if (document.exitFullscreen) {
      const p = document.exitFullscreen();
      if (p && p.catch) p.catch(() => {});
    }
  });

  // resize / layout change
  let resizeTimer = 0;
  function onViewportResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (fitted) computeFit(false);
      else {
        scale = clampScale(scale);
        applyTransform();
      }
    }, 100);
  }
  window.addEventListener('resize', onViewportResize);
  if (window.ResizeObserver) {
    new ResizeObserver(() => onViewportResize()).observe(viewport);
  }

  // ── sidebar drawer (mobile) ───────────────────────────────────────
  function openSidebar() {
    sidebar.classList.add('open');
    sidebarBackdrop.hidden = false;
    sidebarToggle.setAttribute('aria-expanded', 'true');
  }
  function closeSidebar() {
    sidebar.classList.remove('open');
    sidebarBackdrop.hidden = true;
    sidebarToggle.setAttribute('aria-expanded', 'false');
  }
  sidebarToggle.addEventListener('click', () => {
    if (sidebar.classList.contains('open')) closeSidebar(); else openSidebar();
  });
  sidebarBackdrop.addEventListener('click', closeSidebar);

  // keyboard shortcuts
  document.addEventListener('keydown', ev => {
    if (ev.key === '/' && document.activeElement !== searchInput && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !ev.ctrlKey && !ev.metaKey) {
      ev.preventDefault();
      if (window.matchMedia('(max-width: 880px)').matches) openSidebar();
      searchInput.focus();
    } else if (ev.key === 'Escape') {
      if (document.activeElement === searchInput) return;
      if (tooltip.hidden === false) { hideTooltip(); return; }
      if (selectedRoutes.size || selectedSymbols.size) clearSelection(true);
    }
  });

  // ── init ──────────────────────────────────────────────────────────
  if (window.matchMedia('(max-width: 880px)').matches) sidebarToggle.setAttribute('aria-expanded', 'false');
  const initial = readHash();
  for (const code of initial.routeCodes) if (routeByCode.has(code)) selectedRoutes.add(code);
  for (const id of initial.symbolIds) if (symbolById.has(id)) selectedSymbols.add(id);
  if (selectedRoutes.size) {
    activeRoute = lastSelectedRoute();
    // honour first route in hash as active
    const first = initial.routeCodes.find(c => selectedRoutes.has(c));
    if (first) activeRoute = first;
  }
  computeFit(false);
  updateUI();
  setTimeout(() => { if (!interacted) mapHint.classList.add('hidden'); }, 9000);
})();

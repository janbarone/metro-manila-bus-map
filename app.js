/* Greater Manila Area City Bus System — interactive route explorer */
(function () {
  'use strict';

  const DATA = window.MAP_DATA;
  const SYMBOLS = window.SYMBOLS_DATA || [];
  const ROUTE_STOPS = window.ROUTE_STOPS || { routes: {}, stops: [], labels: {} };
  const RAIL_DATA = window.RAIL_DATA || { lines: [], routes: {} };
  if (!DATA) { console.error('MAP_DATA missing'); return; }

  const routes = DATA.routes;
  const railLines = RAIL_DATA.lines || [];
  const railRoutes = Object.values(RAIL_DATA.routes || {});
  const allRoutes = routes.concat(railRoutes);
  const W = DATA.map.width;
  const H = DATA.map.height;
  const routeByCode = new Map(allRoutes.map(r => [r.code, r]));
  const routeCodeByIndex = new Map(routes.map((r, i) => [i + 1, r.code]));
  const symbolById = new Map(SYMBOLS.map(s => [s.id, s]));
  const ALL_ROUTE_STOPS = Object.assign({}, ROUTE_STOPS.routes || {});
  for (const rr of railRoutes) ALL_ROUTE_STOPS[rr.code] = rr.stops || [];
  const maxRouteStops = code => ALL_ROUTE_STOPS[code] || [];
  const routeBadgeText = r => (r && (r.badge || r.code)) || '';
  function routeDisplayName(code) {
    const r = routeByCode.get(code);
    if (!r) return code;
    return r.mode === 'rail' ? routeBadgeText(r) : `Route ${routeBadgeText(r)}`;
  }
  const railLinesById = new Map(railLines.map(l => [l.id, l]));
  const railRowByCode = new Map();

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
  const normSearch = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const escapeHtml = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const routeModeLabel = r => (r && r.mode === 'rail') ? 'TRAIN' : 'BUS';

  // ── DOM refs ──────────────────────────────────────────────────────
  const app = $('#app');
  const viewport = $('#viewport');
  const world = $('#map-world');
  const baseMap = $('#base-map');
  const overlayLayer = $('#overlay-layer');
  const calloutLayer = $('#callout-layer');
  const routeRowsEl = $('#route-rows');
  const symbolRowsEl = $('#symbol-rows');
  const symbolsToggle = $('#symbols-toggle');
  const searchInput = $('#route-search');
  const searchClear = $('#search-clear');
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
  const deselectAllBtn = $('#deselect-all');
  const clearAllBtn = $('#clear-all');
  const selectedClearBtn = $('#selected-clear');
  const overviewRow = $('#no-highlight');
  const routeCountLabel = $('#route-count-label');
  const symbolCountLabel = $('#symbol-count-label');
  const detail = $('#detail');
  const detailBadge = $('#detail-badge');
  const detailName = $('#detail-name');
  const detailVia = $('#detail-via');
  const detailClose = $('#detail-close');
  const detailStops = $('#detail-stops');
  const detailStopCount = $('#detail-stop-count');
  const detailDirection = $('#detail-direction');
  const legendOpen = $('#legend-open');
  const legendModal = $('#legend-modal');
  const legendClose = $('#legend-close');
  const aboutOpen = $('#about-open');
  const aboutModal = $('#about-modal');
  const aboutClose = $('#about-close');
  const legendRoutesEl = $('#legend-routes');
  const legendSymbolsEl = $('#legend-symbols');
  const detailToggle = $('#detail-toggle');
  const detailToggleText = $('#detail-toggle-text');
  const fromCombo = $('#from-combo');
  const toCombo = $('#to-combo');
  const fromInput = $('#from-input');
  const toInput = $('#to-input');
  const fromMenu = $('#from-menu');
  const toMenu = $('#to-menu');
  const fromClear = $('#from-clear');
  const toClear = $('#to-clear');
  const planSwap = $('#plan-swap');
  const planReset = $('#plan-reset');
  const plannerResult = $('#planner-result');
  const mapPickBanner = $('#map-pick-banner');
  const mapPickBannerText = $('#map-pick-banner-text');
  const mapPickCancel = $('#map-pick-cancel');
  const zoomInBtn = $('#zoom-in');
  const zoomOutBtn = $('#zoom-out');
  const zoomFitBtn = $('#zoom-fit');
  const railRowsEl = $('#rail-rows');
  const railCountLabel = $('#rail-count-label');
  const railToggle = $('#rail-toggle');
  const routesToggle = $('#routes-toggle');
  const railSection = $('#rail-section');
  const routesSection = $('#routes-section');
  const railLayer = $('#rail-layer');
  const quickSettings = $('#quick-settings');
  const quickNight = $('#quick-night');
  const settingTrains = $('#setting-trains');
  const settingRailOperational = $('#setting-rail-operational');
  const settingRailPlanned = $('#setting-rail-planned');
  const modeBusBtn = $('#mode-bus');
  const modeRailBtn = $('#mode-rail');
  const railMapOpenBtn = $('#rail-map-open');
  const railMapOpenSidebar = $('#rail-map-open-sidebar');
  const railMapModal = $('#rail-map-modal');
  const railMapClose = $('#rail-map-close');
  const railMapStage = $('#rail-map-stage');
  const railMapImg = $('#rail-map-img');
  const railMapZoomIn = $('#rail-map-zoom-in');
  const railMapZoomOut = $('#rail-map-zoom-out');
  const railMapZoomFit = $('#rail-map-zoom-fit');
  const railMapZoomLabel = $('#rail-map-zoom-label');
  const popout = $('#map-popout');
  const popoutCard = $('.popout-card');
  const popoutBadge = $('#popout-badge');
  const popoutRouteName = $('#popout-route-name');
  const popoutStationName = $('#popout-station-name');
  const popoutMap = $('#popout-map');
  const popoutWorld = $('#popout-world');
  const popoutBase = $('#popout-base');
  const popoutRoute = $('#popout-route');
  const popoutLabels = $('#popout-labels');
  const popoutZoomIn = $('#popout-zoom-in');
  const popoutZoomOut = $('#popout-zoom-out');
  const popoutZoomReset = $('#popout-zoom-reset');
  const popoutClose = $('#popout-close');

  world.style.width = W + 'px';
  world.style.height = H + 'px';
  baseMap.width = W;
  baseMap.height = H;
  baseMap.src = DATA.map.file;
  $('#route-total').textContent = routes.length;
  $('#rail-total').textContent = railRoutes.length;
  routeCountLabel.textContent = routes.length;
  railCountLabel.textContent = railRoutes.length;
  symbolCountLabel.textContent = SYMBOLS.length;

  // ── state ─────────────────────────────────────────────────────────
  const selectedRoutes = new Set();
  const selectedSymbols = new Set();
  let activeRoute = null;
  let detailOpen = false;
  let highlightedStopKey = null;
  const rowsByCode = new Map();
  const symbolRowsById = new Map();
  const visibleRoutes = new Set(routes.map(r => r.code));
  const visibleRailRoutes = new Set(railRoutes.map(r => r.code));
  const visibleSymbols = new Set(SYMBOLS.map(s => s.id));
  let plannerIncludeTrains = true;
  let railMapZoom = 1;
  let railSvgGroups = new Map();
  let routesCollapsed = true;
  let railCollapsed = true;
  let nightMode = false;
  let showBusRoutes = true;
  let showTrains = true;
  let showOperationalRail = true;
  let showPlannedRail = false;
  const routeOverlays = new Map();
  const symbolOverlays = new Map();
  const usedOverlayEls = [];
  let usedOverlaySignature = null;
  let symbolsCollapsed = true;
  const calloutEls = new Map(); // stopKey -> { el, data }
  let calloutItems = [];
  let scale = 1, tx = 0, ty = 0;
  let tripFrom = '';
  let tripTo = '';
  let tripActiveField = null;
  let tripMapPickField = null;
  let tripItineraries = [];
  let activeTripBest = null;
  let activeItinerary = null;
  let zoomFactor = 1;
  let baseFitScale = 1;
  let lastDetailOpenState = false;
  let stationReversed = false;
  let lastDetailRoute = undefined;
  let lastDetailItinerary = undefined;
  let autoViewTimer = 0;
  let dragMain = null;
  let suppressMainClick = false;
  const popState = { open: false, code: null, stop: null, scale: 1, tx: 0, ty: 0, drag: null, labels: [], ring: null, routeName: '', stationName: '' };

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

  // ── build rail line list ─────────────────────────────────────────
  const railFrag = document.createDocumentFragment();
  for (const r of railRoutes) {
    const row = document.createElement('div');
    row.className = 'route-row rail-row';
    row.dataset.code = r.code;
    row.dataset.rail = 'true';
    row.tabIndex = 0;
    row.setAttribute('role', 'checkbox');
    row.setAttribute('aria-checked', 'false');
    row.style.setProperty('--row-color', r.color);
    row.style.setProperty('--check-color', contrastText(r.color));

    const badge = document.createElement('span');
    badge.className = 'route-badge';
    badge.textContent = routeBadgeText(r);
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
    railRowByCode.set(r.code, row);
    railFrag.appendChild(row);
  }
  railRowsEl.appendChild(railFrag);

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

  // ── collapsible list sections ────────────────────────────────────
  function updateListVisibility() {
    const hasQuery = searchInput.value.trim() !== '';
    routeRowsEl.hidden = routesCollapsed && !hasQuery;
    railRowsEl.hidden = railCollapsed && !hasQuery;
    symbolRowsEl.hidden = symbolsCollapsed && !hasQuery;
    if (routesToggle) routesToggle.setAttribute('aria-expanded', routeRowsEl.hidden ? 'false' : 'true');
    if (railToggle) railToggle.setAttribute('aria-expanded', railRowsEl.hidden ? 'false' : 'true');
    if (symbolsToggle) symbolsToggle.setAttribute('aria-expanded', symbolRowsEl.hidden ? 'false' : 'true');
  }
  if (symbolsToggle) {
    symbolsToggle.addEventListener('click', () => {
      symbolsCollapsed = !symbolsCollapsed;
      updateListVisibility();
    });
  }
  if (routesToggle) {
    routesToggle.addEventListener('click', () => {
      routesCollapsed = !routesCollapsed;
      updateListVisibility();
    });
  }
  if (railToggle) {
    railToggle.addEventListener('click', () => {
      railCollapsed = !railCollapsed;
      updateListVisibility();
    });
  }

  // ── legend modal (moved out of the map image) ─────────────────────
  function populateLegend() {
    if (legendRoutesEl.childElementCount === 0) {
      for (const r of routes) {
        const item = document.createElement('div');
        item.className = 'legend-route-item';
        const badge = document.createElement('span');
        badge.className = 'legend-route-badge';
        badge.textContent = r.code;
        badge.style.background = r.color;
        badge.style.color = contrastText(r.color);
        const txt = document.createElement('span');
        txt.className = 'legend-route-text';
        const nm = document.createElement('strong');
        nm.textContent = r.name;
        txt.appendChild(nm);
        if (r.via) {
          const via = document.createElement('small');
          via.textContent = r.via;
          txt.appendChild(via);
        }
        item.append(badge, txt);
        legendRoutesEl.appendChild(item);
      }
    }
    if (legendSymbolsEl.childElementCount === 0) {
      for (const s of SYMBOLS) {
        const ui = SYMBOL_UI[s.id] || { glyph: '•', sub: '' };
        const item = document.createElement('div');
        item.className = 'legend-symbol-item';
        const g = document.createElement('span');
        g.className = 'legend-symbol-glyph';
        g.textContent = ui.glyph;
        g.style.background = s.color;
        g.style.color = contrastText(s.color);
        const txt = document.createElement('span');
        txt.textContent = ui.sub ? `${s.name} — ${ui.sub}` : s.name;
        item.append(g, txt);
        legendSymbolsEl.appendChild(item);
      }
    }
  }
  function openLegend() {
    if (!legendModal) return;
    populateLegend();
    legendModal.hidden = false;
    if (legendClose) legendClose.focus({ preventScroll: true });
  }
  function closeLegend() { if (legendModal) legendModal.hidden = true; }
  if (legendOpen && legendModal) {
    legendOpen.addEventListener('click', openLegend);
    if (legendClose) legendClose.addEventListener('click', closeLegend);
    legendModal.addEventListener('click', ev => {
      if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-legend-close')) closeLegend();
    });
  }

  // ── overlays (routes + symbols; place labels are DOM callouts) ────
  function ensureRouteOverlay(code) {
    if (routeOverlays.has(code)) return routeOverlays.get(code);
    const r = routeByCode.get(code);
    if (!r || r.mode === 'rail') return null;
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
    img.addEventListener('load', () => {
      if (selectedRoutes.has(code)) img.classList.add('loaded');
      if (activeItinerary) syncUsedRouteOverlays(true);
    });
    img.addEventListener('error', () => console.warn('Could not load route overlay', code));
    routeOverlays.set(code, img);
    overlayLayer.appendChild(img);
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

  function primaryRouteSet() {
    if (!activeItinerary) return null;
    const set = new Set();
    for (const leg of activeItinerary.legs || []) set.add(leg.route);
    return set;
  }

  function itineraryUsedStopNames() {
    const set = new Set();
    if (!activeItinerary) return set;
    for (const leg of activeItinerary.legs || []) {
      const stops = maxRouteStops(leg.route);
      const lo = Math.min(leg.fromIndex, leg.toIndex);
      const hi = Math.max(leg.fromIndex, leg.toIndex);
      for (let i = lo; i <= hi && i < stops.length; i++) set.add(normKey(stops[i].name));
    }
    return set;
  }

  function clearUsedRouteOverlays() {
    for (const el of usedOverlayEls) el.remove();
    usedOverlayEls.length = 0;
    usedOverlaySignature = null;
  }

  function buildUsedLegOverlay(leg) {
    const r = routeByCode.get(leg.route);
    if (!r || r.mode === 'rail') return null;
    const img = routeOverlays.get(leg.route);
    if (!img || !img.complete || !img.naturalWidth) return null;
    const pd = window.ROUTE_PATHS && window.ROUTE_PATHS[leg.route];
    if (!pd || !pd.points || !pd.points.length || !pd.stopIdx) return null;
    const stops = (ROUTE_STOPS.routes && ROUTE_STOPS.routes[leg.route]) || [];
    const fi = leg.fromIndex, ti = leg.toIndex;
    if (fi == null || ti == null) return null;
    const si = pd.stopIdx[fi], sj = pd.stopIdx[ti];
    if (si == null || sj == null) return null;
    const canvas = document.createElement('canvas');
    canvas.width = r.w; canvas.height = r.h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, r.w, r.h);
    // build the corridor mask on a separate canvas so destination-in is applied once
    const mask = document.createElement('canvas');
    mask.width = r.w; mask.height = r.h;
    const mctx = mask.getContext('2d');
    mctx.strokeStyle = '#ffffff';
    mctx.fillStyle = '#ffffff';
    mctx.lineWidth = 68;
    mctx.lineCap = 'round';
    mctx.lineJoin = 'round';
    const pts = pd.points;
    const lo = Math.min(si, sj), hi = Math.max(si, sj);
    mctx.beginPath();
    if (hi > lo) {
      mctx.moveTo(pts[lo][0] - r.x, pts[lo][1] - r.y);
      for (let k = lo + 1; k <= hi; k++) mctx.lineTo(pts[k][0] - r.x, pts[k][1] - r.y);
      mctx.stroke();
    }
    // include stop markers / badge blocks along the used segment
    const fl = Math.min(fi, ti), fh = Math.max(fi, ti);
    for (let k = fl; k <= fh && k < stops.length; k++) {
      mctx.beginPath();
      mctx.arc(stops[k].cx - r.x, stops[k].cy - r.y, 44, 0, Math.PI * 2);
      mctx.fill();
    }
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    canvas.className = 'leg-used-overlay';
    canvas.style.left = r.x + 'px';
    canvas.style.top = r.y + 'px';
    canvas.style.width = r.w + 'px';
    canvas.style.height = r.h + 'px';
    canvas.style.zIndex = '3';
    overlayLayer.appendChild(canvas);
    usedOverlayEls.push(canvas);
    return canvas;
  }

  function syncUsedRouteOverlays(force = false) {
    const sig = activeItinerary
      ? (activeItinerary.legs || []).map(l => `${l.route}:${l.fromIndex}>${l.toIndex}`).join('|')
      : '';
    if (!force && sig === usedOverlaySignature) return;
    clearUsedRouteOverlays();
    if (!activeItinerary) return;
    let ready = true;
    for (const leg of activeItinerary.legs || []) {
      const r = routeByCode.get(leg.route);
      if (r && r.mode === 'rail') continue;
      const cv = buildUsedLegOverlay(leg);
      if (!cv) { ready = false; break; }
    }
    if (ready) usedOverlaySignature = sig;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  let railUsedGroup = null;
  function railPolylinePoints(stops) {
    return stops.map(s => `${s.cx},${s.cy}`).join(' ');
  }
  function buildRailSvg() {
    if (!railLayer) return;
    railSvgGroups = new Map();
    railLayer.textContent = '';
    for (const r of allRoutes) {
      if (r.mode !== 'rail') continue;
      const stops = maxRouteStops(r.code);
      if (!stops.length) continue;
      const line = railLinesById.get(r.lineId);
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('class', 'rail-group');
      g.dataset.code = r.code;
      g.dataset.lineStatus = line ? line.status : 'operational';
      const title = document.createElementNS(SVG_NS, 'title');
      title.textContent = `${routeBadgeText(r)} · ${r.name}`;
      g.appendChild(title);
      // Split into operational / future runs based on station future flags.
      const runs = [];
      let cur = [stops[0]];
      let curFuture = false;
      for (let i = 0; i < stops.length - 1; i++) {
        const segFuture = !!(stops[i].future || stops[i + 1].future);
        if (i === 0) {
          curFuture = segFuture;
        } else if (segFuture !== curFuture) {
          runs.push({ future: curFuture, pts: cur.slice() });
          cur = [cur[cur.length - 1]];
          curFuture = segFuture;
        }
        cur.push(stops[i + 1]);
      }
      runs.push({ future: curFuture, pts: cur });
      for (const run of runs) {
        if (run.pts.length < 2) continue;
        const pts = railPolylinePoints(run.pts);
        const halo = document.createElementNS(SVG_NS, 'polyline');
        halo.setAttribute('points', pts);
        halo.setAttribute('class', 'rail-halo');
        halo.setAttribute('stroke', r.color);
        halo.setAttribute('stroke-width', '42');
        halo.dataset.future = run.future ? '1' : '0';
        g.appendChild(halo);
        const core = document.createElementNS(SVG_NS, 'polyline');
        core.setAttribute('points', pts);
        core.setAttribute('class', 'rail-seg' + (run.future ? ' future' : ''));
        core.setAttribute('stroke', r.color);
        core.setAttribute('stroke-width', '14');
        core.dataset.future = run.future ? '1' : '0';
        if (run.future) core.setAttribute('stroke-dasharray', '30 20');
        g.appendChild(core);
      }
      for (const st of stops) {
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', st.cx);
        dot.setAttribute('cy', st.cy);
        dot.setAttribute('r', '10');
        dot.setAttribute('stroke', r.color);
        dot.setAttribute('class', 'rail-station-dot');
        dot.dataset.future = st.future ? '1' : '0';
        g.appendChild(dot);
      }
      const hit = document.createElementNS(SVG_NS, 'polyline');
      hit.setAttribute('points', railPolylinePoints(stops));
      hit.setAttribute('class', 'rail-hit');
      hit.addEventListener('click', ev => {
        ev.stopPropagation();
        handleMapRouteClick(r.code);
      });
      g.appendChild(hit);
      railSvgGroups.set(r.code, g);
      railLayer.appendChild(g);
    }
    railUsedGroup = document.createElementNS(SVG_NS, 'g');
    railUsedGroup.setAttribute('class', 'rail-used-group');
    railLayer.appendChild(railUsedGroup);
  }
  function itineraryHasRail(it) {
    return !!(it && (it.legs || []).some(l => routeByCode.get(l.route)?.mode === 'rail'));
  }
  function railMapSuppressedForPlan() {
    if (!activeItinerary || itineraryHasRail(activeItinerary)) return false;
    const hasSelectedRail = Array.from(selectedRoutes).some(code => routeByCode.get(code)?.mode === 'rail');
    return !hasSelectedRail;
  }
  function lineStatusOfRoute(r) {
    const line = r && railLinesById.get(r.lineId);
    return line ? line.status : 'operational';
  }
  function railServiceAllowed(code) {
    const r = routeByCode.get(code);
    if (!r || r.mode !== 'rail' || !showTrains) return false;
    return lineStatusOfRoute(r) === 'operational' ? showOperationalRail : showPlannedRail;
  }
  function renderRailSvg() {
    if (!railLayer) return;
    if (!showTrains || railMapSuppressedForPlan()) {
      railLayer.style.display = 'none';
      if (railUsedGroup) railUsedGroup.textContent = '';
      return;
    }
    railLayer.style.display = '';
    for (const [code, g] of railSvgGroups) {
      const r = routeByCode.get(code);
      const selected = selectedRoutes.has(code);
      const planHasRail = itineraryHasRail(activeItinerary);
      const context = !!(selected && activeItinerary && planHasRail);
      g.classList.toggle('selected', selected);
      g.classList.toggle('context', context && !tripMapPickField);
      g.classList.toggle('itinerary-dim', !selected && !!planHasRail && !tripMapPickField);
      g.classList.toggle('picking', !!tripMapPickField && selected);
      const lineAllowed = lineStatusOfRoute(r) === 'operational' ? showOperationalRail : showPlannedRail;
      let anyVisible = false;
      for (const el of g.querySelectorAll('.rail-seg, .rail-halo')) {
        const future = el.dataset.future === '1';
        const show = lineAllowed && (future ? showPlannedRail : showOperationalRail);
        el.style.display = show ? '' : 'none';
        if (show && el.classList.contains('rail-seg')) anyVisible = true;
      }
      for (const el of g.querySelectorAll('.rail-station-dot')) {
        const future = el.dataset.future === '1';
        el.style.display = lineAllowed && (future ? showPlannedRail : showOperationalRail) ? '' : 'none';
      }
      g.style.display = (lineAllowed && anyVisible) ? '' : 'none';
    }
    if (!railUsedGroup) return;
    railUsedGroup.textContent = '';
    if (!activeItinerary) return;
    for (const leg of activeItinerary.legs || []) {
      const r = routeByCode.get(leg.route);
      if (!r || r.mode !== 'rail') continue;
      const stops = maxRouteStops(leg.route);
      const lo = Math.min(leg.fromIndex, leg.toIndex), hi = Math.max(leg.fromIndex, leg.toIndex);
      const seg = stops.slice(lo, hi + 1);
      if (seg.length < 2) continue;
      const pts = railPolylinePoints(seg);
      const halo = document.createElementNS(SVG_NS, 'polyline');
      halo.setAttribute('points', pts);
      halo.setAttribute('class', 'rail-used-halo');
      halo.setAttribute('stroke', r.color);
      halo.setAttribute('stroke-width', '48');
      const core = document.createElementNS(SVG_NS, 'polyline');
      core.setAttribute('points', pts);
      core.setAttribute('class', 'rail-used');
      core.setAttribute('stroke', r.color);
      core.setAttribute('stroke-width', '25');
      railUsedGroup.append(halo, core);
    }
  }

  function syncOverlays() {
    for (const code of selectedRoutes) {
      const r = routeByCode.get(code);
      if (r && r.mode === 'rail') continue;
      if (!showBusRoutes) continue;
      ensureRouteOverlay(code);
    }
    for (const id of selectedSymbols) {
      const sym = symbolById.get(id);
      if (sym) ensureSymbolOverlay(sym);
    }
    for (const [code, img] of routeOverlays) {
      if (showBusRoutes && selectedRoutes.has(code) && img.complete && img.naturalWidth) img.classList.add('loaded');
      else if (!showBusRoutes || !selectedRoutes.has(code)) img.classList.remove('loaded');
      // when an itinerary is active, whole route shapes sit at 25% underneath used-segment overlays
      // while picking a From/To station on the map, keep highlighted routes fully visible
      img.classList.toggle('context-route', !!(activeItinerary && !tripMapPickField && selectedRoutes.has(code)));
    }
    for (const [id, img] of symbolOverlays) {
      if (selectedSymbols.has(id) && img.complete && img.naturalWidth) img.classList.add('loaded');
      else if (!selectedSymbols.has(id)) img.classList.remove('loaded');
    }
    renderRailSvg();
    syncUsedRouteOverlays();
  }

  // ── map view: fixed frame, pan/zoom inside it ────────────────────
  function applyTransform(animate = false, ms = 300) {
    if (animate) {
      world.style.transition = `transform ${ms}ms cubic-bezier(.2,.8,.2,1)`;
      world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      setTimeout(() => { world.style.transition = ''; }, ms + 40);
    } else {
      world.style.transition = '';
      world.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
    }
  }

  function calcBaseFit() {
    const rect = viewport.getBoundingClientRect();
    const mobile = window.matchMedia('(max-width: 880px)').matches;
    const padTop = mobile ? 64 : 20;
    const padSide = mobile ? 14 : 20;
    const padBottom = mobile ? 64 : 20;
    const availW = Math.max(80, rect.width - padSide * 2);
    const availH = Math.max(80, rect.height - padTop - padBottom);
    const s = Math.min(availW / W, availH / H);
    const fTx = padSide + (availW - W * s) / 2;
    const fTy = mobile ? padTop : padTop + (availH - H * s) / 2;
    return { rect, mobile, scale: s, tx: fTx, ty: fTy };
  }

  function clampPan() {
    const rect = viewport.getBoundingClientRect();
    const vw = rect.width, vh = rect.height;
    const mw = W * scale, mh = H * scale;
    if (mw <= vw - 2) tx = (vw - mw) / 2;
    else tx = Math.min(0, Math.max(vw - mw, tx));
    if (mh <= vh - 2) ty = (vh - mh) / 2;
    else ty = Math.min(0, Math.max(vh - mh, ty));
  }

  function computeFit() {
    const f = calcBaseFit();
    baseFitScale = f.scale;
    zoomFactor = 1;
    scale = f.scale;
    tx = f.tx;
    ty = f.ty;
    applyTransform();
    updateZoomButtons();
    layoutCallouts();
  }

  function updateZoomButtons() {
    if (zoomOutBtn) zoomOutBtn.disabled = zoomFactor <= 1.001;
    if (zoomInBtn) zoomInBtn.disabled = zoomFactor >= 3.999;
    if (zoomFitBtn) zoomFitBtn.disabled = zoomFactor <= 1.001;
  }

  function zoomAtClient(newZoom, clientX, clientY, animate = false) {
    newZoom = Math.max(1, Math.min(4, newZoom));
    if (Math.abs(newZoom - zoomFactor) < 0.001) return;
    const f = calcBaseFit();
    baseFitScale = f.scale;
    const rect = f.rect;
    const cx = clientX - rect.left, cy = clientY - rect.top;
    const wx = (cx - tx) / scale, wy = (cy - ty) / scale;
    zoomFactor = newZoom;
    scale = baseFitScale * zoomFactor;
    tx = cx - wx * scale;
    ty = cy - wy * scale;
    clampPan();
    applyTransform(animate);
    updateZoomButtons();
    layoutCallouts();
  }

  function zoomBy(factor) {
    const rect = viewport.getBoundingClientRect();
    zoomAtClient(zoomFactor * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function itineraryFocusBounds() {
    if (!activeItinerary) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const addPoint = (px, py) => {
      if (!isFinite(px) || !isFinite(py)) return;
      x0 = Math.min(x0, px); y0 = Math.min(y0, py);
      x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    };
    for (const leg of activeItinerary.legs || []) {
      const r = routeByCode.get(leg.route);
      const stops = maxRouteStops(leg.route);
      if (!r || !stops.length) continue;
      const lo = Math.min(leg.fromIndex, leg.toIndex);
      const hi = Math.max(leg.fromIndex, leg.toIndex);
      // Follow the stored route centerline for bus legs so bends are included.
      if (r.mode !== 'rail' && window.ROUTE_PATHS && window.ROUTE_PATHS[leg.route]) {
        const pd = window.ROUTE_PATHS[leg.route];
        if (pd && pd.points && pd.stopIdx) {
          const si = pd.stopIdx[lo], sj = pd.stopIdx[hi];
          if (si != null && sj != null) {
            const a = Math.min(si, sj), b = Math.max(si, sj);
            for (let i = a; i <= b && i < pd.points.length; i++) {
              const pt = pd.points[i];
              if (pt) addPoint(pt[0], pt[1]);
            }
          }
        }
      }
      for (let i = lo; i <= hi && i < stops.length; i++) {
        const s = stops[i];
        if (s.box && s.box.length === 4) {
          addPoint(s.box[0], s.box[1]);
          addPoint(s.box[0] + s.box[2], s.box[1] + s.box[3]);
        } else if (s.cx != null && s.cy != null) {
          addPoint(s.cx, s.cy);
        }
      }
    }
    if (!isFinite(x0)) return null;
    // Include room around endpoints for station labels/callouts.
    const padWorld = 95;
    return { x0: x0 - padWorld, y0: y0 - padWorld * 0.7, x1: x1 + padWorld, y1: y1 + padWorld * 0.7 };
  }

  function focusSelectedRoutes(animate = true) {
    if (!selectedRoutes.size) { computeFit(); return; }
    const f = calcBaseFit();
    baseFitScale = f.scale;
    const rect = f.rect;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const usedBounds = itineraryFocusBounds();
    if (usedBounds) {
      x0 = usedBounds.x0; y0 = usedBounds.y0; x1 = usedBounds.x1; y1 = usedBounds.y1;
    } else {
      const primary = primaryRouteSet();
      const focusSet = (primary && primary.size) ? primary : selectedRoutes;
      for (const code of focusSet) {
        const r = routeByCode.get(code);
        if (!r) continue;
        x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y);
        x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h);
      }
    }
    if (!isFinite(x0)) { computeFit(); return; }
    const bw = Math.max(40, x1 - x0), bh = Math.max(40, y1 - y0);
    const padX = f.mobile ? 14 : 28;
    const padTop = f.mobile ? 58 : 48;
    const padBottom = f.mobile ? 68 : 54;
    const availW = Math.max(80, rect.width - padX * 2);
    const availH = Math.max(80, rect.height - padTop - padBottom);
    let targetScale = Math.min(availW / bw, availH / bh);
    targetScale = Math.max(baseFitScale, Math.min(baseFitScale * 4, targetScale));
    zoomFactor = targetScale / baseFitScale;
    scale = targetScale;
    tx = rect.width / 2 - (x0 + bw / 2) * scale;
    ty = (padTop + availH / 2) - (y0 + bh / 2) * scale;
    clampPan();
    applyTransform(animate);
    updateZoomButtons();
    layoutCallouts();
  }

  function scheduleAutoView(delay = 130) {
    clearTimeout(autoViewTimer);
    autoViewTimer = setTimeout(() => {
      autoViewTimer = 0;
      if (selectedRoutes.size) focusSelectedRoutes(true);
      else computeFit();
    }, delay);
  }

  // ── selection logic ───────────────────────────────────────────────
  function handleRouteRowClick(code) {
    if (!selectedRoutes.has(code)) {
      selectedRoutes.add(code);
      activeRoute = code;
      detailOpen = true;
    } else if (activeRoute === code) {
      selectedRoutes.delete(code);
      activeRoute = lastSelectedRoute();
      highlightedStopKey = null;
      if (!activeRoute) detailOpen = false;
    } else {
      activeRoute = code;
      detailOpen = true;
    }
    highlightedStopKey = null;
    updateUI();
    scheduleAutoView();
  }

  function removeRoute(code) {
    if (!selectedRoutes.has(code)) return;
    selectedRoutes.delete(code);
    if (activeRoute === code) {
      activeRoute = lastSelectedRoute();
      highlightedStopKey = null;
      if (!activeRoute) detailOpen = false;
    }
    updateUI();
    scheduleAutoView();
  }

  function lastSelectedRoute() {
    let last = null;
    for (const r of allRoutes) if (selectedRoutes.has(r.code)) last = r.code;
    return last;
  }

  function toggleSymbol(id, force) {
    const next = force === undefined ? !selectedSymbols.has(id) : !!force;
    if (next) selectedSymbols.add(id); else selectedSymbols.delete(id);
    updateUI();
  }

  function clearSelection() {
    selectedRoutes.clear();
    selectedSymbols.clear();
    activeRoute = null;
    detailOpen = false;
    highlightedStopKey = null;
    activeItinerary = null;
    updateUI();
  }

  function handleMapRouteClick(code) {
    if (selectedRoutes.has(code)) {
      selectedRoutes.delete(code);
      if (activeRoute === code) activeRoute = lastSelectedRoute();
      highlightedStopKey = null;
      if (!activeRoute) detailOpen = false;
    } else {
      selectedRoutes.add(code);
      activeRoute = code;
      detailOpen = true;
      highlightedStopKey = null;
    }
    updateUI();
    scheduleAutoView();
  }

  function selectVisible() {
    for (const code of visibleRoutes) {
      if (!selectedRoutes.has(code)) selectedRoutes.add(code);
    }
    for (const code of visibleRailRoutes) {
      if (!selectedRoutes.has(code)) selectedRoutes.add(code);
    }
    for (const id of visibleSymbols) selectedSymbols.add(id);
    if (activeRoute && !selectedRoutes.has(activeRoute)) activeRoute = lastSelectedRoute();
    if (!activeRoute) activeRoute = lastSelectedRoute();
    if (activeRoute) detailOpen = true;
    highlightedStopKey = null;
    updateUI();
    scheduleAutoView();
  }

  function deselectVisible() {
    for (const code of visibleRoutes) selectedRoutes.delete(code);
    for (const code of visibleRailRoutes) selectedRoutes.delete(code);
    for (const id of visibleSymbols) selectedSymbols.delete(id);
    if (activeRoute && !selectedRoutes.has(activeRoute)) activeRoute = lastSelectedRoute();
    if (!activeRoute) { detailOpen = false; }
    highlightedStopKey = null;
    updateUI();
    scheduleAutoView();
  }

  function resetAll(opts) {
    const clearSearchToo = !opts || opts.clearSearch !== false;
    selectedRoutes.clear();
    selectedSymbols.clear();
    activeRoute = null;
    detailOpen = false;
    highlightedStopKey = null;
    activeItinerary = null;
    closePopout();
    resetTripState();
    hideTooltip();
    viewport.classList.remove('route-hover');
    if (clearSearchToo) {
      searchInput.value = '';
      searchClear.hidden = true;
      applySearchFilter();
    }
    updateUI();
    computeFit();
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
      if (selectedRoutes.size) parts.push('routes=' + allRoutes.filter(r => selectedRoutes.has(r.code)).map(r => encodeURIComponent(r.code)).join(','));
      if (selectedSymbols.size) parts.push('symbols=' + SYMBOLS.filter(s => selectedSymbols.has(s.id)).map(s => encodeURIComponent(s.id)).join(','));
      history.replaceState(null, '', location.pathname + location.search + (parts.length ? '#' + parts.join('&') : ''));
    } catch (_) { /* file:// */ }
  }

  // ── callouts (place labels as interactive DOM callouts) ───────────
  function stopKey(stop) {
    return `${normKey(stop.name)}|${Math.round(stop.cx / 20)}|${Math.round(stop.cy / 20)}`;
  }

  function buildCalloutData() {
    const map = new Map();
    const suppressRailPlan = railMapSuppressedForPlan();
    for (const r of allRoutes) {
      if (!selectedRoutes.has(r.code)) continue;
      if (r.mode === 'rail') {
        if (suppressRailPlan || !showTrains) continue;
        const op = lineStatusOfRoute(r) === 'operational';
        if (op ? !showOperationalRail : !showPlannedRail) continue;
      } else if (!showBusRoutes) continue;
      const stops = maxRouteStops(r.code);
      for (const s of stops) {
        const k = stopKey(s);
        let entry = map.get(k);
        if (!entry) {
          entry = { key: k, name: s.name, cx: s.cx, cy: s.cy, routeCodes: [], color: r.color, stop: s };
          map.set(k, entry);
        }
        if (!entry.routeCodes.includes(r.code)) entry.routeCodes.push(r.code);
      }
    }
    return Array.from(map.values());
  }

  function clearCallouts() {
    calloutLayer.textContent = '';
    calloutEls.clear();
    calloutItems = [];
  }

  function renderCallouts() {
    clearCallouts();
    const data = buildCalloutData();
    if (!data.length) return;
    for (const item of data) {
      // label color: active route if it serves this stop, else first selected route serving it
      const themed = (activeRoute && item.routeCodes.includes(activeRoute)) ? activeRoute : item.routeCodes[0];
      const themeColor = routeByCode.get(themed)?.color || '#320090';
      const primary = primaryRouteSet();
      let isContext = false;
      if (primary && !tripMapPickField) {
        const inPrimary = item.routeCodes.some(c => primary.has(c));
        const usedName = itineraryUsedStopNames().has(normKey(item.name));
        isContext = !(inPrimary && usedName);
      }
      const nk = normKey(item.name);
      const isFromStop = !!tripFrom && normKey(tripFrom) === nk;
      const isToStop = !!tripTo && normKey(tripTo) === nk;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'map-callout'
        + (highlightedStopKey === item.key ? ' highlighted' : '')
        + (isContext ? ' context-callout' : '')
        + (isFromStop ? ' from-stop' : '')
        + (isToStop ? ' to-stop' : '');
      el.style.setProperty('--callout-color', themeColor);
      let roleLabel = '';
      if (isFromStop || isToStop) {
        const role = document.createElement('span');
        role.className = 'callout-role';
        roleLabel = isFromStop ? (isToStop ? 'FROM/TO' : 'FROM') : 'TO';
        role.textContent = roleLabel;
        el.appendChild(role);
      }
      const nmSpan = document.createElement('span');
      nmSpan.textContent = item.name;
      el.appendChild(nmSpan);
      if (roleLabel) el.setAttribute('aria-label', `${roleLabel} ${item.name}`);
      const pickLabel = tripMapPickField === 'from' ? 'From' : tripMapPickField === 'to' ? 'To' : '';
      el.title = pickLabel
        ? `Set ${item.name} as ${pickLabel}`
        : (isFromStop || isToStop)
          ? `${item.name} — click to clear from the trip`
          : `Use ${item.name} for the trip planner`;
      el.dataset.key = item.key;
      el.addEventListener('click', ev => {
        ev.stopPropagation();
        handleCalloutClick(item.key);
      });
      calloutLayer.appendChild(el);
      calloutEls.set(item.key, { el, data: item });
      calloutItems.push({ key: item.key, el, data: item });
    }
    layoutCallouts();
  }

  // spiral offsets in screen px, sorted by distance (step 7px)
  const CALLOUT_OFFSETS = (() => {
    const out = [];
    const R = 14;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx === 0 && dy === 0) { out.push([0, 0]); continue; }
        out.push([dx * 7, dy * 7]);
      }
    }
    out.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || Math.abs(a[1]) - Math.abs(b[1]));
    return out;
  })();

  function layoutCallouts() {
    if (!calloutItems.length) return;
    const rect = viewport.getBoundingClientRect();
    const vw = rect.width, vh = rect.height;
    const cell = 36;
    const grid = new Map();
    const placed = [];
    const rectsCollide = (l, t, w, h) => {
      const x0 = Math.floor(l / cell), x1 = Math.floor((l + w) / cell);
      const y0 = Math.floor(t / cell), y1 = Math.floor((t + h) / cell);
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const arr = grid.get(gx + ',' + gy);
          if (!arr) continue;
          for (const r of arr) {
            if (l < r.l + r.w + 3 && l + w + 3 > r.l && t < r.t + r.h + 2 && t + h + 2 > r.t) return true;
          }
        }
      }
      return false;
    };
    const addRect = (r) => {
      placed.push(r);
      const x0 = Math.floor(r.l / cell), x1 = Math.floor((r.l + r.w) / cell);
      const y0 = Math.floor(r.t / cell), y1 = Math.floor((r.t + r.h) / cell);
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const k = gx + ',' + gy;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(r);
      }
    };
    // deterministic anchor order so highlighting never moves labels
    const sorted = calloutItems.slice().sort((a, b) =>
      (a.data.cy - b.data.cy) || (a.data.cx - b.data.cx) || a.key.localeCompare(b.key)
    );
    for (const item of sorted) {
      const el = item.el;
      const sx = tx + item.data.cx * scale;
      const sy = ty + item.data.cy * scale;
      if (sx < -30 || sy < -24 || sx > vw + 30 || sy > vh + 24) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      const w = Math.max(24, el.offsetWidth || 70);
      const h = Math.max(14, el.offsetHeight || 18);
      const baseLeft = sx - w / 2, baseTop = sy - h / 2;
      let chosen = null;
      for (const [ox, oy] of CALLOUT_OFFSETS) {
        let l = Math.round(baseLeft + ox), t = Math.round(baseTop + oy);
        if (l < 2) l = 2;
        if (t < 2) t = 2;
        if (l + w > vw - 2) l = Math.max(2, vw - w - 2);
        if (t + h > vh - 2) t = Math.max(2, vh - h - 2);
        if (!rectsCollide(l, t, w, h)) { chosen = { l, t, w, h }; break; }
      }
      if (!chosen) {
        let l = Math.round(baseLeft), t = Math.round(baseTop);
        l = Math.max(2, Math.min(vw - w - 2, l));
        t = Math.max(2, Math.min(vh - h - 2, t));
        chosen = { l, t, w, h };
      }
      el.style.left = chosen.l + 'px';
      el.style.top = chosen.t + 'px';
      addRect(chosen);
    }
  }

  function updateStopHighlightUI(scrollDetail = false) {
    for (const [key, rec] of calloutEls) {
      rec.el.classList.toggle('highlighted', key === highlightedStopKey);
    }
    for (const li of detailStops.querySelectorAll('li')) {
      li.classList.toggle('highlighted', li.dataset.key === highlightedStopKey);
    }
    if (scrollDetail && highlightedStopKey) {
      const li = detailStops.querySelector(`li[data-key="${cssEscape(highlightedStopKey)}"]`);
      if (li) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function cssEscape(str) {
    if (window.CSS && CSS.escape) return CSS.escape(str);
    return String(str).replace(/["\\]/g, '\\$&');
  }

  function handleCalloutClick(key) {
    const rec = calloutEls.get(key);
    if (!rec) return;
    pickStopForTrip(rec.data.name);
  }

  // ── detail panel ──────────────────────────────────────────────────
  function transferHereCodes(routeCode, stopName) {
    if (!activeItinerary) return [];
    const k = normKey(stopName);
    const legs = activeItinerary.legs || [];
    const out = [];
    for (let i = 0; i < legs.length; i++) {
      if (legs[i].route !== routeCode) continue;
      if (i > 0 && legs[i].fromKey === k && legs[i - 1].toKey === k) out.push(legs[i - 1].route);
      if (i < legs.length - 1 && legs[i].toKey === k && legs[i + 1].fromKey === k) out.push(legs[i + 1].route);
    }
    return Array.from(new Set(out));
  }

  function popoutScaleLimits() { return { min: 0.32, max: 3.0 }; }

  function popoutClampPan() {
    const rect = popoutMap.getBoundingClientRect();
    const vw = rect.width, vh = rect.height;
    const mw = W * popState.scale, mh = H * popState.scale;
    if (mw <= vw) popState.tx = (vw - mw) / 2;
    else popState.tx = Math.min(0, Math.max(vw - mw, popState.tx));
    if (mh <= vh) popState.ty = (vh - mh) / 2;
    else popState.ty = Math.min(0, Math.max(vh - mh, popState.ty));
  }

  function applyPopoutTransform(animate = false) {
    const tr = `translate3d(${popState.tx}px, ${popState.ty}px, 0) scale(${popState.scale})`;
    if (animate) {
      popoutWorld.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)';
      popoutWorld.style.transform = tr;
      setTimeout(() => { popoutWorld.style.transition = ''; }, 320);
    } else {
      popoutWorld.style.transition = '';
      popoutWorld.style.transform = tr;
    }
  }

  function popoutResetView(animate = false) {
    if (!popState.stop) return;
    const rect = popoutMap.getBoundingClientRect();
    const ps = rect.width < 540 ? 0.74 : 0.92;
    popState.scale = ps;
    popState.tx = rect.width / 2 - popState.stop.cx * ps;
    popState.ty = rect.height / 2 - popState.stop.cy * ps;
    popoutClampPan();
    applyPopoutTransform(animate);
    layoutPopout();
  }

  function popoutZoomAt(newScale, clientX, clientY) {
    const lim = popoutScaleLimits();
    newScale = Math.max(lim.min, Math.min(lim.max, newScale));
    if (Math.abs(newScale - popState.scale) < 0.0005) return;
    const rect = popoutMap.getBoundingClientRect();
    const cx = clientX - rect.left, cy = clientY - rect.top;
    const wx = (cx - popState.tx) / popState.scale, wy = (cy - popState.ty) / popState.scale;
    popState.scale = newScale;
    popState.tx = cx - wx * newScale;
    popState.ty = cy - wy * newScale;
    popoutClampPan();
    applyPopoutTransform();
    layoutPopout();
  }

  function layoutPopout() {
    if (!popState.open) return;
    const rect = popoutMap.getBoundingClientRect();
    const vw = rect.width, vh = rect.height;
    const placed = [];
    const collides = (l, t, w, h, pad = 4) => placed.some(r =>
      l < r.l + r.w + pad && l + w + pad > r.l && t < r.t + r.h + pad && t + h + pad > r.t);
    // selected station first (ring + label stay anchored to the station)
    if (popState.ring) {
      const sx = popState.tx + popState.stop.cx * popState.scale;
      const sy = popState.ty + popState.stop.cy * popState.scale;
      const off = sx < -20 || sy < -20 || sx > vw + 20 || sy > vh + 20;
      popState.ring.classList.toggle('offscreen', off);
      popState.ring.style.left = sx + 'px';
      popState.ring.style.top = sy + 'px';
    }
    const ordered = popState.labels.slice().sort((a, b) => (b.selected ? 1 : 0) - (a.selected ? 1 : 0));
    for (const rec of ordered) {
      const el = rec.el;
      const sx = popState.tx + rec.stop.cx * popState.scale;
      const sy = popState.ty + rec.stop.cy * popState.scale;
      if (sx < -60 || sy < -40 || sx > vw + 60 || sy > vh + 40) {
        el.style.display = 'none';
        continue;
      }
      el.style.display = '';
      const w = Math.max(24, el.offsetWidth || 90);
      const h = Math.max(16, el.offsetHeight || 20);
      let l, t;
      if (rec.selected) {
        l = Math.round(sx - w / 2);
        t = Math.round(sy - h - 24);
        l = Math.max(4, Math.min(vw - w - 4, l));
        t = Math.max(4, Math.min(vh - h - 4, t));
        placed.push({ l, t, w, h });
      } else {
        const candidates = [[0, 0], [0, -h - 4], [0, h + 4], [-w / 2 - 4, 0], [w / 2 + 4, 0], [-w / 2 - 4, -h - 4], [w / 2 + 4, -h - 4]];
        let found = null;
        for (const [ox, oy] of candidates) {
          let cl = Math.round(sx - w / 2 + ox), ct = Math.round(sy - h / 2 + oy);
          if (cl < 4 || ct < 4 || cl + w > vw - 4 || ct + h > vh - 4) continue;
          if (!collides(cl, ct, w, h)) { found = { l: cl, t: ct, w, h }; break; }
        }
        if (!found) { el.style.display = 'none'; continue; }
        placed.push(found);
        l = found.l; t = found.t;
      }
      el.style.left = l + 'px';
      el.style.top = t + 'px';
    }
  }

  function railRouteSvgDataUri(r) {
    const stops = maxRouteStops(r.code);
    const color = r.color || '#320090';
    const pts = stops.map(s => `${s.cx},${s.cy}`).join(' ');
    const dots = stops.map(s => `<circle cx="${s.cx}" cy="${s.cy}" r="15" fill="#fff" stroke="${color}" stroke-width="11"/>`).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${r.w}" height="${r.h}" viewBox="${r.x} ${r.y} ${r.w} ${r.h}">`
      + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="48" stroke-linecap="round" stroke-linejoin="round" opacity=".35"/>`
      + `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>`
      + dots + '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function openPopout(code, stop) {
    const r = routeByCode.get(code);
    if (!r || !stop) return;
    popState.open = true;
    popState.code = code;
    popState.stop = stop;
    popState.routeName = r.name;
    popState.stationName = stop.name;
    popState.drag = null;
    popout.hidden = false;
    popoutCard.style.setProperty('--popout-color', r.color);
    popoutBadge.textContent = routeBadgeText(r);
    popoutBadge.style.background = r.color;
    popoutBadge.style.color = contrastText(r.color);
    popoutRouteName.textContent = r.name;
    popoutStationName.textContent = `Station · ${stop.name}`;
    if (popoutBase.getAttribute('src') !== DATA.map.file) popoutBase.src = DATA.map.file;
    popoutRoute.src = r.mode === 'rail' ? railRouteSvgDataUri(r) : r.file;
    popoutRoute.style.left = r.x + 'px';
    popoutRoute.style.top = r.y + 'px';
    popoutRoute.style.width = r.w + 'px';
    popoutRoute.style.height = r.h + 'px';
    popoutLabels.textContent = '';
    popState.labels = [];
    const stops = maxRouteStops(code);
    const selKey = stopKey(stop);
    // ring marker
    const ring = document.createElement('span');
    ring.className = 'popout-ring';
    popState.ring = ring;
    // stop labels
    let selEl = null;
    for (const s of stops) {
      const isSel = stopKey(s) === selKey;
      const el = document.createElement('span');
      el.className = 'popout-stop-label' + (isSel ? ' selected' : '');
      const main = document.createElement('span');
      main.className = 'pl-main';
      main.textContent = s.name;
      el.appendChild(main);
      if (isSel) {
        const sub = document.createElement('span');
        sub.className = 'pl-sub';
        sub.textContent = `transferring to ${r.name}`;
        el.appendChild(sub);
        selEl = el;
      }
      popoutLabels.appendChild(el);
      popState.labels.push({ stop: s, el, selected: isSel });
    }
    popoutLabels.appendChild(ring);
    requestAnimationFrame(() => {
      popoutResetView(false);
      layoutPopout();
    });
  }

  function closePopout() {
    if (popout) popout.hidden = true;
    popState.open = false;
    popState.drag = null;
    popoutMap.classList.remove('dragging');
  }

  function handleTransferRouteClick(code, stopName) {
    const stops = maxRouteStops(code);
    const newStop = stops.find(s => normKey(s.name) === normKey(stopName));
    if (!newStop) return;
    selectedRoutes.add(code);
    activeRoute = code;
    detailOpen = true;
    highlightedStopKey = stopKey(newStop);
    updateUI();
    scheduleAutoView(120);
    openPopout(code, newStop);
  }

  function defaultStationReversed(code) {
    // Combined itinerary entries are already assembled in travel order (origin -> destination),
    // so the default list orientation is never reversed.
    return false;
  }

  detailDirection.addEventListener('click', () => {
    stationReversed = !stationReversed;
    renderDetail();
    updateStopHighlightUI(false);
  });

  function renderDetail() {
    const hasActive = !!(activeRoute && routeByCode.has(activeRoute) && selectedRoutes.has(activeRoute));
    const nowOpen = hasActive && detailOpen;
    const changed = nowOpen !== lastDetailOpenState;
    lastDetailOpenState = nowOpen;
    if (!hasActive) {
      detail.classList.remove('open');
      detailToggle.hidden = true;
      app.classList.remove('detail-open');
      detailStops.textContent = '';
      if (changed) scheduleAutoView(90);
      return;
    }
    const r = routeByCode.get(activeRoute);
    const legs = activeItinerary ? (activeItinerary.legs || []) : [];
    const itineraryMode = legs.length > 0;
    detailToggle.hidden = false;
    detailToggle.setAttribute('aria-expanded', detailOpen ? 'true' : 'false');
    detailToggle.title = detailOpen ? 'Hide route details' : 'Show route details';
    detailToggleText.textContent = detailOpen ? 'Hide' : 'Details';
    detail.classList.toggle('open', detailOpen);
    app.classList.toggle('detail-open', detailOpen);

    if (itineraryMode) {
      const firstKey = legs[0].fromKey;
      const lastKey = legs[legs.length - 1].toKey;
      const originName = stopByKey.get(firstKey) || tripFrom || firstKey;
      const destName = stopByKey.get(lastKey) || tripTo || lastKey;
      detail.style.setProperty('--detail-color', '#320090');
      detailBadge.textContent = 'TRIP';
      detailBadge.style.background = '#320090';
      detailBadge.style.color = '#ffffff';
      detailName.textContent = `${originName} → ${destName}`;
      detailVia.textContent = legs.map(l => routeDisplayName(l.route)).join(' → ');
    } else {
      detail.style.setProperty('--detail-color', r.color);
      detailBadge.textContent = routeBadgeText(r);
      detailBadge.style.background = r.color;
      detailBadge.style.color = contrastText(r.color);
      detailName.textContent = r.name;
      detailVia.textContent = `${r.mode === 'rail' ? 'Train line' : 'Bus route'} · ${r.via || (r.mode === 'rail' ? 'Rail line' : 'City bus route')}`;
    }

    if (itineraryMode) {
      if (activeItinerary !== lastDetailItinerary) {
        stationReversed = defaultStationReversed(legs[0] && legs[0].route);
        lastDetailItinerary = activeItinerary;
        lastDetailRoute = activeRoute;
      }
    } else if (activeRoute !== lastDetailRoute || activeItinerary !== lastDetailItinerary) {
      stationReversed = false;
      lastDetailRoute = activeRoute;
      lastDetailItinerary = activeItinerary;
    }
    detailDirection.setAttribute('aria-pressed', stationReversed ? 'true' : 'false');
    detailDirection.title = stationReversed ? 'Show origin-to-destination order' : 'Reverse station direction';

    let entries = [];
    if (itineraryMode) {
      for (const leg of legs) {
        const arr = maxRouteStops(leg.route);
        if (!arr.length) continue;
        const lo = Math.min(leg.fromIndex, leg.toIndex);
        const hi = Math.max(leg.fromIndex, leg.toIndex);
        let slice = arr.slice(lo, hi + 1);
        if (leg.fromIndex > leg.toIndex) slice = slice.reverse();
        const legColor = routeByCode.get(leg.route)?.color || '#320090';
        slice.forEach((s, si) => {
          const prev = entries[entries.length - 1];
          if (si === 0 && prev && normKey(prev.s.name) === normKey(s.name)) {
            if (!prev.transferTo.includes(leg.route)) prev.transferTo.push(leg.route);
            return;
          }
          entries.push({ s, idx: lo + si, routeCode: leg.route, routeColor: legColor, transferTo: [] });
        });
      }
    } else {
      const stops = maxRouteStops(activeRoute);
      entries = stops.map((s, idx) => ({ s, idx, routeCode: activeRoute, routeColor: r.color, transferTo: [] }));
    }
    let orderedEntries = entries;
    if (stationReversed) orderedEntries = entries.slice().reverse();
    detailStops.textContent = '';
    orderedEntries.forEach((entry, i) => {
      const s = entry.s;
      const key = stopKey(s);
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.dataset.key = key;
      li.style.setProperty('--stop-color', entry.routeColor);
      li.classList.toggle('highlighted', key === highlightedStopKey);
      li.title = `Highlight ${s.name} on the map`;

      const rail = document.createElement('span');
      rail.className = 'stop-rail';
      const dot = document.createElement('span');
      dot.className = 'stop-dot';
      rail.appendChild(dot);

      const body = document.createElement('span');
      body.className = 'stop-body';
      const txt = document.createElement('span');
      txt.className = 'stop-text';
      txt.textContent = s.name;
      if (i === 0) {
        const tag = document.createElement('span');
        tag.className = 'stop-tag';
        tag.textContent = 'Origin';
        txt.appendChild(tag);
      }
      if (i === orderedEntries.length - 1) {
        const tag = document.createElement('span');
        tag.className = 'stop-tag';
        tag.textContent = 'Destination';
        txt.appendChild(tag);
      }
      body.appendChild(txt);

      const makeBadge = (rr) => {
        const isRail = rr.mode === 'rail';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'transfer-badge';
        b.style.background = rr.color;
        b.style.color = contrastText(rr.color);
        const icon = document.createElement('span');
        icon.className = 'transfer-mode-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = isRail ? TRAIN_ICON_SVG : BUS_ICON_SVG;
        const codeSpan = document.createElement('span');
        codeSpan.className = 'transfer-code';
        codeSpan.textContent = routeBadgeText(rr);
        const modeSpan = document.createElement('span');
        modeSpan.className = 'transfer-mode-note';
        modeSpan.textContent = `(${routeModeLabel(rr)})`;
        b.append(icon, codeSpan, modeSpan);
        b.title = `${isRail ? 'Train' : 'Bus'} · ${routeBadgeText(rr)} — ${rr.name}. Open zoomed map at ${s.name}`;
        b.addEventListener('click', ev => {
          ev.stopPropagation();
          handleTransferRouteClick(rr.code, s.name);
        });
        return b;
      };

      if (itineraryMode) {
        if (entry.transferTo.length) {
          const trow = document.createElement('span');
          trow.className = 'transfer-row transfer-here-row';
          const pill = document.createElement('span');
          pill.className = 'transfer-here-pill';
          pill.textContent = 'TRANSFER HERE';
          trow.appendChild(pill);
          for (const code of entry.transferTo) {
            const rr = routeByCode.get(code);
            if (rr) trow.appendChild(makeBadge(rr));
          }
          body.appendChild(trow);
        }
      } else {
        const other = [];
        const idx = stopRoutesIndex.get(normKey(s.name));
        if (idx) {
          for (const rr of allRoutes) {
            if (rr.code !== activeRoute && idx.has(rr.code)) other.push(rr);
          }
        }
        if (other.length) {
          const trow = document.createElement('span');
          trow.className = 'transfer-row available';
          const lbl = document.createElement('span');
          lbl.className = 'transfer-avail-text';
          lbl.textContent = 'Available route to transfer:';
          trow.appendChild(lbl);
          for (const rr of other) trow.appendChild(makeBadge(rr));
          body.appendChild(trow);
        }
      }

      li.append(rail, body);
      const go = () => handleDetailStopClick(key);
      li.addEventListener('click', go);
      li.addEventListener('keydown', ev => {
        if (ev.target !== li) return;
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
      });
      detailStops.appendChild(li);
    });
    detailStopCount.textContent = orderedEntries.length ? `${orderedEntries.length} stops` : '';
    if (detailOpen && highlightedStopKey) {
      requestAnimationFrame(() => {
        const li = detailStops.querySelector(`li[data-key="${cssEscape(highlightedStopKey)}"]`);
        if (li) li.scrollIntoView({ block: 'nearest' });
      });
    }
    if (changed) scheduleAutoView(90);
  }

  function handleDetailStopClick(key) {
    highlightedStopKey = highlightedStopKey === key ? null : key;
    if (highlightedStopKey && !detailOpen) {
      detailOpen = true;
      renderDetail();
    }
    updateStopHighlightUI(false);
    if (selectedRoutes.size) focusSelectedRoutes(true);
  }

  detailToggle.addEventListener('click', () => {
    if (!activeRoute) return;
    detailOpen = !detailOpen;
    if (!detailOpen) highlightedStopKey = null;
    renderDetail();
    updateStopHighlightUI(false);
    scheduleAutoView(90);
  });
  detailClose.addEventListener('click', () => {
    detailOpen = false;
    highlightedStopKey = null;
    renderDetail();
    updateStopHighlightUI(false);
    scheduleAutoView(90);
  });

  // ── planner graph + searchable grouped comboboxes ─────────────────
  const stopByKey = new Map();
  for (const r of allRoutes) {
    for (const s of maxRouteStops(r.code)) {
      const k = normKey(s.name);
      if (!k) continue;
      if (!stopByKey.has(k)) stopByKey.set(k, s.name);
    }
  }
  const routeKeysByCode = new Map();
  const routeFullIndexByCode = new Map();
  const stopRoutesIndex = new Map();
  function plannerStopsForRoute(code) {
    const r = routeByCode.get(code);
    if (!r) return [];
    const list = maxRouteStops(code);
    if (r.mode === 'rail' && !showPlannedRail) return list.filter(s => !s.future);
    return list;
  }
  function plannerRouteAllowed(code) {
    const r = routeByCode.get(code);
    if (!r) return false;
    if (r.mode === 'rail') return plannerIncludeTrains && railServiceAllowed(code);
    return showBusRoutes;
  }
  function rebuildPlannerGraph() {
    routeKeysByCode.clear();
    routeFullIndexByCode.clear();
    stopRoutesIndex.clear();
    for (const r of allRoutes) {
      const fullList = maxRouteStops(r.code);
      const fullIndex = new Map();
      fullList.forEach((s, idx) => {
        const k = normKey(s.name);
        if (k && !fullIndex.has(k)) fullIndex.set(k, idx);
      });
      routeFullIndexByCode.set(r.code, fullIndex);
      const list = plannerStopsForRoute(r.code);
      const keys = [];
      for (const s of list) {
        const k = normKey(s.name);
        if (!k) continue;
        if (!keys.includes(k)) keys.push(k);
        if (!stopRoutesIndex.has(k)) stopRoutesIndex.set(k, new Set());
        stopRoutesIndex.get(k).add(r.code);
      }
      routeKeysByCode.set(r.code, keys);
    }
  }
  rebuildPlannerGraph();

  const stopNamesSorted = Array.from(new Set(Array.from(stopByKey.values()))).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  function plannerGroups() {
    const groups = [];
    for (const r of allRoutes) {
      if (!plannerRouteAllowed(r.code)) continue;
      const stops = plannerStopsForRoute(r.code);
      const seen = new Set();
      const names = [];
      for (const s of stops) {
        const k = normKey(s.name);
        if (!k || seen.has(k)) continue;
        seen.add(k);
        names.push(stopByKey.get(k) || s.name);
      }
      if (names.length) groups.push({ code: r.code, name: r.name, color: r.color, mode: r.mode || 'bus', stops: names });
    }
    return groups;
  }

  function legInfo(route, fromKey, toKey) {
    const arr = routeKeysByCode.get(route);
    if (!arr) return null;
    const i = arr.indexOf(fromKey), j = arr.indexOf(toKey);
    if (i < 0 || j < 0 || i === j) return null;
    // Planner keys may omit future rail stops, so translate planner-array
    // indices back to indices in the full route stop list used for rendering.
    const fullIndex = routeFullIndexByCode.get(route);
    const fromIndex = fullIndex && fullIndex.has(fromKey) ? fullIndex.get(fromKey) : i;
    const toIndex = fullIndex && fullIndex.has(toKey) ? fullIndex.get(toKey) : j;
    return { route, fromKey, toKey, stops: Math.abs(j - i), fromIndex, toIndex };
  }

  function computeItineraries(fromKey, toKey) {
    const candidates = [];
    const seen = new Set();
    const add = legs => {
      const sig = legs.map(l => `${l.route}:${l.fromKey}>${l.toKey}`).join('|');
      if (seen.has(sig)) return;
      seen.add(sig);
      const totalStops = legs.reduce((a, l) => a + l.stops, 0);
      candidates.push({ legs, totalStops });
    };
    const allowedRoute = plannerRouteAllowed;
    const routesFrom = Array.from(stopRoutesIndex.get(fromKey) || []).filter(allowedRoute);
    for (const r of routesFrom) {
      const leg = legInfo(r, fromKey, toKey);
      if (leg) add([leg]);
    }
    for (const r1 of routesFrom) {
      const keys1 = routeKeysByCode.get(r1) || [];
      for (const s of keys1) {
        if (s === fromKey || s === toKey) continue;
        const r2s = stopRoutesIndex.get(s);
        if (!r2s) continue;
        for (const r2 of r2s) {
          if (r2 === r1 || !routeKeysByCode.has(r2) || !allowedRoute(r2)) continue;
          const leg2 = legInfo(r2, s, toKey);
          if (!leg2) continue;
          const leg1 = legInfo(r1, fromKey, s);
          if (!leg1) continue;
          add([leg1, leg2]);
        }
      }
    }
    const seqBefore = new Set(candidates.map(c => c.legs.map(l => l.route).join('>')));
    if (seqBefore.size < 4) {
      let count = 0;
      outer:
      for (const r1 of routesFrom) {
        const keys1 = routeKeysByCode.get(r1) || [];
        for (const s1 of keys1) {
          if (s1 === fromKey || s1 === toKey) continue;
          const r2s = stopRoutesIndex.get(s1);
          if (!r2s) continue;
          for (const r2 of r2s) {
            if (r2 === r1 || !allowedRoute(r2)) continue;
            const keys2 = routeKeysByCode.get(r2) || [];
            for (const s2 of keys2) {
              if (s2 === s1 || s2 === fromKey || s2 === toKey) continue;
              const r3s = stopRoutesIndex.get(s2);
              if (!r3s) continue;
              for (const r3 of r3s) {
                if (r3 === r2 || r3 === r1 || !allowedRoute(r3)) continue;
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
    const seenSeq = new Set();
    for (const c of candidates) {
      const seq = c.legs.map(l => l.route).join('>');
      if (seenSeq.has(seq)) continue;
      // Drop itineraries that are strictly worse than a simpler kept option:
      // more rides while visiting at least as many stops (e.g. splitting a direct
      // route into two buses at an intermediate stop, or a long detour).
      // Never let a bus-only option prune a rail-using option: users expect to
      // see train suggestions whenever the enabled rail network can serve the trip.
      const cHasRail = itineraryHasRail(c);
      const dominated = uniqueRoutes.some(u =>
        !(cHasRail && !itineraryHasRail(u)) &&
        u.legs.length < c.legs.length && u.totalStops <= c.totalStops
      );
      if (dominated) continue;
      seenSeq.add(seq);
      uniqueRoutes.push(c);
    }
    return uniqueRoutes;
  }

  function resetTripState() {
    tripFrom = '';
    tripTo = '';
    tripActiveField = null;
    tripMapPickField = null;
    tripItineraries = [];
    activeTripBest = null;
    activeItinerary = null;
    fromInput.value = '';
    toInput.value = '';
    fromClear.hidden = true;
    toClear.hidden = true;
    closeComboMenu('from');
    closeComboMenu('to');
    plannerResult.hidden = true;
    plannerResult.textContent = '';
  }

  const combos = {
    from: { input: fromInput, menu: fromMenu, clear: fromClear },
    to: { input: toInput, menu: toMenu, clear: toClear },
  };
  const comboExpanded = { from: new Set(), to: new Set() };

  function openComboMenu(which, query) {
    const cfg = combos[which];
    closeComboMenu(which === 'from' ? 'to' : 'from');
    cfg.menu.hidden = false;
    cfg.input.setAttribute('aria-expanded', 'true');
    renderComboMenu(which, query);
  }
  function closeComboMenu(which) {
    const cfg = combos[which];
    if (!cfg) return;
    cfg.menu.hidden = true;
    cfg.input.setAttribute('aria-expanded', 'false');
  }
  function closeAllComboMenus() { closeComboMenu('from'); closeComboMenu('to'); }

  function syncMapPickUI() {
    const picking = !!tripMapPickField;
    if (mapPickBanner) {
      mapPickBanner.hidden = !picking;
      if (picking && mapPickBannerText) {
        mapPickBannerText.textContent = calloutItems.length
          ? `Click a station label on the map to set ${tripMapPickField === 'from' ? 'From' : 'To'}`
          : 'Highlight a route first to show station labels on the map';
      }
    }
    viewport.classList.toggle('picking-stop', picking);
    calloutLayer.classList.toggle('picking', picking);
    for (const w of ['from', 'to']) {
      const cfg = combos[w];
      const field = cfg && cfg.input.closest('.planner-field');
      if (field) field.classList.toggle('picking', picking && tripMapPickField === w);
    }
  }

  function startMapPick(which) {
    tripMapPickField = which;
    tripActiveField = which;
    closeAllComboMenus();
    const cfg = combos[which];
    if (cfg && cfg.input) cfg.input.blur();
    if (window.matchMedia('(max-width: 880px)').matches) closeSidebar();
    updateUI();
  }

  function cancelMapPick() {
    if (!tripMapPickField) return;
    tripMapPickField = null;
    updateUI();
  }

  mapPickCancel.addEventListener('click', ev => {
    ev.stopPropagation();
    cancelMapPick();
  });

  function appendMapPickButton(menu, which) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'combo-map-pick';
    b.setAttribute('role', 'option');
    b.setAttribute('aria-label', `Select ${which === 'from' ? 'From' : 'To'} from the map`);
    b.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.3" fill="currentColor"/></svg><span class="cmp-label">Select from the map</span><span class="cmp-field">${which === 'from' ? 'From' : 'To'}</span>`;
    b.addEventListener('click', ev => {
      ev.stopPropagation();
      startMapPick(which);
    });
    menu.appendChild(b);
  }

  function renderComboMenu(which, query) {
    const cfg = combos[which];
    const menu = cfg.menu;
    menu.textContent = '';
    const q = normSearch(query || '').trim();
    const tokens = q ? q.split(/\s+/) : [];
    appendMapPickButton(menu, which);
    if (!tokens.length) {
      // grouped by route, collapsible accordion sections (collapsed by default)
      const expandedSet = comboExpanded[which];
      for (const g of plannerGroups()) {
        const expanded = expandedSet.has(g.code);
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'combo-group-toggle';
        toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        const left = document.createElement('span');
        left.className = 'cgt-left';
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.background = g.color;
        const txt = document.createElement('span');
        const gRoute = routeByCode.get(g.code);
        txt.textContent = g.mode === 'rail' ? `${routeBadgeText(gRoute)} · ${g.name}` : `Route ${g.code} · ${g.name}`;
        left.append(dot, txt);
        const right = document.createElement('span');
        right.className = 'cgt-right';
        const count = document.createElement('span');
        count.className = 'cgt-count';
        count.textContent = g.stops.length;
        const chevron = document.createElement('span');
        chevron.className = 'cgt-chevron';
        chevron.textContent = '›';
        right.append(count, chevron);
        toggle.append(left, right);

        const children = document.createElement('div');
        children.className = 'combo-group-children';
        children.hidden = !expanded;
        for (const nm of g.stops) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'combo-option';
          b.setAttribute('role', 'option');
          b.dataset.name = nm;
          const span = document.createElement('span');
          span.textContent = nm;
          b.appendChild(span);
          b.addEventListener('click', () => selectTripStop(which, nm));
          children.appendChild(b);
        }
        toggle.addEventListener('click', ev => {
          ev.stopPropagation();
          const now = expandedSet.has(g.code);
          if (now) expandedSet.delete(g.code); else expandedSet.add(g.code);
          children.hidden = now;
          toggle.setAttribute('aria-expanded', now ? 'false' : 'true');
          toggle.classList.toggle('open', !now);
        });
        toggle.classList.toggle('open', expanded);
        menu.append(toggle, children);
      }
      return;
    }
    // search mode: flat unique stops (name match or route match)
    const allowedKeys = new Set();
    for (const [code, keys] of routeKeysByCode) {
      if (!plannerRouteAllowed(code)) continue;
      for (const k of keys) allowedKeys.add(k);
    }
    const matchedRoutes = new Set(allRoutes.filter(r => plannerRouteAllowed(r.code) && tokens.every(t => normSearch(`${r.code} ${r.badge || ''} ${r.name} ${r.via || ''}`).includes(t))).map(r => r.code));
    const direct = [], viaRoute = [];
    for (const nm of stopNamesSorted) {
      const k = normKey(nm);
      if (!allowedKeys.has(k)) continue;
      if (tokens.every(t => normSearch(nm).includes(t))) { direct.push(nm); continue; }
      const idx = stopRoutesIndex.get(k);
      if (!idx) continue;
      for (const c of idx) { if (matchedRoutes.has(c)) { viaRoute.push(nm); break; } }
    }
    const matches = direct.concat(viaRoute);
    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'combo-empty';
      empty.textContent = 'No matching places or routes';
      menu.appendChild(empty);
      return;
    }
    for (const nm of matches.slice(0, 140)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'combo-option';
      b.setAttribute('role', 'option');
      b.dataset.name = nm;
      const label = document.createElement('span');
      label.textContent = nm;
      b.append(label);
      b.addEventListener('click', () => selectTripStop(which, nm));
      menu.appendChild(b);
    }
  }

  function syncClearButton(which) {
    const cfg = combos[which];
    cfg.clear.hidden = !cfg.input.value;
  }

  function setTripField(which, name) {
    if (which === 'from') { tripFrom = name; fromInput.value = name; }
    else { tripTo = name; toInput.value = name; }
    syncClearButton(which);
  }

  function clearTripField(which) {
    if (which === 'from') { tripFrom = ''; fromInput.value = ''; fromClear.hidden = true; }
    else { tripTo = ''; toInput.value = ''; toClear.hidden = true; }
  }

  function afterTripFieldChange(hadResult) {
    if (tripFrom && tripTo) {
      renderPlannerResult();
      return;
    }
    plannerResult.hidden = true;
    plannerResult.textContent = '';
    tripItineraries = [];
    activeTripBest = null;
    activeItinerary = null;
    highlightedStopKey = null;
    updateUI();
  }

  // clicking a station name on the map fills From/To (or clears it when clicked again)
  function pickStopForTrip(name) {
    const key = normKey(name);
    const explicitPick = tripMapPickField;
    tripMapPickField = null;
    const fk = normKey(tripFrom), tk = normKey(tripTo);
    const hadResult = !plannerResult.hidden;

    if (explicitPick) {
      const current = explicitPick === 'from' ? tripFrom : tripTo;
      if (current && normKey(current) === key) {
        clearTripField(explicitPick);
        tripActiveField = explicitPick;
      } else {
        const other = explicitPick === 'from' ? 'to' : 'from';
        const otherVal = other === 'from' ? tripFrom : tripTo;
        if (otherVal && normKey(otherVal) === key) {
          // keep From/To distinct: clicking the stop currently in the other field swaps them
          if (explicitPick === 'from') {
            const oldFrom = tripFrom;
            setTripField('from', name);
            if (oldFrom) setTripField('to', oldFrom); else clearTripField('to');
          } else {
            const oldTo = tripTo;
            setTripField('to', name);
            if (oldTo) setTripField('from', oldTo); else clearTripField('from');
          }
        } else {
          setTripField(explicitPick, name);
        }
        tripActiveField = explicitPick === 'from' ? 'to' : 'from';
      }
      closeAllComboMenus();
      highlightedStopKey = null;
      afterTripFieldChange(hadResult);
      return explicitPick;
    }

    if ((fk && fk === key) || (tk && tk === key)) {
      if (fk === key && tk === key) {
        clearTripField('from'); clearTripField('to'); tripActiveField = 'from';
      } else if (tripActiveField === 'to' && tk === key) {
        clearTripField('to'); tripActiveField = 'to';
      } else if (tripActiveField === 'from' && fk === key) {
        clearTripField('from'); tripActiveField = 'from';
      } else if (fk === key) {
        clearTripField('from'); tripActiveField = 'from';
      } else {
        clearTripField('to'); tripActiveField = 'to';
      }
      closeAllComboMenus();
      highlightedStopKey = null;
      afterTripFieldChange(hadResult);
      return 'cleared';
    }
    let which;
    if (tripActiveField && (tripActiveField === 'from' ? !tripFrom : !tripTo)) which = tripActiveField;
    else if (!tripFrom && !tripTo) which = tripActiveField || 'from';
    else if (tripFrom && !tripTo) which = tripActiveField === 'from' ? 'from' : 'to';
    else if (!tripFrom && tripTo) which = tripActiveField === 'to' ? 'to' : 'from';
    else which = tripActiveField || 'to';
    setTripField(which, name);
    tripActiveField = which === 'from' ? 'to' : 'from';
    closeAllComboMenus();
    highlightedStopKey = null;
    afterTripFieldChange(hadResult);
    return which;
  }

  function selectTripStop(which, name) {
    tripMapPickField = null;
    setTripField(which, name);
    tripActiveField = which === 'from' ? 'to' : 'from';
    closeComboMenu(which);
    if (tripFrom && tripTo) renderPlannerResult();
    else {
      plannerResult.hidden = true;
      plannerResult.textContent = '';
      updateUI();
    }
  }

  function setupCombo(which) {
    const cfg = combos[which];
    const { input, menu, clear } = cfg;
    input.addEventListener('focus', () => {
      if (tripMapPickField) cancelMapPick();
      tripActiveField = which;
      openComboMenu(which, input.value === (which === 'from' ? tripFrom : tripTo) ? '' : input.value);
    });
    input.addEventListener('click', ev => {
      ev.stopPropagation();
      tripActiveField = which;
      if (menu.hidden) openComboMenu(which, input.value === (which === 'from' ? tripFrom : tripTo) ? '' : input.value);
    });
    input.addEventListener('input', () => {
      tripActiveField = which;
      const selectedName = which === 'from' ? tripFrom : tripTo;
      if (input.value !== selectedName) {
        const hadResult = !plannerResult.hidden;
        if (which === 'from') tripFrom = ''; else tripTo = '';
        if (!tripFrom || !tripTo) {
          plannerResult.hidden = true;
          plannerResult.textContent = '';
          tripItineraries = [];
          activeTripBest = null;
          activeItinerary = null;
          highlightedStopKey = null;
        }
        updateUI();
      }
      syncClearButton(which);
      openComboMenu(which, input.value);
    });
    const visibleOptions = () => $$('.combo-option', menu).filter(el => el.offsetParent !== null);
    input.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (menu.hidden) openComboMenu(which, input.value);
        const first = visibleOptions()[0];
        if (first) first.focus();
      } else if (ev.key === 'Enter') {
        const first = visibleOptions()[0];
        if (first) {
          ev.preventDefault();
          first.click();
        } else {
          const exact = stopNamesSorted.find(nm => {
            if (normSearch(nm) !== normSearch(input.value).trim()) return false;
            const idx = stopRoutesIndex.get(normKey(nm));
            return !!(idx && Array.from(idx).some(plannerRouteAllowed));
          });
          if (exact) { ev.preventDefault(); selectTripStop(which, exact); }
        }
      } else if (ev.key === 'Escape') {
        closeComboMenu(which);
        input.blur();
      }
    });
    menu.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { closeComboMenu(which); input.focus(); return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        const opts = visibleOptions();
        const idx = opts.indexOf(document.activeElement);
        if (!opts.length) return;
        ev.preventDefault();
        const next = ev.key === 'ArrowDown' ? Math.min(opts.length - 1, idx + 1) : Math.max(0, idx - 1);
        opts[next].focus();
      }
    });
    const searchBtn = cfg.input.parentElement.querySelector('.combo-search-btn');
    searchBtn.addEventListener('click', () => {
      tripActiveField = which;
      input.focus();
      openComboMenu(which, input.value === (which === 'from' ? tripFrom : tripTo) ? '' : input.value);
    });
    clear.addEventListener('click', () => {
      const hadResult = !plannerResult.hidden;
      tripMapPickField = null;
      tripActiveField = which;
      if (which === 'from') tripFrom = ''; else tripTo = '';
      input.value = '';
      clear.hidden = true;
      if (!tripFrom || !tripTo) {
        plannerResult.hidden = true;
        plannerResult.textContent = '';
        activeTripBest = null;
        tripItineraries = [];
        activeItinerary = null;
        highlightedStopKey = null;
      }
      updateUI();
      openComboMenu(which, '');
      input.focus();
    });
  }
  setupCombo('from');
  setupCombo('to');
  document.addEventListener('click', ev => {
    if (!ev.target.closest || !ev.target.closest('.combo')) closeAllComboMenus();
  });
  [fromInput, toInput].forEach(inp => inp.addEventListener('blur', () => {
    setTimeout(() => {
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.combo')) return;
    }, 0);
  }));

  // ── itinerary rendering ───────────────────────────────────────────
  function itineraryNode(it, interactive, isBest) {
    const wrap = document.createElement(interactive ? 'button' : 'div');
    if (interactive) wrap.type = 'button';
    wrap.className = interactive ? ('plan-optional-item' + (isBest ? ' plan-best-item' : '')) : '';
    const line = document.createElement('div');
    line.className = 'plan-itinerary';
    it.legs.forEach((leg, i) => {
      if (i > 0) {
        const transfer = document.createElement('span');
        transfer.className = 'plan-transfer';
        const via = document.createElement('span');
        via.className = 'via';
        via.textContent = `via ${stopByKey.get(leg.fromKey) || leg.fromKey}`;
        const arrow = document.createElement('span');
        arrow.className = 'plan-arrow';
        arrow.textContent = 'to';
        transfer.append(via, arrow);
        line.appendChild(transfer);
      }
      line.appendChild(editRouteChip(leg.route));
    });
    const meta = document.createElement('div');
    meta.className = 'plan-stops-meta';
    meta.textContent = `${it.legs.length === 1 ? 'Direct' : it.legs.length + ' rides'} · ${it.totalStops} stops${interactive ? ' · click to highlight' : ''}`;
    wrap.append(line, meta);
    if (interactive) {
      wrap.addEventListener('click', () => {
        applyItinerary(it);
        plannerResult.querySelectorAll('.plan-optional-item').forEach(el => el.classList.remove('active'));
        wrap.classList.add('active');
      });
    }
    return wrap;
  }

  const BUS_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M5 4.5C5 3.4 5.9 2.5 7 2.5h10c1.1 0 2 .9 2 2V16c0 .8-.5 1.5-1.2 1.8V19a1 1 0 0 1-2 0v-1H8.2v1a1 1 0 0 1-2 0v-1.2C5.5 17.5 5 16.8 5 16V4.5Zm2 .5v4h10V5H7Zm1.3 7.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm7.4 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z"/></svg>';
  const TRAIN_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M7 2.5h10A2.5 2.5 0 0 1 19.5 5v10.5a2.8 2.8 0 0 1-2.1 2.7l1.4 2.1a.8.8 0 0 1-1.3.9l-1.8-2.7H8.3l-1.8 2.7a.8.8 0 0 1-1.3-.9l1.4-2.1a2.8 2.8 0 0 1-2.1-2.7V5A2.5 2.5 0 0 1 7 2.5Zm-.5 3v5h11v-5h-11Zm0 7v3c0 .6.4 1 1 1h9c.6 0 1-.4 1-1v-3h-11Zm2.2 1.3a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm6.6 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"/></svg>';

  function editRouteChip(code) {
    const r = routeByCode.get(code);
    const span = document.createElement('span');
    span.className = 'plan-chip';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = r ? r.color : '#888';
    const txt = document.createElement('span');
    txt.className = 'plan-leg-code';
    txt.textContent = routeBadgeText(r) || code;
    const mode = document.createElement('span');
    mode.className = 'plan-leg-mode';
    mode.textContent = `(${routeModeLabel(r)})`;
    if (r) span.title = `${r.mode === 'rail' ? 'Train' : 'Bus'} · ${routeBadgeText(r)} — ${r.name}`;
    span.append(dot, txt, mode);
    return span;
  }

  function applyItinerary(it) {
    if (!it) return;
    const newLegs = new Set(it.legs.map(l => l.route));
    if (activeItinerary) {
      const oldLegs = new Set((activeItinerary.legs || []).map(l => l.route));
      for (const r of oldLegs) {
        if (!newLegs.has(r)) selectedRoutes.delete(r);
      }
    }
    selectedSymbols.clear();
    for (const code of Array.from(selectedRoutes)) {
      const rr = routeByCode.get(code);
      if (rr && rr.mode === 'rail' && !newLegs.has(code)) selectedRoutes.delete(code);
    }
    for (const r of newLegs) selectedRoutes.add(r);
    activeRoute = it.legs[0].route;
    activeItinerary = it;
    detailOpen = true;
    highlightedStopKey = null;
    updateUI();
    scheduleAutoView(140);
  }

  function renderPlannerResult() {
    if (!tripFrom || !tripTo) {
      plannerResult.hidden = true;
      plannerResult.textContent = '';
      return;
    }
    const fromKey = normKey(tripFrom), toKey = normKey(tripTo);
    plannerResult.hidden = false;
    plannerResult.textContent = '';
    if (fromKey === toKey) {
      tripItineraries = [];
      activeTripBest = null;
      activeItinerary = null;
      selectedRoutes.clear();
      activeRoute = null;
      detailOpen = false;
      highlightedStopKey = null;
      updateUI();
      plannerResult.innerHTML = '<div class="plan-empty plan-error">Choose two different places.</div>';
      return;
    }
    const all = computeItineraries(fromKey, toKey);
    if (!all.length) {
      tripItineraries = [];
      activeTripBest = null;
      activeItinerary = null;
      selectedRoutes.clear();
      activeRoute = null;
      detailOpen = false;
      highlightedStopKey = null;
      updateUI();
      plannerResult.innerHTML = `<div class="plan-empty plan-error">No bus route found between <strong>${escapeHtml(tripFrom)}</strong> and <strong>${escapeHtml(tripTo)}</strong> using the mapped stops.</div>`;
      return;
    }
    const chosen = all.slice(0, 6);
    // Guarantee at least one train option is visible whenever one exists for
    // these stops (even if several shorter bus options fill the list).
    if (!chosen.some(itineraryHasRail)) {
      const railOption = all.find(itineraryHasRail);
      if (railOption) {
        if (chosen.length >= 6) chosen[chosen.length - 1] = railOption;
        else chosen.push(railOption);
      }
    }
    tripItineraries = chosen;
    activeTripBest = tripItineraries[0];

    const bestLabel = document.createElement('div');
    bestLabel.className = 'plan-best-label';
    bestLabel.textContent = 'Best route' + (activeTripBest.legs.length === 1 ? ' · direct' : ` · ${activeTripBest.legs.length} rides`);
    plannerResult.appendChild(bestLabel);
    const bestNode = itineraryNode(activeTripBest, true, true);
    bestNode.classList.add('active');
    bestNode.title = 'Highlight this route option on the map';
    plannerResult.appendChild(bestNode);

    const optLabel = document.createElement('div');
    optLabel.className = 'plan-best-label optional';
    optLabel.textContent = 'Optional routes';
    plannerResult.appendChild(optLabel);
    if (tripItineraries.length > 1) {
      for (const it of tripItineraries.slice(1, 6)) {
        const node = itineraryNode(it, true, false);
        node.title = 'Highlight this route option on the map';
        plannerResult.appendChild(node);
      }
    } else {
      const none = document.createElement('div');
      none.className = 'plan-empty';
      none.textContent = 'No alternative routes found for these stops.';
      plannerResult.appendChild(none);
    }
    applyItinerary(activeTripBest);
  }

  planSwap.addEventListener('click', () => {
    tripMapPickField = null;
    const a = tripFrom, b = tripTo;
    tripFrom = b; tripTo = a;
    fromInput.value = b || '';
    toInput.value = a || '';
    syncClearButton('from'); syncClearButton('to');
    closeAllComboMenus();
    if (tripFrom && tripTo) renderPlannerResult();
    else { plannerResult.hidden = true; plannerResult.textContent = ''; updateUI(); }
  });
  planReset.addEventListener('click', () => {
    resetAll({ clearSearch: false });
    searchClear.hidden = !searchInput.value;
  });

  function setPlannerMode(includeTrains) {
    plannerIncludeTrains = !!includeTrains;
    modeRailBtn.classList.toggle('active', plannerIncludeTrains);
    modeBusBtn.classList.toggle('active', !plannerIncludeTrains);
    modeRailBtn.setAttribute('aria-pressed', plannerIncludeTrains ? 'true' : 'false');
    modeBusBtn.setAttribute('aria-pressed', plannerIncludeTrains ? 'false' : 'true');
    rebuildPlannerGraph();
    if (tripFrom && tripTo) renderPlannerResult();
  }
  modeBusBtn.addEventListener('click', () => setPlannerMode(false));
  modeRailBtn.addEventListener('click', () => setPlannerMode(true));

  // ── display controls: always-visible bar next to the sidebar gear ──
  function syncNightModeUI() {
    document.body.classList.toggle('night-mode', nightMode);
    if (quickNight) {
      quickNight.classList.toggle('active', nightMode);
      quickNight.setAttribute('aria-pressed', nightMode ? 'true' : 'false');
    }
  }
  function pruneHiddenSelections() {
    for (const code of Array.from(selectedRoutes)) {
      const r = routeByCode.get(code);
      if (!r) continue;
      const allowed = r.mode === 'rail' ? railServiceAllowed(code) : showBusRoutes;
      if (!allowed) selectedRoutes.delete(code);
    }
    if (activeRoute && !selectedRoutes.has(activeRoute)) {
      activeRoute = lastSelectedRoute();
      highlightedStopKey = null;
      if (!activeRoute) detailOpen = false;
    }
  }
  function applySettings() {
    syncNightModeUI();
    if (settingRailOperational) settingRailOperational.disabled = !showTrains;
    if (settingRailPlanned) settingRailPlanned.disabled = !showTrains;
    if (settingRailOperational) settingRailOperational.closest('.quick-opt')?.classList.toggle('disabled', !showTrains);
    if (settingRailPlanned) settingRailPlanned.closest('.quick-opt')?.classList.toggle('disabled', !showTrains);
    if (railSection) railSection.hidden = !showTrains;
    rebuildPlannerGraph();
    pruneHiddenSelections();
    applySearchFilter();
    updateUI();
    if (tripFrom && tripTo) renderPlannerResult();
  }
  if (quickNight) {
    quickNight.addEventListener('click', ev => {
      ev.stopPropagation();
      nightMode = !nightMode;
      syncNightModeUI();
    });
  }
  if (settingTrains) settingTrains.addEventListener('change', () => {
    showTrains = settingTrains.checked;
    applySettings();
  });
  if (settingRailOperational) settingRailOperational.addEventListener('change', () => {
    showOperationalRail = settingRailOperational.checked;
    applySettings();
  });
  if (settingRailPlanned) settingRailPlanned.addEventListener('change', () => {
    showPlannedRail = settingRailPlanned.checked;
    applySettings();
  });

  // ── rail map reference modal ─────────────────────────────────────
  function setRailMapZoom(z) {
    railMapZoom = Math.max(1, Math.min(4, z));
    railMapImg.style.width = (railMapZoom * 100) + '%';
    railMapZoomLabel.textContent = Math.round(railMapZoom * 100) + '%';
  }
  function openRailMapModal() {
    if (!railMapModal) return;
    railMapModal.hidden = false;
    setRailMapZoom(1);
    requestAnimationFrame(() => {
      if (railMapStage) { railMapStage.scrollTop = 0; railMapStage.scrollLeft = 0; }
      if (railMapClose) railMapClose.focus({ preventScroll: true });
    });
  }
  function closeRailMapModal() {
    if (!railMapModal || railMapModal.hidden) return;
    railMapModal.hidden = true;
  }
  if (railMapOpenBtn) railMapOpenBtn.addEventListener('click', openRailMapModal);
  if (railMapOpenSidebar) railMapOpenSidebar.addEventListener('click', openRailMapModal);
  if (railMapClose) railMapClose.addEventListener('click', closeRailMapModal);
  if (railMapModal) {
    railMapModal.addEventListener('click', ev => {
      if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-rail-close')) closeRailMapModal();
    });
  }
  if (railMapZoomIn) railMapZoomIn.addEventListener('click', () => setRailMapZoom(railMapZoom * 1.5));
  if (railMapZoomOut) railMapZoomOut.addEventListener('click', () => setRailMapZoom(railMapZoom / 1.5));
  if (railMapZoomFit) railMapZoomFit.addEventListener('click', () => setRailMapZoom(1));

  // ── search + quick actions ────────────────────────────────────────
  const routeSearchIndex = allRoutes.map(r => ({ code: r.code, mode: r.mode || 'bus', text: normSearch(`${r.code} ${r.badge || ''} ${r.name} ${r.via || ''}`) }));
  const symbolSearchIndex = SYMBOLS.map(s => {
    const ui = SYMBOL_UI[s.id] || { sub: '' };
    return { id: s.id, text: normSearch(`${s.name} ${ui.sub}`) };
  });
  function applySearchFilter() {
    const q = normSearch(searchInput.value).trim();
    const tokens = q ? q.split(/\s+/) : [];
    visibleRoutes.clear(); visibleRailRoutes.clear(); visibleSymbols.clear();
    for (const item of routeSearchIndex) {
      const settingOk = item.mode === 'rail' ? railServiceAllowed(item.code) : showBusRoutes;
      const ok = settingOk && (tokens.length === 0 || tokens.every(t => item.text.includes(t)));
      const row = item.mode === 'rail' ? railRowByCode.get(item.code) : rowsByCode.get(item.code);
      if (row) row.hidden = !ok;
      if (ok) {
        if (item.mode === 'rail') visibleRailRoutes.add(item.code);
        else visibleRoutes.add(item.code);
      }
    }
    for (const item of symbolSearchIndex) {
      const ok = tokens.length === 0 || tokens.every(t => item.text.includes(t));
      symbolRowsById.get(item.id).hidden = !ok;
      if (ok) visibleSymbols.add(item.id);
    }
    noResults.hidden = !(visibleRoutes.size === 0 && visibleRailRoutes.size === 0 && visibleSymbols.size === 0);
    noResults.textContent = 'No routes, rail lines or symbols match your search.';
    routeCountLabel.textContent = visibleRoutes.size === routes.length ? routes.length : `${visibleRoutes.size}/${routes.length}`;
    railCountLabel.textContent = visibleRailRoutes.size === railRoutes.length ? railRoutes.length : `${visibleRailRoutes.size}/${railRoutes.length}`;
    symbolCountLabel.textContent = visibleSymbols.size === SYMBOLS.length ? SYMBOLS.length : `${visibleSymbols.size}/${SYMBOLS.length}`;
    searchClear.hidden = !searchInput.value;
    updateListVisibility();
    updateQuickActionState();
  }
  let searchRaf = 0;
  searchInput.addEventListener('input', () => {
    searchClear.hidden = !searchInput.value;
    if (searchRaf) cancelAnimationFrame(searchRaf);
    searchRaf = requestAnimationFrame(() => { searchRaf = 0; applySearchFilter(); updateUI(); });
  });
  searchInput.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
      searchInput.blur();
    }
  });
  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    searchInput.focus();
  });

  function updateQuickActionState() {
    let allSelected = true, anyVisible = false, anyVisibleSelected = false;
    for (const code of visibleRoutes) {
      anyVisible = true;
      if (!selectedRoutes.has(code)) allSelected = false;
      else anyVisibleSelected = true;
    }
    for (const code of visibleRailRoutes) {
      anyVisible = true;
      if (!selectedRoutes.has(code)) allSelected = false;
      else anyVisibleSelected = true;
    }
    for (const id of visibleSymbols) {
      anyVisible = true;
      if (!selectedSymbols.has(id)) allSelected = false;
      else anyVisibleSelected = true;
    }
    selectAllBtn.disabled = !anyVisible || allSelected;
    deselectAllBtn.disabled = !anyVisibleSelected;
  }

  selectAllBtn.addEventListener('click', selectVisible);
  deselectAllBtn.addEventListener('click', deselectVisible);
  clearAllBtn.addEventListener('click', () => resetAll({ clearSearch: true }));
  selectedClearBtn.addEventListener('click', () => resetAll({ clearSearch: true }));
  overviewRow.addEventListener('click', () => resetAll({ clearSearch: false }));

  // ── update all UI ─────────────────────────────────────────────────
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
    for (const [code, row] of railRowByCode) {
      const on = selectedRoutes.has(code);
      row.classList.toggle('selected', on);
      row.classList.toggle('active', activeRoute === code);
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      row.classList.toggle('dimmed', q !== '' && !visibleRailRoutes.has(code));
    }
    for (const [id, row] of symbolRowsById) {
      const on = selectedSymbols.has(id);
      row.classList.toggle('selected', on);
      row.setAttribute('aria-checked', on ? 'true' : 'false');
      row.classList.toggle('dimmed', q !== '' && !visibleSymbols.has(id));
    }
    overviewRow.classList.toggle('active', !hasSelection);
    overviewRow.setAttribute('aria-pressed', !hasSelection ? 'true' : 'false');

    const ns = selectedSymbols.size;
    let nrBus = 0, nrRail = 0;
    for (const code of selectedRoutes) {
      const r = routeByCode.get(code);
      if (r && r.mode === 'rail') nrRail++; else nrBus++;
    }
    if (!nrBus && !nrRail && !ns) summaryText.textContent = 'All routes visible';
    else {
      const bits = [];
      if (nrBus) bits.push(nrBus + (nrBus === 1 ? ' route' : ' routes'));
      if (nrRail) bits.push(nrRail + (nrRail === 1 ? ' rail line' : ' rail lines'));
      if (ns) bits.push(ns + (ns === 1 ? ' symbol' : ' symbols'));
      summaryText.textContent = bits.join(' + ') + ' highlighted';
    }
    if (q) summaryHint.textContent = `${visibleRoutes.size}/${routes.length} bus · ${visibleRailRoutes.size}/${railRoutes.length} rail`;
    else summaryHint.textContent = hasSelection ? 'Click to toggle more' : 'Click a route to highlight it';

    // chips
    selectedChips.textContent = '';
    for (const r of allRoutes) {
      if (!selectedRoutes.has(r.code)) continue;
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.style.background = r.color;
      chip.style.color = contrastText(r.color);
      chip.title = `${r.mode === 'rail' ? '' : 'Route '}${routeBadgeText(r)} — ${r.name}`;
      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'chip-main';
      main.title = activeRoute === r.code ? 'Active route in details' : 'Show this route in details';
      const codeSpan = document.createElement('span');
      codeSpan.textContent = routeBadgeText(r);
      const nameSpan = document.createElement('span');
      nameSpan.className = 'chip-name';
      nameSpan.textContent = r.name;
      main.append(codeSpan, nameSpan);
      main.addEventListener('click', () => { activeRoute = r.code; detailOpen = true; highlightedStopKey = null; updateUI(); });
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

    // ensure activeRoute valid
    if (activeRoute && !selectedRoutes.has(activeRoute)) {
      activeRoute = lastSelectedRoute();
      highlightedStopKey = null;
      if (!activeRoute) detailOpen = false;
    }
    if (!activeRoute) {
      detailOpen = false;
      highlightedStopKey = null;
    }

    syncOverlays();
    renderDetail();
    renderCallouts();
    syncMapPickUI();
    updateQuickActionState();
    writeHash();
  }

  // ── route index (hover + click hit testing) ───────────────────────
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

  // ── map hover/click (no dragging, no zooming) ────────────────────
  function isUiTarget(t) {
    return !!(t.closest && t.closest('button, a, input, select, .map-callout, .rail-hit, .selected-bar, .quick-settings, .map-controls, .sidebar-toggle, .detail-panel, .detail-toggle, .planner, .combo-menu'));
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

  let hoverTimer = 0;
  viewport.addEventListener('pointerdown', ev => {
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (isUiTarget(ev.target)) return;
    dragMain = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, tx, ty, moved: false };
    world.style.transition = '';
    try { viewport.setPointerCapture(ev.pointerId); } catch (_) {}
    hideTooltip();
    viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', ev => {
    if (dragMain && ev.pointerId === dragMain.id) {
      const dx = ev.clientX - dragMain.x, dy = ev.clientY - dragMain.y;
      if (!dragMain.moved && Math.hypot(dx, dy) > 5) dragMain.moved = true;
      if (dragMain.moved) {
        tx = dragMain.tx + dx;
        ty = dragMain.ty + dy;
        clampPan();
        applyTransform();
        layoutCallouts();
      }
      return;
    }
    if (ev.pointerType === 'touch') return;
    if (isUiTarget(ev.target)) {
      hideTooltip();
      viewport.classList.remove('route-hover');
      return;
    }
    const now = performance.now();
    if (now - hoverTimer < 40) return;
    hoverTimer = now;
    if (!routeIndex.data || !showBusRoutes) return;
    const w = worldFromClient(ev.clientX, ev.clientY);
    const code = hitRouteWorld(w.x, w.y);
    if (code) {
      viewport.classList.add('route-hover');
      showTooltip(code, ev.clientX, ev.clientY);
    } else {
      viewport.classList.remove('route-hover');
      hideTooltip();
    }
  });
  function endMainPointer(ev) {
    if (!dragMain || dragMain.id !== ev.pointerId) return;
    const moved = dragMain.moved;
    dragMain = null;
    viewport.classList.remove('dragging');
    try { viewport.releasePointerCapture(ev.pointerId); } catch (_) {}
    if (moved) {
      suppressMainClick = true;
      setTimeout(() => { suppressMainClick = false; }, 80);
    }
  }
  viewport.addEventListener('pointerup', endMainPointer);
  viewport.addEventListener('pointercancel', endMainPointer);
  viewport.addEventListener('pointerleave', () => {
    viewport.classList.remove('route-hover');
    hideTooltip();
  });
  viewport.addEventListener('wheel', ev => {
    if (ev.target && ev.target.closest && ev.target.closest('.quick-settings')) return;
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 0.05 : ev.deltaMode === 2 ? 1 : 0.0016;
    const factor = Math.exp(-ev.deltaY * unit);
    zoomAtClient(zoomFactor * factor, ev.clientX, ev.clientY);
    hideTooltip();
  }, { passive: false });
  viewport.addEventListener('click', ev => {
    if (suppressMainClick) { suppressMainClick = false; return; }
    if (isUiTarget(ev.target)) return;
    if (!showBusRoutes) return;
    const w = worldFromClient(ev.clientX, ev.clientY);
    const code = hitRouteWorld(w.x, w.y);
    if (code) {
      handleMapRouteClick(code);
      hideTooltip();
    }
  });

  // zoom controls (zoom around viewport centre)
  zoomInBtn.addEventListener('click', () => zoomBy(1.35));
  zoomOutBtn.addEventListener('click', () => zoomBy(1 / 1.35));
  zoomFitBtn.addEventListener('click', () => { computeFit(); });
  function setAboutOpen(open) {
    if (!aboutModal) return;
    aboutModal.hidden = !open;
    if (open && aboutClose) aboutClose.focus();
  }
  if (aboutOpen) aboutOpen.addEventListener('click', ev => {
    ev.stopPropagation();
    setAboutOpen(true);
  });
  if (aboutClose) aboutClose.addEventListener('click', () => setAboutOpen(false));
  if (aboutModal) aboutModal.addEventListener('click', ev => {
    if (ev.target === aboutModal || (ev.target.hasAttribute && ev.target.hasAttribute('data-about-close'))) setAboutOpen(false);
  });
  popoutClose.addEventListener('click', closePopout);
  popout.addEventListener('click', ev => { if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-popout-close')) closePopout(); });

  // zoomed map popout: drag / wheel / controls
  popoutMap.addEventListener('pointerdown', ev => {
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (ev.target.closest && ev.target.closest('button, .popout-map-controls')) return;
    ev.preventDefault();
    popState.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, tx: popState.tx, ty: popState.ty };
    try { popoutMap.setPointerCapture(ev.pointerId); } catch (_) {}
    popoutMap.classList.add('dragging');
  });
  popoutMap.addEventListener('pointermove', ev => {
    if (!popState.drag || popState.drag.id !== ev.pointerId) return;
    popState.tx = popState.drag.tx + (ev.clientX - popState.drag.x);
    popState.ty = popState.drag.ty + (ev.clientY - popState.drag.y);
    popoutClampPan();
    applyPopoutTransform();
    layoutPopout();
  });
  function endPopoutDrag(ev) {
    if (!popState.drag || popState.drag.id !== ev.pointerId) return;
    popState.drag = null;
    popoutMap.classList.remove('dragging');
    try { popoutMap.releasePointerCapture(ev.pointerId); } catch (_) {}
  }
  popoutMap.addEventListener('pointerup', endPopoutDrag);
  popoutMap.addEventListener('pointercancel', endPopoutDrag);
  popoutMap.addEventListener('wheel', ev => {
    ev.preventDefault();
    const unit = ev.deltaMode === 1 ? 0.05 : ev.deltaMode === 2 ? 1 : 0.0016;
    const factor = Math.exp(-ev.deltaY * unit);
    popoutZoomAt(popState.scale * factor, ev.clientX, ev.clientY);
  }, { passive: false });
  popoutZoomIn.addEventListener('click', () => {
    const rect = popoutMap.getBoundingClientRect();
    popoutZoomAt(popState.scale * 1.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  popoutZoomOut.addEventListener('click', () => {
    const rect = popoutMap.getBoundingClientRect();
    popoutZoomAt(popState.scale / 1.35, rect.left + rect.width / 2, rect.top + rect.height / 2);
  });
  popoutZoomReset.addEventListener('click', () => popoutResetView(true));

  // fullscreen only (map itself is fixed / fit-to-screen)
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
  document.addEventListener('fullscreenchange', () => setTimeout(() => { if (selectedRoutes.size) focusSelectedRoutes(false); else computeFit(); }, 120));

  // layout resize
  let resizeTimer = 0;
  function onViewportResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (selectedRoutes.size) focusSelectedRoutes(false);
      else computeFit();
    }, 70);
  }
  window.addEventListener('resize', () => { onViewportResize(); if (popState.open) setTimeout(() => popoutResetView(false), 120); });
  if (window.ResizeObserver) new ResizeObserver(onViewportResize).observe(viewport);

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
    if (ev.key === '/' && document.activeElement !== searchInput && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !ev.ctrlKey && !ev.metaKey) {
      ev.preventDefault();
      if (window.matchMedia('(max-width: 880px)').matches) openSidebar();
      searchInput.focus();
    } else if (ev.key === 'Escape') {
      if (aboutModal && !aboutModal.hidden) { setAboutOpen(false); return; }
      if (railMapModal && !railMapModal.hidden) { closeRailMapModal(); return; }
      if (tripMapPickField) { cancelMapPick(); return; }
      if (legendModal && !legendModal.hidden) { closeLegend(); return; }
      if (!popout.hidden) { closePopout(); return; }
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.combo')) return;
      if (document.activeElement === searchInput) return;
      if (!tooltip.hidden) { hideTooltip(); return; }
      if (selectedRoutes.size || selectedSymbols.size) resetAll({ clearSearch: false });
    }
  });

  // ── init ──────────────────────────────────────────────────────────
  if (window.matchMedia('(max-width: 880px)').matches) sidebarToggle.setAttribute('aria-expanded', 'false');
  const initial = readHash();
  for (const code of initial.routeCodes) if (routeByCode.has(code)) selectedRoutes.add(code);
  for (const id of initial.symbolIds) if (symbolById.has(id)) selectedSymbols.add(id);
  pruneHiddenSelections();
  if (selectedRoutes.size) {
    const first = initial.routeCodes.find(c => selectedRoutes.has(c)) || lastSelectedRoute();
    activeRoute = first;
  }
  // details hidden by default; open automatically when routes are preselected
  detailOpen = selectedRoutes.size > 0;
  buildRailSvg();
  applySearchFilter();
  updateListVisibility();
  syncNightModeUI();
  computeFit();
  updateUI();
  setTimeout(() => { mapHint.classList.add('hidden'); }, 9000);
})();

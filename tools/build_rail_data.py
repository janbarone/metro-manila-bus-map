"""Build rail-line metadata and planner stops on the bus-map coordinate system.

Rail station positions come from the supplied December 2026 rail map. Shared
stations reuse the exact bus-map stop coordinates so planner transfers and
merged callouts line up; rail-only stations use curated approximate bus-map
coordinates (the two maps use different schematic projections).
"""
import json, re, os

norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
bus = json.load(open('assets/route-stops.json', encoding='utf-8'))['routes']
bus_coords = {}
for arr in bus.values():
    for s in arr:
        k = norm(s['name'])
        if k not in bus_coords:
            bus_coords[k] = (s['cx'], s['cy'])

# Rail-only stations on the bus-map canvas (curated approximate positions).
MANUAL = {
    # LRT-1
    'Central Terminal': (1850, 4100),
    'Libertad': (1960, 4820),
    'EDSA / Taft Avenue': (1890, 4970),
    'Baclaran': (1880, 5060),
    'MIA Road': (1700, 5200),
    'Ninoy Aquino Avenue': (1520, 5560),
    'Dr. Santos': (1640, 5780),
    'Las Piñas': (1700, 5930),
    'Zapote': (1640, 6000),
    # LRT-2
    'Pier 4': (1150, 3800),
    'Divisoria': (1290, 3860),
    'J. Ruiz': (2660, 3830),
    'Gilmore': (2800, 3820),
    'Betty Go-Belmonte': (2940, 3815),
    'Marikina-Pasig': (3920, 3660),
    'Antipolo': (4400, 3720),
    'SM Cherry Antipolo': (4520, 3760),
    'Blue Mountains': (4660, 3790),
    'Cogeo': (4800, 3820),
    # MRT-3
    'Shaw Boulevard': (2950, 4310),
    'Boni': (2970, 4390),
    # MRT-4
    'Rosario': (3380, 4170),
    'St. Joseph': (3580, 4130),
    'San Juan': (4150, 4110),
    'Manila East Road': (4750, 4300),
    'Taytay': (4740, 4450),
    # MRT-7
    'University Avenue': (3080, 3190),
    'Regalado Avenue': (3510, 2250),
    'Mindanao Avenue': (3390, 2100),
    'Quirino (Mindanao Ave)': (3350, 1950),
    'Sacred Heart': (3420, 1750),
    'Tala': (3350, 1550),
    'San Jose del Monte': (3480, 1300),
    # MRT-9
    'East Valenzuela': (2250, 2400),
    'Talipapa–Sauyo (Quirino Highway)': (2460, 2680),
    'St. James (Tandang Sora)': (2520, 2930),
    'East Avenue': (2990, 3500),
    'Camp Aguinaldo': (3220, 3890),
    'Kapitolyo (Shaw Boulevard)': (3220, 4320),
    'Kalayaan Avenue': (3260, 4580),
    'Bonifacio Global City': (3100, 4950),
    'Lawton Avenue': (2850, 5250),
    'Senate-DepEd': (2480, 5330),
    'NAIA Terminals 1 and 2': (1680, 5480),
    'Muntinlupa': (2340, 6250),
    'San Pedro': (2480, 6500),
    # NSCR
    'Bocaue': (1746, 1050),
    'Marilao': (1700, 1360),
    'Meycauayan': (1670, 1850),
    'Valenzuela': (1700, 2250),
    'Caloocan': (1850, 2950),
    'Solis': (1650, 3500),
    'España': (1920, 3580),
    'Santa Mesa': (2300, 3740),
    'Paco': (1950, 4300),
    'Buendia (PNR)': (2300, 4620),
}

COLORS = {
    'LRT-1': '#1e9e4a',
    'LRT-2': '#7a2f94',
    'MRT-3': '#f5c40f',
    'MRT-4': '#e36f12',
    'MRT-7': '#8e1b30',
    'MRT-9': '#1f4fa6',
    'NSCR': '#e2252d',
}

S = {  # station shorthand: name -> future? (default false)
}

def seq(items):
    """items: list of names or (name, future_bool) tuples."""
    out = []
    for it in items:
        if isinstance(it, tuple):
            out.append((it[0], bool(it[1])))
        else:
            out.append((it, False))
    return out

LRT1 = seq([
    'North EDSA / SM North', 'Balintawak', 'Monumento', '5th Ave', 'R. Papa', 'Abad Santos',
    'Blumentritt (LRT)', 'Tayuman', 'Bambang', 'Doroteo Jose / Recto', 'Carriedo/Escolta',
    'Central Terminal', 'United Nations', 'Pedro Gil', 'Quirino', 'Vito Cruz', 'Gil Puyat',
    'Libertad', 'EDSA / Taft Avenue', 'Baclaran', 'Redemptorist / Park / DFA / Baclaran',
    'MIA Road', 'PITX', 'Ninoy Aquino Avenue', 'Dr. Santos',
    ('Las Piñas', True), ('Zapote', True), ('Talaba', True), ('Niog', True),
])
LRT2 = seq([
    ('Pier 4', True), ('Divisoria', True), ('Tutuban', True), 'Doroteo Jose / Recto',
    'Legarda', 'Pureza', 'V. Mapa', 'J. Ruiz', 'Gilmore', 'Betty Go-Belmonte', 'Cubao',
    'Anonas Ave', 'Katipunan', 'Santolan', 'Marikina-Pasig', 'Antipolo',
    ('SM Cherry Antipolo', True), ('Blue Mountains', True), ('Cogeo', True),
])
MRT3 = seq([
    'North EDSA / SM North', 'Quezon Ave', 'Kamuning NIA', 'Cubao', 'Santolan-Annapolis',
    'EDSA Ortigas', 'Shaw Boulevard', 'Boni', 'Guadalupe', 'Buendia', 'Ayala',
    'Magallanes/ Mantrade', 'EDSA / Taft Avenue',
])
MRT4 = seq([
    ('EDSA Ortigas', True), ('Meralco City', True), ('Tiendesitas', True), ('Rosario', True),
    ('St. Joseph', True), ('Cainta Junction', True), ('San Juan', True), ('Tikling', True),
    ('Manila East Road', True), ('Taytay', True),
])
MRT7 = seq([
    ('North EDSA / SM North', True), ('Quezon Memorial Circle', True), ('University Avenue', True),
    ('Tandang Sora (Commonwealth Ave)', True), ('Ever/Don Antonio', True),
    ('Sandiganbayan Batasan', True), ('Manggahan (Quezon City)', True), ('Doña Carmen', True),
    ('Regalado Avenue', True), ('Mindanao Avenue', True), ('Quirino (Mindanao Ave)', True),
    ('Sacred Heart', True), ('Tala', True), ('San Jose del Monte', True),
])
MRT9_TRUNK = [
    'East Valenzuela', 'Talipapa–Sauyo (Quirino Highway)', 'St. James (Tandang Sora)',
    'North EDSA / SM North', 'Quezon Ave', 'East Avenue', 'Anonas Ave', 'Camp Aguinaldo',
    'Meralco City', 'Kapitolyo (Shaw Boulevard)', 'Kalayaan Avenue', 'Bonifacio Global City',
    'Lawton Avenue', 'Senate-DepEd',
]
MRT9 = seq([(n, True) for n in MRT9_TRUNK] + [
    ('Arca South', True), ('Bicutan', True), ('Sucat', True), ('Alabang', True),
    ('Muntinlupa', True), ('San Pedro', True), ('Pacita', True),
])
MRT9N = seq([(n, True) for n in MRT9_TRUNK] + [
    ('NAIA T3', True), ('NAIA Terminals 1 and 2', True), ('PITX', True),
])
NSCR = seq([
    ('Bocaue', True), ('Marilao', True), ('Meycauayan', True), ('Valenzuela', True),
    ('Caloocan', True), ('Solis', True), ('Blumentritt (LRT)', True), ('España', True),
    ('Santa Mesa', True), ('Paco', True), ('Buendia (PNR)', True), ('Magallanes/ Mantrade', True),
    ('Senate-DepEd', True), ('Arca South', True), ('Bicutan', True), ('Sucat', True),
    ('Alabang', True), ('Muntinlupa', True), ('San Pedro', True), ('Pacita', True),
])
NSCR_T = seq([('Tutuban', True), ('Solis', True)])

LINES = [
    dict(id='LRT-1', code='LRT-1', name='LRT Line 1', color=COLORS['LRT-1'], status='operational',
         statusLabel='Operational · future Cavite extension',
         description='Fernando Poe Jr. – Dr. Santos (future extension to Las Piñas, Zapote, Talaba, Niog)',
         services=['LRT-1']),
    dict(id='LRT-2', code='LRT-2', name='LRT Line 2', color=COLORS['LRT-2'], status='operational',
         statusLabel='Operational · future west/east extension',
         description='Recto – Antipolo (future extension to Pier 4 and Cogeo)',
         services=['LRT-2']),
    dict(id='MRT-3', code='MRT-3', name='MRT Line 3', color=COLORS['MRT-3'], status='operational',
         statusLabel='Operational', description='North Avenue – Taft Avenue (UCCS link)',
         services=['MRT-3']),
    dict(id='MRT-4', code='MRT-4', name='MRT Line 4', color=COLORS['MRT-4'], status='future',
         statusLabel='Under construction / proposed', description='EDSA – Taytay',
         services=['MRT-4']),
    dict(id='MRT-7', code='MRT-7', name='MRT Line 7', color=COLORS['MRT-7'], status='future',
         statusLabel='Under construction / proposed', description='North EDSA / UCCS – San Jose del Monte',
         services=['MRT-7']),
    dict(id='MRT-9', code='MRT-9', name='MRT Line 9 (Metro Manila Subway)', color=COLORS['MRT-9'], status='future',
         statusLabel='Under construction / proposed',
         description='East Valenzuela – Bicutan / Pacita (Calamba through-service) + NAIA / PITX branch',
         services=['MRT-9', 'MRT-9N']),
    dict(id='NSCR', code='NSCR', name='North–South Commuter Railway', color=COLORS['NSCR'], status='future',
         statusLabel='Under construction / proposed',
         description='Clark International Airport – Calamba (Metro Manila section: Bocaue – Pacita)',
         services=['NSCR', 'NSCR-T']),
]

ROUTE_DEFS = [
    dict(code='LRT-1', badge='LRT-1', lineId='LRT-1', name='LRT Line 1', color=COLORS['LRT-1'],
         via='Operational · Fernando Poe Jr. – Dr. Santos (future Cavite extension to Niog)', stations=LRT1),
    dict(code='LRT-2', badge='LRT-2', lineId='LRT-2', name='LRT Line 2', color=COLORS['LRT-2'],
         via='Operational · Recto – Antipolo (future extensions to Pier 4 and Cogeo)', stations=LRT2),
    dict(code='MRT-3', badge='MRT-3', lineId='MRT-3', name='MRT Line 3', color=COLORS['MRT-3'],
         via='Operational · North Avenue – Taft Avenue (via UCCS)', stations=MRT3),
    dict(code='MRT-4', badge='MRT-4', lineId='MRT-4', name='MRT Line 4', color=COLORS['MRT-4'],
         via='Under construction / proposed · EDSA – Taytay', stations=MRT4),
    dict(code='MRT-7', badge='MRT-7', lineId='MRT-7', name='MRT Line 7', color=COLORS['MRT-7'],
         via='Under construction / proposed · North EDSA / UCCS – San Jose del Monte', stations=MRT7),
    dict(code='MRT-9', badge='MRT-9', lineId='MRT-9', name='Metro Manila Subway · main line',
         color=COLORS['MRT-9'], via='Under construction / proposed · East Valenzuela – Bicutan / Pacita', stations=MRT9),
    dict(code='MRT-9N', badge='MRT-9', lineId='MRT-9', name='NAIA / PITX branch', color=COLORS['MRT-9'],
         via='Under construction / proposed · East Valenzuela – NAIA T3 – PITX', stations=MRT9N),
    dict(code='NSCR', badge='NSCR', lineId='NSCR', name='North–South Commuter Railway',
         color=COLORS['NSCR'], via='Under construction / proposed · Bocaue – Pacita (Clark – Calamba corridor)', stations=NSCR),
    dict(code='NSCR-T', badge='NSCR', lineId='NSCR', name='Tutuban branch', color=COLORS['NSCR'],
         via='Under construction / proposed · Tutuban – Solis', stations=NSCR_T),
]

routes = {}
missing = []
for rd in ROUTE_DEFS:
    stops = []
    for name, future in rd['stations']:
        xy = None
        k = norm(name)
        if k in bus_coords:
            xy = bus_coords[k]
        elif name in MANUAL:
            xy = MANUAL[name]
        else:
            missing.append((rd['code'], name))
            xy = (1000, 1000)
        stops.append({'name': name, 'cx': round(float(xy[0]), 1), 'cy': round(float(xy[1]), 1),
                      'future': bool(future)})
    xs = [s['cx'] for s in stops]; ys = [s['cy'] for s in stops]
    pad = 60
    entry = {
        'code': rd['code'], 'badge': rd.get('badge', rd['code']), 'name': rd['name'], 'via': rd['via'],
        'color': rd['color'], 'mode': 'rail', 'lineId': rd['lineId'],
        'x': round(min(xs) - pad), 'y': round(min(ys) - pad),
        'w': round(max(xs) - min(xs) + pad * 2), 'h': round(max(ys) - min(ys) + pad * 2),
        'stops': stops,
    }
    routes[rd['code']] = entry

data = {'lines': LINES, 'routes': routes}
json.dump(data, open('assets/rail-lines.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open('assets/rail-lines.js', 'w', encoding='utf-8') as f:
    f.write('window.RAIL_DATA = '); json.dump(data, f, ensure_ascii=False, separators=(',', ':')); f.write(';\n')
print('missing', missing)
print('lines', len(LINES), 'services', len(routes), 'file bytes', os.path.getsize('assets/rail-lines.json'))
for code, r in routes.items():
    print(code, len(r['stops']), '|', ' > '.join(s['name'] + ('*' if s['future'] else '') for s in r['stops']))

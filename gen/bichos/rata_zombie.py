"""Rata zombie, dibujada pixel a pixel. Mira a la derecha.
Ejecutar desde la raíz: python3 gen/bichos/rata_zombie.py [carpeta_ampliada]"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from pixel_lib import hoja, gif, rgb

PIEL = [rgb('9fb48a'), rgb('76906a'), rgb('51694f')]      # pelaje verde enfermizo
PIEL_OSC = rgb('3c5040')
CARNE = [rgb('e59a9a'), rgb('c4606c'), rgb('8e3a4e')]     # cola, orejas, herida
HUESO = rgb('efe6c8')
HUESO_S = rgb('b9ae8c')
OJO = rgb('f4ff6a')
OJO2 = rgb('9cff3c')
DIENTE = rgb('f2e7a8')
BABA = rgb('a6f04a')
PUNTO = rgb('2a2030')


def rata(L, p):
    bx, by = p.get('bx', 0), p.get('by', 0)
    hx, hy = p.get('hx', 0), p.get('hy', 0)
    sq = p.get('sq', 0)  # aplastado (+) o estirado (-)
    cx, cy = 16 + bx, 25 + by + sq * 0.5
    LUZ = (0.25, -0.9)
    # --- cola: lombriz rosada que se mueve
    t = p.get('cola', 0)
    pts = [(cx - 8 - a * 6.5, cy + 4 - a * 11 + math.sin(a * 3 + t) * 2.4 * a) for a in [i / 8 for i in range(9)]]
    L.linea(pts[:5], CARNE[1], 2)
    L.linea(pts[4:], CARNE[1], 1)
    L.linea([(x, y - 0.6) for x, y in pts[1:4]], CARNE[0], 1)
    L.set(pts[-1][0], pts[-1][1] - 1, HUESO)
    patas = p.get('patas', (0, 0, 0, 0))

    def pata_tras(x, d, tonos):
        L.elipse(x, cy + 3, 3.2, 3.6, tonos, LUZ)
        L.linea([(x - 1 + d * 0.4, cy + 5), (x - 1 + d, 35)], tonos[2], 2)
        L.linea([(x - 2 + d, 35), (x + 1 + d, 35)], CARNE[2], 1)

    def pata_del(x, d, tonos):
        L.linea([(x, cy + 2), (x + d * 0.5, cy + 6), (x + d, 35)], tonos[1], 2)
        L.linea([(x + d, 35), (x + d + 2, 35)], CARNE[2], 1)

    LEJOS = [PIEL[2], PIEL_OSC, PIEL_OSC]
    pata_tras(cx - 4, patas[0], LEJOS)
    pata_del(cx + 6, patas[1], LEJOS)
    # --- cuerpo jorobado: anca grande atrás y pecho adelante
    L.elipse(cx + 4, cy + 1.5, 5.6, 4.6 - sq * 0.4, PIEL, LUZ)
    L.elipse(cx - 2, cy - 0.5, 8.4, 6.6 - sq * 0.6, PIEL, LUZ)
    # pelos parados en el lomo
    for i, x in enumerate(range(int(cx - 8), int(cx + 6), 2)):
        if i % 2 == 0:
            L.set(x, cy - 7 + sq * 0.6 + (0 if abs(x - cx + 2) < 6 else 1), PIEL[1])
    # herida con costillas al aire
    wx, wy = round(cx - 1), round(cy - 1)
    L.elipse(wx, wy + 0.5, 3.6, 3, [CARNE[1], CARNE[2], CARNE[2]], LUZ)
    for k in range(3):
        L.linea([(wx - 2 + k * 2, wy - 1.5), (wx - 2 + k * 2, wy + 2)], HUESO, 1)
        L.set(wx - 2 + k * 2, wy + 2, HUESO_S)
    # sutura
    for k in range(4):
        L.set(cx - 7 + k, cy + 2 + (k % 2), PUNTO)
    for a in range(-60, 80, 12):
        r = math.radians(a)
        L.set(cx - 5 + math.cos(r) * 4, cy + 2.5 - math.sin(r) * 4, PIEL[2])
    pata_tras(cx - 5, patas[2], PIEL)
    pata_del(cx + 5, patas[3], PIEL)
    # --- cabeza baja y hocico en punta
    X, Y = round(cx + 10.5 + hx), round(cy + hy)
    L.elipse(X - 3, Y - 4.5, 2.2, 2.6, [CARNE[2], CARNE[2], PIEL_OSC], LUZ)   # oreja lejana
    L.elipse(X, Y, 4.6, 4, PIEL, LUZ)
    for i in range(7):                                                          # hocico
        h = 3.2 * (1 - i / 7.5)
        L.linea([(X + 3 + i, Y - h + 1.6), (X + 3 + i, Y + 2.4)], PIEL[1] if i < 5 else PIEL[0])
        L.set(X + 3 + i, Y - h + 1.6, PIEL[0])
    L.set(X + 10, Y + 1, CARNE[1]); L.set(X + 10, Y + 2, CARNE[2])               # nariz
    L.linea([(X - 3, Y + 3), (X + 2, Y + 3.5)], PIEL[2])                         # mandíbula
    m = p.get('boca', 0)
    if m:
        for i in range(8):                       # boca abierta en cuña: más ancha hacia la punta
            h = round(m * i / 7)
            L.linea([(X + 2 + i, Y + 3), (X + 2 + i, Y + 3 + h)], CARNE[2] if i < 6 else PUNTO)
            L.set(X + 2 + i, Y + 4 + h, PIEL[1])
        L.set(X + 9, Y + 3, DIENTE); L.set(X + 8, Y + 3, DIENTE)
        L.set(X + 9, Y + 3 + m, DIENTE)
    else:
        L.linea([(X + 3, Y + 3), (X + 9, Y + 3)], PIEL_OSC)
        L.linea([(X + 8, Y + 4), (X + 8, Y + 5)], DIENTE)
        L.set(X + 7, Y + 4, DIENTE)
    if p.get('baba') is not None:
        L.linea([(X + 5, Y + 4), (X + 5, Y + 5 + p['baba'])], BABA)
    # ojo brillante en cuenca oscura
    o = p.get('ojo', 1)
    L.rect(X, Y - 2, X + 2, Y, PUNTO)
    L.rect(X + 1, Y - 2, X + 2, Y - 1, OJO if o == 1 else OJO2)
    if o == 2:
        L.set(X + 1, Y - 2, HUESO)
    # oreja cercana, mordida
    L.elipse(X - 2, Y - 5, 2.8, 3.2, [CARNE[0], CARNE[1], CARNE[2]], LUZ)
    L.set(X - 2, Y - 4, CARNE[2]); L.set(X - 2, Y - 5, CARNE[2])
    for dx in (-1, 0):
        L.px.pop((int(round(X + dx)), int(round(Y - 8))), None)
    # cicatriz en la cabeza
    L.puntos([(X - 2, Y + 1), (X - 1, Y + 1)], PUNTO)


def poses():
    idle = []
    for i in range(6):
        b = [0, 0, 1, 1, 1, 0][i]
        idle.append(dict(by=b, sq=b * 0.5, hy=[0, 0, 1, 1, 0, 0][i], cola=i * 1.05, ojo=1 if i != 3 else 2,
                         baba=[None, 0, 1, 2, None, None][i]))
    walk = []
    ciclo = [(-3, 3, 3, -3), (-1, 1, 1, -1), (1, -1, -1, 1), (3, -3, -3, 3), (1, -1, -1, 1), (-1, 1, 1, -1)]
    for i in range(6):
        walk.append(dict(patas=ciclo[i], by=[0, -1, 0, 0, -1, 0][i], hy=[0, -1, 0, 0, -1, 0][i], cola=i * 1.6))
    attack = [
        dict(bx=-1, sq=1, hx=-1, hy=1, patas=(0, 0, 0, 0), cola=0),
        dict(bx=-3, by=1, sq=1.5, hx=-2, hy=1, boca=1, cola=0.6),
        dict(bx=0, by=-1, sq=-1, hx=2, hy=0, boca=3, patas=(-2, 3, -2, 3), cola=1.6),
        dict(bx=1, by=-1, sq=-1, hx=1, hy=1, boca=2, patas=(-2, 3, -2, 3), cola=2.2, baba=1),
        dict(bx=1, hx=1, boca=1, cola=2.8),
        dict(bx=0, cola=3.4),
    ]
    damage = [
        dict(bx=-2, hx=-1, hy=-1, sq=-0.5, tinte=(255, 255, 255, 0.85), ojo=2, boca=2, cola=0),
        dict(bx=-3, hx=-1, hy=-1, tinte=(210, 40, 60, 0.5), ojo=2, boca=2, cola=0.8),
        dict(bx=-3, by=1, sq=1.2, hy=1, boca=1, cola=1.4, ojo=2),
        dict(bx=-2, by=1, sq=1, hy=1, cola=2.0),
        dict(bx=-1, cola=2.6, baba=0),
        dict(bx=0, cola=3.2),
    ]
    for f in attack + damage:
        f['sombra_x'] = 20 + f.get('bx', 0)
    return dict(idle=idle, walk=walk, attack=attack, damage=damage)


if __name__ == '__main__':
    raiz = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'bd', 'arte')
    os.makedirs(raiz, exist_ok=True)
    amp = sys.argv[1] if len(sys.argv) > 1 else raiz
    hoja(rata, poses(), os.path.join(raiz, 'rata-zombie.png'), os.path.join(amp, 'rata-zombie-x8.png'))
    gif(os.path.join(raiz, 'rata-zombie.png'), os.path.join(amp, 'rata-zombie.gif'))
    print('listo')

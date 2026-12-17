"""Herramientas para dibujar sprites pixel a pixel con código (sin IA ni recursos externos).
Cada sprite es una función que recibe una «pose» y pinta en un Lienzo de 40×40; el contorno oscuro se agrega al final.
Las hojas son de 6 cuadros por fila y 4 filas: idle, walk, attack, damage (240×160)."""
from PIL import Image
import math

OUTLINE = (29, 20, 36, 255)
FRAME = 40
COLS = 6
ROWS = ('idle', 'walk', 'attack', 'damage')


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


class Lienzo:
    def __init__(self, size=FRAME):
        self.n = size
        self.px = {}

    def set(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.n and 0 <= y < self.n and c is not None:
            self.px[(x, y)] = c

    def get(self, x, y):
        return self.px.get((int(x), int(y)))

    def elipse(self, cx, cy, rx, ry, tonos, luz=(-0.5, -0.7)):
        """Elipse rellena con sombreado por bandas: tonos = [claro, medio, oscuro]. luz = dirección de la luz."""
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                d = dx * dx + dy * dy
                if d > 1:
                    continue
                k = dx * luz[0] + dy * luz[1]
                c = tonos[0] if k > 0.45 else tonos[2] if k < -0.35 or d > 0.82 and k < 0 else tonos[1]
                self.set(x, y, c)

    def linea(self, pts, c, grosor=1):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = int(max(abs(x1 - x0), abs(y1 - y0))) * 2 + 1
            for i in range(n + 1):
                t = i / n
                x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
                for ox in range(grosor):
                    for oy in range(grosor):
                        self.set(x + ox - grosor // 2, y + oy - grosor // 2, c)

    def rect(self, x0, y0, x1, y1, c):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.set(x, y, c)

    def puntos(self, lista, c):
        for x, y in lista:
            self.set(x, y, c)

    def imagen(self, contorno=True, tinte=None):
        im = Image.new('RGBA', (self.n, self.n), (0, 0, 0, 0))
        p = im.load()
        for (x, y), c in self.px.items():
            if tinte:
                c = tuple(int(c[i] * (1 - tinte[3]) + tinte[i] * tinte[3]) for i in range(3)) + (255,)
            p[x, y] = c
        if contorno:
            src = im.copy(); s = src.load()
            for y in range(self.n):
                for x in range(self.n):
                    if s[x, y][3]:
                        continue
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < self.n and 0 <= ny < self.n and s[nx, ny][3]:
                            p[x, y] = OUTLINE
                            break
        return im


def hoja(dibujar, poses, salida, ampliada=None, escala=8, sombra=True):
    """poses: dict fila -> lista de 6 poses. Guarda la hoja 240×160 y, si se pide, la ampliada con rejilla y rótulos."""
    sheet = Image.new('RGBA', (FRAME * COLS, FRAME * len(ROWS)), (0, 0, 0, 0))
    for r, fila in enumerate(ROWS):
        for i, pose in enumerate(poses[fila]):
            L = Lienzo()
            dibujar(L, pose)
            im = L.imagen(tinte=pose.get('tinte'))
            if sombra and pose.get('sombra', True):
                sh = Image.new('RGBA', (FRAME, FRAME), (0, 0, 0, 0)); sp = sh.load()
                w = pose.get('sombra_w', 12); cx = pose.get('sombra_x', 20)
                for x in range(int(cx - w), int(cx + w) + 1):
                    for y in (37, 38):
                        if abs(x - cx) < w - (y - 37) * 2:
                            sp[x, y] = (0, 0, 0, 70)
                im = Image.alpha_composite(sh, im)
            sheet.alpha_composite(im, (i * FRAME, r * FRAME))
    sheet.save(salida)
    if ampliada:
        from PIL import ImageDraw
        W, H = sheet.size
        big = Image.new('RGBA', (W * escala + 90, H * escala), (92, 82, 70, 255))
        bg = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
        big.alpha_composite(sheet.resize((W * escala, H * escala), Image.NEAREST), (90, 0))
        d = ImageDraw.Draw(big)
        from PIL import ImageFont
        try:
            fnt = ImageFont.load_default(size=18)
        except TypeError:
            fnt = ImageFont.load_default()
        for i in range(COLS + 1):
            d.line([(90 + i * FRAME * escala, 0), (90 + i * FRAME * escala, H * escala)], fill=(40, 52, 38, 255), width=2)
        for r, fila in enumerate(ROWS):
            d.line([(90, r * FRAME * escala), (W * escala + 90, r * FRAME * escala)], fill=(40, 52, 38, 255), width=2)
            d.text((6, r * FRAME * escala + FRAME * escala // 2 - 10), fila.upper(), fill=(240, 230, 200, 255), font=fnt)
        big.save(ampliada)
    return sheet


def gif(sheet_path, salida, escala=6, ms=120):
    """GIF con las 4 animaciones una al lado de la otra, para revisar el movimiento."""
    sh = Image.open(sheet_path).convert('RGBA')
    frames = []
    for i in range(COLS):
        f = Image.new('RGBA', (FRAME * len(ROWS), FRAME), (92, 82, 70, 255))
        for r in range(len(ROWS)):
            f.alpha_composite(sh.crop((i * FRAME, r * FRAME, (i + 1) * FRAME, (r + 1) * FRAME)), (r * FRAME, 0))
        frames.append(f.convert('RGB').resize((f.width * escala, f.height * escala), Image.NEAREST))
    frames[0].save(salida, save_all=True, append_images=frames[1:], duration=ms, loop=0)


# ---------------------------------------------------------------------------------------------------------------
# Modelado por volúmenes: figuras hechas de elipsoides y cápsulas iluminadas, con rampas de color por material.
# Da un sombreado más «pintado» y menos caricaturesco que las elipses planas de Lienzo.
import math as _m


def rampa(*hexes):
    return [rgb(h) for h in hexes]


class Volumen:
    """Lista de piezas en orden de dibujo (de atrás hacia adelante). Cada pieza: forma, material y ruido opcional."""

    def __init__(self, luz=(-0.55, -0.7, 0.45)):
        n = _m.sqrt(sum(v * v for v in luz))
        self.luz = tuple(v / n for v in luz)
        self.piezas = []

    def elipsoide(self, cx, cy, rx, ry, mat, rz=None, mancha=None):
        self.piezas.append(('e', (cx, cy, rx, ry, rz or (rx + ry) / 2), mat, mancha))

    def capsula(self, pts, r0, r1, mat, mancha=None):
        for (a, b), k in zip(zip(pts, pts[1:]), range(len(pts) - 1)):
            ra = r0 + (r1 - r0) * k / (len(pts) - 1)
            rb = r0 + (r1 - r0) * (k + 1) / (len(pts) - 1)
            self.piezas.append(('c', (a, b, ra, rb), mat, mancha))

    def _hit(self, pz, x, y):
        t, g = pz[0], pz[1]
        if t == 'e':
            cx, cy, rx, ry, rz = g
            dx, dy = (x - cx) / rx, (y - cy) / ry
            d = dx * dx + dy * dy
            if d > 1:
                return None
            dz = _m.sqrt(1 - d)
            n = (dx / rx, dy / ry, dz / rz)
        else:
            (ax, ay), (bx, by), ra, rb = g
            vx, vy = bx - ax, by - ay
            L2 = vx * vx + vy * vy or 1e-6
            t_ = max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / L2))
            px, py = ax + vx * t_, ay + vy * t_
            r = ra + (rb - ra) * t_
            dx, dy = x - px, y - py
            d2 = dx * dx + dy * dy
            if d2 > r * r:
                return None
            dz = _m.sqrt(max(0, r * r - d2))
            n = (dx, dy, dz)
        L = _m.sqrt(sum(v * v for v in n)) or 1
        return tuple(v / L for v in n)

    def pintar(self, size=FRAME, ruido=0.0, semilla=1, brillo=(0.18, 0.82)):
        """Devuelve una imagen RGBA: luz difusa + ambiente, en bandas de la rampa del material, con ruido estable."""
        import random
        rnd = random.Random(semilla)
        tabla = [[rnd.random() for _ in range(size)] for _ in range(size)]
        im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); p = im.load()
        for y in range(size):
            for x in range(size):
                for pz in reversed(self.piezas):
                    n = self._hit(pz, x + 0.5, y + 0.5)
                    if n is None:
                        continue
                    mat = pz[2]
                    if pz[3]:
                        mat = pz[3](x, y, mat)
                    l = max(0, -(n[0] * self.luz[0] + n[1] * self.luz[1]) + n[2] * self.luz[2])
                    l = brillo[0] + brillo[1] * l + (tabla[y][x] - 0.5) * ruido
                    i = max(0, min(len(mat) - 1, int(l * len(mat))))
                    p[x, y] = mat[i]
                    break
        return im


def contorno_sel(im, oscuro=(34, 22, 30), fuerza=0.55):
    """Contorno selectivo: el borde toma el color del pixel vecino oscurecido, no un negro parejo."""
    src = im.copy(); s = src.load(); p = im.load(); W, H = im.size
    for y in range(H):
        for x in range(W):
            if s[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and s[nx, ny][3]:
                    c = s[nx, ny]
                    p[x, y] = tuple(int(c[i] * (1 - fuerza) + oscuro[i] * fuerza) for i in range(3)) + (255,)
                    break
    return im


def capas(lista, size=FRAME, contorno=OUTLINE):
    """Une capas (Lienzo) de atrás hacia adelante; cada capa trae su propio contorno, así las partes de adelante
    quedan separadas de las de atrás por una línea oscura (como en el pixel art hecho a mano)."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); p = im.load()
    for L in lista:
        borde = getattr(L, 'borde', True)
        if borde:
            for (x, y) in L.px:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    q = (x + dx, y + dy)
                    if q not in L.px and 0 <= q[0] < size and 0 <= q[1] < size:
                        if borde == 'afuera' and p[q][3]:
                            continue
                        p[q] = contorno
        for (x, y), c in L.px.items():
            p[x, y] = c
    return im

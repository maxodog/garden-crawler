"""Sprites por piezas con volumen: cada pieza es un polígono (o un tubo) que se «infla» con un campo de distancia,
se ilumina y se pinta en bandas de una rampa de color. Las piezas se apilan de atrás hacia adelante y cada una deja
un contorno oscuro sobre lo que tapa, así se leen las partes como en el pixel art hecho a mano.
Se trabaja a 4× y se reduce al tamaño final eligiendo el pixel central de cada bloque (sin mezclar colores)."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SS = 4  # sobremuestreo


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


class Pieza:
    def __init__(self, rampa, poligono=None, tubo=None, grosor=None, borde=True, plano=False, bandas=None):
        self.rampa = [rgb(c) if isinstance(c, str) else c for c in rampa]
        self.poligono, self.tubo, self.grosor = poligono, tubo, grosor
        self.borde, self.plano, self.bandas = borde, plano, bandas


class Sprite:
    def __init__(self, n=60, luz=(-0.55, -0.65, 0.55), contorno='1c0f17'):
        self.n = n
        v = np.array(luz, float); self.luz = v / np.linalg.norm(v)
        self.contorno = rgb(contorno)
        self.piezas = []
        self.detalles = []  # (x, y, color) pintados al final, a tamaño real

    def add(self, *a, **k):
        p = Pieza(*a, **k); self.piezas.append(p); return p

    def px(self, pts, color):
        c = rgb(color) if isinstance(color, str) else color
        for x, y in pts:
            self.detalles.append((int(x), int(y), c))

    def _mask(self, p):
        N = self.n * SS
        im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im)
        if p.poligono:
            d.polygon([(x * SS, y * SS) for x, y in p.poligono], fill=255)
        if p.tubo:
            pts, r0, r1 = p.tubo
            seg = len(pts) - 1
            for i in range(seg):
                (ax, ay), (bx, by) = pts[i], pts[i + 1]
                for k in range(13):
                    t = k / 12
                    r = (r0 + (r1 - r0) * (i + t) / seg) * SS
                    x, y = (ax + (bx - ax) * t) * SS, (ay + (by - ay) * t) * SS
                    d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        return np.array(im) > 0

    def _sombreado(self, m, p):
        if p.plano:
            return np.full(m.shape, p.plano, float)
        dist = ndimage.distance_transform_edt(m)
        R = p.grosor or max(2.0, dist.max())
        h = np.sqrt(np.clip(dist / R, 0, 1) * (2 - np.clip(dist / R, 0, 1)))  # perfil redondo
        h = ndimage.gaussian_filter(h, SS * 0.6)
        gy, gx = np.gradient(h * R)
        nz = np.ones_like(h) * 1.0
        nrm = np.sqrt(gx ** 2 + gy ** 2 + nz ** 2)
        l = (-(gx * self.luz[0]) - (gy * self.luz[1]) + nz * self.luz[2]) / nrm
        return np.clip(l, 0, 1)

    def render(self):
        N = self.n
        out = np.zeros((N, N, 4), np.uint8)
        c = SS // 2
        for p in self.piezas:
            m = self._mask(p)
            l = self._sombreado(m, p)
            ms = m[c::SS, c::SS]
            ls = l[c::SS, c::SS]
            k = len(p.rampa)
            cortes = p.bandas or [0.25 + i * 0.7 / (k - 1) for i in range(1, k)]
            idx = np.searchsorted(cortes, ls)
            if p.borde:
                dil = ndimage.binary_dilation(ms, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
                ring = dil & ~ms
                if p.borde == 'afuera':
                    ring &= out[:, :, 3] == 0
                out[ring] = self.contorno + (255,)
            for i, col in enumerate(p.rampa):
                sel = ms & (idx == i)
                out[sel] = col + (255,)
        for x, y, col in self.detalles:
            if 0 <= x < N and 0 <= y < N:
                out[y, x] = col + (255,)
        return Image.fromarray(out, 'RGBA').copy()

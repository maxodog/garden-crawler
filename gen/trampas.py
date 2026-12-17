"""Trampas propias en pixel art de 32x32 (dibujo propio, sin recursos externos), con el mismo tamaño de pixel que
los objetos LPC del tablero. Salida: public/bd/t/trampa.png, veneno.png, herida.png, aturdir.png.
Ejecutar desde la raíz: python3 gen/trampas.py"""
from PIL import Image, ImageDraw
import os, random

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd', 't') + '/'
os.makedirs(OUT, exist_ok=True)
INK = (29, 20, 36, 255)


def outline(im):
    px = im.load(); res = im.copy(); rp = res.load(); W, H = im.size
    for y in range(H):
        for x in range(W):
            if px[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and px[nx, ny][3] and px[nx, ny] != INK:
                    rp[x, y] = INK
                    break
    return res


def plate(d, top, mid, low):
    """Losa de piedra en vista 3/4: cara superior y canto."""
    d.rectangle((4, 12, 27, 25), fill=mid)
    d.rectangle((4, 26, 27, 28), fill=low)
    d.rectangle((4, 12, 27, 12), fill=top)
    for x in (9, 15, 21):
        d.point((x, 19), fill=low)


def spike(d, x, y, h=8):
    """Púa de 5 px de base: cara izquierda clara, derecha oscura, punta brillante."""
    light, dark, tip = (210, 214, 226, 255), (120, 122, 138, 255), (250, 252, 255, 255)
    for k in range(h):
        w = (k * 2) // (h - 1) if h > 1 else 0
        yy = y - h + 1 + k
        d.line((x - w, yy, x, yy), fill=light)
        if w: d.line((x + 1, yy, x + w, yy), fill=dark)
    d.point((x, y - h + 1), fill=tip)


def spikes():
    im = Image.new('RGBA', (32, 32)); d = ImageDraw.Draw(im)
    plate(d, (150, 146, 160, 255), (104, 100, 116, 255), (64, 60, 76, 255))
    for x in (9, 16, 23):
        d.rectangle((x - 2, 15, x + 2, 16), fill=(40, 36, 50, 255)); spike(d, x, 15, 9)
    for x in (12, 19):
        d.rectangle((x - 2, 22, x + 2, 23), fill=(40, 36, 50, 255)); spike(d, x, 22, 8)
    return outline(im)


def poison():
    im = Image.new('RGBA', (32, 32)); d = ImageDraw.Draw(im)
    d.ellipse((3, 13, 28, 27), fill=(58, 120, 40, 255))
    d.ellipse((5, 14, 26, 25), fill=(104, 186, 58, 255))
    d.ellipse((8, 15, 18, 19), fill=(170, 230, 110, 255))
    d.ellipse((19, 9, 24, 14), fill=(104, 186, 58, 255)); d.point((20, 10), fill=(200, 250, 150, 255))
    d.ellipse((10, 5, 13, 8), fill=(104, 186, 58, 255)); d.point((11, 6), fill=(200, 250, 150, 255))
    d.ellipse((20, 19, 23, 22), fill=(58, 120, 40, 255))
    return outline(im)


def thorns():
    """Cepo de dientes (herida): mandíbulas de acero abiertas sobre una base."""
    im = Image.new('RGBA', (32, 32)); d = ImageDraw.Draw(im)
    steel, dark, light = (150, 152, 168, 255), (84, 86, 102, 255), (214, 218, 230, 255)
    d.ellipse((5, 14, 26, 27), fill=dark)
    d.ellipse((7, 15, 24, 25), fill=(120, 80, 50, 255))
    d.ellipse((12, 18, 19, 22), fill=(200, 160, 60, 255)); d.point((14, 19), fill=(250, 220, 120, 255))
    d.arc((5, 14, 26, 27), 0, 360, fill=steel)
    for x in range(8, 25, 3):  # dientes del aro de atrás y de adelante
        spike(d, x, 16, 4)
        d.line((x - 1, 25, x, 22), fill=light); d.point((x + 1, 25), fill=dark)
    d.rectangle((2, 20, 5, 21), fill=steel); d.rectangle((26, 20, 29, 21), fill=steel)
    d.point((2, 20), fill=light); d.point((29, 20), fill=light)
    return outline(im)


def mushrooms():
    im = Image.new('RGBA', (32, 32)); d = ImageDraw.Draw(im)
    for (x, y, r) in [(11, 15, 7), (22, 19, 5), (7, 23, 4)]:
        d.rectangle((x - 1, y, x + 1, y + r + 2), fill=(236, 226, 206, 255))
        d.point((x + 1, y + 1), fill=(190, 178, 160, 255))
        d.pieslice((x - r, y - r, x + r, y + r), 180, 360, fill=(140, 70, 190, 255))
        d.line((x - r + 1, y - 1, x + r - 1, y - 1), fill=(96, 44, 140, 255))
        d.point((x - r // 2, y - r // 2), fill=(240, 220, 255, 255)); d.point((x + r // 3, y - r + 2), fill=(240, 220, 255, 255))
    for (x, y) in [(18, 6), (24, 9)]:  # chispas de mareo
        d.point((x, y), fill=(250, 230, 120, 255)); d.point((x - 1, y), fill=(250, 230, 120, 255)); d.point((x, y - 1), fill=(250, 230, 120, 255))
    return outline(im)


for name, fn in [('trampa', spikes), ('veneno', poison), ('herida', thorns), ('aturdir', mushrooms)]:
    fn().save(OUT + name + '.png')
print('trampas listas en', OUT)

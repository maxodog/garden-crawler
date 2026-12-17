"""Rata mosquera con la hoja de Max (gen/fuentes/rata-mosquera-hoja.png, 6x4 cuadros de 60 px):
fila 1 reposo, fila 3 ataque; la muerte se arma con los cuadros de golpe (blanco y rojo) de la fila 4 y un desvanecido.
Salida en public/bd/t/ (tablero). Ejecutar desde la raíz: python3 gen/rata.py"""
from PIL import Image, ImageEnhance
import os

R = os.path.dirname(__file__)
SRC = Image.open(os.path.join(R, 'fuentes', 'rata-mosquera-hoja.png')).convert('RGBA')
OUT = os.path.join(R, '..', 'public', 'bd', 't') + '/'
F = 60


def cell(c, r):
    return SRC.crop((c * F, r * F, (c + 1) * F, (r + 1) * F))


def strip(frames, name):
    im = Image.new('RGBA', (F * len(frames), F))
    for i, f in enumerate(frames):
        im.alpha_composite(f, (i * F, 0))
    im.save(OUT + name)


strip([cell(c, 0) for c in range(6)], 'bicho-rata-mosquera.png')
strip([cell(c, 2) for c in range(6)], 'bicho-rata-mosquera-ataque.png')
base = cell(2, 3)
die = [cell(0, 3), cell(1, 3), cell(0, 3), cell(1, 3)]
for k in range(1, 9):  # se aplasta y se desvanece
    h = max(4, int(F * (1 - k / 10)))
    f = base.resize((F, h), Image.NEAREST)
    canvas = Image.new('RGBA', (F, F)); canvas.alpha_composite(f, (0, F - h))
    a = canvas.getchannel('A').point(lambda v, k=k: int(v * (1 - k / 9)))
    canvas = ImageEnhance.Brightness(canvas).enhance(1 - k / 14); canvas.putalpha(a)
    die.append(canvas)
strip(die, 'bicho-rata-mosquera-muere.png')
print('rata mosquera lista')

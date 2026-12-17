"""Bichos con hojas propias de 6 columnas (reposo, ataque y golpe/daño por filas), recortadas para el tablero.
- rata-mosquera: gen/fuentes/rata-mosquera-hoja.png, 60 px, filas: reposo 0, ataque 2, golpe (blanco/rojo) 3.
- rata-desague: gen/fuentes/rata-desague-hoja.png, 40 px, filas: reposo 0, caminar 1, ataque 2, daño 3.
La muerte usa los cuadros de golpe y luego un aplastado que se desvanece. Salida en public/bd/t/.
Ejecutar desde la raíz: python3 gen/rata.py"""
from PIL import Image, ImageEnhance
import os

R = os.path.dirname(__file__)
OUT = os.path.join(R, '..', 'public', 'bd', 't') + '/'


def build(name, F, idle_row, atk_row, hit_cells, base_cell):
    src = Image.open(os.path.join(R, 'fuentes', f'{name}-hoja.png')).convert('RGBA')
    cell = lambda c, r: src.crop((c * F, r * F, (c + 1) * F, (r + 1) * F))

    def strip(frames, out):
        im = Image.new('RGBA', (F * len(frames), F))
        for i, f in enumerate(frames):
            im.alpha_composite(f, (i * F, 0))
        im.save(OUT + out)

    strip([cell(c, idle_row) for c in range(6)], f'bicho-{name}.png')
    strip([cell(c, atk_row) for c in range(6)], f'bicho-{name}-ataque.png')
    die = [cell(c, r) for c, r in hit_cells]
    base = cell(*base_cell)
    for k in range(1, 13 - len(die)):
        n = 13 - len(die)
        h = max(4, int(F * (1 - k / (n + 1))))
        f = base.resize((F, h), Image.NEAREST)
        canvas = Image.new('RGBA', (F, F)); canvas.alpha_composite(f, (0, F - h))
        a = canvas.getchannel('A').point(lambda v, k=k: int(v * (1 - k / n)))
        canvas = ImageEnhance.Brightness(canvas).enhance(1 - k / (n * 1.5)); canvas.putalpha(a)
        die.append(canvas)
    strip(die[:12], f'bicho-{name}-muere.png')


build('rata-mosquera', 60, 0, 2, [(0, 3), (1, 3), (0, 3), (1, 3)], (2, 3))
build('rata-desague', 40, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))
build('mariposa-acida', 40, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))  # supuesto: la mariposa venenosa de Max es la ácida
build('ciempies', 60, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))
build('sapo', 60, 0, 2, [(0, 3), (1, 3), (2, 3)], (2, 3))
build('cornudo', 60, 0, 2, [(0, 3), (1, 3), (2, 3)], (2, 3))
build('peluche', 60, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))
build('trasgo-barro', 60, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))
build('trasgo-brasa', 60, 0, 2, [(0, 3), (1, 3), (2, 3), (3, 3)], (3, 3))
print('hojas listas')

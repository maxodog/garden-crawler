"""Variantes de color de los bichos para los enemigos de los escenarios 6-10 (y futuros).
Parte de los recortes ya publicados en public/bd/ (Foozle CC0) y solo cambia el tono; no usa recursos nuevos.
Ejecutar desde la raíz: python3 gen/recolor.py"""
from PIL import Image
import colorsys, os
D = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd') + '/'

def tint(im, h, sat=1.0, val=1.0):
    im = im.copy(); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            hh, s, v = colorsys.rgb_to_hsv(r/255, g/255, b/255)
            if s > 0.12: hh = h; s = min(1, s*sat)
            v = min(1, v*val)
            r, g, b = colorsys.hsv_to_rgb(hh, s, v); px[x, y] = (int(r*255), int(g*255), int(b*255), a)
    return im

# nombre nuevo -> (base, tono, saturación, brillo)
VARIANTS = {
    'rata-mosquera': ('cucaracha', 0.60, 0.35, 0.95),
    'rata-desague': ('cucaracha', 0.09, 0.55, 0.70),
    'mariposa-acida': ('polilla', 0.28, 1.3, 1.1),
    'ciempies': ('escarabajo', 0.80, 1.1, 1.0),
    'cornudo': ('escarabajo', 0.02, 1.2, 1.0),
    'sapo': ('escarabajo', 0.33, 1.1, 0.8),
    'peluche': ('langosta', 0.93, 0.6, 1.15),
    'peluche-panzon': ('langosta', 0.08, 0.5, 1.1),
    'jinete': ('langosta', 0.60, 0.9, 0.9),
    'principe': ('rey', 0.0, 1.3, 0.95),
    'trasgo-barro': ('langosta', 0.09, 0.9, 0.7),
    'trasgo-brasa': ('langosta', 0.03, 1.4, 1.1),
    'trasgo-escarcha': ('langosta', 0.55, 1.0, 1.2),
    'trasgo-rafaga': ('langosta', 0.15, 1.4, 1.2),
}
for name, (base, h, s, v) in VARIANTS.items():
    for suf in ('', '-ataque', '-muere'):
        im = Image.open(f'{D}bicho-{base}{suf}.png').convert('RGBA')
        tint(im, h, s, v).save(f'{D}bicho-{name}{suf}.png')
    print(name)

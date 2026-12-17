"""Pisos de los escenarios 11-20: variantes de tono de los pisos 1-5 (ya publicados en public/bd/).
No usa recursos nuevos. Ejecutar desde la raíz: python3 gen/pisos.py"""
from PIL import Image
import colorsys, os
D = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd') + '/'

def tint(im, h, sat, val):
    im = im.convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            hh, s, v = colorsys.rgb_to_hsv(r/255, g/255, b/255)
            hh = h; s = min(1, s*sat + 0.10); v = min(1, v*val)
            r, g, b = colorsys.hsv_to_rgb(hh, s, v); px[x, y] = (int(r*255), int(g*255), int(b*255), a)
    return im

# número -> (piso base, tono, saturación, brillo)
PISOS = {
    11: (1, 0.08, 1.0, 0.95),   # cajones: madera cálida
    12: (3, 0.11, 0.8, 0.9),    # taller: tablas gastadas
    13: (2, 0.58, 0.9, 0.95),   # hilo: azul apagado
    14: (4, 0.76, 0.8, 0.85),   # portero: violeta
    15: (5, 0.07, 1.2, 0.9),    # barra: ámbar
}
for n, (base, h, s, v) in PISOS.items():
    tint(Image.open(f'{D}piso{base}.png'), h, s, v).save(f'{D}piso{n}.png')

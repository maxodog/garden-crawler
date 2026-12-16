# Recorta las hojas de sprites propias de Max (rejilla de 6×3 cuadros: reposo 4, corre 6, ataque 6)
# en tiras de 128 px para el juego. Uso: python3 gen/heroes.py [carpeta_salida]
import sys
from PIL import Image
import numpy as np
from scipy import ndimage
U = '/mnt/user-data/uploads/Bugs Dungeon/Free pack/'
O = sys.argv[1] if len(sys.argv) > 1 else 'public/bd/'
# archivo, centro del primer cuadro y distancia entre cuadros (medidos en las hojas)
SHEETS = {
    'ardilla': ('squirrel rogue.png', 112, 224.2),
    'gato': ('cat mage.png', 203.5, 206.2),
    'zorro': ('fox archer mas pixel.png', 114, 221.2),  # Max eligió la versión «más pixel»
}
N = [4, 6, 6]

def clean(c):
    """Quita rótulos (IDLE, números): componentes chicos en la franja de arriba, lejos del borde derecho (ahí hay destellos)."""
    a = np.array(c); al = a[:, :, 3] > 0
    lab, n = ndimage.label(al)
    sizes = ndimage.sum(al, lab, range(1, n + 1))
    for i, sl in enumerate(ndimage.find_objects(lab)):
        if sizes[i] < 600 and sl[0].stop <= 75 and (sl[1].start + sl[1].stop) / 2 < a.shape[1] * 0.62: a[lab == i + 1] = 0
    return Image.fromarray(a)

for name, (f, c0, pitch) in SHEETS.items():
    im = Image.open(U + f).convert('RGBA')
    cw, ch = round(pitch), im.height // 3
    def cell(r, i):
        x = round(c0 + i * pitch - cw / 2)
        return clean(im.crop((x, r * ch, x + cw, r * ch + ch)))
    R = [[cell(r, i) for i in range(N[r])] for r in range(3)]
    def body(c):
        a = np.array(c)[:, :, 3] > 0
        lab, n = ndimage.label(a)
        if not n: return None
        k = int(np.argmax(ndimage.sum(a, lab, range(1, n + 1)))) + 1
        ys, xs = np.where(lab == k)
        return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    bb = [body(c) for row in R[:2] for c in row]
    x0 = min(b[0] for b in bb); x1 = max(b[2] for b in bb); y0 = min(b[1] for b in bb); y1 = max(b[3] for b in bb)
    s = max(x1 - x0, y1 - y0) + 6; cx = (x0 + x1) / 2
    box = (round(cx - s / 2), y1 + 3 - s, round(cx - s / 2) + s, y1 + 3)
    # el ataque va en un cuadro del doble, centrado en el mismo punto, para que no se corten flechas ni rayos
    cy = (box[1] + box[3]) / 2
    big = (round(cx - s), round(cy - s), round(cx - s) + 2 * s, round(cy - s) + 2 * s)
    print(name, box, s)
    for row, suf, b in zip(R, ['', '-corre', '-ataque'], [box, box, big]):
        st = Image.new('RGBA', (128 * len(row), 128))
        for i, c in enumerate(row): st.paste(c.crop(b).resize((128, 128), Image.LANCZOS), (i * 128, 0))
        st.save(O + f'heroe-{name}{suf}.png')

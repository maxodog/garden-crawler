"""Versión «pixel de tablero» de héroes, bichos y obstáculos grandes, para que todo el tablero tenga el mismo tamaño de pixel
(≈2 unidades del mapa por pixel, igual que pisos y trampas de 16 px). Los originales en alta definición quedan en public/bd/
para retratos, portada e historia; las copias reducidas van a public/bd/t/.
Ejecutar desde la raíz: python3 gen/tablero_pixel.py"""
from PIL import Image
import glob, os

D = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd') + '/'
OUT = D + 't/'
os.makedirs(OUT, exist_ok=True)
COLORS = 32
# Las trampas (gen/trampas.py) y los objetos LPC (barril, canasto, urna, maceta, fruta, manzanas) ya vienen a 32-40 px.
SMALL = ['calavera.png']


def scale2x_file(name):
    """Scale2x (EPX): duplica la resolución de una pieza de pixel art redondeando diagonales, sin inventar colores."""
    im = Image.open(D + name).convert('RGBA'); p = im.load(); W, H = im.size
    out = Image.new('RGBA', (W * 2, H * 2)); o = out.load()
    g = lambda x, y: p[min(max(x, 0), W - 1), min(max(y, 0), H - 1)]
    for y in range(H):
        for x in range(W):
            P = p[x, y]; A, B, C, Dd = g(x, y - 1), g(x + 1, y), g(x - 1, y), g(x, y + 1)
            e0 = A if C == A and C != Dd and A != B else P
            e1 = B if A == B and A != C and B != Dd else P
            e2 = C if Dd == C and Dd != B and C != A else P
            e3 = Dd if B == Dd and B != A and Dd != C else P
            o[2 * x, 2 * y] = e0; o[2 * x + 1, 2 * y] = e1; o[2 * x, 2 * y + 1] = e2; o[2 * x + 1, 2 * y + 1] = e3
    out.save(OUT + name)


def reduce_strip(path, frame_in, frame_out):
    """Reduce cada cuadro de frame_in a frame_out px con promedio, paleta limitada y alfa duro."""
    im = Image.open(path).convert('RGBA')
    n = im.width // frame_in
    rows = im.height // frame_in
    small = Image.new('RGBA', (n * frame_out, rows * frame_out))
    for r in range(rows):
        for i in range(n):
            fr = im.crop((i * frame_in, r * frame_in, (i + 1) * frame_in, (r + 1) * frame_in))
            # premultiplicar para que el borde transparente no ensucie los colores
            bg = Image.new('RGBA', fr.size, (0, 0, 0, 0))
            fr = Image.alpha_composite(bg, fr)
            small.paste(fr.resize((frame_out, frame_out), Image.BOX), (i * frame_out, r * frame_out))
    alpha = small.getchannel('A').point(lambda v: 255 if v > 96 else 0)
    rgb = small.convert('RGB').quantize(COLORS, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    out = rgb.convert('RGBA')
    out.putalpha(alpha)
    out = outline(out, frame_out)
    out.save(OUT + os.path.basename(path))


def outline(im, frame):
    """Contorno oscuro de 1 px (por cuadro) para que la figura se lea sobre cualquier piso, como en las trampas."""
    px = im.load()
    res = im.copy(); rp = res.load()
    W, H = im.size
    for y in range(H):
        for x in range(W):
            if px[x, y][3]:
                continue
            fx0 = (x // frame) * frame
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if fx0 <= nx < fx0 + frame and 0 <= ny < H and px[nx, ny][3]:
                    rp[x, y] = (29, 20, 36, 255)
                    break
    return res


# Meta de Max (17-dic): todo entre 4 y 6 sobre 10 de pixelado. El tejón (4/10) y las rocas (6/10) quedan como están;
# los bichos (2/10, muy finos) bajan a 40 px por cuadro y la calavera de 16 px se suaviza con Scale2x; trampas y obstáculos se reemplazaron por arte de 32-40 px.
for f in sorted(glob.glob(D + 'bicho-*.png')):
    reduce_strip(f, 64, 40)
for name in SMALL:
    scale2x_file(name)
print('listo:', len(os.listdir(OUT)), 'archivos en', OUT)

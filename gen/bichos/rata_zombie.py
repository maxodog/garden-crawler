"""Rata zombie (v4, desde cero): 60×60, vista 3/4 (mira hacia abajo a la derecha, hacia el jugador).
Piezas con volumen de gen/pixel_vol.py y detalles pixel a pixel.
Ejecutar desde la raíz: python3 gen/bichos/rata_zombie.py CARPETA_DE_PRUEBAS"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from pixel_vol import Sprite, rgb
from PIL import Image

PELO = ['33212b', '533844', '76525c', '977078', 'b9969a']
CARNE = ['4a2230', '7a3e4a', 'a8606a', 'cc8a8a', 'e6b4a8']
CARNE_OSC = ['3a1a26', '5e2e3c', '84505a', 'a87074']
HUESO = ['8a7864', 'c2b294', 'e6dcc4', 'fbf5e6']
SANGRE = ['3a0a14', '6e1424', 'a4202e', 'd23a3a']
GARRA = ['1c0f17', '4a3a3a', '8a7a70']


def rata(p=None):
    p = p or {}
    S = Sprite(60)
    # cola: sale del anca, baja y se enrosca hacia adelante
    S.add(CARNE_OSC, tubo=([(12, 40), (6, 44), (4, 50), (8, 55), (16, 56), (24, 55)], 2.6, 0.9), grosor=2.5)
    # pata trasera lejana (asoma bajo el vientre)
    S.add(CARNE_OSC, tubo=([(28, 44), (29, 50), (31, 54)], 2.6, 1.6), grosor=2)
    S.add(GARRA, poligono=[(29, 53), (35, 53), (36, 56), (29, 56)], plano=0.4)
    # pata delantera lejana
    S.add(CARNE_OSC, tubo=([(38, 40), (37, 47), (36, 53)], 2.4, 1.5), grosor=2)
    # cuerpo: joroba alta atrás, pecho hacia adelante
    S.add(PELO, poligono=[(8, 36), (9, 27), (13, 19), (20, 13), (28, 11), (35, 13), (41, 19), (44, 27),
                          (44, 36), (40, 43), (32, 47), (22, 48), (13, 46), (9, 42)])
    # herida con costillas en el costado (bordes desgarrados)
    S.add(SANGRE[:3], poligono=[(17, 26), (20, 23), (23, 24), (26, 21), (30, 23), (33, 27), (32, 32), (29, 35),
                                (25, 34), (21, 36), (18, 33), (16, 30)], plano=0.15)
    for i in range(4):
        x = 19 + i * 3.5
        S.add(HUESO[1:], tubo=([(x, 24 + (i % 2)), (x + 1.6, 27), (x + 1.8, 31), (x + 0.6, 33.5)], 0.7, 0.45),
              grosor=1, borde=False, bandas=[0.45, 0.75])
    # anca cercana y pata trasera
    S.add(PELO, poligono=[(8, 38), (11, 33), (17, 32), (23, 35), (25, 41), (22, 47), (14, 49), (9, 45)])
    S.add(CARNE, tubo=([(17, 46), (18, 51), (20, 55)], 2.8, 1.8), grosor=2)
    S.add(GARRA, poligono=[(17, 54), (25, 54), (26, 57), (17, 57)], plano=0.5)
    # oreja lejana, redonda y fina
    S.add(CARNE_OSC, poligono=[(36, 19), (33, 13), (33, 7), (36, 4), (40, 5), (42, 9), (42, 15)])
    # cabeza en 3/4: ancha en las mejillas y en cuña hacia el hocico
    S.add(PELO, poligono=[(35, 23), (39, 16), (46, 13), (52, 15), (55, 21), (55, 28), (53, 34), (49, 39),
                          (44, 40), (39, 36), (35, 30)])
    # hocico pelado que apunta hacia el jugador
    S.add(CARNE, tubo=([(47, 31), (50, 35), (53, 38)], 4.2, 2.3), grosor=4)
    # cráneo al aire entre las orejas
    S.add(HUESO, poligono=[(42, 15), (47, 14), (50, 17), (48, 21), (44, 21), (41, 18)], grosor=2.5)
    # oreja cercana, redonda, con un mordisco
    S.add(PELO, poligono=[(47, 16), (47, 9), (50, 4), (55, 3), (58, 7), (58, 13), (55, 18), (51, 19)])
    S.add(CARNE, poligono=[(49, 15), (50, 8), (53, 6), (56, 8), (56, 13), (53, 16)], grosor=2, borde=False)
    # pata delantera cercana
    S.add(PELO, tubo=([(42, 39), (44, 45), (45, 50)], 3.4, 2.2), grosor=3)
    S.add(CARNE, tubo=([(45, 49), (46, 54)], 2.2, 1.8), grosor=2)
    S.add(GARRA, poligono=[(43, 54), (51, 54), (52, 57), (43, 57)], plano=0.5)
    img = S.render()
    px = img.load()

    def put(pts, c):
        c = rgb(c) + (255,)
        for x, y in pts:
            px[x, y] = c
    # garras curvas
    for gx in (18, 30, 44):
        put([(gx + 1, 57), (gx + 3, 57), (gx + 5, 57)], GARRA[2])
    # ojo lejano: cuenca vacía con brillo rojo
    put([(40, 24), (41, 24), (39, 25), (40, 25), (41, 25), (40, 26)], '1c0f17')
    put([(40, 25)], 'd23a3a')
    # ojo cercano: lechoso, saltón, iris rojo
    put([(47, 23), (48, 22), (49, 22), (50, 22), (51, 23), (51, 24), (51, 25), (50, 26), (49, 26), (48, 26), (47, 25), (47, 24)], '1c0f17')
    put([(48, 23), (49, 23), (50, 23), (48, 24), (48, 25)], 'e8e0d0')
    put([(49, 24), (50, 24), (49, 25), (50, 25)], 'c81e2a'); put([(49, 24)], 'ff8a6a')
    # grietas en el cráneo
    put([(45, 15), (45, 16), (46, 17), (47, 18)], SANGRE[1])
    # nariz en la punta
    put([(53, 38), (54, 38), (54, 39), (53, 39)], '2a1b24'); put([(54, 37)], 'e6b4a8')
    # boca bajo el hocico, dientes largos
    put([(47, 39), (48, 40), (49, 40), (50, 41), (51, 41)], '1c0f17')
    put([(50, 42), (51, 42), (50, 43), (51, 43), (50, 44), (51, 44)], 'f2ead6')
    put([(50, 45), (51, 45)], 'a8987a')
    put([(48, 41), (48, 42), (48, 44)], SANGRE[2])
    # costura en el cuello
    for x, y in [(37, 29), (38, 31), (39, 33), (40, 35)]:
        put([(x, y)], '1c0f17')
    for x, y in [(36, 30), (38, 30), (37, 32), (39, 32), (38, 34), (40, 34)]:
        put([(x, y)], 'c2b294')
    # calvas y manchas en el lomo
    put([(22, 15), (23, 15), (24, 16), (30, 14), (31, 14), (14, 24), (15, 24), (12, 30)], CARNE_OSC[2])
    put([(26, 13), (27, 13), (33, 15), (18, 18)], PELO[4])
    return img


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    im = rata()
    im.save(os.path.join(out, 'rata-zombie-60.png'))
    bg = Image.new('RGBA', im.size, (200, 196, 188, 255)); bg.alpha_composite(im)
    bg.resize((im.width * 8, im.height * 8), Image.NEAREST).save(os.path.join(out, 'rata-zombie-60-x8.png'))

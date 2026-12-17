"""Íconos pixel 16x16 propios de Garden Crawler (dibujados con primitivas + contorno automático).
Uso: python3 gen/iconos.py  -> public/bd/iconos/*.svg y hoja de prueba /tmp/iconos-hoja.png
Arte propio de este proyecto (sin fuentes externas)."""
import os, math, sys
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'bd', 'iconos')
PAL = dict(k='#2b1d14', w='#f6efd9', r='#d8432f', R='#8e2a22', o='#f08a24', y='#f6c93c', Y='#b8862a', g='#5cae4a',
           G='#2f6b3a', q='#a6e07a', b='#4a90d9', B='#24508f', c='#9fdcec', p='#8d5bc2', P='#4b2c77', s='#aeb4ba',
           S='#656b73', n='#8a5a2b', N='#54331a', h='#f0c090', H='#c98a5a')

class G:
    def __init__(s): s.p = [['.'] * 16 for _ in range(16)]
    def pt(s, x, y, c):
        if 0 <= x < 16 and 0 <= y < 16: s.p[y][x] = c
    def rect(s, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.pt(x, y, c)
    def line(s, x0, y0, x1, y1, c, w=1):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            x = round(x0 + (x1 - x0) * i / n); y = round(y0 + (y1 - y0) * i / n)
            s.pt(x, y, c)
            if w > 1: s.pt(x + 1, y, c); s.pt(x, y + 1, c)
    def disc(s, cx, cy, r, c, hole=None):
        for y in range(16):
            for x in range(16):
                d = (x - cx) ** 2 + (y - cy) ** 2
                if d <= r * r and (hole is None or d > hole * hole): s.pt(x, y, c)
    def rows(s, data, c):
        for y, spans in data.items():
            for a, b in spans: s.rect(a, y, b, y, c)
    def erase(s, cx, cy, r):
        for y in range(16):
            for x in range(16):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: s.p[y][x] = '.'
    def outline(s):
        q = [r[:] for r in s.p]
        for y in range(16):
            for x in range(16):
                if s.p[y][x] != '.': continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < 16 and 0 <= Y < 16 and s.p[Y][X] != '.': q[y][x] = 'k'; break
        s.p = q
    def svg(s):
        out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">']
        for y in range(16):
            x = 0
            while x < 16:
                c = s.p[y][x]
                if c == '.': x += 1; continue
                x2 = x
                while x2 + 1 < 16 and s.p[y][x2 + 1] == c: x2 += 1
                out.append(f'<rect x="{x}" y="{y}" width="{x2 - x + 1}" height="1" fill="{PAL[c]}"/>')
                x = x2 + 1
        out.append('</svg>')
        return '\n'.join(out)

I = {}
def icon(name):
    def deco(f):
        g = G(); f(g); g.outline(); I[name] = g; return f
    return deco

def skull(g, col, eye='k'):
    g.rows({2: [(5, 10)], 3: [(4, 11)], 4: [(3, 12)], 5: [(3, 12)], 6: [(3, 12)], 7: [(4, 11)], 8: [(5, 10)], 9: [(5, 10)], 10: [(5, 10)]}, col)
    g.rect(4, 5, 6, 7, eye); g.rect(9, 5, 11, 7, eye); g.pt(7, 8, eye); g.pt(8, 8, eye)
    g.pt(6, 10, eye); g.pt(9, 10, eye); g.pt(7, 10, 'S'); g.pt(8, 10, 'S')
    g.rect(4, 11, 11, 11, '.')

@icon('ataque')
def _(g):
    g.line(5, 10, 12, 3, 'w', 2); g.line(4, 11, 11, 4, 's'); g.line(5, 7, 8, 10, 'y', 2); g.line(2, 13, 5, 10, 'n', 2); g.pt(12, 2, 'w'); g.pt(13, 2, 'w'); g.pt(13, 3, 'w')
@icon('mover')
def _(g):
    g.rect(4, 1, 8, 9, 'n'); g.rect(4, 8, 12, 12, 'n'); g.rect(4, 12, 12, 13, 'N'); g.rect(5, 2, 6, 6, 'H'); g.rect(4, 1, 8, 2, 'o'); g.pt(10, 9, 'H')
@icon('escudo')
def _(g):
    g.rect(3, 2, 12, 8, 'b'); g.rows({9: [(4, 11)], 10: [(5, 10)], 11: [(6, 9)], 12: [(7, 8)]}, 'b')
    g.rect(7, 2, 8, 12, 'c'); g.rect(3, 5, 12, 6, 'c'); g.rect(3, 2, 12, 2, 'B'); g.pt(4, 8, 'B'); g.pt(11, 8, 'B')
@icon('curar')
def _(g):
    g.rect(6, 2, 9, 13, 'g'); g.rect(2, 6, 13, 9, 'g'); g.rect(7, 3, 8, 12, 'q'); g.rect(3, 7, 12, 8, 'q')
@icon('alcance')
def _(g):
    g.disc(7.5, 7.5, 6.4, 'r'); g.disc(7.5, 7.5, 4.4, 'w'); g.disc(7.5, 7.5, 2.4, 'r'); g.rect(7, 7, 8, 8, 'w')
@icon('vida')
def _(g):
    g.rows({3: [(3, 6), (9, 12)], 4: [(2, 13)], 5: [(2, 13)], 6: [(2, 13)], 7: [(3, 12)], 8: [(4, 11)], 9: [(5, 10)], 10: [(6, 9)], 11: [(7, 8)]}, 'r')
    g.pt(3, 4, 'w'); g.pt(4, 4, 'w'); g.pt(3, 5, 'w'); g.rows({8: [(9, 11)], 9: [(9, 10)], 10: [(8, 9)]}, 'R'); g.pt(11, 7, 'R'); g.pt(12, 6, 'R')
@icon('iniciativa')
def _(g):
    g.rows({1: [(7, 8)], 2: [(7, 8)], 3: [(6, 9)], 4: [(6, 9)], 5: [(1, 14)], 6: [(2, 13)], 7: [(3, 12)], 8: [(4, 11)], 9: [(4, 11)], 10: [(3, 6), (9, 12)], 11: [(3, 5), (10, 12)], 12: [(2, 4), (11, 13)]}, 'y')
    g.rect(7, 3, 8, 7, 'w'); g.rows({9: [(6, 9)], 10: [(7, 8)]}, 'Y')
@icon('persistente')
def _(g):
    g.disc(4.5, 7.5, 3.9, 'p', 1.7); g.disc(10.5, 7.5, 3.9, 'p', 1.7); g.disc(4.5, 7.5, 3.9, 'p', 1.7)
    for x, y in ((3, 4), (4, 4), (9, 10), (10, 10)): g.pt(x, y, 'w') if False else None
    g.pt(3, 4, 'c'); g.pt(4, 3, 'c'); g.pt(9, 4, 'c'); g.pt(10, 3, 'c')
@icon('ronda')
def _(g):
    g.rect(3, 1, 12, 2, 'n'); g.rect(3, 13, 12, 14, 'n')
    g.rows({3: [(4, 11)], 4: [(5, 10)], 5: [(6, 9)], 6: [(7, 8)], 7: [(7, 8)], 8: [(6, 9)], 9: [(5, 10)], 10: [(4, 11)], 11: [(4, 11)], 12: [(4, 11)]}, 'c')
    g.rows({9: [(6, 9)], 10: [(5, 10)], 11: [(5, 10)], 12: [(5, 10)], 4: [(6, 9)]}, 'y'); g.rect(7, 6, 8, 8, 'y')
@icon('cruz')
def _(g):
    g.line(3, 3, 12, 12, 'r', 2); g.line(12, 3, 3, 12, 'r', 2); g.line(4, 3, 12, 11, 'r'); g.line(11, 3, 3, 11, 'r')
@icon('ok')
def _(g):
    g.line(2, 8, 5, 11, 'g', 2); g.line(5, 11, 12, 3, 'g', 2); g.line(6, 11, 13, 4, 'q')
@icon('fuego')
def _(g):
    g.rows({1: [(8, 8)], 2: [(8, 9)], 3: [(7, 9)], 4: [(6, 10)], 5: [(6, 11)], 6: [(5, 11)], 7: [(4, 12)], 8: [(3, 12)], 9: [(3, 12)], 10: [(3, 12)], 11: [(4, 11)], 12: [(5, 10)], 13: [(6, 9)]}, 'o')
    g.rows({8: [(7, 9)], 9: [(6, 9)], 10: [(6, 10)], 11: [(6, 9)], 12: [(7, 8)]}, 'y'); g.rows({10: [(7, 8)], 11: [(7, 8)]}, 'w')
@icon('hielo')
def _(g):
    g.rect(7, 1, 8, 14, 'c'); g.rect(1, 7, 14, 8, 'c'); g.line(2, 2, 13, 13, 'c'); g.line(13, 2, 2, 13, 'c')
    g.rect(6, 6, 9, 9, 'w'); g.pt(5, 3, 'w'); g.pt(10, 3, 'w'); g.pt(5, 12, 'w'); g.pt(10, 12, 'w')
@icon('aire')
def _(g):
    g.rect(2, 4, 9, 4, 'c'); g.rect(10, 3, 12, 3, 'c'); g.rect(12, 4, 12, 5, 'c'); g.rect(10, 6, 11, 6, 'c')
    g.rect(1, 8, 11, 8, 'w'); g.rect(12, 7, 14, 7, 'w'); g.rect(14, 8, 14, 9, 'w'); g.rect(12, 10, 13, 10, 'w')
    g.rect(3, 12, 8, 12, 'c'); g.rect(9, 11, 10, 11, 'c'); g.rect(10, 12, 10, 13, 'c')
@icon('tierra')
def _(g):
    g.rows({2: [(11, 13)], 3: [(9, 13)], 4: [(7, 13)], 5: [(5, 12)], 6: [(4, 12)], 7: [(4, 11)], 8: [(3, 10)], 9: [(3, 8)], 10: [(3, 6)]}, 'g')
    g.line(4, 9, 12, 3, 'G'); g.line(2, 13, 5, 10, 'N', 2); g.pt(8, 5, 'q'); g.pt(6, 7, 'q')
@icon('luz')
def _(g):
    g.disc(7.5, 7.5, 3.9, 'y'); g.disc(6.5, 6.5, 1.5, 'w')
    for x, y in ((7, 1), (8, 1), (7, 14), (8, 14), (1, 7), (1, 8), (14, 7), (14, 8), (3, 3), (12, 3), (3, 12), (12, 12), (7, 2), (8, 2), (7, 13), (8, 13), (2, 7), (2, 8), (13, 7), (13, 8)): g.pt(x, y, 'y')
@icon('oscuridad')
def _(g):
    g.disc(7.5, 7.5, 6.2, 'p'); g.erase(10.5, 5.5, 5); g.pt(4, 6, 'c'); g.pt(4, 7, 'c'); g.pt(5, 4, 'c'); g.pt(6, 3, 'c')
@icon('herida')
def _(g):
    g.rows({1: [(7, 8)], 2: [(7, 8)], 3: [(6, 9)], 4: [(6, 9)], 5: [(5, 10)], 6: [(4, 11)], 7: [(4, 11)], 8: [(3, 12)], 9: [(3, 12)], 10: [(4, 11)], 11: [(5, 10)], 12: [(6, 9)]}, 'r')
    g.rect(5, 8, 6, 10, 'w') if False else None; g.pt(5, 7, 'w'); g.pt(5, 8, 'w'); g.pt(4, 9, 'w'); g.rect(9, 9, 11, 9, 'R'); g.rect(8, 10, 10, 10, 'R'); g.rect(7, 11, 9, 11, 'R')
@icon('veneno')
def _(g): skull(g, 'q')
@icon('inmovilizar')
def _(g):
    g.disc(4.5, 4.5, 3.4, 's', 1.4); g.disc(8, 8, 3.4, 'S', 1.4); g.disc(11.5, 11.5, 3.4, 's', 1.4)
@icon('desarmar')
def _(g):
    g.line(5, 10, 12, 3, 's', 2); g.line(2, 13, 5, 10, 'N', 2); g.line(4, 7, 7, 10, 'S', 2)
    g.disc(7.5, 7.5, 6.5, 'r', 5); g.line(3, 12, 12, 3, 'r', 2)
@icon('aturdir')
def _(g):
    for cx, cy in ((4, 4), (11, 4), (8, 11)):
        g.rect(cx - 1, cy, cx + 1, cy, 'y'); g.rect(cx, cy - 1, cx, cy + 1, 'y'); g.pt(cx, cy, 'w')
    for x, y in ((2, 8), (13, 9), (7, 2), (13, 13), (3, 13)): g.pt(x, y, 'y')
@icon('fortalecido')
def _(g):
    g.rows({1: [(7, 8)], 2: [(6, 9)], 3: [(5, 10)], 4: [(4, 11)], 5: [(3, 12)], 6: [(6, 9)], 7: [(6, 9)], 8: [(6, 9)], 9: [(6, 9)], 10: [(6, 9)], 11: [(6, 9)], 12: [(6, 9)]}, 'o')
    g.rect(7, 2, 7, 4, 'y'); g.rect(7, 6, 7, 11, 'y')
@icon('invisible')
def _(g):
    g.rows({1: [(5, 10)], 2: [(4, 11)], 3: [(3, 12)]}, 'c'); g.rect(3, 4, 12, 11, 'c'); g.rows({12: [(3, 5), (7, 8), (10, 12)], 13: [(3, 4), (11, 12)]}, 'c')
    g.rect(5, 5, 6, 7, 'k'); g.rect(9, 5, 10, 7, 'k'); g.rect(7, 9, 8, 9, 'k'); g.rect(3, 3, 4, 8, 'w'); g.pt(5, 2, 'w'); g.pt(6, 1, 'w')
@icon('represalia')
def _(g):
    for a in range(8):
        dx, dy = round(math.cos(a * math.pi / 4) * 6.4), round(math.sin(a * math.pi / 4) * 6.4)
        g.line(7 + 0, 7 + 0, 7 + dx, 7 + dy, 'o', 2) if a % 2 == 0 else g.line(7, 7, 7 + dx, 7 + dy, 'y')
    g.disc(7.5, 7.5, 3.3, 'r'); g.disc(7, 7, 1.5, 'y')
@icon('vuelo')
def _(g):
    g.rows({2: [(10, 13)], 3: [(7, 13)], 4: [(5, 13)], 5: [(3, 12)], 6: [(2, 11)], 7: [(2, 9)], 8: [(2, 7)], 9: [(3, 5)], 10: [(3, 3)]}, 'w')
    g.line(5, 8, 12, 3, 'c'); g.line(4, 7, 10, 4, 'c'); g.line(3, 9, 7, 7, 'c')
@icon('dado')
def _(g):
    g.rect(2, 2, 13, 13, 'w'); g.rect(3, 12, 13, 13, 's'); g.rect(12, 3, 13, 13, 's')
    for x, y in ((4, 4), (10, 4), (7, 7), (4, 10), (10, 10)): g.rect(x, y, x + 1, y + 1, 'r')
@icon('mano')
def _(g):
    g.rect(4, 7, 11, 13, 'h'); g.rect(4, 2, 5, 7, 'h'); g.rect(6, 1, 7, 7, 'h'); g.rect(8, 2, 9, 7, 'h'); g.rect(10, 3, 11, 7, 'h'); g.rect(2, 8, 3, 11, 'h'); g.rect(4, 12, 11, 13, 'H')
@icon('dos-manos')
def _(g):
    g.disc(4.5, 8.5, 3.6, 'h'); g.disc(11.5, 8.5, 3.6, 'h'); g.rect(3, 4, 6, 4, 'H'); g.rect(10, 4, 13, 4, 'H'); g.rect(3, 12, 6, 12, 'H'); g.rect(10, 12, 13, 12, 'H')
    g.rect(2, 7, 3, 7, 'H'); g.rect(12, 7, 13, 7, 'H')
@icon('bolsillo')
def _(g):
    g.disc(7.5, 9.5, 4.8, 'n'); g.rect(5, 4, 10, 6, 'n'); g.rect(5, 5, 10, 5, 'y'); g.rect(4, 2, 6, 3, 'n'); g.rect(9, 2, 11, 3, 'n'); g.pt(5, 9, 'H'); g.pt(5, 10, 'H')
@icon('menu')
def _(g):
    for y in (3, 7, 11): g.rect(2, y, 13, y + 1, 'w')
@icon('rayo')
def _(g):
    g.rows({1: [(8, 11)], 2: [(7, 10)], 3: [(6, 9)], 4: [(5, 12)], 5: [(7, 11)], 6: [(6, 10)], 7: [(6, 9)], 8: [(5, 8)], 9: [(5, 7)], 10: [(4, 6)], 11: [(4, 5)], 12: [(3, 4)]}, 'y')
@icon('flecha')
def _(g):
    g.rect(2, 7, 9, 8, 'w'); g.rows({3: [(9, 9)], 4: [(9, 10)], 5: [(9, 11)], 6: [(9, 12)], 7: [(9, 13)], 8: [(9, 13)], 9: [(9, 12)], 10: [(9, 11)], 11: [(9, 10)], 12: [(9, 9)]}, 'w')
@icon('intercambio')
def _(g):
    g.rect(2, 4, 10, 5, 'w'); g.rows({2: [(10, 10)], 3: [(10, 11)], 4: [(10, 13)], 5: [(10, 13)], 6: [(10, 11)], 7: [(10, 10)]}, 'w')
    g.rect(5, 10, 13, 11, 'w'); g.rows({8: [(5, 5)], 9: [(4, 5)], 10: [(2, 5)], 11: [(2, 5)], 12: [(4, 5)], 13: [(5, 5)]}, 'w')
@icon('girar')
def _(g):
    g.disc(7.5, 8, 5.5, 'w', 3.3); g.erase(11, 3.5, 3.2)
    g.rows({1: [(10, 10)], 2: [(10, 11)], 3: [(10, 14)], 4: [(10, 14)], 5: [(10, 13)], 6: [(10, 12)], 7: [(10, 11)]}, '.') ; g.rows({2: [(9, 9)], 3: [(9, 14)], 4: [(10, 13)], 5: [(11, 12)]}, 'w')
@icon('espejo')
def _(g):
    g.rect(4, 7, 11, 8, 'w'); g.rows({4: [(1, 1)], 5: [(1, 2)], 6: [(1, 3)], 7: [(1, 4)], 8: [(1, 4)], 9: [(1, 3)], 10: [(1, 2)], 11: [(1, 1)], }, 'w')
    g.rows({4: [(14, 14)], 5: [(13, 14)], 6: [(12, 14)], 7: [(11, 14)], 8: [(11, 14)], 9: [(12, 14)], 10: [(13, 14)], 11: [(14, 14)]}, 'w')
@icon('perforar')
def _(g):
    g.rect(8, 2, 9, 13, 'S'); g.rect(1, 7, 12, 8, 'o'); g.rows({4: [(12, 12)], 5: [(12, 13)], 6: [(12, 14)], 7: [(13, 14)], 8: [(13, 14)], 9: [(12, 14)], 10: [(12, 13)], 11: [(12, 12)]}, 'o')
    g.rect(8, 7, 9, 8, 'y'); g.rect(1, 5, 2, 10, 'y') if False else None; g.pt(1, 6, 'y'); g.pt(1, 9, 'y')
@icon('empujar')
def _(g):
    g.rect(1, 4, 4, 11, 'n'); g.rect(1, 4, 4, 5, 'H'); g.rect(6, 7, 11, 8, 'w'); g.rows({4: [(11, 11)], 5: [(11, 12)], 6: [(11, 13)], 7: [(11, 14)], 8: [(11, 14)], 9: [(11, 13)], 10: [(11, 12)], 11: [(11, 11)]}, 'w')
@icon('atraer')
def _(g):
    g.rect(11, 4, 14, 11, 'n'); g.rect(11, 4, 14, 5, 'H'); g.rect(4, 7, 9, 8, 'w'); g.rows({4: [(4, 4)], 5: [(3, 4)], 6: [(2, 4)], 7: [(1, 4)], 8: [(1, 4)], 9: [(2, 4)], 10: [(3, 4)], 11: [(4, 4)]}, 'w')
@icon('objetivos')
def _(g):
    for cx, cy in ((4, 5), (11, 5), (7.5, 11)): g.disc(cx, cy, 2.6, 'r'); g.disc(cx - 0.7, cy - 0.7, 0.9, 'w')
@icon('descarte')
def _(g):
    g.rect(5, 1, 12, 10, 'S'); g.rect(3, 4, 10, 13, 'w'); g.rect(3, 4, 10, 5, 's'); g.line(5, 8, 8, 11, 'r', 2) if False else None; g.rect(5, 7, 8, 7, 's'); g.rect(5, 9, 8, 9, 's')
@icon('perdida')
def _(g): skull(g, 'w')
@icon('estrella')
def _(g):
    I['iniciativa'].p and None
@icon('mochila')
def _(g):
    g.rect(3, 4, 12, 13, 'n'); g.rect(3, 4, 12, 5, 'o'); g.rect(6, 7, 9, 9, 'y'); g.rect(6, 2, 9, 3, 'N')
@icon('pergamino')
def _(g):
    g.rect(3, 2, 12, 13, 'w'); g.rect(3, 2, 12, 3, 'y'); g.rect(3, 12, 12, 13, 'y')
    for y in (5, 7, 9): g.rect(5, y, 10, y, 'n')
@icon('corazon-vacio')
def _(g):
    g.rows({3: [(3, 6), (9, 12)], 4: [(2, 13)], 5: [(2, 13)], 6: [(2, 13)], 7: [(3, 12)], 8: [(4, 11)], 9: [(5, 10)], 10: [(6, 9)], 11: [(7, 8)]}, 'S')

@icon('grillo')
def _(g):
    g.disc(7, 10, 4, 'g'); g.rect(4, 8, 11, 11, 'g'); g.rect(4, 12, 11, 12, 'G')       # cuerpo
    g.rect(11, 6, 14, 10, 'g'); g.pt(13, 7, 'w'); g.pt(13, 7, 'k')                     # cabeza y ojo
    g.line(14, 6, 15, 1, 'k'); g.line(12, 6, 11, 1, 'k')                              # antenas
    g.line(5, 11, 2, 14, 'G'); g.line(2, 14, 4, 15, 'G'); g.line(9, 12, 9, 15, 'G')   # patas
    g.rect(5, 8, 9, 9, 'q')                                                           # ala
@icon('liebre')
def _(g):
    g.rect(4, 0, 6, 6, 's'); g.rect(9, 0, 11, 6, 's'); g.rect(5, 1, 5, 5, 'h'); g.rect(10, 1, 10, 5, 'h')  # orejas
    g.rect(3, 6, 12, 14, 'w'); g.rect(4, 15, 11, 15, 'w')                              # cara
    g.rect(5, 9, 6, 10, 'k'); g.rect(9, 9, 10, 10, 'k'); g.pt(5, 9, 'w'); g.pt(9, 9, 'w')
    g.rect(7, 11, 8, 12, 'r'); g.rect(3, 12, 4, 13, 'h'); g.rect(11, 12, 12, 13, 'h')
    g.pt(7, 6, 'y'); g.pt(8, 6, 'y'); g.rect(7, 7, 8, 7, 'p')                           # estrella de hechicera

def main():
    os.makedirs(OUT, exist_ok=True)
    for n, g in I.items():
        open(os.path.join(OUT, n + '.svg'), 'w').write(g.svg())
    print(len(I), 'íconos')
    if '--hoja' in sys.argv:
        from PIL import Image
        names = list(I); cols = 10; sc = 6
        im = Image.new('RGB', (cols * 16 * sc + 20, ((len(names) + cols - 1) // cols) * 16 * sc + 20), (90, 140, 90))
        for i, n in enumerate(names):
            g = I[n]
            for y in range(16):
                for x in range(16):
                    c = g.p[y][x]
                    if c != '.':
                        col = tuple(int(PAL[c][j:j + 2], 16) for j in (1, 3, 5))
                        X0 = 10 + (i % cols) * 16 * sc + x * sc; Y0 = 10 + (i // cols) * 16 * sc + y * sc
                        im.paste(col, (X0, Y0, X0 + sc, Y0 + sc))
        im.save('/tmp/iconos-hoja.png'); print(names)
main()

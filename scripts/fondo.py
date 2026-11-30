"""Genera fondo-curvas.svg: curvas de nivel (como un mapa topográfico) de un "terreno" de ruido suave.
La idea: el precio como un relieve, con cumbres y valles. Semilla fija, así sale siempre igual.
La app lo usa como máscara muy tenue en el color de la marca (sirve para modo día y noche).
Uso: python3 scripts/fondo.py  → escribe fondo-curvas.svg en la raíz del repo."""
import math
import pathlib
import random

W, H, PASO = 1600, 1000, 10          # tamaño del dibujo y de la grilla de muestreo
NIVELES = 15                         # cantidad de curvas
SEMILLA = 1810                       # año de la Revolución de Mayo

random.seed(SEMILLA)
# ruido de valores suavizado (varias octavas) sobre una grilla gruesa
def grilla(n):
    return [[random.random() for _ in range(n + 2)] for _ in range(n + 2)]
OCT = [(grilla(6), 1.0), (grilla(12), 0.45), (grilla(24), 0.18)]

def suave(t):
    return t * t * (3 - 2 * t)

def ruido(x, y):
    v = 0.0
    for g, amp in OCT:
        n = len(g) - 2
        gx, gy = x / W * n, y / H * n
        i, j = int(gx), int(gy)
        fx, fy = suave(gx - i), suave(gy - j)
        a = g[j][i] * (1 - fx) + g[j][i + 1] * fx
        b = g[j + 1][i] * (1 - fx) + g[j + 1][i + 1] * fx
        v += (a * (1 - fy) + b * fy) * amp
    # una "tendencia" de fondo: el relieve sube de izquierda a derecha, como un mercado alcista
    return v + 0.35 * (x / W)

cols, filas = W // PASO + 1, H // PASO + 1
Z = [[ruido(c * PASO, f * PASO) for c in range(cols)] for f in range(filas)]
lo = min(min(r) for r in Z); hi = max(max(r) for r in Z)

def cruces(nivel):
    """marching squares: segmentos de la curva de un nivel"""
    segs = []
    for f in range(filas - 1):
        for c in range(cols - 1):
            v = [Z[f][c], Z[f][c + 1], Z[f + 1][c + 1], Z[f + 1][c]]
            pts = [(c, f), (c + 1, f), (c + 1, f + 1), (c, f + 1)]
            ps = []
            for k in range(4):
                a, b = v[k], v[(k + 1) % 4]
                if (a < nivel) != (b < nivel):
                    t = (nivel - a) / (b - a)
                    (x1, y1), (x2, y2) = pts[k], pts[(k + 1) % 4]
                    ps.append(((x1 + (x2 - x1) * t) * PASO, (y1 + (y2 - y1) * t) * PASO))
            if len(ps) == 2:
                segs.append(tuple(ps))
            elif len(ps) == 4:
                segs.append((ps[0], ps[1])); segs.append((ps[2], ps[3]))
    return segs

def unir(segs):
    """une segmentos en polilíneas para que el archivo pese poco"""
    clave = lambda p: (round(p[0], 1), round(p[1], 1))
    ady = {}
    for i, (a, b) in enumerate(segs):
        ady.setdefault(clave(a), []).append(i); ady.setdefault(clave(b), []).append(i)
    usado, lineas = set(), []
    for i in range(len(segs)):
        if i in usado:
            continue
        usado.add(i); a, b = segs[i]; linea = [a, b]
        for extremo in (1, 0):
            while True:
                p = linea[-1] if extremo else linea[0]
                sig = next((j for j in ady.get(clave(p), []) if j not in usado), None)
                if sig is None:
                    break
                usado.add(sig); s0, s1 = segs[sig]
                q = s1 if clave(s0) == clave(p) else s0
                if extremo: linea.append(q)
                else: linea.insert(0, q)
        if len(linea) > 3:
            lineas.append(linea[::2] + ([linea[-1]] if len(linea) % 2 == 0 else []))
    return lineas

paths = []
for k in range(1, NIVELES + 1):
    nivel = lo + (hi - lo) * k / (NIVELES + 1)
    ancho = 1.6 if k % 5 == 0 else 0.8   # cada 5 curvas, una "curva maestra" más marcada
    for l in unir(cruces(nivel)):
        d = "M" + " L".join(f"{x:.0f} {y:.0f}" for x, y in l)
        paths.append(f'<path d="{d}" stroke-width="{ancho}"/>')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">'
       f'<g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">{"".join(paths)}</g></svg>')
out = pathlib.Path(__file__).resolve().parent.parent / "fondo-curvas.svg"
out.write_text(svg)
print(f"{out.name}: {len(paths)} curvas, {len(svg) // 1024} KB")

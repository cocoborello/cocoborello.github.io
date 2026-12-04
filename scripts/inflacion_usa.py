"""Inflación del dólar: índice de precios al consumidor de EE. UU. (CPI-U, sin desestacionalizar, del BLS vía FRED).

Lo usa "vs inflación" de Mi cartera cuando la cartera se mira en dólares (en pesos se usa la del INDEC).
Escribe data/inflacion-usa.json como [["AAAA-MM-último día", variación % del mes], ...] desde 2015, el mismo formato
que la inflación argentina. Si un mes no tiene dato (pasó en octubre de 2025), se completa con el punto medio.
Uso: python scripts/inflacion_usa.py
"""
import calendar
import csv
import io
import json
import os

import requests

RUTA = os.path.join(os.path.dirname(__file__), "..", "data", "inflacion-usa.json")


def main():
    try:
        r = requests.get("https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS", headers={"User-Agent": "Mozilla/5.0 (nasper data bot)"}, timeout=40)
        r.raise_for_status()
    except Exception as e:  # noqa: BLE001
        print("No se pudo bajar el CPI de EE. UU.:", e)
        return
    v = {}
    for fila in csv.reader(io.StringIO(r.text)):
        if len(fila) == 2 and fila[0][:4].isdigit() and fila[0] >= "2014-12":
            try:
                v[fila[0][:7]] = float(fila[1])
            except ValueError:
                pass
    ks = sorted(v)
    if len(ks) < 100:
        print("Muy pocos meses:", len(ks))
        return
    # meses sin dato en el medio: punto medio geométrico
    y, m = map(int, ks[0].split("-"))
    todos = []
    while f"{y}-{m:02d}" <= ks[-1]:
        todos.append(f"{y}-{m:02d}")
        m += 1
        if m > 12:
            y, m = y + 1, 1
    for i, k in enumerate(todos):
        if k not in v and 0 < i < len(todos) - 1 and todos[i - 1] in v and todos[i + 1] in v:
            v[k] = (v[todos[i - 1]] * v[todos[i + 1]]) ** 0.5
    out = []
    for a, b in zip(todos, todos[1:]):
        if a in v and b in v:
            yy, mm = map(int, b.split("-"))
            out.append([f"{b}-{calendar.monthrange(yy, mm)[1]:02d}", round((v[b] / v[a] - 1) * 100, 3)])
    with open(RUTA, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print("inflación EE. UU.:", len(out), "meses, último", out[-1])


if __name__ == "__main__":
    main()

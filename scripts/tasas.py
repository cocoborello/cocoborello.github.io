"""Arma data/tasas.json: la curva de tasas del Tesoro de EE. UU., la tasa de la Reserva Federal y la diferencia 10 años - 2 años.

Fuentes oficiales y gratis, sin clave: el Tesoro de EE. UU. (curva diaria) y FRED, de la Reserva Federal de St. Louis
(respaldo de la curva, rango de la tasa de la Fed y la serie 10 años - 2 años).
"""
import csv
import io
import json
import os
import sys
import time
import urllib.request
from datetime import date, datetime, timedelta

DATA = os.path.join(os.path.dirname(__file__), "..", "data")
UA = {"User-Agent": "Mozilla/5.0 (compatible; NasperCapital/1.0)"}
# plazo → (columna del Tesoro, serie de FRED)
PLAZOS = [("1M", "1 Mo", "DGS1MO"), ("3M", "3 Mo", "DGS3MO"), ("6M", "6 Mo", "DGS6MO"), ("1A", "1 Yr", "DGS1"),
          ("2A", "2 Yr", "DGS2"), ("5A", "5 Yr", "DGS5"), ("10A", "10 Yr", "DGS10"), ("30A", "30 Yr", "DGS30")]


def bajar(url):
    for intento in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.read().decode("utf-8-sig")
        except Exception as e:  # noqa: BLE001
            print(f"no se pudo leer {url[:90]}… ({e})")
            time.sleep(4 * (intento + 1))
    return ""


def num(x):
    try:
        v = float(str(x).strip())
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def tesoro(anio):
    """{fecha ISO: {plazo: tasa}} de un año, del CSV oficial del Tesoro."""
    url = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/"
           f"{anio}/all?type=daily_treasury_yield_curve&field_tdr_date_value={anio}&page&_format=csv")
    return parse_tesoro(bajar(url))


def parse_tesoro(txt):
    out = {}
    for r in csv.DictReader(io.StringIO(txt)):
        try:
            f = datetime.strptime(r.get("Date", ""), "%m/%d/%Y").strftime("%Y-%m-%d")
        except ValueError:
            continue
        fila = {k: num(r.get(col)) for k, col, _ in PLAZOS}
        if sum(v is not None for v in fila.values()) >= 6:
            out[f] = fila
    return out


def fred(series, desde):
    """{fecha ISO: {serie: valor}} de FRED (descarga CSV pública, sin clave)."""
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={','.join(series)}&cosd={desde}"
    return parse_fred(bajar(url), series)


def parse_fred(txt, series):
    out = {}
    rd = csv.reader(io.StringIO(txt))
    cab = next(rd, None)
    if not cab:
        return out
    for r in rd:
        if not r or len(r) < 2:
            continue
        d = {s: num(v) for s, v in zip(cab[1:], r[1:]) if s in series}
        if any(v is not None for v in d.values()):
            out[r[0][:10]] = d
    return out


def cerca(curvas, objetivo):
    """La curva del último día hábil igual o anterior a la fecha pedida."""
    lim = (date.fromisoformat(objetivo) - timedelta(days=10)).isoformat()  # más de 10 días antes ya no sirve
    fs = sorted(f for f in curvas if lim <= f <= objetivo)
    return (fs[-1], curvas[fs[-1]]) if fs else (None, None)


def armar(curvas, fed_rango, spread):
    fechas = sorted(curvas)
    if not fechas:
        return None
    hoy = fechas[-1]
    d = date.fromisoformat(hoy)
    f1m, c1m = cerca(curvas, (d - timedelta(days=30)).isoformat())
    f1a, c1a = cerca(curvas, (d - timedelta(days=365)).isoformat())
    fila = lambda c: [c.get(k) if c else None for k, _, _ in PLAZOS]  # noqa: E731
    return {"actualizado": time.strftime("%Y-%m-%d"), "fecha": hoy, "plazos": [k for k, _, _ in PLAZOS],
            "hoy": fila(curvas[hoy]), "hace1m": fila(c1m), "f1m": f1m, "hace1a": fila(c1a), "f1a": f1a,
            "fed": fed_rango, "spread": spread}


def main():
    hoy = date.today()
    curvas = {}
    for anio in (hoy.year - 1, hoy.year):
        curvas.update(tesoro(anio))
    desde3 = (hoy - timedelta(days=3 * 365)).isoformat()
    if len(curvas) < 100:  # respaldo: FRED
        print("Tesoro sin datos suficientes: uso FRED")
        F = fred([s for _, _, s in PLAZOS], (hoy - timedelta(days=400)).isoformat())
        for f, d in F.items():
            fila = {k: d.get(s) for k, _, s in PLAZOS}
            if sum(v is not None for v in fila.values()) >= 6:
                curvas[f] = fila
    # rango de la tasa de la Fed (piso y techo)
    fed_rango = None
    F = fred(["DFEDTARL", "DFEDTARU"], (hoy - timedelta(days=60)).isoformat())
    for f in sorted(F, reverse=True):
        lo, hi = F[f].get("DFEDTARL"), F[f].get("DFEDTARU")
        if lo is not None and hi is not None:
            fed_rango = {"min": lo, "max": hi, "f": f}
            break
    # 10 años - 2 años, 3 años, un punto por semana (alcanza para el gráfico y pesa poco)
    S = fred(["T10Y2Y"], desde3)
    serie = [(f, d["T10Y2Y"]) for f, d in sorted(S.items()) if d.get("T10Y2Y") is not None]
    if not serie:  # respaldo: calcularla con la curva
        serie = [(f, round(c["10A"] - c["2A"], 2)) for f, c in sorted(curvas.items()) if c.get("10A") is not None and c.get("2A") is not None]
    spread = [[f, v] for i, (f, v) in enumerate(serie) if i % 5 == 0 or i == len(serie) - 1]
    out = armar(curvas, fed_rango, spread)
    if not out:
        sys.exit("No se pudo armar la curva de tasas")
    with open(os.path.join(DATA, "tasas.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"tasas al {out['fecha']}: {dict(zip(out['plazos'], out['hoy']))} · Fed {fed_rango} · {len(spread)} puntos de 10A-2A")


if __name__ == "__main__":
    main()

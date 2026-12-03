"""Precios en vivo (intradía) para que Mi cartera, Cartera Nasper, Gráficos, Fundamentales y la cinta del Inicio
se actualicen con el mercado abierto.

Uso: python scripts/vivo.py <carpeta_salida>
Escribe <carpeta_salida>/vivo.json:
  {"ts": "2026-12-01T15:05:00Z", "fecha": "2026-12-01", "abierto": true,
   "p": {"AAPL": 231.5, ...},        último precio
   "a": {"AAPL": 229.1, ...}}        cierre anterior (para la variación del día)
Tickers: los de data/precios.json, los que piden los suscriptos, la base ampliada (universo.json de la rama datos)
y los índices y commodities de la cinta del Inicio. Precios de Yahoo con yfinance (velas de 2 minutos).
"""
import datetime as dt
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

import pandas as pd
import yfinance as yf

SAL = sys.argv[1] if len(sys.argv) > 1 else "."
DATA = os.path.join(os.path.dirname(__file__), "..", "data")
OK = re.compile(r"^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$")
# índices y commodities de la cinta (Yahoo): S&P 500, Nasdaq, Dow, Russell, VIX, oro, plata, petróleo, cobre, gas, bitcoin
CINTA = ["^GSPC", "^IXIC", "^NDX", "^DJI", "^RUT", "^VIX", "GC=F", "SI=F", "CL=F", "BZ=F", "HG=F", "NG=F", "BTC-USD", "ETH-USD", "DX-Y.NYB", "^TNX"]


def leer(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def tickers():
    ts = set(CINTA)
    ts |= set((leer(os.path.join(DATA, "precios.json"), {}).get("cierres") or {}).keys())
    ts |= set(t for t in leer(os.path.join(DATA, "tickers-demanda.json"), []) if isinstance(t, str))
    ts |= set(t for t in leer(os.path.join(DATA, "extra.json"), []) if isinstance(t, str))
    u = leer(os.path.join(SAL, "universo.json"), {}) or {}
    ts |= set(u.get("p") or u.get("t") or [])  # solo los principales; el resto lo cubre data912 desde la app
    # en Yahoo las clases de acciones van con guion (BRK.B -> BRK-B)
    return sorted(t for t in ts if OK.match(t))


def yahoo(t):
    return t.replace(".", "-") if re.match(r"^[A-Z]+\.[A-Z]$", t) else t


def main():
    ts = tickers()
    ys = {yahoo(t): t for t in ts}
    p, a, fecha, dias_acc = {}, {}, None, {}
    lista = list(ys)
    for i in range(0, len(lista), 400):  # en tandas, para no pedir todo de una
        lote = lista[i:i + 400]
        try:
            df = yf.download(lote, period="2d", interval="2m", group_by="column", auto_adjust=False,
                             threads=True, progress=False, prepost=False)
        except Exception as e:  # noqa: BLE001 - si falla una tanda, siguen las demás
            print("tanda con error:", e)
            continue
        if df is None or df.empty or "Close" not in df:
            continue
        c = df["Close"]
        if isinstance(c, pd.Series):
            c = c.to_frame(lote[0])
        idx = c.index.tz_convert("America/New_York") if c.index.tz is not None else c.index
        for col in c.columns:
            s = c[col]
            s.index = idx
            s = s.dropna()
            if s.empty:
                continue
            t = ys.get(col, col)
            # cada activo con SU último día: los futuros (oro, petróleo) operan de noche y no deben correr la fecha de las
            # acciones; antes de la apertura, el índice muestra el último cierre y su variación de ese día
            hoy = s.index.date[-1]
            hoy_s = s[s.index.date == hoy]
            ant = s[s.index.date < hoy]
            p[t] = round(float(hoy_s.iloc[-1]), 4)
            if not ant.empty:
                a[t] = round(float(ant.iloc[-1]), 4)
            if not (t.endswith("=F") or t.endswith("-USD")):
                dias_acc[str(hoy)] = dias_acc.get(str(hoy), 0) + 1
    fecha = max(dias_acc, key=lambda d: (dias_acc[d], d)) if dias_acc else None  # el día de la mayoría de las acciones
    ahora = dt.datetime.now(dt.timezone.utc)
    ny = ahora.astimezone(ZoneInfo("America/New_York"))
    abierto = ny.weekday() < 5 and (9, 30) <= (ny.hour, ny.minute) <= (16, 0)
    out = {"ts": ahora.strftime("%Y-%m-%dT%H:%M:%SZ"), "fecha": fecha, "abierto": abierto, "p": p, "a": a}
    if not p:
        print("Yahoo no devolvió precios: no se escribe nada.")
        return
    with open(os.path.join(SAL, "vivo.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"vivo.json: {len(p)} precios de {len(ts)} tickers, fecha {fecha}, mercado {'abierto' if abierto else 'cerrado'}")


if __name__ == "__main__":
    main()

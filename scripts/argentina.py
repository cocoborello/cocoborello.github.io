"""Mercado argentino para la solapa "Argentina": dólares, riesgo país, Merval, acciones del panel líder,
bonos en dólares, inflación y plazo fijo. Escribe data/argentina.json y las series en data/arg/<SIMBOLO>.json.

Fuentes públicas y gratuitas (sin clave):
  · data912.com            precios de bonos y acciones de BYMA (último, variación, volumen) e historia de bonos
  · dolarapi.com           cotizaciones del dólar (oficial, blue, MEP, CCL, cripto, tarjeta)
  · api.argentinadatos.com riesgo país, historia del dólar, inflación mensual y tasas de plazo fijo
  · Yahoo Finance          Merval (^MERV) e historia de las acciones del panel líder (.BA)
Cada fuente es opcional: si una falla, se conserva lo anterior de esa parte y el resto se actualiza igual.
"""
import datetime as dt
import json
import os
import re
import sys
import time

import requests

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
ARG = os.path.join(DATA, "arg")
H = {"User-Agent": "Mozilla/5.0 (cartera-coco; datos publicos)", "Accept": "application/json"}

PANEL = ["ALUA", "BBAR", "BMA", "BYMA", "CEPU", "COME", "CRES", "EDN", "GGAL", "IRSA", "LOMA", "METR", "PAMP",
         "SUPV", "TECO2", "TGNO4", "TGSU2", "TRAN", "TXAR", "VALO", "YPFD", "CVH", "MIRG", "HARG"]
NOMBRES = {"ALUA": "Aluar", "BBAR": "BBVA Argentina", "BMA": "Banco Macro", "BYMA": "BYMA", "CEPU": "Central Puerto",
           "COME": "Comercial del Plata", "CRES": "Cresud", "EDN": "Edenor", "GGAL": "Grupo Galicia", "IRSA": "IRSA",
           "LOMA": "Loma Negra", "METR": "Metrogas", "PAMP": "Pampa Energía", "SUPV": "Supervielle", "TECO2": "Telecom",
           "TGNO4": "TGN", "TGSU2": "TGS", "TRAN": "Transener", "TXAR": "Ternium Argentina", "VALO": "Grupo Valores",
           "YPFD": "YPF", "CVH": "Cablevisión", "MIRG": "Mirgor", "HARG": "Holcim Argentina"}
SECTOR = {"ALUA": "Materiales", "TXAR": "Materiales", "LOMA": "Materiales", "HARG": "Materiales", "BBAR": "Bancos",
          "BMA": "Bancos", "GGAL": "Bancos", "SUPV": "Bancos", "VALO": "Financieras", "BYMA": "Financieras",
          "CEPU": "Energía", "PAMP": "Energía", "YPFD": "Energía", "TGSU2": "Energía", "TGNO4": "Energía", "TRAN": "Energía",
          "EDN": "Energía", "METR": "Energía", "COME": "Holdings", "CRES": "Agro e inmuebles", "IRSA": "Agro e inmuebles",
          "TECO2": "Telecomunicaciones", "CVH": "Telecomunicaciones", "MIRG": "Industria"}
# ADR en Wall Street (para abrir el gráfico en dólares en la solapa Gráficos)
ADR = {"GGAL": "GGAL", "BMA": "BMA", "YPFD": "YPF", "PAMP": "PAM", "TGSU2": "TGS", "CEPU": "CEPU", "SUPV": "SUPV",
       "BBAR": "BBAR", "LOMA": "LOMA", "CRES": "CRESY", "IRSA": "IRS", "TECO2": "TEO", "EDN": "EDN"}
# Bonos soberanos en dólares (especie D = dólar MEP): Bonares (ley local) y Globales (ley Nueva York)
BONOS = {"AL29D": ("Bonar 2029", "Bonares"), "AL30D": ("Bonar 2030", "Bonares"), "AL35D": ("Bonar 2035", "Bonares"),
         "AE38D": ("Bonar 2038", "Bonares"), "AL41D": ("Bonar 2041", "Bonares"),
         "GD29D": ("Global 2029", "Globales"), "GD30D": ("Global 2030", "Globales"), "GD35D": ("Global 2035", "Globales"),
         "GD38D": ("Global 2038", "Globales"), "GD41D": ("Global 2041", "Globales"), "GD46D": ("Global 2046", "Globales")}


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return defecto


def escribir(ruta, obj):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def get(url, intentos=3):
    for i in range(intentos):
        try:
            r = requests.get(url, headers=H, timeout=30)
            if r.status_code == 200:
                return r.json()
            print(f"  {url}: HTTP {r.status_code}")
        except Exception as e:
            print(f"  {url}: {e}")
        time.sleep(2 * (i + 1))
    return None


def num(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def campo(d, *nombres):
    """el primer campo que exista (las APIs públicas cambian nombres entre versiones)"""
    for n in nombres:
        if isinstance(d, dict) and d.get(n) is not None:
            return d[n]
    return None


def fecha(x):
    m = re.match(r"(\d{4}-\d{2}-\d{2})", str(x or ""))
    return m.group(1) if m else None


# ---------- dólares ----------
def dolares():
    out = []
    for d in get("https://dolarapi.com/v1/dolares") or []:
        v, c = num(campo(d, "venta")), num(campo(d, "compra"))
        if v:
            out.append({"casa": campo(d, "casa") or "", "n": campo(d, "nombre") or campo(d, "casa"), "c": c, "v": v,
                        "f": (campo(d, "fechaActualizacion") or "")[:16]})
    return out


def historia_dolar(casa, dias=730):
    a = get(f"https://api.argentinadatos.com/v1/cotizaciones/dolares/{casa}")
    if not isinstance(a, list):
        return None
    desde = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
    s = [[fecha(x.get("fecha")), num(x.get("venta"))] for x in a if fecha(x.get("fecha")) and num(x.get("venta"))]
    return [p for p in s if p[0] >= desde]


# ---------- índices de argentinadatos ----------
def serie_indice(path, dias=None, n=None):
    a = get(f"https://api.argentinadatos.com/v1/{path}")
    if not isinstance(a, list):
        return None
    s = sorted([[fecha(x.get("fecha")), num(x.get("valor"))] for x in a if fecha(x.get("fecha")) and num(x.get("valor")) is not None])
    if dias:
        desde = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
        s = [p for p in s if p[0] >= desde]
    return s[-n:] if n else s


def plazo_fijo():
    a = get("https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo")
    if not isinstance(a, list):
        return None
    out = []
    for x in a:
        t = num(campo(x, "tnaClientes", "tna"))
        if t:
            out.append({"b": campo(x, "entidad", "banco") or "", "tna": t if t > 1 else t * 100})
    out.sort(key=lambda x: -x["tna"])
    return out[:12]


# ---------- BYMA (data912) ----------
def byma(path):
    a = get(f"https://data912.com/live/{path}")
    out = {}
    for x in a or []:
        s = str(campo(x, "symbol", "simbolo") or "").upper()
        c = num(campo(x, "c", "close", "last", "px_last"))
        if not s or not c:
            continue
        out[s] = {"p": c, "ch": num(campo(x, "pct_change", "change")), "vol": num(campo(x, "v", "volume")),
                  "bid": num(campo(x, "px_bid")), "ask": num(campo(x, "px_ask"))}
        if out[s]["ch"] is not None:  # data912 la da en % (2,5 = 2,5 %): se pasa a fracción como el resto de la app
            out[s]["ch"] /= 100
    return out


def historia_bono(sim, dias=730):
    for s in (sim, sim.rstrip("D")):
        a = get(f"https://data912.com/historical/bonds/{s}")
        if isinstance(a, list) and a:
            desde = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
            serie = sorted([[fecha(campo(x, "date", "fecha")), num(campo(x, "c", "close"))] for x in a if fecha(campo(x, "date", "fecha")) and num(campo(x, "c", "close"))])
            serie = [p for p in serie if p[0] >= desde]
            if len(serie) > 20:
                return serie, s
    return None, None


# ---------- Yahoo: Merval e historia de acciones ----------
def yahoo(tickers, dias=730):
    try:
        import yfinance as yf
    except Exception as e:
        print("yfinance no disponible:", e)
        return {}
    ini = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
    try:
        df = yf.download(tickers, start=ini, interval="1d", auto_adjust=False, group_by="ticker", threads=True, progress=False)
    except Exception as e:
        print("Yahoo falló:", e)
        return {}
    out = {}
    for t in tickers:
        try:
            s = df[t]["Close"].dropna()
            out[t] = [[d.strftime("%Y-%m-%d"), round(float(v), 4)] for d, v in s.items() if v == v]
        except Exception:
            continue
    return out


def ajustar_splits(s):
    """Yahoo no siempre ajusta los desdoblamientos de las acciones argentinas (MIRG 10 a 1 en 2026):
    si el precio salta de un día a otro por un múltiplo casi entero (2x, 3x, 5x, 10x…), se corrige la historia anterior."""
    if not s or len(s) < 2:
        return s
    s = [list(x) for x in s]
    for i in range(len(s) - 1, 0, -1):
        a, b = s[i - 1][1], s[i][1]
        if not a or not b:
            continue
        for r0 in (a / b, b / a):
            r = round(r0)
            if r >= 3 and abs(r0 / r - 1) < 0.03:  # una caída real de 45 % en un día no es un desdoblamiento 2 a 1
                k = (1 / r) if a > b else r
                for j in range(i):
                    s[j][1] = round(s[j][1] * k, 4)
                break
    return s


def merval_solo(dias=730):
    """el Merval pedido por separado (en la descarga en grupo Yahoo a veces lo devuelve cortado)"""
    try:
        import yfinance as yf
        h = yf.Ticker("^MERV").history(period="2y", interval="1d", auto_adjust=False)
        s = [[d.strftime("%Y-%m-%d"), round(float(v), 2)] for d, v in h["Close"].dropna().items()]
        return s if len(s) > 50 else None
    except Exception as e:
        print("Merval aparte falló:", e)
        return None


def merval_stooq(dias=730):
    """segunda fuente del Merval: Stooq publica el índice (^MRV) en CSV"""
    for sim in ("^mrv", "^merv"):
        try:
            r = requests.get(f"https://stooq.com/q/d/l/?s={sim}&i=d", headers=H, timeout=30)
            filas = [l.split(",") for l in r.text.strip().splitlines()[1:]]
            desde = (dt.date.today() - dt.timedelta(days=dias)).isoformat()
            s = [[f[0], round(float(f[4]), 2)] for f in filas if len(f) >= 5 and f[0] >= desde and f[4] not in ("", "null")]
            if len(s) > 50:
                return s
            print(f"  Stooq {sim}: {len(s)} datos")
        except Exception as e:
            print(f"  Stooq {sim}: {e}")
    return None


def indice_panel(Y):
    """respaldo: índice propio del panel líder (promedio de las variaciones diarias, base 100)"""
    series = {t: dict(s) for t, s in Y.items() if t.endswith(".BA") and len(s) > 50}
    if len(series) < 8:
        return None
    fechas = sorted(set().union(*[set(m) for m in series.values()]))
    v, out, prev = 100.0, [], {}
    for f in fechas:
        rs = [m[f] / prev[t] - 1 for t, m in series.items() if f in m and t in prev and prev[t]]
        if rs:
            v *= 1 + sum(rs) / len(rs)
        for t, m in series.items():
            if f in m:
                prev[t] = m[f]
        out.append([f, round(v, 2)])
    return out


def var_serie(s, k=1):
    return s[-1][1] / s[-1 - k][1] - 1 if s and len(s) > k and s[-1 - k][1] else None


def main():
    previo = leer("argentina.json", {})
    out = {"actualizado": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")}

    # dólares
    out["dolares"] = dolares() or previo.get("dolares", [])
    hist = {}
    for casa in ("oficial", "blue", "bolsa", "contadoconliqui"):
        s = historia_dolar(casa)
        if s:
            hist[casa] = s
    if hist:
        escribir(os.path.join(ARG, "dolares.json"), hist)

    # riesgo país, inflación, plazo fijo
    rp = serie_indice("finanzas/indices/riesgo-pais", dias=730)
    if rp:
        escribir(os.path.join(ARG, "riesgo-pais.json"), rp)
        out["riesgo"] = {"v": rp[-1][1], "f": rp[-1][0], "ch": rp[-1][1] - rp[-2][1] if len(rp) > 1 else None,
                         "m": rp[-1][1] - rp[-22][1] if len(rp) > 22 else None}
    else:
        out["riesgo"] = previo.get("riesgo")
    inf_todo = serie_indice("finanzas/indices/inflacion")
    if inf_todo and len(inf_todo) > 24:  # serie completa: "vs inflación" de Mi cartera, desde la primera compra
        escribir(os.path.join(ARG, "inflacion.json"), [p for p in inf_todo if p[0] >= "2015-01-01"])
    inf = inf_todo[-24:] if inf_todo else None
    out["inflacion"] = inf or previo.get("inflacion")
    ia = serie_indice("finanzas/indices/inflacionInteranual", n=1)
    out["inflacionAnual"] = ia[-1] if ia else previo.get("inflacionAnual")
    out["plazoFijo"] = plazo_fijo() or previo.get("plazoFijo")

    # BYMA en vivo: acciones y bonos
    acc = byma("arg_stocks")
    bon = byma("arg_bonds")
    print(f"data912: {len(acc)} acciones, {len(bon)} bonos")

    # Yahoo: Merval y panel líder
    yt = ["^MERV"] + [p + ".BA" for p in PANEL]
    Y = yahoo(yt)
    Y = {t: (ajustar_splits(v) if t.endswith(".BA") else v) for t, v in Y.items()}
    print(f"Yahoo: {len(Y)} series")
    for t, s in Y.items():
        escribir(os.path.join(ARG, t.replace("^", "").replace(".BA", "") + ".json"), s)

    mv = Y.get("^MERV")
    out["mervalFuente"] = "merval"
    if not mv or len(mv) < 50:
        mv = merval_solo() or merval_stooq()
        if mv:
            escribir(os.path.join(ARG, "MERV.json"), mv)
        else:
            mv = indice_panel(Y)
            if mv:
                escribir(os.path.join(ARG, "MERV.json"), mv)
                out["mervalFuente"] = "panel"
    print(f"Merval: {len(mv or [])} datos ({out['mervalFuente']})")
    ccl = None
    for d in out["dolares"]:
        if d["casa"] in ("contadoconliqui", "ccl"):
            ccl = d["v"]
    if mv:
        out["merval"] = {"v": mv[-1][1], "f": mv[-1][0], "ch": var_serie(mv), "m": var_serie(mv, 21), "a": var_serie(mv, 252),
                         "usd": mv[-1][1] / ccl if ccl and out["mervalFuente"] == "merval" else None}
    else:
        out["merval"] = previo.get("merval")

    panel = []
    for p in PANEL:
        q, s = acc.get(p), Y.get(p + ".BA")
        px = (q or {}).get("p") or (s[-1][1] if s else None)
        if not px:
            continue
        panel.append({"t": p, "n": NOMBRES.get(p, p), "sec": SECTOR.get(p, ""), "p": px,
                      "ch": (q or {}).get("ch") if (q or {}).get("ch") is not None else var_serie(s),
                      "vol": (q or {}).get("vol"), "m": var_serie(s, 21), "a": var_serie(s, 252), "adr": ADR.get(p),
                      "hist": bool(s)})
    out["panel"] = panel or previo.get("panel", [])

    bonos = []
    for sim, (nom, tipo) in BONOS.items():
        q = bon.get(sim)
        serie, fuente = historia_bono(sim)
        if serie:
            escribir(os.path.join(ARG, sim + ".json"), serie)
        px = (q or {}).get("p") or (serie[-1][1] if serie else None)
        if not px:
            continue
        bonos.append({"t": sim, "n": nom, "tipo": tipo, "p": px, "ch": (q or {}).get("ch") if q else var_serie(serie),
                      "vol": (q or {}).get("vol"), "m": var_serie(serie, 21), "hist": bool(serie), "moneda": "USD" if fuente and fuente.endswith("D") else "ARS"})
    out["bonos"] = bonos or previo.get("bonos", [])

    if not (out["dolares"] or out["panel"] or out["bonos"] or out.get("merval")):
        sys.exit("No se pudo bajar nada: se conserva el archivo anterior")
    escribir(os.path.join(DATA, "argentina.json"), out)
    print(f"argentina.json: {len(out['dolares'])} dólares, panel {len(out['panel'])}, bonos {len(out['bonos'])}, "
          f"riesgo {bool(out.get('riesgo'))}, merval {bool(out.get('merval'))}, inflación {len(out.get('inflacion') or [])}")


if __name__ == "__main__":
    main()

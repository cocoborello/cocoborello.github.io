"""Arma data/precios.json (cierres diarios desde 2023), data/dividendos.json y data/mep.json (dólar MEP).

precios.json: {"actualizado", "fechas": [...ruedas de SPY...], "cierres": {TICKER: [...alineados, null si falta...]},
               "nombres": {TICKER: "nombre corto"}}
Cierres sin ajustar por dividendos (sí por splits), igual que en la app.
"""
import re
import json
import math
import os
import sys

import requests
import yfinance as yf

INICIO = "2023-01-03"      # precios.json (para las carteras)
INICIO_VELAS = "2020-01-02"  # data/velas/<T>.json (para los gráficos)
DATA = os.path.join(os.path.dirname(__file__), "..", "data")

NOMBRES = {
    "SPY": "S&P 500 (ETF)", "QQQ": "Nasdaq 100 (ETF)", "DIA": "Dow Jones (ETF)", "IWM": "Russell 2000 (ETF)",
    "EEM": "Emergentes (ETF)", "EWZ": "Brasil (ETF)", "GLD": "Oro (ETF)", "SLV": "Plata (ETF)",
    "XLE": "Energía (ETF)", "XLF": "Financieras (ETF)", "ARKK": "ARK Innovation (ETF)",
    "AAPL": "Apple", "MSFT": "Microsoft", "GOOGL": "Alphabet (Google)", "AMZN": "Amazon", "META": "Meta",
    "NVDA": "NVIDIA", "SPCX": "SpaceX", "IBIT": "iShares Bitcoin (ETF)", "IVV": "iShares S&P 500 (ETF)", "IREN": "IREN", "TSLA": "Tesla", "NFLX": "Netflix", "AMD": "AMD", "INTC": "Intel", "AVGO": "Broadcom",
    "TSM": "TSMC", "QCOM": "Qualcomm", "MU": "Micron", "ORCL": "Oracle", "CRM": "Salesforce", "ADBE": "Adobe",
    "PYPL": "PayPal", "SHOP": "Shopify", "UBER": "Uber", "SPOT": "Spotify", "PLTR": "Palantir",
    "COIN": "Coinbase", "MSTR": "Strategy (MicroStrategy)", "MELI": "MercadoLibre", "NU": "Nu Holdings",
    "BABA": "Alibaba", "JD": "JD.com", "PDD": "PDD (Temu)", "KO": "Coca-Cola", "PEP": "PepsiCo",
    "MCD": "McDonald's", "WMT": "Walmart", "COST": "Costco", "PG": "Procter & Gamble", "JNJ": "Johnson & Johnson",
    "PFE": "Pfizer", "MRK": "Merck", "ABBV": "AbbVie", "LLY": "Eli Lilly", "UNH": "UnitedHealth", "V": "Visa",
    "MA": "Mastercard", "JPM": "JPMorgan", "BAC": "Bank of America", "GS": "Goldman Sachs", "C": "Citigroup",
    "WFC": "Wells Fargo", "BRK.B": "Berkshire Hathaway", "XOM": "ExxonMobil", "CVX": "Chevron", "DIS": "Disney",
    "NKE": "Nike", "SBUX": "Starbucks", "BA": "Boeing", "CAT": "Caterpillar", "GE": "GE Aerospace", "T": "AT&T",
    "VZ": "Verizon", "YPF": "YPF", "GGAL": "Grupo Galicia", "BMA": "Banco Macro", "PAM": "Pampa Energía",
    "TGS": "Transportadora Gas del Sur", "CEPU": "Central Puerto", "VIST": "Vista Energy", "LOMA": "Loma Negra",
    "SUPV": "Grupo Supervielle", "CRESY": "Cresud", "IRS": "IRSA", "TEO": "Telecom Argentina", "EDN": "Edenor",
    "BBAR": "BBVA Argentina",
}


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def escribir(nombre, obj):
    with open(os.path.join(DATA, nombre), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def yahoo(t):
    return t.replace(".", "-")


def main():
    universo = list(NOMBRES)
    cartera = leer("cartera.json", {})
    extra = leer("extra.json", [])
    demanda = leer("tickers-demanda.json", [])  # tickers de las carteras de los suscriptos (lista anónima)
    if isinstance(demanda, dict):
        demanda = demanda.get("tickers", [])
    for t in [e.get("t") for e in cartera.get("entradas", [])] + list(extra) + list(demanda)[:150]:
        t = str(t or "").upper().strip()
        if t and len(t) <= 10 and re.fullmatch(r"[A-Z0-9^][A-Z0-9.\-=^]*", t) and t not in universo:
            universo.append(t)

    df = yf.download([yahoo(t) for t in universo], start=INICIO_VELAS, interval="1d", auto_adjust=False,
                     actions=True, group_by="ticker", threads=True, progress=False)
    if df is None or df.empty:
        sys.exit("Yahoo no devolvió datos")

    def serie(t):
        try:
            s = df[yahoo(t)]["Close"].dropna()
        except KeyError:
            return {}
        return {d.strftime("%Y-%m-%d"): float(v) for d, v in s.items() if v and not math.isnan(v) and d.strftime("%Y-%m-%d") >= INICIO}

    spy = serie("SPY")
    if len(spy) < 200:
        sys.exit("Faltan datos de SPY; no se toca nada")
    fechas = sorted(spy)
    cierres, nombres, faltan = {}, {}, []
    for t in universo:
        s = serie(t)
        if len(s) < 5:
            faltan.append(t)
            continue
        cierres[t] = [round(s[d], 2) if d in s else None for d in fechas]
        nombres[t] = NOMBRES.get(t) or t
    for t in nombres:
        if t not in NOMBRES:
            try:
                nombres[t] = (yf.Ticker(yahoo(t)).info.get("shortName") or t)[:40]
            except Exception:  # noqa: BLE001 - el nombre es opcional
                pass

    escribir("precios.json", {"actualizado": fechas[-1], "fechas": fechas, "cierres": cierres, "nombres": nombres})

    # velas diarias completas para los gráficos: data/velas/<TICKER>.json
    os.makedirs(os.path.join(DATA, "velas"), exist_ok=True)
    for t in cierres:
        try:
            x = df[yahoo(t)].dropna(subset=["Open", "High", "Low", "Close"])
        except KeyError:
            continue
        v = {"t": [], "o": [], "h": [], "l": [], "c": [], "v": []}
        for d, r in x.iterrows():
            if r["Close"] <= 0:
                continue
            v["t"].append(d.strftime("%Y-%m-%d"))
            for k, col in (("o", "Open"), ("h", "High"), ("l", "Low"), ("c", "Close")):
                v[k].append(round(float(r[col]), 4 if r["Close"] < 10 else 2))
            vol = r.get("Volume")
            v["v"].append(int(vol) if vol == vol and vol is not None else 0)
        if len(v["t"]) > 20:
            escribir(os.path.join("velas", t + ".json"), v)
    print(f"velas: {len(cierres)} tickers desde {INICIO_VELAS}")

    # dividendos por acción (fecha ex-dividendo, monto bruto en US$), solo de los tickers con precios
    divs = {}
    for t in cierres:
        try:
            d = df[yahoo(t)]["Dividends"].dropna()
        except KeyError:
            continue
        lst = [[k.strftime("%Y-%m-%d"), round(float(v), 4)] for k, v in d.items() if v and not math.isnan(v) and v > 0]
        if lst:
            divs[t] = lst
    escribir("dividendos.json", {"actualizado": fechas[-1], "div": divs})
    print(f"dividendos.json: {len(divs)} tickers con dividendos")
    print(f"precios.json: {len(cierres)} tickers, {len(fechas)} ruedas, último cierre {fechas[-1]}")
    if faltan:
        print("Sin datos:", ", ".join(faltan))

    try:
        r = requests.get("https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa", timeout=30)
        r.raise_for_status()
        mep = [{"fecha": x["fecha"][:10], "venta": x["venta"]} for x in r.json()
               if x.get("fecha", "") >= "2022-12-01" and x.get("venta")]
        if len(mep) > 100:
            escribir("mep.json", mep)
            print(f"mep.json: {len(mep)} días, último {mep[-1]['fecha']}")
    except Exception as e:  # noqa: BLE001 - el MEP es opcional
        print("No se pudo bajar el MEP:", e)
    # dólar contado con liquidación: es el que usa el precio de los CEDEAR (sirve para deducir su ratio)
    try:
        r = requests.get("https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui", timeout=30)
        r.raise_for_status()
        ccl = [{"fecha": x["fecha"][:10], "venta": x["venta"]} for x in r.json()
               if x.get("fecha", "") >= "2022-12-01" and x.get("venta")]
        if len(ccl) > 100:
            escribir("ccl.json", ccl)
            print(f"ccl.json: {len(ccl)} días, último {ccl[-1]['fecha']}")
    except Exception as e:  # noqa: BLE001 - el CCL es opcional
        print("No se pudo bajar el CCL:", e)


if __name__ == "__main__":
    main()

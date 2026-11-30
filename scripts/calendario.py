"""Arma data/calendario.json: próximas fechas de presentación de resultados y de dividendos
de los activos de la app (y de los que piden los suscriptos al email), desde Yahoo Finance.

Formato: {"actualizado": "AAAA-MM-DD", "ev": {"AAPL": {"r": "2027-01-29", "ex": "2026-11-10", "pago": "2026-11-13", "div": 0.26}}}
  r = próxima presentación de resultados · ex = fecha ex-dividendo · pago = fecha de pago · div = último dividendo por acción (US$)
Si Yahoo no responde para un activo, se conserva lo que había (el calendario cambia poco)."""
import re
import datetime as dt
import json
import os
import time

import yfinance as yf

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
ETF = {"SPY", "QQQ", "DIA", "IWM", "EEM", "EWZ", "GLD", "SLV", "XLE", "XLF", "ARKK"}


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def fecha(x):
    """Yahoo devuelve date, datetime, Timestamp o listas de ellos."""
    if isinstance(x, (list, tuple)):
        x = [y for y in x if y is not None]
        x = min(x) if x else None
    if x is None:
        return None
    try:
        return x.strftime("%Y-%m-%d")
    except AttributeError:
        s = str(x)[:10]
        return s if len(s) == 10 and s[4] == "-" else None


def main():
    precios = leer("precios.json", {})
    divs = leer("dividendos.json", {}).get("div", {})
    demanda = leer("tickers-demanda.json", [])
    if isinstance(demanda, dict):
        demanda = demanda.get("tickers", [])
    previo = leer("calendario.json", {}).get("ev", {})
    demanda = [str(t).upper() for t in demanda if t and re.fullmatch(r"[A-Z0-9^][A-Z0-9.\-=^]{0,14}", str(t).upper())]
    tickers = list(dict.fromkeys(list(precios.get("cierres", {})) + demanda))
    hoy = dt.date.today().isoformat()
    ev, ok = {}, 0
    for t in tickers:
        y = t.replace(".", "-")
        e = {}
        try:
            cal = yf.Ticker(y).calendar or {}
            if t not in ETF:
                r = fecha(cal.get("Earnings Date"))
                if r and r >= hoy:
                    e["r"] = r
            ex, pago = fecha(cal.get("Ex-Dividend Date")), fecha(cal.get("Dividend Date"))
            if ex:
                e["ex"] = ex
            if pago:
                e["pago"] = pago
            ok += 1
        except Exception:  # noqa: BLE001 - un activo sin datos no frena el resto
            e = dict(previo.get(t, {}))
        if divs.get(t):
            e["div"] = divs[t][-1][1]
        # se descartan fechas viejas (más de 30 días)
        lim = (dt.date.today() - dt.timedelta(days=30)).isoformat()
        e = {k: v for k, v in e.items() if k == "div" or (isinstance(v, str) and v >= lim)}
        if any(k != "div" for k in e):
            ev[t] = e
        time.sleep(0.25)
    if ok == 0 and previo:
        print("Yahoo no respondió: se conserva el calendario anterior")
        return
    with open(os.path.join(DATA, "calendario.json"), "w", encoding="utf-8") as f:
        json.dump({"actualizado": hoy, "ev": ev}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"calendario.json: {len(ev)} activos con eventos ({ok} de {len(tickers)} consultados)")


if __name__ == "__main__":
    main()

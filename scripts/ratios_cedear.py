"""Ratios de TODOS los CEDEARs que cotizan en BYMA, sacados del mercado (data912).

Ratio = cuántos CEDEARs equivalen a 1 acción de EE. UU. Hay programas "al revés" donde 1 CEDEAR = varias acciones
(ABEV, ARCO, CAAP…): ahí el ratio es menor que 1 (1/3, 1/2…).

Cómo se calcula: precio de la acción en EE. UU. ÷ (precio del CEDEAR en pesos ÷ dólar CCL). No se usa la especie D
(en dólares MEP): la brecha MEP/CCL corre el resultado un 5-8 %. El resultado se redondea al ratio de la lista más cercano, y solo se acepta si cae a menos
del 6 % (si no, el dato del día es dudoso y queda el ratio que ya teníamos).

Uso: python scripts/ratios_cedear.py   → escribe data/ratios.json {"actualizado", "r": {T: ratio}}
"""
import json
import math
import os
import time

import requests

DATA = os.path.join(os.path.dirname(__file__), "..", "data")
UA = {"User-Agent": "Mozilla/5.0 (nasper data bot)"}
LISTA = [0.1, 0.125, 0.2, 0.25, 1 / 3, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32,
         33, 34, 35, 36, 39, 40, 42, 44, 45, 46, 48, 50, 52, 55, 56, 58, 60, 64, 65, 66, 70, 72, 75, 80, 90, 96, 100, 105, 108, 110,
         120, 125, 144, 150, 160, 180, 200, 210, 216, 240, 250, 300, 360, 400, 500, 600, 700, 750, 800, 1000]
TOL = 0.06
ALIAS = {"BRKB": "BRK.B", "DISN": "DIS", "NOKA": "NOK"}  # código en BYMA → ticker en EE. UU.


def leer(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def vivo(tipo):
    r = requests.get("https://data912.com/live/" + tipo, headers=UA, timeout=40)
    r.raise_for_status()
    return {x["symbol"]: x for x in r.json() if isinstance(x, dict) and x.get("symbol")}


def ccl():
    arg = leer(os.path.join(DATA, "argentina.json"), {})
    for d in arg.get("dolares", []):
        if d.get("casa") == "contadoconliqui" and d.get("v"):
            return float(d["v"])
    h = leer(os.path.join(DATA, "ccl.json"), [])
    return float(h[-1][1]) if isinstance(h, list) and h and isinstance(h[-1], list) else None


def main():
    ruta = os.path.join(DATA, "ratios.json")
    viejo = leer(ruta, {}).get("r", {})
    try:
        ced, usa = vivo("arg_cedears"), vivo("usa_stocks")
        try:
            for t, x in vivo("usa_adrs").items():  # ADR (NGG, KB, MFG…): no vienen en usa_stocks
                usa.setdefault(t, x)
        except Exception:  # noqa: BLE001
            pass
    except Exception as e:  # noqa: BLE001
        print("No se pudo leer data912:", e)
        return
    k = ccl()
    # ETF y lo que data912 no trae de EE. UU.: el último precio de la base amplia (vivo.json) o el cierre de precios.json
    try:
        extra = requests.get("https://raw.githubusercontent.com/cocoborello/cocoborello.github.io/datos/vivo.json", headers=UA, timeout=40).json().get("p", {})
    except Exception:  # noqa: BLE001
        extra = {}
    for t, v in (leer(os.path.join(DATA, "precios.json"), {}).get("cierres") or {}).items():
        if isinstance(v, list) and v and isinstance(v[-1], (int, float)):
            extra.setdefault(t, v[-1])
    for t, v in extra.items():
        if t not in usa and isinstance(v, (int, float)) and v > 0:
            usa[t] = {"c": v}
    bases = [t for t in ced if not (t[-1] in "DC" and t[:-1] in ced)]
    nuevo, dudosos = {}, []
    for t in bases:
        us = (usa.get(ALIAS.get(t, t)) or {}).get("c") or 0
        if not us > 0:
            continue
        p = (ced[t] or {}).get("c") or 0
        e = us / (p / k) if p > 0 and k else None
        if not e:
            continue
        r = min(LISTA, key=lambda x: abs(math.log(e / x)))
        if abs(math.log(e / r)) <= TOL:
            nuevo[t] = round(r, 6)
        else:
            dudosos.append(f"{t}≈{e:.2f}")
    if len(nuevo) < 100:
        print("Muy pocos ratios hoy:", len(nuevo), "(no se toca el archivo)")
        return
    # un ratio que cambia de un día para el otro solo se acepta si se repite (split o cambio de programa)
    pend = leer(ruta, {}).get("pend", {})
    final, pend2 = dict(viejo), {}
    for t, r in nuevo.items():
        if t not in viejo or abs(math.log(viejo[t] / r)) < 0.01 or pend.get(t) == r:
            final[t] = r
        else:
            pend2[t] = r
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump({"actualizado": time.strftime("%Y-%m-%d"), "r": dict(sorted(final.items())), "pend": pend2}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"ratios: {len(final)} ({len(nuevo)} confirmados hoy) · dudosos: {', '.join(dudosos[:40])}")


if __name__ == "__main__":
    main()

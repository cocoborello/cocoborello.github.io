"""Renta fija en pesos (LECAP / BONCAP) y BOPREAL, para la solapa Argentina.

· LECAP y BONCAP: ArgentinaDatos publica precio, TEA y días al vencimiento de cada letra. De ahí sale cuánto paga
  al vencimiento cada 100 nominales (pago final = precio × (1 + TEA)^(días/365)); con ese pago final la app
  recalcula TNA, TEA y TEM con el precio en vivo de data912.
· BOPREAL: precio de la especie en dólares (D) de data912; las condiciones están en bonos.js (ficha de BYMA).

Escribe data/rentafija.json: {"actualizado", "letras": [{t, venc, vf, p, tea, tem, tna, dias}], "bopreal": [{t, p, ch, vol}]}
Uso: python scripts/letras.py
"""
import datetime as dt
import json
import os
import re

import requests

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
UA = {"User-Agent": "Mozilla/5.0 (cartera-coco data bot)"}
BOPREAL = ["BPA7D", "BPB7D", "BPC7D", "BPD7D", "BPA8D", "BPB8D"]


def num(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def main():
    out = {"actualizado": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "letras": [], "bopreal": []}
    try:
        j = requests.get("https://api.argentinadatos.com/v1/finanzas/letras", headers=UA, timeout=30).json()
        for x in j.get("letras") or []:
            t, p, tea, dias, venc = x.get("ticker"), num(x.get("precioArs")), num(x.get("teaPorcentaje")), num(x.get("diasAlVencimiento")), (x.get("fechaVencimiento") or "")[:10]
            # solo letras capitalizables a tasa fija (S… = LECAP, T… = BONCAP); se descartan las que siguen al dólar o a la inflación
            if not t or not re.match(r"^[ST]\d{2}[A-Z]\d$", t) or not (p and tea is not None and dias and dias > 0 and venc):
                continue
            if (num(x.get("temPorcentaje")) or 0) < 0.5:  # tasa casi nula: no es una letra a tasa fija comparable
                continue
            vf = p * (1 + tea / 100) ** (dias / 365)
            out["letras"].append({"t": t, "venc": venc, "vf": round(vf, 4), "p": p, "tea": tea / 100, "tem": (num(x.get("temPorcentaje")) or 0) / 100,
                                  "tna": (num(x.get("tnaPorcentaje")) or 0) / 100, "dias": int(dias), "vol": num(x.get("volumenEfectivoArs"))})
    except (requests.RequestException, ValueError) as e:
        print("Sin letras de ArgentinaDatos:", e)
    try:
        todos = []
        for e in ("arg_bonds", "arg_corp", "arg_notes"):
            a = requests.get(f"https://data912.com/live/{e}", headers=UA, timeout=30).json()
            todos += [x for x in a if isinstance(x, dict)]
        P = {x.get("symbol"): x for x in todos}
        for t in BOPREAL:
            x = P.get(t)
            if x and num(x.get("c")):
                out["bopreal"].append({"t": t, "p": num(x["c"]), "ch": (num(x.get("pct_change")) or 0) / 100, "vol": num(x.get("v"))})
    except (requests.RequestException, ValueError) as e:
        print("Sin precios de BOPREAL:", e)
    if not out["letras"] and not out["bopreal"]:
        print("Sin datos: no se escribe nada.")
        return
    out["letras"].sort(key=lambda x: x["venc"])
    with open(os.path.join(DATA, "rentafija.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"rentafija.json: {len(out['letras'])} letras, {len(out['bopreal'])} BOPREAL")
    for x in out["letras"]:
        print(f"  {x['t']} vence {x['venc']} precio {x['p']} TEM {x['tem']:.4f} pago final {x['vf']:.2f}")


if __name__ == "__main__":
    main()

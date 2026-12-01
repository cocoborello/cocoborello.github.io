"""Renta fija en pesos (LECAP / BONCAP) y BOPREAL, para la solapa Argentina.

· LECAP y BONCAP: ArgentinaDatos publica precio, TEA y días al vencimiento de cada letra. De ahí sale cuánto paga
  al vencimiento cada 100 nominales (pago final = precio × (1 + TEA)^(días/365)); con ese pago final la app
  recalcula TNA, TEA y TEM con el precio en vivo de data912.
· BOPREAL: precio de la especie en dólares (D) de data912; las condiciones están en bonos.js (ficha de BYMA).

· Bonos CER cero cupón (TZX…): pagan 100 × CER al vencimiento ÷ CER de emisión. El CER sigue al índice UVA
  (ArgentinaDatos), así que la base es la UVA de 10 días hábiles antes de la emisión (ficha de BYMA).
· Letras dollar linked (D…): pagan en pesos el valor nominal en dólares al tipo de cambio oficial mayorista (A3500).
Escribe data/rentafija.json: {"actualizado", "letras": [...], "bopreal": [...], "uva": valor de hoy, "a3500": mayorista,
                              "cer": [{t, n, venc, base, p}], "dl": [{t, n, venc, p}]}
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
    # ----- CER (cero cupón) y dollar linked -----
    FICHA = "https://open.bymadata.com.ar/vanoms-be-core/rest/api/bymadata/free/bnown/fichatecnica/especies/general"
    try:
        uva = requests.get("https://api.argentinadatos.com/v1/finanzas/indices/uva", headers=UA, timeout=40).json()
        U = {x["fecha"]: x["valor"] for x in uva if isinstance(x, dict) and x.get("valor")}
        fechas_u = sorted(U)
        out["uva"] = U[fechas_u[-1]] if fechas_u else None
        out["uva_f"] = fechas_u[-1] if fechas_u else None
    except (requests.RequestException, ValueError, KeyError) as e:
        U, fechas_u = {}, []
        print("Sin UVA:", e)
    try:
        m = [x for x in requests.get("https://dolarapi.com/v1/dolares", headers=UA, timeout=30).json() if x.get("casa") == "mayorista"]
        out["a3500"] = num(m[0].get("venta")) if m else None
    except (requests.RequestException, ValueError) as e:
        print("Sin dólar mayorista:", e)

    def uva_en(fecha):  # UVA del día (o el último anterior)
        ant = [f for f in fechas_u if f <= fecha]
        return U[ant[-1]] if ant else None

    def habiles_antes(fecha, n):
        d = dt.date.fromisoformat(fecha)
        while n:
            d -= dt.timedelta(days=1)
            if d.weekday() < 5:
                n -= 1
        return d.isoformat()

    # el CER de estos bonos es el de 10 días hábiles antes: el valor de hoy se calcula con esa UVA
    out["uva_lag"] = uva_en(habiles_antes(dt.date.today().isoformat(), 10)) if fechas_u else None
    out["cer"], out["dl"] = [], []
    try:
        lista = []
        for e in ("arg_bonds", "arg_notes"):
            lista += [x for x in requests.get(f"https://data912.com/live/{e}", headers=UA, timeout=30).json() if isinstance(x, dict)]
        cand = [x for x in lista if re.match(r"^(TZX[A-Z0-9]{2,3}|D\d{2}[A-Z]\d)$", str(x.get("symbol", ""))) and (num(x.get("c")) or 0) > 5]
        cand.sort(key=lambda x: -(num(x.get("v")) or 0))
        for x in cand[:24]:
            t = x["symbol"]
            try:
                f = ((requests.post(FICHA, headers={**UA, "Content-Type": "application/json"}, json={"symbol": t}, timeout=25).json() or {}).get("data") or [None])[0]
            except (requests.RequestException, ValueError):
                f = None
            if not f:
                continue
            venc, emi = (f.get("fechaVencimiento") or "")[:10], (f.get("fechaEmision") or "")[:10]
            if not venc or venc <= dt.date.today().isoformat():
                continue
            nom = (f.get("denominacion") or "").strip().capitalize()[:90]
            if t.startswith("TZX"):
                base = uva_en(habiles_antes(emi, 10)) if emi else None
                if base:
                    out["cer"].append({"t": t, "n": nom, "venc": venc, "emision": emi, "base": base, "p": num(x["c"]), "ch": (num(x.get("pct_change")) or 0) / 100})
            else:
                out["dl"].append({"t": t, "n": nom, "venc": venc, "p": num(x["c"]), "ch": (num(x.get("pct_change")) or 0) / 100})
    except (requests.RequestException, ValueError) as e:
        print("Sin bonos CER / dollar linked:", e)
    out["cer"].sort(key=lambda x: x["venc"]); out["dl"].sort(key=lambda x: x["venc"])
    print(f"CER: {len(out['cer'])} · dollar linked: {len(out['dl'])} · UVA {out.get('uva')} · A3500 {out.get('a3500')}")
    for x in out["cer"] + out["dl"]:
        print("  ", x["t"], x["venc"], x["p"], x.get("base"), x["n"][:60])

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

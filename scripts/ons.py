"""Obligaciones negociables (ON) en dólares: condiciones de emisión para calcular TIR, paridad y flujo de fondos.

Toma las ON en dólares más operadas en BYMA (precios de data912), pide su ficha técnica a BYMA Data
(emisor, tasa, frecuencia de pago, emisión, vencimiento y forma de amortización, en texto) y la convierte en un
cronograma. Solo marca "ok" las que se pudieron leer con certeza: tasa fija, frecuencia y amortización
(al vencimiento, en cuotas iguales o con porcentajes explícitos que suman 100 %).

Escribe data/ons.json: {"actualizado", "ons": [{t, base, emisor, clase, tasa, frec, emision, venc, amort: [[fecha, %]],
                                                  interes_txt, amort_txt, ok, motivo}]}
Las fichas ya leídas se reutilizan (cambian muy poco); solo se piden las nuevas.
Uso: python scripts/ons.py [cantidad]
"""
import datetime as dt
import json
import os
import re
import sys
import time

import requests

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
UA = {"User-Agent": "Mozilla/5.0 (cartera-coco data bot)", "Content-Type": "application/json"}
FICHA = "https://open.bymadata.com.ar/vanoms-be-core/rest/api/bymadata/free/bnown/fichatecnica/especies/general"
NUM = {"una": 1, "un": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7, "ocho": 8, "nueve": 9, "diez": 10,
       "once": 11, "doce": 12, "catorce": 14, "dieciseis": 16, "dieciséis": 16, "veinte": 20}
FREC = [("mensual", 12), ("trimestral", 4), ("semestral", 2), ("anual", 1)]


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def fecha(txt):
    m = re.search(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})", txt or "")
    if not m:
        return None
    try:
        return dt.date(int(m.group(3)), int(m.group(2)), int(m.group(1))).isoformat()
    except ValueError:
        return None


def mas_meses(iso, meses):
    d = dt.date.fromisoformat(iso)
    m = d.month - 1 + meses
    y, m = d.year + m // 12, m % 12 + 1
    for dia in (d.day, 30, 29, 28):
        try:
            return dt.date(y, m, dia).isoformat()
        except ValueError:
            continue
    return None


def numero(palabra):
    p = palabra.lower()
    return int(p) if p.isdigit() else NUM.get(p)


def interes(txt):
    """(tasa anual, pagos por año) o (None, motivo)."""
    t = re.sub(r"\s+", " ", (txt or "").lower())
    if not t:
        return None, "sin dato de interés"
    if re.search(r"badlar|variable|sofr|tamar|cer\b|uva|margen", t):
        return None, "tasa variable"
    m = re.search(r"(\d{1,2}(?:[.,]\d{1,4})?)\s*%", t)
    if not m:
        return None, "sin tasa"
    tasa = float(m.group(1).replace(",", ".")) / 100
    frec = next((n for k, n in FREC if k in t), None)
    # la mayoría de las fichas solo dice "FIJO DE 7%": casi todas las ON en dólares pagan cada 6 meses
    return (tasa, frec or 2, frec is None), None


def amortizacion(txt, venc):
    """lista [[fecha, %]] o (None, motivo)."""
    t = re.sub(r"\s+", " ", (txt or "").lower().replace("í", "i").replace("ú", "u"))
    t = t.split("la totalidad de las condiciones")[0]
    if not t.strip():
        return None, "sin forma de amortización"
    if (re.search(r"al vencimiento|integramente|integra|en un solo pago|bullet|unico pago", t) and "cuotas" not in t):
        return [[venc, 100.0]], None
    m = re.search(r"(?:en\s+)?(\w+)\s+cuotas\s+(\w+)", t)
    if not m:
        return None, "amortización no reconocida"
    n = numero(m.group(1))
    per = next((12 // k for k, k2 in [(1, "anual"), (2, "semestral"), (4, "trimestral"), (12, "mensual")] if k2 in t), None)
    inicio = fecha(t)
    if not n or not per:
        return None, "amortización no reconocida"
    if not inicio:  # sin fecha de inicio: si son cuotas que terminan al vencimiento, se cuentan hacia atrás
        inicio = mas_meses(venc, -per * (n - 1))
    # porcentajes explícitos: "dos del 20% y la ultima del 60%"
    pcts = []
    for cant, p in re.findall(r"(\w+)\s+(?:cuotas\s+)?(?:del|de|por el|equivalentes? al)\s+(\d{1,3}(?:[.,]\d+)?)\s*%", t):
        k = numero(cant) or (1 if cant in ("ultima", "primera", "segunda", "tercera", "cuarta", "restante") else None)
        if k:
            pcts += [float(p.replace(",", "."))] * k
    if pcts and len(pcts) == n and abs(sum(pcts) - 100) < 0.6:
        cuotas = pcts
    elif "iguales" in t or not pcts:
        cuotas = [100.0 / n] * n
    else:
        return None, "porcentajes de amortización no reconocidos"
    fechas = [mas_meses(inicio, per * i) for i in range(n)]
    if fechas[-1] and abs((dt.date.fromisoformat(fechas[-1]) - dt.date.fromisoformat(venc)).days) > 20:
        return None, "las cuotas no terminan al vencimiento"
    return [[f, round(c, 4)] for f, c in zip(fechas, cuotas)], None


def ficha(base):
    for sim in (base + "O", base + "D"):
        try:
            r = requests.post(FICHA, headers=UA, json={"symbol": sim}, timeout=25)
            d = (r.json() or {}).get("data") or []
            if d:
                return d[0]
        except (requests.RequestException, ValueError):
            pass
        time.sleep(0.4)
    return None


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 80
    previo = {x["base"]: x for x in leer("ons.json", {}).get("ons", [])}
    try:
        corp = requests.get("https://data912.com/live/arg_corp", headers=UA, timeout=30).json()
    except (requests.RequestException, ValueError) as e:
        sys.exit(f"Sin lista de ON: {e}")
    # especie D (dólar MEP, cada 100 nominales); las más operadas
    d = [x for x in corp if isinstance(x, dict) and str(x.get("symbol", "")).endswith("D") and (x.get("c") or 0) > 20 and (x.get("c") or 0) < 200]
    d.sort(key=lambda x: -(x.get("v") or 0))
    out, vistos = [], set()
    for x in d:
        base = x["symbol"][:-1]
        if base in vistos:
            continue
        vistos.add(base)
        if len(out) >= n:
            break
        if base in previo and previo[base].get("ficha_ok"):
            o = {k: v for k, v in previo[base].items() if k not in ("tasa", "frec", "frec_est", "amort", "ok", "motivo")}
            o["t"] = x["symbol"]
            if o["venc"] < dt.date.today().isoformat():
                continue
        else:
            f = ficha(base)
            if not f:
                continue
            venc = (f.get("fechaVencimiento") or "")[:10]
            if not venc or venc < dt.date.today().isoformat():
                continue
            o = {"t": x["symbol"], "base": base, "emisor": (f.get("emisor") or "").strip(), "clase": (f.get("denominacion") or "").strip(),
                 "emision": (f.get("fechaEmision") or "")[:10], "venc": venc, "moneda": f.get("moneda") or "",
                 "interes_txt": (f.get("interes") or "").strip()[:200], "amort_txt": (f.get("formaAmortizacion") or "").split("La totalidad")[0].strip()[:300],
                 "isin": f.get("codigoIsin") or "", "ficha_ok": True}
        venc = o["venc"]
        o.update(p=x.get("c"), ch=(x["pct_change"] / 100 if isinstance(x.get("pct_change"), (int, float)) else None), vol=x.get("v"))  # último precio (la app lo actualiza en vivo)
        i, mot = interes(o["interes_txt"])
        a, mot2 = amortizacion(o["amort_txt"], venc) if i else (None, None)
        if i and a:
            o.update(tasa=i[0], frec=i[1], frec_est=i[2], amort=a, ok=True)
        else:
            o.update(ok=False, motivo=mot or mot2)
        out.append(o)
    ok = sum(1 for o in out if o.get("ok"))
    with open(os.path.join(DATA, "ons.json"), "w", encoding="utf-8") as fh:
        json.dump({"actualizado": dt.date.today().isoformat(), "ons": out}, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"ons.json: {len(out)} ON ({ok} con cronograma completo)")
    for o in out:
        if not o.get("ok"):
            print("  sin cronograma:", o["t"], o.get("emisor"), "·", o.get("motivo"))


if __name__ == "__main__":
    main()

"""Base ampliada para Gráficos y Fundamentales: S&P 500, S&P 400, todo el Nasdaq (Global Select y Global Market),
ADRs, ETF y las acciones argentinas de BYMA (como ALUA.BA), ~3.000 en total.

Arma, en la carpeta que se le pasa (rama "datos" del repo):
  universo.json         {"actualizado", "t": [...], "p": [principales, para los precios en vivo], "nombres": {T: nombre}}
  velas/<T>.json        velas diarias desde 2020 (mismo formato que data/velas)
  fund/<T>.json         fundamentales (mismo formato que data/fund), ~200 por día, los más viejos primero
  fund-estado.json      {T: "YYYY-MM-DD"} de la última actualización de cada fundamental

Uso: python scripts/universo_amplio.py <carpeta_salida> [cantidad_fundamentales]
"""
import io
import json
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import pandas as pd
import requests
import yfinance as yf

sys.path.insert(0, os.path.dirname(__file__))
from fundamentales import uno  # noqa: E402

INICIO = "2020-01-02"
UA = {"User-Agent": "Mozilla/5.0 (cartera-coco data bot)"}

ADRS = """TSM ASML NVO AZN SAP SONY TM HMC NVS GSK SNY UL DEO BUD BP SHEL TTE RIO BHP VALE PBR ITUB BBD ABEV ERJ SID GGB
CX AMX BABA JD PDD BIDU NIO XPEV LI BILI TCOM NTES BEKE YUMC ZTO TME VIPS IQ FUTU TAL EDU HTHT
NU MELI SE SHOP SPOT GLOB STNE PAGS XP INTR DLO ARCO CAAP DESP CRESY IRS TEO EDN BBAR LOMA SUPV CEPU TGS PAM YPF GGAL BMA VIST
INFY WIT HDB IBN RDY ING SAN BBVA DB UBS CS BCS LYG HSBC MUFG SMFG NMR ORAN VOD TEF E ENB SU CNQ CVE TRP CP CNI BAM BN
RY TD BNS BMO CM MFC SLF NTR GOLD NEM AEM KGC WPM FNV PAAS AG HL CDE B SBSW GFI AU HMY CCJ UEC NXE DNN
SQM ALB LAC MP ARM SNOW PLTR RKLB COIN HOOD SOFI AFRM UPST RIVN LCID SMCI MSTR MARA RIOT CLSK HUT BITF CIFR IREN WULF
DKNG RBLX U PATH AI SOUN IONQ RGTI QBTS ASTS LUNR ACHR JOBY OKLO SMR NNE CEG VST TLN GEV
NET CRWD ZS DDOG MDB OKTA TEAM HUBS ZM DOCU TWLO ROKU PINS SNAP LYFT DASH ABNB UBER CVNA CHWY ETSY W EBAY
PYPL SQ XYZ TOST BILL FOUR GPN FI FIS INTU ADSK WDAY NOW PANW FTNT CHKP CYBR S TENB QLYS
BYND OPEN CHPT PLUG FCEL BLNK RUN ENPH SEDG FSLR NOVA SPWR AMC GME BB NOK ERIC""".split()

ETFS = """SPY VOO IVV VTI QQQ QQQM DIA IWM IJH IJR MDY VTV VUG SCHD VYM DGRO VIG NOBL RSP SPLG
EEM VWO IEMG EFA VEA IEFA EWZ EWW EWJ EWG EWU FXI MCHI KWEB INDA EWT EWY ARGT
XLK XLF XLE XLV XLY XLP XLI XLB XLU XLRE XLC SMH SOXX IGV SKYY HACK CIBR IBB XBI ITB XHB KRE KBE
GLD IAU SLV GDX GDXJ SIL USO UNG DBC PDBC CPER URA URNM LIT TAN ICLN
TLT IEF SHY BND AGG LQD HYG JNK TIP SGOV BIL EMB
ARKK ARKW ARKG ARKF BITO IBIT FBTC GBTC ETHA ETHE
TQQQ SQQQ SPXL SPXS SOXL SOXS UPRO SSO QLD UVXY VXX SVXY""".split()


def wiki(url, col_sym, col_name):
    try:
        html = requests.get(url, headers=UA, timeout=30).text
        for tb in pd.read_html(io.StringIO(html)):
            cols = [str(c) for c in tb.columns]
            if col_sym in cols:
                nom = col_name if col_name in cols else None
                return {str(r[col_sym]).strip().replace("-", "."): (str(r[nom]).strip() if nom else "") for _, r in tb.iterrows() if isinstance(r[col_sym], str)}
    except Exception as e:  # noqa: BLE001
        print("No se pudo leer", url, e)
    return {}


def nasdaq():
    """Acciones comunes del Nasdaq (Global Select y Global Market; sin ETF, warrants, units, derechos ni preferidas)."""
    try:
        txt = requests.get("https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt", headers=UA, timeout=30).text
    except Exception as e:  # noqa: BLE001
        print("No se pudo leer la lista del Nasdaq", e)
        return {}
    out = {}
    for linea in txt.splitlines()[1:]:
        c = linea.split("|")
        if len(c) < 8 or c[3] != "N" or c[6] != "N" or c[2] not in ("Q", "G") or c[4] not in ("N", ""):
            continue
        nom = c[1]
        if any(x in nom for x in ("Warrant", "Unit", "Right", "Preferred", "Depositary Shares, each", "Notes", "Debenture")):
            continue
        out[c[0].strip()] = nom.split(" - ")[0].strip()
    print(f"Nasdaq: {len(out)} acciones")
    return out


def argentinas():
    """Acciones de BYMA (panel líder y general) con su ticker de Yahoo: ALUA.BA, GGAL.BA..."""
    try:
        a = requests.get("https://data912.com/live/arg_stocks", headers=UA, timeout=30).json()
    except Exception as e:  # noqa: BLE001
        print("No se pudo leer la lista de BYMA", e)
        return {}
    return {f"{x['symbol']}.BA": "" for x in a if isinstance(x, dict) and str(x.get("symbol", "")).isalnum() and 2 <= len(str(x["symbol"])) <= 6}


# CEDEARs cuyo código en BYMA no es el de EE. UU. (igual que ALIAS en importar.js)
ALIAS_CEDEAR = {"BRKB": "BRK.B", "DISN": "DIS", "NOKA": "NOK", "AKOBD": "AKO.B"}


def cedears():
    """TODOS los CEDEARs que cotizan en BYMA, con su ticker de EE. UU., para que cualquier CEDEAR que alguien tenga
    tenga historial (antes salían solo los de las listas de arriba y un archivo con, por ejemplo, AAP o RACE decía
    "no encontré su precio"). Los de Brasil (PETR3, VALE3…) no cotizan en EE. UU. y quedan afuera."""
    try:
        a = requests.get("https://data912.com/live/arg_cedears", headers=UA, timeout=30).json()
    except Exception as e:  # noqa: BLE001
        print("No se pudo leer la lista de CEDEARs", e)
        return {}
    s = {str(x.get("symbol", "")) for x in a if isinstance(x, dict)}
    out = {}
    for t in s:
        if not t or (t[-1] in "DC" and t[:-1] in s) or any(ch.isdigit() for ch in t):
            continue
        u = ALIAS_CEDEAR.get(t, t)
        if 1 <= len(u) <= 6 and u.replace(".", "").isalpha():
            out[u] = ""
    print(f"CEDEARs de BYMA: {len(out)}")
    return out


def ysym(t):
    return t if t.endswith(".BA") else t.replace(".", "-")


def escribir(ruta, obj):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def leer(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def rendimientos(v):
    """Cuánto subió o bajó en 1 mes, 6 meses, 1 año y en lo que va del año (para el buscador)."""
    c, t = v["c"], v["t"]
    if len(c) < 2:
        return {}
    ult, r = c[-1], {}
    for k, n in (("r1m", 21), ("r6m", 126), ("r1a", 252)):
        if len(c) > n and c[-1 - n] > 0:
            r[k] = round(ult / c[-1 - n] - 1, 4)
    anio = t[-1][:4]
    i = next((i for i, d in enumerate(t) if d[:4] == anio), None)
    if i is not None and i > 0 and c[i - 1] > 0:
        r["rytd"] = round(ult / c[i - 1] - 1, 4)
    return r


# columnas del buscador de acciones: (nombre corto, campo del fundamental, decimales)
SCR = [("cap", "capitalizacion", 0), ("px", "precio", 2), ("per", "per", 1), ("pf", "per_fwd", 1), ("peg", "peg", 2),
       ("pvl", "p_vl", 2), ("eve", "ev_ebitda", 1), ("mb", "margen_bruto", 3), ("mo", "margen_operativo", 3), ("mn", "margen_neto", 3),
       ("roe", "roe", 3), ("cv", "crec_ventas", 3), ("cg", "crec_ganancias", 3), ("dpn", "deuda_pn", 1), ("beta", "beta", 2),
       ("rec", "recomendacion_num", 2), ("an", "analistas", 0)]


def screener(out, ok, REND, ced):
    """Una tabla chica con los números clave de todas las empresas, para filtrar en el celular sin bajar 2.900 archivos."""
    cols = ["t", "n", "s", "pa", "etf", "ce"] + [k for k, _, _ in SCR] + ["div", "pot", "dmax", "m200", "ins", "r1m", "r6m", "r1a", "rytd"]
    filas = []
    for t in ok:
        f = leer(os.path.join(out, "fund", t + ".json"), None)
        if not f:
            continue
        px = f.get("precio") or f.get("precio2")
        fila = [t, (f.get("nombre") or "")[:60], f.get("sector") or "", f.get("pais") or "", 1 if f.get("etf") else 0, 1 if t in ced else 0]
        for k, campo, dec in SCR:
            v = f.get(campo) if campo != "precio" else px
            fila.append(round(v, dec) if isinstance(v, (int, float)) and math.isfinite(v) else None)
        dv = f.get("dividendo_anual") / px if f.get("dividendo_anual") and px else (f.get("rend_dividendo") / 100 if f.get("rend_dividendo") is not None else None)
        pot = f.get("objetivo_medio") / px - 1 if f.get("objetivo_medio") and px and (f.get("analistas") or 0) >= 3 else None
        dmax = px / f["max_52s"] - 1 if px and f.get("max_52s") else None
        m200 = px / f["media_200"] - 1 if px and f.get("media_200") else None
        ir = f.get("ins_res") or {}
        ins = (ir.get("c", 0) - ir.get("v", 0)) if ir else None
        R = REND.get(t, {})
        fila += [round(x, 4) if isinstance(x, (int, float)) else None for x in (dv, pot, dmax, m200)] + [ins] + [R.get(k) for k in ("r1m", "r6m", "r1a", "rytd")]
        filas.append(fila)
    print(f"buscador: {len(filas)} empresas")
    return {"actualizado": time.strftime("%Y-%m-%d"), "cols": cols, "filas": filas}


def main():
    out = sys.argv[1]
    n_fund = int(sys.argv[2]) if len(sys.argv) > 2 else 200
    nombres = {}
    sp500 = wiki("https://en.wikipedia.org/wiki/List_of_S%26P_500_companies", "Symbol", "Security")
    nombres.update(sp500)
    nombres.update(wiki("https://en.wikipedia.org/wiki/List_of_S%26P_400_companies", "Symbol", "Security"))
    nombres.update(wiki("https://en.wikipedia.org/wiki/Nasdaq-100", "Ticker", "Company"))
    base = json.load(open(os.path.join(os.path.dirname(__file__), "..", "data", "precios.json"), encoding="utf-8"))
    nombres.update({t: n for t, n in base.get("nombres", {}).items()})
    for t in ADRS + ETFS:
        nombres.setdefault(t, "")
    principales = set(nombres)            # los de siempre: tienen precio en vivo cada 2 minutos
    for t, n in nasdaq().items():
        nombres.setdefault(t, n)
    CED = cedears()
    for t, n in CED.items():
        nombres.setdefault(t, n)
        principales.add(t)  # precio en vivo también (vivo.py), para el saldo de hoy
    for t, n in argentinas().items():
        nombres.setdefault(t, n)
    universo = sorted({t.upper() for t in nombres if t and len(t) <= 10 and t.upper() == t.upper().strip()})
    print(f"universo: {len(universo)} tickers")

    # ---------- velas ----------
    ok, REND = [], {}
    for k in range(0, len(universo), 150):
        lote = universo[k:k + 150]
        try:
            df = yf.download([ysym(t) for t in lote], start=INICIO, interval="1d", auto_adjust=False,
                             group_by="ticker", threads=True, progress=False)
        except Exception as e:  # noqa: BLE001
            print("lote con error", k, e)
            continue
        for t in lote:
            try:
                x = df[ysym(t)].dropna(subset=["Open", "High", "Low", "Close"])
            except KeyError:
                continue
            v = {"t": [], "o": [], "h": [], "l": [], "c": [], "v": []}
            for d, r in x.iterrows():
                if r["Close"] <= 0:
                    continue
                v["t"].append(d.strftime("%Y-%m-%d"))
                for kk, col in (("o", "Open"), ("h", "High"), ("l", "Low"), ("c", "Close")):
                    v[kk].append(round(float(r[col]), 4 if r["Close"] < 10 else 2))
                vol = r.get("Volume")
                v["v"].append(int(vol) if vol == vol and vol is not None else 0)
            if len(v["t"]) > 20:
                escribir(os.path.join(out, "velas", t + ".json"), v)
                ok.append(t)
                REND[t] = rendimientos(v)
        time.sleep(2)
    print(f"velas: {len(ok)} de {len(universo)}")
    if len(ok) < 100:
        sys.exit("Muy pocas velas: no se publica nada")

    # ---------- nombres que falten ----------
    for t in ok:
        if not nombres.get(t):
            f = leer(os.path.join(out, "fund", t + ".json"), {})
            nombres[t] = f.get("nombre", "")
    escribir(os.path.join(out, "universo.json"), {"actualizado": time.strftime("%Y-%m-%d"), "t": ok, "p": [t for t in ok if t in principales],
                                                   # las ~500 empresas del S&P 500 (para "los que más se mueven" del Inicio)
                                                   "sp500": sorted(sp500),
                                                   "nombres": {t: nombres.get(t, "") for t in ok}})

    # ---------- fundamentales: los más viejos primero ----------
    estado = leer(os.path.join(out, "fund-estado.json"), {})
    # orden: 1) los que nunca tuvieron datos, 2) los que presentaron balance después de la última bajada, 3) los más viejos
    hoy = time.strftime("%Y-%m-%d")

    def presento(t):
        f = leer(os.path.join(out, "fund", t + ".json"), {})
        ts = f.get("balance_ts") or f.get("balance_ini")
        if not ts:
            return False
        d = time.strftime("%Y-%m-%d", time.gmtime(ts))
        return estado.get(t, "0000") < d <= hoy

    pend = sorted(ok, key=lambda t: (0 if t not in estado else 1 if presento(t) else 2, estado.get(t, "0000")))
    pend = [t for t in pend if estado.get(t) != hoy]  # los que ya se bajaron hoy no se repiten
    if n_fund > 0:
        pend = pend[:n_fund]
    # todas las empresas, todos los días: 4 a la vez y con un tope de tiempo (lo que no llegue queda primero mañana)
    limite = time.time() + float(os.environ.get("FUND_MINUTOS", "95")) * 60
    hechos = 0

    def bajar(t):
        if time.time() > limite:
            return t, None
        for intento in range(2):
            try:
                d = uno(t, leer(os.path.join(out, "fund", t + ".json"), None))
                return t, (d if len(d) > 5 else None)
            except Exception as e:  # noqa: BLE001
                print(f"{t}: {e}")
                time.sleep(6 * (intento + 1))
        return t, None

    with ThreadPoolExecutor(max_workers=int(os.environ.get("FUND_HILOS", "4"))) as ex:
        for t, d in ex.map(bajar, pend):
            if d:
                escribir(os.path.join(out, "fund", t + ".json"), d)
                estado[t] = hoy
                hechos += 1
    print(f"fundamentales: {hechos} de {len(pend)} pendientes actualizados hoy · {len(estado)} en total"
          f" · {sum(1 for t in ok if estado.get(t) == hoy)} de {len(ok)} con datos de hoy")
    escribir(os.path.join(out, "fund-estado.json"), estado)
    print(f"fundamentales: {hechos} actualizados hoy · {len(estado)} en total")
    escribir(os.path.join(out, "sectores.json"), sectores(os.path.join(out, "fund")))
    escribir(os.path.join(out, "screener.json"), screener(out, ok, REND, set(CED)))


# ---------- referencias por sector: percentiles de cada métrica, para comparar a cada empresa con sus pares ----------
def metricas(f):
    """Las mismas métricas que calcula fundamental.js (derivar), con los datos del archivo."""
    g = lambda k: f.get(k) if isinstance(f.get(k), (int, float)) else None  # noqa: E731
    m = {k: g(k) for k in ("per", "per_fwd", "ev_ebitda", "p_ventas", "margen_bruto", "margen_operativo", "margen_neto", "roe", "crec_ventas")}
    cap, fcf, ventas, deuda, caja, ebitda = g("capitalizacion"), g("fcf"), g("ventas"), g("deuda"), g("caja"), g("ebitda")
    misma = f.get("moneda_fin") in (None, f.get("moneda"))  # balances en otra moneda (YPF en pesos, TSM en dólares taiwaneses)
    if not misma:
        m["p_ventas"] = m["ev_ebitda"] = None
    m["fcf_yield"] = fcf / cap if misma and fcf is not None and cap else None
    m["margen_fcf"] = fcf / ventas if fcf is not None and ventas else None
    m["deuda_ebitda"] = (deuda - (caja or 0)) / ebitda if deuda is not None and ebitda and ebitda > 0 else None
    a, b = f.get("anual") or {}, f.get("balance") or {}
    try:
        op, pn, dd, cj = a["operativo"][-1], b["pn"][-1], b.get("deuda", [0])[-1] or 0, b.get("caja", [0])[-1] or 0
        tasa = (a.get("tasa_impuesto") or [None])[-1]
        tasa = tasa if isinstance(tasa, (int, float)) and 0 <= tasa <= 0.5 else 0.21
        ic = pn + dd - cj
        m["roic"] = op * (1 - tasa) / ic if op is not None and pn and ic > 0 else None
    except (KeyError, IndexError, TypeError):
        m["roic"] = None
    for k in ("per", "per_fwd", "ev_ebitda"):  # múltiplos negativos (pérdidas) no son comparables
        if m[k] is not None and m[k] <= 0:
            m[k] = None
    return m


def sectores(carpeta):
    grupos = {}
    for nom in os.listdir(carpeta):
        f = leer(os.path.join(carpeta, nom), {})
        if not f or f.get("etf") or not f.get("sector"):
            continue
        m = metricas(f)
        for k, v in m.items():
            if v is not None and math.isfinite(v):
                grupos.setdefault(f["sector"], {}).setdefault(k, []).append(v)
                grupos.setdefault("_todas", {}).setdefault(k, []).append(v)

    def pct(vals):
        vals = sorted(vals)
        q = lambda p: vals[min(len(vals) - 1, max(0, round(p * (len(vals) - 1))))]  # noqa: E731
        return [round(q(p), 4) for p in (0.1, 0.25, 0.5, 0.75, 0.9)]
    out = {"actualizado": time.strftime("%Y-%m-%d"), "s": {}}
    for sec, ms in grupos.items():
        out["s"][sec] = {k: pct(v) + [len(v)] for k, v in ms.items() if len(v) >= 12}
    print("sectores:", {k: len(v) for k, v in out["s"].items()})
    return out


if __name__ == "__main__":
    main()

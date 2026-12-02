"""Arma data/fund/<TICKER>.json con los datos fundamentales de cada empresa (Yahoo Finance).

Incluye: valuación, rentabilidad, crecimiento, salud financiera, dividendos, analistas,
y los estados contables anuales (últimos 4 años) y trimestrales (últimos 5).
Corre una vez por semana (son datos que cambian poco).
"""
import json
import math
import os
import sys
import time

import yfinance as yf

DATA = os.path.join(os.path.dirname(__file__), "..", "data")
ETF = {"SPY", "QQQ", "DIA", "IWM", "EEM", "EWZ", "GLD", "SLV", "XLE", "XLF", "ARKK"}

CAMPOS = [
    # info de Yahoo → nombre corto
    ("longName", "nombre"), ("sector", "sector"), ("industry", "industria"), ("country", "pais"),
    ("fullTimeEmployees", "empleados"), ("website", "web"), ("longBusinessSummary", "descripcion_en"),
    ("currency", "moneda"), ("financialCurrency", "moneda_fin"), ("currentPrice", "precio"), ("regularMarketPrice", "precio2"),
    ("marketCap", "capitalizacion"), ("enterpriseValue", "ev"),
    ("trailingPE", "per"), ("forwardPE", "per_fwd"), ("pegRatio", "peg"), ("trailingPegRatio", "peg2"),
    ("priceToBook", "p_vl"), ("priceToSalesTrailing12Months", "p_ventas"), ("enterpriseToEbitda", "ev_ebitda"),
    ("enterpriseToRevenue", "ev_ventas"), ("trailingEps", "eps"), ("forwardEps", "eps_fwd"),
    ("grossMargins", "margen_bruto"), ("operatingMargins", "margen_operativo"), ("profitMargins", "margen_neto"),
    ("ebitdaMargins", "margen_ebitda"), ("returnOnEquity", "roe"), ("returnOnAssets", "roa"),
    ("revenueGrowth", "crec_ventas"), ("earningsGrowth", "crec_ganancias"), ("earningsQuarterlyGrowth", "crec_ganancias_trim"),
    ("totalRevenue", "ventas"), ("ebitda", "ebitda"), ("netIncomeToCommon", "ganancia_neta"),
    ("freeCashflow", "fcf"), ("operatingCashflow", "flujo_operativo"),
    ("totalCash", "caja"), ("totalDebt", "deuda"), ("debtToEquity", "deuda_pn"),
    ("currentRatio", "liquidez_corriente"), ("quickRatio", "prueba_acida"),
    ("dividendYield", "rend_dividendo"), ("dividendRate", "dividendo_anual"), ("payoutRatio", "payout"),
    ("fiveYearAvgDividendYield", "rend_dividendo_5a"), ("exDividendDate", "fecha_ex"),
    ("beta", "beta"), ("fiftyTwoWeekHigh", "max_52s"), ("fiftyTwoWeekLow", "min_52s"),
    ("fiftyDayAverage", "media_50"), ("twoHundredDayAverage", "media_200"),
    ("targetMeanPrice", "objetivo_medio"), ("targetHighPrice", "objetivo_max"), ("targetLowPrice", "objetivo_min"),
    ("recommendationKey", "recomendacion"), ("recommendationMean", "recomendacion_num"),
    ("numberOfAnalystOpinions", "analistas"), ("sharesOutstanding", "acciones"),
    ("earningsTimestampStart", "balance_ini"), ("earningsTimestamp", "balance_ts"), ("mostRecentQuarter", "ult_trimestre"),
    ("heldPercentInsiders", "insiders"), ("heldPercentInstitutions", "institucionales"), ("shortPercentOfFloat", "short"),
    # ETF
    ("totalAssets", "activos_etf"), ("yield", "rend_etf"), ("netExpenseRatio", "gastos_etf"),
    ("annualReportExpenseRatio", "gastos_etf2"), ("ytdReturn", "rend_ytd"), ("threeYearAverageReturn", "rend_3a"),
    ("fiveYearAverageReturn", "rend_5a"), ("fundFamily", "gestora"), ("category", "categoria"),
]

FILAS = {
    "ventas": ["Total Revenue", "Operating Revenue"],
    "bruto": ["Gross Profit"],
    "operativo": ["Operating Income", "EBIT"],
    "neto": ["Net Income", "Net Income Common Stockholders"],
    "eps": ["Diluted EPS", "Basic EPS"],
    "ebitda": ["EBITDA", "Normalized EBITDA"],
    "tasa_impuesto": ["Tax Rate For Calcs"],
    "intereses": ["Interest Expense", "Interest Expense Non Operating"],
    "acciones_dil": ["Diluted Average Shares", "Basic Average Shares"],
}
FILAS_BAL = {"activos": ["Total Assets"], "pasivos": ["Total Liabilities Net Minority Interest"], "pn": ["Stockholders Equity", "Common Stock Equity"],
             "caja": ["Cash And Cash Equivalents", "Cash Cash Equivalents And Short Term Investments"], "deuda": ["Total Debt"],
             "activo_corriente": ["Current Assets"], "pasivo_corriente": ["Current Liabilities"], "deuda_lp": ["Long Term Debt"],
             "ganancias_retenidas": ["Retained Earnings"], "acciones": ["Ordinary Shares Number", "Share Issued"]}
FILAS_CF = {"flujo_operativo": ["Operating Cash Flow"], "capex": ["Capital Expenditure"], "fcf": ["Free Cash Flow"],
            "recompras": ["Repurchase Of Capital Stock"], "dividendos": ["Cash Dividends Paid", "Common Stock Dividend Paid"],
            "sbc": ["Stock Based Compensation"]}


def limpio(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return None if (isinstance(v, float) and (math.isnan(v) or math.isinf(v))) else (round(v, 6) if isinstance(v, float) else v)
    if isinstance(v, str):
        return v[:3000]
    return None


def tabla(df, filas, n):
    """Estado contable → {"fechas": [...], "<campo>": [...]} con las últimas n columnas (de más vieja a más nueva)."""
    if df is None or getattr(df, "empty", True):
        return None
    cols = list(df.columns)[:n][::-1]
    out = {"fechas": [c.strftime("%Y-%m-%d") for c in cols]}
    for k, nombres in filas.items():
        for nom in nombres:
            if nom in df.index:
                out[k] = [limpio(float(df.loc[nom, c])) if df.loc[nom, c] == df.loc[nom, c] else None for c in cols]
                break
    return out if len(out) > 1 else None


def uno(t):
    tk = yf.Ticker(t if t.endswith(".BA") else t.replace(".", "-"))  # acciones argentinas: ALUA.BA
    info = tk.info or {}
    out = {"t": t, "etf": t in ETF, "actualizado": time.strftime("%Y-%m-%d")}
    for k, nom in CAMPOS:
        v = limpio(info.get(k))
        if v is not None:
            out[nom] = v
    if t not in ETF:
        for attr, nombre, filas, n in (("income_stmt", "anual", FILAS, 4), ("quarterly_income_stmt", "trimestral", FILAS, 5),
                                       ("balance_sheet", "balance", FILAS_BAL, 4), ("cashflow", "flujos", FILAS_CF, 4)):
            try:
                tb = tabla(getattr(tk, attr), filas, n)
                if tb:
                    out[nombre] = tb
            except Exception as e:  # noqa: BLE001 - un estado faltante no frena el resto
                print(f"{t}: sin {nombre} ({e})")
        out.update(extras(tk))
    return out


def num(v):
    try:
        v = float(v)
        return None if math.isnan(v) or math.isinf(v) else v
    except (TypeError, ValueError):
        return None


def extras(tk):
    """Métricas "modernas" que no vienen en info: revisiones de las estimaciones y compras de directivos."""
    out = {}
    try:  # cómo cambió en 90 días la ganancia por acción que esperan los analistas para el año que viene
        tr = tk.eps_trend
        if tr is not None and not tr.empty:
            for per, nom in (("+1y", "rev_eps_1a"), ("0y", "rev_eps_0a")):
                if per in tr.index:
                    a, b = num(tr.loc[per].get("current")), num(tr.loc[per].get("90daysAgo"))
                    if a is not None and b and b > 0:
                        out[nom] = round(a / b - 1, 4)
    except Exception:  # noqa: BLE001
        pass
    try:  # cuántos analistas subieron o bajaron su estimación en los últimos 30 días
        rv = tk.eps_revisions
        if rv is not None and not rv.empty and "0y" in rv.index:
            r = rv.loc["0y"]
            up, dn = num(r.get("upLast30days")), num(r.get("downLast30days") if "downLast30days" in r else r.get("downLast30Days"))
            if up is not None:
                out["rev_sube"] = int(up)
            if dn is not None:
                out["rev_baja"] = int(dn)
    except Exception:  # noqa: BLE001
        pass
    try:  # compras netas de directivos en 6 meses (% de sus acciones)
        ip = tk.insider_purchases
        if ip is not None and not ip.empty:
            col0 = ip.columns[0]
            for _, r in ip.iterrows():
                if "% Net Shares" in str(r[col0]):
                    v = num(r.get("Shares"))
                    if v is not None:
                        out["insider_neto"] = round(v, 4)
    except Exception:  # noqa: BLE001
        pass
    return out


def main():
    precios = json.load(open(os.path.join(DATA, "precios.json"), encoding="utf-8"))
    tickers = sorted(precios.get("cierres", {}))
    solo = [x for x in sys.argv[1:] if x]
    if solo:
        tickers = [t for t in tickers if t in solo]
    os.makedirs(os.path.join(DATA, "fund"), exist_ok=True)
    ok, mal = 0, []
    for t in tickers:
        for intento in range(3):
            try:
                d = uno(t)
                if len(d) > 5:
                    with open(os.path.join(DATA, "fund", t + ".json"), "w", encoding="utf-8") as f:
                        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
                    ok += 1
                else:
                    mal.append(t)
                break
            except Exception as e:  # noqa: BLE001
                if intento == 2:
                    mal.append(t)
                    print(f"{t}: {e}")
                time.sleep(5 * (intento + 1))
        time.sleep(1.2)
    print(f"fundamentales: {ok} ok · sin datos: {', '.join(mal) or 'ninguno'}")
    if ok == 0:
        sys.exit("No se pudo bajar ningún fundamental")


if __name__ == "__main__":
    main()

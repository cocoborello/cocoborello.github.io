"""Manda el resumen diario por email a los suscriptos.

Lee las suscripciones de Firestore (colección "suscripciones") entrando como la cuenta bot,
arma un email por persona con data/resumen.json + data/noticias.json + data/cartera.json
y lo manda por Gmail (SMTP con contraseña de aplicación).

Variables (secretos del repo): BOT_EMAIL, BOT_PASS, GMAIL_USER, GMAIL_APP_PASSWORD.
Opcional: SOLO=email (manda solo a esa dirección, para probar), FORZAR=1 (aunque el resumen no sea de hoy).
"""
import re
import datetime as dt
import html
import json
import os
import smtplib
import sys
import time
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid

import requests

import pdf_cartera

API_KEY = "AIzaSyCqAOEGAAnDZZcT-ACyXNYUrJZHWbK4BdI"  # clave web pública de Firebase (no es secreta) · secret-scanner: ok
PROYECTO = "cartera-coco"
APP = "https://naspercapital.ar/"
DATA = os.path.join(os.path.dirname(__file__), "..", "data")
ESC = html.escape


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def hoy_ar():
    return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date().isoformat()


def fdate(d):
    y, m, dd = str(d)[:10].split("-")
    return f"{dd}/{m}/{y}"


def valor(v):
    if "stringValue" in v:
        return v["stringValue"]
    if "booleanValue" in v:
        return v["booleanValue"]
    if "arrayValue" in v:
        return [valor(x) for x in v["arrayValue"].get("values", [])]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    return None


# Un ticker válido: letras, números, punto, guion, = o ^ (BRK.B, BTC-USD, ^GSPC), hasta 15 caracteres.
# Cualquier otra cosa que un usuario guarde en su suscripción se descarta: esta lista termina en
# data/tickers-demanda.json, que leen otros scripts y la tarea automática que arma el resumen.
TICKER_OK = re.compile(r"^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$")
def tickers_validos(lista):
    if not isinstance(lista, list):
        return []
    return [t for t in (str(x).strip().upper() for x in lista[:60] if isinstance(x, str)) if TICKER_OK.match(t)]

# Desde el 30/11/2026 las reglas de Firestore solo dejan suscribir el email de la propia cuenta.
# Las suscripciones guardadas antes no pasaron por esa regla: la app las vuelve a guardar sola cuando el
# usuario entra, y desde CORTE_EMAIL solo se manda a las que se guardaron con las reglas nuevas.
REGLAS_NUEVAS, CORTE_EMAIL = "2026-11-30", "2026-12-15"


MAX_ENVIOS = 450


def suscripciones():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                      json={"email": os.environ["BOT_EMAIL"], "password": os.environ["BOT_PASS"], "returnSecureToken": True}, timeout=30)
    r.raise_for_status()
    tok = r.json()["idToken"]
    out, page, viejas = [], None, 0
    
    while True:
        url = f"https://firestore.googleapis.com/v1/projects/{PROYECTO}/databases/(default)/documents/suscripciones?pageSize=300"
        if page:
            url += "&pageToken=" + page
        r = requests.get(url, headers={"Authorization": "Bearer " + tok}, timeout=30)
        r.raise_for_status()
        j = r.json()
        for d in j.get("documents", []):
            f = {k: valor(v) for k, v in d.get("fields", {}).items()}
            f["tickers"] = tickers_validos(f.get("tickers"))
            if hoy_ar() >= CORTE_EMAIL and str(f.get("ts") or "") < REGLAS_NUEVAS:
                viejas += 1
                continue  # guardada antes de las reglas nuevas y nunca revalidada
            if f.get("on") and isinstance(f.get("email"), str) and "@" in f["email"]:
                out.append(f)
        page = j.get("nextPageToken")
        if not page:
            if viejas:
                print(f"{viejas} suscripción(es) vieja(s) sin volver a guardar quedan afuera (desde el {CORTE_EMAIL})")
            elif hoy_ar() < CORTE_EMAIL:
                print("Suscripciones viejas que quedarían afuera el", CORTE_EMAIL, ":", sum(1 for x in out if str(x.get("ts") or "") < REGLAS_NUEVAS))
            return unificar(out)


def unificar(subs):
    """Un solo email por dirección. Si la misma dirección quedó anotada dos veces (una suscripción vieja y la
    nueva, o dos cuentas), se queda la que habla de la cartera del usuario: la que tiene "mi cartera" activada
    y más activos; si empatan, la guardada más tarde. Los activos de las dos se juntan."""
    grupos = {}
    for s in subs:
        grupos.setdefault(s["email"].strip().lower(), []).append(s)
    out, repetidas = [], 0
    for lista in grupos.values():
        repetidas += len(lista) - 1
        mejor = max(lista, key=lambda s: (bool(s.get("mia", True)) and bool(s.get("tickers")), len(s.get("tickers") or []), str(s.get("ts") or "")))
        juntos = [t for s in lista if s.get("mia", True) for t in (s.get("tickers") or [])]
        if len(lista) > 1 and juntos:
            mejor = dict(mejor, mia=True, tickers=list(dict.fromkeys((mejor.get("tickers") or []) + juntos))[:60])
        out.append(mejor)
    if repetidas:
        print(f"Direcciones anotadas más de una vez: se manda un solo email a cada una ({repetidas} repetida(s) fuera)")
    return out


# ---------- diseño del email ----------
# Tabla de 600 px, estilos en línea y fuentes de sistema: así se ve igual en Gmail, Outlook y Apple Mail.
INK, SUB, MUT, LINE, BG, POS, NEG, ACC = "#0b1324", "#33415a", "#6b7890", "#e6ebf2", "#f2f5f9", "#0a8a5a", "#d6364f", "#0b9b65"
FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
INDICES = [("SPY", "S&P 500"), ("QQQ", "Nasdaq 100"), ("DIA", "Dow Jones"), ("IWM", "Russell 2000"), ("EWZ", "Brasil"), ("GLD", "Oro")]


SECT = {}
for _s, _l in [("Tecnología", "AAPL MSFT NVDA AMD INTC AVGO TSM QCOM MU ORCL CRM ADBE SHOP PLTR MSTR"),
               ("Comunicaciones", "GOOGL GOOG META NFLX SPOT DIS T VZ TEO"), ("Consumo discrecional", "AMZN TSLA MELI BABA JD PDD MCD NKE SBUX"),
               ("Consumo básico", "KO PEP WMT COST PG CRESY"), ("Salud", "JNJ PFE MRK ABBV LLY UNH"),
               ("Financieras", "PYPL COIN NU V MA JPM BAC GS C WFC BRK.B GGAL BMA SUPV BBAR XLF"), ("Energía", "XOM CVX YPF TGS VIST XLE"),
               ("Servicios públicos", "PAM CEPU EDN"), ("Industria", "UBER BA CAT GE"), ("Materiales", "LOMA"), ("Inmobiliario", "IRS"),
               ("Metales", "GLD SLV"), ("ETF de índices", "SPY QQQ DIA IWM EEM EWZ ARKK")]:
    for _t in _l.split():
        SECT[_t] = _s


def fecha_larga(d):
    x = dt.date.fromisoformat(str(d)[:10])
    return f"{DIAS[x.weekday()]} {x.day} de {MESES[x.month - 1]} de {x.year}"


def pct(x):
    if x is None:
        return "—"
    s = f"{abs(x) * 100:.2f}".replace(".", ",")
    return ("+" if x > 0 else "−" if x < 0 else "") + s + "%"


def col(x):
    return POS if (x or 0) > 0 else NEG if (x or 0) < 0 else MUT


def var_dia(precios, t):
    """Variación del último cierre contra el anterior."""
    a = [v for v in (precios.get("cierres", {}).get(t) or []) if v is not None]
    return a[-1] / a[-2] - 1 if len(a) >= 2 and a[-2] else None


def ultimo(precios, t):
    a = [v for v in (precios.get("cierres", {}).get(t) or []) if v is not None]
    return a[-1] if a else None


def celda_mercado(nombre, valor, cambio):
    return (f'<td width="50%" style="padding:6px" valign="top"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" '
            f'style="background:#ffffff;border:1px solid {LINE};border-radius:12px"><tr><td style="padding:12px 14px">'
            f'<div style="font:600 12px {FONT};color:{MUT};letter-spacing:.02em">{ESC(nombre)}</div>'
            f'<div style="font:700 17px {FONT};color:{INK};margin-top:2px">{valor}</div>'
            f'<div style="font:700 13px {FONT};color:{col(cambio)};margin-top:2px">{pct(cambio)}</div>'
            f'</td></tr></table></td>')


def panel_mercado(precios, mep):
    celdas = []
    for t, nombre in INDICES:
        v = ultimo(precios, t)
        if v is None:
            continue
        celdas.append(celda_mercado(nombre, "US$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), var_dia(precios, t)))
    # dólar MEP del mismo día del cierre contra el día hábil anterior (los fines de semana repiten el valor)
    hab = [m for m in mep if m.get("fecha", "") <= precios.get("actualizado", "9999") and dt.date.fromisoformat(m["fecha"][:10]).weekday() < 5]
    if len(hab) >= 2:
        a, b = hab[-2]["venta"], hab[-1]["venta"]
        celdas.append(celda_mercado("Dólar MEP", "$ " + f"{b:,.0f}".replace(",", "."), b / a - 1 if a else None))
    if not celdas:
        return ""
    filas = "".join("<tr>" + "".join(celdas[i:i + 2]) + ("<td width=\"50%\"></td>" if len(celdas[i:i + 2]) == 1 else "") + "</tr>" for i in range(0, len(celdas), 2))
    return (f'<tr><td style="padding:22px 24px 6px"><div style="font:800 12px {FONT};color:{ACC};letter-spacing:.1em;text-transform:uppercase">El mercado hoy</div>'
            f'<div style="font:13px {FONT};color:{MUT};margin-top:2px">Variación del último cierre · ETF en Wall Street</div></td></tr>'
            f'<tr><td style="padding:0 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">{filas}</table></td></tr>')


def titulo_seccion(txt, sub=""):
    return (f'<tr><td style="padding:30px 24px 4px"><div style="font:800 12px {FONT};color:{ACC};letter-spacing:.1em;text-transform:uppercase">{ESC(txt)}</div>'
            + (f'<div style="font:13px {FONT};color:{MUT};margin-top:2px">{ESC(sub)}</div>' if sub else "") + '</td></tr>')


def fila_activo(t, cambio, n, motivo=None):
    chip = (f'<span style="display:inline-block;font:800 13px {FONT};color:{INK};background:#eef7f2;border:1px solid #cfeedd;'
            f'border-radius:8px;padding:3px 9px">{ESC(t)}</span>'
            f'<div style="font:700 13px {FONT};color:{col(cambio)};margin-top:6px">{pct(cambio)}</div>'
            f'<div style="font:11px {FONT};color:{MUT}">hoy</div>')
    mot = (f'<div style="font:14px/1.5 {FONT};color:{INK};background:#f6f8fc;border-radius:10px;padding:8px 10px;margin:0 0 8px">'
           f'<b>Hoy:</b> {ESC(motivo)}</div>') if motivo else ""
    if n:
        link = n.get("u") if str(n.get("u", "")).startswith("https://") else None
        tit = ESC(n.get("ti", ""))
        sn = {"pos": f'<span style="color:{POS};font-weight:800">▲ Positiva</span> · ', "neg": f'<span style="color:{NEG};font-weight:800">▼ Negativa</span> · '}.get(n.get("s"), "")
        meta = sn + " · ".join(x for x in [fdate(n["f"]) if n.get("f") else "", ESC(n.get("fu", ""))] if x)
        cuerpo = mot + (f'<div style="font:12px {FONT};color:{MUT}">{meta}</div>'
                  f'<div style="font:700 16px/1.35 {FONT};color:{INK};margin:4px 0">{tit}</div>'
                  f'<div style="font:14px/1.55 {FONT};color:{SUB}">{ESC(n.get("r", ""))}</div>'
                  + (f'<div style="margin-top:6px"><a href="{ESC(link)}" style="font:700 13px {FONT};color:{ACC};text-decoration:none">Leer la nota →</a></div>' if link else ""))
    else:
        cuerpo = mot + f'<div style="font:14px/1.5 {FONT};color:{MUT};padding-top:4px">Sin noticias nuevas en los últimos días.</div>'
    return (f'<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-bottom:1px solid {LINE}">'
            f'<tr><td width="78" valign="top" style="padding:16px 0">{chip}</td><td valign="top" style="padding:16px 0 16px 8px">{cuerpo}</td></tr></table></td></tr>')


def fila_mercado(n):
    link = n.get("u") if str(n.get("u", "")).startswith("https://") else None
    tit = ESC(n.get("ti", ""))
    if link:
        tit = f'<a href="{ESC(link)}" style="color:{INK};text-decoration:none">{tit}</a>'
    sn = {"pos": f'<span style="color:{POS};font-weight:800">▲ Positiva</span> · ', "neg": f'<span style="color:{NEG};font-weight:800">▼ Negativa</span> · '}.get(n.get("s"), "")
    meta = sn + " · ".join(x for x in [fdate(n["f"]) if n.get("f") else "", ESC(n.get("fu", ""))] if x)
    return (f'<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-bottom:1px solid {LINE}"><tr><td style="padding:14px 0">'
            f'<div style="font:12px {FONT};color:{MUT}">{meta}</div><div style="font:700 15px/1.35 {FONT};color:{INK};margin:4px 0">{tit}</div>'
            f'<div style="font:14px/1.5 {FONT};color:{SUB}">{ESC(n.get("r", ""))}</div></td></tr></table></td></tr>')


def bloque_eventos(mios, coco_t, cal, hoy, dias=7):
    """Próximas presentaciones de resultados y dividendos (7 días) de los activos del suscripto y de la Cartera Nasper."""
    ev = (cal or {}).get("ev", {})
    try:
        h = dt.date.fromisoformat(hoy)
    except ValueError:
        return ""
    lim = (h + dt.timedelta(days=dias)).isoformat()
    filas, vistos = [], set()
    for t in list(dict.fromkeys(list(mios) + list(coco_t))):
        e = ev.get(t) or {}
        for k, txt in (("r", "Presenta resultados"), ("ex", "Fecha ex-dividendo"), ("pago", "Paga dividendo")):
            f = e.get(k)
            if f and hoy <= f <= lim and (t, k) not in vistos:
                vistos.add((t, k))
                quien = "tu cartera" if t in mios else "Cartera Nasper"
                extra = f" (último: US$ {e['div']:.2f} por acción)".replace(".", ",", 1) if k != "r" and e.get("div") else ""
                filas.append((f, t, txt + extra, quien))
    if not filas:
        return ""
    filas.sort()
    dias_txt = lambda f: "hoy" if f == hoy else ("mañana" if f == (h + dt.timedelta(days=1)).isoformat() else fdate(f))
    items = "".join(f'<tr><td width="92" valign="top" style="padding:9px 0;font:800 13px {FONT};color:{ACC}">{ESC(dias_txt(f))}</td>'
                    f'<td style="padding:9px 0;font:14px/1.45 {FONT};color:{INK};border-bottom:1px solid {LINE}"><b>{ESC(t)}</b> · {ESC(txt)}'
                    f'<div style="font:12px {FONT};color:{MUT}">{ESC(quien)}</div></td></tr>' for f, t, txt, quien in filas[:12])
    return (titulo_seccion("Próximos eventos", "Resultados y dividendos de los próximos 7 días")
            + f'<tr><td style="padding:4px 24px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">{items}</table></td></tr>')


def bloque_impacto(titulo, tickers, precios, res, quien):
    """Cómo le fue hoy a un grupo de activos: promedio del día contra el S&P 500, mejor y peor, y los sectores."""
    if not tickers:
        return ""
    ch = {t: var_dia(precios, t) for t in tickers}
    vals = [v for v in ch.values() if v is not None]
    if not vals:
        return ""
    prom, spy = sum(vals) / len(vals), var_dia(precios, "SPY")
    orden = sorted([t for t in tickers if ch[t] is not None], key=lambda t: ch[t])
    mejor, peor = orden[-1], orden[0]
    dif = None if spy is None else prom - spy
    if dif is None:
        frase = ""
    elif abs(dif) < 0.001:
        frase = "Se movió en línea con el mercado."
    else:
        frase = f'{"Le fue mejor" if dif > 0 else "Le fue peor"} que al S&amp;P 500 por {pct(abs(dif)).lstrip("+")} puntos.'
    caja = lambda l, v, c: (f'<td width="33%" valign="top" style="padding:4px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#ffffff;border:1px solid {LINE};border-radius:12px"><tr><td style="padding:10px 12px">'
                            f'<div style="font:600 12px {FONT};color:{MUT}">{l}</div><div style="font:800 18px {FONT};color:{c};margin-top:2px">{v}</div></td></tr></table></td>')
    stats = (f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>'
             + caja(ESC(quien) + " hoy", pct(prom), col(prom)) + caja("S&amp;P 500 hoy", pct(spy), col(spy))
             + caja("Diferencia", (("+" if dif > 0 else "−" if dif < 0 else "") + f"{abs(dif) * 100:.2f}".replace(".", ",") + " pts") if dif is not None else "—", col(dif)) + '</tr></table>')
    movs = (f'<div style="font:14px/1.6 {FONT};color:{SUB};margin:10px 4px 0">{frase} '
            + (f'{"Lo que más subió" if ch[mejor] > 0 else "Lo que menos bajó"}: <b style="color:{INK}">{ESC(mejor)}</b> <span style="color:{col(ch[mejor])};font-weight:700">{pct(ch[mejor])}</span>' if len(orden) > 1 else "")
            + (f' · {"lo que más bajó" if ch[peor] < 0 else "lo que menos subió"}: <b style="color:{INK}">{ESC(peor)}</b> <span style="color:{col(ch[peor])};font-weight:700">{pct(ch[peor])}</span>.' if len(orden) > 1 else "")
            + '</div>')
    # sectores donde está invertido, con la línea de la IA
    notas = res.get("sectores") or {}
    por_s = {}
    for t in tickers:
        por_s.setdefault(SECT.get(t, "Otros"), []).append(t)
    secs = [(s2, ts) for s2, ts in sorted(por_s.items(), key=lambda x: -len(x[1])) if notas.get(s2)]
    sec_html = "".join(f'<tr><td style="padding:8px 0;border-top:1px solid {LINE}"><div style="font:700 14px {FONT};color:{INK}">{ESC(s2)} <span style="font-weight:500;color:{MUT}">· {ESC(", ".join(ts))}</span></div>'
                       f'<div style="font:14px/1.55 {FONT};color:{SUB};margin-top:2px">{ESC(notas[s2])}</div></td></tr>' for s2, ts in secs)
    sec_html = f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:12px 4px 0;width:auto">{sec_html}</table>' if sec_html else ""
    return (f'<tr><td style="padding:22px 20px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f8fc;border:1px solid {LINE};border-radius:16px"><tr><td style="padding:16px 14px">'
            f'<div style="font:800 12px {FONT};color:{ACC};letter-spacing:.1em;text-transform:uppercase;margin:0 4px 8px">{ESC(titulo)}</div>{stats}{movs}{sec_html}'
            f'<div style="font:12px {FONT};color:{MUT};margin:10px 4px 0">Promedio simple de la variación de hoy de cada activo.</div></td></tr></table></td></tr>')


def armar(sub, res, news, coco_t, precios=None, mep=None, con_pdf=False):
    precios, mep = precios or {}, mep or []
    por_t = news.get("tickers", {})
    top = lambda t: (sorted(por_t.get(t, []), key=lambda n: n.get("f", ""), reverse=True) or [None])[0]
    mios = [t for t in (sub.get("tickers") or []) if t] if sub.get("mia", True) else []
    fecha = res.get("fecha", hoy_ar())
    titulo = res.get("titulo", "Resumen del mercado")
    claves = res.get("claves", [])
    pre = ESC((titulo + " · " + " · ".join(claves[:3]))[:140])
    parrafos = "".join(f'<p style="margin:0 0 12px;font:16px/1.65 {FONT};color:{INK}">{ESC(p)}</p>' for p in res.get("resumen", []))
    claves_html = ""
    if claves:
        items = "".join(f'<tr><td width="22" valign="top" style="padding:6px 0"><div style="width:8px;height:8px;border-radius:4px;background:{ACC};margin-top:7px"></div></td>'
                        f'<td style="padding:6px 0;font:600 15px/1.5 {FONT};color:{INK}">{ESC(k)}</td></tr>' for k in claves)
        claves_html = (f'<tr><td style="padding:4px 24px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6faf8;border:1px solid #d8efe4;border-radius:14px">'
                       f'<tr><td style="padding:14px 18px"><div style="font:800 12px {FONT};color:{ACC};letter-spacing:.1em;text-transform:uppercase;margin-bottom:4px">Claves del día</div>'
                       f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0">{items}</table></td></tr></table></td></tr>')
    imp = res.get("impacto") or {}
    # la cartera del suscripto no va en el cuerpo: va en el reporte PDF adjunto; acá solo el aviso
    sec_mios = (f'<tr><td style="padding:22px 24px 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f8fc;border:1px solid {LINE};border-radius:14px">'
                f'<tr><td style="padding:14px 18px"><div style="font:800 15px {FONT};color:{INK}">📎 Tu cartera, en el PDF adjunto</div>'
                f'<div style="font:14px/1.5 {FONT};color:{SUB};margin-top:4px">Cómo les fue hoy a tus {len(mios)} activo{"s" if len(mios) != 1 else ""}, en la semana, el mes y el año, '
                f'sus próximos resultados y dividendos, y la última noticia de cada uno.</div></td></tr></table></td></tr>') if mios and con_pdf else ""
    sec_coco = (bloque_impacto("Cómo le fue a la Cartera Nasper", coco_t, precios, res, "Cartera Nasper")
                + titulo_seccion("Cartera Nasper, activo por activo", "Las posiciones abiertas de la Cartera Nasper")
                + "".join(fila_activo(t, var_dia(precios, t), top(t), imp.get(t)) for t in coco_t)) if coco_t else ""
    merc = (news.get("mercado") or [])[:3] + (news.get("macro") or [])[:2] + (news.get("argentina") or [])[:1]
    sec_merc = (titulo_seccion("Más noticias del mercado") + "".join(fila_mercado(n) for n in merc)) if merc else ""

    cuerpo = f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>{ESC(titulo)}</title></head>
<body style="margin:0;padding:0;background:{BG};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{BG}">{pre}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:{BG}"><tr><td align="center" style="padding:24px 10px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 2px 10px rgba(16,24,40,.06)">

<tr><td style="background:#060a14;padding:0"><a href="{APP}" style="text-decoration:none"><img src="{APP}email-header.png" width="600" alt="Nasper Capital · Tu cartera, clara y en dólares" style="display:block;width:100%;max-width:600px;height:auto;border:0;color:#ffffff;font:800 22px {FONT};padding:0"></a></td></tr>
<tr><td style="background:#0b1324;padding:12px 24px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
  <td style="font:700 12px {FONT};color:#2ee59d;letter-spacing:.12em;text-transform:uppercase">Resumen del día</td>
  <td align="right" style="font:13px {FONT};color:#a9b6cc">{ESC(fecha_larga(fecha))}</td></tr></table></td></tr>

<tr><td style="padding:28px 24px 6px">
  <div style="font:800 12px {FONT};color:{ACC};letter-spacing:.1em;text-transform:uppercase">Lo que pasó hoy</div>
  <h1 style="margin:8px 0 14px;font:800 25px/1.25 {FONT};color:{INK};letter-spacing:-.01em">{ESC(titulo)}</h1>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="border-left:3px solid #2ee59d;padding:2px 0 2px 16px">{parrafos}</td></tr></table>
</td></tr>
{claves_html}
{panel_mercado(precios, mep)}
{sec_mios}
{bloque_eventos([], coco_t, leer("calendario.json", {}), hoy_ar())}
{sec_coco}
{sec_merc}

<tr><td style="padding:30px 24px 28px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1324;border-radius:16px">
  <tr><td style="padding:22px 22px 8px"><div style="font:800 18px {FONT};color:#ffffff">Tu cartera, en vivo</div>
  <div style="font:14px/1.5 {FONT};color:#a9b6cc;margin-top:4px">Rendimiento contra el S&amp;P 500, indicadores profesionales y la Cartera Nasper, en la app.</div></td></tr>
  <tr><td style="padding:10px 22px 22px">
    <a href="{APP}" style="display:inline-block;background:#2ee59d;color:#04130c;font:800 15px {FONT};text-decoration:none;padding:12px 20px;border-radius:12px;margin:0 8px 8px 0">Abrir la app</a>
  </td></tr></table></td></tr>

<tr><td style="background:#f7f9fc;border-top:1px solid {LINE};padding:22px 24px 26px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
    <td width="48" valign="top"><img src="{APP}logo-256.png" width="40" height="40" alt="" style="display:block;border-radius:10px"></td>
    <td valign="top" style="padding-left:10px"><div style="font:800 14px {FONT};color:{INK}">Nasper Capital</div>
    <div style="font:12px {FONT};color:{MUT}">Tu cartera, clara y en dólares</div>
    <div style="font:12px {FONT};margin-top:4px"><a href="{APP}" style="color:{ACC};text-decoration:none;font-weight:700">App</a></div></td></tr></table>
  <p style="margin:16px 0 0;font:12px/1.55 {FONT};color:{MUT}">Resumen armado automáticamente con los precios de cierre (Yahoo Finance) y los titulares del día de medios financieros. Es información, no una recomendación de compra o venta.</p>
  <p style="margin:10px 0 0;font:12px/1.55 {FONT};color:{MUT}">Te llega porque tu cuenta de la app Nasper Capital está suscripta al resumen. Para darte de baja, <a href="{APP}#news" style="color:{MUT}">abrí la app → Noticias</a> y destildá "Recibir el resumen diario".</p>
</td></tr>
</table></td></tr></table></body></html>"""
    texto = (f"{titulo}\n{fecha_larga(fecha)}\n\n" + "\n\n".join(res.get("resumen", [])) + "\n\n" + "\n".join("• " + k for k in claves)
             + f"\n\nAbrí la app: {APP}\nPara darte de baja: app → Noticias → destildá 'Recibir el resumen diario'.")
    return cuerpo, texto


def resumen_auto(news, precios):
    """Resumen armado sin IA, con los precios del último cierre y los titulares del día.
    Se usa cuando la tarea de Claude no escribió data/resumen.json de hoy, así el email sale igual."""
    fechas, cierres = precios.get("fechas") or [], precios.get("cierres") or {}
    def var(t):
        c = cierres.get(t) or []
        v = [x for x in c[-2:] if x]
        return (v[-1] / v[-2] - 1) if len(v) == 2 and len(c) >= 2 and c[-1] and c[-2] else None
    def pc(x):
        if x is None:
            return "—"
        x = round(x * 100, 1)
        return ("+" if x > 0 else "−" if x < 0 else "") + f"{abs(x):.1f}".replace(".", ",") + "%"
    spy, qqq, dia = var("SPY"), var("QQQ"), var("DIA")
    ult = fechas[-1] if fechas else hoy_ar()
    movs = sorted(((t, var(t)) for t in cierres if t not in ("SPY", "QQQ", "DIA") and tickers_validos([t])), key=lambda x: x[1] if x[1] is not None else 0)
    movs = [m for m in movs if m[1] is not None]
    suben, bajan = movs[-3:][::-1], movs[:3]
    tono = "subió" if (spy or 0) > 0.002 else "bajó" if (spy or 0) < -0.002 else "quedó casi sin cambios"
    titulo = f"El S&P 500 {tono} {pc(spy)} y el Nasdaq-100 {pc(qqq)}" if spy is not None else "Resumen del mercado"
    tit = [n.get("ti", "") for n in (news.get("mercado") or [])[:3] if n.get("ti")]
    arg = [n.get("ti", "") for n in (news.get("argentina") or [])[:2] if n.get("ti")]
    par = [f"En el cierre del {fdate(ult)}, el S&P 500 {tono} {pc(spy)}, el Nasdaq-100 se movió {pc(qqq)}"
           + (f" y el Dow Jones {pc(dia)}" if dia is not None else "") + "."]
    if tit:
        par.append("Lo que más se leyó en el mercado: " + "; ".join(tit) + ".")
    if arg:
        par.append("En Argentina: " + "; ".join(arg) + ".")
    claves = [f"S&P 500 {pc(spy)} · Nasdaq-100 {pc(qqq)}"]
    if suben:
        claves.append("Las que más subieron: " + ", ".join(f"{t} {pc(v)}" for t, v in suben))
    if bajan:
        claves.append("Las que más bajaron: " + ", ".join(f"{t} {pc(v)}" for t, v in bajan))
    return {"fecha": hoy_ar(), "titulo": titulo[:80], "resumen": par, "claves": claves, "auto": True}


def main():
    if os.environ.get("SOLO_DEMANDA") == "1":
        # solo actualizar la lista anónima de tickers que piden los suscriptos (antes de que la IA busque noticias)
        subs = suscripciones()
        demanda = sorted({t for s in subs if s.get("mia", True) for t in (s.get("tickers") or [])})
        with open(os.path.join(DATA, "tickers-demanda.json"), "w", encoding="utf-8") as f:
            json.dump(demanda, f, ensure_ascii=False)
        print(f"tickers-demanda.json: {len(demanda)} tickers de {len(subs)} suscriptos")
        return
    res, news, cartera = leer("resumen.json", {}), leer("noticias.json", {}), leer("cartera.json", {})
    precios, mep = leer("precios.json", {}), leer("mep.json", [])
    solo, forzar = os.environ.get("SOLO", "").strip().lower(), os.environ.get("FORZAR") == "1"
    solo_hash = os.environ.get("SOLO_HASH", "").strip().lower()
    # sale apenas cierra Wall Street (16 h de Nueva York). El cron de respaldo de GitHub a veces corre horas tarde:
    # antes del cierre (o al día siguiente a la mañana) no se manda nada.
    from zoneinfo import ZoneInfo
    ny = dt.datetime.now(ZoneInfo("America/New_York"))
    if (ny.hour < 16 or ny.weekday() >= 5) and not (solo or solo_hash or forzar):
        print(f"Son las {ny:%H:%M} en Nueva York: el resumen se manda después del cierre de Wall Street (16 h).")
        return
    ult = (precios.get("fechas") or [""])[-1][:10]
    if ult != ny.date().isoformat() and not (solo or solo_hash or forzar):
        print(f"Los últimos precios son del {ult or '—'}: hoy no hubo rueda en Wall Street (feriado) o los precios no se actualizaron. No se manda.")
        return
    if solo_hash:
        # prueba a un suscripto identificado por el hash (sha256) de su email: la dirección no queda escrita en el repo
        import hashlib
        hit = [x for x in suscripciones() if hashlib.sha256(x["email"].strip().lower().encode()).hexdigest() == solo_hash]
        if not hit:
            print("Ese email no está suscripto al resumen: no se manda la prueba.")
            return
        solo = hit[0]["email"].strip().lower()
    if not res.get("resumen") and solo:
        # email de prueba: todavía no hay resumen escrito por la IA
        res = {"fecha": precios.get("actualizado", hoy_ar()), "titulo": "PRUEBA · Así se va a ver tu resumen diario",
               "resumen": ["Este es un email de prueba para revisar el diseño y que el envío funcione. Desde el próximo día hábil, acá vas a leer lo que pasó en el mercado en pocas líneas.",
                           "Los precios del panel de abajo son reales: son los del último cierre de Wall Street."],
               "claves": ["Email de prueba", "Precios reales del último cierre", "El resumen llega cada día hábil apenas cierra Wall Street"]}
    if not res.get("resumen") or (res.get("fecha") != hoy_ar() and not forzar):
        # la tarea de Claude no escribió el resumen de hoy: se arma uno automático con precios y titulares
        print("Sin resumen de la IA para hoy: se arma uno automático con los precios y las noticias.")
        res = resumen_auto(news, precios)
    if not (precios.get("fechas") or []) and not solo:
        print("Sin precios todavía: no se manda nada.")
        return
    ya = leer("email-enviado.json", {}).get("fecha")
    if ya == hoy_ar() and not solo and not forzar:
        print("El resumen de hoy ya se mandó.")
        return
    subs = suscripciones()
    # lista anónima de tickers que piden los suscriptos (sin datos de quién), para priorizar noticias
    demanda = sorted({t for s in subs if s.get("mia", True) for t in (s.get("tickers") or [])})
    with open(os.path.join(DATA, "tickers-demanda.json"), "w", encoding="utf-8") as f:
        json.dump(demanda, f, ensure_ascii=False)
    if solo:
        subs = [s for s in subs if s["email"].lower() == solo] or [{"email": solo, "on": True, "mia": False, "tickers": []}]
    coco_t = sorted({e["t"] for e in cartera.get("entradas", []) if e.get("pv") is None})
    user, pwd = os.environ["GMAIL_USER"].strip(), "".join(os.environ["GMAIL_APP_PASSWORD"].split())
    if len(subs) > MAX_ENVIOS:  # Gmail permite unos 500 por día: si alguien anotara miles de cuentas, no se corta todo
        print(f"Hay {len(subs)} suscriptos: se mandan los primeros {MAX_ENVIOS}")
        subs = subs[:MAX_ENVIOS]
    enviados = 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(user, pwd)
        for s in subs:
            mios = [t for t in (s.get("tickers") or []) if t] if s.get("mia", True) else []
            pdf = None
            if mios:
                try:
                    pdf = pdf_cartera.reporte(mios, precios, news, leer("calendario.json", {}))
                except Exception as e:  # el reporte es un extra: si falla, el email sale igual
                    print("No se pudo armar el PDF de un suscripto:", type(e).__name__)
            cuerpo, texto = armar(s, res, news, coco_t, precios, mep, con_pdf=bool(pdf))
            if pdf:
                texto += "\n\nTu cartera va en el PDF adjunto."
            alt = MIMEMultipart("alternative")
            alt.attach(MIMEText(texto, "plain", "utf-8"))
            alt.attach(MIMEText(cuerpo, "html", "utf-8"))
            if pdf:
                m = MIMEMultipart("mixed")
                m.attach(alt)
                adj = MIMEApplication(pdf, _subtype="pdf")
                adj.add_header("Content-Disposition", "attachment", filename=f"Nasper-tu-cartera-{hoy_ar()}.pdf")
                m.attach(adj)
            else:
                m = alt
            m["Subject"] = f"{res.get('titulo', 'Resumen del mercado')} | Resumen del día"[:150]
            m["From"] = formataddr(("Nasper Capital", user))
            m["To"] = s["email"]
            m["Date"] = formatdate(localtime=False)  # fecha y un identificador único: sin ellos los filtros desconfían
            m["Message-ID"] = make_msgid(domain=user.split("@")[-1])
            m["List-Unsubscribe"] = f"<{APP}#news>"
            try:
                smtp.sendmail(user, [s["email"]], m.as_string())
                enviados += 1
            except smtplib.SMTPException as e:  # sin la dirección: los registros de GitHub son públicos
                print("No se pudo mandar un email:", type(e).__name__, getattr(e, "smtp_code", ""))
            time.sleep(1)
    if not solo:
        with open(os.path.join(DATA, "email-enviado.json"), "w", encoding="utf-8") as f:
            json.dump({"fecha": hoy_ar(), "enviados": enviados}, f)
    print(f"Enviados: {enviados} de {len(subs)} · tickers pedidos: {len(demanda)}")


if __name__ == "__main__":
    main()

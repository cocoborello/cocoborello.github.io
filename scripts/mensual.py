"""Resumen MENSUAL por email (sin IA): el primer día hábil de cada mes, a cada suscripto.

Para cada persona: cómo le fue en el mes a cada acción que sigue (las de su cartera en la app), sus datos
fundamentales clave (crecimiento, margen, P/E, potencial según los analistas) y sus noticias del mes;
además, cómo le fue a la Cartera Nasper y al S&P 500 en el mes.
Todo sale de los archivos que ya bajan los GitHub Actions (data/precios.json, data/fund, data/noticias.json,
data/cartera.json). Nunca manda dos veces el mismo mes (data/email-mensual.json).

Uso: python scripts/mensual.py   (FORZAR=1 lo manda aunque no sea el primer día hábil; SOLO=email, a una sola dirección)
"""
import datetime as dt
import json
import os
import smtplib
import sys
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid

sys.path.insert(0, os.path.dirname(__file__))
from emails import APP, DATA, ESC, FONT, INK, LINE, MUT, NEG, POS, hoy_ar, leer, suscripciones  # noqa: E402

MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]


def primer_habil(d):
    x = d.replace(day=1)
    while x.weekday() >= 5:
        x += dt.timedelta(days=1)
    return x


def pc(x, d=1):
    if x is None:
        return "—"
    v = round(x * 100, d)
    return ("+" if v > 0 else "−" if v < 0 else "") + f"{abs(v):.{d}f}".replace(".", ",") + "%"


def var_mes(cierres, fechas, t, ini, fin):
    """variación entre el último cierre antes de 'ini' y el último cierre hasta 'fin'"""
    c = cierres.get(t) or []
    a = b = None
    for f, v in zip(fechas, c):
        if v is None:
            continue
        if f < ini:
            a = v
        if f <= fin:
            b = v
    return (b / a - 1) if a and b else None


def fund(t):
    f = leer(os.path.join("fund", f"{t}.json"), {}) or {}
    if not f or f.get("etf"):
        return None
    pot = f["objetivo_medio"] / f["precio"] - 1 if f.get("objetivo_medio") and f.get("precio") else None
    return {"ventas": f.get("crec_ventas"), "margen": f.get("margen_operativo"), "pe": f.get("per"), "pot": pot, "nombre": f.get("nombre") or t}


def armar(sub, mes_txt, ini, fin, P, news, coco):
    fechas, cierres = P.get("fechas") or [], P.get("cierres") or {}
    spy = var_mes(cierres, fechas, "SPY", ini, fin)
    mios = [t for t in (sub.get("tickers") or []) if t][:15] if sub.get("mia", True) else []
    filas = []
    for t in mios:
        v, f = var_mes(cierres, fechas, t, ini, fin), fund(t)
        if v is None and not f:
            continue
        datos = []
        if f:
            if f["ventas"] is not None:
                datos.append(f"ventas {pc(f['ventas'], 0)} anual")
            if f["margen"] is not None:
                datos.append(f"margen operativo {pc(f['margen'], 0).lstrip('+')}")
            if f["pe"]:
                datos.append(f"P/E {f['pe']:.1f}".replace(".", ","))
            if f["pot"] is not None:
                datos.append(f"analistas: {pc(f['pot'], 0)} al objetivo")
        nota = [n for n in (news.get("tickers", {}).get(t) or []) if str(n.get("f", "")) >= ini][:2]
        filas.append(f"""<tr><td style="padding:12px 0;border-bottom:1px solid {LINE}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font:800 16px {FONT};color:{INK}">{ESC(t)} <span style="font:400 13px {FONT};color:{MUT}">{ESC((f or {}).get('nombre', ''))[:40]}</span></td>
  <td align="right" style="font:800 16px {FONT};color:{POS if (v or 0) >= 0 else NEG}">{pc(v)}</td></tr></table>
  {f'<div style="font:13px/1.5 {FONT};color:{MUT};margin-top:3px">{ESC(" · ".join(datos))}</div>' if datos else ''}
  {''.join(f'<div style="font:13px/1.5 {FONT};margin-top:4px">{"▲" if n.get("s") == "pos" else "▼" if n.get("s") == "neg" else "●"} <a href="{ESC(n["u"])}" style="color:{INK}">{ESC(n.get("ti", ""))}</a> <span style="color:{MUT}">{ESC(n.get("fu", ""))}</span></div>' for n in nota if str(n.get("u", "")).startswith("https://"))}
</td></tr>""")
    # Cartera Nasper: promedio de sus posiciones abiertas en el mes
    abiertas = [e for e in coco.get("entradas", []) if e.get("pv") is None]
    vc = [var_mes(cierres, fechas, e["t"], max(ini, e.get("f", ini)), fin) for e in abiertas]
    vc = [x for x in vc if x is not None]
    coco_v = sum(vc) / len(vc) if vc else None
    tit = [n for n in (news.get("mercado") or []) if str(n.get("f", "")) >= ini][:4]
    cuerpo = f"""<!doctype html><html><body style="margin:0;background:#f2f5f9"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:#0b1324;padding:26px 24px"><div style="font:800 13px {FONT};color:#2ee59d;letter-spacing:.04em">RESUMEN DEL MES</div>
  <div style="font:800 26px/1.2 {FONT};color:#ffffff;margin-top:6px">Tu {ESC(mes_txt)} en números</div>
  <div style="font:15px {FONT};color:#a9b6cc;margin-top:6px">S&amp;P 500 {pc(spy)} · Cartera Nasper {pc(coco_v)}</div></td></tr>
{f'<tr><td style="padding:22px 24px 4px"><div style="font:800 18px {FONT};color:{INK}">Tus acciones en el mes</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0">{"".join(filas)}</table></td></tr>' if filas else ''}
{f'<tr><td style="padding:18px 24px 4px"><div style="font:800 18px {FONT};color:{INK}">Lo que movió al mercado</div>' + "".join(f'<div style="font:14px/1.55 {FONT};margin-top:8px">• <a href="{ESC(n["u"])}" style="color:{INK}">{ESC(n.get("ti", ""))}</a> <span style="color:{MUT}">{ESC(n.get("fu", ""))}</span></div>' for n in tit if str(n.get("u", "")).startswith("https://")) + '</td></tr>' if tit else ''}
<tr><td style="padding:22px 24px"><a href="{APP}" style="display:inline-block;background:#2ee59d;color:#04130c;font:800 15px {FONT};text-decoration:none;padding:12px 20px;border-radius:12px">Ver tu cartera en vivo</a></td></tr>
<tr><td style="background:#f7f9fc;border-top:1px solid {LINE};padding:18px 24px 22px"><p style="margin:0;font:12px/1.55 {FONT};color:{MUT}">Resumen armado automáticamente con precios de cierre (Yahoo Finance), datos fundamentales y titulares de medios financieros. Es información, no una recomendación de compra o venta. Para darte de baja, <a href="{APP}#news" style="color:{MUT}">abrí la app → Noticias</a> y destildá "Recibir el resumen".</p></td></tr>
</table></td></tr></table></body></html>"""
    texto = f"Tu {mes_txt} en números\nS&P 500 {pc(spy)} · Cartera Nasper {pc(coco_v)}\n\n" + "\n".join(
        f"{t}: {pc(var_mes(cierres, fechas, t, ini, fin))}" for t in mios) + f"\n\nAbrí la app: {APP}"
    return cuerpo, texto


def main():
    hoy = dt.date.fromisoformat(hoy_ar()) if isinstance(hoy_ar(), str) else hoy_ar()
    forzar, solo = os.environ.get("FORZAR") == "1", os.environ.get("SOLO", "").strip().lower()
    if hoy != primer_habil(hoy) and not forzar and not solo:
        print("Hoy no es el primer día hábil del mes: no se manda el resumen mensual.")
        return
    previo = (hoy.replace(day=1) - dt.timedelta(days=1))
    ini, fin = previo.replace(day=1).isoformat(), previo.isoformat()
    clave = previo.strftime("%Y-%m")
    if leer("email-mensual.json", {}).get("mes") == clave and not forzar and not solo:
        print("El resumen mensual de", clave, "ya se mandó.")
        return
    P, news, coco = leer("precios.json", {}), leer("noticias.json", {}), leer("cartera.json", {})
    subs = suscripciones()
    if solo:
        subs = [s for s in subs if s["email"].lower() == solo] or [{"email": solo, "on": True, "mia": False, "tickers": []}]
    mes_txt = f"{MESES[previo.month - 1]} {previo.year}"
    user, pwd = os.environ["GMAIL_USER"].strip(), "".join(os.environ["GMAIL_APP_PASSWORD"].split())
    enviados = 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(user, pwd)
        for s in subs:
            cuerpo, texto = armar(s, mes_txt, ini, fin, P, news, coco)
            m = MIMEMultipart("alternative")
            m["Subject"] = f"Tu {mes_txt} en números | Resumen del mes"
            m["From"] = formataddr(("Nasper Capital", user))
            m["To"] = s["email"]
            m["Date"] = formatdate(localtime=False)  # fecha y un identificador único: sin ellos los filtros desconfían
            m["Message-ID"] = make_msgid(domain=user.split("@")[-1])
            m["List-Unsubscribe"] = f"<{APP}#news>"
            m.attach(MIMEText(texto, "plain", "utf-8"))
            m.attach(MIMEText(cuerpo, "html", "utf-8"))
            try:
                smtp.sendmail(user, [s["email"]], m.as_string())
                enviados += 1
            except smtplib.SMTPException as e:  # sin la dirección: los registros de GitHub son públicos
                print("No se pudo mandar un email:", type(e).__name__, getattr(e, "smtp_code", ""))
            time.sleep(1)
    if not solo:
        with open(os.path.join(DATA, "email-mensual.json"), "w", encoding="utf-8") as f:
            json.dump({"mes": clave, "enviados": enviados}, f)
    print(f"Resumen mensual de {mes_txt}: {enviados} de {len(subs)}")


if __name__ == "__main__":
    main()

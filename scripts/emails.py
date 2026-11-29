"""Manda el resumen diario por email a los suscriptos.

Lee las suscripciones de Firestore (colección "suscripciones") entrando como la cuenta bot,
arma un email por persona con data/resumen.json + data/noticias.json + data/cartera.json
y lo manda por Gmail (SMTP con contraseña de aplicación).

Variables (secretos del repo): BOT_EMAIL, BOT_PASS, GMAIL_USER, GMAIL_APP_PASSWORD.
Opcional: SOLO=email (manda solo a esa dirección, para probar), FORZAR=1 (aunque el resumen no sea de hoy).
"""
import datetime as dt
import html
import json
import os
import smtplib
import sys
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr

import requests

API_KEY = "AIzaSyCqAOEGAAnDZZcT-ACyXNYUrJZHWbK4BdI"  # clave web pública de Firebase (no es secreta)
PROYECTO = "cartera-coco"
APP = "https://cocoborello.github.io/cartera-coco/"
DATA = os.path.join(os.path.dirname(__file__), "..", "data")
ESC = html.escape


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def hoy_ar():
    return (dt.datetime.utcnow() - dt.timedelta(hours=3)).date().isoformat()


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


def suscripciones():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                      json={"email": os.environ["BOT_EMAIL"], "password": os.environ["BOT_PASS"], "returnSecureToken": True}, timeout=30)
    r.raise_for_status()
    tok = r.json()["idToken"]
    out, page = [], None
    while True:
        url = f"https://firestore.googleapis.com/v1/projects/{PROYECTO}/databases/(default)/documents/suscripciones?pageSize=300"
        if page:
            url += "&pageToken=" + page
        r = requests.get(url, headers={"Authorization": "Bearer " + tok}, timeout=30)
        r.raise_for_status()
        j = r.json()
        for d in j.get("documents", []):
            f = {k: valor(v) for k, v in d.get("fields", {}).items()}
            if f.get("on") and f.get("email"):
                out.append(f)
        page = j.get("nextPageToken")
        if not page:
            return out


def nota(n, t=None):
    link = n.get("u") if str(n.get("u", "")).startswith("https://") else None
    tit = ESC(n.get("ti", ""))
    if link:
        tit = f'<a href="{ESC(link)}" style="color:#0b1324;text-decoration:none">{tit}</a>'
    chip = (f'<span style="display:inline-block;font:700 12px Arial,sans-serif;color:#0b9b65;background:#e6f7ef;'
            f'border-radius:6px;padding:2px 8px;margin-right:6px">{ESC(t)}</span>') if t else ""
    meta = " · ".join(x for x in [fdate(n["f"]) if n.get("f") else "", ESC(n.get("fu", ""))] if x)
    return (f'<tr><td style="padding:12px 0;border-bottom:1px solid #e8edf4">'
            f'<div style="font:12px Arial,sans-serif;color:#5d6b84">{chip}{meta}</div>'
            f'<div style="font:700 16px/1.35 Arial,sans-serif;margin:6px 0 4px">{tit}</div>'
            f'<div style="font:14px/1.5 Arial,sans-serif;color:#33415a">{ESC(n.get("r", ""))}</div></td></tr>')


def sin_nota(t):
    return (f'<tr><td style="padding:10px 0;border-bottom:1px solid #e8edf4;font:14px Arial,sans-serif;color:#5d6b84">'
            f'<b style="color:#0b1324">{ESC(t)}</b> · sin novedades relevantes en los últimos días.</td></tr>')


def seccion(titulo, filas):
    if not filas:
        return ""
    return (f'<h2 style="font:800 18px Arial,sans-serif;color:#0b1324;margin:28px 0 4px">{ESC(titulo)}</h2>'
            f'<table role="presentation" width="100%" cellspacing="0" cellpadding="0">{"".join(filas)}</table>')


def armar(sub, res, news, coco_t):
    por_t = news.get("tickers", {})
    mios = [t for t in (sub.get("tickers") or []) if t] if sub.get("mia", True) else []
    f_mios = []
    for t in mios:
        ns = sorted(por_t.get(t, []), key=lambda n: n.get("f", ""), reverse=True)
        f_mios.append(nota(ns[0], t) if ns else sin_nota(t))
    f_coco = []
    for t in coco_t:
        ns = sorted(por_t.get(t, []), key=lambda n: n.get("f", ""), reverse=True)
        f_coco.append(nota(ns[0], t) if ns else sin_nota(t))
    mercado = [nota(n) for n in (news.get("mercado") or [])[:3]]
    parrafos = "".join(f'<p style="font:15px/1.6 Arial,sans-serif;color:#0b1324;margin:0 0 12px">{ESC(p)}</p>' for p in res.get("resumen", []))
    claves = "".join(f'<li style="margin:0 0 6px">{ESC(k)}</li>' for k in res.get("claves", []))
    claves = f'<ul style="font:14px/1.5 Arial,sans-serif;color:#33415a;padding-left:20px;margin:6px 0 0">{claves}</ul>' if claves else ""
    cuerpo = f"""<!doctype html><html lang="es"><body style="margin:0;background:#eef2f8">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#eef2f8"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#070b14;padding:20px 24px">
  <table role="presentation" cellspacing="0" cellpadding="0"><tr>
  <td><img src="{APP}logo-256.png" width="48" height="48" alt="" style="border-radius:50%;display:block;border:2px solid #2ee59d"></td>
  <td style="padding-left:12px"><div style="font:800 18px Arial,sans-serif;color:#e9eef7">Coco Borello</div>
  <div style="font:13px Arial,sans-serif;color:#8796b0">Resumen del día · {fdate(res.get("fecha", hoy_ar()))}</div></td></tr></table>
</td></tr>
<tr><td style="padding:24px">
  <div style="font:700 12px Arial,sans-serif;color:#0b9b65;letter-spacing:.08em;text-transform:uppercase">Lo que pasó hoy en el mercado</div>
  <h1 style="font:800 22px/1.25 Arial,sans-serif;color:#0b1324;margin:6px 0 14px">{ESC(res.get("titulo", "Resumen del mercado"))}</h1>
  {parrafos}{claves}
  {seccion("Noticias del mercado", mercado)}
  {seccion("Tu cartera", f_mios)}
  {seccion("Cartera Coco", f_coco)}
  <p style="margin:28px 0 0"><a href="{APP}" style="display:inline-block;background:#0b9b65;color:#ffffff;font:700 15px Arial,sans-serif;text-decoration:none;padding:12px 20px;border-radius:12px">Abrir la app</a>
  &nbsp; <a href="https://www.youtube.com/@cocoborello?sub_confirmation=1" style="font:700 14px Arial,sans-serif;color:#ff0033;text-decoration:none">YouTube @cocoborello</a></p>
</td></tr>
<tr><td style="padding:16px 24px 22px;background:#f6f8fc;font:12px/1.5 Arial,sans-serif;color:#5d6b84">
  Resumen escrito por IA a partir de noticias del día (Bigdata.com y comunicados de las empresas). Puede tener errores. No es una recomendación de compra o venta.<br>
  Lo recibís porque te suscribiste en la app. Para darte de baja: <a href="{APP}#news" style="color:#5d6b84">abrí la app → Noticias</a> y destildá "Recibir el resumen diario".
</td></tr></table></td></tr></table></body></html>"""
    texto = (res.get("titulo", "") + "\n\n" + "\n\n".join(res.get("resumen", [])) + f"\n\nAbrí la app: {APP}\n"
             "Para darte de baja: app → Noticias → destildá 'Recibir el resumen diario'.")
    return cuerpo, texto


def main():
    res, news, cartera = leer("resumen.json", {}), leer("noticias.json", {}), leer("cartera.json", {})
    solo, forzar = os.environ.get("SOLO", "").strip().lower(), os.environ.get("FORZAR") == "1"
    if not res.get("resumen"):
        sys.exit("No hay resumen del día (data/resumen.json); no se manda nada.")
    if res.get("fecha") != hoy_ar() and not forzar and not solo:
        print(f"El resumen es del {res.get('fecha')} y hoy es {hoy_ar()}: no se manda (evita repetir).")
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
    user, pwd = os.environ["GMAIL_USER"], os.environ["GMAIL_APP_PASSWORD"]
    enviados = 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(user, pwd)
        for s in subs:
            cuerpo, texto = armar(s, res, news, coco_t)
            m = MIMEMultipart("alternative")
            m["Subject"] = f"Resumen del día · {res.get('titulo', 'Mercado')}"[:150]
            m["From"] = formataddr(("Cartera Coco Borello", user))
            m["To"] = s["email"]
            m["List-Unsubscribe"] = f"<{APP}#news>"
            m.attach(MIMEText(texto, "plain", "utf-8"))
            m.attach(MIMEText(cuerpo, "html", "utf-8"))
            try:
                smtp.sendmail(user, [s["email"]], m.as_string())
                enviados += 1
            except smtplib.SMTPException as e:
                print("No se pudo mandar a una dirección:", e)
            time.sleep(1)
    if not solo:
        with open(os.path.join(DATA, "email-enviado.json"), "w", encoding="utf-8") as f:
            json.dump({"fecha": hoy_ar(), "enviados": enviados}, f)
    print(f"Enviados: {enviados} de {len(subs)} · tickers pedidos: {len(demanda)}")


if __name__ == "__main__":
    main()

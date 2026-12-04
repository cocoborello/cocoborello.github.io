"""Manda el email de bienvenida a las cuentas nuevas de la app.

La app deja una nota en Firestore ("bienvenida/{uid}") cuando alguien crea su cuenta y su email está verificado
(las reglas solo aceptan el email de la propia cuenta). Este script entra como la cuenta bot, lee las notas,
manda un email a cada una y la borra (así nunca se manda dos veces).

Variables (secretos del repo): BOT_EMAIL, BOT_PASS, GMAIL_USER, GMAIL_APP_PASSWORD.
"""
import html
import os
import smtplib
import sys
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid

import requests

API_KEY = "AIzaSyCqAOEGAAnDZZcT-ACyXNYUrJZHWbK4BdI"  # clave web pública de Firebase (no es secreta) · secret-scanner: ok
BASE = "https://firestore.googleapis.com/v1/projects/cartera-coco/databases/(default)/documents"
APP = "https://naspercapital.ar/"
MAX = 100
VIA = {"google": "con tu cuenta de Google", "apple": "con tu cuenta de Apple", "x": "con tu cuenta de X", "email": "con tu email y tu contraseña"}
FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def token():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                      json={"email": os.environ["BOT_EMAIL"], "password": os.environ["BOT_PASS"], "returnSecureToken": True}, timeout=30)
    r.raise_for_status()
    return r.json()["idToken"]


def notas(tok):
    r = requests.get(f"{BASE}/bienvenida?pageSize={MAX}", headers={"Authorization": "Bearer " + tok}, timeout=30)
    r.raise_for_status()
    for d in r.json().get("documents", []):
        f = {k: v.get("stringValue", "") for k, v in d.get("fields", {}).items()}
        yield d["name"], f


def armar(nombre, via):
    hola = f"¡Hola, {html.escape(nombre.split()[0])}!" if nombre.strip() else "¡Hola!"
    pasos = [("Cargá tu cartera", "Importá el archivo de movimientos de tu broker (Balanz, IOL, Cocos y otros) o agregá tus compras a mano."),
             ("Mirá cómo te va", "Tu saldo en dólar MEP, CCL o pesos, contra el S&amp;P 500, con tus métricas y tus bonos."),
             ("Recibí el resumen", "Cada día hábil, apenas cierra Wall Street, te llega por email lo que pasó en el mercado y en tu cartera.")]
    filas = "".join(f'<tr><td style="padding:10px 0;border-top:1px solid #e6ebf2"><div style="font:700 15px {FONT};color:#0b1324">{i}. {t}</div>'
                    f'<div style="font:14px/1.5 {FONT};color:#33415a;margin-top:2px">{x}</div></td></tr>' for i, (t, x) in enumerate(pasos, 1))
    cuerpo = f'''<!doctype html><html lang="es"><body style="margin:0;background:#f2f5f9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f5f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border-radius:14px">
<tr><td style="padding:28px 28px 8px"><div style="font:800 12px {FONT};color:#0b9b65;letter-spacing:.1em;text-transform:uppercase">Nasper Capital</div>
<h1 style="font:800 26px/1.2 {FONT};color:#0b1324;margin:10px 0 6px">{hola} Tu cuenta ya está creada</h1>
<p style="font:15px/1.55 {FONT};color:#33415a;margin:0">Bienvenido/a a Nasper Capital. Entraste {VIA.get(via, VIA["email"])}: con eso mismo vas a entrar desde cualquier celular o compu, y tu cartera se guarda sola en la nube.</p></td></tr>
<tr><td style="padding:8px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">{filas}</table></td></tr>
<tr><td style="padding:14px 28px 26px"><a href="{APP}" style="display:inline-block;background:#0b9b65;color:#fff;text-decoration:none;font:700 15px {FONT};padding:12px 22px;border-radius:10px">Abrir la app</a>
<p style="font:12px/1.5 {FONT};color:#6b7890;margin:18px 0 0">Si no creaste esta cuenta, ignorá este email. Podés cambiar tus datos, descargar o borrar tu cuenta en la app, en «Mi cuenta». La app es información, no una recomendación de inversión.</p></td></tr>
</table></td></tr></table></body></html>'''
    texto = (f"{hola} Tu cuenta de Nasper Capital ya está creada.\n\nEntraste {VIA.get(via, VIA['email'])}.\n"
             f"1) Cargá tu cartera. 2) Mirá cómo te va. 3) Recibí el resumen cada día hábil apenas cierra Wall Street.\n\nAbrir la app: {APP}\n"
             "Si no creaste esta cuenta, ignorá este email.")
    return cuerpo, html.unescape(texto)


def main():
    if not os.environ.get("BOT_EMAIL") or not os.environ.get("GMAIL_APP_PASSWORD"):
        print("Faltan los secretos del repo; no se manda nada.")
        sys.exit(0)
    tok = token()
    try:
        pend = list(notas(tok))
    except requests.HTTPError as e:
        if e.response is not None and e.response.status_code == 403:
            # Firestore no deja leer "bienvenida": falta publicar firestore.rules en la consola de Firebase.
            # No se marca como falla (si no, GitHub manda un email cada 30 minutos); queda el aviso en el registro.
            print("::warning::Firestore rechazó la lectura de 'bienvenida' (403). Publicá firestore.rules en la consola de Firebase "
                  "(Firestore Database > Reglas). Hasta entonces no se mandan emails de bienvenida; la app reintenta dejar la nota en los 3 días siguientes a crear la cuenta.")
            return
        raise
    if not pend:
        print("Sin cuentas nuevas.")
        return
    user, pwd = os.environ["GMAIL_USER"].strip(), "".join(os.environ["GMAIL_APP_PASSWORD"].split())
    enviados = 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(user, pwd)
        for nombre_doc, f in pend:
            email = f.get("email", "").strip()
            if "@" in email and len(email) < 200:
                cuerpo, texto = armar(f.get("nombre", "")[:40], f.get("via", "email"))
                m = MIMEMultipart("alternative")
                m["Subject"] = "¡Bienvenido/a a Nasper Capital! Tu cuenta ya está creada"
                m["From"] = formataddr(("Nasper Capital", user))
                m["To"] = email
                m["Date"] = formatdate(localtime=False)
                m["Message-ID"] = make_msgid(domain=user.split("@")[-1])
                m.attach(MIMEText(texto, "plain", "utf-8"))
                m.attach(MIMEText(cuerpo, "html", "utf-8"))
                try:
                    smtp.sendmail(user, [email], m.as_string())
                    enviados += 1
                except smtplib.SMTPException as e:  # sin la dirección: los registros de GitHub son públicos
                    print("No se pudo mandar un email:", type(e).__name__, getattr(e, "smtp_code", ""))
                    continue
            # mandado (o nota inválida): se borra la nota
            requests.delete(f"https://firestore.googleapis.com/v1/{nombre_doc}", headers={"Authorization": "Bearer " + tok}, timeout=30)
            time.sleep(1)
    print(f"Bienvenidas enviadas: {enviados} de {len(pend)}")


if __name__ == "__main__":
    main()

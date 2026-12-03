"""Avisos en el celular (Web Push) para quien los activó en la app.

Qué avisa (cada persona elige en Inicio → "Avisos en tu celular"):
  · coco    la Cartera Nasper compró o vendió (compara data/cartera.json con lo que ya se avisó)
  · mov     un activo suyo se movió 4 % o más en el último cierre
  · div     mañana es el último día para cobrar el dividendo de un activo suyo (fecha ex)
  · alerta  se cumplió una de sus alertas de precio (con el último cierre)
Cada aviso se manda una sola vez (estado en data/avisos-estado.json). Sin datos personales en el estado:
solo marcas de "ya avisado" por un código anónimo.

Secretos: BOT_EMAIL y BOT_PASS (cuenta bot que puede leer la colección "push") y VAPID_PRIVATE (clave privada
de los avisos, en PEM). Si falta alguno, no hace nada.
Uso: python3 scripts/avisos.py            (manda)
     PRUEBA=1 python3 scripts/avisos.py   (muestra qué mandaría, sin mandar ni guardar)
"""
import datetime as dt
import hashlib
import json
import os
import re
import sys

import requests

API_KEY = "AIzaSyCqAOEGAAnDZZcT-ACyXNYUrJZHWbK4BdI"  # clave web pública de Firebase (no es secreta) · secret-scanner: ok
PROYECTO = "cartera-coco"
APP = "https://cocoborello.github.io/"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
TICKER_OK = re.compile(r"^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$")
PRUEBA = os.environ.get("PRUEBA") == "1"


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def hoy_ar():
    return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date()


def valor(v):
    if "stringValue" in v:
        return v["stringValue"]
    if "booleanValue" in v:
        return v["booleanValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return v["doubleValue"]
    if "arrayValue" in v:
        return [valor(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return {k: valor(x) for k, x in v["mapValue"].get("fields", {}).items()}
    return None


def suscriptos():
    r = requests.post(f"https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={API_KEY}",
                      json={"email": os.environ["BOT_EMAIL"], "password": os.environ["BOT_PASS"], "returnSecureToken": True}, timeout=30)
    r.raise_for_status()
    tok, out, page = r.json()["idToken"], [], None
    while True:
        url = f"https://firestore.googleapis.com/v1/projects/{PROYECTO}/databases/(default)/documents/push?pageSize=300"
        if page:
            url += "&pageToken=" + page
        r = requests.get(url, headers={"Authorization": "Bearer " + tok}, timeout=30)
        if r.status_code == 404:
            return out
        r.raise_for_status()
        j = r.json()
        for d in j.get("documents", []):
            f = {k: valor(v) for k, v in d.get("fields", {}).items()}
            sub = f.get("sub") or {}
            if not (isinstance(sub, dict) and push_ok(str(sub.get("endpoint", ""))) and sub.get("p256dh") and sub.get("auth")):
                continue
            f["uid"] = d["name"].rsplit("/", 1)[-1]
            f["tickers"] = [t for t in (str(x).upper() for x in (f.get("tickers") or []) if isinstance(x, str)) if TICKER_OK.match(t)][:60]
            f["alertas"] = [a for a in (f.get("alertas") or []) if isinstance(a, dict) and TICKER_OK.match(str(a.get("t", "")).upper()) and isinstance(a.get("p"), (int, float))][:30]
            f["op"] = f.get("op") if isinstance(f.get("op"), dict) else {}
            out.append(f)
        page = j.get("nextPageToken")
        if not page:
            return out


def cierres():
    """último cierre y variación del día por ticker (base principal)"""
    P = leer("precios.json", {})
    out = {}
    for t, serie in (P.get("cierres") or {}).items():
        vals = [v for v in serie if v is not None]
        if len(vals) >= 2 and vals[-2]:
            out[t] = (vals[-1], vals[-1] / vals[-2] - 1)
    return out, (P.get("fechas") or [""])[-1]


# ---------- renta fija: precios de bonos y ON (data912) y fechas de cobro ----------
SOBERANOS = {"29": "2029-07-09", "30": "2030-07-09", "35": "2035-07-09", "38": "2038-01-09", "41": "2041-07-09", "46": "2046-07-09"}


def precios_bonos():
    """precio y variación del día de bonos, BOPREAL y ON en dólares (especie D), para las alertas de precio y de TIR"""
    out = {}
    for e in ("arg_bonds", "arg_corp"):
        try:
            for x in requests.get(f"https://data912.com/live/{e}", timeout=30).json():
                t, c = str(x.get("symbol", "")), x.get("c")
                if t.endswith("D") and isinstance(c, (int, float)) and c > 0:
                    out[t] = (c, (x.get("pct_change") or 0) / 100)
        except (requests.RequestException, ValueError, AttributeError):
            pass
    return out


def mas_meses(iso, n):
    d = dt.date.fromisoformat(iso)
    m = d.month - 1 + n
    y, m = d.year + m // 12, m % 12 + 1
    for dia in (d.day, 30, 29, 28):
        try:
            return dt.date(y, m, dia).isoformat()
        except ValueError:
            continue


def fechas_cobro(t, ons):
    """fechas en que paga un bono o una ON (intereses o capital), las mismas que calcula la app (bonos.js)"""
    m = re.match(r"^(?:GD|AL|AE)(29|30|35|38|41|46)D?$", t)
    if m:
        venc, out, f = SOBERANOS[m.group(1)], [], "2021-01-09"
        while f <= venc:
            out.append(f)
            f = mas_meses(f, 6)
        return out
    if re.match(r"^BP[A-D]7D$", t):
        return ["2026-10-31", "2027-04-30", "2027-10-31"]
    if t == "BPA8D":
        return ["2026-10-31", "2027-04-30", "2027-10-31", "2028-04-30", "2028-10-31"]
    o = ons.get(t)
    if o and o.get("ok") and o.get("frec"):
        paso, out = round(12 / o["frec"]), []
        for i in range(400):
            f = mas_meses(o["venc"], -paso * i)
            if f <= o.get("emision", "2000-01-01"):
                break
            out.append(f)
        return sorted(set(out) | {a[0] for a in (o.get("amort") or [])})
    return []


# ---------- Web Push sin dependencias raras: cifrado RFC 8291 (aes128gcm) y firma VAPID RFC 8292 ----------
import base64
import os as _os
import time as _time
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF, HKDFExpand
from urllib.parse import urlparse

b64d = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
b64e = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")


def cifrar(p256dh, auth, mensaje):
    ua_pub = b64d(p256dh)
    yo = ec.generate_private_key(ec.SECP256R1())
    yo_pub = yo.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    comp = yo.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), ua_pub))
    ikm = HKDF(hashes.SHA256(), 32, b64d(auth), b"WebPush: info\x00" + ua_pub + yo_pub).derive(comp)
    sal = _os.urandom(16)
    cek = HKDF(hashes.SHA256(), 16, sal, b"Content-Encoding: aes128gcm\x00").derive(ikm)
    nonce = HKDF(hashes.SHA256(), 12, sal, b"Content-Encoding: nonce\x00").derive(ikm)
    cuerpo = AESGCM(cek).encrypt(nonce, mensaje + b"\x02", None)
    return sal + (4096).to_bytes(4, "big") + bytes([len(yo_pub)]) + yo_pub + cuerpo


PUSH_HOSTS = ("fcm.googleapis.com", "updates.push.services.mozilla.com")


def push_ok(url):
    """solo se manda a los servicios de avisos de los navegadores (Chrome, Firefox, Safari, Edge)"""
    from urllib.parse import urlparse
    u = urlparse(url)
    h = (u.hostname or "").lower()
    return u.scheme == "https" and (h in PUSH_HOSTS or h.endswith(".push.apple.com") or h.endswith(".notify.windows.com"))


def vapid(endpoint, pem):
    clave = serialization.load_pem_private_key(pem.encode(), None)
    u = urlparse(endpoint)
    cab = b64e(json.dumps({"typ": "JWT", "alg": "ES256"}, separators=(",", ":")).encode())
    dat = b64e(json.dumps({"aud": f"{u.scheme}://{u.netloc}", "exp": int(_time.time()) + 12 * 3600, "sub": APP}, separators=(",", ":")).encode())
    r, s_ = decode_dss_signature(clave.sign(f"{cab}.{dat}".encode(), ec.ECDSA(hashes.SHA256())))
    firma = b64e(r.to_bytes(32, "big") + s_.to_bytes(32, "big"))
    pub = b64e(clave.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))
    return f"vapid t={cab}.{dat}.{firma}, k={pub}"


class PushError(Exception):
    def __init__(self, code):
        super().__init__(code); self.code = code


def enviar(sub, datos, pem):
    r = requests.post(sub["endpoint"], data=cifrar(sub["p256dh"], sub["auth"], json.dumps(datos, ensure_ascii=False).encode()),
                      headers={"Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": str(12 * 3600),
                               "Urgency": "normal", "Authorization": vapid(sub["endpoint"], pem)}, timeout=20)
    if r.status_code >= 300:
        raise PushError(r.status_code)


def anonimo(uid):
    return hashlib.sha256(("cc-avisos:" + uid).encode()).hexdigest()[:16]


def main():
    if not all(os.environ.get(k) for k in ("BOT_EMAIL", "BOT_PASS", "VAPID_PRIVATE")):
        print("::warning::Faltan secretos (BOT_EMAIL, BOT_PASS o VAPID_PRIVATE): no se mandan avisos.")
        # sin las claves todavía no hay avisos que mandar: se deja la advertencia y se termina sin error (si no, GitHub
        # manda un mail de "falló" cada vez que corre). Cuando se carguen los secretos, empieza a mandar solo.
        sys.exit(0)

    estado = leer("avisos-estado.json", {})
    hechos = set(estado.get("hechos", []))
    hoy = hoy_ar()
    manana = (hoy + dt.timedelta(days=1)).isoformat()

    # 1) movimientos de la Cartera Nasper no avisados todavía (para todos los que lo eligieron)
    cart = leer("cartera.json", {})
    coco_ev = []
    for e in cart.get("entradas", []):
        k = f"coco|{e.get('t')}|{e.get('f')}|{e.get('fv', '')}"
        if k not in estado.get("coco", []):
            if e.get("fv"):
                coco_ev.append((k, f"La Cartera Nasper vendió {e['t']}", f"A US$ {e.get('pv')} · tocá para ver la Cartera Nasper"))
            else:
                coco_ev.append((k, f"La Cartera Nasper compró {e['t']}", f"{e.get('n') or e['t']} a US$ {e.get('px')} · tocá para ver la Cartera Nasper"))
    primera_vez = "coco" not in estado  # la primera corrida solo registra lo que ya había (no avisa lo viejo)

    C, fecha_cierre = cierres()
    C.update(precios_bonos())
    ons = {o["t"]: o for o in (leer("ons.json", {}) or {}).get("ons", [])}
    cal = (leer("calendario.json", {}) or {}).get("ev", {})
    subs = suscriptos()
    print(f"{len(subs)} suscriptos a avisos · {len(coco_ev)} movimientos de la Cartera Nasper nuevos · cierre {fecha_cierre}")

    pem = os.environ["VAPID_PRIVATE"]
    enviados, caidos = 0, 0
    if True:
        for s in subs:
            op, quien = s["op"], anonimo(s["uid"])
            avisos = []
            if op.get("coco", True) and not primera_vez:
                avisos += [(f"{quien}|{k}", t, b, APP + "#coco") for k, t, b in coco_ev]
            if op.get("mov", True):
                for t in s["tickers"]:
                    if t in C and abs(C[t][1]) >= 0.04:
                        sube = C[t][1] > 0
                        avisos.append((f"{quien}|mov|{t}|{fecha_cierre}", f"{t} {'subió' if sube else 'bajó'} {abs(C[t][1]) * 100:.1f} %".replace(".", ","),
                                       f"Cerró en US$ {C[t][0]:.2f}".replace(".", ",") + " · tocá para ver el gráfico", APP + "#graf"))
            if op.get("div", True):
                for t in s["tickers"]:
                    e = cal.get(t) or {}
                    if e.get("ex") == manana:
                        avisos.append((f"{quien}|div|{t}|{manana}", f"Mañana corta el dividendo de {t}",
                                       f"Para cobrarlo tenés que tener {t} hoy" + (f" (US$ {e['div']} por acción)".replace(".", ",") if e.get("div") else ""), APP + "#mia"))
            if op.get("bonos", True):
                for t in s["tickers"]:
                    if manana in fechas_cobro(t, ons):
                        avisos.append((f"{quien}|cobro|{t}|{manana}", f"Mañana cobrás {t}",
                                       "Paga intereses (y capital si le toca amortizar). Tocá para ver tu calendario de cobros.", APP + "#arg"))
            if op.get("alerta", True):
                for a in s["alertas"]:
                    t = str(a["t"]).upper()
                    if t not in C:
                        continue
                    p, ok = C[t][0], (C[t][0] <= a["p"] if a.get("c") == "<" else C[t][0] >= a["p"])
                    if ok:
                        if isinstance(a.get("tir"), (int, float)):  # alerta de TIR (bonos y ON): se guardó como el precio equivalente
                            avisos.append((f"{quien}|al|{t}|{a.get('c')}|{a['p']}|{fecha_cierre}", f"{t} llegó a {a['tir']:.2f} % de TIR".replace(".", ","),
                                           f"Precio US$ {p:.2f} (el que corresponde a esa TIR) · tocá para ver la ficha".replace(".", ","), APP + "#arg"))
                        else:
                            avisos.append((f"{quien}|al|{t}|{a.get('c')}|{a['p']}|{fecha_cierre}", f"Alerta: {t} {'bajó de' if a.get('c') == '<' else 'superó'} US$ {a['p']}".replace(".", ","),
                                           f"Cerró en US$ {p:.2f}".replace(".", ","), APP + "#graf"))
            nuevos = [a for a in avisos if a[0] not in hechos][:4]  # como mucho 4 por corrida, para no molestar
            for k, titulo, cuerpo, url in nuevos:
                if PRUEBA:
                    print(f"  [prueba] {quien}: {titulo} — {cuerpo}")
                    continue
                try:
                    enviar(s["sub"], {"title": titulo, "body": cuerpo, "url": url, "tag": k.split("|")[1]}, pem)
                    hechos.add(k); enviados += 1
                except (PushError, requests.RequestException) as e:
                    code = getattr(e, "code", None)
                    if code in (404, 410):
                        caidos += 1  # el navegador dio de baja la suscripción: la app la renueva al abrirse
                        break
                    print(f"  aviso no enviado ({code})")

    print(f"Avisos enviados: {enviados} · suscripciones vencidas: {caidos}")
    if PRUEBA:
        return
    estado["coco"] = sorted(set(estado.get("coco", [])) | {k for k, _, _ in coco_ev})
    # se guardan solo las marcas de los últimos 30 días (llevan la fecha al final)
    lim = (hoy - dt.timedelta(days=30)).isoformat()
    estado["hechos"] = sorted(h for h in hechos if not re.search(r"\d{4}-\d{2}-\d{2}$", h) or h[-10:] >= lim)
    estado["actualizado"] = hoy.isoformat()
    with open(os.path.join(DATA, "avisos-estado.json"), "w", encoding="utf-8") as f:
        json.dump(estado, f, ensure_ascii=False, indent=0)


if __name__ == "__main__":
    try:
        main()
    except requests.HTTPError as e:
        sys.exit(f"Error leyendo las suscripciones: {e}")

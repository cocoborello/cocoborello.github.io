"""Junta las noticias del día de los mejores medios (feeds RSS públicos, sin claves) y las deja en data/noticias.json.

- Mercado de EE. UU., economía y política que mueve al mercado, Argentina y cripto: medios grandes y Google Noticias en español.
- Cada activo de la app (Cartera Nasper, carteras de los usuarios y base principal): Google Noticias en español (cientos de sitios).
- Todo en español: las notas en inglés se descartan.
- Cada nota lleva un tono: "pos" (positiva para el activo o el mercado), "neg" o "neu", calculado con un léxico financiero.

Formato (compatible con la app y los emails):
{"actualizado": "...", "mercado": [N], "macro": [N], "argentina": [N], "cripto": [N], "tickers": {"NVDA": [N]}}
N = {"f": "AAAA-MM-DD", "ti": "titular", "r": "bajada corta", "fu": "medio", "u": "https://...", "s": "pos|neg|neu"}
"""
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import time
import urllib.parse
import xml.etree.ElementTree as ET

import requests

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
UA = {"User-Agent": "Mozilla/5.0 (compatible; CarteraCocoBot/1.0)"}
HOY = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=3)).date()  # el día en Argentina
MAX_DIAS = 5


def leer(nombre, defecto):
    try:
        with open(os.path.join(DATA, nombre), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def gnews(q, n=8):
    """Google Noticias en español latinoamericano: titulares de cientos de medios."""
    u = "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q + " when:3d", "hl": "es-419", "gl": "AR", "ceid": "AR:es-419"})
    return feed(u, n, google=True)


# ---------- lectura de feeds ----------
def limpiar(t):
    t = html.unescape(re.sub(r"<[^>]+>", " ", t or ""))
    return re.sub(r"\s+", " ", t).strip()


def fecha_de(txt):
    if not txt:
        return None
    try:
        return email.utils.parsedate_to_datetime(txt).date()
    except (TypeError, ValueError):
        pass
    m = re.match(r"(\d{4}-\d{2}-\d{2})", txt)
    return dt.date.fromisoformat(m.group(1)) if m else None


def hora_de(txt):
    """Fecha y hora de publicación en UTC ("2026-12-01T14:05Z"), para mostrar a qué hora salió la noticia."""
    try:
        d = email.utils.parsedate_to_datetime(txt)
        if d.tzinfo is None:
            return None
        return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    except (TypeError, ValueError):
        return None


def feed(url, n=10, fuente=None, google=False):
    try:
        r = requests.get(url, headers=UA, timeout=20)
        r.raise_for_status()
        root = ET.fromstring(r.content)
    except Exception as e:  # noqa: BLE001 - un feed caído no frena el resto
        print("  feed sin respuesta:", url[:90], e)
        return []
    out = []
    for it in root.iter("item"):
        ti = limpiar(it.findtext("title"))
        link = (it.findtext("link") or "").strip()
        f = fecha_de(it.findtext("pubDate") or it.findtext("{http://purl.org/dc/elements/1.1/}date"))
        desc = limpiar(it.findtext("description"))
        fu = fuente
        if google:
            src = it.find("source")
            fu = (src.text or "").strip() if src is not None and src.text else fu
            if fu and ti.endswith(" - " + fu):
                ti = ti[: -len(fu) - 3]
            desc = ""  # la bajada de Google repite el titular
        if not ti or not link.startswith("https://") or not f or (HOY - f).days > MAX_DIAS:
            continue
        if desc and (desc.lower().startswith(ti.lower()[:40]) or len(desc) < 30):
            desc = ""
        h = hora_de(it.findtext("pubDate") or "")
        out.append({"f": f.isoformat(), **({"h": h} if h else {}), "ti": ti[:180], "r": desc[:260], "fu": (fu or urllib.parse.urlparse(link).netloc.replace("www.", ""))[:40], "u": link})
        if len(out) >= n:
            break
    return out


# ---------- tono de la noticia (léxico financiero, español e inglés) ----------
POS = """sube suben subio subieron alza alzas avanza avanzan avanzo repunta repunte rebota rebote record récord máximo maximos máximos
gana ganan ganancia ganancias crece crecen crecimiento supera superó superan mejora mejoras mejor optimismo impulsa impulso dispara disparan
beneficio beneficios positivo positiva fuerte sólido solido aprueba aprobó acuerdo dividendo recompra expansión expande lanza lanzamiento
adquisición recomendación sobreponderar alcista boom eleva elevó elevan duplica triplica histórico
rises rise rose gains gain jumps jump surges surge soars soar rally rallies record beats beat upgrade upgraded outperform bullish strong growth
profit profits raises raise boosts boost approval approves deal wins win expands buyback higher tops inflows entradas""".split()
NEG = """cae caen cayó cayeron caída caidas caídas baja bajan bajó bajaron desploma desplome derrumbe hunde hunden pierde pierden pérdida pérdidas
retrocede retroceso recorta recorte recortes despidos crisis riesgo temor temores miedo incertidumbre negativo negativa débil debil peor
advierte alerta investigación multa multas sanción sanciones aranceles guerra quiebra default inflación recesión rebaja
bajista liquidación decepciona decepción frena freno
falls fall fell drops drop plunges plunge slumps slump tumbles tumble sinks sink loses loss losses miss misses downgrade downgraded
bearish weak warns warning lawsuit probe fine fines tariffs recession inflation cuts cut layoffs crash selloff sell-off lower outflows salidas fuga""".split()
# frases que invierten el sentido de las palabras sueltas (pesan más)
FRASES_POS = ["baja de tasas", "recorte de tasas", "baja las tasas", "supera las expectativas", "superar las expectativas", "beats estimates", "rate cut", "record high", "máximo histórico",
              "riesgo país baja", "riesgo pais baja", "baja el riesgo país", "cae el riesgo país", "perfora", "baja la inflación", "cae la inflación", "inflación baja", "desacelera la inflación", "inflación se desacelera"]
FRASES_NEG = ["quedó fuera", "queda fuera", "fuera de las", "no logra", "no alcanza", "más caro", "mas caro", "por debajo", "subida de tasas", "suba de tasas", "sube la inflación", "venta masiva", "rate hike", "por debajo de lo esperado", "misses estimates", "riesgo país sube", "sube el riesgo país", "se acelera la inflación"]


def tono(texto):
    t = " " + texto.lower() + " "
    s = sum(1 for f in FRASES_POS if f in t) * 3 - sum(1 for f in FRASES_NEG if f in t) * 3
    pal = re.findall(r"[a-záéíóúñ\-]+", t)
    s += sum(1 for w in pal if w in POS) - sum(1 for w in pal if w in NEG)
    return "pos" if s >= 1 else "neg" if s <= -1 else "neu"


def con_tono(L):
    for n in L:
        n["s"] = tono(n["ti"] + " " + n.get("r", ""))
    return L


def unicos(L, n):
    vistos, out = set(), []
    for x in sorted(L, key=lambda y: y.get("h") or y["f"], reverse=True):
        k = re.sub(r"[^a-z0-9]", "", x["ti"].lower())[:60]
        if k in vistos:
            continue
        vistos.add(k)
        out.append(x)
        if len(out) >= n:
            break
    return out


# solo notas de economía y mercados en las secciones generales
FINANZAS = re.compile(r"d[oó]lar|bonos?|acciones|mercado|bolsa|inflaci[oó]n|tasas?|riesgo pa[ií]s|merval|adrs?|bcra|fmi|econom|pbi|empleo|desempleo|wall street|s&p|nasdaq|dow|fed\b|reserva federal|aranceles?|petr[oó]leo|crudo|oro|bitcoin|cripto|inversi|invers|exportac|importac|reservas|deuda|d[eé]ficit|super[aá]vit|recaudaci|impuesto|bancos?|banco central|cepo|licitaci|caputo|milei|powell|tesoro|treasury|stocks?|markets?|econom|rates?|inflation|tariffs?|earnings|oil|yields?|banks?|crypto|resultados|ganancias|cotizaci|salari|canasta|consumo|ventas|industria|campo|agro|cosecha", re.I)
INGLES = re.compile(r"\b(the|and|of|to|for|with|from|after|amid|stocks?|shares?|says?|will|its|is|are|on|at|as|by|new|week|report|earnings|market)\b", re.I)
ESPANOL = re.compile(r"\b(el|la|los|las|de|del|en|y|que|por|con|para|se|un|una|su|sus|al|tras|como|más|es|son|ante|sobre|hoy|qué|cómo|por qué|sube|suben|cae|caen|baja|récord|acciones|dólar|está|están|también|años?|millones)\b|¿|¡", re.I)
def en_espanol(n):
    t = n["ti"]
    return bool(ESPANOL.search(t)) and len(INGLES.findall(t)) < 2 and not re.search(r"\b(the|and|stocks|shares)\b", t, re.I)
BASURA = re.compile(r"cotizaci[oó]n e historial|precio de las acciones, noticias|stock price today|cotizaci[oó]n hoy|quote & history|class action|investor alert|law firm|shareholder alert|lawsuit filed|rosen law|pomerantz|levi & korsinsky|bragar|glancy|investigation on behalf|patrocinado|publirreportaje", re.I)


def main():
    precios = leer("precios.json", {})
    cartera = leer("cartera.json", {})
    nombres = precios.get("nombres", {})
    demanda = leer("tickers-demanda.json", [])
    if isinstance(demanda, dict):
        demanda = demanda.get("tickers", [])
    demanda = [str(t).upper() for t in demanda if t and re.fullmatch(r"[A-Z0-9^][A-Z0-9.\-=^]{0,14}", str(t).upper())]
    coco = [e["t"] for e in cartera.get("entradas", []) if not e.get("fv")]
    etf = {"SPY", "QQQ", "DIA", "IWM", "EEM", "EWZ", "GLD", "SLV", "XLE", "XLF", "ARKK", "IVV"}
    base = [t for t in precios.get("cierres", {}) if t not in etf]
    tickers = list(dict.fromkeys(coco + list(demanda) + base))[:70]

    print("Mercado de EE. UU.")
    mercado = gnews("Wall Street acciones S&P 500", 12) + gnews("Nasdaq bolsa Nueva York cierre", 8) + gnews("acciones tecnológicas resultados empresas", 6) \
        + feed("https://es.investing.com/rss/news_25.rss", 6, "Investing.com") + feed("https://e00-expansion.uecdn.es/rss/mercados.xml", 6, "Expansión")
    print("Economía y política")
    macro = gnews("Reserva Federal tasas inflación", 8) + gnews("aranceles Trump mercados economía", 8) + gnews("economía Estados Unidos empleo PBI", 6) \
        + gnews("petróleo OPEP precio mercados", 4) + gnews("Bloomberg Línea economía Estados Unidos", 4) + feed("https://es.investing.com/rss/news_14.rss", 6, "Investing.com")
    print("Argentina")
    argentina = feed("https://www.ambito.com/rss/pages/economia.xml", 8, "Ámbito") + feed("https://www.cronista.com/files/rss/finanzas-mercados.xml", 8, "El Cronista") \
        + feed("https://www.infobae.com/arc/outboundfeeds/rss/category/economia/", 8, "Infobae") + gnews("dólar riesgo país Merval ADRs", 10) + gnews("Milei economía Caputo mercados", 6)
    print("Cripto")
    cripto = gnews("bitcoin criptomonedas", 10) + feed("https://www.criptonoticias.com/feed/", 6, "CriptoNoticias")

    previo = leer("noticias.json", {})
    out = {"actualizado": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "mercado": [], "macro": [], "argentina": [], "cripto": [], "tickers": {}}
    for k, L, n in (("mercado", mercado, 14), ("macro", macro, 12), ("argentina", argentina, 12), ("cripto", cripto, 8)):
        ok = [x for x in L if not BASURA.search(x["ti"]) and FINANZAS.search(x["ti"] + " " + x.get("r", "")) and en_espanol(x)]
        out[k] = con_tono(unicos(ok, n)) or [x for x in previo.get(k, []) if en_espanol(x)]
        print(f"  {k}: {len(out[k])} notas")

    print(f"Activos ({len(tickers)})")
    for t in tickers:
        nom = (nombres.get(t) or t).split(" (")[0]
        L = gnews(f'"{nom}" acciones' if nom != t else f"{t} acciones", 6)
        if len(L) < 2:
            L += gnews(f"{t} acción bolsa", 4)
        L = unicos([x for x in L if not BASURA.search(x["ti"]) and en_espanol(x)], 4)
        if L:
            out["tickers"][t] = con_tono(L)
        elif previo.get("tickers", {}).get(t):
            out["tickers"][t] = [x for x in previo["tickers"][t] if (HOY - dt.date.fromisoformat(x["f"])).days <= 14 and en_espanol(x)]
        time.sleep(0.6)
    total = sum(len(out[k]) for k in ("mercado", "macro", "argentina", "cripto")) + sum(len(v) for v in out["tickers"].values())
    if total < 10:
        sys.exit("Muy pocas noticias: no se reemplaza el archivo")
    with open(os.path.join(DATA, "noticias.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    tonos = [n["s"] for k in ("mercado", "macro", "argentina", "cripto") for n in out[k]] + [n["s"] for v in out["tickers"].values() for n in v]
    print(f"noticias.json: {total} notas · {tonos.count('pos')} positivas, {tonos.count('neg')} negativas, {tonos.count('neu')} neutrales")


if __name__ == "__main__":
    main()

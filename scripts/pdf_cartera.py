# Reporte PDF de la cartera de cada suscripto, que va adjunto al resumen diario por email.
# Solo usa lo que el email ya sabe: los tickers del suscripto (nunca cantidades, precios de compra ni saldos),
# los cierres de data/precios.json, el calendario y las noticias. Escrito sin paquetes de terceros a propósito:
# corre en el mismo paso que la clave de Gmail y ahí no se instala nada de afuera.
import datetime as dt

W, H, M = 595.0, 842.0, 40.0          # A4 en puntos y margen
INK, SUB, MUT, LINE = (0.04, 0.07, 0.14), (0.2, 0.25, 0.35), (0.42, 0.47, 0.56), (0.9, 0.92, 0.95)
POS, NEG, ACC, DARK = (0.04, 0.54, 0.35), (0.84, 0.21, 0.31), (0.04, 0.61, 0.4), (0.04, 0.07, 0.14)
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

# Anchos de Helvetica (en milésimas de em) para medir y alinear; lo que no está, un promedio.
_ANCHO = {**{c: 556 for c in "0123456789$#_?"}, " ": 278, ".": 278, ",": 278, ":": 278, ";": 278, "-": 333, "+": 584, "%": 889,
          "(": 333, ")": 333, "/": 278, "·": 278, "i": 222, "l": 222, "j": 222, "I": 278, "f": 278, "t": 278, "r": 333,
          "m": 833, "w": 722, "M": 833, "W": 944, "U": 722, "S": 667, "A": 667, "B": 667, "C": 722, "D": 722, "N": 722}


def ancho(txt, tam, negrita=False):
    return sum(_ANCHO.get(c, 556) for c in txt) * tam / 1000 * (1.05 if negrita else 1)


def _limpio(txt):
    """Texto apto para la codificación de las fuentes base del PDF (WinAnsi: tiene acentos, ñ, ·, …)."""
    txt = str(txt).replace("−", "-").replace("’", "'").replace("“", '"').replace("”", '"')
    b = txt.encode("cp1252", "replace")
    return b.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def cortar(txt, tam, max_w, negrita=False):
    txt = str(txt)
    if ancho(txt, tam, negrita) <= max_w:
        return txt
    while txt and ancho(txt + "…", tam, negrita) > max_w:
        txt = txt[:-1]
    return txt.rstrip() + "…"


def lineas(txt, tam, max_w, n=2):
    out, cur = [], ""
    for p in str(txt).split():
        prueba = (cur + " " + p).strip()
        if ancho(prueba, tam) <= max_w:
            cur = prueba
        else:
            if cur:
                out.append(cur)
            cur = p
        if len(out) == n:
            break
    if len(out) < n and cur:
        out.append(cur)
    if len(out) == n and " ".join(out) != " ".join(str(txt).split()):
        out[-1] = cortar(out[-1] + " …", tam, max_w)
    return out


class Pdf:
    def __init__(self):
        self.paginas, self.c = [], None
        self.nueva()

    def nueva(self):
        self.c = []
        self.paginas.append(self.c)
        self.y = H - M

    def rect(self, x, y, w, h, rgb):
        self.c.append(b"%.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f" % (*rgb, x, y, w, h))

    def texto(self, x, y, txt, tam=10, rgb=INK, negrita=False, derecha=False):
        if derecha:
            x -= ancho(txt, tam, negrita)
        self.c.append(b"BT /%s %.1f Tf %.3f %.3f %.3f rg %.2f %.2f Td (%s) Tj ET" % (b"F2" if negrita else b"F1", tam, *rgb, x, y, _limpio(txt)))

    def lugar(self, alto):
        """Pasa a otra hoja si no entra lo que sigue."""
        if self.y - alto < M + 30:
            self.nueva()
            return True
        return False

    def bytes(self, pie=""):
        objs = [b"<< /Type /Catalog /Pages 2 0 R >>", None,
                b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
                b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"]
        kids = []
        total = len(self.paginas)
        for i, c in enumerate(self.paginas):
            self.c = c
            if pie:
                self.texto(M, 22, pie, 7, MUT)
            self.texto(W - M, 22, f"{i + 1} de {total}", 7, MUT, derecha=True)
            flujo = b"\n".join(c)
            objs.append(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(flujo), flujo))
            objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents %d 0 R >>"
                        % (W, H, len(objs)))
            kids.append(len(objs))
        objs[1] = b"<< /Type /Pages /Kids [%s] /Count %d >>" % (b" ".join(b"%d 0 R" % k for k in kids), total)
        out, pos = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"), []
        for i, o in enumerate(objs, 1):
            pos.append(len(out))
            out += b"%d 0 obj\n%s\nendobj\n" % (i, o)
        xref = len(out)
        out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
        out += b"".join(b"%010d 00000 n \n" % p for p in pos)
        out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref)
        return bytes(out)


# ---------- números ----------
def serie(precios, t):
    fechas, cierres = precios.get("fechas") or [], (precios.get("cierres") or {}).get(t) or []
    return [(f, v) for f, v in zip(fechas[-len(cierres):] if len(cierres) <= len(fechas) else fechas, cierres) if v is not None]


def cambio(s, ruedas=None, desde=None):
    """Variación del último cierre contra el de hace N ruedas, o contra el último cierre antes de una fecha."""
    if len(s) < 2:
        return None
    if desde:
        base = [v for f, v in s if f < desde]
        return s[-1][1] / base[-1] - 1 if base and base[-1] else None
    return s[-1][1] / s[-1 - ruedas][1] - 1 if len(s) > ruedas and s[-1 - ruedas][1] else None


def pct(x):
    return "—" if x is None else ("+" if x > 0 else "-" if x < 0 else "") + f"{abs(x) * 100:.1f}".replace(".", ",") + "%"


def color(x):
    return MUT if x is None or x == 0 else POS if x > 0 else NEG


def fdate(f):
    d = dt.date.fromisoformat(str(f)[:10])
    return f"{d.day:02d}/{d.month:02d}"


# ---------- el reporte ----------
COLS = [("Activo", 0), ("Cierre US$", 205), ("Día", 265), ("Semana", 318), ("Mes", 371), ("En el año", 431), ("1 año", 515)]


def reporte(tickers, precios, news, cal, nombres=None, coco=None):
    """Devuelve el PDF (bytes) del reporte de la cartera del suscripto, o None si no hay nada que mostrar."""
    tickers = [t for t in dict.fromkeys(tickers or []) if t]
    if not tickers:
        return None
    nombres = nombres or precios.get("nombres") or {}
    fechas = precios.get("fechas") or []
    hoy = fechas[-1][:10] if fechas else dt.date.today().isoformat()
    d = dt.date.fromisoformat(hoy)
    ene1 = f"{d.year}-01-01"
    filas = []
    for t in tickers:
        s = serie(precios, t)
        filas.append((t, s[-1][1] if s else None, cambio(s, 1), cambio(s, 5), cambio(s, 21), cambio(s, desde=ene1), cambio(s, 252)))

    p = Pdf()
    # encabezado
    p.rect(0, H - 92, W, 92, DARK)
    p.rect(0, H - 96, W, 4, ACC)
    p.texto(M, H - 46, "Nasper Capital", 22, (1, 1, 1), True)
    p.texto(M, H - 66, "Reporte de tu cartera", 12, (0.66, 0.71, 0.8))
    p.texto(W - M, H - 46, f"{d.day} de {MESES[d.month - 1]} de {d.year}", 11, (1, 1, 1), True, derecha=True)
    p.texto(W - M, H - 66, "precios de cierre en EE. UU.", 9, (0.66, 0.71, 0.8), derecha=True)
    p.y = H - 128

    # resumen: promedio de tus activos contra el S&P 500
    con = [f for f in filas if f[1] is not None]
    prom = lambda i: (sum(f[i] for f in con if f[i] is not None) / len([f for f in con if f[i] is not None])) if any(f[i] is not None for f in con) else None
    spy = serie(precios, "SPY")
    tarjetas = [("Tus activos hoy", prom(2)), ("En el año", prom(5)), ("S&P 500 hoy", cambio(spy, 1)), ("S&P 500 en el año", cambio(spy, desde=ene1))]
    ancho_t = (W - 2 * M - 3 * 10) / 4
    for i, (tit, v) in enumerate(tarjetas):
        x = M + i * (ancho_t + 10)
        p.rect(x, p.y - 52, ancho_t, 52, (0.96, 0.97, 0.98))
        p.texto(x + 10, p.y - 18, tit, 8, MUT)
        p.texto(x + 10, p.y - 40, pct(v), 17, color(v), True)
    p.y -= 66
    p.texto(M, p.y, "Promedio simple de tus activos (todos pesan igual): este reporte no usa tus cantidades ni tus montos.", 7.5, MUT)
    p.y -= 26

    # tabla
    def cabecera():
        p.rect(M, p.y - 6, W - 2 * M, 20, (0.93, 0.95, 0.97))
        for i, (tit, x) in enumerate(COLS):
            p.texto(M + 6 + x if i == 0 else M + x, p.y, tit, 8, SUB, True, derecha=i > 0)
        p.y -= 24
    p.texto(M, p.y, "Activo por activo", 13, INK, True)
    p.y -= 22
    cabecera()
    for n, (t, ult, *vs) in enumerate(filas):
        if p.lugar(24):
            cabecera()
        if n % 2:
            p.rect(M, p.y - 8, W - 2 * M, 22, (0.985, 0.988, 0.992))
        p.texto(M + 6, p.y + 1, cortar(t, 9.5, 50, True), 9.5, INK, True)
        p.texto(M + 60, p.y + 1, cortar(nombres.get(t, ""), 7.5, 88), 7.5, MUT)
        p.texto(M + COLS[1][1], p.y + 1, "—" if ult is None else f"{ult:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), 9, INK, derecha=True)
        for (tit, x), v in zip(COLS[2:], vs):
            p.texto(M + x, p.y + 1, pct(v), 9, color(v), True, derecha=True)
        p.y -= 22
    p.y -= 10

    # próximos eventos (30 días)
    ev, lim = (cal or {}).get("ev", {}), (d + dt.timedelta(days=30)).isoformat()
    eventos = sorted((f, t, txt) for t in tickers for k, txt in (("r", "Presenta resultados"), ("ex", "Fecha ex-dividendo"), ("pago", "Paga dividendo"))
                     for f in [(ev.get(t) or {}).get(k)] if f and hoy <= f <= lim)
    if eventos:
        p.lugar(60)
        p.texto(M, p.y, "Próximos 30 días", 13, INK, True)
        p.y -= 20
        for f, t, txt in eventos[:20]:
            p.lugar(18)
            p.texto(M, p.y, fdate(f), 9, ACC, True)
            p.texto(M + 44, p.y, cortar(t, 9, 52, True), 9, INK, True)
            p.texto(M + 100, p.y, txt, 9, SUB)
            p.y -= 16
        p.y -= 10

    # la noticia más nueva de cada activo
    por_t = (news or {}).get("tickers", {})
    notas = [(t, sorted(por_t.get(t) or [], key=lambda x: x.get("f", ""), reverse=True)[0]) for t in tickers if por_t.get(t)]
    if notas:
        p.lugar(60)
        p.texto(M, p.y, "La noticia más reciente de cada uno", 13, INK, True)
        p.y -= 20
        for t, nt in notas:
            ls = lineas(nt.get("ti", ""), 9, W - 2 * M - 52, 2)
            p.lugar(14 * len(ls) + 18)
            sig = {"pos": POS, "neg": NEG}.get(nt.get("s"), MUT)
            p.rect(M, p.y - 14 * (len(ls) - 1) - 3, 3, 14 * len(ls) + 1, sig)
            p.texto(M + 10, p.y, t, 9, INK, True)
            for i, l in enumerate(ls):
                p.texto(M + 52, p.y - 14 * i, l, 9, INK)
            p.texto(M + 52, p.y - 14 * len(ls), f"{nt.get('fu') or ''} · {fdate(nt['f']) if nt.get('f') else ''}", 7.5, MUT)
            p.y -= 14 * len(ls) + 16

    pie = "Nasper Capital · naspercapital.ar · Información, no recomendación de inversión. Rendimientos pasados no garantizan resultados futuros."
    return p.bytes(pie)

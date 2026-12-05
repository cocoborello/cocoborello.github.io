"""Pone una versión nueva (?v=...) a los CSS y JS propios, para que los navegadores
no mezclen archivos viejos guardados en caché con la página nueva. Correr antes de cada publicación."""
import re, time, pathlib
V = time.strftime("%Y%m%d%H%M")
raiz = pathlib.Path(__file__).resolve().parent.parent
idx = raiz / "index.html"
s = idx.read_text()
s = re.sub(r'(href|src)="((?:estilos\.css|[a-z\-]+\.js))(?:\?v=\w+)?"', lambda m: f'{m.group(1)}="{m.group(2)}?v={V}"', s)
# política de seguridad: las huellas (sha256) de los <script> escritos dentro de la página se recalculan solas
import hashlib, base64
hs = " ".join("'sha256-" + base64.b64encode(hashlib.sha256(b.encode("utf-8")).digest()).decode() + "'" for b in re.findall(r"<script>(.*?)</script>", s, flags=re.S))
s = re.sub(r"(script-src 'self')(?: 'sha256-[A-Za-z0-9+/=]+')*", lambda m: m.group(1) + (" " + hs if hs else ""), s)
idx.write_text(s)
for f in ["graficos.js", "auth.js", "asistente.js", "app.js", "pro.js", "inicio.js", "argentina.js", "mapacalor.js", "analisis.js", "ficha.js", "empresas.js", "donar.js", "probador.js"]:
    p = raiz / f; t = p.read_text()
    t = re.sub(r'from "\./([a-z\-]+\.js)(?:\?v=\w+)?"', lambda m: f'from "./{m.group(1)}?v={V}"', t)
    t = re.sub(r'import\("\./([a-z\-]+\.js)(?:\?v=\w+)?"\)', lambda m: f'import("./{m.group(1)}?v={V}")', t)
    p.write_text(t)
print("versión", V)

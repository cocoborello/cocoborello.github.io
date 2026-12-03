"""Motor en tiempo real: un solo flujo de GitHub que queda corriendo y hace las tareas a horario.

GitHub atrasa mucho (a veces horas) los flujos programados, pero un flujo que ya está corriendo no se atrasa.
Este motor corre hasta ~5 h 40 min y, antes del límite de GitHub, se relanza solo. Mientras corre:
  · precios en vivo (scripts/vivo.py) cada 2 minutos con Wall Street abierto, cada 30 minutos si está cerrado;
  · noticias (scripts/noticias.py) cada 10 minutos de 7 a 23 (hora argentina), cada 30 minutos de noche;
    precios y noticias se publican en la rama "datos" (no disparan una publicación de la página);
  · dispara a su hora los otros flujos: Argentina (12:10, 14:40, 17:25), precios del cierre (16:05 de Nueva York,
    apenas cierra Wall Street, y otra vez 18:40 por si el cierre oficial se corrigió), email (16:12 de Nueva York:
    espera los precios del día y sale enseguida), avisos (19:15), base ampliada (19:30) y fundamentales (18:55).
El estado (qué se disparó hoy) queda en motor.json de la rama datos, así un relevo no repite nada.

Uso (lo corre .github/workflows/tiempo-real.yml): python scripts/motor.py <carpeta_rama_datos>
Necesita GH_TOKEN y GITHUB_REPOSITORY en el entorno.
"""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import time
from zoneinfo import ZoneInfo

import requests

SAL = sys.argv[1]
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
REPO, TOKEN = os.environ["GITHUB_REPOSITORY"], os.environ["GH_TOKEN"]
AR, NY = ZoneInfo("America/Argentina/Buenos_Aires"), ZoneInfo("America/New_York")
INICIO, LIMITE = time.time(), float(os.environ.get("MOTOR_MINUTOS", "340")) * 60
# (flujo, días de la semana (0 = lunes), hora "HH:MM": argentina, o de Nueva York si empieza con "NY ")
# Lo atado al cierre de Wall Street va en hora de Nueva York: así sigue igual cuando EE. UU. cambia al horario de verano.
TAREAS = [("argentina.yml", range(5), "12:10"), ("argentina.yml", range(5), "14:40"), ("argentina.yml", range(5), "17:25"),
          ("precios.yml", range(5), "NY 16:05"), ("emails.yml", range(5), "NY 16:12"),
          ("precios.yml", range(5), "18:40"), ("avisos.yml", range(5), "19:15"), ("base-amplia.yml", range(5), "19:30"),
          ("fundamentales.yml", range(5), "18:55")]


def log(*a):
    print(dt.datetime.now(AR).strftime("%H:%M:%S"), *a, flush=True)


def git(*a, check=True):
    return subprocess.run(["git", "-C", SAL, *a], check=check, capture_output=True, text=True)


def publicar(archivos, msg):
    """Sube los archivos a la rama datos sin bajar el resto (clon parcial); reintenta si otro flujo subió antes."""
    url = f"https://x-access-token:{TOKEN}@github.com/{REPO}.git"
    git("add", *archivos)
    if git("diff", "--cached", "--quiet", check=False).returncode == 0:
        return
    git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit", "-q", "-m", msg)
    for i in range(4):
        if git("push", "-q", url, "HEAD:datos", check=False).returncode == 0:
            return
        time.sleep(3 * (i + 1))
        copias = {f: open(os.path.join(SAL, f), "rb").read() for f in archivos}
        git("fetch", "-q", "--depth", "1", "--filter=blob:none", url, "datos")
        git("reset", "-q", "--soft", "FETCH_HEAD")
        git("read-tree", "FETCH_HEAD")
        for f, b in copias.items():
            with open(os.path.join(SAL, f), "wb") as h:
                h.write(b)
        git("add", *archivos)
        git("-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com", "commit", "-q", "-m", msg, check=False)
    log("no se pudo publicar", archivos)


def disparar(flujo):
    r = requests.post(f"https://api.github.com/repos/{REPO}/actions/workflows/{flujo}/dispatches",
                      headers={"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json"}, json={"ref": "main"}, timeout=30)
    log("disparo", flujo, r.status_code)
    return r.status_code == 204


def correr(cmd, minutos):
    try:
        r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, timeout=minutos * 60)
        # la última línea de lo que imprimió el programa (los avisos de Python van aparte y no la tapan)
        salida = (r.stdout.strip() or r.stderr.strip()).splitlines()
        log(" ".join(cmd[1:2]), "→", salida[-1] if salida else r.returncode)
        return r.returncode == 0
    except subprocess.TimeoutExpired:
        log(" ".join(cmd[1:2]), "→ tardó demasiado")
        return False


def estado():
    try:
        with open(os.path.join(SAL, "motor.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def main():
    st = estado()
    ult_vivo = ult_news = 0.0
    while time.time() - INICIO < LIMITE:
        ahora_ar, ahora_ny = dt.datetime.now(AR), dt.datetime.now(NY)
        rueda = ahora_ny.weekday() < 5 and (9, 25) <= (ahora_ny.hour, ahora_ny.minute) <= (16, 20)
        # precios en vivo
        if time.time() - ult_vivo >= (120 if rueda else 1800):
            ult_vivo = time.time()
            if correr([sys.executable, "scripts/vivo.py", SAL], 4):
                publicar(["vivo.json"], f"Precios en vivo {ahora_ar:%H:%M}")
        # noticias
        if time.time() - ult_news >= (600 if 7 <= ahora_ar.hour < 23 else 1800):
            ult_news = time.time()
            if correr([sys.executable, "scripts/noticias.py"], 6):
                shutil.copy(os.path.join(RAIZ, "data", "noticias.json"), os.path.join(SAL, "noticias.json"))
                publicar(["noticias.json"], f"Noticias {ahora_ar:%H:%M}")
        # flujos a horario (una vez por día cada uno, aunque haya relevos)
        for flujo, dias, hora_t in TAREAS:
            clave = f"{flujo}@{hora_t}"
            ahora = ahora_ny if hora_t.startswith("NY ") else ahora_ar
            hora, hoy, hhmm = hora_t.removeprefix("NY "), ahora.date().isoformat(), ahora.strftime("%H:%M")
            # se dispara desde su hora y hasta 3 horas después (si el motor estuvo caído, no lo dispara de madrugada)
            fin = min("23:59", (dt.datetime.combine(ahora.date(), dt.time.fromisoformat(hora)) + dt.timedelta(hours=3)).strftime("%H:%M"))
            if ahora.weekday() in dias and hora <= hhmm < fin and st.get(clave) != hoy:
                if disparar(flujo):
                    st[clave] = hoy
                    with open(os.path.join(SAL, "motor.json"), "w", encoding="utf-8") as f:
                        json.dump(st, f, ensure_ascii=False, indent=0)
                    publicar(["motor.json"], f"Motor: {clave}")
        time.sleep(20)
    # relevo: otro motor sigue antes de que GitHub corte este
    disparar("tiempo-real.yml")


if __name__ == "__main__":
    main()

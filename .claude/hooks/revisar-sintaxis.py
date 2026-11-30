#!/usr/bin/env python3
"""Revisión automática de sintaxis después de cada edición (adaptado de "Lint On Save" de aitmpl.com).
Archivos .js: `node --check` (sirve para módulos ES). Archivos .py: compila con py_compile.
Si hay un error, sale con código 2 y Claude lo ve enseguida para corregirlo antes de publicar."""
import json
import os
import subprocess
import sys

try:
    datos = json.load(sys.stdin)
except ValueError:
    sys.exit(0)
ruta = (datos.get("tool_input") or {}).get("file_path") or ""
if not ruta or not os.path.isfile(ruta) or "node_modules" in ruta:
    sys.exit(0)

if ruta.endswith((".js", ".mjs")):
    r = subprocess.run(["node", "--check", ruta], capture_output=True, text=True)
elif ruta.endswith(".py"):
    r = subprocess.run([sys.executable, "-m", "py_compile", ruta], capture_output=True, text=True)
else:
    sys.exit(0)

if r.returncode != 0:
    print(f"Error de sintaxis en {os.path.basename(ruta)}:\n{(r.stderr or r.stdout).strip()[-1500:]}", file=sys.stderr)
    sys.exit(2)
sys.exit(0)

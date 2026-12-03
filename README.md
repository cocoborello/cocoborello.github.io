# Nasper Capital

App: https://cocoborello.github.io/

- `index.html`, `auth.js`, `importar.js`: la app (Cartera Nasper, Mi cartera con inicio de sesión de Firebase, Noticias).
- `data/precios.json` y `data/mep.json`: los actualiza solo el GitHub Action "Actualizar precios" (lunes a viernes, 18:40 hora argentina).
- `data/cartera.json`, `data/extra.json`, `data/noticias.json`: los actualiza la tarea programada de Claude a las 19 h.
- `firestore.rules`: reglas de seguridad de la base (se pegan en Firebase → Firestore → Reglas).

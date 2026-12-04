# Arquitectura de Nasper Capital

Documento para quien trabaje en el código (personas o Claude). Resumen corto en `CLAUDE.md`.

## 1. Contexto

```mermaid
flowchart LR
  U[Usuario<br/>celular o compu] -->|HTTPS| GP[GitHub Pages<br/>sitio estático]
  U -->|login y su cartera| FB[(Firebase Auth<br/>+ Firestore)]
  U -->|en vivo| EXT[TradingView · Binance WS · DolarApi]
  GA[GitHub Actions] -->|commits en data/| GP
  GA -->|lee suscripciones| FB
  GA -->|emails / avisos push| U
  SRC[Yahoo · data912 · ArgentinaDatos · DolarApi · RSS] --> GA
  CL[Tarea programada de Claude<br/>19:07 ART] -->|data/cartera.json, resumen.json| GP
  RAD[Radar de anomalías<br/>artifact de la Cartera Nasper] --> CL
```

- **Sin servidor propio:** el sitio es HTML + CSS + módulos ES. Los datos públicos son archivos JSON en `data/`
  que actualizan GitHub Actions; los datos de cada usuario viven en Firestore.
- **Fuentes externas desde el navegador** (solo lectura, sin claves): widgets de TradingView, WebSocket de Binance,
  DolarApi. El resto de las fuentes las consulta GitHub Actions (evita CORS y límites).

## 2. Contenedores
| Pieza | Tecnología | Responsabilidad |
|---|---|---|
| Sitio | GitHub Pages, módulos ES, sin compilación | interfaz y cálculos |
| Service worker (`sw.js`) | Cache Storage | caché (red primero para HTML y datos, caché primero para archivos con `?v=`), modo sin conexión, avisos push |
| Firestore | reglas en `firestore.rules` | cartera, dividendos, suscripción al email, suscripción push de cada usuario |
| GitHub Actions | Python 3.12, dependencias fijas en `scripts/requirements.txt` | bajar datos, mandar emails y avisos |
| Rama `datos` | `base-amplia.yml` | velas y fundamentales de ~1.100 acciones extra (se piden por raw.githubusercontent) |

## 3. Módulos del navegador y cómo se hablan
Orden de carga: `prefs.js` (clásico, antes que nada) → módulos `app.js`, `auth.js`, `importar.js`, `soporte.js`,
`argentina.js`, `inicio.js`, `asistente.js`, `graficos.js` → `instalar.js`.
Se comunican por funciones globales (`window.__*`) y eventos, no por imports cruzados:

| API | Dueño | Uso |
|---|---|---|
| `window.PREF`, `money()`, `nfAR()` | prefs.js | moneda/tema/ocultar; formato de montos; evento `prefs` al cambiar |
| `window.__datos()` | app.js | foto de todo: series, carteras analizadas (`mia`, `coco`), `pr` (plata real), `divProy`, noticias, calendario |
| `window.__mia` | app.js | lista/aplica operaciones (`apply`, `list`, `series`, `cargarSeries`) — lo usa el importador |
| `window.__setMia`, `__setDiv`, `__setSub` | app.js | los llama auth.js con lo que llega de Firestore |
| `window.__auth` | auth.js | `put/del` posiciones, `putDiv`, `saveSub`, `savePush/delPush` (en `?demo`, versiones vacías) |
| `window.__show(tab)`, `__irA(t, k)` | app.js | navegar a una solapa / abrir un ticker en Gráficos |
| `window.__graf` | graficos.js | `abrir`, `refrescar`, `ir` |
| `window.__inicio()`, `__argentina()` | inicio.js / argentina.js | volver a dibujar esas solapas |
| `window.__vib(patrón)` | instalar.js | vibración (Android) |
| `window.__ratioCedear(t)` | importar.js | ratio de CEDEAR conocido o aprendido |

Atributos de navegación: cualquier elemento con `data-graf="TICKER"` abre el gráfico; `data-fund` la ficha fundamental.

## 4. Datos

### Archivos públicos (`data/`)
| Archivo | Lo escribe | Contenido |
|---|---|---|
| `precios.json` | precios.yml | `fechas[]`, `cierres{ticker: [..]}`, `nombres{}` (base principal + tickers pedidos) |
| `mep.json`, `ccl.json` | precios.yml | `[{fecha, venta}]` |
| `velas/<T>.json` | precios.yml | `{t,o,h,l,c,v}` diarias para Gráficos |
| `dividendos.json` | precios.yml | `{div: {T: [[fecha_ex, monto]]}}` por acción |
| `calendario.json` | precios.yml | `{ev: {T: {r: resultados, ex, pago, div}}}` |
| `noticias.json` | noticias.yml | `mercado, macro, argentina, cripto, tickers{}` con tono `s` pos/neg/neu |
| `argentina.json`, `arg/*.json` | argentina.yml | dólares, riesgo país, Merval (o índice propio del panel), panel líder, bonos, inflación, plazo fijo |
| `fund/<T>.json` | fundamentales.yml | ratios y descripción en inglés |
| `cartera.json` | tarea de Claude | Cartera Nasper: `inicio`, `entradas[{t,n,f,px,fv?,pv?}]` |
| `resumen.json`, `descripciones.json` | tarea de Claude | resumen del día (email) y descripciones en español |
| `tickers-demanda.json` | emails.py | tickers validados que piden los suscriptos (anónimo) |
| `avisos-estado.json` | avisos.yml | marcas de "ya avisado" (códigos anónimos) |

### Firestore
- `users/{uid}/posiciones/{id}`: `t, f, px, q?, fv?, pv?, c?` (c = cartera; sin c = "Principal").
- `users/{uid}/dividendos/{id}`: `t, f, usd`.
- `users/{uid}/efectivo/{ARS|USD}` (cartera Principal) y `{cartera}~{ARS|USD}` (las otras): `mon, monto, c?, h?` (h = historial fecha → monto, para la valuación al 31/12). Plata sin invertir en el broker, por cartera; "Todas" la suma. Se completa en el paso "Efectivo y guardar" del importador (solo, si el archivo trae saldo) y se cambia en Mi cartera (saldo o Posiciones).
- Ganancia de cada fila de Posiciones: precio de hoy (el del broker) menos cada compra al dólar de ese día (`Kd`), igual que el saldo: la suma de las filas más lo ganado en ventas (`plataReal().realizado`) da la "Ganancia" de arriba.
- `suscripciones/{uid}`: `email` (= email de la cuenta), `on, mia, tickers[], ts`.
- `push/{uid}`: `sub{endpoint,p256dh,auth}, op{coco,mov,div,alerta}, tickers[], alertas[], ts`.
- Cada usuario lee/escribe lo suyo; la cuenta bot (`...+bot@gmail.com`, verificada) solo lee suscripciones y push.

### Guardado local (localStorage)
Preferencias `cc.*` (moneda, tema, ocultar, cartera elegida `cc.cart.<uid>`, recorrido `cc.tour.<uid>`, avisos
`cc.push.<uid>`), gráficos `graf.*` (indicadores, medias `graf.mas`, configuración `graf.cfg`, dibujos
`graf.dib.<T>`, favoritos `graf.favs`), Argentina `ag.*`. Siempre con try/catch: la app funciona sin almacenamiento.

## 5. Cálculos clave (app.js)
- `analyze(entradas, series, hoy)`: lotes abiertos/cerrados, valor diario, métricas (TWR, Sharpe, Sortino,
  caída máxima, beta, alfa…) contra SPY.
- `plataReal(A)`: resultado de la plata real con Modified Dietz por período, "la misma plata en el S&P" simulada
  con SPY, valor de hoy y ayer, capital aportado.
- Moneda: `K(d)` = 1 (CCL, precio en EE. UU.), CCL/MEP (MEP, como el broker), CCL (pesos).
- Saldo de HOY en modo broker (MEP o pesos): cada CEDEAR se valúa con su cotización en pesos de BYMA (data912 `live/arg_cedears`) × su ratio (el guardado al importar en `cc.ratios.<uid>`, o deducido sin duda) ÷ CCL de hoy (`precioBroker` en `app.js`). Así da pesos ÷ MEP, igual que el broker, aunque el CEDEAR vaya atrasado respecto de Wall Street (apertura). Si algo no cierra (más de 6 % contra EE. UU.), se usa el precio de EE. UU.
- Ratios de CEDEAR posibles: de 1 a 1100 (IVV en BYMA ronda los 700).
- `proyDiv(A)`: dividendos de los próximos 12 meses con lo pagado en el último año; neto = 70 % (retención EE. UU.).
- Importador: `fifo()` para ventas, `combinar()` (el archivo gana por lado|ticker|fecha), ratios de CEDEAR (tabla
  conocida, medida con el CCL o aprendida), `EPS = 1e-4`.
- Importador, controles contra montos exagerados (auditoría de diciembre 2026, después de una cartera de US$ 877.000
  por un CSV de Cocos mal leído). Todos se prueban en `importar-raros`, `importar-bancos` e `importar-azar`:
  - el ratio del CEDEAR tiene que dar posible (1 a 650) con la moneda del archivo; si no, se prueba la otra moneda
    (pesos rotulados "dólares", moneda elegida a mano equivocada) y, si la columna precio trae el total, se divide
    por la cantidad;
  - último control: ratio imposible → la fila no se carga y se avisa; costo a más de 3 veces del mercado → precio
    de mercado de ese día y se avisa; la vista previa muestra cuánto vale hoy lo importado para compararlo antes de guardar;
  - ratios aprendidos o escritos a mano fuera de 1–650 no se usan; números ambiguos ("18.293") se deciden con el mercado;
  - dividendos: "AR$" es pesos; un cobro "en dólares" mayor que el 12 % de la tenencia (3 % si no hay columna de
    moneda) y que cierra en pesos se toma en pesos; si las compras vinieron con la moneda cruzada, los dividendos también;
  - reportes de resultados (compra y venta en la misma fila) se abren en compras y ventas; los de tenencia se avisan;
  - instrumento con código entre paréntesis ("ON PAMPA ENERGIA CL.27 (MGCTO)"): manda el código; si la fila es renta
    fija (ON, bono, letra) nunca se adivina una acción por el nombre del emisor (caso real de Cocos: una ON de Pampa
    se leía como 7.000 acciones de PAM). Renta fija y fondos se reconocen por el texto en cualquier parte
    (`esRentaFijaTxt`: ON, obligaciones negociables, bono, letra, FCI, cupón con %, vencimiento, "Clase 27");
  - precio cada 100 nominales: si el importe da cantidad × precio ÷ 100, la fila es renta fija y no entra como acción
    (no se une con otras filas del mismo día); solo si el activo tiene ratio conocido y precio ÷ 100 cierra con el
    mercado, se toma como precio exportado ×100 y se corrige. Lo prueban `importar-bancos` (una ON con el nombre de la
    empresa en cada formato de broker) y `importar-azar` (ON con nombre de empresa al precio del CEDEAR);
  - varios archivos a la vez (`handleMany`): se eligen todos juntos (Cocos da uno por año) y se unen en uno; las filas
    idénticas que vienen de archivos distintos se cuentan una vez; columnas distintas = brokers distintos → se avisa;
  - conciliación (`conciliar`): si entre los archivos hay un reporte de tenencia, no se importa: se compara activo por
    activo (en CEDEARs, acciones o nominales) lo que quedaría en la app contra lo que dice el broker. Lo prueba `importar-varios`;
  - brokers del exterior (columnas en inglés): sus dólares son dólares de afuera; Interactive Brokers trae secciones.

## 6. Seguridad
- Reglas de Firestore con validación de campos y tamaños; email de suscripción = email de la cuenta.
- Tickers de terceros validados (`^[A-Z0-9^][A-Z0-9.\-=^]{0,14}$`) antes de llegar a archivos o a la tarea de Claude.
- Textos externos siempre escapados (`esc`) y enlaces solo `https://`.
- SheetJS 0.20.3 propio en `vendor/` (la 0.18.5 de npm tiene CVE-2023-30533 y CVE-2024-22363).
- Actions: acciones fijadas por commit, permisos mínimos, credenciales solo en el paso que publica.
- Web Push: cifrado RFC 8291 y firma VAPID RFC 8292 con `cryptography` (`scripts/avisos.py`); la clave privada
  solo está en el secreto `VAPID_PRIVATE`.
- `.claude/hooks/secret-scanner.py` bloquea commits con claves (falsos positivos marcados con `secret-scanner: ok`).

## 7. Calidad
- **Pruebas** (`tests/`, Playwright): importación, moneda y saldo, varias carteras, Gráficos, Inicio, Argentina,
  apertura, recorrido, accesibilidad WCAG 2.1 AA en las 6 solapas (día y noche), sin conexión.
  En GitHub se corren a mano (Actions → Pruebas).
- **Accesibilidad:** 0 errores de axe; foco visible; "reducir movimiento" respetado (la apertura se ve con fundidos).
- **Rendimiento:** formateo de números en caché, íconos WebP, datos compartidos entre módulos, service worker.
- **Revisión de sintaxis automática:** `.claude/hooks/revisar-sintaxis.py` después de cada edición de .js o .py.

## 8. Decisiones (ADR breves)
1. **Sitio estático + Actions en vez de servidor:** gratis, sin mantenimiento; los datos públicos se versionan en git.
2. **Datos externos vía Actions, no desde el navegador:** evita CORS, claves y límites; el navegador solo usa
   fuentes públicas con CORS (TradingView, Binance, DolarApi) para lo que tiene que ser en vivo.
3. **Saldo "como el broker" (MEP) por defecto:** es lo que la gente compara con Balanz/Cocos; CCL y pesos como opción.
4. **Índices en vivo con el widget de TradingView:** no hay fuente gratis de índices de EE. UU. con CORS.
5. **Web Push propio (sin pywebpush):** su dependencia http-ece no compila en todos lados; con `cryptography` alcanza.
6. **Sin mayúsculas forzadas ni íconos genéricos; celeste como marca:** identidad propia y verde/rojo con significado.

## 9. Mantenimiento
- Al agregar un archivo JS que importa otros, sumarlo a la lista de `scripts/version.py`.
- Al cambiar `firestore.rules`, avisar al dueño que las publique.
- Al cambiar el formato de un `data/*.json`, revisar quién lo lee (`grep` del nombre) y `docs/ARQUITECTURA.md`.
- Este documento se actualiza junto con cambios de estructura (nuevas solapas, archivos de datos o workflows).

# Configuración de Claude Code para este repositorio

Componentes tomados de [Claude Code Templates](https://aitmpl.com) (github.com/davila7/claude-code-templates, licencia MIT), revisados antes de sumarlos:

- `skills/seo-audit`: auditoría de SEO.
- `skills/accessibility-auditor`: auditoría de accesibilidad (WCAG).
- `agents/security-auditor.md`: auditoría de seguridad.
- `skills/web-performance-optimization` y `agents/web-vitals-optimizer.md`: velocidad de carga.
- `skills/progressive-web-app`: app instalable y sin conexión (service worker).
- `agents/quant-analyst.md` y `agents/risk-manager.md`: métricas de riesgo de la cartera.
- `skills/remotion-best-practices`: videos hechos con código (carpeta `video/`, solo a pedido).
- `skills/vulnerability-scanner`: auditoría de vulnerabilidades (OWASP 2025, cadena de suministro y agentes).
- `skills/frontend-design` y `skills/ui-ux-pro-max`: guías de diseño visual (la segunda trae datos y un buscador local en Python, sin red).
- `agents/trading-risk-manager.md`: tamaño de posición y riesgo por operación (calculadora de Gráficos).
- `agents/playwright-tester.md`: pruebas automáticas (carpeta `tests/`).
- `skills/web-design-guidelines`: revisión de interfaz con las pautas de Vercel (las baja de GitHub al usarla).
- `skills/algorithmic-art`: arte generativo; de ahí sale el fondo de curvas de nivel (`scripts/fondo.py`).
- `settings.json` → `env`: "dependency cooldown": npm, pnpm y uv ignoran versiones publicadas hace menos de 7 días
  (en npm necesita la versión 11.10 o más nueva; con una más vieja no hace nada).
- `hooks/secret-scanner.py` (activado en `settings.json`): antes de cada commit revisa que no se suba una clave
  o contraseña. Los falsos positivos revisados a mano se marcan en la línea con `secret-scanner: ok`.

Salvo el detector de claves (un script local de Python), son instrucciones de texto: no ejecutan programas ni se conectan a servicios externos.

## Memoria del proyecto y calidad
- `../CLAUDE.md` y `../docs/ARQUITECTURA.md`: cómo está armada la app (lo lee Claude al empezar cada sesión).
- `commands/create-architecture-documentation.md` y `commands/generate-tests.md` (aitmpl.com): para actualizar
  la documentación y sumar pruebas.
- `hooks/revisar-sintaxis.py` (adaptado de "Lint On Save" de aitmpl.com, activado en `settings.json`): después de
  cada edición revisa la sintaxis de los .js (`node --check`) y .py, y frena si hay un error.

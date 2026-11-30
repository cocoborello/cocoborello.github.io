# Configuración de Claude Code para este repositorio

Componentes tomados de [Claude Code Templates](https://aitmpl.com) (github.com/davila7/claude-code-templates, licencia MIT), revisados antes de sumarlos:

- `skills/seo-audit`: auditoría de SEO.
- `skills/accessibility-auditor`: auditoría de accesibilidad (WCAG).
- `agents/security-auditor.md`: auditoría de seguridad.
- `skills/web-performance-optimization` y `agents/web-vitals-optimizer.md`: velocidad de carga.
- `skills/progressive-web-app`: app instalable y sin conexión (service worker).
- `agents/quant-analyst.md` y `agents/risk-manager.md`: métricas de riesgo de la cartera.
- `skills/remotion-best-practices`: videos hechos con código (carpeta `video/`).
- `hooks/secret-scanner.py` (activado en `settings.json`): antes de cada commit revisa que no se suba una clave
  o contraseña. Los falsos positivos revisados a mano se marcan en la línea con `secret-scanner: ok`.

Salvo el detector de claves (un script local de Python), son instrucciones de texto: no ejecutan programas ni se conectan a servicios externos.

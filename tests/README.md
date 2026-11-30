# Pruebas automáticas

Recorren la app en un Chromium de celular y uno de compu, sin conexión a servicios externos y con una sesión
simulada (no tocan datos reales):

- **importar.spec.js**: importar movimientos (archivo de ejemplo inventado en `fixtures/`), que no duplique al
  repetir, que en partes dé lo mismo, Reemplazar y Agregar.
- **saldo.spec.js**: dólar MEP, CCL y pesos; ocultar saldos; saldo y capital aportado en Mi cartera.
- **graficos.spec.js**: líneas de tendencia (estirar, ajustar puntas, mover, extender, color), otras herramientas,
  medias móviles a medida, perfil de volumen y calculadora de posición.
- **general.spec.js**: las 4 solapas sin errores y sin problemas de accesibilidad (WCAG 2.1 AA, modo día y noche),
  y modo sin conexión.

Corren solas en GitHub (workflow "Pruebas") en cada cambio de código. A mano: `npm ci` y `npx playwright test`.

# Video "Resumen de la semana" (Short)

Short vertical de ~35 segundos con el resumen de la semana: índices y dólar MEP, las acciones que más subieron y
bajaron, el S&P 500 del último mes y las noticias destacadas. Toma los datos de `../data/` (los mismos que la app).

No se arma solo: se genera cuando Coco lo pide. `npm install` y después `npm run render` → `out/resumen-semanal.mp4`.
Con `npm run studio` se ve y se edita en el navegador.

Hecho con [Remotion](https://www.remotion.dev): es gratis para personas y empresas de hasta 3 empleados.

## Spot para pauta paga: "¿Tu plata le gana a la inflación?" (`Spot-s4`, ~21 s)

Guion en `spots/guion.json` (s4), voz D (ver `voz/LEEME.md`). Arranca sin pausa: el gancho (la inflación contra tu plata)
se ve desde el primer cuadro. Antes de renderizar hacen falta en `public/`: `img/s4-*.jpg` (capturas del modo demo,
celular, tema oscuro), `voz/s4-*.wav`, `fonts/` (copiar de `../fonts`), `fondo-curvas.svg` y `musica.wav`
(`ffmpeg -i spots/musica.mp3 public/musica.wav`).
`npx remotion render src/index.ts Spot-s4 out/nasper-short-inflacion.mp4 --crf=18`

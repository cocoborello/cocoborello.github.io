# Voz D de Nasper Capital

La voz de los spots: grave, masculina y calma. Elegida por Nasper en diciembre de 2026. Es la que se usa en los videos nuevos.

## Cómo se arma

1. **Guion** (`../spots/guion.json`): cada frase lleva dos textos, `["lo que se lee en pantalla", "cómo se dice"]`.
   El segundo ayuda a la pronunciación: *Násper Cápital*, *bróker*, *dólar mep*, *ese ande pi quinientos*, *punto a erre*.
2. **Tomas**: `python tomas.py ../spots/guion.json tomas/` genera 5 tomas por frase con Chatterbox multilingüe
   (`chatterbox-tts==0.1.7`, idioma `es`) clonando `referencia-voz-d.wav`, con distinta expresividad.
   Para rehacer solo algunas frases: `python tomas.py guion.json tomas/ s1-7 s2-3`.
3. **Elegir y procesar**: `python elegir.py ../spots/guion.json tomas/ final/` elige la toma que mejor se entiende
   (faster-whisper) y le aplica el procesado de locución:
   - recorte de silencios al principio y al final;
   - EQ: +3 dB en 130 Hz (más grave y cálida), −2,5 dB en 320 Hz, +2 dB en 3,2 kHz, −1,5 dB en 9 kHz;
   - de-esser, compresor 3:1 y limitador;
   - todas las frases a −16 LUFS.
   Deja `final/reporte.txt` con lo que entendió de cada toma; si una frase sale mal, se rehace con el paso 2.
4. **Video**: en `../spots/Spot.tsx` la música baja al 42 % mientras habla la voz y vuelve a subir entre frases.
   El video final queda cerca de −16 LUFS, el nivel que piden Instagram, TikTok y YouTube Shorts.

## Notas

- Sin GPU cada toma tarda de 10 a 30 segundos.
- Para bajar los modelos de Hugging Face en la nube de Claude: `HF_HUB_DISABLE_XET=1`, y para el marcador de agua
  de Chatterbox hace falta `pip install "setuptools<81"`.
- `../spots/musica.mp3` es la música de fondo de los spots. Las capturas de la app se sacan del modo demo (`?demo`).

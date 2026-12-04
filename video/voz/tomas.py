"""Voz D de Nasper Capital: genera varias tomas de cada frase con Chatterbox multilingüe (español).

Uso:  python tomas.py guion.json carpeta_tomas [s1-0 s2-3 ...]
  guion.json: {"s1": [["texto en pantalla", "texto como se dice"], ...], ...}
  "como se dice" ayuda a la pronunciación: Násper Cápital, bróker, ese ande pi quinientos, punto a erre.
Requiere: pip install chatterbox-tts==0.1.7 "setuptools<81" (y HF_HUB_DISABLE_XET=1 para bajar el modelo).
"""
import json, os, sys, time
import torch, torchaudio
from chatterbox.mtl_tts import ChatterboxMultilingualTTS

AQUI = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(AQUI, "referencia-voz-d.wav")  # la voz D: grave, masculina, calma
# (expresividad, cfg_weight, temperatura): 5 tomas por frase, de más sobria a más expresiva
AJUSTES = [(0.45, 0.4, 0.7), (0.6, 0.3, 0.75), (0.5, 0.5, 0.6), (0.4, 0.45, 0.65), (0.55, 0.35, 0.7)]

guion, out = json.load(open(sys.argv[1])), sys.argv[2]
solo = set(sys.argv[3:])
os.makedirs(out, exist_ok=True)
torch.set_num_threads(os.cpu_count() or 4)
m = ChatterboxMultilingualTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
for sid, frases in guion.items():
    for i, (_, dicho) in enumerate(frases):
        if solo and f"{sid}-{i}" not in solo: continue
        for k, (ex, cfg, te) in enumerate(AJUSTES):
            f = os.path.join(out, f"{sid}-{i}-t{k}.wav")
            if os.path.exists(f): continue
            torch.manual_seed(100 + k * 7 + i); t0 = time.time()
            w = m.generate(dicho, language_id="es", audio_prompt_path=REF, exaggeration=ex, cfg_weight=cfg, temperature=te)
            torchaudio.save(f, w, m.sr); print(f, round(time.time() - t0, 1), flush=True)

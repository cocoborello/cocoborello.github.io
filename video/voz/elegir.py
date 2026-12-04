"""Voz D de Nasper Capital: elige la mejor toma de cada frase y le aplica el procesado de locución.

Uso:  python elegir.py guion.json carpeta_tomas carpeta_final
Elige con faster-whisper (modelo small): la toma que mejor se entiende (menor WER contra el texto),
sin silencios internos largos y con velocidad normal. Después: recorte de silencios, EQ (más grave y cálida),
de-esser, compresión, limitador y todas las frases a -16 LUFS.
Requiere: pip install faster-whisper jiwer librosa pyloudnorm soundfile; ffmpeg.
"""
import json, os, re, subprocess, unicodedata, sys
import numpy as np, soundfile as sf, jiwer
from faster_whisper import WhisperModel
G = json.load(open(sys.argv[1]))
T = sys.argv[2].rstrip("/") + "/"; FIN = sys.argv[3].rstrip("/") + "/"; os.makedirs(FIN, exist_ok=True)
asr = WhisperModel("small", device="cpu", compute_type="int8")
def norm(s):
    s = unicodedata.normalize("NFD", s.lower()); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.replace("nasper capital", "nasper capital").replace("punto a erre", "punto ar").replace(".ar", " punto ar")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()
def silencios(x, sr):
    # silencio interno más largo (s), con ventanas de 20 ms
    w = int(sr * .02); e = np.array([np.sqrt(np.mean(x[i:i + w] ** 2)) for i in range(0, len(x) - w, w)])
    on = e > max(1e-4, e.max() * 0.04); idx = np.where(on)[0]
    if not len(idx): return 9, 0
    seg = on[idx[0]: idx[-1] + 1]; mx = run = 0
    for v in seg: run = 0 if v else run + 1; mx = max(mx, run)
    return mx * .02, (idx[-1] - idx[0]) * .02
CADENA = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,"
          "highpass=f=75,equalizer=f=130:t=q:w=0.9:g=3,equalizer=f=320:t=q:w=1.2:g=-2.5,equalizer=f=3200:t=q:w=1.0:g=2,equalizer=f=9000:t=q:w=0.8:g=-1.5,"
          "deesser=i=0.5:m=0.5:f=0.5,acompressor=threshold=-20dB:ratio=3:attack=5:release=90:makeup=2,alimiter=limit=0.89,aresample=48000")
reporte = []
for sid, frases in G.items():
    for i, (escrito, dicho) in enumerate(frases):
        cand = [T + f"{sid}-{i}-t{k}.wav" for k in range(5)]
        best = None
        for c in cand:
            if not os.path.exists(c): continue
            x, sr = sf.read(c); x = x if x.ndim == 1 else x.mean(1)
            import librosa; a16 = librosa.load(c, sr=16000, mono=True)[0]; seg, _ = asr.transcribe(a16, language="es", beam_size=5); oido = norm(" ".join(s.text for s in seg))
            w = min(jiwer.wer(norm(escrito), oido), jiwer.wer(norm(dicho), oido))
            sil, hab = silencios(x, sr); vel = len(norm(escrito)) / max(hab, .1)
            pen = w + max(0, sil - 0.55) * 1.5 + (0.3 if vel < 9 or vel > 19 else 0)
            reporte.append(f"{sid}-{i} {os.path.basename(c)} wer={w:.2f} sil={sil:.2f} vel={vel:.1f} pen={pen:.2f} «{oido}»")
            if best is None or pen < best[0]: best = (pen, c)
        out = FIN + f"{sid}-{i}.wav"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", best[1], "-af", CADENA, out], check=True)
        # sonoridad pareja entre frases: todas a -16 LUFS
        import pyloudnorm as pyln
        y, sr2 = sf.read(out); m = pyln.Meter(sr2); L = m.integrated_loudness(y); y = pyln.normalize.loudness(y, L, -16.0); y = np.clip(y, -0.95, 0.95); sf.write(out, y, sr2)
        reporte.append(f"  → {sid}-{i}: {os.path.basename(best[1])}")
        print(reporte[-1], flush=True)
open(FIN + "reporte.txt", "w").write("\n".join(reporte))
print("FIN")

import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import T from "./tiempos.json";

export const FPS = 30;
const C = { bg: "#070b14", bg2: "#0e1626", acc: "#7cc4f5", pos: "#2ee59d", neg: "#ff6b81", ink: "#e9eef7", mut: "#8fa0bd" };
const F = { txt: "Sofia, system-ui, sans-serif", num: "SofiaXC, Sofia, sans-serif" };

type Esc = { tipo: "imgs"; imgs: string[] } | { tipo: "hook1" } | { tipo: "hook2" } | { tipo: "hookInf" } | { tipo: "gratis"; sub?: string } | { tipo: "cta" };
const ESC: Record<string, Esc[]> = {
  s1: [{ tipo: "hook1" }, { tipo: "hook2" }, { tipo: "imgs", imgs: ["coco-hero"] }, { tipo: "imgs", imgs: ["ana-ev", "ana-top"] }, { tipo: "imgs", imgs: ["ana-riesgo", "ana-dd"] }, { tipo: "imgs", imgs: ["ficha-sharpe"] }, { tipo: "gratis" }, { tipo: "cta" }],
  s2: [{ tipo: "hook2" }, { tipo: "imgs", imgs: ["cargar2"] }, { tipo: "imgs", imgs: ["pos"] }, { tipo: "imgs", imgs: ["saldo"] }, { tipo: "imgs", imgs: ["pos2", "ficha-per"] }, { tipo: "imgs", imgs: ["pos3", "ana-per"] }, { tipo: "gratis" }, { tipo: "cta" }],
  // s4: para pauta paga. Sin respiro al principio: el gancho (la inflación contra tu plata) se ve desde el cuadro 0
  s4: [{ tipo: "hookInf" }, { tipo: "imgs", imgs: ["s4-cargar"] }, { tipo: "imgs", imgs: ["s4-saldo"] }, { tipo: "imgs", imgs: ["s4-inf", "s4-plata"] }, { tipo: "imgs", imgs: ["s4-inicio", "s4-graf"] }, { tipo: "gratis", sub: "Sin tarjeta · Con cualquier broker" }, { tipo: "cta" }],
  // s5: la misma idea sin locución (música y textos grandes: en Shorts mucha gente mira sin sonido)
  s5: [{ tipo: "hookInf" }, { tipo: "imgs", imgs: ["s4-cargar"] }, { tipo: "imgs", imgs: ["s4-saldo"] }, { tipo: "imgs", imgs: ["s4-inf", "s4-plata"] }, { tipo: "imgs", imgs: ["s5-news"] }, { tipo: "imgs", imgs: ["s5-graf"] }, { tipo: "imgs", imgs: ["s5-fund"] }, { tipo: "gratis", sub: "Sin tarjeta · Con cualquier broker" }, { tipo: "cta" }],
  s3: [{ tipo: "imgs", imgs: ["arg-kpi", "arg-riesgo"] }, { tipo: "imgs", imgs: ["portada"] }, { tipo: "imgs", imgs: ["graf"] }, { tipo: "imgs", imgs: ["news"] }, { tipo: "imgs", imgs: ["coco-hero"] }, { tipo: "gratis", sub: "Sin tarjeta · Sin letra chica" }, { tipo: "cta" }],
};
// tamaño de cada captura (para el paneo de las largas)
const TAM: Record<string, [number, number]> = { pos: [998, 3000], cargar2: [998, 2170], "coco-hero": [998, 1425], "ana-ev": [998, 1021], "ana-top": [998, 956], "ana-riesgo": [998, 1097], "ana-dd": [998, 1026], "ficha-sharpe": [982, 1830], saldo: [898, 1058], pos2: [998, 885], "ficha-per": [982, 2139], pos3: [998, 730], "ana-per": [998, 1344], "arg-kpi": [998, 809], "arg-riesgo": [998, 1005], portada: [1082, 2006], graf: [1082, 2202], news: [1082, 2202],
  "s4-cargar": [934, 780], "s4-saldo": [858, 860], "s4-inf": [934, 1132], "s4-plata": [934, 984], "s4-graf": [998, 1900], "s4-arg": [998, 1900], "s4-inicio": [998, 1600],
  "s5-news": [998, 1760], "s5-graf": [998, 1515], "s5-fund": [998, 1660] };
const INMEDIATO = new Set(["s4", "s5"]);
const SIN_VOZ = new Set(["s5"]); // sin locución: la música no baja y los textos aparecen enseguida // spots que arrancan sin pausa (pauta paga: lo primero que se ve decide si se quedan)

export function segmentos(id: string) {
  const L = (T as Record<string, { t: string; d: number }[]>)[id];
  let f = INMEDIATO.has(id) ? 0 : 8; // un respiro antes de la primera frase (salvo en los de pauta)
  return L.map((x, i) => {
    const e = ESC[id][i];
    const extra = e.tipo === "cta" ? 2.2 : e.tipo === "gratis" ? Math.max(0.5, 2.6 - x.d) : e.tipo === "hookInf" ? 1.0 : 0.28; // el gancho: tiempo para ver cómo tu plata pasa a la inflación
    const dur = Math.ceil((x.d + extra) * FPS);
    const s = { i, txt: x.t, voz: Math.ceil(x.d * FPS), desde: f, dur, esc: e };
    f += dur;
    return s;
  });
}
// la música baja mientras habla la voz (y sube con suavidad entre frases), como en una locución de radio
const agache = (S: ReturnType<typeof segmentos>, fr: number, id = "") => {
  let v = 1; if (SIN_VOZ.has(id)) return v;
  for (const s of S) { const a = s.desde - 4, z = s.desde + s.voz + 6; if (fr > a - 6 && fr < z + 8) v = Math.min(v, interpolate(fr, [a - 6, a, z, z + 8], [1, 0.42, 0.42, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })); }
  return v;
};
export const duracion = (id: string) => { const S = segmentos(id); const u = S[S.length - 1]; return u.desde + u.dur; };

const Fuentes = () => (
  <style>{`
    @font-face { font-family: Sofia; src: url(${staticFile("fonts/sofia-latin.woff2")}) format("woff2"); font-weight: 100 1000; }
    @font-face { font-family: Sofia; src: url(${staticFile("fonts/sofia-latin-ext.woff2")}) format("woff2"); font-weight: 100 1000; unicode-range: U+0100-024F; }
    @font-face { font-family: SofiaXC; src: url(${staticFile("fonts/sofia-xc-latin.woff2")}) format("woff2"); font-weight: 100 1000; }
  `}</style>
);

const Fondo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 80% at 50% 0%, #10223f 0%, ${C.bg} 60%)` }}>
      <Img src={staticFile("fondo-curvas.svg")} style={{ position: "absolute", width: 2200, left: -560 + Math.sin(f / 90) * 40, top: -200 + f * 0.25, opacity: 0.16 }} />
      <div style={{ position: "absolute", width: 900, height: 900, borderRadius: 450, left: -300 + Math.sin(f / 70) * 80, top: 300, background: "radial-gradient(circle, rgba(124,196,245,.22), transparent 65%)" }} />
      <div style={{ position: "absolute", width: 800, height: 800, borderRadius: 400, right: -320, top: 1100 + Math.cos(f / 60) * 60, background: "radial-gradient(circle, rgba(46,229,157,.14), transparent 65%)" }} />
    </AbsoluteFill>
  );
};

const LogoSvg: React.FC<{ size: number; dibujo?: number }> = ({ size, dibujo = 1 }) => (
  <svg width={size} height={size} viewBox="0 0 512 512">
    <defs>
      <linearGradient id="lbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#16305a" /><stop offset="1" stopColor="#070b14" /></linearGradient>
      <linearGradient id="lln" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#e9eef7" /><stop offset=".55" stopColor="#bfe3fb" /><stop offset="1" stopColor="#7cc4f5" /></linearGradient>
    </defs>
    <rect width="512" height="512" rx="112" fill="url(#lbg)" stroke="rgba(124,196,245,.35)" strokeWidth="6" />
    <g transform="translate(256 256) scale(3.7) translate(-49 -49)">
      <polyline points="14,84 32,26 62,74 77.1,32.8" fill="none" stroke="url(#lln)" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - dibujo} />
      <polygon points="84,14 89.3,37.3 64.9,28.3" fill={C.pos} stroke={C.pos} strokeWidth="2" strokeLinejoin="round" opacity={dibujo > 0.95 ? 1 : 0} />
      <circle cx="14" cy="84" r="6.5" fill={C.acc} />
    </g>
  </svg>
);

const Marca: React.FC = () => (
  <div style={{ position: "absolute", top: 86, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 18 }}>
    <LogoSvg size={74} />
    <div style={{ fontFamily: F.num, fontWeight: 700, fontSize: 52, color: C.ink, letterSpacing: 1 }}>NASPER <span style={{ color: C.acc }}>CAPITAL</span></div>
  </div>
);

// subtítulo palabra por palabra (resalta "gratis" en verde y cifras/claves en celeste)
const CLAVE = /^(S&P|500|dólares|dólar|MEP|real,?|30|treinta|métricas|riesgo|vivo|español|profesionales|broker\.?|cartera|segundo\.?)$/i;
const Subtitulo: React.FC<{ txt: string; voz: number; ya?: boolean; rapido?: boolean }> = ({ txt, voz, ya, rapido }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const P = txt.split(" "), tot = P.reduce((s, p) => s + p.length + 2, 0);
  let acc = 0;
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 1350, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "6px 20px" }}>
      {P.map((p, i) => {
        const ini = ya ? i - 24 : rapido ? 3 + i * 3 : (acc / tot) * voz * 0.92; acc += p.length + 2; // "ya": la frase entera desde el primer cuadro
        const s = spring({ frame: f - ini, fps, config: { damping: 14, stiffness: 180 } });
        const lim = p.replace(/[¿?.,:]/g, "");
        const col = /gratis/i.test(lim) ? C.pos : CLAVE.test(lim) || /^\d/.test(lim) ? C.acc : C.ink;
        return <span key={i} style={{ fontFamily: F.txt, fontWeight: 800, fontSize: 76, lineHeight: 1.12, color: col, opacity: s, transform: `translateY(${(1 - s) * 30}px) scale(${0.85 + 0.15 * s})`, display: "inline-block", textShadow: "0 6px 24px rgba(0,0,0,.6)" }}>{p}</span>;
      })}
    </div>
  );
};

const Tarjeta: React.FC<{ n: string; desde: number; dur: number; atras?: number }> = ({ n, desde, dur, atras = 0 }) => {
  const f = useCurrentFrame() - desde, { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 15, stiffness: 120 } });
  const [w, h] = TAM[n] || [998, 1000];
  const W = 900, H = (h / w) * W, MAXH = 1060, vis = Math.min(H, MAXH);
  const pan = H > MAXH ? interpolate(f, [12, dur], [0, -(H - MAXH)], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }) : 0;
  const zoom = interpolate(f, [0, dur], [1, 1.035]);
  const top = 220 + (MAXH - vis) / 2;
  return (
    <div style={{ position: "absolute", left: (1080 - W) / 2, top, width: W, height: vis, borderRadius: 40, overflow: "hidden",
      border: "2px solid rgba(124,196,245,.28)", boxShadow: "0 40px 120px rgba(0,0,0,.65), 0 0 0 10px rgba(124,196,245,.05)",
      transform: `perspective(1600px) translateY(${(1 - s) * 260 - atras * 90}px) rotateX(${(1 - s) * 18}deg) scale(${(0.86 + 0.14 * s) * zoom * (1 - atras * 0.1)})`,
      opacity: Math.min(1, s * 1.4) * (1 - atras * 0.55), background: C.bg2 }}>
      <Img src={staticFile(`img/${n}.jpg`)} style={{ width: W, transform: `translateY(${pan}px)` }} />
      <div style={{ position: "absolute", inset: 0, background: `linear-gradient(115deg, transparent 40%, rgba(255,255,255,.08) 50%, transparent 60%)`, transform: `translateX(${interpolate(f, [4, 30], [-1100, 1100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}px)` }} />
    </div>
  );
};

const Imgs: React.FC<{ imgs: string[]; dur: number }> = ({ imgs, dur }) => {
  const f = useCurrentFrame();
  if (imgs.length === 1) return <Tarjeta n={imgs[0]} desde={0} dur={dur} />;
  const m = Math.round(dur * 0.45);
  const atras = interpolate(f, [m, m + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (<>
    <Tarjeta n={imgs[0]} desde={0} dur={m + 10} atras={atras} />
    {f >= m && <Tarjeta n={imgs[1]} desde={m} dur={dur - m} />}
  </>);
};

// gancho 1: la cartera contra el S&P, dibujándose
const Hook1: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [4, dur - 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const N = 60, ruido = (i: number, k: number) => Math.sin(i * 0.9 + k) * 6 + Math.sin(i * 0.37 + k * 2) * 10;
  const pts = (fn: (i: number) => number) => Array.from({ length: N }, (_, i) => `${60 + (i / (N - 1)) * 900},${fn(i)}`).join(" ");
  const car = pts((i) => 980 - i * 9.5 + ruido(i, 1)), spy = pts((i) => 980 - i * 4 + ruido(i, 3) * 0.6);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 260 }}>
      <svg width={1080} height={1100} style={{ position: "absolute", top: -200 }}>
        <defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="rgba(124,196,245,.35)" /><stop offset="1" stopColor="rgba(124,196,245,0)" /></linearGradient></defs>
        {[0, 1, 2, 3].map((k) => <line key={k} x1={60} x2={960} y1={420 + k * 190} y2={420 + k * 190} stroke="rgba(255,255,255,.07)" strokeWidth={2} />)}
        <polyline points={spy} fill="none" stroke={C.mut} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
        <polyline points={car} fill="none" stroke={C.acc} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} style={{ filter: "drop-shadow(0 0 18px rgba(124,196,245,.7))" }} />
      </svg>
      <div style={{ position: "absolute", top: 760, left: 90, fontFamily: F.num, fontSize: 46, color: C.mut, opacity: p }}>— S&amp;P 500</div>
      <div style={{ position: "absolute", top: 120, right: 110, fontFamily: F.num, fontWeight: 700, fontSize: 130, color: C.pos, opacity: p, transform: `scale(${0.7 + 0.3 * p})` }}>+{(p * 27.2).toFixed(1).replace(".", ",")}%</div>
    </div>
  );
};

// gancho de pauta: la inflación (roja) sube; tu plata (celeste) la persigue y la pasa. Ya dibujada en parte en el cuadro 0
const HookInf: React.FC<{ dur: number }> = ({ dur }) => {
  const f = useCurrentFrame();
  const p = interpolate(f, [0, dur - 4], [0.32, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.quad) });
  const N = 70, X = (i: number) => 70 + (i / (N - 1)) * 880;
  const inf = (i: number) => 900 - i * 7.2;
  const plata = (i: number) => 960 - i * 3.6 - Math.max(0, i - 28) ** 1.55 * 1.3 + Math.sin(i * 0.8) * 9 + Math.sin(i * 0.31) * 16; // la pasa cerca del 85 %
  const pts = (fn: (i: number) => number) => Array.from({ length: N }, (_, i) => `${X(i)},${fn(i)}`).join(" ");
  const k = Math.max(1, Math.round(p * (N - 1))), dif = (inf(k) - plata(k)) / 8; // positivo: tu plata arriba
  const gana = dif > 0, col = gana ? C.pos : C.neg;
  const s = spring({ frame: f + 8, fps: 30, config: { damping: 10, stiffness: 200 } }); // ya grande en el cuadro 0
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 230 }}>
      <svg width={1080} height={1080} style={{ position: "absolute", top: -60 }}>
        {[0, 1, 2, 3].map((q) => <line key={q} x1={70} x2={950} y1={330 + q * 200} y2={330 + q * 200} stroke="rgba(255,255,255,.07)" strokeWidth={2} />)}
        <polyline points={pts(inf)} fill="none" stroke={C.neg} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} style={{ filter: "drop-shadow(0 0 14px rgba(255,107,129,.6))" }} />
        <polyline points={pts(plata)} fill="none" stroke={C.acc} strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} style={{ filter: "drop-shadow(0 0 18px rgba(124,196,245,.75))" }} />
        <circle cx={X(k)} cy={inf(k)} r={14} fill={C.neg} />
        <circle cx={X(k)} cy={plata(k)} r={17} fill={C.acc} />
      </svg>
      {/* rótulos al lado de cada punta: el de la línea de arriba va arriba, el de abajo va abajo */}
      <div style={{ position: "absolute", top: inf(k) - 60 + (gana ? 26 : -78), left: Math.min(X(k) + 26, 760), fontFamily: F.txt, fontWeight: 800, fontSize: 44, color: C.neg, textShadow: "0 3px 12px rgba(0,0,0,.8)" }}>Inflación</div>
      <div style={{ position: "absolute", top: plata(k) - 60 + (gana ? -84 : 30), left: Math.min(X(k) + 26, 760), fontFamily: F.txt, fontWeight: 800, fontSize: 48, color: C.acc, textShadow: "0 3px 12px rgba(0,0,0,.8)" }}>Tu plata</div>
      <div style={{ position: "absolute", top: 0, left: 70, fontFamily: F.num, fontWeight: 700, fontSize: 150, lineHeight: 1, color: col, transform: `scale(${0.8 + 0.2 * s})`, transformOrigin: "left top", textShadow: `0 0 50px ${gana ? "rgba(46,229,157,.55)" : "rgba(255,107,129,.55)"}` }}>
        {gana ? "+" : "−"}{Math.abs(dif).toFixed(1).replace(".", ",")}%
      </div>
      <div style={{ position: "absolute", top: 160, left: 76, fontFamily: F.txt, fontWeight: 700, fontSize: 40, color: C.mut }}>{gana ? "le estás ganando a la inflación" : "la inflación te está ganando"}</div>
    </div>
  );
};

// gancho 2: números sueltos que no se entienden
const Hook2: React.FC = () => {
  const f = useCurrentFrame();
  const N = ["+3,2%", "−1,8%", "US$ 1.245", "TIR 9,1%", "−0,47", "CCL", "$ 1.662", "+12%", "MEP", "β 1,3", "−8,4%", "VaR", "+0,9%", "P/E 31"];
  return (<>
    {N.map((t, i) => {
      const x = (i * 263) % 900 + 40, y = 260 + ((i * 151) % 1100), d = i % 3;
      return <div key={i} style={{ position: "absolute", left: x, top: y + Math.sin((f + i * 20) / 18) * 20, fontFamily: F.num, fontWeight: 700, fontSize: 70 + d * 26, color: t.startsWith("−") ? C.neg : t.startsWith("+") ? C.pos : C.mut, opacity: 0.55, filter: `blur(${d * 2 + 1}px)`, transform: `rotate(${(i % 5) - 2}deg)` }}>{t}</div>;
    })}
    <div style={{ position: "absolute", top: 640, width: "100%", textAlign: "center", fontFamily: F.num, fontWeight: 700, fontSize: 400, color: C.ink, opacity: interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" }), transform: `scale(${1 + Math.sin(f / 6) * 0.03})`, textShadow: "0 0 60px rgba(124,196,245,.6)" }}>?</div>
  </>);
};

const Gratis: React.FC<{ sub?: string }> = ({ sub }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 9, stiffness: 160 } });
  const temblor = f < 14 ? Math.sin(f * 2.4) * (14 - f) : 0;
  const pulso = 1 + Math.sin(f / 5) * 0.025;
  return (<>
    {Array.from({ length: 34 }, (_, i) => {
      const a = (i / 34) * Math.PI * 2 + i, v = 18 + (i % 5) * 7, t = Math.max(0, f - 2);
      return <div key={i} style={{ position: "absolute", left: 540 + Math.cos(a) * v * t, top: 820 + Math.sin(a) * v * t + 0.6 * t * t, width: 22, height: 22, borderRadius: i % 2 ? 11 : 4, background: i % 3 ? C.pos : C.acc, opacity: interpolate(t, [0, 40], [1, 0], { extrapolateRight: "clamp" }), transform: `rotate(${t * 12}deg)` }} />;
    })}
    <div style={{ position: "absolute", top: 560, width: "100%", textAlign: "center", transform: `translateX(${temblor}px) scale(${(0.3 + 0.7 * s) * pulso}) rotate(-6deg)` }}>
      <div style={{ display: "inline-block", padding: "20px 70px", border: `14px solid ${C.pos}`, borderRadius: 48, fontFamily: F.num, fontWeight: 700, fontSize: 300, lineHeight: 1, color: C.pos, textShadow: "0 0 70px rgba(46,229,157,.75)", boxShadow: "0 0 90px rgba(46,229,157,.35), inset 0 0 60px rgba(46,229,157,.2)" }}>GRATIS</div>
    </div>
    <div style={{ position: "absolute", top: 1040, width: "100%", textAlign: "center", fontFamily: F.txt, fontWeight: 700, fontSize: 60, color: C.ink, opacity: interpolate(f, [12, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>{sub || "Sin pagar nada. Sin tarjeta."}</div>
  </>);
};

const Cta: React.FC = () => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const d = interpolate(f, [4, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const s = spring({ frame: f, fps, config: { damping: 13 } }), t2 = spring({ frame: f - 22, fps, config: { damping: 14 } }), t3 = spring({ frame: f - 34, fps, config: { damping: 12 } });
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 330 }}>
      <div style={{ transform: `scale(${0.6 + 0.4 * s})`, filter: "drop-shadow(0 30px 80px rgba(124,196,245,.35))" }}><LogoSvg size={340} dibujo={d} /></div>
      <div style={{ marginTop: 50, fontFamily: F.num, fontWeight: 700, fontSize: 130, color: C.ink, opacity: t2, transform: `translateY(${(1 - t2) * 40}px)` }}>NASPER <span style={{ color: C.acc }}>CAPITAL</span></div>
      <div style={{ marginTop: 10, fontFamily: F.txt, fontSize: 46, color: C.mut, opacity: t2 }}>Tu cartera, clara y en dólares</div>
      <div style={{ marginTop: 70, padding: "30px 80px", borderRadius: 999, background: C.acc, color: "#04182b", fontFamily: F.txt, fontWeight: 800, fontSize: 70, transform: `scale(${t3 * (1 + Math.sin(f / 7) * 0.03)})`, boxShadow: "0 20px 70px rgba(124,196,245,.45)" }}>naspercapital.ar</div>
      <div style={{ marginTop: 44, display: "flex", gap: 20, opacity: t3 }}>
        {["100 % gratis", "Sin tarjeta", "Instalala en el celu"].map((x) => <span key={x} style={{ padding: "14px 28px", borderRadius: 999, border: `2px solid ${x.startsWith("100") ? C.pos : "rgba(124,196,245,.4)"}`, color: x.startsWith("100") ? C.pos : C.ink, fontFamily: F.txt, fontWeight: 700, fontSize: 36 }}>{x}</span>)}
      </div>
    </div>
  );
};

const Escena: React.FC<{ e: Esc; dur: number }> = ({ e, dur }) =>
  e.tipo === "imgs" ? <Imgs imgs={e.imgs} dur={dur} /> : e.tipo === "hook1" ? <Hook1 dur={dur} /> : e.tipo === "hook2" ? <Hook2 /> : e.tipo === "hookInf" ? <HookInf dur={dur} /> : e.tipo === "gratis" ? <Gratis sub={e.sub} /> : <Cta />;

export const Spot: React.FC<{ id: string }> = ({ id }) => {
  const f = useCurrentFrame(), S = segmentos(id), total = duracion(id);
  return (
    <AbsoluteFill style={{ background: C.bg, overflow: "hidden" }}>
      <Fuentes />
      <Fondo />
      <Audio src={staticFile("musica.wav")} volume={(fr) => interpolate(fr, [0, 10, total - 30, total], [0, 0.9, 0.9, 0], { extrapolateRight: "clamp" }) * agache(S, fr, id)} />
      {S.map((s) => (
        <Sequence key={s.i} from={s.desde} durationInFrames={s.dur}>
          {!SIN_VOZ.has(id) && <Audio src={staticFile(`voz/${id}-${s.i}.wav`)} />}
          <Transicion dur={s.dur} entrada={!(s.desde === 0 && INMEDIATO.has(id))}><Escena e={s.esc} dur={s.dur} /></Transicion>
          {s.esc.tipo !== "gratis" && s.esc.tipo !== "cta" && <Subtitulo txt={s.txt} voz={s.voz} ya={s.esc.tipo === "hookInf"} rapido={SIN_VOZ.has(id)} />}
        </Sequence>
      ))}
      {S[S.length - 1].desde > f && <Marca />}
      <div style={{ position: "absolute", top: 0, left: 0, height: 10, width: `${(f / total) * 100}%`, background: `linear-gradient(90deg, ${C.acc}, ${C.pos})` }} />
    </AbsoluteFill>
  );
};

// fundido corto al final de cada escena
const Transicion: React.FC<{ dur: number; entrada?: boolean; children: React.ReactNode }> = ({ dur, entrada = true, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 5, dur - 5, dur], [entrada ? 0 : 1, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

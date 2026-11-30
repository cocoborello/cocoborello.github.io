// Short semanal (1080×1920, 30 fps): índices, las que más subieron y bajaron, el S&P del mes, dólar y noticias.
// Todas las animaciones salen de useCurrentFrame() (regla de Remotion: nada de transiciones CSS).
import React from "react";
import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import D from "./datos.json";

const C = { bg: "#070b14", bg2: "#0f1626", ink: "#eef3ff", mut: "#8b97b0", pos: "#2ee59d", neg: "#ff5c7a", acc: "#2ee59d", line: "#1e2a42", neu: "#f5b942" };
const FONT = "Inter, 'Inter Display', system-ui, sans-serif";
const pct = (v: number, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
const num = (v: number, d = 2) => v.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });

const ESCENAS = [
  { id: "intro", seg: 3 },
  { id: "indices", seg: 5.5 },
  { id: "suben", seg: 5.5 },
  { id: "bajan", seg: 5 },
  { id: "spy", seg: 5 },
  { id: "noticias", seg: 7 },
  { id: "cierre", seg: 4.5 },
];
const FPS = 30;
export const DURACION = Math.round(ESCENAS.reduce((s, e) => s + e.seg, 0) * FPS);

// entrada y salida suaves de cada escena
const useEntrada = (retraso = 0) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  return spring({ frame: f - retraso, fps, config: { damping: 200 } });
};
const Escena: React.FC<{ children: React.ReactNode; dur: number }> = ({ children, dur }) => {
  const f = useCurrentFrame();
  const op = interpolate(f, [0, 8, dur - 8, dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: op, padding: "170px 80px 160px", justifyContent: "center", fontFamily: FONT, color: C.ink }}>{children}</AbsoluteFill>;
};

const Titulo: React.FC<{ kicker: string; texto: string }> = ({ kicker, texto }) => {
  const e = useEntrada();
  return (
    <div style={{ transform: `translateY(${(1 - e) * 40}px)`, opacity: e, marginBottom: 60 }}>
      <div style={{ fontSize: 34, fontWeight: 700, color: C.acc, letterSpacing: 3, textTransform: "uppercase" }}>{kicker}</div>
      <div style={{ fontSize: 84, fontWeight: 800, lineHeight: 1.05, marginTop: 14 }}>{texto}</div>
    </div>
  );
};

// fila con barra animada
const Barra: React.FC<{ i: number; t: string; nom: string; v: number; max: number }> = ({ i, t, nom, v, max }) => {
  const e = useEntrada(10 + i * 6);
  const col = v >= 0 ? C.pos : C.neg, ancho = Math.max(0.04, Math.abs(v) / max) * e;
  return (
    <div style={{ opacity: e, transform: `translateX(${(1 - e) * -60}px)`, marginBottom: 46 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div><span style={{ fontSize: 64, fontWeight: 800 }}>{t}</span>{nom && nom.toUpperCase() !== t ? <span style={{ fontSize: 34, color: C.mut, marginLeft: 18 }}>{nom}</span> : null}</div>
        <div style={{ fontSize: 64, fontWeight: 800, color: col }}>{pct(v * e)}</div>
      </div>
      <div style={{ height: 26, background: C.line, borderRadius: 11, marginTop: 12, overflow: "hidden" }}>
        <div style={{ width: `${ancho * 100}%`, height: "100%", background: col, borderRadius: 11 }} />
      </div>
    </div>
  );
};

const Lista: React.FC<{ items: { t: string; nom: string; v: number }[] }> = ({ items }) => {
  const max = Math.max(...items.map((x) => Math.abs(x.v)), 0.001);
  return <div>{items.map((x, i) => <Barra key={x.t} i={i} {...x} max={max} />)}</div>;
};

const Intro: React.FC = () => {
  const e = useEntrada(), e2 = useEntrada(12);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <Img src={staticFile("logo.png")} style={{ width: 260, height: 260, borderRadius: 130, transform: `scale(${0.6 + 0.4 * e})`, opacity: e, boxShadow: `0 0 80px ${C.acc}55` }} />
      <div style={{ opacity: e2, transform: `translateY(${(1 - e2) * 30}px)` }}>
        <div style={{ fontSize: 40, color: C.acc, fontWeight: 700, letterSpacing: 4, marginTop: 60, textTransform: "uppercase" }}>Resumen de la semana</div>
        <div style={{ fontSize: 110, fontWeight: 800, marginTop: 10 }}>{D.desde} al {D.hasta}</div>
        <div style={{ fontSize: 40, color: C.mut, marginTop: 20 }}>Wall Street y tus CEDEAR en 30 segundos</div>
      </div>
    </AbsoluteFill>
  );
};

const Indices: React.FC = () => (
  <>
    <Titulo kicker="Índices" texto="Así cerró el mercado" />
    <Lista items={D.indices} />
    {D.mep ? <MepCaja /> : null}
  </>
);
const MepCaja: React.FC = () => {
  const e = useEntrada(45);
  return (
    <div style={{ opacity: e, marginTop: 30, padding: "30px 36px", background: C.bg2, borderRadius: 28, border: `2px solid ${C.line}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 42, color: C.mut }}>Dólar MEP</span>
      <span style={{ fontSize: 52, fontWeight: 800 }}>$ {num(D.mep.v, 0)}{D.mep.var != null ? <span style={{ color: D.mep.var >= 0 ? C.pos : C.neg, fontSize: 40, marginLeft: 16 }}>{pct(D.mep.var)}</span> : null}</span>
    </div>
  );
};

const Spy: React.FC = () => {
  const f = useCurrentFrame();
  const W = 920, H = 900, s = D.spy, vs = s.map((x) => x.v), mn = Math.min(...vs), mx = Math.max(...vs);
  const pts = s.map((x, i) => [(i / (s.length - 1)) * W, H - ((x.v - mn) / (mx - mn || 1)) * (H - 40) - 20]);
  const prog = interpolate(f, [10, 75], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const largo = pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) + 2, varMes = vs[vs.length - 1] / vs[0] - 1, col = varMes >= 0 ? C.pos : C.neg;
  const k = Math.min(pts.length - 1, Math.floor(prog * (pts.length - 1)));
  return (
    <>
      <Titulo kicker="S&P 500 · último mes" texto={`${pct(varMes)} en el mes`} />
      <svg width={W} height={H} style={{ overflow: "visible" }}>
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={col} stopOpacity="0.35" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient></defs>
        <path d={`${d} L ${W} ${H} L 0 ${H} Z`} fill="url(#g)" opacity={prog} />
        <path d={d} fill="none" stroke={col} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={largo} strokeDashoffset={largo * (1 - prog)} />
        <circle cx={pts[k][0]} cy={pts[k][1]} r={18} fill={col} />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 34, color: C.mut, marginTop: 24 }}><span>{s[0].f.split("-").reverse().slice(0, 2).join("/")}</span><span>US$ {num(vs[vs.length - 1])}</span></div>
    </>
  );
};

const Noticias: React.FC = () => (
  <>
    <Titulo kicker="Noticias" texto="Lo que movió al mercado" />
    {D.noticias.map((x, i) => <Nota key={i} i={i} {...x} />)}
  </>
);
const Nota: React.FC<{ i: number; ti: string; s: string; fu: string }> = ({ i, ti, s, fu }) => {
  const e = useEntrada(12 + i * 22);
  const col = s === "pos" ? C.pos : s === "neg" ? C.neg : C.neu, ic = s === "pos" ? "▲" : s === "neg" ? "▼" : "●";
  return (
    <div style={{ opacity: e, transform: `translateY(${(1 - e) * 40}px)`, display: "flex", gap: 28, padding: "34px 36px", marginBottom: 28, background: C.bg2, borderRadius: 28, borderLeft: `10px solid ${col}` }}>
      <div style={{ fontSize: 48, color: col, lineHeight: 1.2 }}>{ic}</div>
      <div><div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.25 }}>{ti}</div><div style={{ fontSize: 30, color: C.mut, marginTop: 12 }}>{fu}</div></div>
    </div>
  );
};

const Cierre: React.FC = () => {
  const e = useEntrada(), e2 = useEntrada(14), f = useCurrentFrame();
  const pulso = 1 + 0.03 * Math.sin(f / 5);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", textAlign: "center", padding: 80 }}>
      <Img src={staticFile("logo.png")} style={{ width: 200, height: 200, borderRadius: 100, opacity: e }} />
      <div style={{ fontSize: 76, fontWeight: 800, marginTop: 50, lineHeight: 1.1, opacity: e }}>Seguí tu cartera contra el S&P 500</div>
      <div style={{ fontSize: 44, color: C.mut, marginTop: 30, opacity: e2 }}>Gratis · gráficos, fundamentales y noticias en español</div>
      <div style={{ marginTop: 60, padding: "28px 48px", borderRadius: 999, background: C.acc, color: C.bg, fontSize: 46, fontWeight: 800, opacity: e2, transform: `scale(${pulso})` }}>cocoborello.github.io/cartera-coco</div>
      <div style={{ fontSize: 30, color: C.mut, marginTop: 50, opacity: e2 }}>No es recomendación de inversión.</div>
    </AbsoluteFill>
  );
};

const VISTAS: Record<string, React.FC> = {
  intro: Intro, indices: Indices,
  suben: () => (<><Titulo kicker="Top de la semana" texto="Las que más subieron" /><Lista items={D.suben} /></>),
  bajan: () => (<><Titulo kicker="Top de la semana" texto={D.bajan.filter((x) => x.v < 0).length >= 3 ? "Las que más bajaron" : "Las más flojas de la semana"} /><Lista items={D.bajan} /></>),
  spy: Spy, noticias: Noticias, cierre: Cierre,
};

// barra de progreso arriba, como las historias
const Progreso: React.FC = () => {
  const f = useCurrentFrame();
  return <div style={{ position: "absolute", top: 60, left: 80, right: 80, height: 8, borderRadius: 4, background: C.line }}><div style={{ width: `${(f / DURACION) * 100}%`, height: "100%", borderRadius: 4, background: C.acc }} /></div>;
};

export const ResumenSemanal: React.FC = () => {
  let desde = 0;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 0%, #12213d 0%, ${C.bg} 60%)` }}>
      {ESCENAS.map((e) => {
        const dur = Math.round(e.seg * FPS), V = VISTAS[e.id], from = desde; desde += dur;
        return <Sequence key={e.id} from={from} durationInFrames={dur}><Escena dur={dur}><V /></Escena></Sequence>;
      })}
      <Progreso />
    </AbsoluteFill>
  );
};

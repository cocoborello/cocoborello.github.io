// Arma src/datos.json con los datos de la última semana para el Short semanal.
// Lee los mismos archivos que usa la app (../data/*.json); no se conecta a internet.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const leer = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
const P = leer("precios.json");
const F = P.fechas, n = F.length;
// semana: desde el último cierre de la semana anterior hasta el último dato
const lunes = (d) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const ini = lunes(F[n - 1]);
let k0 = F.findIndex((f) => f >= ini) - 1; if (k0 < 0) k0 = Math.max(0, n - 6);
const vari = (t) => { const s = P.cierres[t]; if (!s || s[k0] == null || s[n - 1] == null) return null; return s[n - 1] / s[k0] - 1; };

const IND = [["SPY", "S&P 500"], ["QQQ", "Nasdaq 100"], ["DIA", "Dow Jones"], ["IWM", "Russell 2000"]];
const indices = IND.map(([t, nom]) => ({ t, nom, v: vari(t) })).filter((x) => x.v != null);
const acciones = Object.keys(P.cierres)
  .filter((t) => !/\(ETF\)/.test(P.nombres[t] || "") && !["IBIT", "IVV", "SPCX"].includes(t))
  .map((t) => ({ t, nom: P.nombres[t] || t, v: vari(t) }))
  .filter((x) => x.v != null)
  .sort((a, b) => b.v - a.v);
const suben = acciones.slice(0, 5), bajan = acciones.slice(-5).reverse();

// S&P del último mes, para la línea
const spy = P.cierres.SPY.slice(-22).map((v, i) => ({ f: F[n - 22 + i], v }));

let mep = null;
try {
  const M = leer("mep.json"), ult = M[M.length - 1], prev = M.filter((x) => x.fecha < ini).pop();
  mep = { v: ult.venta, var: prev ? ult.venta / prev.venta - 1 : null };
} catch (e) { /* sin dólar */ }

let noticias = [];
try {
  const N = leer("noticias.json");
  const todas = [...(N.mercado || []), ...(N.macro || []), ...(N.argentina || [])];
  const vistas = new Set();
  noticias = todas.filter((x) => x.s && x.s !== "neu" && x.ti && x.ti.length < 110 && !vistas.has(x.ti) && vistas.add(x.ti)).slice(0, 3).map((x) => ({ ti: x.ti, s: x.s, fu: x.fu }));
  if (noticias.length < 3) noticias = noticias.concat(todas.filter((x) => x.ti && x.ti.length < 110 && !vistas.has(x.ti)).slice(0, 3 - noticias.length).map((x) => ({ ti: x.ti, s: x.s || "neu", fu: x.fu })));
} catch (e) { /* sin noticias */ }

const fmt = (d) => d.split("-").reverse().slice(0, 2).join("/");
const datos = { desde: fmt(F[k0 + 1] || F[k0]), hasta: fmt(F[n - 1]), indices, suben, bajan, spy, mep, noticias };
writeFileSync(new URL("./src/datos.json", import.meta.url), JSON.stringify(datos, null, 1));
console.log(`Semana ${datos.desde} al ${datos.hasta}: S&P ${(indices[0].v * 100).toFixed(2)} %, sube ${suben[0].t}, baja ${bajan[0].t}, ${noticias.length} noticias.`);
if (!existsSync(new URL("./public/logo.png", import.meta.url))) console.log("Ojo: falta public/logo.png");

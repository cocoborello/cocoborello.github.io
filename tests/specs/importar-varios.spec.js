// Varios archivos a la vez y conciliación con la tenencia del broker (diciembre 2026).
// Cocos baja un CSV por año: se eligen todos juntos y se importan como uno. Si además se elige el reporte de
// tenencia (lo que tenés hoy), la app compara cantidad por cantidad. Datos inventados con el formato de Cocos.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { abrir, sesion, solapa } = require("./ayuda");

const DATA = path.join(__dirname, "..", "..", "data");
const PR = JSON.parse(fs.readFileSync(path.join(DATA, "precios.json"), "utf8"));
const serie = (f) => Object.fromEntries(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).filter((x) => x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]));
const CCL = serie("ccl.json");
const us = (t, d) => PR.cierres[t][PR.fechas.indexOf(d)];
const ar = (x, dec = 2) => x.toFixed(dec).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d),)/g, ".");
const g = (d) => d.split("-").reverse().join("-"); // dd-mm-aaaa, como Cocos
const H = "nroTicket;nroComprobante;fechaEjecucion;fechaLiquidacion;tipoOperacion;instrumento;moneda;mercado;cantidad;precio;montoBruto;comision;ddmm;iva;otros;total";
let n = 1;
const fila = (d, tipo, ins, t, r, q) => { const px = (us(t, d) * CCL[d]) / r, sg = tipo === "Venta" ? -1 : 1; n++; return `${n};${n};${g(d)};${g(d)};${tipo};${ins};ARS;BYMA;${sg * q};${ar(px)};${ar(-sg * q * px)};0;0;0;0;${ar(-sg * q * px)}`; };
// 2025: compra 40 AAPL (ratio 20) y 60 MSFT (ratio 30) · 2026: compra 20 AAPL más y vende 30 MSFT
const A1 = "2025-03-17", A2 = "2025-09-15", B1 = "2026-03-16", B2 = "2026-06-03";
const y2025 = [H, fila(A1, "Compra", "CEDEAR APPLE INC. (AAPL)", "AAPL", 20, 40), fila(A2, "Compra", "CEDEAR MICROSOFT CORP. (MSFT)", "MSFT", 30, 60), `${n + 1};${n + 1};${g(A2)};${g(A2)};Recibo De Cobro;;ARS;;;;1.000.000;0;0;0;0;1.000.000`].join("\n") + "\n";
const y2026 = [H, fila(B1, "Compra", "CEDEAR APPLE INC. (AAPL)", "AAPL", 20, 20), fila(B2, "Venta", "CEDEAR MICROSOFT CORP. (MSFT)", "MSFT", 30, 30)].join("\n") + "\n";
const archivo = (name, txt) => ({ name, mimeType: "text/csv", buffer: Buffer.from(txt, "utf8") });

async function subir(page, files) {
  await abrir(page); await sesion(page);
  await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
  await page.setInputFiles("#impFile", files);
  await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontré|Falta elegir|columnas distintas|Todos los archivos/.test(document.getElementById("impSum").textContent + document.getElementById("impMsg").textContent), null, { timeout: 20_000 });
  return { sum: (await page.locator("#impSum").textContent()).replace(/\s+/g, " "), msg: await page.locator("#impMsg").textContent() };
}
const guardar = async (page) => {
  await page.click("#impAdd"); await page.waitForFunction(() => /Guardado/i.test(document.getElementById("impDone").textContent || ""));
  const L = await page.evaluate(() => window.__mia.list().map((e) => ({ t: e.t, q: e.q, fv: e.fv })));
  const r = {}; L.forEach((e) => { r[e.t] = r[e.t] || { abierta: 0, vendida: 0 }; r[e.t][e.fv ? "vendida" : "abierta"] += e.q; });
  for (const k in r) { r[k].abierta = +r[k].abierta.toFixed(4); r[k].vendida = +r[k].vendida.toFixed(4); }
  return r;
};
const ESPERADO = { AAPL: { abierta: 3, vendida: 0 }, MSFT: { abierta: 1, vendida: 1 } };

test.describe("Importar: varios archivos y conciliación", () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== "compu", "lógica, no pantalla"); });

  test("Cocos: un archivo por año, elegidos juntos (en cualquier orden), se importan como uno solo", async ({ page }) => {
    const { msg } = await subir(page, [archivo("movimientos-2026.csv", y2026), archivo("movimientos-2025.csv", y2025)]);
    expect(msg).toMatch(/de 2 archivos/);
    expect(await guardar(page)).toEqual(ESPERADO);
  });

  test("archivos que se pisan (el mismo período dos veces): cada operación cuenta una sola vez", async ({ page }) => {
    const { msg } = await subir(page, [archivo("a.csv", y2025), archivo("b.csv", y2025 + y2026.split("\n").slice(1).join("\n")), archivo("c.csv", y2026)]);
    expect(msg).toMatch(/repetidas entre archivos/);
    expect(await guardar(page)).toEqual(ESPERADO);
  });

  test("archivos de brokers distintos: avisa que se importen por separado", async ({ page }) => {
    const otro = `Fecha;Tipo;Ticker;Cantidad;Precio\n16/03/2026;Compra;AAPL;40;1000\n`;
    const { msg } = await subir(page, [archivo("cocos.csv", y2025), archivo("otro.csv", otro)]);
    expect(msg).toMatch(/columnas distintas/);
  });

  test("con la tenencia del broker: si coincide, lo confirma", async ({ page }) => {
    const ten = `Instrumento;Cantidad;Precio;Valorizado\nCEDEAR APPLE INC. (AAPL);60;10.000;600.000\nCEDEAR MICROSOFT CORP. (MSFT);30;20.000;600.000\nPesos;150.000;1;150.000\n`;
    const { sum } = await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026), archivo("tenencia.csv", ten)]);
    expect(sum).toMatch(/Coincide con la tenencia de tu broker: 2 de 2/);
    expect(await guardar(page)).toEqual(ESPERADO); // la tenencia no se importa como compras
  });

  test("con la tenencia del broker: si falta un año o sobra algo, lo dice activo por activo", async ({ page }) => {
    const ten = `Instrumento;Cantidad;Precio;Valorizado\nCEDEAR APPLE INC. (AAPL);60;10.000;600.000\nCEDEAR MICROSOFT CORP. (MSFT);10;20.000;200.000\n`;
    const { sum } = await subir(page, [archivo("2026.csv", y2026), archivo("tenencia.csv", ten)]); // falta el archivo de 2025
    expect(sum).toMatch(/Tu broker tiene más.*AAPL: la app 20, tu broker 60/);
    expect(sum).toMatch(/La app tendría más que tu broker.*MSFT: la app 0, tu broker 10|Tu broker tiene más.*MSFT/);
  });
});

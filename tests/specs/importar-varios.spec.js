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
  if (await page.locator("#impPaso3").isHidden()) await page.click("#impNext");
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

  test("con la tenencia del broker: lo que los movimientos no muestran se completa solo (falta un año o títulos transferidos)", async ({ page }) => {
    const ten = `Instrumento;Cantidad;Precio;Valorizado\nCEDEAR APPLE INC. (AAPL);60;10.000;600.000\nCEDEAR MICROSOFT CORP. (MSFT);10;20.000;200.000\n`;
    const { sum } = await subir(page, [archivo("2026.csv", y2026), archivo("tenencia.csv", ten)]); // falta el archivo de 2025
    expect(sum).toMatch(/Completé con la tenencia de tu broker.*AAPL.*MSFT|Completé con la tenencia de tu broker.*MSFT.*AAPL/);
    expect(sum).toMatch(/Coincide con la tenencia de tu broker: 2 de 2/);
    // AAPL: 60 CEDEAR (ratio 20) = 3 acciones · MSFT: vendió 30 que no estaban en el archivo y le quedan 10 (ratio 30)
    expect(await guardar(page)).toEqual({ AAPL: { abierta: 3, vendida: 0 }, MSFT: { abierta: 0.3333, vendida: 1 } });
  });

  test("con la tenencia del broker: si la app tiene más, lo dice y no borra nada", async ({ page }) => {
    const ten = `Instrumento;Cantidad;Precio;Valorizado\nCEDEAR APPLE INC. (AAPL);20;10.000;200.000\nCEDEAR MICROSOFT CORP. (MSFT);30;20.000;600.000\n`;
    const { sum } = await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026), archivo("tenencia.csv", ten)]);
    expect(sum).toMatch(/La app tendría más que tu broker.*AAPL: la app 60, tu broker 20/);
    expect(sum).not.toMatch(/Completé/);
  });
});

// EFECTIVO: el archivo de movimientos no dice cuánta plata quedó sin invertir; se completa en el cuadro del importador
// (solo, si el archivo lo trae) y se suma al saldo de Mi cartera.
test.describe("Importar: efectivo en la cuenta", () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== "compu", "lógica, no pantalla"); });
  const efVal = async (page, m) => { if (await page.locator("#impPaso3").isHidden()) await page.click("#impNext"); return page.locator(`#impEf [data-imp-ef="${m}"]`).inputValue(); };
  const efTxt = async (page) => { if (await page.locator("#impPaso3").isHidden()) await page.click("#impNext"); return (await page.locator("#impPaso3").textContent()).replace(/\s+/g, " "); };
  const saldoLbl = async (page) => { await page.waitForFunction(() => /efectivo/.test(document.querySelector('#dMia [data-k="saldo"] .lbl')?.textContent || ""), null, { timeout: 15_000 }); return (await page.locator('#dMia [data-k="saldo"]').textContent()).replace(/\s+/g, " "); };

  test("la tenencia trae la fila de pesos: se completa sola, se avisa que la revise y se suma al saldo", async ({ page }) => {
    const ten = `Instrumento;Cantidad;Precio;Valorizado\nCEDEAR APPLE INC. (AAPL);60;10.000;600.000\nCEDEAR MICROSOFT CORP. (MSFT);30;20.000;600.000\nPesos;150.000;1;150.000\nDólares MEP;250;1;250\n`;
    const { sum } = await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026), archivo("tenencia.csv", ten)]);
    expect(sum).not.toMatch(/efectivo/i); // el efectivo se pregunta en el paso siguiente
    const t3 = await efTxt(page);
    expect(t3).toMatch(/¿Cuánto efectivo tenés en el broker\?/);
    expect(t3).toMatch(/Lo tomé de la tenencia del archivo: revisalo/);
    expect(await efVal(page, "ARS")).toBe("150000");
    expect(await efVal(page, "USD")).toBe("250");
    await guardar(page);
    expect(await page.evaluate(() => window.__efectivoLeer())).toEqual({ ARS: 150000, USD: 250 });
    expect(await saldoLbl(page)).toMatch(/acciones \+ efectivo.*Efectivo.*\$ 150\.000 \+ US\$ 250/);
  });

  test("movimientos con columna de saldo: toma el último saldo de cada moneda, aunque el archivo vaya del más nuevo al más viejo", async ({ page }) => {
    const pa = us("AAPL", A1) * CCL[A1] / 20;
    const csv = `Fecha;Operación;Ticker;Cantidad;Precio;Moneda;Saldo\n` + [
      `${g(A2).replace(/-/g, "/")};Depósito;;;;Dólares;1.200,50`,
      `${g(A2).replace(/-/g, "/")};Depósito;;;;Pesos;80.000,00`,
      `${g(A1).replace(/-/g, "/")};Compra;AAPL;40;${ar(pa)};Pesos;5.000,00`,
      `${g(A1).replace(/-/g, "/")};Depósito;;;;Dólares;300,00`,
    ].join("\n") + "\n";
    const { sum } = await subir(page, [archivo("movimientos.csv", csv)]);
    expect(await efTxt(page)).toMatch(/Lo tomé de la columna de saldo del archivo/);
    expect(await efVal(page, "ARS")).toBe("80000");
    expect(await efVal(page, "USD")).toBe("1200.5");
  });

  test("sin saldo en el archivo: el cuadro queda vacío; lo que escribe la persona se guarda y se puede cambiar en Mi cartera", async ({ page }) => {
    const { sum } = await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026)]);
    expect(await efTxt(page)).not.toMatch(/Lo tomé/);
    expect(await efVal(page, "ARS")).toBe("");
    await page.fill('#impEf [data-imp-ef="USD"]', "1000");
    await guardar(page);
    expect(await page.evaluate(() => window.__efectivoLeer())).toEqual({ ARS: 0, USD: 1000 });
    expect(await saldoLbl(page)).toMatch(/acciones \+ efectivo/);
    await page.click('#dMia [data-k="saldo"] [data-ef-edit]');
    await page.fill("#efDlg [data-ef-usd]", "");
    await page.fill("#efDlg [data-ef-ars]", "50000");
    await page.click('#efDlg button[value="ok"]');
    await expect.poll(() => page.evaluate(() => window.__efectivoLeer())).toEqual({ ARS: 50000, USD: 0 });
    expect(await saldoLbl(page)).toMatch(/\$ 50\.000/);
  });
});


// IVV en BYMA tiene un ratio cercano a 700 CEDEAR por acción: antes la app lo tomaba como imposible (tope 650) y no
// cargaba ninguna operación de IVV, así la ganancia y el capital aportado quedaban mal (diciembre 2026, archivo de Balanz).
test("CEDEAR con ratio alto (IVV, ~700 por acción): se carga, no se bloquea", async ({ page }) => {
  test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
  const d1 = "2026-07-01", d2 = "2026-11-02", px = (d) => Math.round((us("IVV", d) * CCL[d]) / 700);
  const csv = `Descripcion;Ticker;Tipo de Instrumento;Concertacion;Cantidad;Precio;Liquidacion;Moneda;Importe\n`
    + `Boleto / 1 / COMPRA / 0 / IVV / $;IVV;Cedears;${d1};1400;${px(d1)};${d1};Pesos;-${1400 * px(d1)}\n`
    + `Boleto / 2 / VENTA / 0 / IVV / $;IVV;Cedears;${d2};-700;${px(d2)};${d2};Pesos;${700 * px(d2)}\n`;
  const { sum } = await subir(page, [archivo("movimientos.csv", csv)]);
  expect(sum).not.toMatch(/No cargué/);
  expect(await guardar(page)).toEqual({ IVV: { abierta: 1, vendida: 1 } });
});

test("el efectivo aparece en Posiciones (pesos y dólares) y el reporte PDF usa el mismo saldo total", async ({ page }) => {
  test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
  await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026)]);
  await page.click("#impNext");
  await page.fill('#impEf [data-imp-ef="ARS"]', "13688.8"); await page.fill('#impEf [data-imp-ef="USD"]', "120");
  await guardar(page);
  await page.click('#dMia [data-st="pos"]').catch(() => {});
  await expect(page.locator("#miaEf")).toContainText("$ 13.688,80");
  await expect(page.locator("#miaEf")).toContainText("US$ 120");
  await expect(page.locator("#miaEf .prow")).toHaveCount(2);
  // las filas de acciones suman lo mismo que "Acciones y CEDEARs" del saldo
  const r = await page.evaluate(() => { const n = (t) => +String(t).replace(/[^\d,\-−]/g, "").replace("−", "-").replace(",", ".");
    const filas = [...document.querySelectorAll("#mAb .prow:not(.ef):not(.bono) .pc-val")].reduce((s, b) => s + n(b.textContent), 0);
    return { filas, saldo: n(document.querySelector('#dMia [data-k="saldo"] .saldo-bonos span b').textContent), total: window.__saldoMia.total };
  });
  expect(Math.abs(r.filas - r.saldo)).toBeLessThan(0.05);
  // reporte en PDF: mismos números que la pantalla, con el efectivo
  const [pop] = await Promise.all([page.waitForEvent("popup"), page.evaluate(() => document.querySelector('#dMia [data-k="pdf"]').click())]);
  await pop.waitForLoadState();
  const txt = (await pop.textContent("body")).replace(/\s+/g, " ");
  expect(txt).toMatch(/Efectivo/);
  expect(txt).toMatch(/\$ 13\.688,80 \+ US\$ 120/);
  expect(txt).toMatch(/Saldo total/);
});

// Un solo CSV que empieza tarde (diciembre 2026, cuenta de Cocos): vende acciones que el archivo nunca compró.
// Lo primero que ve la persona es un aviso claro de que faltan los movimientos de antes.
test("un CSV que empieza tarde avisa, bien visible, que faltan los movimientos anteriores", async ({ page }) => {
  test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
  const { sum } = await subir(page, [archivo("2026.csv", y2026)]); // vende 30 MSFT comprados en 2025
  const aviso = (await page.locator("#impSum .imp-falta").textContent()).replace(/\s+/g, " ");
  expect(aviso).toMatch(/Faltan movimientos anteriores al 16\/03\/2026/);
  expect(aviso).toMatch(/Vendiste MSFT/);
  expect(aviso).toMatch(/menos que en tu broker/);
  await expect(page.locator("#impSum .imp-falta")).toBeVisible();
  // con todos los años juntos, no aparece
  const r2 = await subir(page, [archivo("2025.csv", y2025), archivo("2026.csv", y2026)]);
  await expect(page.locator("#impSum .imp-falta")).toHaveCount(0);
});

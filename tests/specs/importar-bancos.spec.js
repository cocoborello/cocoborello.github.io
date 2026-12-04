// Auditoría de brokers (diciembre 2026): archivos que imitan cómo exportan bancos y brokers que todavía no tenían
// prueba (Galicia, Santander, BBVA, Allaria, IEB, Lemon, Naranja X) y brokers del exterior (Schwab, Interactive Brokers).
// Son inventados (sin datos de nadie); los precios salen de data/, así el costo en US$ tiene que dar el cierre en EE. UU.
// En todos: compra de 40 CEDEAR de AAPL (ratio 20 → 2 acciones) el día D, venta de 20 (1 acción) el día D2, y en la
// mayoría 30 CEDEAR de MSFT (ratio 30 → 1 acción) en dólares MEP, un dividendo y movimientos de dinero que no cuentan.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { abrir, sesion, solapa } = require("./ayuda");

const DATA = path.join(__dirname, "..", "..", "data");
const PR = JSON.parse(fs.readFileSync(path.join(DATA, "precios.json"), "utf8"));
const serie = (f) => Object.fromEntries(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).filter((x) => x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]));
const CCL = serie("ccl.json"), MEP = serie("mep.json");
const us = (t, d) => PR.cierres[t][PR.fechas.indexOf(d)];
const D = "2026-03-16", D2 = "2026-06-03", D3 = "2026-05-18";
const pxA = (us("AAPL", D) * CCL[D]) / 20, pxA2 = (us("AAPL", D2) * CCL[D2]) / 20, pxM = (us("MSFT", D) * CCL[D]) / 30 / MEP[D];
const ar = (x, dec = 2) => x.toFixed(dec).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d),)/g, ".");
const en = (x, dec = 2) => x.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d)\.)/g, ",");
const dma = (d) => d.split("-").reverse().join("/");
const mda = (d) => { const [a, m, di] = d.split("-"); return `${m}/${di}/${a}`; };
const usd = (x) => "$" + en(x);

const conMSFT = { AAPL: { abierta: 1, vendida: 1 }, MSFT: { abierta: 1, vendida: 0 } };
const soloAAPL = { AAPL: { abierta: 1, vendida: 1 } };
const lineas = (L) => L.join("\n") + "\n";

const CASOS = [
  ["Banco Galicia (descripción larga, saldo, ticker con D para dólares)", lineas([
    "Fecha;Descripción;Especie;Cantidad;Precio;Importe;Saldo",
    `${dma(D)};COMPRA CEDEAR APPLE INC;AAPL;40;${ar(pxA)};-${ar(pxA * 40)};1.250.000,00`,
    `${dma(D)};COMPRA CEDEAR MICROSOFT CORP (USD);MSFTD;30;${ar(pxM, 4)};-${ar(pxM * 30)};0,00`,
    `${dma(D3)};DIVIDENDO EN EFECTIVO APPLE INC;AAPL;;;0,52;0,52`,
    `${dma(D2)};VENTA CEDEAR APPLE INC;AAPL;20;${ar(pxA2)};${ar(pxA2 * 20)};980.000,00`,
    `${dma(D2)};TRANSFERENCIA A CUENTA BANCARIA;;;;-500.000,00;480.000,00`,
  ]), conMSFT, 0.52],
  ["Santander (fecha de liquidación, importe bruto y neto, aranceles)", lineas([
    "Fecha Operación;Fecha Liquidación;Tipo de Operación;Instrumento;Cantidad Nominal;Precio;Importe Bruto;Aranceles;Importe Neto;Moneda",
    `${dma(D)};17/03/2026;Compra Cedear;CEDEAR AAPL;40;${ar(pxA)};${ar(pxA * 40)};${ar(pxA * 0.2)};${ar(pxA * 40.2)};Pesos`,
    `${dma(D)};17/03/2026;Compra Cedear;CEDEAR MSFT;30;${ar(pxM, 4)};${ar(pxM * 30)};${ar(pxM * 0.15)};${ar(pxM * 30.15)};Dólar MEP`,
    `${dma(D3)};${dma(D3)};Cobro de Dividendos;CEDEAR AAPL;;;0,52;0,00;0,52;Dólares`,
    `${dma(D2)};04/06/2026;Venta Cedear;CEDEAR AAPL;20;${ar(pxA2)};${ar(pxA2 * 20)};${ar(pxA2 * 0.1)};${ar(pxA2 * 19.9)};Pesos`,
    `${dma(D2)};${dma(D2)};Débito Impuesto Ley 25413;;;;${ar(1234.5)};0,00;-${ar(1234.5)};Pesos`,
  ]), conMSFT, 0.52],
  ["BBVA (Windows-1252, especie con la palabra CEDEAR, ARS/USD)", { latin1: lineas([
    "Fecha;Especie;Operación;Cantidad;Precio;Importe;Moneda",
    `${dma(D)};AAPL CEDEAR;Compra;40;${ar(pxA)};${ar(pxA * 40)};ARS`,
    `${dma(D)};MSFT CEDEAR;Compra;30;${ar(pxM, 4)};${ar(pxM * 30)};USD`,
    `${dma(D2)};AAPL CEDEAR;Venta;20;${ar(pxA2)};${ar(pxA2 * 20)};ARS`,
    `${dma(D2)};;Suscripción FCI BBVA Renta Pesos;1000;1,00;1.000,00;ARS`,
  ]) }, conMSFT],
  ["Allaria (comprobante en vez de tipo, nombre largo con el ticker entre paréntesis)", lineas([
    "Fecha Concertación;Fecha Liquidación;Comprobante;Número;Especie;Cantidad;Precio;Importe;Moneda",
    `${dma(D)};17/03/2026;Boleto Compra;104233;APPLE INC - CEDEAR (AAPL);40;${ar(pxA)};-${ar(pxA * 40)};$`,
    `${dma(D)};17/03/2026;Boleto Compra;104234;MICROSOFT CORP - CEDEAR (MSFT);30;${ar(pxM, 4)};-${ar(pxM * 30)};U$S`,
    `${dma(D3)};${dma(D3)};Dividendo;55821;APPLE INC - CEDEAR (AAPL);;;0,52;U$S`,
    `${dma(D2)};04/06/2026;Boleto Venta;108811;APPLE INC - CEDEAR (AAPL);20;${ar(pxA2)};${ar(pxA2 * 20)};$`,
    `${dma(D2)};${dma(D2)};Recibo de Cobro;9001;;;;250.000,00;$`,
  ]), conMSFT, 0.52],
  ["IEB (coma, números de EE. UU. entre comillas)", lineas([
    "Fecha,Operación,Instrumento,Cantidad,Precio,Monto,Moneda",
    `${dma(D)},Compra,AAPL,40,"${en(pxA)}","-${en(pxA * 40)}",ARS`,
    `${dma(D)},Compra,MSFT,30,"${en(pxM, 4)}","-${en(pxM * 30)}",USD`,
    `${dma(D2)},Venta,AAPL,20,"${en(pxA2)}","${en(pxA2 * 20)}",ARS`,
    `${dma(D2)},Caución Colocadora,,1,"1,000,000.00","-1,000,000.00",ARS`,
  ]), conMSFT],
  ["Lemon (activo con nombre y ticker, fecha con hora)", lineas([
    "Fecha,Tipo,Activo,Cantidad,Precio por unidad,Total,Moneda",
    `${dma(D)} 14:22,Compra,Apple (AAPL),40,"${ar(pxA)}","${ar(pxA * 40)}",ARS`,
    `${dma(D2)} 10:05,Venta,Apple (AAPL),20,"${ar(pxA2)}","${ar(pxA2 * 20)}",ARS`,
    `${dma(D2)} 10:06,Retiro,Pesos,1,"1.000,00","1.000,00",ARS`,
  ]), soloAAPL],
  ["Naranja X (fecha y hora, monto total, sin columna de moneda)", lineas([
    "Fecha y hora;Operación;Instrumento;Cantidad;Precio;Monto total",
    `${dma(D)} 11:32:10;Compra de CEDEAR;AAPL;40;${ar(pxA)};${ar(pxA * 40)}`,
    `${dma(D2)} 15:01:44;Venta de CEDEAR;AAPL;20;${ar(pxA2)};${ar(pxA2 * 20)}`,
  ]), soloAAPL],
  ["Schwab (EE. UU.: acciones de verdad, en dólares, con $ y fechas mes/día)", lineas([
    '"Date","Action","Symbol","Description","Quantity","Price","Fees & Comm","Amount"',
    `"${mda(D2)}","Sell","AAPL","APPLE INC","1","${usd(us("AAPL", D2))}","$0.02","${usd(us("AAPL", D2) - 0.02)}"`,
    `"${mda(D3)}","Qualified Dividend","AAPL","APPLE INC","","","","$0.52"`,
    `"${mda(D)}","Buy","MSFT","MICROSOFT CORP","1","${usd(us("MSFT", D))}","","-${usd(us("MSFT", D))}"`,
    `"${mda(D)}","Buy","AAPL","APPLE INC","2","${usd(us("AAPL", D))}","","-${usd(us("AAPL", D) * 2)}"`,
    `"${mda(D)}","MoneyLink Transfer","","Tfr BANK","","","","$5,000.00"`,
  ]), conMSFT, 0.52],
  ["Interactive Brokers (varias secciones en un mismo CSV)", lineas([
    "Statement,Header,Field Name,Field Value",
    "Statement,Data,BrokerName,Interactive Brokers LLC",
    "Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code",
    `Trades,Data,Order,Stocks,USD,AAPL,"${D}, 10:31:02",2,${us("AAPL", D).toFixed(2)},${us("AAPL", D).toFixed(2)},-${(us("AAPL", D) * 2).toFixed(2)},-1,${(us("AAPL", D) * 2 + 1).toFixed(2)},0,0,O`,
    `Trades,Data,Order,Stocks,USD,MSFT,"${D}, 10:32:40",1,${us("MSFT", D).toFixed(2)},${us("MSFT", D).toFixed(2)},-${us("MSFT", D).toFixed(2)},-1,${(us("MSFT", D) + 1).toFixed(2)},0,0,O`,
    `Trades,Data,Order,Stocks,USD,AAPL,"${D2}, 11:02:00",-1,${us("AAPL", D2).toFixed(2)},${us("AAPL", D2).toFixed(2)},${us("AAPL", D2).toFixed(2)},-1,-${us("AAPL", D).toFixed(2)},10,0,C`,
    "Trades,SubTotal,,Stocks,USD,AAPL,,1,,,,,,,,",
    "Trades,Total,,Stocks,USD,,,,,,,,,,,",
    "Dividends,Header,Currency,Date,Description,Amount",
    `Dividends,Data,USD,${D3},AAPL(US0378331005) Cash Dividend USD 0.26 per Share (Ordinary Dividend),0.52`,
    "Dividends,Data,Total,,,0.52",
  ]), conMSFT, 0.52],
];

test.describe("Importar: bancos y brokers sin prueba propia", () => {
  for (const [nombre, contenido, esperado, div] of CASOS) {
    test(nombre, async ({ page }) => {
      test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
      const errores = await abrir(page); await sesion(page);
      await page.evaluate(() => { window.__divs = {}; window.__auth.putDiv = async (id, o) => { window.__divs[id] = o; }; });
      await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
      const buf = typeof contenido === "string" ? Buffer.from(contenido, "utf8") : Buffer.from(contenido.latin1, "latin1");
      await page.setInputFiles("#impFile", { name: "movimientos.csv", mimeType: "text/csv", buffer: buf });
      await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontré|Falta elegir/.test(document.getElementById("impSum").textContent), null, { timeout: 20_000 });
      const sum = (await page.locator("#impSum").textContent()).replace(/\s+/g, " ");
      expect(await page.locator("#impAdd").isDisabled(), sum).toBe(false);
      expect(sum, "no tiene que avisar importes raros").not.toMatch(/Revisá (esta|estas) compra|No cargué|Precio corregido|dice una moneda/);
      await page.click("#impNext"); await page.click("#impAdd");
      await page.waitForFunction(() => /Guardado/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 });
      const L = await page.evaluate(() => window.__mia.list().map((e) => ({ t: e.t, f: e.f, q: e.q, px: e.px, fv: e.fv, pv: e.pv })));
      const r = {};
      L.forEach((e) => { r[e.t] = r[e.t] || { abierta: 0, vendida: 0 }; r[e.t][e.fv ? "vendida" : "abierta"] += e.q || 0; });
      for (const k in r) { r[k].abierta = +r[k].abierta.toFixed(4); r[k].vendida = +r[k].vendida.toFixed(4); }
      expect(r, sum).toEqual(esperado);
      for (const e of L) {
        const c = us(e.t, e.f);
        expect(Math.abs(e.px / c - 1), `${e.t} costo ${e.px} vs mercado ${c} · ${sum}`).toBeLessThan(0.025);
        if (e.fv) { const v = us(e.t, e.fv); expect(Math.abs(e.pv / v - 1), `${e.t} venta ${e.pv} vs mercado ${v}`).toBeLessThan(0.025); }
      }
      if (div) { const d = await page.evaluate(() => Object.values(window.__divs)); expect(d.map((x) => [x.t, x.f, x.usd]), sum).toEqual([["AAPL", D3, div]]); }
      expect(errores).toEqual([]);
    });
  }
});

// Caso real (Cocos, diciembre 2026): una ON con el nombre de la empresa ("ON PAMPA ENERGIA CL.27 (MGCTO)") se leía
// como acciones de esa empresa y la cartera saltaba de US$ 25.000 a US$ 480.000. A cada archivo argentino se le agrega
// la compra de una ON / bono / fondo escrita de distintas formas, por 7.000 nominales, con el MISMO precio que el CEDEAR
// (el peor caso: el precio solo no la delata) y el importe de la renta fija (cantidad × precio ÷ 100).
// Nada de eso puede entrar a la cartera de acciones: el resultado tiene que ser el mismo que sin esa fila.
const RENTA = ["ON APPLE INC CL.27 01/04/29 USD (APLCO)", "OBLIGACIONES NEGOCIABLES APPLE INC CLASE 5", "Apple Inc ON Clase 27", "APPLE INC 8,5 % VTO. 20/01/36", "BONO APPLE 2030", "AAPL"];
test.describe("Importar: renta fija con nombre de empresa nunca es acciones", () => {
  CASOS.filter(([n, c]) => typeof c === "string" && !/Schwab|Interactive/.test(n)).forEach(([nombre, contenido, esperado], i) => {
    test(nombre, async ({ page }) => {
      test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
      const L0 = contenido.trim().split("\n"), sep = L0[0].includes(";") ? ";" : ",";
      const compra = L0.find((l) => /AAPL/.test(l) && /compra|boleto compra/i.test(l));
      const ins = RENTA[i % RENTA.length];
      const fmt = (x) => (compra.includes(ar(pxA)) ? ar(x) : en(x));
      let on = compra.replace(fmt(pxA * 40), fmt((pxA * 7000) / 100)).replace(fmt(pxA), fmt(pxA));
      on = on.split(sep).map((c) => (/AAPL|APPLE/i.test(c) ? (c.startsWith('"') || sep === "," ? `"${ins}"` : ins) : c.trim() === "40" ? "7000" : c)).join(sep);
      const csv = [...L0, on].join("\n") + "\n";
      await abrir(page); await sesion(page);
      await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
      await page.setInputFiles("#impFile", { name: "movimientos.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
      await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontré|Falta elegir/.test(document.getElementById("impSum").textContent), null, { timeout: 20_000 });
      const sum = (await page.locator("#impSum").textContent()).replace(/\s+/g, " ");
      await page.click("#impNext"); await page.click("#impAdd");
      await page.waitForFunction(() => /Guardado/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 });
      const L = await page.evaluate(() => window.__mia.list().map((e) => ({ t: e.t, q: e.q, fv: e.fv })));
      const r = {};
      L.forEach((e) => { r[e.t] = r[e.t] || { abierta: 0, vendida: 0 }; r[e.t][e.fv ? "vendida" : "abierta"] += e.q || 0; });
      for (const k in r) { r[k].abierta = +r[k].abierta.toFixed(4); r[k].vendida = +r[k].vendida.toFixed(4); }
      expect(r, `${ins} · ${on} · ${sum}`).toEqual(esperado);
    });
  });
});

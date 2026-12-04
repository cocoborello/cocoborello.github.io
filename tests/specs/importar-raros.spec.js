// Casos raros de archivos reales (skill "test-like-a-user" de aitmpl.com): cada archivo trae la MISMA operación
// escrita de otra forma, y la app tiene que leer siempre lo mismo:
//   compra de 40 CEDEAR de AAPL (ratio 20 → 2 acciones) el día D en pesos, y venta de 20 CEDEAR (1 acción) el día D2.
// Cambian la codificación, el separador, las fechas (EE. UU., meses en letras, con hora, número de Excel), los números
// (espacios duros, símbolos, paréntesis), el ticker y cómo se escribe el tipo de operación.
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { abrir, sesion, solapa } = require("./ayuda");

const DATA = path.join(__dirname, "..", "..", "data");
const PR = JSON.parse(fs.readFileSync(path.join(DATA, "precios.json"), "utf8"));
const serie = (f) => Object.fromEntries(JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8")).filter((x) => x.venta > 0).map((x) => [String(x.fecha).slice(0, 10), +x.venta]));
const CCL = serie("ccl.json"), MEP = serie("mep.json");
const us = (d) => PR.cierres.AAPL[PR.fechas.indexOf(d)];
// D: día con número > 12 (para que el orden día/mes se note); D2: día ≤ 12 con mes ≠ día
const D = "2026-03-16", D2 = "2026-06-03";
const pxD = (us(D) * CCL[D]) / 20, pxD2 = (us(D2) * CCL[D2]) / 20;
const ar = (x, dec = 2) => x.toFixed(dec).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d),)/g, ".");
const en = (x, dec = 2) => x.toFixed(dec).replace(/\B(?=(\d{3})+(?!\d)\.)/g, ",");
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MESL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const p = (d) => d.split("-").map(Number); // [a, m, d]
const F = {
  dma: (d) => { const [a, m, di] = p(d); return `${String(di).padStart(2, "0")}/${String(m).padStart(2, "0")}/${a}`; },
  mda: (d) => { const [a, m, di] = p(d); return `${m}/${di}/${a}`; },
  mesCorto: (d) => { const [a, m, di] = p(d); return `${String(di).padStart(2, "0")}-${MES[m - 1]}-${a}`; },
  mesLargo: (d) => { const [a, m, di] = p(d); return `${di} de ${MESL[m - 1]} de ${a}`; },
  ingles: (d) => { const [a, m, di] = p(d); return `${MON[m - 1]} ${di}, ${a}`; },
  inglesD: (d) => { const [a, m, di] = p(d); return `${String(di).padStart(2, "0")}-${MON[m - 1]}-${a}`; },
  iso: (d) => `${d}T10:30:00`,
  excel: (d) => String(Math.round(Date.UTC(...p(d).map((x, i) => (i === 1 ? x - 1 : x))) / 864e5 + 25569)),
};

// cada caso: nombre, texto del archivo (o Buffer), y opcionalmente cómo se codifica
const CASOS = [
  ["base (punto y coma, formato argentino)", `Fecha;Tipo;Ticker;Cantidad;Precio;Moneda\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)};Pesos\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)};Pesos\n`],
  ["Windows-1252 (Excel en castellano) con acentos", { latin1: `Fecha Concertación;Operación;Especie;Cantidad;Cotización;Moneda Liquidación\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)};Pesos\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)};Pesos\n` }],
  ["fechas de EE. UU. (mes/día/año)", `Date,Type,Symbol,Quantity,Price,Currency\n${F.mda(D)},Buy,AAPL,40,"${en(pxD)}",ARS\n${F.mda(D2)},Sell,AAPL,20,"${en(pxD2)}",ARS\n`],
  ["meses abreviados (16-mar-2026)", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.mesCorto(D)};Compra;AAPL;40;${ar(pxD)}\n${F.mesCorto(D2)};Venta;AAPL;20;${ar(pxD2)}\n`],
  ["meses en palabras (16 de marzo de 2026)", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.mesLargo(D)};Compra;AAPL;40;${ar(pxD)}\n${F.mesLargo(D2)};Venta;AAPL;20;${ar(pxD2)}\n`],
  ["meses en inglés (Mar 16, 2026)", `"Date","Type","Symbol","Quantity","Price"\n"${F.ingles(D)}","Buy","AAPL","40","${en(pxD)}"\n"${F.ingles(D2)}","Sell","AAPL","20","${en(pxD2)}"\n`],
  ["meses en inglés (16-Mar-2026)", `Date;Type;Symbol;Quantity;Price\n${F.inglesD(D)};Buy;AAPL;40;${ar(pxD)}\n${F.inglesD(D2)};Sell;AAPL;20;${ar(pxD2)}\n`],
  ["fecha con hora (ISO)", `fecha,tipo,ticker,cantidad,precio\n${F.iso(D)},compra,AAPL,40,${pxD.toFixed(2)}\n${F.iso(D2)},venta,AAPL,20,${pxD2.toFixed(2)}\n`],
  ["fecha como número de Excel", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.excel(D)};Compra;AAPL;40;${ar(pxD)}\n${F.excel(D2)};Venta;AAPL;20;${ar(pxD2)}\n`],
  ["tipo con una letra (C / V) y cantidades positivas", `Fecha;Op;Ticker;Cantidad;Precio\n${F.dma(D)};C;AAPL;40;${ar(pxD)}\n${F.dma(D2)};V;AAPL;20;${ar(pxD2)}\n`],
  ["tipo en inglés (BUY / SELL) en mayúsculas", `Trade Date,Side,Ticker,Qty,Price\n${D},BUY,AAPL,40,${pxD.toFixed(2)}\n${D2},SELL,AAPL,20,${pxD2.toFixed(2)}\n`],
  ["números con $, espacios duros y paréntesis", `Fecha;Tipo;Ticker;Cantidad;Precio;Importe\n${F.dma(D)};Compra;AAPL;40;$ ${ar(pxD)};($ ${ar(pxD * 40)})\n${F.dma(D2)};Venta;AAPL;20;$ ${ar(pxD2)};$ ${ar(pxD2 * 20)}\n`],
  ["cantidades con decimales (40,0000)", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Compra;AAPL;40,0000;${ar(pxD, 4)}\n${F.dma(D2)};Venta;AAPL;20,0000;${ar(pxD2, 4)}\n`],
  ["separador punto y coma con muchas comas en la descripción", `Fecha;Descripción;Ticker;Cantidad;Precio;Moneda\n${F.dma(D)};Boleto, COMPRA, CEDEAR APPLE, INC., ORD., N.Y., USA, 40, a, $, ${ar(pxD)};AAPL;40;${ar(pxD)};Pesos\n${F.dma(D2)};Boleto, VENTA, CEDEAR APPLE, INC., ORD., N.Y., USA, 20, a, $, ${ar(pxD2)};AAPL;20;${ar(pxD2)};Pesos\n`],
  ["separador barra vertical", `Fecha|Tipo|Ticker|Cantidad|Precio\n${F.dma(D)}|Compra|AAPL|40|${ar(pxD)}\n${F.dma(D2)}|Venta|AAPL|20|${ar(pxD2)}\n`],
  ["ticker en minúsculas, con mercado (BCBA:aapl) y con .BA", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Compra;bcba:aapl;40;${ar(pxD)}\n${F.dma(D2)};Venta;AAPL.BA;20;${ar(pxD2)}\n`],
  ["encabezado debajo de 8 renglones de títulos y pie de página", `Banco de Prueba S.A.\nResumen de operaciones\nCuenta 0000\n\nDesde ${F.dma("2026-01-01")} hasta ${F.dma("2026-11-30")}\n\n\nDetalle\nFecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)}\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)}\n\nTotal operaciones: 2\nEste documento no es válido como factura.\n`],
  ["encabezado repetido en el medio (salto de página)", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)}\nFecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)}\n`],
  ["miles con punto en la cantidad (1.000 CEDEAR)", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Compra;AAPL;1.000;${ar(pxD)}\n${F.dma(D2)};Venta;AAPL;500;${ar(pxD2)}\n`, { abierta: 25, vendida: 25 }],
  ["formato inglés con miles (1,000 y 20,533.59)", `Date,Type,Ticker,Quantity,Price\n${D},Buy,AAPL,"1,000","${en(pxD)}"\n${D2},Sell,AAPL,500,"${en(pxD2)}"\n`, { abierta: 25, vendida: 25 }],
  ["Débito / Crédito en columnas separadas, sin precio", `Fecha;Concepto;Especie;Cantidad;Débito;Crédito\n${F.dma(D)};Compra CEDEAR;AAPL;40;${ar(pxD * 40)};\n${F.dma(D2)};Venta CEDEAR;AAPL;-20;;${ar(pxD2 * 20)}\n`],
  ["renglones en blanco con separadores sueltos y espacios", `Fecha ; Tipo ; Ticker ; Cantidad ; Precio \n;;;;\n ${F.dma(D)} ; Compra ; AAPL ; 40 ; ${ar(pxD)} \n;;;;\n ${F.dma(D2)} ; Venta ; AAPL ; 20 ; ${ar(pxD2)} \n`],
  ["abreviaturas Cpra / Vta con cantidades positivas", `Fecha;Tipo;Ticker;Cantidad;Precio\n${F.dma(D)};Cpra;AAPL;40;${ar(pxD)}\n${F.dma(D2)};Vta;AAPL;20;${ar(pxD2)}\n`],
  ["descripción con letras sueltas que son tickers (C, T, V) en un bono que no se sigue", `Fecha;Tipo;Especie;Cantidad;Precio\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)}\n${F.dma("2026-04-15")};Compra;BONO XX CL C V T 2030;1000;100\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)}\n`],
  ["fin de línea de Mac viejo (solo \\r)", `Fecha;Tipo;Ticker;Cantidad;Precio\r${F.dma(D)};Compra;AAPL;40;${ar(pxD)}\r${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)}\r`],
];

// Excel: celdas de fecha y de número de verdad, títulos arriba, y una hoja de "Resumen" más larga antes de la de movimientos
const X = require("../../vendor/xlsx.full.min.js");
const libro = (hojas) => { const wb = X.utils.book_new(); hojas.forEach(([n, aoa]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa, { cellDates: true }), n)); return Buffer.from(X.write(wb, { type: "array", bookType: "xlsx" })); };
const fecha = (d) => new Date(d + "T00:00:00Z");
// Cocos Capital: la app web baja "Actividad" con columnas propias. Casos que daban montos exagerados:
// moneda mal rotulada (precio en pesos con "Dólares"), precio que en realidad es el total, y "AR$"
CASOS.push(
  ["Cocos: monto bruto, comisión, monto neto y AR$", `Fecha Concertación,Fecha Liquidación,Tipo de Operación,Instrumento,Cantidad,Precio,Monto Bruto,Comisión,Monto Neto,Moneda\n${F.iso(D)},${F.iso(D)},Compra,AAPL - Apple Inc. CEDEAR,40,"${en(pxD)}","${en(pxD * 40)}",${en(pxD * 0.2)},"${en(pxD * 40.2)}",AR$\n${F.iso(D2)},${F.iso(D2)},Venta,AAPL - Apple Inc. CEDEAR,-20,"${en(pxD2)}","${en(pxD2 * 20)}",${en(pxD2 * 0.1)},"${en(pxD2 * 19.9)}",AR$\n`],
  ["precio en pesos con la moneda rotulada en dólares", `Fecha;Tipo;Ticker;Cantidad;Precio;Moneda\n${F.dma(D)};Compra;AAPL;40;${ar(pxD)};Dólares\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2)};Dólares\n`],
  ["la columna precio trae el total de la operación", `Fecha;Tipo;Ticker;Cantidad;Precio;Importe\n${F.dma(D)};Compra;AAPL;40;${ar(pxD * 40)};${ar(pxD * 40)}\n${F.dma(D2)};Venta;AAPL;20;${ar(pxD2 * 20)};${ar(pxD2 * 20)}\n`],
);
CASOS.push(
  ["Excel con fechas y números de verdad, y títulos arriba", { xlsx: libro([["Movimientos", [["Movimientos de cuenta"], ["Comitente 0000"], [], ["Fecha", "Tipo", "Ticker", "Cantidad", "Precio", "Moneda"], [fecha(D), "Compra", "AAPL", 40, pxD, "Pesos"], [fecha(D2), "Venta", "AAPL", -20, pxD2, "Pesos"]]]]) }],
  ["Excel con una hoja de resumen más larga antes", { xlsx: libro([["Resumen", Array.from({ length: 40 }, (_, i) => [`Concepto ${i + 1}`, i * 1000])], ["Operaciones", [["Fecha", "Operación", "Especie", "Cantidad", "Precio"], [fecha(D), "Compra", "AAPL", 40, pxD], [fecha(D2), "Venta", "AAPL", 20, pxD2]]]]) }],
  ["Excel con fechas como texto de EE. UU.", { xlsx: libro([["Sheet1", [["Date", "Type", "Symbol", "Quantity", "Price"], [F.mda(D), "Buy", "AAPL", 40, pxD], [F.mda(D2), "Sell", "AAPL", 20, pxD2]]]]) }],
);

test.describe("Importar: archivos con formatos raros", () => {
  for (const [nombre, contenido, esperado] of CASOS) {
    test(nombre, async ({ page }) => {
      test.skip(test.info().project.name !== "compu", "lógica, no pantalla");
      const errores = await abrir(page); await sesion(page);
      await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
      const buf = typeof contenido === "string" ? Buffer.from(contenido, "utf8") : contenido.xlsx ? contenido.xlsx : Buffer.from(contenido.latin1, "latin1");
      await page.setInputFiles("#impFile", contenido.xlsx ? { name: "raro.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: buf } : { name: "raro.csv", mimeType: "text/csv", buffer: buf });
      await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontré|Falta elegir/.test(document.getElementById("impSum").textContent), null, { timeout: 20_000 });
      const sum = (await page.locator("#impSum").textContent()).replace(/\s+/g, " ");
      expect(await page.locator("#impAdd").isDisabled(), sum).toBe(false);
      await page.click("#impAdd");
      await page.waitForFunction(() => /Guardado/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 });
      const L = await page.evaluate(() => window.__mia.list().map((e) => ({ t: e.t, f: e.f, q: e.q, px: e.px, fv: e.fv, pv: e.pv })));
      const ab = L.filter((e) => e.t === "AAPL" && e.fv == null), ve = L.filter((e) => e.t === "AAPL" && e.fv);
      const q = (A) => +A.reduce((s, e) => s + (e.q || 0), 0).toFixed(6);
      const exp = esperado || { abierta: 1, vendida: 1 };
      expect({ abierta: q(ab), vendida: q(ve) }, sum).toEqual(exp);
      expect(L.every((e) => e.t === "AAPL"), JSON.stringify(L)).toBe(true);
      expect(ab[0].f, "fecha de compra").toBe(D);
      expect(ve[0].fv, "fecha de venta").toBe(D2);
      expect(Math.abs(ab[0].px / us(D) - 1), `costo ${ab[0].px} vs mercado ${us(D)}`).toBeLessThan(0.02);
      expect(Math.abs(ve[0].pv / us(D2) - 1), `venta ${ve[0].pv} vs mercado ${us(D2)}`).toBeLessThan(0.02);
      expect(errores).toEqual([]);
    });
  }
});

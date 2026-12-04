// Importar movimientos de distintos brokers argentinos (Balanz, Cocos, IOL, Bull Market, PPI) y casos raros.
// Los archivos de tests/fixtures/brokers/ son inventados (personas y cuentas de prueba) e imitan las exportaciones
// reales; los precios salen de data/precios.json, data/ccl.json y data/mep.json, así el costo en US$ de cada
// compra en pesos da el cierre en EE. UU. de ese día (más ~0,6 % de comisiones cuando el archivo trae el importe).
// Las pruebas "Corregido" eran fallas reales del importador que encontró el revisor de pruebas: ahora tienen que pasar.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, resumen, solapa, FIXT } = require("./ayuda");

const B = (f) => "brokers/" + f;

// abre la app con sesión simulada, guarda los dividendos en memoria y junta los errores de la consola
async function preparar(page) {
  const consola = [];
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_|gstatic\.com|binance|WebSocket connection/.test(m.text())) consola.push(m.text()); });
  const errores = await abrir(page); await sesion(page);
  await page.evaluate(() => { window.__divs = {}; window.__auth.putDiv = async (id, o) => { window.__divs[id] = o; }; });
  return () => errores.concat(consola);
}
const posiciones = (page) => page.evaluate(() => window.__mia.list().map((e) => ({ t: e.t, f: e.f, q: e.q, px: e.px, fv: e.fv, pv: e.pv })));
const divs = (page) => page.evaluate(() => Object.values(window.__divs));
const resumenImp = (page) => page.locator("#impSum").textContent();
// costo en US$ de todo lo comprado de un activo (abierto + vendido)
const costo = (L, t) => L.filter((e) => e.t === t).reduce((s, e) => s + e.q * e.px, 0);
const cerca = (real, esperado, tol = 0.025) => expect(Math.abs(real / esperado - 1), `${real} contra ${esperado}`).toBeLessThan(tol);

test.describe("Importar: formatos de brokers", () => {
  test("Balanz Movimientos CSV (; coma decimal, BOM, títulos, FCI, caución, bono, MEP, dividendo, total)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("balanz-movimientos.csv"));
    const r = await resumen(page), L = await posiciones(page);
    expect(Object.keys(r).sort()).toEqual(["AAPL", "KO", "MSFT", "NVDA"]);
    expect(r.AAPL).toEqual({ abierta: 2, vendida: 1 }); // 60 CEDEAR 20:1, vendió 20
    expect(r.MSFT).toEqual({ abierta: 1, vendida: 0 });
    expect(r.NVDA).toEqual({ abierta: 2, vendida: 0 });
    expect(r.KO).toEqual({ abierta: 5, vendida: 0 }); // KOD en dólares MEP
    cerca(costo(L, "AAPL"), 806.59); cerca(costo(L, "MSFT"), 404.25); cerca(costo(L, "NVDA"), 376.12); cerca(costo(L, "KO"), 404.66);
    const d = await divs(page);
    expect(d).toEqual([{ t: "AAPL", f: "2026-05-18", usd: 0.52 }]); // la retención negativa no cuenta
    expect(errs()).toEqual([]);
  });

  test("Balanz Movimientos Excel (.xlsx con fechas de Excel y números) da lo mismo que el CSV", async ({ page }) => {
    let errs = await preparar(page);
    await importar(page, B("balanz-movimientos.csv"));
    const csv = await resumen(page), Lc = await posiciones(page);
    expect(errs()).toEqual([]);
    errs = await preparar(page);
    await importar(page, B("balanz-movimientos.xlsx"));
    expect(await resumen(page)).toEqual(csv);
    const Lx = await posiciones(page);
    for (const t of Object.keys(csv)) cerca(costo(Lx, t), costo(Lc, t), 0.001);
    expect(await divs(page)).toEqual([{ t: "AAPL", f: "2026-05-18", usd: 0.52 }]);
    expect(errs()).toEqual([]);
  });

  test("Balanz Boletos CSV (coma, números entre comillas, acciones locales, boleto partido, dólar MEP)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("balanz-boletos.csv"));
    const r = await resumen(page), L = await posiciones(page);
    expect(Object.keys(r).sort()).toEqual(["AAPL", "GGAL", "MELI", "YPF"]); // ALUA no tiene ADR: queda afuera
    expect(r.GGAL).toEqual({ abierta: 7, vendida: 3 }); // 100 acciones locales = 10 ADR, vendió 30 = 3 ADR
    expect(r.YPF).toEqual({ abierta: 20, vendida: 0 }); // YPFD 1:1
    expect(r.MELI).toEqual({ abierta: 2, vendida: 0 }); // dos boletos de 120 el mismo día, 120:1
    expect(r.AAPL).toEqual({ abierta: 2, vendida: 0 }); // AAPLD
    cerca(costo(L, "AAPL"), 626.78);
    expect(errs()).toEqual([]);
  });

  test("Cocos Capital CSV (coma, punto decimal, fecha ISO con hora, ARS/USD, FCI y caución)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("cocos-movimientos.csv"));
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["AMZN", "GOOGL", "TSLA"]);
    expect(r.TSLA).toEqual({ abierta: 2, vendida: 1 });
    expect(r.GOOGL).toEqual({ abierta: 2, vendida: 0 });
    expect(r.AMZN).toEqual({ abierta: 2, vendida: 0 });
    expect(errs()).toEqual([]);
  });

  test("IOL Operaciones (; Windows-1252 con acentos, fecha d/m/aa hh:mm, AR$)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("iol-operaciones.csv"));
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["KO", "META"]);
    expect(r.KO).toEqual({ abierta: 5, vendida: 5 });
    expect(r.META).toEqual({ abierta: 2, vendida: 0 });
    expect(errs()).toEqual([]);
  });

  test("IOL Movimientos con tabulador (.txt, BOM, dividendo y retención)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("iol-movimientos-tab.txt"));
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["MSFT", "PG"]);
    expect(r.MSFT).toEqual({ abierta: 2, vendida: 0 });
    expect(r.PG).toEqual({ abierta: 2, vendida: 0 });
    expect(await divs(page)).toEqual([{ t: "MSFT", f: "2026-06-12", usd: 1.66 }]);
    expect(errs()).toEqual([]);
  });

  test("Bull Market cuenta corriente (; venta con cantidad negativa, PAMP local, líneas vacías, ; al final)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("bullmarket-cuenta-corriente.csv"));
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["KO", "PAM"]);
    expect(r.KO).toEqual({ abierta: 6, vendida: 2 });
    expect(r.PAM).toEqual({ abierta: 10, vendida: 0 }); // 250 PAMP = 10 ADR
    const d = await divs(page);
    expect(d.map((x) => x.t)).toEqual(["KO"]); // dividendo en pesos, pasado a US$ con el MEP
    expect(d[0].usd).toBeGreaterThan(10);
    expect(errs()).toEqual([]);
  });

  test("PPI (coma, miles con coma entre comillas, aaaa-mm-dd, venta negativa, rescate de FCI, total)", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("ppi-movimientos.csv"));
    const r = await resumen(page);
    expect(Object.keys(r).sort()).toEqual(["AVGO", "NVDA"]);
    expect(r.NVDA).toEqual({ abierta: 2, vendida: 1 });
    expect(r.AVGO).toEqual({ abierta: 2, vendida: 0 });
    expect(errs()).toEqual([]);
  });

  test("fechas variadas (d/m/aa, con hora, ISO, con puntos) y sinónimos CPRA / Suscripción / Vta / VTA", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("fechas-sinonimos.csv"));
    const r = await resumen(page), L = await posiciones(page);
    expect(Object.keys(r).sort()).toEqual(["AAPL", "MSFT", "NVDA"]);
    expect(r.AAPL).toEqual({ abierta: 0.5, vendida: 0.5 });
    expect(r.MSFT).toEqual({ abierta: 1, vendida: 0 });
    expect(r.NVDA).toEqual({ abierta: 1, vendida: 0 });
    expect(L.find((e) => e.t === "AAPL").f).toBe("2026-01-05");
    expect(L.find((e) => e.t === "MSFT").f).toBe("2026-02-12");
    expect(L.find((e) => e.t === "NVDA").f).toBe("2026-04-02");
    expect(errs()).toEqual([]);
  });
});

test.describe("Importar: varios archivos, repeticiones e historia incompleta", () => {
  test("ventas parciales en dos archivos que se pisan dan lo mismo que todo junto", async ({ page }) => {
    await preparar(page);
    await importar(page, B("parcial-junto.csv"));
    const todo = await resumen(page);
    expect(todo.MSFT).toEqual({ abierta: 1, vendida: 2 }); // 60 + 30 CEDEAR 30:1, vendió 45 + 15
    await preparar(page);
    await importar(page, B("parcial-a.csv"));
    await importar(page, B("parcial-b.csv"));
    expect(await resumen(page)).toEqual(todo);
  });

  test("vender más de lo comprado (historia incompleta) cierra solo lo que hay y avisa", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("venta-sin-compra.csv"));
    expect(await resumen(page)).toEqual({ KO: { abierta: 0, vendida: 2 } });
    expect(await resumenImp(page)).toMatch(/1 venta\(s\) no tienen su compra/);
    expect(errs()).toEqual([]);
  });

  for (const f of ["balanz-movimientos.xlsx", "balanz-boletos.csv", "bullmarket-cuenta-corriente.csv"]) {
    test(`importar dos veces ${f} no duplica posiciones ni dividendos`, async ({ page }) => {
      await preparar(page);
      await importar(page, B(f));
      const a = await resumen(page), n = (await posiciones(page)).length, d = (await divs(page)).length;
      await importar(page, B(f));
      expect(await resumen(page)).toEqual(a);
      expect((await posiciones(page)).length).toBe(n);
      expect((await divs(page)).length).toBe(d);
    });
  }

  test("Reemplazar con Boletos deja solo lo del archivo", async ({ page }) => {
    await preparar(page);
    await importar(page, B("balanz-movimientos.csv"));
    await importar(page, B("balanz-boletos.csv"), "reemplazar");
    expect(Object.keys(await resumen(page)).sort()).toEqual(["AAPL", "GGAL", "MELI", "YPF"]);
    expect((await resumen(page)).AAPL).toEqual({ abierta: 2, vendida: 0 });
  });
});

// Igual que importar() de ayuda.js, pero si el importador no encuentra nada no espera 20 s: devuelve el resumen que mostró.
async function importarOVacio(page, archivo) {
  await solapa(page, "mia");
  await page.click('#dMia [data-st="more"]').catch(() => {});
  await page.setInputFiles("#impFile", FIXT(archivo));
  await page.waitForFunction(() => !document.getElementById("impAdd").disabled || /No encontr/.test(document.getElementById("impSum").textContent || ""), null, { timeout: 20_000 });
  const txt = await resumenImp(page);
  if (await page.locator("#impAdd").isEnabled()) {
    await page.click("#impAdd");
    await page.waitForFunction(() => /Guardado|guardad/i.test(document.getElementById("impDone").textContent || ""), null, { timeout: 15_000 }).catch(() => {});
  }
  return txt;
}

test.describe("Importar: fallas encontradas y corregidas", () => {
  // Corregido (antes fallaba): en un archivo que también tiene operaciones en pesos, lo pagado en dólar cable (AAPLC, moneda "Dólar Cable")
  // se multiplica por MEP/CCL como si fueran dólares MEP (importar.js:335): el costo sale ~3 % más bajo.
  test("cable-c: CEDEAR en dólar cable (AAPLC) cuesta lo que pagaste en cable", async ({ page }) => {
    await preparar(page);
    await importar(page, B("cable-c.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 5, vendida: 0 }, KO: { abierta: 2, vendida: 0 } });
    cerca(costo(await posiciones(page), "AAPL"), 1491.05, 0.01); // 100 AAPLC a US$ 14,91 = US$ 1.491
  });

  // Corregido (antes fallaba): la misma compra en dólares MEP (AAPLD) cuesta distinto según el archivo tenga o no filas en pesos:
  // el MEP y el CCL solo se bajan si hay operaciones en pesos (importar.js:294-296) y sin ellos la línea 335
  // toma los dólares MEP como si fueran dólares de afuera.
  test("solo-dolares-mep: la compra en dólares MEP cuesta lo mismo sola que junto a compras en pesos", async ({ page }) => {
    await preparar(page);
    await importar(page, B("dolares-mep-y-pesos.csv"));
    const mixto = costo(await posiciones(page), "AAPL");
    cerca(mixto, 626.78, 0.01);
    await preparar(page);
    await importar(page, B("solo-dolares-mep.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 2, vendida: 0 } });
    cerca(costo(await posiciones(page), "AAPL"), mixto, 0.01);
  });

  // Corregido (antes fallaba): IOL "Operaciones" trae lo pedido (Cantidad) y lo operado (Cantidad Operada) y el Estado; el importador
  // toma la cantidad pedida aunque la orden se haya ejecutado a medias (importar.js:91 y 264, no mira "Estado").
  test("iol-operaciones-canceladas: órdenes a medias cuentan solo lo operado", async ({ page }) => {
    await preparar(page);
    await importar(page, B("iol-operaciones-canceladas.csv"));
    expect(await resumen(page)).toEqual({ KO: { abierta: 10, vendida: 0 }, MSFT: { abierta: 1, vendida: 0 } });
    // y el costo es el de lo operado (no el monto de lo pedido): cerca del precio de MSFT ese día
    const m = (await posiciones(page)).find((e) => e.t === "MSFT"), us = await page.evaluate(() => window.__mia.series().MSFT.find((x) => x[0] >= "2026-10-07")[1]);
    cerca(m.px, us, 0.03);
  });

  // Corregido (antes fallaba): con punto decimal y precios de 3 o 4 decimales (16.6137), numStyle no cuenta ningún número "us"
  // y por empate elige "ar" (importar.js:118-119): 16.6137 se lee 166137 y la cantidad se va a 104.166 acciones.
  test("decimales-4: punto decimal con 4 decimales (16.6137) no se lee como miles", async ({ page }) => {
    await preparar(page);
    await importar(page, B("decimales-4.csv"));
    expect(await resumen(page)).toEqual({ KO: { abierta: 10, vendida: 0 } });
    cerca(costo(await posiciones(page), "KO"), 804.5);
  });

  // Corregido (antes fallaba): el ratio del CEDEAR se calcula una sola vez por activo (mediana, importar.js:309-322); si el CEDEAR
  // cambió de ratio en el período (10:1 -> 20:1), las compras viejas se pasan con el ratio nuevo.
  test("ratio-cambio: el CEDEAR cambia de ratio (10 -> 20) en el período", async ({ page }) => {
    await preparar(page);
    await importar(page, B("ratio-cambio.csv"));
    // 100 a 10:1 = 10 acciones, 40 a 20:1 = 2, vende 120 a 20:1 = 6 -> quedan 6 abiertas y 6 vendidas
    expect(await resumen(page)).toEqual({ XOM: { abierta: 6, vendida: 6 } });
  });

  // Corregido (antes fallaba): Bull Market llama "Operado" a la fecha de la operación y "Liquida" a la de liquidación; "Operado"
  // no coincide con ningún patrón de fecha (importar.js:88) y se usa la de liquidación.
  test("bullmarket: la fecha de compra es la de Operado, no la de Liquida", async ({ page }) => {
    await preparar(page);
    await importar(page, B("bullmarket-cuenta-corriente.csv"));
    const L = await posiciones(page);
    expect(L.find((e) => e.t === "PAM").f).toBe("2026-04-02");
    expect(L.find((e) => e.t === "KO" && e.fv).fv).toBe("2026-09-01");
  });

  // Corregido (antes fallaba): pickTicker toma la primera palabra que no está en SKIPWORDS (importar.js:144-160): "CEDEAR APPLE INC"
  // queda "APPLE" (y se pide a GitHub como ticker nuevo) y el sufijo de "MSFT.BA" no se limpia.
  test("ticker-descripcion: especie escrita como descripción (CEDEAR APPLE INC) o con sufijo (MSFT.BA)", async ({ page }) => {
    await preparar(page);
    await importarOVacio(page, B("ticker-descripcion.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 1, vendida: 0 }, MSFT: { abierta: 1, vendida: 0 } });
  });

  // Corregido (antes fallaba): "Div. KO" se parte por espacios pero no por el punto: el token "DIV." no está en SKIPWORDS
  // y el dividendo queda anotado al ticker "DIV." (importar.js:147-149 y 244).
  test("dividendo-abreviado: 'Div. KO' sin ticker se anota a KO", async ({ page }) => {
    await preparar(page);
    await importar(page, B("dividendo-abreviado.csv"));
    expect((await divs(page)).map((d) => d.t)).toEqual(["KO"]);
  });

  // Corregido (antes fallaba): el lado de la operación sale solo de palabras (importar.js:256); con un tipo genérico y la venta como
  // cantidad negativa no se toma nada, y la cantidad se usa siempre con Math.abs (línea 264).
  test("signo-cantidad: sin la palabra compra/venta, la cantidad negativa es una venta", async ({ page }) => {
    await preparar(page);
    await importarOVacio(page, B("signo-cantidad.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 1, vendida: 1 } });
  });

  // Dos cuentas con el mismo activo y día en la misma cartera: no se pueden distinguir de una reimportación,
  // así que "Agregar" no duplica y avisa que conviene una cartera por broker.
  test("dos-brokers: avisa que conviene una cartera por broker y reimportar no duplica", async ({ page }) => {
    await preparar(page);
    await importar(page, B("dos-brokers-balanz.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 1, vendida: 0 } });
    const txt = await importarOVacio(page, B("dos-brokers-iol.csv"));
    expect(txt).toContain("dos brokers distintos");
    await importar(page, B("dos-brokers-iol.csv"));
    expect(await resumen(page)).toEqual({ AAPL: { abierta: 2, vendida: 0 } });
  });
});

test.describe("Importar: acciones argentinas y bonos", () => {
  // data912 simulado: METR (BYMA, en pesos), el CEDEAR de ZJMA (en pesos) y el precio de ZJMA en EE. UU.
  const rutas = async (page) => {
    await page.route(/raw\.githubusercontent\.com\/.*\/datos\/universo\.json/, (r) => r.fulfill({ json: { t: [] } }));
    const serie = (px) => { const L = []; for (let d = new Date("2026-09-01"); d <= new Date("2026-12-01"); d.setDate(d.getDate() + 1)) if (d.getDay() % 6) L.push({ date: d.toISOString().slice(0, 10), o: px, h: px, l: px, c: px, v: 1 }); return L; };
    // (en Playwright gana la última regla: la genérica va primero)
    await page.route(/data912\.com\/historical\//, (r) => r.fulfill({ json: { Error: "no tengo ese ticker" }, headers: { "access-control-allow-origin": "*" } }));
    await page.route(/data912\.com\/historical\/bonds\/TX26$/, (r) => r.fulfill({ json: [{ date: "2026-11-03", c: 760 }, { date: "2026-11-04", c: 766.7 }], headers: { "access-control-allow-origin": "*" } }));
    const vivo = (L) => (r) => r.fulfill({ json: L, headers: { "access-control-allow-origin": "*" } });
    await page.route(/data912\.com\/live\/arg_bonds/, vivo([{ symbol: "TX28", c: 1429.5, pct_change: 0.1 }, { symbol: "AL30", c: 81920 }, { symbol: "AL30D", c: 49.61 }]));
    await page.route(/data912\.com\/live\/arg_notes/, vivo([{ symbol: "S29E7", c: 107.42, pct_change: 0 }]));
    await page.route(/data912\.com\/live\/arg_corp/, vivo([]));
    await page.route(/data912\.com\/historical\/stocks\/METR$/, (r) => r.fulfill({ json: serie(2000), headers: { "access-control-allow-origin": "*" } }));
    await page.route(/data912\.com\/historical\/cedears\/ZJMA$/, (r) => r.fulfill({ json: serie(9000), headers: { "access-control-allow-origin": "*" } }));
    await page.route(/data912\.com\/live\/usa_stocks/, (r) => r.fulfill({ json: [{ symbol: "ZJMA", c: (9000 / 1752.6) * 2 }], headers: { "access-control-allow-origin": "*" } }));
  };
  test("METR y ZJMA se buscan al instante; bonos en dólares y en pesos van a Tus bonos; TX26 vencido se explica", async ({ page }) => {
    const consola = [];
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR_|gstatic\.com|binance|WebSocket connection/.test(m.text())) consola.push(m.text()); });
    const errores = await abrir(page, { rutas }); await sesion(page);
    await importar(page, B("acciones-locales-y-bonos.csv"));
    const L = await posiciones(page);
    const metr = L.filter((e) => e.t === "METR.BA");
    expect(metr.length).toBe(1);
    expect(metr[0].q).toBe(300);
    cerca(metr[0].px, 2000 / 1617.3, 0.03); // 2.000 pesos al CCL del 15/10
    const jmia = L.filter((e) => e.t === "ZJMA");
    expect(jmia.length).toBe(1);
    expect(jmia[0].q).toBe(5); // 10 CEDEAR con ratio 2 = 5 acciones
    cerca(jmia[0].px, (9000 / 1670) * 2, 0.03);
    const sum = await resumenImp(page);
    expect(sum).toMatch(/Tus bonos y ON/);
    expect(sum).toMatch(/TX26 \(cotizó por última vez el 04\/11\/2026\)/);
    expect(sum).not.toMatch(/no encontré su precio/);
    const bonos = await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]"));
    const B2 = Object.fromEntries(bonos.map((b) => [b.t, b]));
    expect(Object.keys(B2).sort()).toEqual(["AL30D", "GD30D", "MGCTD", "S29E7", "TX28"]);
    expect(B2.TX28).toMatchObject({ vn: 5000, pc: 1400, g: 1, mon: "ARS" }); // bono CER en pesos, a precio de mercado
    expect(B2.S29E7).toMatchObject({ vn: 100000, pc: 105.5, g: 1, mon: "ARS" }); // letra
    expect(B2.AL30D.vn).toBe(600);
    cerca(B2.AL30D.pc, 75000 / 1539.7, 0.02); // pesos cada 100 nominales al MEP del día
    cerca(B2.GD30D.pc, 50.1, 0.001);
    cerca(B2.MGCTD.pc, (1500 * 100) / 1539.7, 0.02); // venía "por 1 nominal": se lleva a 100
    // y aparecen en Mi cartera
    await page.evaluate(() => window.__show("mia"));
    await page.click('#dMia [data-st="pos"]').catch(() => {});
    await expect(page.locator("#miaBonos")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#miaBonos .prow.bono")).toHaveCount(5);
    await expect(page.locator("#miaBonos")).toContainText("Letra en pesos");
    await expect(page.locator("#miaBonos")).toContainText("$ 71.475"); // 5.000 nominales de TX28 a $ 1.429,50
    expect(errores.concat(consola)).toEqual([]);
  });
});

test.describe("Activos que ya vendiste no quedan abiertos", () => {
  test("reimportar con Agregar reemplaza lo importado antes con otra fecha (liquidación) o mal calculado", async ({ page }) => {
    const errs = await preparar(page);
    // importación vieja: las mismas compras de AAPL, MSFT y NVDA pero con la fecha de liquidación (un día después),
    // otra cantidad (ratio viejo) y la venta de AAPL anotada otro día: antes quedaban compras abiertas que nadie cerraba
    await page.evaluate(() => window.__setMia([
      { id: "AAPL-2026-01-06-1x9k2a", data: { t: "AAPL", f: "2026-01-06", q: 3.2, px: 250 } },
      { id: "MSFT-2026-02-13-3kd81z", data: { t: "MSFT", f: "2026-02-13", q: 1.1, px: 400 } },
      { id: "NVDA-2026-02-13-q0w2e4", data: { t: "NVDA", f: "2026-02-13", q: 2, px: 180, fv: "2026-03-24", pv: 170 } },
      { id: "SPY-2025-06-01-mj5x2k3a", data: { t: "SPY", f: "2025-06-01", q: 1, px: 590 } }, // cargada a mano: se conserva
    ]));
    await importar(page, B("balanz-movimientos.csv"));
    const r = await resumen(page);
    expect(r.AAPL).toEqual({ abierta: 2, vendida: 1 }); // solo lo del archivo
    expect(r.MSFT).toEqual({ abierta: 1, vendida: 0 });
    expect(r.NVDA).toEqual({ abierta: 2, vendida: 0 }); // la venta vieja (que el archivo no trae) no queda
    expect(r.SPY).toEqual({ abierta: 1, vendida: 0 });
    expect(errs()).toEqual([]);
  });

  test("una transferencia de títulos a otro broker cierra la posición", async ({ page }) => {
    const errs = await preparar(page);
    await importar(page, B("balanz-transferencia.csv"));
    const r = await resumen(page);
    expect(r.MSFT).toEqual({ abierta: 0, vendida: 1 }); // 30 CEDEAR = 1 acción, transferida el 10/10
    expect(r.AAPL).toEqual({ abierta: 2, vendida: 1 });
    expect(errs()).toEqual([]);
  });
});

test.describe("La cartera no se duplica ni se triplica", () => {
  test("los ingresos y egresos de títulos que acompañan a cada boleto no cuentan como otra compra o venta", async ({ page }) => {
    let errs = await preparar(page);
    await importar(page, B("balanz-movimientos.csv"));
    const solo = await resumen(page);
    errs = await preparar(page);
    await importar(page, B("balanz-movimientos-con-titulos.csv"));
    expect(await resumen(page)).toEqual(solo);
    expect(errs()).toEqual([]);
  });

  test("volver a subir un archivo viejo no borra las ventas posteriores", async ({ page }) => {
    await preparar(page);
    await importar(page, B("parcial-junto.csv"));
    const junto = await resumen(page);
    await importar(page, B("parcial-a.csv")); // solo hasta abril: no tiene que tocar las ventas de junio y septiembre
    expect(await resumen(page)).toEqual(junto);
    await importar(page, B("parcial-b.csv"));
    expect(await resumen(page)).toEqual(junto);
  });
});

test("VIST: 181 CEDEAR (3 por acción) son 60,33 acciones de EE. UU., no 181", async ({ page }) => {
  const errs = await preparar(page);
  await importar(page, B("vist-cedear.csv"));
  const L = await posiciones(page);
  const v = L.filter((e) => e.t === "VIST");
  expect(v.length).toBe(1);
  expect(v[0].q).toBeCloseTo(181 / 3, 3);
  cerca(v[0].px, 46.87, 0.02); // el costo por acción queda cerca del precio en EE. UU. de ese día
  expect(errs()).toEqual([]);
});

test("si un activo quedó guardado con el ratio mal (VIST 1:1), Mi cartera lo avisa y lo corrige con un toque", async ({ page }) => {
  await preparar(page);
  await page.evaluate(() => window.__setMia([
    { id: "VIST-2024-07-11-abc123", data: { t: "VIST", f: "2024-07-11", q: 181, px: 15.49 } },
    { id: "AAPL-2026-01-05-def456", data: { t: "AAPL", f: "2026-01-05", q: 2, px: 260 } },
  ]));
  await solapa(page, "mia");
  await expect(page.locator("#mRat")).toBeVisible();
  await expect(page.locator("#mRat")).toContainText("VIST");
  await expect(page.locator("#mRat")).not.toContainText("AAPL");
  await page.click("#mRatGo");
  const v = (await posiciones(page)).find((e) => e.t === "VIST");
  expect(v.q).toBeCloseTo(181 / 3, 4);
  expect(v.px).toBeCloseTo(15.49 * 3, 2);
  await expect(page.locator("#mRat")).toBeHidden();
});

test("DICP (bono CER): suma lo comprado y lo recibido por canje, sin contar dos veces el ingreso de títulos del boleto", async ({ page }) => {
  const ok = (json) => (r) => r.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
  const errores = await abrir(page, { rutas: async (p) => {
    await p.route(/data912\.com\/live\/arg_bonds/, ok([{ symbol: "DICP", c: 48645, pct_change: -0.2 }]));
    await p.route(/data912\.com\/live\/arg_(notes|corp)/, ok([]));
  } });
  await sesion(page);
  await importar(page, B("dicp-canje.csv"));
  await expect(page.locator("#impSum")).toContainText("DICP");
  const bonos = await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]"));
  const d = bonos.find((b) => b.t === "DICP");
  expect(d).toMatchObject({ vn: 6000, g: 1, mon: "ARS" }); // 5.000 del canje + 1.000 comprados (el ingreso de títulos es el mismo boleto)
  // y aparece en Mi cartera
  await page.click('#dMia [data-st="pos"]').catch(() => {});
  await expect(page.locator("#miaBonos")).toContainText("DICP", { timeout: 15_000 });
  await expect(page.locator("#miaBonos")).toContainText("Bono CER");
  expect(errores).toEqual([]);
});

test("en Argentina → Mi renta se puede agregar a mano un bono en pesos (DICP) y aparece en Mi cartera", async ({ page }) => {
  const ok = (json) => (r) => r.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
  const errores = await abrir(page, { ls: { "ag.sub": "mia" }, rutas: async (p) => {
    await p.route(/data912\.com\/live\/arg_bonds/, ok([{ symbol: "DICP", c: 48645, pct_change: -0.2 }]));
    await p.route(/data912\.com\/live\/arg_(notes|corp)/, ok([]));
  } });
  await sesion(page);
  await solapa(page, "arg");
  await page.click("#agMisPes > summary");
  await page.fill("#agPesT", "dicp"); await page.fill("#agPesV", "2.500");
  await page.click("#agPesGo");
  await expect(page.locator("#agPesMsg")).toContainText("Listo");
  await expect(page.locator("#agMisM")).toContainText("DICP");
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]").find((b) => b.t === "DICP"));
  expect(d).toMatchObject({ vn: 2500, g: 1, mon: "ARS" });
  // un código que no cotiza avisa
  await page.fill("#agPesT", "XXXX9"); await page.fill("#agPesV", "10"); await page.click("#agPesGo");
  await expect(page.locator("#agPesMsg")).toContainText("No encontré");
  expect(errores).toEqual([]);
});

test("bonos que vendiste no quedan en tu cartera y los bonos van dentro de Posiciones abiertas con el total", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  // un bono viejo guardado de una importación anterior: el archivo dice que se vendió entero
  await page.evaluate(() => localStorage.setItem("cc.bonos.prueba", JSON.stringify([{ t: "GD30D", vn: 500, pc: 50.1, imp: 1 }, { t: "GD35D", vn: 100, imp: 1 }, { t: "AE38D", vn: 200 }])));
  await importar(page, B("bonos-vendidos.csv"), "reemplazar");
  const bonos = await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.prueba") || "[]").map((b) => b.t).sort());
  expect(bonos).toEqual(["AE38D", "AL30D"]); // GD30D vendido; GD35D importado antes y no está en el archivo (Reemplazar); AE38D cargado a mano
  await page.click('#dMia [data-st="pos"]').catch(() => {});
  await expect(page.locator("#mAb #miaBonos .prow.bono")).toHaveCount(2, { timeout: 15_000 });
  await expect(page.locator('#dMia [data-k="nab"]')).toHaveText("1 acción · 2 bonos"); // AAPL del archivo + los 2 bonos
  await page.click('#dMia [data-st="res"]').catch(() => {});
  await expect(page.locator(".saldo-bonos")).toContainText("Total con todo");
  await expect(page.locator(".saldo-bonos .comp-l")).toContainText("Renta fija");
  // el número grande es el total con bonos (como el broker) y "Hoy" / "Ganancia" dicen que son de las acciones
  const sal = page.locator('#dMia [data-k="saldo"]');
  await expect(sal.locator(".lbl").first()).toContainText("acciones + bonos");
  await expect(sal.locator(".saldo-d")).toContainText("Hoy de acciones");
  const tot = await sal.locator(".saldo-bonos span").nth(2).locator("b").textContent();
  await expect(sal.locator(".saldo-v")).toHaveText(tot);
  // y en Inicio, "Tu cartera" también suma los bonos
  await solapa(page, "inicio");
  await expect(page.locator(".ini-plata .ini-saldo")).toHaveText(tot, { timeout: 15_000 });
  expect(errores).toEqual([]);
});

test("los bonos se guardan en la cuenta: se suben los del teléfono la primera vez y llegan a otro dispositivo", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await page.evaluate(() => {
    window.__nubeB = {};
    window.__auth.putBono = async (id, o) => { window.__nubeB[id] = o; };
    window.__auth.delBono = async (id) => { delete window.__nubeB[id]; };
    localStorage.setItem("cc.bonos.prueba", JSON.stringify([{ t: "AL30D", vn: 600, pc: 48.71 }, { t: "DICP", vn: 6000, g: 1, mon: "ARS" }]));
    window.__setBonos([]); // la cuenta todavía no tiene bonos: se suben los del teléfono
  });
  await expect.poll(() => page.evaluate(() => Object.keys(window.__nubeB).sort())).toEqual(["AL30D", "DICP"]);
  expect(await page.evaluate(() => window.__nubeB.DICP)).toEqual({ t: "DICP", vn: 6000, g: 1, mon: "ARS" });
  // otro dispositivo cambió algo: llega desde la cuenta y reemplaza lo local
  await page.evaluate(() => window.__setBonos([{ t: "GD30D", vn: 500 }]));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("cc.bonos.prueba")))).toEqual([{ t: "GD30D", vn: 500 }]);
  // y borrar uno lo borra en la cuenta
  await page.evaluate(() => { window.__nubeB = { GD30D: { t: "GD30D", vn: 500 } }; window.__bonosGuardar([]); });
  await expect.poll(() => page.evaluate(() => Object.keys(window.__nubeB))).toEqual([]);
  expect(errores).toEqual([]);
});

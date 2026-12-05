// Gráficos: líneas de tendencia editables, medias a medida, perfil de volumen y calculadora.
const { test, expect } = require("@playwright/test");
const { abrir, solapa } = require("./ayuda");

test.beforeEach(async ({ page }, info) => { test.skip(info.project.name !== "compu", "se prueba con mouse en la compu"); });

async function abrirGrafico(page, ls = {}) {
  const errores = await abrir(page, { ls: { "graf.t": "SPY", "graf.rango": "6M", "graf.iman": "0", ...ls } });
  await solapa(page, "graf"); await page.click('#gSub [data-gs="tec"]');
  await page.waitForSelector(".gcapa", { timeout: 20_000 });
  return errores;
}
const caja = async (page) => { await page.$eval("#gchartBox", (e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(200); return page.locator("#tvChart").boundingBox(); };
const dibujos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("graf.dib.SPY") || "[]"));

test("la línea de tendencia se estira, se ajusta y se mueve", async ({ page }) => {
  const errores = await abrirGrafico(page);
  await page.click("#gDT");
  const b = await caja(page);
  const a = { x: b.x + b.width * 0.25, y: b.y + b.height * 0.45 }, z = { x: b.x + b.width * 0.55, y: b.y + b.height * 0.25 };
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 5 });
  await expect(page.locator(".gcapa > g:nth-of-type(4) line")).toHaveCount(1); // vista previa mientras se estira
  await page.mouse.move(z.x, z.y, { steps: 5 }); await page.mouse.up();
  let d = await dibujos(page);
  expect(d).toHaveLength(1); expect(d[0].k).toBe("t");
  await expect(page.locator(".gcapa-bar")).toBeVisible();
  // mover la punta b
  const sv = await page.locator(".gcapa").boundingBox();
  const hb = await page.$$eval(".gcapa-hh", (c) => c.map((x) => ({ x: +x.getAttribute("cx"), y: +x.getAttribute("cy"), k: x.dataset.k })));
  const B = hb.find((h) => h.k === "b");
  await page.mouse.move(sv.x + B.x, sv.y + B.y); await page.mouse.down(); await page.mouse.move(sv.x + B.x + 80, sv.y + B.y + 60, { steps: 6 }); await page.mouse.up();
  const d2 = await dibujos(page);
  expect(d2[0].a).toEqual(d[0].a); expect(d2[0].b).not.toEqual(d[0].b);
  // mover la línea entera
  const ln = (await page.$$eval(".gcapa-hit", (l) => l.map((x) => [+x.getAttribute("x1"), +x.getAttribute("y1"), +x.getAttribute("x2"), +x.getAttribute("y2")])))[0];
  const mx = sv.x + (ln[0] + ln[2]) / 2, my = sv.y + (ln[1] + ln[3]) / 2;
  await page.mouse.move(mx, my); await page.mouse.down(); await page.mouse.move(mx - 60, my + 40, { steps: 6 }); await page.mouse.up();
  const d3 = await dibujos(page);
  expect(d3[0].a).not.toEqual(d2[0].a); expect(d3[0].b).not.toEqual(d2[0].b);
  // extender y color
  await page.click('.gcapa-bar [data-a="x"]'); await page.click('.gcapa-bar [data-c="#f5b942"]');
  const d4 = await dibujos(page);
  expect(d4[0].x).toBe(true); expect(d4[0].c).toBe("#f5b942");
  expect(errores).toEqual([]);
});

test("Fibonacci: se estira con los valores escritos, se ajusta y tiene objetivos", async ({ page }) => {
  const errores = await abrirGrafico(page);
  await page.click("#gDF");
  await caja(page);
  const b = await page.locator(".gcapa").boundingBox(); // panel de precios (sin MACD ni RSI)
  const a = { x: b.x + b.width * 0.2, y: b.y + b.height * 0.75 }, z = { x: b.x + b.width * 0.6, y: b.y + b.height * 0.25 };
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 5 });
  await expect(page.locator(".gcapa > g:nth-of-type(4) .gcapa-ft")).toHaveCount(7); // niveles visibles mientras se estira
  await page.mouse.move(z.x, z.y, { steps: 5 }); await page.mouse.up();
  let d = await dibujos(page);
  expect(d).toHaveLength(1); expect(d[0].k).toBe("f"); expect(d[0].x).toBe(true);
  await expect(page.locator(".gcapa-ft", { hasText: /^61,8%/ })).toHaveCount(1);
  await expect(page.locator("#gDrawMsg")).toContainText("precio de hoy");
  // la punta b se ajusta
  const sv = await page.locator(".gcapa").boundingBox();
  const B = (await page.$$eval(".gcapa-hh", (c) => c.map((x) => ({ x: +x.getAttribute("cx"), y: +x.getAttribute("cy"), k: x.dataset.k })))).find((h) => h.k === "b");
  await page.mouse.move(sv.x + B.x, sv.y + B.y); await page.mouse.down(); await page.mouse.move(sv.x + B.x + 40, sv.y + B.y + 50, { steps: 6 }); await page.mouse.up();
  const d2 = await dibujos(page);
  expect(d2[0].a).toEqual(d[0].a); expect(d2[0].b).not.toEqual(d[0].b);
  // objetivos e invertir
  await page.click('.gcapa-bar [data-a="e"]');
  await expect(page.locator(".gcapa-ft")).toHaveCount(9);
  await page.click('.gcapa-bar [data-a="inv"]');
  const d3 = await dibujos(page);
  expect(d3[0].e).toBe(true); expect(d3[0].a).toEqual(d2[0].b);
  await page.click('.gcapa-bar [data-a="del"]');
  expect(await dibujos(page)).toHaveLength(0);
  expect(errores).toEqual([]);
});

test("Auto Fibonacci muestra cada nivel con su precio", async ({ page }) => {
  await abrirGrafico(page, { "graf.fib": "1" });
  await expect(page.locator(".gcapa-ft", { hasText: /^61,8%/ })).toHaveCount(1);
  await expect(page.locator(".gcapa-ft", { hasText: "161,8%" })).toHaveCount(1);
});

test("las otras herramientas de dibujo siguen andando", async ({ page }) => {
  await abrirGrafico(page);
  for (const id of ["#gDH", "#gDR", "#gDV"]) {
    await page.click(id); const b = await caja(page); await page.waitForTimeout(300);
    await page.mouse.click(b.x + b.width * 0.4, b.y + b.height * 0.3); await page.waitForTimeout(1200);
  }
  expect((await dibujos(page)).map((x) => x.k)).toEqual(["h", "r", "v"]);
  await page.click("#gDU"); await page.waitForTimeout(800);
  expect((await dibujos(page)).map((x) => x.k)).toEqual(["h", "r"]);
});

test("tocar un dibujo lo elige y se borra con el tachito o con Suprimir", async ({ page }) => {
  await abrirGrafico(page);
  const b = await caja(page), x = b.x + b.width * 0.4, y = b.y + b.height * 0.3;
  for (const id of ["#gDH", "#gDH"]) { await page.click(id); await page.waitForTimeout(300); await page.mouse.click(x, id && (await dibujos(page)).length ? y + 60 : y); await page.waitForTimeout(1000); }
  expect(await dibujos(page)).toHaveLength(2);
  // tocar la primera: aparece el tachito
  await page.mouse.click(x + 30, y); await expect(page.locator("#gSelBar")).toBeVisible();
  await page.click('#gSelBar [data-sel="del"]'); await page.waitForTimeout(800);
  expect(await dibujos(page)).toHaveLength(1);
  // la otra, con la tecla Suprimir
  await page.mouse.click(x + 30, y + 60); await expect(page.locator("#gSelBar")).toBeVisible();
  await page.keyboard.press("Delete"); await page.waitForTimeout(800);
  expect(await dibujos(page)).toHaveLength(0);
  await expect(page.locator("#gSelBar")).toBeHidden();
});

test("medias móviles a medida y perfil de volumen", async ({ page }) => {
  await abrirGrafico(page, { "graf.ind": '["vp"]' });
  await page.click("#gIndBtn");
  await page.click('[data-ma-add="ema"]');
  const ins = page.locator(".ma-n input"); await ins.last().fill("34"); await ins.last().dispatchEvent("change");
  await page.click("#gIndOk");
  await expect(page.locator("#gIndC")).toContainText("EMA 34");
  await expect(page.locator(".gcapa-t").first()).toContainText(/POC|VAH|VAL/);
  expect(await page.$$eval(".gcapa > g:nth-of-type(2) rect", (r) => r.length)).toBeGreaterThan(10);
});

test("calculadora de posición", async ({ page }) => {
  await abrirGrafico(page);
  await page.fill("#cCap", "10000"); await page.fill("#cRie", "1"); await page.fill("#cEnt", "100"); await page.fill("#cStp", "95");
  await page.dispatchEvent("#cStp", "input");
  const t = (await page.textContent("#cOut")).replace(/\s+/g, " ");
  expect(t).toContain("200,00"); // 100 US$ de riesgo / 5 US$ por acción = 20 acciones de SPY
  expect(t).toContain("−US$ 100,00");
  expect(t).toContain("2,0 a 1");
  await page.fill("#cStp", "120"); await page.dispatchEvent("#cStp", "input");
  await expect(page.locator("#cOut")).toContainText("debajo del precio de entrada");
});

test("por defecto: MACD y Ultimate RSI; cada indicador se configura con su engranaje", async ({ page }) => {
  const errores = await abrir(page, { ls: { "graf.t": "SPY", "graf.rango": "6M" } });
  await solapa(page, "graf"); await page.click('#gSub [data-gs="tec"]'); await page.waitForSelector(".gcapa", { timeout: 20_000 });
  await expect(page.locator("#gIndC")).toContainText("MACD");
  await expect(page.locator("#gIndC")).toContainText("Ultimate RSI");
  await expect(page.locator("#gIndC")).toContainText("Perfil de volumen");
  await expect(page.locator("#gIndC")).toContainText("EMA 200");
  // el perfil de volumen ya viene: quitarle el POC desde su configuración
  await expect(page.locator(".gcapa-t").first()).toContainText("POC");
  await page.click('.ichip-g[data-icg="vp"]');
  await page.uncheck("#cfg-poc");
  await expect(page.locator(".gcapa-t", { hasText: "POC" })).toHaveCount(0);
  await page.click("#gCfg .btn.primary");
  // Ultimate RSI: tocar el nombre abre su configuración; Restablecer vuelve a los valores originales
  await page.click('.ichip-n[data-icg="ursi"]');
  await page.fill("#cfg-p", "21"); await page.dispatchEvent("#cfg-p", "input");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("graf.cfg")).ursi.p)).toBe(21);
  await page.click("#cfgReset");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("graf.cfg")).ursi)).toBeUndefined();
  expect(errores).toEqual([]);
});

test("indicadores de la comunidad, favoritos, buscador y dibujo plegable", async ({ page }) => {
  const errores = await abrirGrafico(page, { "graf.ind": JSON.stringify(["smc", "sqz"]) });
  await expect(page.locator(".gcapa-z").first()).toBeVisible(); // Smart Money: BOS/CHoCH, order blocks, FVG
  await expect(page.locator("#gLeg")).toContainText("Squeeze");
  // buscador y estrella de favorito
  await page.click("#gIndBtn"); await page.fill("#gIndQ", "regresión");
  await expect(page.locator("#gIndList .ind-r:visible")).toHaveCount(1);
  await page.locator('#gIndList .ind-r:visible [data-fav="lr"]').click();
  await page.click("#gIndOk");
  const chip = page.locator('#gFavBar [data-fq="lr"]');
  await expect(chip).toBeVisible();
  await chip.click(); // se prende desde la barra rápida
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#gLeg")).toBeVisible();
  // la barra de dibujo se pliega y se despliega
  await page.click("#gDrawTg"); await expect(page.locator("#gDrawIn")).toBeHidden();
  await page.click("#gDrawTg"); await expect(page.locator("#gDT")).toBeVisible();
  expect(errores).toEqual([]);
});

test("lista de seguimiento: Mi cartera con precio promedio y ganancia; tocar una fila cambia el gráfico", async ({ page }) => {
  await page.route("**/*", (r) => (/^http:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  await page.goto("/index.html?demo"); await page.evaluate(() => localStorage.setItem("cc.splashOff", "1")); await page.reload();
  await page.evaluate(() => window.__show("graf"));
  const wl = page.locator("#gChips .wl");
  await expect(wl.locator('[data-wl="mia"]')).toHaveAttribute("aria-selected", "true");
  await expect(wl.locator(".wl-h")).toContainText("Tu promedio");
  await expect(wl.locator(".wl-r")).toHaveCount(12); // las 12 posiciones de la demo
  await wl.locator('.wl-r[data-gt="MSFT"]').click();
  await expect(page.locator('#gChips .wl-r[data-gt="MSFT"]')).toHaveClass(/\bon\b/);
  await page.click('#gChips [data-wl="mer"]');
  await expect(page.locator("#gChips .wl-r")).toHaveCount(13);
});

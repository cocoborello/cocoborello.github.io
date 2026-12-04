// Inicio: portada para quien no tiene cuenta, mercado de hoy, lista de seguimiento, buscador y animación de apertura.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

test("la app abre en Inicio con la portada y el mercado de hoy", async ({ page }) => {
  const errores = await abrir(page);
  await expect(page.locator("#p-inicio")).toBeVisible();
  await expect(page.locator(".portada h1")).toContainText("CEDEARs");
  await expect(page.locator("#iniLive")).toContainText("El mercado en vivo");
  await expect(page.locator("#pmIdx .pm-i")).toHaveCount(5); // S&P 500, Nasdaq, Dow, VIX y Bitcoin
  await expect(page.locator("#pmIdx [data-pk=\"BTC-USD\"] .pm-n")).toHaveText("Bitcoin");
  await expect(page.locator("#mk-bolsa")).toContainText("Dólar MEP");
  // Bitcoin una sola vez (arriba); en la fila de los dólares va el riesgo país
  await expect(page.locator("#mk-btc")).toHaveCount(0);
  await expect(page.locator("#mk-rp")).toContainText("Riesgo país");
  await expect(page.locator("#mk-rp .mk-v")).toContainText("pb");
  await page.click('.portada .port-f [data-ir="graf"]');
  await expect(page.locator("#p-graf")).toBeVisible();
  expect(errores).toEqual([]);
});

test("pulso del mercado: índices, termómetro, sectores y los que más se mueven del S&P 500", async ({ page }, info) => {
  // la lista del S&P 500 (simulada: 450 empresas inventadas Z..)
  const SP = []; for (let i = 0; i < 450; i++) SP.push("Z" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + (Math.floor(i / 26) % 26)));
  const errores = await abrir(page, { rutas: async (p) => { await p.route(/datos\/universo\.json/, (r) => r.fulfill({ json: { t: [], p: [], sp500: SP, nombres: { ZAA: "Zeta Uno" } } })); } });
  await page.evaluate((SP) => {
    const p = { "^GSPC": 7401.2, "^IXIC": 25100, "^DJI": 47000, "^VIX": 16.2, XLK: 300, XLF: 52, XLE: 90, XLV: 150, NVDA: 160, AAPL: 280, MSFT: 500, TSLA: 400, AMZN: 230, META: 700, GOOGL: 300, JMIA: 12 }, a = { JMIA: 10 };
    Object.keys(p).forEach((k, i) => { if (!a[k]) a[k] = p[k] / (1 + ((i % 5) - 2) / 100); });
    SP.forEach((k, i) => { p[k] = 10; a[k] = 10 / (1 + ((i % 41) - 20) / 400); });
    window.__vivo = { ts: new Date().toISOString(), fecha: new Date().toISOString().slice(0, 10), abierto: true, p, a };
    document.dispatchEvent(new CustomEvent("vivo"));
  }, SP);
  await expect(page.locator('#pmIdx [data-pk="^GSPC"] .pm-v')).toContainText("7.401");
  await expect(page.locator("#pmTermo")).toContainText("suben");
  await expect(page.locator("#pmSect .pm-sb")).toHaveCount(4);
  await expect(page.locator("#pmMov .pm-mb").first()).toBeVisible();
  await expect(page.locator("#pmMov h3")).toContainText("del S&P 500");
  await expect(page.locator("#pmMov")).not.toContainText("JMIA"); // JMIA sube 20 % pero no es del S&P 500
  await expect(page.locator("#pmMov .pm-mb")).toHaveCount(10);
  if (process.env.FOTO) await page.locator("#iniLive").screenshot({ path: `/tmp/claude-0/-home-user/e55268d2-b8be-5b13-a744-544cd024f1c5/scratchpad/pulso-${info.project.name}.png` });
  expect(errores).toEqual([]);
});

test("con Wall Street cerrado se ven los últimos valores de índices y sectores, y el recuadro de la Cartera Nasper", async ({ page }) => {
  const json = (o) => (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  const errores = await abrir(page, { rutas: async (p) => {
    // antes de la apertura: data912 sin índices y el motor con el último cierre (p con su cierre anterior en a)
    await p.route("https://data912.com/live/usa_stocks", json([{ symbol: "AAPL", c: 280, pct_change: 1 }]));
    await p.route("https://raw.githubusercontent.com/**/datos/vivo.json*", json({ ts: new Date().toISOString(), fecha: "2026-12-01", abierto: false,
      p: { "^GSPC": 7405.35, "^IXIC": 25200, "^DJI": 47100, "^VIX": 16.1, XLK: 300, XLF: 52, XLE: 90 }, a: { "^GSPC": 7350, "^IXIC": 25000, "^DJI": 47000, "^VIX": 16.5, XLK: 297, XLF: 52.5, XLE: 89 } }));
  } });
  await expect(page.locator('#pmIdx [data-pk="^GSPC"] .pm-v')).toContainText("7.405", { timeout: 15_000 });
  await expect(page.locator('#pmIdx [data-pk="^GSPC"] .pm-c')).toContainText("+0,75%");
  await expect(page.locator("#pmSect .pm-sb")).toHaveCount(3);
  await expect(page.locator(".cr")).toContainText("Cartera Nasper");
  await expect(page.locator(".cr")).toContainText("S&P 500");
  expect(errores).toEqual([]);
});

test("con sesión y cartera: Inicio no muestra la cartera ni el saldo del usuario (eso está en Mi cartera), sí la Cartera Nasper", async ({ page }) => {
  await abrir(page); await sesion(page);
  await page.evaluate(() => { window.__setMia([{ id: "a", data: { t: "NVDA", f: "2025-06-02", px: 120, q: 3 } }, { id: "b", data: { t: "MELI", f: "2025-06-02", px: 1900, q: 1 } }]); window.__show("inicio"); });
  await expect(page.locator(".ini-acc")).toBeVisible();
  await expect(page.locator(".portada")).toHaveCount(0);
  await expect(page.locator(".ini-saldo, .ini-plata, .ini-div")).toHaveCount(0);
  await expect(page.locator("#ini")).not.toContainText(/Tus activos hoy|Tus dividendos|Tu cartera/);
  await expect(page.locator(".cr")).toContainText("Cartera Nasper");
  await page.click('[data-acc="importar"]');
  await expect(page.locator("#impSec")).toBeVisible();
});

test("IBIT en Mi cartera muestra cuánto bitcoin equivale", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await page.evaluate(() => { window.__setMia([{ id: "i", data: { t: "IBIT", f: "2026-06-02", px: 40, q: 30 } }]); window.__show("mia"); });
  const eq = page.locator("#dMia .btc-eq").first();
  await expect(eq).toContainText("BTC");
  const btc = parseFloat((await eq.locator("b").textContent()).replace(/\./g, "").replace(",", "."));
  expect(btc).toBeGreaterThan(30 * 0.00052); expect(btc).toBeLessThan(30 * 0.00062); // 30 acciones ≈ 0,017 BTC
  expect(errores).toEqual([]);
});

test("lista de seguimiento: agregar y quitar", async ({ page }) => {
  await abrir(page);
  await page.fill("#segIn", "aapl"); await page.click("#segAdd button");
  await expect(page.locator('[data-unfav="AAPL"]')).toHaveCount(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("graf.favs")))).toContain("AAPL");
  await page.click('[data-unfav="AAPL"]');
  await expect(page.locator('[data-unfav="AAPL"]')).toHaveCount(0);
});

test("buscador global: ticker y funciones", async ({ page }) => {
  await abrir(page);
  await page.click("#buscaBtn");
  await page.fill("#buscaIn", "meli");
  await expect(page.locator("#buscaR")).toContainText("MELI");
  await page.keyboard.press("Enter");
  await expect(page.locator("#p-graf")).toBeVisible();
  // sin cuenta, "importar" lleva a entrar; con sesión, directo al importador
  await page.click("#buscaBtn"); await page.fill("#buscaIn", "importar"); await page.keyboard.press("Enter");
  await expect(page.locator("#p-mia")).toBeVisible();
  await sesion(page);
  await page.click("#buscaBtn"); await page.fill("#buscaIn", "importar"); await page.keyboard.press("Enter");
  await expect(page.locator("#impSec")).toBeVisible();
});

test("la barra de abajo navega en el celular", async ({ page }, info) => {
  test.skip(info.project.name !== "celular", "solo en el celular");
  await abrir(page);
  for (const k of ["mia", "graf", "arg", "news", "inicio"]) { await solapa(page, k); await expect(page.locator("#p-" + k)).toBeVisible(); await expect(page.locator(`.bnav [data-bnav="${k}"]`)).toHaveAttribute("aria-current", "page"); }
});

test.describe("animación de apertura", () => {
  test.use({ reducedMotion: "no-preference" });
  test("aparece al abrir, espera el toque (pisa y vibra), sin tocar entra sola y la app vibra al tocar", async ({ page }) => {
    await page.route("**/*", (r) => (/^http:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
    await page.addInitScript(() => { navigator.vibrate = (p) => { (window.__vibs = window.__vibs || []).push(p); return true; }; });
    await page.goto("/index.html");
    await expect(page.locator("#splash")).toBeVisible();
    await expect(page.locator(".sp-n")).toHaveCount(1);
    await expect(page.locator(".sp-toca")).toBeVisible({ timeout: 8000 }); // al final pide el toque
    await page.locator("#splash").click();
    await expect(page.locator("#splash")).toBeHidden({ timeout: 1500 }); // al tocar: pisa, vibra y entra
    expect(await page.evaluate(() => (window.__vibs || []).length)).toBeGreaterThan(0);
    await page.reload(); // recargar (deslizar hacia abajo, F5) no repite la animación
    await page.waitForFunction(() => window.__mia);
    await expect(page.locator("#splash")).toHaveCount(0);
    await page.goto("/index.html"); // volver a abrir la app sí
    await expect(page.locator("#splash")).toBeVisible();
    await expect(page.locator("#splash")).toBeHidden({ timeout: 15000 }); // sin tocar, entra sola a los ~12 s
    const antes = await page.evaluate(() => (window.__vibs || []).length);
    await page.locator('#t-graf, .bnav [data-bnav="graf"]').locator("visible=true").first().click();
    expect(await page.evaluate(() => (window.__vibs || []).length)).toBeGreaterThan(antes); // respuesta física al tocar la barra
  });
});

test("solapa Argentina: dólares, panel líder, bonos y gráficos", async ({ page }) => {
  const errores = await abrir(page);
  await solapa(page, "arg");
  await expect(page.locator("#ag-dolares")).toContainText("Oficial");
  await expect(page.locator("#agGRp svg")).toBeVisible();
  await page.click('[data-ags="usd"]');
  await page.click('[data-bt="Bonares"]');
  await expect(page.locator("#ag-bonos")).toContainText("AL30D");
  await expect(page.locator("#agCurva svg")).toBeVisible();
  await page.click('[data-ags="acc"]');
  await expect(page.locator("#agHm .mc-t").first()).toBeVisible();
  await page.locator("#agHm .mc-t").first().click();
  await expect(page.locator("#agDet svg")).toBeVisible();
  expect(errores).toEqual([]);
});

test("recorrido guiado: aparece la primera vez que entrás con tu cuenta", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { window.__auth = { uid: "nuevo", put: async () => {}, del: async () => {}, putDiv: async () => {}, delDiv: async () => {}, saveSub: async () => {} }; window.__setMia([]); window.__show("inicio"); });
  const t = page.locator("dialog.tour");
  await expect(t).toBeVisible();
  await t.locator('[data-t="sig"]').click(); await t.locator('[data-t="sig"]').click();
  await t.locator('[data-t="fin"]').first().click();
  await expect(page.locator("dialog.tour")).toHaveCount(0);
  await page.evaluate(() => window.__show("inicio"));
  await page.waitForTimeout(900);
  await expect(page.locator("dialog.tour")).toHaveCount(0); // no vuelve a aparecer
});

test("Argentina se actualiza en vivo (dólares, acciones, bonos y riesgo país)", async ({ page }) => {
  const errores = await abrir(page);
  const json = (o) => (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(o) });
  await page.route("https://dolarapi.com/**", json([{ casa: "blue", compra: 1700, venta: 1725, fechaActualizacion: "2026-11-30T18:00:00.000Z" }]));
  await page.route("https://data912.com/live/arg_stocks", json([{ symbol: "GGAL", c: 9999, pct_change: 7.5, v: 1000 }]));
  await page.route("https://data912.com/live/arg_bonds", json([{ symbol: "AL30D", c: 55.5, pct_change: 1.2, v: 10 }]));
  await page.route("https://api.argentinadatos.com/**", json({ valor: 900, fecha: "2026-11-30" }));
  await solapa(page, "arg");
  await expect(page.locator(".ag-vivo")).toContainText("en vivo");
  await expect(page.locator("#ag-dolares")).toContainText("1.725");
  await expect(page.locator("#p-arg .mk", { hasText: "Riesgo país" })).toContainText("900");
  await page.click('[data-ags="acc"]');
  await expect(page.locator("#agHm .mc-t", { hasText: "GGAL" })).toContainText("+7,5%");
  await page.click('[data-ags="usd"]');
  await page.click('[data-bt="Bonares"]');
  await expect(page.locator("#ag-bonos")).toContainText("55,50");
  expect(errores).toEqual([]);
});

test("la app siempre abre en Inicio, aunque la última vez hayas estado en otra solapa", async ({ page }) => {
  await abrir(page);
  await solapa(page, "graf");
  await page.reload();
  await expect(page.locator("#p-inicio")).toBeVisible();
  await expect(page.locator("#p-graf")).toBeHidden();
  // un acceso directo del ícono (./#mia) sí abre directo en esa solapa
  await page.goto("/index.html#mia"); await page.reload(); // abrir la app desde el acceso directo (carga nueva)
  await expect(page.locator("#p-mia")).toBeVisible();
});

test("deslizar hacia abajo arriba de todo actualiza precios y datos sin recargar la página", async ({ page }) => {
  test.skip(test.info().project.name !== "celular", "gesto táctil");
  await abrir(page);
  await page.waitForFunction(() => window.__actualizar && window.__datos && window.__datos());
  await page.evaluate(() => { window.__sinRecargar = 1; let n = 0; window.__nAct = () => n; const f = window.__actualizar; window.__actualizar = async () => { n++; return f(); }; window.scrollTo(0, 0); });
  const tactil = (tipo, y) => page.evaluate(([tipo, y]) => { const t = new Touch({ identifier: 1, target: document.body, clientX: 200, clientY: y }); document.body.dispatchEvent(new TouchEvent(tipo, { touches: tipo === "touchend" ? [] : [t], changedTouches: [t], bubbles: true })); }, [tipo, y]);
  await tactil("touchstart", 150); await tactil("touchmove", 250); await tactil("touchmove", 330);
  await expect(page.locator(".ptr")).toContainText("Soltá para actualizar");
  await tactil("touchend", 330);
  await expect(page.locator(".ptr")).toContainText(/Precios al día|No se pudo/, { timeout: 15000 });
  expect(await page.evaluate(() => [window.__nAct(), window.__sinRecargar])).toEqual([1, 1]); // se actualizó y la página no se recargó
  expect(await page.evaluate(() => getComputedStyle(document.body).overscrollBehaviorY)).toBe("contain");
});

// Cada cuadro del mercado en vivo: lucecita verde si su mercado está abierto (Bitcoin siempre) y un destello al cambiar.
test("mercado en vivo: lucecita por cuadro y destello cuando cambia el número", async ({ page }) => {
  const errores = await abrir(page);
  await page.waitForFunction(() => document.querySelectorAll("#pmIdx .pm-i .pm-live").length === 5);
  await page.evaluate(() => { window.__vivo = { p: { "^GSPC": 7000, "BTC-USD": 90000 }, a: { "^GSPC": 6900, "BTC-USD": 89000 } }; document.dispatchEvent(new CustomEvent("vivo")); });
  await expect(page.locator('#pmIdx [data-pk="BTC-USD"] .pm-live')).toHaveClass(/on/);
  await page.evaluate(() => { window.__vivo = { p: { "^GSPC": 7010, "BTC-USD": 90000 }, a: { "^GSPC": 6900, "BTC-USD": 89000 } }; document.dispatchEvent(new CustomEvent("vivo")); });
  await expect(page.locator('#pmIdx [data-pk="^GSPC"]')).toHaveClass(/flash-up/);
  await expect(page.locator('#pmIdx [data-pk="^GSPC"] .pm-v')).toHaveText("7.010");
  expect(errores).toEqual([]);
});

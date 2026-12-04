// Gráficos de Mi cartera (saldo vs capital aportado vs S&P 500, caída desde el máximo…): se pueden acercar y mover.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar } = require("./ayuda");

const fechas = (page) => page.evaluate(() => { const c = document.querySelector('#dMia [data-k="chart"]'); return c._cfgV ? c._cfgV.dates.length : 0; });

test("los gráficos se acercan, se mueven y vuelven a mostrar todo", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="res"]').catch(() => {});
  const ch = page.locator('#dMia [data-k="chart"]');
  await ch.scrollIntoViewIfNeeded();
  await expect(ch.locator(".ch-zoom [data-z='+']")).toBeVisible();
  const n0 = await fechas(page);
  expect(n0).toBeGreaterThan(20);
  // botón +: la mitad del período, y aparece "ver todo"
  await ch.locator(".ch-zoom [data-z='+']").click();
  const n1 = await fechas(page);
  expect(n1).toBeLessThan(n0 * 0.6);
  await expect(ch).toHaveClass(/zoom/);
  await expect(ch.locator(".ch-zoom [data-z='0']")).toBeVisible();
  // arrastrar hacia la derecha muestra fechas anteriores (con el mouse)
  const d0 = await page.evaluate(() => document.querySelector('#dMia [data-k="chart"]')._cfgV.dates[0]);
  const bb = await ch.boundingBox();
  await page.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height / 2); await page.mouse.down();
  await page.mouse.move(bb.x + bb.width * 0.8, bb.y + bb.height / 2, { steps: 5 }); await page.mouse.up();
  const d1 = await page.evaluate(() => document.querySelector('#dMia [data-k="chart"]')._cfgV.dates[0]);
  expect(d1 < d0).toBeTruthy();
  // teclado: + acerca más; Escape vuelve a todo
  await ch.focus(); await page.keyboard.press("+");
  expect(await fechas(page)).toBeLessThan(n1);
  await page.keyboard.press("Escape");
  expect(await fechas(page)).toBe(n0);
  await expect(ch).not.toHaveClass(/zoom/);
  // Ctrl + rueda (pellizcar en el touchpad) también acerca
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -200); await page.keyboard.up("Control");
  expect(await fechas(page)).toBeLessThan(n0);
  // ↺ vuelve a todo
  await ch.locator(".ch-zoom [data-z='0']").click();
  expect(await fechas(page)).toBe(n0);
  expect(errores).toEqual([]);
});

test("en el celular, pellizcar con dos dedos acerca el gráfico", async ({ page }) => {
  test.skip(test.info().project.name !== "celular", "gesto táctil");
  await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="res"]').catch(() => {});
  const ch = page.locator('#dMia [data-k="chart"]'); await ch.scrollIntoViewIfNeeded();
  const n0 = await fechas(page);
  await page.evaluate(() => {
    const c = document.querySelector('#dMia [data-k="chart"]'), r = c.getBoundingClientRect(), y = r.top + r.height / 2, mx = r.left + r.width / 2;
    const ev = (tipo, id, x) => c.dispatchEvent(new PointerEvent(tipo, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: id === 1 }));
    ev("pointerdown", 1, mx - 30); ev("pointerdown", 2, mx + 30);
    for (let k = 1; k <= 5; k++) { ev("pointermove", 1, mx - 30 - k * 20); ev("pointermove", 2, mx + 30 + k * 20); }
    ev("pointerup", 1, mx - 130); ev("pointerup", 2, mx + 130);
  });
  expect(await fechas(page)).toBeLessThan(n0 * 0.6);
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO, clip: await ch.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: 0, y: Math.max(0, r.top - 60), width: innerWidth, height: r.height + 90 }; }) });
});

// Como en TradingView: Ctrl + rueda (la rueda sola baja la página), arrastrar el gráfico (también vertical), arrastrar los ejes y el alto del panel.
test("como TradingView: rueda, arrastrar, estirar los ejes y cambiar el alto del panel", async ({ page }) => {
  test.skip(test.info().project.name !== "compu", "mouse");
  const errores = await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  await page.click('#dMia [data-st="res"]').catch(() => {});
  const ch = page.locator('#dMia [data-k="chart"]'); await ch.scrollIntoViewIfNeeded();
  const n0 = await fechas(page), bb = await ch.boundingBox(), cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
  const yv = () => page.evaluate(() => { const c = document.querySelector('#dMia [data-k="chart"]'); return [c._lo, c._hi]; });
  // rueda sola: la página baja, el gráfico no cambia y aparece el aviso
  await page.mouse.move(cx, cy); const y0 = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 200); await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(y0);
  expect(await fechas(page)).toBe(n0);
  await expect(ch.locator(".ch-aviso")).toHaveClass(/on/);
  await ch.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const b2 = await ch.boundingBox(); const cx2 = b2.x + b2.width / 2, cy2 = b2.y + b2.height / 2;
  // Ctrl + rueda: zoom
  await page.mouse.move(cx2, cy2); await page.keyboard.down("Control"); await page.mouse.wheel(0, -300); await page.keyboard.up("Control");
  expect(await fechas(page)).toBeLessThan(n0);
  // arrastrar hacia abajo: la escala vertical se corre
  const [lo0, hi0] = await yv();
  await page.mouse.down(); await page.mouse.move(cx2, cy2 + 60, { steps: 5 }); await page.mouse.up();
  const [lo1, hi1] = await yv();
  expect(lo1).toBeGreaterThan(lo0); expect(hi1 - lo1).toBeCloseTo(hi0 - lo0, 3);
  // arrastrar el eje de la derecha hacia arriba: estira (rango más chico)
  await page.mouse.move(b2.x + b2.width - 15, cy2); await page.mouse.down(); await page.mouse.move(b2.x + b2.width - 15, cy2 - 80, { steps: 5 }); await page.mouse.up();
  const [lo2, hi2] = await yv();
  expect(hi2 - lo2).toBeLessThan(hi1 - lo1);
  // doble clic: vuelve todo
  await page.mouse.dblclick(cx2, cy2);
  expect(await fechas(page)).toBe(n0);
  // agarradera: el panel se hace más alto y se recuerda
  await ch.evaluate((e) => e.scrollIntoView({ block: "center" }));
  const h0 = (await ch.boundingBox()).height, ag = await ch.locator(".ch-alto").boundingBox();
  await page.mouse.move(ag.x + ag.width / 2, ag.y + ag.height / 2); await page.mouse.down(); await page.mouse.move(ag.x + ag.width / 2, ag.y + 120, { steps: 5 }); await page.mouse.up();
  expect((await ch.boundingBox()).height).toBeGreaterThan(h0 + 80);
  expect(errores).toEqual([]);
});

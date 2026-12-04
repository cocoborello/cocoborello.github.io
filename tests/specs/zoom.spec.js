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

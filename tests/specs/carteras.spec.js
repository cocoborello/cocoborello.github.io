// Varias carteras: cada importación va a la cartera elegida, "Todas" las consolida y "Reemplazar" solo toca una.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, resumen, solapa } = require("./ayuda");

async function nueva(page, nombre) {
  await page.click("#cartNew"); await page.fill("#cartIn", nombre); await page.click("#cartForm button[type=submit]");
  await expect(page.locator(`#cartBar [data-cart="${nombre}"][aria-pressed="true"]`)).toHaveCount(1);
}

test("dos carteras, consolidado y Reemplazar por cartera", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  await importar(page, "movimientos-ejemplo.csv");
  const todo = await resumen(page);
  // de cero, en dos carteras
  await abrir(page); await sesion(page); await solapa(page, "mia");
  await nueva(page, "Balanz"); await importar(page, "parte-1.csv");
  await nueva(page, "Cocos"); await importar(page, "parte-2.csv");
  expect(Object.keys(await resumen(page)).sort()).toEqual(["KO", "MSFT"]); // viendo Cocos
  await page.click('#cartBar [data-cart=""]');
  expect(await resumen(page)).toEqual(todo); // Todas = lo mismo que importar todo junto
  await expect(page.locator(".cart-res button")).toHaveCount(2);
  // se guarda el nombre de la cartera en cada operación (salvo la Principal)
  const cs = await page.evaluate(() => [...new Set(Object.values(window.__nube).map((o) => o.c || "Principal"))].sort());
  expect(cs).toEqual(["Balanz", "Cocos"]);
  // Reemplazar en Cocos no toca Balanz
  await page.click('#cartBar [data-cart="Cocos"]');
  await importar(page, "parte-2.csv", "reemplazar");
  await page.click('#cartBar [data-cart=""]');
  expect(await resumen(page)).toEqual(todo);
  expect(errores).toEqual([]);
});

test("al tocar Mi cartera siempre arranca en el Resumen", async ({ page }) => {
  await abrir(page); await sesion(page);
  await page.evaluate(() => window.__setMia([{ id: "a", data: { t: "NVDA", f: "2025-06-02", px: 120, q: 3 } }]));
  await solapa(page, "mia");
  await page.click('#dMia [data-st="ana"]');
  await expect(page.locator('#dMia [data-st="ana"]')).toHaveAttribute("aria-selected", "true");
  await solapa(page, "inicio"); await solapa(page, "mia");
  await expect(page.locator('#dMia [data-st="res"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('#dMia [data-sp="res"]')).toBeVisible();
});

test("no se crean dos carteras que solo cambian en mayúsculas, y Unificar no mezcla carteras", async ({ page }) => {
  const errores = await abrir(page); await sesion(page); await solapa(page, "mia");
  await nueva(page, "Alejo Cocos");
  await page.click('#cartBar [data-cart=""]');
  await page.click("#cartNew"); await page.fill("#cartIn", "  alejo   COCOS "); await page.click("#cartForm button[type=submit]");
  await expect(page.locator('#cartBar [data-cart="Alejo Cocos"][aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator("#cartBar .cart-chips [data-cart]")).toHaveCount(3); // Todas, Principal, Alejo Cocos
  await expect(page.locator("#mMsg")).toContainText("Ya tenías la cartera");
  // la misma compra en dos carteras distintas no cuenta como repetida
  await page.evaluate(() => window.__setMia([{ id: "a", data: { t: "KO", f: "2025-03-03", px: 60, q: 2 } }, { id: "b", data: { t: "KO", f: "2025-03-03", px: 60, q: 2, c: "Alejo Cocos" } }]));
  await page.click('#cartBar [data-cart=""]');
  await expect(page.getByRole("button", { name: "Unificar compras" })).toHaveCount(0);
  expect(errores).toEqual([]);
});

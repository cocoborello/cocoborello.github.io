// Botón flotante para instalar la app: con el aviso de Chrome/Edge (beforeinstallprompt) instala directo con un toque,
// en el celular y en la compu; sin ese aviso, en el celular muestra los pasos.
const { test, expect } = require("@playwright/test");
const { abrir } = require("./ayuda");

test("con el aviso del navegador, el botón flotante instala directo con un toque", async ({ page }) => {
  const errores = await abrir(page);
  await page.evaluate(() => {
    window.__pedido = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true });
    e.prompt = () => { window.__pedido++; return Promise.resolve(); };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
  await expect(page.locator("#instFab")).toBeVisible();
  await expect(page.locator("#instFabGo small")).toHaveText("gratis · descarga directa");
  await page.click("#instFabGo");
  await expect.poll(() => page.evaluate(() => window.__pedido)).toBe(1);
  await expect(page.locator("#instDlg")).not.toBeVisible(); // no hacen falta pasos
  expect(errores).toEqual([]);
});

test("cerrar el botón flotante lo esconde por unos días", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); e.prompt = () => Promise.resolve(); e.userChoice = Promise.resolve({ outcome: "dismissed" }); window.dispatchEvent(e); });
  await expect(page.locator("#instFab")).toBeVisible();
  await page.click("#instFabX");
  await expect(page.locator("#instFab")).toBeHidden();
  expect(await page.evaluate(() => +localStorage.getItem("cc.instFab") > Date.now())).toBe(true);
});

test("en el celular sin aviso del navegador muestra los pasos", async ({ page }) => {
  test.skip(test.info().project.name !== "celular", "solo celular");
  await abrir(page);
  await expect(page.locator("#instFab")).toBeVisible();
  await page.click("#instFabGo");
  await expect(page.locator("#instDlg")).toBeVisible();
});

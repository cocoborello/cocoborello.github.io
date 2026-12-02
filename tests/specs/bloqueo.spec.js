// Desbloqueo: uno solo, al abrir la app (no al entrar a Mi cartera).
const { test, expect } = require("@playwright/test");
const { abrir, solapa } = require("./ayuda");

test("con el desbloqueo activado, la app pide huella o el bloqueo del celular al abrirse, una sola vez", async ({ page }) => {
  await abrir(page, { ls: { "cc.bio.prueba": "AAAA" } });
  await expect(page.locator("#lock")).toBeVisible();
  await expect(page.locator("#lockTxt")).toContainText("bloqueo de tu celular");
  // simulamos que el teléfono ya lo desbloqueó en esta apertura: no se vuelve a pedir, tampoco en Mi cartera
  await page.evaluate(() => { sessionStorage.setItem("cc.unlocked", "prueba"); window.__candado(); });
  await expect(page.locator("#lock")).toBeHidden();
  await page.evaluate(() => window.__show("mia"));
  await expect(page.locator("#lock")).toBeHidden();
});

test("sin el desbloqueo activado, no aparece", async ({ page }) => {
  await abrir(page);
  await expect(page.locator("#lock")).toBeHidden();
});

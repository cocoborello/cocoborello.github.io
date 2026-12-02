// Al llegar al final de una sección, seguir bajando pasa a la siguiente (Mi cartera: Resumen → Posiciones → …; Argentina).
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

test("al final del Resumen, seguir bajando lleva a Posiciones", async ({ page }, info) => {
  const errores = await abrir(page); await sesion(page);
  await page.evaluate(() => { window.__setMia([{ id: "a", data: { t: "NVDA", f: "2025-06-02", px: 120, q: 3 } }, { id: "b", data: { t: "KO", f: "2025-06-02", px: 60, q: 10 } }]); window.__show("mia"); window.__sub("dMia", "res"); });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const pill = page.locator(".sig-sec");
  await expect(pill).toBeVisible();
  await expect(pill).toContainText("Posiciones");
  // con la rueda del mouse (en el celular, empujando con el dedo) se llena la barrita y pasa sola
  if (info.project.name === "celular") { // el dedo empuja hacia arriba estando al final
    const cdp = await page.context().newCDPSession(page), P = (y) => [{ x: 200, y }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: P(600) });
    for (let y = 580; y >= 380; y -= 20) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: P(y) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(200, 300);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(30); }
  }
  await expect(page.locator('#dMia [data-st="pos"]')).toHaveAttribute("aria-selected", "true");
  // y tocando el aviso también
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(pill).toBeVisible();
  await pill.click();
  await expect(page.locator('#dMia [data-st="pos"]')).toHaveAttribute("aria-selected", "false");
  expect(errores).toEqual([]);
});

test("en Argentina pasa de Resumen a Acciones", async ({ page }) => {
  const errores = await abrir(page, { ls: { "ag.sub": "res" } });
  await solapa(page, "arg");
  await page.waitForSelector("#ag-dolares");
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator(".sig-sec")).toContainText("Acciones");
  await page.locator(".sig-sec").click();
  await expect(page.locator('[data-ags="acc"]')).toHaveAttribute("aria-selected", "true");
  expect(errores).toEqual([]);
});

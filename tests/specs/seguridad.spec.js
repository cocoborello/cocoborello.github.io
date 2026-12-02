// Política de seguridad (CSP): nada de la app tiene que quedar bloqueado en ninguna solapa.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, solapa } = require("./ayuda");

test("la política de seguridad no bloquea nada de la app", async ({ page }) => {
  await page.addInitScript(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + (e.blockedURI || "inline") + " " + (e.sourceFile || "") + ":" + e.lineNumber)); });
  const errores = await abrir(page); await sesion(page);
  for (const k of ["mia", "graf", "arg", "news", "inicio"]) { await solapa(page, k); await page.waitForTimeout(400); }
  await page.click("#asFab"); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]') !== null)).toBe(true);
  expect(await page.evaluate(() => window.__csp)).toEqual([]);
  expect(errores).toEqual([]);
});

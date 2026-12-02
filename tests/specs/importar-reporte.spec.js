// "¿Este archivo no se leyó bien?": se manda la FORMA del archivo, nunca datos de la persona.
const { test, expect } = require("@playwright/test");
const { abrir, sesion, importar, solapa, FIXT } = require("./ayuda");
const fs = require("fs");

test("lo que se envía no tiene titular, cuenta, importes ni nombres; sí columnas, formato y tickers", async ({ page }) => {
  const errores = await abrir(page); await sesion(page);
  let enviado = null;
  await page.route(/formsubmit\.co\/ajax\//, (r) => { enviado = JSON.parse(r.request().postData()); r.fulfill({ json: { success: "true" }, headers: { "access-control-allow-origin": "*" } }); });
  // el archivo de Balanz con una transferencia a una persona con nombre y apellido
  const csv = fs.readFileSync(FIXT("brokers/balanz-movimientos.csv"), "utf8").replace(";;Total;", "10/10/2026;10/10/2026;Transferencia a Juana Pereyra CBU 0110599940000001234567;;;;;-50.000,00;Pesos\n11/10/2026;11/10/2026;TRANSFERENCIA A RAMIRO GODOY;;;;;-10.000,00;Pesos\n;;Total;");
  await solapa(page, "mia"); await page.click('#dMia [data-st="more"]').catch(() => {});
  await page.setInputFiles("#impFile", { name: "movimientos.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.waitForFunction(() => !document.getElementById("impAdd").disabled, null, { timeout: 20_000 });
  await page.click("#impMal > summary");
  await page.click("#impMal details > summary");
  const ver = await page.locator("#impMalVer").textContent();
  for (const no of ["TITULAR", "Comitente", "RAMIRO", "GODOY", "Juana", "Pereyra", "0110599940000001234567", "20.533,59", "1.239.407,49", "3.000.000"]) expect(ver, `no debería incluir ${no}`).not.toContain(no);
  for (const si of ["Concertación", "→ fecha", "→ ticker", "COMPRA", "AAPL", "KOD", "Dólares", "99/99/9999"]) expect(ver, `debería incluir ${si}`).toContain(si);
  await page.fill("#impMalTxt", "Me muestra mal AAPL");
  await page.click("#impMalGo");
  await expect(page.locator("#impMalRes")).toContainText("Gracias");
  expect(enviado["Formato del archivo"]).toBe(ver);
  expect(enviado["Qué esperaba"]).toBe("Me muestra mal AAPL");
  expect(errores).toEqual([]);
});

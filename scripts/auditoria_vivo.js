// Auditoría de la app publicada, desde afuera (la corre .github/workflows/diagnostico-dominio.yml).
// Abre el sitio real en compu y celular, recorre las solapas, junta errores de consola, pedidos fallidos y
// violaciones de la política de seguridad, y prueba que el botón de Google abra la ventana de ingreso sin error.
const { chromium, devices } = require("@playwright/test");
const URL0 = process.env.SITIO || "https://naspercapital.ar/";
(async () => {
  const b = await chromium.launch();
  let fallas = 0;
  for (const [nombre, ctxOpt] of [["compu", { viewport: { width: 1366, height: 900 } }], ["celular", { ...devices["Pixel 7"] }]]) {
    const c = await b.newContext(ctxOpt), p = await c.newPage();
    const errores = [], fallidos = [];
    p.on("console", (m) => { if (m.type() === "error") errores.push(m.text().slice(0, 220)); });
    p.on("pageerror", (e) => errores.push("JS: " + e.message.slice(0, 220)));
    p.on("requestfailed", (r) => { const u = r.url(); if (!/goatcounter|binance|google-analytics|tradingview/.test(u)) fallidos.push(`${r.failure() && r.failure().errorText} ${u.slice(0, 120)}`); });
    p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(URL0)) fallidos.push(`${r.status()} ${r.url().slice(0, 120)}`); });
    const r = await p.goto(URL0, { waitUntil: "load", timeout: 60000 });
    console.log(`\n### ${nombre}: ${r.status()} ${p.url()} · seguro: ${await p.evaluate(() => isSecureContext)}`);
    await p.waitForTimeout(3000); await p.mouse.click(10, 10).catch(() => {}); await p.waitForTimeout(1500);
    const sw = await p.evaluate(async () => { try { const r = await navigator.serviceWorker.getRegistration(); return r ? r.scope : "sin service worker"; } catch (e) { return "error " + e.message; } });
    const man = await p.evaluate(async () => { try { const l = document.querySelector('link[rel="manifest"]'); const j = await (await fetch(l.href)).json(); return j.name + " · íconos " + j.icons.length; } catch (e) { return "manifest con error: " + e.message; } });
    console.log("service worker:", sw, "| manifest:", man);
    for (const tab of ["inicio", "coco", "mia", "graf", "arg", "news"]) {
      await p.evaluate((t) => window.__show && window.__show(t), tab); await p.waitForTimeout(2500);
      const vis = await p.evaluate((t) => { const s = document.getElementById("p-" + t); return s ? !s.hidden && s.innerText.trim().length : 0; }, tab);
      console.log(`solapa ${tab}: ${vis ? "ok (" + vis + " caracteres)" : "VACÍA o no se ve"}`); if (!vis) fallas++;
    }
    if (nombre === "compu") {
      await p.evaluate(() => window.__show("mia")); await p.waitForTimeout(1500);
      const [pop] = await Promise.all([p.waitForEvent("popup", { timeout: 15000 }).catch(() => null), p.click("#gIn").catch((e) => console.log("no pude tocar Google:", e.message))]);
      if (!pop) { console.log("GOOGLE: no se abrió la ventana de ingreso"); fallas++; }
      else {
        await pop.waitForLoadState("domcontentloaded").catch(() => {}); await p.waitForTimeout(6000);
        const pu = pop.isClosed() ? "(se cerró)" : pop.url();
        console.log("GOOGLE: ventana abierta en", pu.replace(/\?.*/, ""));
        if (pop.isClosed() || /unauthorized|error/i.test(pu)) fallas++;
        if (!pop.isClosed()) await pop.close();
      }
      await p.waitForTimeout(1000);
      const msg = await p.evaluate(() => [...document.querySelectorAll("#miaAuth .msg, #aMsg2")].map((e) => e.textContent.trim()).filter(Boolean).join(" | "));
      console.log("mensaje en la app:", msg || "(ninguno)"); if (/autorizar|unauthorized|No se pudo/i.test(msg)) fallas++;
    }
    console.log(`errores de consola (${errores.length}):`); [...new Set(errores)].slice(0, 15).forEach((e) => console.log("  ·", e));
    console.log(`pedidos fallidos (${fallidos.length}):`); [...new Set(fallidos)].slice(0, 15).forEach((e) => console.log("  ·", e));
    fallas += errores.filter((e) => /Content Security Policy|JS:/.test(e)).length;
    await c.close();
  }
  await b.close();
  console.log(`\nRESULTADO: ${fallas ? fallas + " problema(s)" : "todo bien"}`);
})();

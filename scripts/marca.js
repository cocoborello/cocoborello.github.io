// Genera todas las imágenes de la marca a partir de logo.svg (íconos, favicon, logos, email y portada para compartir).
// Uso: cd tests && NODE_PATH=$PWD/node_modules node ../scripts/marca.js
const { chromium } = require("@playwright/test");
const fs = require("fs"), path = require("path");
const R = path.join(__dirname, ".."), svg = fs.readFileSync(path.join(R, "logo.svg"), "utf8");
const marca = (rx) => svg.replace('rx="112"', `rx="${rx}"`);
// versión adaptable (Android recorta en círculo): fondo a sangre y el dibujo más chico, dentro de la zona segura
const adapt = svg.replace('rx="112"', 'rx="0"').replace("scale(3.7)", "scale(2.75)");
const fuente = (f) => "data:font/woff2;base64," + fs.readFileSync(path.join(R, "fonts", f)).toString("base64");
const css = `@font-face{font-family:S;font-weight:400 900;src:url(${fuente("sofia-latin.woff2")})}@font-face{font-family:X;font-weight:700 800;src:url(${fuente("sofia-xc-latin.woff2")})}*{margin:0}body{background:transparent}`;
const icono = (s, contenido) => `<style>${css}</style><div style="width:${s}px;height:${s}px">${contenido.replace("<svg ", `<svg width="${s}" height="${s}" `)}</div>`;
const chart = (w, h, op) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;right:0;bottom:0;opacity:${op}"><path d="M${w * .02} ${h * .86} L${w * .22} ${h * .7} L${w * .4} ${h * .78} L${w * .62} ${h * .48} L${w * .78} ${h * .56} L${w * .98} ${h * .14}" fill="none" stroke="#2ee59d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const banner = (w, h, tam, sub, op) => `<style>${css}</style><div style="position:relative;overflow:hidden;width:${w}px;height:${h}px;background:radial-gradient(${w * .7}px ${h * 1.1}px at 18% 40%,#16305a,#060a14 75%);display:flex;align-items:center;gap:${tam * .5}px;padding:0 ${tam * .9}px;box-sizing:border-box;font-family:S;color:#e9eef7">${chart(w * (h > 400 ? .42 : .55), h * .9, op)}<div style="position:relative;flex:none;width:${tam * 2.6}px;height:${tam * 2.6}px;filter:drop-shadow(0 ${tam * .2}px ${tam * .5}px rgba(0,0,0,.45))">${marca(112).replace("<svg ", `<svg width="${tam * 2.6}" height="${tam * 2.6}" `)}</div><div style="position:relative"><div style="font-family:X;font-weight:800;font-size:${tam * 1.15}px;line-height:.95;letter-spacing:.01em">NASPER <span style="color:#7cc4f5">CAPITAL</span></div><div style="font-weight:600;font-size:${tam * .36}px;color:#a9c8e6;margin-top:${tam * .22}px">${sub}</div></div></div>`;
const TRABAJOS = [
  ...[["icon-tr-512.png", 512], ["icon-tr-192.png", 192], ["icon-tr-180.png", 180], ["icon-tr-96.png", 96], ["logo-256.png", 256]].map(([f, s]) => [f, s, s, icono(s, marca(112))]),
  ["icon-trm-512.png", 512, 512, icono(512, adapt)], ["icon-trm-192.png", 192, 192, icono(192, adapt)],
  ["favicon-32.png", 32, 32, icono(32, marca(96).replace('stroke-width="10"', 'stroke-width="14"'))],
  ["email-header.png", 1200, 360, banner(1200, 360, 92, "Tu cartera, clara y en dólares", .35)],
  ["og-cover.jpg", 1200, 630, banner(1200, 630, 120, "Tu cartera de CEDEAR y acciones, clara y en dólares", .28)],
];
(async () => {
  const b = await chromium.launch();
  for (const [f, w, h, html] of TRABAJOS) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html); await p.evaluate(() => document.fonts.ready);
    const jpg = f.endsWith(".jpg");
    await p.screenshot({ path: path.join(R, f), type: jpg ? "jpeg" : "png", quality: jpg ? 88 : undefined, omitBackground: !jpg });
    await p.close(); console.log("ok", f);
  }
  await b.close();
})();

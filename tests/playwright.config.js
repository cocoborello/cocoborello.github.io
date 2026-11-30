// Pruebas de la app: se sirve la carpeta del repositorio con Python y se prueba en Chromium (celular y compu).
const { defineConfig, devices } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "./specs",
  timeout: 60_000,
  globalTimeout: process.env.CI ? 10 * 60_000 : 0, // tope total: nunca más de 10 minutos en GitHub
  retries: 0,
  workers: 2,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list", // "github": cada falla aparece como nota en la ejecución
  use: { baseURL: "http://127.0.0.1:8799", serviceWorkers: "block", trace: "off", reducedMotion: "reduce", locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires" },
  webServer: { command: "python3 -m http.server 8799 --bind 127.0.0.1", cwd: "..", url: "http://127.0.0.1:8799/index.html", reuseExistingServer: !process.env.CI, timeout: 20_000, stdout: "ignore", stderr: "ignore" },
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"] } },
    { name: "compu", use: { viewport: { width: 1280, height: 900 } } },
  ],
});

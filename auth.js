// Inicio de sesión (Firebase Auth), Mi cartera en Firestore y desbloqueo con huella.
import { FB_CONFIG, LOGIN } from "./firebase-config.js?v=202612051227";

const mk = (s) => ({
  get(k) { try { return s().getItem(k); } catch (e) { return null; } },
  set(k, v) { try { s().setItem(k, v); } catch (e) {} },
  del(k) { try { s().removeItem(k); } catch (e) {} },
});
const localSafe = mk(() => localStorage);
const sessionStorageSafe = mk(() => sessionStorage);

// eventos anónimos para el contador de visitas (GoatCounter): cuántas cuentas nuevas e ingresos hay, sin emails ni datos personales
const evento = (n) => { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: n, title: n, event: true }); } catch (e) { /* opcional */ } };
const $ = (id) => document.getElementById(id);
const msg = (t) => { $("aMsg2").textContent = t || ""; };

const ready = FB_CONFIG && FB_CONFIG.apiKey && !/PEGAR/.test(FB_CONFIG.apiKey);
// Modo demo (?demo en el link): una cartera de ejemplo inventada, para mostrar la app en un stream o un video
// sin entrar a ninguna cuenta. No se conecta a Firebase ni guarda nada en la nube.
const DEMO = new URLSearchParams(location.search).has("demo");

// ---------- candado al abrir la app (huella, cara o el bloqueo del celular) ----------
// Una sola vez por apertura y antes de mostrar nada: no depende de que cargue Firebase. Usa el desbloqueo del propio
// teléfono (WebAuthn): si no tiene huella, el sistema pide el PIN, el patrón o la contraseña del celular.
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const claveBio = () => { try { return Object.keys(localStorage).find((k) => k.startsWith("cc.bio.")) || null; } catch (e) { return null; } };
function candado() {
  const k = claveBio(), uid = k && k.slice(7), lock = $("lock"); if (!lock) return;
  if (!k || DEMO || sessionStorageSafe.get("cc.unlocked") === uid) { lock.hidden = true; document.body.style.overflow = ""; return; }
  lock.hidden = false; document.body.style.overflow = "hidden";
  $("lockGo").onclick = async () => {
    try {
      await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: "public-key", id: b64u(localSafe.get(k)) }], userVerification: "required", timeout: 60000 } });
      sessionStorageSafe.set("cc.unlocked", uid); lock.hidden = true; document.body.style.overflow = "";
    } catch (e) { $("lockTxt").textContent = "No se pudo desbloquear. Probá de nuevo (huella, cara o el bloqueo de tu celular) o entrá con tu contraseña."; }
  };
  $("lockOut").onclick = () => { localSafe.del(k); sessionStorageSafe.del("cc.unlocked"); lock.hidden = true; document.body.style.overflow = ""; if (window.__salir) window.__salir(); };
}
candado();
window.__candado = candado;
if (DEMO) demo();
else if (!ready) {
  $("authOff").hidden = false;
  $("authBox").hidden = true;
} else {
  start().catch((e) => { msg("No se pudo cargar el inicio de sesión. Revisá tu conexión y recargá."); console.error(e); });
}

async function start() {
  const V = "10.12.2";
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const app = initializeApp(FB_CONFIG);
  const auth = A.getAuth(app);
  auth.languageCode = "es";
  // Con "Mantener la sesión abierta", la cartera queda guardada en este dispositivo: abre al instante y se ve
  // aunque no haya internet. Sin esa opción (o en una compu compartida), no se guarda nada localmente.
  const CACHE_K = "cc.fbcache";
  let db, enDisco = false;
  if (localSafe.get(CACHE_K) === "1" && F.persistentLocalCache) {
    try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); enDisco = true; }
    catch (e) { db = F.getFirestore(app); }
  } else {
    db = F.getFirestore(app);
    // si antes se había guardado una copia y ahora no corresponde, se borra antes de usar la base
    if (localSafe.get(CACHE_K) === "0") { try { await F.clearIndexedDbPersistence(db); } catch (e) { /* nada que borrar */ } localSafe.set(CACHE_K, ""); }
  }

  // ---------- errores en castellano ----------
  const ERR = {
    "auth/invalid-email": "Ese email no es válido.",
    "auth/missing-password": "Poné tu contraseña.",
    "auth/weak-password": "La contraseña tiene que tener al menos 6 caracteres.",
    "auth/email-already-in-use": "Ya hay una cuenta con ese email. Tocá \"Entrar\".",
    "auth/invalid-credential": "Email o contraseña incorrectos.",
    "auth/wrong-password": "Email o contraseña incorrectos.",
    "auth/user-not-found": "No hay una cuenta con ese email. Creala abajo.",
    "auth/too-many-requests": "Demasiados intentos. Esperá unos minutos y probá de nuevo.",
    "auth/popup-closed-by-user": "Cerraste la ventana antes de terminar.",
    "auth/account-exists-with-different-credential": "Ya tenés una cuenta con ese email usando otra forma de entrar (por ejemplo Google). Entrá con esa.",
    "auth/network-request-failed": "Sin conexión. Probá de nuevo.",
    "auth/unauthorized-domain": "Falta autorizar este sitio en Firebase (avisanos).",
    "auth/operation-not-allowed": "Esta forma de entrar todavía no está activada (avisanos).",
  };
  const say = (e) => msg(ERR[e && e.code] || "No se pudo: " + ((e && (e.code || e.message)) || e));

  const keep = () => $("keep").checked;
  const persist = () => A.setPersistence(auth, keep() ? A.browserLocalPersistence : A.browserSessionPersistence);

  // ---------- Google, X y Apple ----------
  const inApp = /WhatsApp|FBAN|FBAV|Instagram|Line\//i.test(navigator.userAgent);
  const social = (nombre, crear) => async () => {
    if (inApp) { msg(`${nombre} no permite iniciar sesión desde el navegador interno de otras apps. Abrí este link en Chrome o Safari (menú ⋮ o ⋯ → Abrir en el navegador) o entrá con tu email.`); return; }
    msg("");
    try {
      await persist();
      const prov = crear();
      try { const c = await A.signInWithPopup(auth, prov); evento(c && A.getAdditionalUserInfo && A.getAdditionalUserInfo(c)?.isNewUser ? "cuenta-nueva-google" : "ingreso-google"); }
      catch (e) { if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") await A.signInWithRedirect(auth, prov); else throw e; }
    } catch (e) { say(e); }
  };
  $("gIn").onclick = social("Google", () => { const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; });
  { const mz = $("mudanza"); if (mz && new Date() > new Date("2027-03-01")) mz.hidden = true; } // aviso de la mudanza de dominio, hasta marzo
  if (LOGIN && LOGIN.x) { $("xIn").hidden = false; $("xIn").onclick = social("X", () => new A.TwitterAuthProvider()); }
  if (LOGIN && LOGIN.apple) { $("aIn").hidden = false; $("aIn").onclick = social("Apple", () => { const p = new A.OAuthProvider("apple.com"); p.addScope("email"); p.addScope("name"); p.setCustomParameters({ locale: "es_ES" }); return p; }); }
  A.getRedirectResult(auth).catch(say);

  // ---------- email y contraseña ----------
  let reg = false;
  const setMode = (r) => {
    reg = r;
    $("nameL").hidden = !r;
    $("eGo").textContent = r ? "Crear cuenta" : "Entrar";
    $("ePass").autocomplete = r ? "new-password" : "current-password"; // secret-scanner: ok (es el atributo autocomplete, no una contraseña)
    $("eMode").textContent = r ? "¿Ya tenés cuenta? Entrá" : "¿No tenés cuenta? Creala";
    $("eForgot").hidden = r;
    msg("");
  };
  $("eMode").onclick = () => setMode(!reg);
  $("eForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const em = $("eMail").value.trim(), pw = $("ePass").value, nm = $("eName").value.trim();
    if (!em || !pw) { msg("Completá email y contraseña."); return; }
    if (reg && !nm) { msg("Elegí un nombre de usuario."); return; }
    $("eGo").disabled = true;
    try {
      await persist();
      if (reg) {
        const c = await A.createUserWithEmailAndPassword(auth, em, pw);
        await A.updateProfile(c.user, { displayName: nm.slice(0, 40) });
        $("whoName").textContent = nm;
        A.sendEmailVerification(c.user).catch(() => {});
        evento("cuenta-nueva-email");
      } else {
        await A.signInWithEmailAndPassword(auth, em, pw);
        evento("ingreso-email");
      }
      $("ePass").value = "";
    } catch (e) { say(e); }
    $("eGo").disabled = false;
  };
  $("eForgot").onclick = async () => {
    const em = $("eMail").value.trim();
    if (!em) { msg("Escribí tu email arriba y tocá de nuevo \"Olvidé mi contraseña\"."); return; }
    try { await A.sendPasswordResetEmail(auth, em); msg("Te mandamos un email para elegir una contraseña nueva (mirá también en spam)."); }
    catch (e) { say(e); }
  };
  // Al salir se borra la copia local de la cartera (si la había).
  const salir = async () => {
    localSafe.set(CACHE_K, "0");
    await A.signOut(auth);
    if (enDisco) { try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) { /* se limpia en la próxima apertura */ } location.reload(); }
  };
  $("outBtn").onclick = () => { sessionStorageSafe.del("cc.unlocked"); salir(); };

  // "Mi cuenta" y "Cerrar sesión" también en el menú de ajustes (arriba a la derecha)
  function ajustesCuenta(on) {
    const box = $("prefCu"); if (!box) return; box.hidden = !on;
    const cerrarMenu = () => { const p = $("prefPop"); if (p) p.hidden = true; const b = $("prefBtn"); if (b) b.setAttribute("aria-expanded", "false"); };
    $("prefCuenta").onclick = () => { cerrarMenu(); $("cuentaBtn").click(); };
    $("prefSalir").onclick = () => { cerrarMenu(); $("outBtn").click(); };
  }

  // ---------- métricas de uso ----------
  // Una vez por día y por dispositivo cada cuenta deja dos marcas, sin datos personales (ni email ni nombre):
  //  · cuentas/{uid}: fecha de alta, cómo entra y el último día que usó la app;
  //  · uso/{AAAA-MM-DD}/u/{uid}: que ese día la usó (y si fue en celular o compu, y si tiene la app instalada).
  // Con eso el panel de la Cartera Nasper cuenta altas, activos por día, por semana y por mes. Las visitas sin cuenta las cuenta GoatCounter.
  const fechaAR = (d = new Date()) => new Date(d.getTime() - 3 * 36e5).toISOString().slice(0, 10);
  function registrarUso(u) {
    try {
      const hoy = fechaAR(), k = "cc.uso." + u.uid; if (localSafe.get(k) === hoy) return;
      const creada = fechaAR(new Date(Date.parse(u.metadata.creationTime) || Date.now()));
      const via = VIA[(u.providerData[0] || {}).providerId] || "email";
      const disp = matchMedia("(pointer: coarse)").matches ? "cel" : "compu";
      const inst = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
      Promise.all([
        F.setDoc(F.doc(db, "cuentas", u.uid), { creada, via, ultimo: hoy }, { merge: true }),
        F.setDoc(F.doc(db, "uso", hoy, "u", u.uid), { d: disp, i: inst }),
      ]).then(() => localSafe.set(k, hoy)).catch(() => {});
    } catch (e) { /* opcional */ }
  }
  // cuántas posiciones tiene cargadas (solo el número, una vez por día): para saber cuántas cuentas armaron su cartera
  function marcarCartera(u, n) {
    try {
      const hoy = fechaAR(), k = "cc.npos." + u.uid, v = hoy + ":" + n; if (localSafe.get(k) === v) return;
      F.setDoc(F.doc(db, "cuentas", u.uid), { npos: Math.min(n, 9999) }, { merge: true }).then(() => localSafe.set(k, v)).catch(() => {});
    } catch (e) { /* opcional */ }
  }
  // Panel de métricas: solo para quien tenga un documento admins/{su uid} en Firestore (se crea a mano en la consola).
  async function esAdmin(u) {
    const mb = $("prefMetricas"); if (!mb) return;
    let admin = false;
    try { const d = await F.getDoc(F.doc(db, "admins", u.uid)); admin = d.exists(); mb.hidden = !admin; } catch (e) { mb.hidden = true; }
    // Cartera Nasper: los montos en dólares (cuenta, invertido por compra) son privados del que la gestiona. Viven en
    // nasperPriv/montos (solo lo leen y escriben las cuentas admins/{uid}); nunca en data/cartera.json, que es público.
    if (admin) {
      const ref = F.doc(db, "nasperPriv", "montos");
      window.__nasperPrivPut = (o) => F.setDoc(ref, o);
      try { const d = await F.getDoc(ref); window.__nasperPriv = d.exists() ? d.data() : { m: {}, ef: 0 }; } catch (e) { window.__nasperPriv = null; }
      if (window.__setNasperPriv) window.__setNasperPriv();
    }
    mb.onclick = () => { const p = $("prefPop"); if (p) p.hidden = true; panelMetricas(); };
  }
  async function panelMetricas() {
    const dlg = $("metDlg"), box = $("metIn"); if (!dlg.open) dlg.showModal();
    box.innerHTML = '<p class="sub">Contando…</p>';
    const hoy = fechaAR(), menos = (n) => fechaAR(new Date(Date.now() - n * 864e5)), cnt = (q) => F.getCountFromServer(q).then((r) => r.data().count).catch(() => null);
    const C = F.collection(db, "cuentas"), W = (campo, op, v) => F.query(C, F.where(campo, op, v));
    const dias = Array.from({ length: 30 }, (_, i) => menos(29 - i));
    try {
      const [total, n1, n7, n30, a7, a30, subs, cel, inst, conCartera, importaron, imp7, push, ...porDia] = await Promise.all([
        cnt(C), cnt(W("creada", "==", hoy)), cnt(W("creada", ">=", menos(6))), cnt(W("creada", ">=", menos(29))),
        cnt(W("ultimo", ">=", menos(6))), cnt(W("ultimo", ">=", menos(29))),
        cnt(F.query(F.collection(db, "suscripciones"), F.where("on", "==", true))),
        cnt(F.query(F.collection(db, "uso", hoy, "u"), F.where("d", "==", "cel"))), cnt(F.query(F.collection(db, "uso", hoy, "u"), F.where("i", "==", true))),
        cnt(W("npos", ">", 0)), cnt(W("imp", ">=", "2000-01-01")), cnt(W("imp", ">=", menos(6))), cnt(F.collection(db, "push")),
        ...dias.map((d) => cnt(F.collection(db, "uso", d, "u"))), ...dias.map((d) => cnt(W("creada", "==", d))),
      ]);
      const act = porDia.slice(0, 30), alt = porDia.slice(30), dau = act[29] || 0, nf0 = (x) => (x == null ? "—" : x.toLocaleString((window.LOC || "es-AR")));
      const prom7 = act.slice(-7).reduce((s, x) => s + (x || 0), 0) / 7;
      const kpi = (n, t, s) => `<div class="met-k"><b>${nf0(n)}</b><span>${t}</span>${s ? `<small>${s}</small>` : ""}</div>`;
      const mx = Math.max(1, ...act.map((x) => x || 0), ...alt.map((x) => x || 0));
      const barras = dias.map((d, i) => `<div class="met-b" title="${d.split("-").reverse().join("/")}: ${act[i] || 0} activos, ${alt[i] || 0} altas"><i class="a" style="height:${((act[i] || 0) / mx) * 100}%"></i><i class="n" style="height:${((alt[i] || 0) / mx) * 100}%"></i></div>`).join("");
      box.innerHTML = `<div class="met-g">
          ${kpi(total, "cuentas registradas", "las que abrieron la app desde que existe el panel")}
          ${kpi(n1, "altas hoy", `${nf0(n7)} en 7 días · ${nf0(n30)} en 30 días`)}
          ${kpi(dau, "usaron la app hoy", `promedio de 7 días: ${prom7.toFixed(1).replace(".", ",")}`)}
          ${kpi(a7, "activos en 7 días", "usaron la app al menos una vez")}
          ${kpi(a30, "activos en 30 días", total ? `${Math.round((a30 / total) * 100)}% de las cuentas` : "")}
          ${kpi(subs, "suscriptos al email", "")}
          ${kpi(conCartera, "armaron su cartera", total && conCartera != null ? `${Math.round((conCartera / total) * 100)}% de las cuentas` : "")}
          ${kpi(importaron, "cargaron el archivo del broker", `${nf0(imp7)} en los últimos 7 días`)}
          ${kpi(push, "con avisos en el celular", "")}
        </div>
        <h3 class="met-h">Embudo</h3>
        <div class="met-f">${[["Cuentas", total], ["Usaron la app en 30 días", a30], ["Armaron su cartera", conCartera], ["Cargaron el archivo del broker", importaron], ["Reciben el email", subs]].map(([t, v]) => `<div class="met-fr"><span>${t}</span><div class="met-ft"><i style="width:${total ? Math.max(2, ((v || 0) / total) * 100) : 0}%"></i></div><b>${nf0(v)}</b></div>`).join("")}</div>
        <p class="sub">Hoy: ${dau ? `${Math.round(((cel || 0) / dau) * 100)}% desde el celular · ${Math.round(((inst || 0) / dau) * 100)}% con la app instalada` : "todavía nadie"}${a30 ? ` · los que vuelven: ${Math.round((prom7 / a30) * 100)}% de los activos del mes la usan cada día` : ""}.</p>
        <h3 class="met-h">Últimos 30 días</h3>
        <div class="met-c" role="img" aria-label="Usuarios activos y altas por día en los últimos 30 días">${barras}</div>
        <div class="met-l"><span><i class="a"></i>activos por día</span><span><i class="n"></i>cuentas nuevas</span><span>${dias[0].split("-").reverse().slice(0, 2).join("/")} → hoy</span></div>
        <p class="note">Las visitas (cuánta gente entra, de dónde vienen, desde qué país y aparato, y los clics: cuentas nuevas, archivos cargados, demo, instalaciones) están en <a href="https://naspercapital.goatcounter.com" target="_blank" rel="noopener noreferrer">GoatCounter</a>. "Cargaron el archivo" cuenta desde hoy: las cargas anteriores no quedaron registradas. Solo vos ves este panel.</p>`;
    } catch (e) { box.innerHTML = `<p class="sub">No se pudo contar: ${e.code || e.message}. ¿Publicaste las reglas nuevas de Firestore?</p>`; }
  }

  // ---------- email de bienvenida ----------
  // Cuenta nueva (creada hace menos de 3 días) con el email verificado: se deja una nota en "bienvenida/{uid}" y el robot
  // (scripts/bienvenida.py, cada 30 minutos) manda el email y la borra. Con email y contraseña, se manda después de
  // confirmar la dirección (así nadie puede usar la app para mandarle emails a otra persona).
  const VIA = { "google.com": "google", password: "email", "apple.com": "apple", "twitter.com": "x" };
  function bienvenida(u) {
    try {
      const k = "cc.bienv." + u.uid; if (localSafe.get(k) || !u.email || !u.emailVerified) return;
      const creada = Date.parse(u.metadata && u.metadata.creationTime); if (!(creada > 0) || Date.now() - creada > 3 * 864e5) { localSafe.set(k, "1"); return; }
      const via = VIA[(u.providerData[0] || {}).providerId] || "email";
      F.setDoc(F.doc(db, "bienvenida", u.uid), { email: u.email, nombre: String(u.displayName || "").slice(0, 40), via, ts: new Date().toISOString().slice(0, 10) })
        .then(() => localSafe.set(k, "1")).catch(() => {}); // si falla (reglas sin publicar, sin conexión), se reintenta la próxima vez que entre
    } catch (e) { /* opcional */ }
  }

  // ---------- Mi cuenta ----------
  const NOMBRE_PROV = { "google.com": "Google", password: "Email y contraseña", "apple.com": "Apple", "twitter.com": "X (Twitter)" };
  const fechaL = (t) => { const d = new Date(t); return isNaN(d) ? "—" : d.toLocaleDateString((window.LOC || "es-AR"), { day: "numeric", month: "long", year: "numeric" }); };
  function cuentaPintar() {
    const u = current, dlg = $("cuentaDlg"); if (!u || !dlg) return;
    const provs = u.providerData.map((p) => p.providerId), tienePass = provs.includes("password"), tieneG = provs.includes("google.com");
    const r = (x) => { $("cuMsg").className = "msg"; $("cuMsg").textContent = x || ""; };
    $("cuIn").innerHTML = `<label class="fl">Nombre<span class="cu-f"><input id="cuNom" maxlength="40" autocomplete="nickname" value="${(u.displayName || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))}"><button type="button" class="btn ghost sm" id="cuNomOk">Guardar</button></span></label>
      <div class="cu-r"><span>Email</span><b>${(u.email || "—").replace(/[<>&]/g, "")}</b>${u.email ? (u.emailVerified ? `<span class="cu-ok">✓ verificado</span>` : `<span class="cu-no">sin verificar</span> <button type="button" class="btn link" id="cuVer">Reenviar el email de verificación</button>`) : ""}</div>
      <div class="cu-r"><span>Formas de entrar</span><b>${provs.map((p) => NOMBRE_PROV[p] || p).join(" · ")}</b></div>
      <div class="row-btns">${!tieneG ? `<button type="button" class="btn ghost sm" id="cuLinkG">Vincular Google</button>` : ""}${tienePass ? `<button type="button" class="btn ghost sm" id="cuPass">Cambiar mi contraseña</button>` : ""}</div>
      ${!tienePass && u.email ? `<details class="fold"><summary><span>Agregar una contraseña (para entrar también con tu email)</span></summary><label class="fl">Contraseña nueva<span class="cu-f"><input id="cuNuevaP" type="password" autocomplete="new-password" minlength="6"><button type="button" class="btn ghost sm" id="cuNuevaOk">Agregar</button></span></label></details>` : ""}
      <div class="cu-r"><span>Cuenta creada</span><b>${fechaL(u.metadata.creationTime)}</b></div><div class="cu-r"><span>Último ingreso</span><b>${fechaL(u.metadata.lastSignInTime)}</b></div>
      <div class="row-btns"><button type="button" class="btn ghost sm" id="cuDesc">Descargar mis datos</button></div>
      <details class="fold cu-borrar"><summary><span>Borrar mi cuenta</span></summary><p class="sub">Se borran tu cartera, tus operaciones, dividendos, bonos, la suscripción al email y los avisos, y después la cuenta. No se puede deshacer. Escribí <b>BORRAR</b> para confirmar.</p>
        <span class="cu-f"><input id="cuBorrarT" autocomplete="off" aria-label="Escribí BORRAR para confirmar"><button type="button" class="btn danger sm" id="cuBorrarOk">Borrar mi cuenta</button></span></details>`;
    $("cuNomOk").onclick = async () => { const n = $("cuNom").value.trim().slice(0, 40); if (!n) return r("Escribí un nombre."); try { await A.updateProfile(u, { displayName: n }); $("whoName").textContent = n; r("Listo, nombre guardado."); } catch (e) { r(ERR[e.code] || "No se pudo: " + e.code); } };
    const ver = $("cuVer"); if (ver) ver.onclick = async () => { try { await A.sendEmailVerification(u); r("Te mandamos el email de verificación (mirá también en spam)."); } catch (e) { r(ERR[e.code] || "No se pudo: " + e.code); } };
    const lg = $("cuLinkG"); if (lg) lg.onclick = async () => { try { await A.linkWithPopup(u, new A.GoogleAuthProvider()); r("Listo: ahora también podés entrar con Google."); cuentaPintar(); } catch (e) { r(e.code === "auth/credential-already-in-use" ? "Esa cuenta de Google ya está usada en otra cuenta de la app." : ERR[e.code] || "No se pudo: " + e.code); } };
    const pc = $("cuPass"); if (pc) pc.onclick = async () => { try { await A.sendPasswordResetEmail(auth, u.email); r("Te mandamos un email para elegir una contraseña nueva."); } catch (e) { r(ERR[e.code] || "No se pudo: " + e.code); } };
    const np = $("cuNuevaOk"); if (np) np.onclick = async () => { const pw = $("cuNuevaP").value; if (pw.length < 6) return r("La contraseña tiene que tener al menos 6 caracteres."); try { await A.linkWithCredential(u, A.EmailAuthProvider.credential(u.email, pw)); r("Listo: ya podés entrar también con tu email y esa contraseña."); cuentaPintar(); } catch (e) { r(e.code === "auth/requires-recent-login" ? "Por seguridad, salí y volvé a entrar, y probá de nuevo." : ERR[e.code] || "No se pudo: " + e.code); } };
    $("cuDesc").onclick = () => {
      const datos = { app: "Nasper Capital", fecha: new Date().toISOString(), cuenta: { nombre: u.displayName || "", email: u.email || "", creada: u.metadata.creationTime },
        operaciones: window.__mia ? window.__mia.list().map(({ id, ...x }) => x) : [], bonos: window.__bonosLeer ? window.__bonosLeer() : [], efectivo: window.__efectivoTodo ? window.__efectivoTodo() : null };
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" })); a.download = "mis-datos-coco-borello-capital.json"; document.body.appendChild(a); a.click(); a.remove();
      r("Listo: se descargó el archivo con tus datos.");
    };
    $("cuBorrarOk").onclick = async () => {
      if ($("cuBorrarT").value.trim().toUpperCase() !== "BORRAR") return r("Escribí BORRAR para confirmar.");
      $("cuBorrarOk").disabled = true; r("Borrando tus datos…");
      try {
        for (const sub of ["posiciones", "dividendos", "bonos", "efectivo"]) { const q = await F.getDocs(F.collection(db, "users", u.uid, sub)); for (const d of q.docs) await F.deleteDoc(d.ref).catch(() => {}); }
        for (const c of ["suscripciones", "push", "bienvenida", "cuentas"]) await F.deleteDoc(F.doc(db, c, u.uid)).catch(() => {});
        await A.deleteUser(u);
        try { Object.keys(localStorage).filter((k) => k.includes(u.uid)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* nada */ }
        $("cuentaDlg").close(); location.reload();
      } catch (e) {
        $("cuBorrarOk").disabled = false;
        r(e.code === "auth/requires-recent-login" ? "Tus datos se borraron. Para borrar la cuenta, por seguridad, salí, volvé a entrar y tocá de nuevo «Borrar mi cuenta»." : "No se pudo terminar: " + (e.code || e.message));
      }
    };
  }
  $("cuentaBtn").onclick = () => { cuentaPintar(); const d = $("cuentaDlg"); $("cuMsg").textContent = ""; if (!d.open) d.showModal(); };

  // ---------- sesión ----------
  let unsub = null, unsubD = null, unsubS = null, unsubB = null, unsubE = null, current = null;
  A.onAuthStateChanged(auth, (u) => {
    current = u;
    if (unsub) { unsub(); unsub = null; }
    if (unsubD) { unsubD(); unsubD = null; }
    if (unsubB) { unsubB(); unsubB = null; }
    if (unsubE) { unsubE(); unsubE = null; }
    if (unsubS) { unsubS(); unsubS = null; }
    $("miaAuth").hidden = !!u;
    $("miaApp").hidden = !u;
    if (!u) {
      window.__auth = null;
      if (window.__nasperPriv) { window.__nasperPriv = null; window.__nasperPrivPut = null; if (window.__setNasperPriv) window.__setNasperPriv(); }
      window.__setMia && window.__setMia([]);
      window.__setDiv && window.__setDiv([]);
      window.__userEmail = null;
      window.__setSub && window.__setSub(undefined);
      { const lk = $("lock"); if (lk) lk.hidden = true; document.body.style.overflow = ""; } // sin sesión, sin candado
      ajustesCuenta(false);
      { const mb = $("prefMetricas"); if (mb) mb.hidden = true; }
      return;
    }
    localSafe.set(CACHE_K, keep() ? "1" : "0");
    $("whoName").textContent = u.displayName || u.email || "vos";
    ajustesCuenta(true);
    bienvenida(u);
    registrarUso(u);
    esAdmin(u);
    const col = F.collection(db, "users", u.uid, "posiciones");
    const colD = F.collection(db, "users", u.uid, "dividendos");
    const colB = F.collection(db, "users", u.uid, "bonos");
    const colE = F.collection(db, "users", u.uid, "efectivo");
    window.__auth = {
      uid: u.uid,
      put: (id, o) => F.setDoc(F.doc(col, id), o),
      del: (id) => F.deleteDoc(F.doc(col, id)),
      putDiv: (id, o) => F.setDoc(F.doc(colD, id), o),
      saveSub: (o) => F.setDoc(F.doc(db, "suscripciones", u.uid), o),
      savePush: (o) => F.setDoc(F.doc(db, "push", u.uid), o),
      delPush: () => F.deleteDoc(F.doc(db, "push", u.uid)),
      delDiv: (id) => F.deleteDoc(F.doc(colD, id)),
      putBono: (id, o) => F.setDoc(F.doc(colB, id), o),
      delBono: (id) => F.deleteDoc(F.doc(colB, id)),
      putEf: (mon, o) => F.setDoc(F.doc(colE, mon), o),
      // métricas: la primera vez que carga un archivo del broker (solo la fecha, sin datos de la cartera)
      importo: () => { const k = "cc.imp." + u.uid; if (localSafe.get(k)) return; F.setDoc(F.doc(db, "cuentas", u.uid), { imp: fechaAR() }, { merge: true }).then(() => localSafe.set(k, "1")).catch(() => {}); },
    };
    const tm = setTimeout(() => { $("mMsg").textContent = "Tarda en cargar tu cartera… revisá tu conexión."; }, 10000);
    unsub = F.onSnapshot(col, (s) => {
      clearTimeout(tm);
      window.__setMia && window.__setMia(s.docs.map((d) => ({ id: d.id, data: d.data() })));
      marcarCartera(u, s.size);
    }, (e) => { clearTimeout(tm); $("mMsg").textContent = "No se pudo leer tu cartera: " + (e.code || e.message); });
    // dividendos cobrados (importados del broker). Si las reglas viejas no lo permiten, se ignora sin romper nada.
    window.__userEmail = u.email || null;
    window.__userEmailOk = !!u.emailVerified; // el resumen por email solo se activa con el email confirmado
    unsubS = F.onSnapshot(F.doc(db, "suscripciones", u.uid), (d) => { window.__setSub && window.__setSub(d.exists() ? d.data() : null); }, () => { window.__setSub && window.__setSub(null); });
    unsubD = F.onSnapshot(colD, (s) => { window.__setDiv && window.__setDiv(s.docs.map((d) => ({ id: d.id, data: d.data() }))); }, () => {});
    // bonos y ON (renta fija): en la cuenta, así se ven en todos tus dispositivos. Si las reglas todavía no lo permiten,
    // se siguen guardando solo en este dispositivo, sin romper nada.
    unsubB = F.onSnapshot(colB, (s) => { window.__setBonos && window.__setBonos(s.docs.map((d) => d.data())); }, () => { window.__bonosNube = false; });
    // efectivo en la cuenta del broker (pesos y dólares): si las reglas todavía no lo permiten, queda en este dispositivo
    unsubE = F.onSnapshot(colE, (s) => { window.__setEfectivo && window.__setEfectivo(s.docs.map((d) => d.data())); }, () => {});
    bioUI();
    maybeLock();
  });

  // ---------- huella / cara (WebAuthn del propio celular) ----------
  // Es un candado de este dispositivo: la sesión sigue abierta y para ver Mi cartera
  // se pide la huella o la cara (o el PIN del teléfono, según cómo lo tengas configurado).
  const bioKey = () => current && "cc.bio." + current.uid;
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const rnd = () => crypto.getRandomValues(new Uint8Array(32));
  let bioOK = false;
  try { bioOK = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { bioOK = false; }

  function bioUI() {
    const b = $("bioBtn");
    if (!bioOK || !current || !keep()) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = localSafe.get(bioKey()) ? "Quitar el desbloqueo al abrir la app" : "Pedir huella o desbloqueo del celular al abrir la app";
  }
  $("keep").addEventListener("change", bioUI);
  $("bioBtn").onclick = async () => {
    if (localSafe.get(bioKey())) { localSafe.del(bioKey()); $("bioMsg").textContent = "Listo, la app ya no pide desbloqueo al abrirse."; bioUI(); return; }
    try {
      const cred = await navigator.credentials.create({ publicKey: {
        challenge: rnd(),
        rp: { name: "Nasper Capital" },
        user: { id: new TextEncoder().encode(current.uid).slice(0, 64), name: current.email || current.uid, displayName: current.displayName || current.email || "Usuario" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60000,
      } });
      localSafe.set(bioKey(), b64(cred.rawId));
      sessionStorageSafe.set("cc.unlocked", current.uid);
      // un solo candado por celular: si había otra cuenta con candado en este dispositivo, se reemplaza
      try { Object.keys(localStorage).filter((k) => k.startsWith("cc.bio.") && k !== bioKey()).forEach((k) => localStorage.removeItem(k)); } catch (er) { /* nada */ }
      $("bioMsg").textContent = "Listo: cada vez que abras la app te va a pedir la huella, la cara o el desbloqueo de tu celular.";
    } catch (e) { $("bioMsg").textContent = "No se activó la huella" + (e && e.name === "NotAllowedError" ? " (cancelado)." : ": " + (e && e.message || e)); }
    bioUI();
  };

  // el candado es uno solo, al abrir la app (ver candado() arriba); acá solo se revisa si cambió la cuenta
  function maybeLock() { candado(); }
  window.__salir = () => salir();
}


function demo() {
  const ops = [
    ["AAPL", "2025-02-10", 228.5, 6], ["MSFT", "2025-03-14", 388.2, 4], ["NVDA", "2025-04-22", 98.4, 25], ["GOOGL", "2025-05-12", 158.9, 10],
    ["MELI", "2025-06-18", 2410, 1], ["KO", "2025-07-08", 70.1, 20], ["SPY", "2025-08-05", 627.4, 4], ["AMZN", "2025-09-15", 228.1, 8],
    ["VIST", "2025-10-20", 41.3, 30], ["GGAL", "2026-01-12", 52.6, 25], ["AVGO", "2026-03-03", 318.4, 5], ["META", "2026-06-09", 690.2, 3],
  ];
  const lista = ops.map(([t, f, px, q], i) => ({ id: "demo" + i, data: { t, f, px, q, ...(i % 3 === 2 ? { c: "Cocos" } : {}) } }));
  lista.push({ id: "demoV", data: { t: "TSLA", f: "2025-04-07", px: 233.3, q: 5, fv: "2025-12-15", pv: 468.1 } }); // una venta con ganancia
  const go = () => {
    if (!window.__setMia) return setTimeout(go, 50);
    try { localStorage.setItem("cc.tour.demo", "1"); } catch (e) { /* nada */ }
    window.__auth = { uid: "demo", demo: true, put: async () => {}, del: async () => {}, putDiv: async () => {}, delDiv: async () => {}, saveSub: async () => {} };
    // bonos de ejemplo (solo en este dispositivo, no se guarda nada en la nube): soberanos en dólares, una ON y bonos en pesos
    try { localStorage.setItem("cc.bonos.demo", JSON.stringify([{ t: "AL30D", vn: 1500, pc: 52.4 }, { t: "GD35D", vn: 800, pc: 61.9 }, { t: "AE38D", vn: 600, pc: 60.1 }, { t: "MGCTD", vn: 2000, pc: 96.5 }, { t: "DICP", vn: 4000, pc: 41500, g: 1, mon: "ARS" }, { t: "TZX27", vn: 50000, pc: 380, g: 1, mon: "ARS" }])); } catch (e) { /* sin almacenamiento */ }
    window.__userEmail = null;
    $("miaAuth").hidden = true; $("miaApp").hidden = false;
    const w = $("whoName"); if (w) w.textContent = "cartera de ejemplo";
    const out = $("outBtn"); if (out) out.onclick = () => { location.href = location.pathname; };
    const cb = $("cuentaBtn"); if (cb) cb.hidden = true; // sin cuenta real, no hay "Mi cuenta"
    const pc = $("prefCu"); if (pc) { pc.hidden = false; $("prefCuenta").hidden = true; $("prefSalir").textContent = "Salir del modo demo"; $("prefSalir").onclick = () => { location.href = location.pathname; }; }
    window.__setMia(lista);
    const b = document.createElement("div"); b.className = "demo-bar"; b.setAttribute("role", "status");
    b.innerHTML = 'Modo demo: cartera de ejemplo, no es real <a href="' + location.pathname + '">Salir</a>';
    document.body.appendChild(b);
  };
  go();
}

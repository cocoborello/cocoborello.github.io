// Inicio de sesión (Firebase Auth), Mi cartera en Firestore y desbloqueo con huella.
import { FB_CONFIG, LOGIN } from "./firebase-config.js?v=202612022340";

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
    "auth/unauthorized-domain": "Falta autorizar este sitio en Firebase (avisale a Coco).",
    "auth/operation-not-allowed": "Esta forma de entrar todavía no está activada (avisale a Coco).",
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

  // ---------- sesión ----------
  let unsub = null, unsubD = null, unsubS = null, unsubB = null, current = null;
  A.onAuthStateChanged(auth, (u) => {
    current = u;
    if (unsub) { unsub(); unsub = null; }
    if (unsubD) { unsubD(); unsubD = null; }
    if (unsubB) { unsubB(); unsubB = null; }
    if (unsubS) { unsubS(); unsubS = null; }
    $("miaAuth").hidden = !!u;
    $("miaApp").hidden = !u;
    if (!u) {
      window.__auth = null;
      window.__setMia && window.__setMia([]);
      window.__setDiv && window.__setDiv([]);
      window.__userEmail = null;
      window.__setSub && window.__setSub(undefined);
      hideLock();
      return;
    }
    localSafe.set(CACHE_K, keep() ? "1" : "0");
    $("whoName").textContent = u.displayName || u.email || "vos";
    const col = F.collection(db, "users", u.uid, "posiciones");
    const colD = F.collection(db, "users", u.uid, "dividendos");
    const colB = F.collection(db, "users", u.uid, "bonos");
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
    };
    const tm = setTimeout(() => { $("mMsg").textContent = "Tarda en cargar tu cartera… revisá tu conexión."; }, 10000);
    unsub = F.onSnapshot(col, (s) => {
      clearTimeout(tm);
      window.__setMia && window.__setMia(s.docs.map((d) => ({ id: d.id, data: d.data() })));
    }, (e) => { clearTimeout(tm); $("mMsg").textContent = "No se pudo leer tu cartera: " + (e.code || e.message); });
    // dividendos cobrados (importados del broker). Si las reglas viejas no lo permiten, se ignora sin romper nada.
    window.__userEmail = u.email || null;
    window.__userEmailOk = !!u.emailVerified; // el resumen por email solo se activa con el email confirmado
    unsubS = F.onSnapshot(F.doc(db, "suscripciones", u.uid), (d) => { window.__setSub && window.__setSub(d.exists() ? d.data() : null); }, () => { window.__setSub && window.__setSub(null); });
    unsubD = F.onSnapshot(colD, (s) => { window.__setDiv && window.__setDiv(s.docs.map((d) => ({ id: d.id, data: d.data() }))); }, () => {});
    // bonos y ON (renta fija): en la cuenta, así se ven en todos tus dispositivos. Si las reglas todavía no lo permiten,
    // se siguen guardando solo en este dispositivo, sin romper nada.
    unsubB = F.onSnapshot(colB, (s) => { window.__setBonos && window.__setBonos(s.docs.map((d) => d.data())); }, () => { window.__bonosNube = false; });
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
        rp: { name: "Coco Borello Capital" },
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
    window.__setMia(lista);
    const b = document.createElement("div"); b.className = "demo-bar"; b.setAttribute("role", "status");
    b.innerHTML = 'Modo demo: cartera de ejemplo, no es real <a href="' + location.pathname + '">Salir</a>';
    document.body.appendChild(b);
  };
  go();
}

import { $, mem, Muelle, pulsable } from "./base.js";
import { ICONOS } from "./iconos.js";
import { iniciarFoco } from "./pomodoro.js";
import { iniciarEnchufes, pintarEnchufes } from "./enchufes.js";
import { leerCalendario, leerFechas, periodo, vigente, describir, hora, diaLargo, mayus, numDia, partes } from "./entregas.js";

const anfitrion = location.hostname;
const REPO = `${anfitrion.endsWith(".github.io") ? anfitrion.split(".")[0] : "demo"}/panel-datos`;
const API = `https://api.github.com/repos/${REPO}`;

/* ---------- Reloj ---------- */
function reloj() {
  const ahora = Date.now();
  $("hora").textContent = hora(ahora);
  $("fecha").textContent = mayus(diaLargo(ahora));
  $("periodo").textContent = periodo(mem.get("periodos") ?? [], ahora);
  pintarTiempo(); pintarLista(); pintarEstado();
  // Desplaza el panel un par de píxeles cada minuto para no marcar la pantalla.
  const k = Math.floor(ahora / 60000);
  $("panel").style.transform = `translate(${[0, 2, 3, 2, 0, -2, -3, -2][k % 8]}px, ${[0, 1, 2, 1, 0, -1][k % 6]}px)`;
  clearTimeout(reloj.id);
  reloj.id = setTimeout(reloj, 60000 - (ahora % 60000) + 30);
}

/* ---------- Tiempo en Madrid ---------- */
const CIELO = [[0, "despejado", "sol"], [1, "casi despejado", "sol"], [2, "algo nuboso", "solnube"], [3, "nublado", "nube"], [48, "niebla", "nube"], [57, "llovizna", "lluvia"], [67, "lluvia", "lluvia"], [77, "nieve", "nieve"], [82, "chubascos", "lluvia"], [86, "nieve", "nieve"], [99, "tormenta", "lluvia"]];
async function pedirTiempo() {
  const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=40.4168&longitude=-3.7038&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FMadrid&forecast_days=1", { cache: "no-store" });
  if (!r.ok) throw new Error("tiempo");
  const j = await r.json();
  mem.set("tiempo", { at: Date.now(), t: Math.round(j.current.temperature_2m), c: j.current.weather_code, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]) });
}
function pintarTiempo() {
  const w = mem.get("tiempo"), ahora = Date.now(), vale = w && numDia(w.at) === numDia(ahora);
  $("tiempo").hidden = !vale;
  if (!vale) return;
  // La temperatura actual solo se enseña mientras lo es.
  const fresca = ahora - w.at < 7200000;
  $("cielo").innerHTML = ICONOS[CIELO.find(([c]) => w.c <= c)?.[2] ?? "nube"];
  $("grados").textContent = fresca ? `${w.t}°` : `${w.max}°`;
  $("tiempo-texto").textContent = fresca ? `${mayus(CIELO.find(([c]) => w.c <= c)?.[1] ?? "nubes")}, máx. ${w.max}° mín. ${w.min}°` : `Máxima de hoy, mínima ${w.min}°`;
}

/* ---------- Lista de entregas ---------- */
const crear = (tag, clase, texto) => { const x = document.createElement(tag); if (clase) x.className = clase; if (texto !== undefined) x.textContent = texto; return x; };
let firma = "";
export function pendientes(ahora = Date.now()) {
  const hechas = new Set(mem.get("hechas") ?? []);
  return [...(mem.get("entregas") ?? []), ...(mem.get("examenes") ?? [])].sort((a, b) => a.at - b.at)
    .filter((e) => vigente(e, ahora)).map((e) => ({ ...e, ...describir(e, ahora), hecha: hechas.has(e.id) }));
}
function pintarLista(entrar = false) {
  const todas = pendientes();
  const orden = [...todas.filter((e) => !e.hecha), ...todas.filter((e) => e.hecha)];
  const nueva = JSON.stringify(orden);
  if (nueva === firma && !entrar) return pintarVacio(orden);
  firma = nueva;
  const foco = document.activeElement?.dataset?.id;
  $("lista").replaceChildren(...orden.map((e, i) => {
    const li = crear("li"), b = crear("button", ["fila", e.tipo, e.hecha && "hecha", e.urge && !e.hecha && "urge"].filter(Boolean).join(" "));
    b.type = "button"; b.dataset.id = e.id; b.setAttribute("aria-pressed", e.hecha);
    const hoja = crear("span", "hoja-dia");
    if (e.hecha) hoja.innerHTML = ICONOS.hecho;
    else hoja.append(crear("small", "", e.mes), crear("b", "", e.dia));
    const cuerpo = crear("span", "cuerpo-fila");
    cuerpo.append(crear("strong", "", e.nombre), crear("span", "", e.hecha ? (e.tipo === "entrega" ? "Entregada" : "Hecho") : e.detalle));
    if (e.lugar && !e.hecha) cuerpo.append(crear("span", "", e.lugar));
    b.append(hoja, cuerpo);
    if (!e.hecha) { const c = crear("span", "faltan"); c.append(crear("b", "", e.n), crear("small", "", e.unidad)); b.append(c); }
    if (entrar) { const m = new Muelle(1, (x) => { li.style.opacity = String(1 - x); li.style.transform = x ? `translateY(${x * 14}px)` : ""; }); m.pintar(1); setTimeout(() => m.a(0, { respuesta: 0.45 }), Math.min(i, 5) * 45); }
    pulsable(b, 0.975);
    b.addEventListener("click", () => {
      const h = new Set(mem.get("hechas") ?? []);
      h.has(e.id) ? h.delete(e.id) : h.add(e.id);
      mem.set("hechas", [...h]); pintarLista();
    });
    li.append(b); return li;
  }));
  if (foco) [...$("lista").querySelectorAll("button")].find((b) => b.dataset.id === foco)?.focus();
  pintarVacio(orden);
}
function pintarVacio(orden) {
  const quedan = orden.filter((e) => !e.hecha).length;
  let s = "";
  if (!listoParaUsar()) s = "Conecta el panel en Ajustes para traer tus entregas de Moodle.";
  else if (!mem.get("sincronizado")) s = "Pulsa Sincronizar para traer tus entregas de Moodle.";
  else if (!quedan) s = "No te queda nada pendiente.";
  else if (orden.length === 1) s = "No hay nada más en tu calendario de Moodle.";
  $("vacio").textContent = s; $("vacio").hidden = !s;
}

/* ---------- Estado ---------- */
let aviso = null;
function avisar(texto, mal = false) {
  aviso = { texto, mal }; pintarEstado();
  clearTimeout(avisar.id);
  if (!mal) avisar.id = setTimeout(() => { aviso = null; pintarEstado(); }, 10000);
}
function pintarEstado() {
  const at = mem.get("sincronizado");
  let s = "Sin sincronizar", mal = false;
  if (aviso) ({ texto: s, mal } = aviso);
  else if (at) {
    const d = numDia(Date.now()) - numDia(at);
    s = d === 0 ? `Actualizado a las ${hora(at)}` : d === 1 ? `Actualizado ayer, ${hora(at)}` : `Hace ${d} días que no sincronizas`;
  }
  if ($("estado").textContent !== s) $("estado").textContent = s;
  $("estado").classList.toggle("mal", mal);
}

/* ---------- Sincronizar ---------- */
const FALLOS = {
  sin_enlace: "Falta el enlace de Moodle en GitHub (secreto MOODLE_ICS_URL).",
  enlace_mal: "El enlace guardado en GitHub no es el del calendario de Moodle.",
  enlace_caducado: "Moodle ya no acepta el enlace. Genera otro y cámbialo en GitHub.",
  moodle_no_responde: "Moodle no responde. Prueba dentro de un rato.",
  clave: "GitHub no acepta la clave. Crea otra y guárdala en Ajustes.",
  permiso: "A la clave le falta permiso para panel-datos.",
  tarda: "GitHub está tardando demasiado. Prueba dentro de un rato.",
  sin_red: "Sin conexión. Se mantienen las últimas entregas.",
  portapapeles: "No se ha podido leer lo copiado. Pégalo en Ajustes.",
  no_calendario: "Lo copiado no es el calendario de Moodle. Revisa el atajo.",
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const modo = () => mem.get("modo") ?? "github";
const listoParaUsar = () => modo() === "atajos" || !!mem.get("clave");
let ocupado = false, porPegar = false;

function gh(ruta, opciones = {}) {
  return fetch(API + ruta, { cache: "no-store", ...opciones, headers: { Accept: "application/vnd.github.raw+json", Authorization: `Bearer ${mem.get("clave")}`, ...opciones.headers } })
    .catch(() => { throw new Error("sin_red"); });
}
async function leerPorGitHub() {
  const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const r = await gh("/actions/workflows/sincronizar.yml/dispatches", { method: "POST", headers: { Accept: "application/vnd.github+json" }, body: JSON.stringify({ ref: "main", inputs: { id } }) });
  if (r.status === 401) throw new Error("clave");
  if (!r.ok) throw new Error("permiso");
  const tope = Date.now() + 150000;
  await espera(6000);
  while (Date.now() < tope) {
    const d = await gh("/contents/entregas.json?ref=main").catch(() => null);
    if (d?.ok) {
      const j = await d.json().catch(() => null);
      if (j?.id === id) { if (j.error) throw new Error(j.error); return j.ics; }
    }
    await espera(3000);
  }
  throw new Error("tarda");
}
async function traerFechas() {
  if (!mem.get("clave")) return;
  const r = await gh("/contents/fechas.json?ref=main");
  if (!r.ok) return;
  const { examenes, periodos } = leerFechas(await r.json());
  mem.set("examenes", examenes); mem.set("periodos", periodos); reloj();
}
function guardar(ics) {
  const lista = leerCalendario(ics);
  const antes = mem.get("entregas"), clave = (e) => `${e.id}|${e.at}|${e.titulo}`;
  const previas = new Set((antes ?? []).map(clave));
  const nuevas = lista.filter((e) => vigente(e, Date.now()) && !previas.has(clave(e))).length;
  mem.set("entregas", lista); mem.set("sincronizado", Date.now());
  mem.set("hechas", (mem.get("hechas") ?? []).filter((id) => [...lista, ...(mem.get("examenes") ?? [])].some((e) => e.id === id)));
  aviso = null; pintarLista(true); $("lista").scrollTop = 0;
  avisar(!antes ? "Entregas al día" : nuevas === 0 ? "Sin cambios en Moodle" : nuevas === 1 ? "1 entrega nueva o cambiada" : `${nuevas} entregas nuevas o cambiadas`);
}
function boton() {
  const b = $("sincronizar");
  $("sincronizar-texto").textContent = ocupado ? `Leyendo, ${Math.round((Date.now() - ocupado) / 1000)} s` : porPegar ? "Pegar" : "Sincronizar";
  b.setAttribute("aria-busy", !!ocupado);
}
async function sincronizar() {
  if (ocupado) return;
  if (!listoParaUsar()) return abrirHoja();
  if (modo() === "atajos" && !porPegar) {
    porPegar = Date.now(); boton();
    pedirTiempo().then(pintarTiempo, () => {});
    location.href = "shortcuts://run-shortcut?name=" + encodeURIComponent("Sincronizar Moodle");
    return;
  }
  // El portapapeles hay que pedirlo dentro del mismo toque.
  const lectura = porPegar ? Promise.resolve(navigator.clipboard?.readText?.()).then((t) => { if (!t) throw 0; return t; }).catch(() => { throw new Error("portapapeles"); }) : leerPorGitHub();
  if (!porPegar) pedirTiempo().then(pintarTiempo, () => {});
  const fechas = traerFechas().catch(() => {});
  porPegar = false; ocupado = Date.now(); boton();
  const cuenta = setInterval(boton, 1000);
  try { const ics = await lectura; await fechas; guardar(ics); }
  catch (e) { avisar(FALLOS[e.message] ?? "No se ha podido sincronizar. Prueba otra vez.", true); }
  finally { clearInterval(cuenta); ocupado = false; boton(); pintarEstado(); }
}
$("sincronizar").addEventListener("click", sincronizar);

/* ---------- Hoja de ajustes: sube desde abajo, se arrastra y se puede agarrar a mitad de camino ---------- */
const hoja = $("hoja"), velo = $("velo");
let alto = 1;
const mHoja = new Muelle(1, (y) => { hoja.style.transform = `translateY(${y * 100}%)`; velo.style.opacity = String(Math.max(0, Math.min(1, 1 - y)) * 0.6); });
mHoja.escala = 0.5;
function abrirHoja() {
  hoja.hidden = velo.hidden = false; alto = hoja.offsetHeight;
  $("panel").inert = true; pintarAjustes();
  mHoja.a(0, { respuesta: 0.38 }); $("cerrar").focus({ preventScroll: true });
}
function cerrarHoja(v) {
  $("panel").inert = false; document.activeElement?.blur?.();
  mHoja.a(1, { v, respuesta: 0.34, fin: () => { hoja.hidden = velo.hidden = true; } });
  $("ajustes").focus({ preventScroll: true });
}
$("ajustes").addEventListener("click", abrirHoja);
$("cerrar").addEventListener("click", () => cerrarHoja());
velo.addEventListener("click", () => cerrarHoja());
addEventListener("keydown", (e) => { if (e.key === "Escape" && !hoja.hidden) cerrarHoja(); });
{
  let agarre = null, rastro = [];
  const asa = $("asa");
  asa.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    asa.setPointerCapture(e.pointerId); mHoja.pon(mHoja.x); alto = hoja.offsetHeight;
    agarre = e.clientY - mHoja.x * alto; rastro = [[e.timeStamp, e.clientY]];
  });
  asa.addEventListener("pointermove", (e) => {
    if (agarre === null) return;
    let y = e.clientY - agarre;
    if (y < 0) y = (y * alto * 0.55) / (alto + 0.55 * -y) * 0.25;
    mHoja.pon(y / alto); rastro.push([e.timeStamp, e.clientY]); if (rastro.length > 5) rastro.shift();
  });
  const soltar = () => {
    if (agarre === null) return; agarre = null;
    const [a, b] = [rastro[0], rastro.at(-1)], v = b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0;
    const destino = mHoja.x * alto + ((v / 1000) * 0.998) / 0.002 * 0.4;
    destino > alto / 2 ? cerrarHoja(v / alto) : mHoja.a(0, { v: v / alto, respuesta: 0.35, amortigua: 0.85 });
  };
  asa.addEventListener("pointerup", soltar); asa.addEventListener("pointercancel", soltar);
}
function pintarAjustes() {
  for (const b of document.querySelectorAll("[data-modo]")) { const s = b.dataset.modo === modo(); b.setAttribute("aria-checked", s); b.tabIndex = s ? 0 : -1; }
  for (const v of document.querySelectorAll("[data-vista]")) v.hidden = v.dataset.vista !== modo();
  $("crear").href = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Panel iPhone X", description: "Sincronizar entregas de Moodle", target_name: REPO.split("/")[0], expires_in: "300", contents: "read", actions: "write" });
  $("clave").placeholder = mem.get("clave") ? "Clave guardada" : "github_pat_…";
  $("vm").placeholder = mem.get("vm") ? "Clave guardada" : "Pega aquí tu clave";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  $("aviso-inicio").hidden = !ios || navigator.standalone === true;
}
function ponerModo(m) { mem.set("modo", m); porPegar = false; boton(); pintarAjustes(); pintarLista(); pintarVacio(JSON.parse(firma || "[]")); }
for (const b of document.querySelectorAll("[data-modo]")) {
  b.addEventListener("click", () => ponerModo(b.dataset.modo));
  b.addEventListener("keydown", (e) => { if (e.key.startsWith("Arrow")) { ponerModo(modo() === "github" ? "atajos" : "github"); document.querySelector("[data-modo][aria-checked=true]").focus(); } });
}
$("form-clave").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("clave").value.trim();
  if (!/^(github_pat_|ghp_)\w{20,}$/.test(v)) { $("clave-ayuda").textContent = "Esa clave no está completa. Cópiala entera: empieza por github_pat_."; return; }
  mem.set("clave", v); $("clave").value = ""; $("clave-ayuda").textContent = "Clave guardada en este iPhone.";
  aviso = null; pintarEstado(); pintarLista(); cerrarHoja();
});
$("form-pegar").addEventListener("submit", (e) => {
  e.preventDefault();
  try { guardar($("pegado").value.replace(/ (?=(?:BEGIN|END|UID|SUMMARY|DESCRIPTION|CLASS|LAST-MODIFIED|DTSTAMP|DTSTART|DTEND|CATEGORIES|VERSION|PRODID|METHOD)[:;])/g, "\n")); $("pegado").value = ""; cerrarHoja(); }
  catch { avisar(FALLOS.no_calendario, true); cerrarHoja(); }
});
$("borrar").addEventListener("click", () => {
  for (const k of ["clave", "entregas", "examenes", "periodos", "hechas", "sincronizado", "tiempo", "vm", "enchufes", "encendidos"]) mem.del(k);
  aviso = null; firma = ""; pintarAjustes(); pintarEnchufes(); reloj(); $("clave-ayuda").textContent = "Borrado. Para usarlo otra vez, guarda una clave nueva.";
});

/* ---------- Pantalla en negro ---------- */
const negro = $("negro");
function apagarPantalla() {
  clearTimeout(negro.quita); negro.hidden = false; negro.offsetWidth; negro.classList.add("puesto"); negro.focus({ preventScroll: true });
}
function encenderPantalla() {
  if (!negro.classList.contains("puesto")) return;
  reloj(); actividad(); negro.classList.remove("puesto");
  // Sigue delante un instante para que ese toque no pulse nada de lo que hay debajo.
  negro.quita = setTimeout(() => { negro.hidden = true; $("apagar-pantalla").focus({ preventScroll: true }); }, 400);
}
$("apagar-pantalla").addEventListener("click", apagarPantalla);
negro.addEventListener("pointerdown", encenderPantalla);
negro.addEventListener("keydown", encenderPantalla);
document.addEventListener("panel:despierta", encenderPantalla);

/* ---------- Reposo y arranque ---------- */
function actividad() {
  document.body.classList.remove("reposo"); clearTimeout(actividad.id);
  actividad.id = setTimeout(() => { document.body.classList.add("reposo"); $("lista").scrollTop = 0; }, 45000);
}
addEventListener("pointerdown", () => { actividad(); if (!bloqueo) despierta(); }, { passive: true });
let bloqueo = null;
async function despierta() { try { bloqueo = await navigator.wakeLock?.request("screen"); bloqueo?.addEventListener("release", () => { bloqueo = null; }); } catch { bloqueo = null; } }
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (porPegar && Date.now() - porPegar > 600000) porPegar = false;
  boton(); reloj(); despierta();
});
for (const b of document.querySelectorAll(".primario, .secundario, .redondo")) pulsable(b);
iniciarFoco(pendientes);
iniciarEnchufes(avisar);
boton(); reloj(); actividad();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

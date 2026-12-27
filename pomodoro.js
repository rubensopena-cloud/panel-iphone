// Pomodoro a pantalla completa. Un anillo marca el tiempo que queda; el color dice si toca concentrarse o descansar.
import { $, mem, Muelle, pulsable, prepararSonido, sonar } from "./base.js";
import { hora, numDia } from "./entregas.js";

const MIN = 60000, POR_RONDA = 4;
const RITMOS = {
  25: { foco: 25, pausa: 5, larga: 20, para: "Para memorizar, repasar o cuando te cuesta arrancar" },
  50: { foco: 50, pausa: 10, larga: 30, para: "Para redactar o hacer trabajos, si 25 se te quedan cortos" },
  90: { foco: 90, pausa: 20, larga: 30, para: "Para tareas muy profundas; cuesta mantenerlo" },
};
const CALMA = ["Levántate y estira un poco", "Bebe agua y mira a lo lejos", "Deja el móvil y respira hondo", "Camina un par de minutos"];
const INICIAL = { fase: "listo", ritmo: 25, tema: null, serie: 0, fin: 0, queda: 0, total: 0 };
const leer = () => ({ ...INICIAL, ...mem.get("foco") });
const poner = (cambio) => { mem.set("foco", { ...leer(), ...cambio }); pintar(); };
const corto = (t) => t.split(":")[0].trim();
const rato = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
const reloj = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
let pendientes = () => [];
let abierta = false;

/* ---------- Cuentas ---------- */
const sesiones = () => mem.get("sesiones") ?? [];
const suma = (filtro) => sesiones().filter(filtro).reduce((t, s) => t + s.min, 0);
function apuntar(min) {
  if (min < 1) return;
  const e = leer(), limite = Date.now() - 90 * 86400000;
  mem.set("sesiones", [...sesiones().filter((s) => s.at > limite), { at: Date.now(), min, id: e.tema?.id ?? null }]);
}
const lunes = () => { const d = numDia(Date.now()); return d - ((d + 3) % 7); };
const hoyMin = () => suma((s) => numDia(s.at) === numDia(Date.now()));
const semanaMin = () => suma((s) => numDia(s.at) >= lunes());

/* ---------- Anillo ---------- */
const R = 136, VUELTA = 2 * Math.PI * R;
const arco = (el, desde, largo) => { el.style.strokeDasharray = `${Math.max(0, largo) * VUELTA} ${VUELTA}`; el.style.strokeDashoffset = String(-desde * VUELTA); el.style.opacity = largo > 0.0005 ? "1" : "0"; };
const mA = new Muelle(0, () => anillo()), mB = new Muelle(0, () => anillo()), mSep = new Muelle(1, () => anillo());
function anillo() {
  const s = 0.021 * mSep.x;
  arco($("arco"), s, mA.x - 2 * s); arco($("arco-pausa"), mA.x + s, mB.x > 0.012 ? Math.max(0.002, mB.x - 2 * s) : 0);
}

/* ---------- Pantalla ---------- */
const texto = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
function pintar() {
  const e = leer(), r = RITMOS[e.ritmo], ahora = Date.now();
  const resta = e.fin ? e.fin - ahora : e.queda;
  if (e.fin && resta <= 0) return terminarFase(e);
  const p = $("foco"), corre = e.fase === "foco" || e.fase === "pausa";
  p.dataset.fase = e.fase; p.dataset.color = e.fase === "pausa" || e.fase === "hecho" ? "descanso" : "foco";
  $("arco").setAttribute("stroke", p.dataset.color === "descanso" ? "url(#fresco)" : "url(#calido)");
  p.classList.toggle("parado", corre && !e.fin);
  for (const v of p.querySelectorAll("[data-ver]")) v.hidden = !v.dataset.ver.split(" ").includes(e.fase);

  if (e.fase === "listo") {
    // El anillo es una esfera de dos horas: así se ve de un vistazo cuánto dura cada ritmo.
    mSep.a(1); mA.a(r.foco / 120, { respuesta: 0.5, amortigua: 0.82 }); mB.a(r.pausa / 120, { respuesta: 0.5, amortigua: 0.82 });
    texto("cifra", String(r.foco)); texto("bajo-cifra", `y ${r.pausa} de descanso`);
    texto("para", r.para);
    texto("resumen", hoyMin() ? `Hoy ${rato(hoyMin())}, esta semana ${rato(semanaMin())}` : semanaMin() ? `Esta semana ${rato(semanaMin())}` : "Elige un ritmo y en qué vas a trabajar");
    for (const b of document.querySelectorAll("[data-ritmo]")) { const s = Number(b.dataset.ritmo) === Number(e.ritmo); b.setAttribute("aria-checked", s); b.tabIndex = s ? 0 : -1; }
    pintarTemas(e);
  } else if (corre) {
    mSep.a(0); mB.a(0); mA.a(resta / e.total, { respuesta: 0.6 });
    texto("cifra", reloj(resta)); texto("bajo-cifra", e.fin ? `hasta las ${hora(e.fin)}` : "en pausa");
    const larga = e.fase === "pausa" && e.serie % POR_RONDA === 0;
    texto("tema", e.fase === "foco" ? (e.tema ? corto(e.tema.t) : "Concentración") : larga ? "Descanso largo" : "Descanso");
    texto("lema", e.fase === "foco" ? `Después, ${(e.serie + 1) % POR_RONDA === 0 ? r.larga : r.pausa} minutos de descanso` : CALMA[e.serie % CALMA.length]);
    texto("pausar", e.fin ? "Pausar" : "Seguir"); texto("parar", e.fase === "foco" ? "Terminar" : "Saltar descanso");
  } else if (e.fase === "hecho") {
    mSep.a(0); mB.a(0); mA.a(1, { respuesta: 0.7, amortigua: 0.85 });
    texto("tema", "¡Bien hecho!"); texto("lema", `Llevas ${rato(hoyMin())} hoy${e.tema ? `, ${rato(suma((s) => s.id === e.tema.id))} en total con ${corto(e.tema.t)}` : ""}`);
    texto("descansar", `Descansar ${e.serie % POR_RONDA === 0 ? r.larga : r.pausa} min`);
  } else {
    mSep.a(0); mB.a(0); mA.a(1, { respuesta: 0.7 });
    texto("cifra", String(r.foco)); texto("bajo-cifra", "minutos");
    texto("tema", "¿Seguimos?"); texto("lema", e.tema ? `Con ${corto(e.tema.t)}, otros ${r.foco} minutos` : `Otros ${r.foco} minutos`);
  }
  const hechas = e.serie % POR_RONDA || (e.serie && (e.fase === "hecho" || e.fase === "pausa") ? POR_RONDA : 0);
  $("serie").setAttribute("aria-label", `${hechas} de ${POR_RONDA} sesiones hasta el descanso largo`);
  [...$("serie").children].forEach((x, i) => { x.className = i < hechas ? "si" : i === hechas && e.fase === "foco" ? "va" : ""; });

  // Tarjeta del panel
  texto("tarjeta-titulo", corre ? (e.fase === "foco" ? (e.tema ? corto(e.tema.t) : "Concentración") : "Descanso") : "Pomodoro");
  texto("tarjeta-texto", corre ? (e.fin ? `Quedan ${reloj(resta)}` : `En pausa, ${reloj(resta)}`) : e.fase === "hecho" ? "Sesión terminada" : hoyMin() ? `Hoy ${rato(hoyMin())}` : "Empezar");
  $("mini").style.strokeDasharray = `${(corre ? resta / e.total : 1) * 100} 100`;
  $("abrir-foco").dataset.color = e.fase === "pausa" ? "descanso" : "foco";

  clearTimeout(pintar.id);
  if (e.fin) pintar.id = setTimeout(pintar, (resta % 1000) + 12);
}
// Un festivo del calendario no es algo en lo que trabajar.
const estudiables = () => pendientes().filter((x) => !x.hecha && (["examen", "entrega"].includes(x.tipo) || /examen|parcial|prueba|trabajo/i.test(x.nombre)));
let firmaTemas = "";
function pintarTemas(e) {
  const lista = estudiables().map((x) => ({ id: x.id, t: x.nombre }));
  const firma = JSON.stringify([lista, e.tema?.id ?? null, sesiones().length]);
  if (firma === firmaTemas) return;
  firmaTemas = firma;
  $("temas").replaceChildren(...[...lista, { id: null, t: "Otra cosa" }].map((x) => {
    const b = document.createElement("button"), min = x.id ? suma((s) => s.id === x.id) : 0;
    b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", (e.tema?.id ?? null) === x.id);
    b.textContent = corto(x.t);
    if (min) { const c = document.createElement("span"); c.textContent = rato(min); b.append(c); }
    b.addEventListener("click", () => { poner({ tema: x.id ? x : null }); b.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); });
    return pulsable(b);
  }));
}

/* ---------- Fases: nada empieza solo, siempre decides tú ---------- */
function arrancar(fase, min) { prepararSonido(); poner({ fase, total: min * MIN, queda: min * MIN, fin: Date.now() + min * MIN }); calma(); }
function terminarFase(e) {
  document.dispatchEvent(new Event("panel:despierta"));
  if (e.fase === "foco") { apuntar(Math.round(e.total / MIN)); mem.set("foco", { ...e, fase: "hecho", fin: 0, queda: 0, serie: e.extra ? e.serie : e.serie + 1, extra: false }); sonar([523, 659, 784]); }
  else { mem.set("foco", { ...e, fase: "vuelve", fin: 0, queda: 0 }); sonar([784, 659]); }
  abrir(); pintar(); calma();
}
function alEmpezar() { mem.set("foco", { ...leer(), extra: false }); arrancar("foco", RITMOS[leer().ritmo].foco); }
const ACCIONES = {
  empezar: alEmpezar, otra: alEmpezar,
  descansar() { const e = leer(), r = RITMOS[e.ritmo]; arrancar("pausa", e.serie % POR_RONDA === 0 ? r.larga : r.pausa); },
  mas() { mem.set("foco", { ...leer(), extra: true }); arrancar("foco", 5); },
  pausar() { const e = leer(); prepararSonido(); poner(e.fin ? { fin: 0, queda: Math.max(1000, e.fin - Date.now()) } : { fin: Date.now() + e.queda }); },
  parar() {
    const e = leer();
    if (e.fase === "pausa") return poner({ fase: "vuelve", fin: 0, queda: 0 });
    const llevado = Math.floor((e.total - (e.fin ? e.fin - Date.now() : e.queda)) / MIN);
    apuntar(llevado); poner({ fase: "listo", fin: 0, queda: 0, serie: 0, extra: false });
  },
  acabar() { poner({ fase: "listo", fin: 0, queda: 0, serie: 0, extra: false }); }, dejar() { ACCIONES.acabar(); },
};

/* ---------- Abrir y cerrar: crece desde su tarjeta y vuelve a ella ---------- */
const mAbre = new Muelle(0, (k) => {
  const p = $("foco"), c = $("abrir-foco").getBoundingClientRect(), q = Math.max(0, 1 - k);
  p.style.clipPath = k >= 0.999 ? "none" : `inset(${c.top * q}px ${(innerWidth - c.right) * q}px ${(innerHeight - c.bottom) * q}px ${c.left * q}px round ${22 + 18 * k}px)`;
  $("foco-dentro").style.opacity = String(Math.max(0, Math.min(1, (k - 0.25) / 0.6)));
  $("foco-dentro").style.transform = k >= 0.999 ? "" : `scale(${0.94 + 0.06 * k})`;
});
function abrir() {
  if (abierta) return;
  abierta = true; $("foco").hidden = false; $("panel").inert = true;
  const e = leer();
  if (e.fase === "listo" && !e.tema) { const [x] = estudiables(); if (x) mem.set("foco", { ...e, tema: { id: x.id, t: x.nombre } }); }
  pintar(); mAbre.a(1, { respuesta: 0.42 }); $("foco").focus({ preventScroll: true }); calma();
}
function cerrar() {
  abierta = false; $("panel").inert = false; $("foco").classList.remove("calma");
  mAbre.a(0, { respuesta: 0.36, fin: () => { $("foco").hidden = true; } }); $("abrir-foco").focus({ preventScroll: true });
}
// Mientras corre, los botones se apagan solos para no distraer. Un toque los devuelve.
function calma() {
  $("foco").classList.remove("calma"); clearTimeout(calma.id);
  calma.id = setTimeout(() => { const e = leer(); if (abierta && e.fin) $("foco").classList.add("calma"); }, 7000);
}

export function iniciarFoco(lista) {
  pendientes = lista;
  for (const [id, f] of Object.entries(ACCIONES)) $(id).addEventListener("click", f);
  for (const b of document.querySelectorAll("[data-ritmo]")) {
    pulsable(b); b.addEventListener("click", () => poner({ ritmo: Number(b.dataset.ritmo) }));
    b.addEventListener("keydown", (ev) => {
      const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (!paso) return;
      const t = Object.keys(RITMOS); poner({ ritmo: Number(t[(t.indexOf(String(leer().ritmo)) + paso + t.length) % t.length]) });
      document.querySelector("[data-ritmo][aria-checked=true]").focus();
    });
  }
  pulsable($("abrir-foco"), 0.97).addEventListener("click", abrir);
  $("cerrar-foco").addEventListener("click", cerrar);
  $("foco").addEventListener("pointerdown", calma);
  addEventListener("keydown", (ev) => { if (ev.key === "Escape" && abierta) cerrar(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pintar(); });
  mSep.pon(1); pintar();
  if (["foco", "pausa", "hecho", "vuelve"].includes(leer().fase)) { abrir(); mAbre.pon(1); }
}

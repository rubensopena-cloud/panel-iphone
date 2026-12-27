// Enchufes: cada toque lanza una rutina de Alexa a través de Voice Monkey. La clave solo vive en este iPhone.
import { $, mem, pulsable } from "./base.js";

const API = "https://api-v3.voicemonkey.io";
const FALLOS = {
  clave: "Voice Monkey no acepta la clave. Revísala en Ajustes.",
  cupo: "Has gastado los usos gratis de Voice Monkey de este mes.",
  prisa: "Demasiados toques seguidos. Espera un poco.",
  sin_red: "Sin conexión. El enchufe no ha cambiado.",
  otro: "Voice Monkey no responde. Prueba otra vez.",
};
export const motivo = (e) => FALLOS[e?.message] ?? FALLOS.otro;

async function vm(ruta, cuerpo) {
  const cabeceras = { Authorization: `Bearer ${mem.get("vm")}` };
  if (cuerpo) cabeceras["Content-Type"] = "application/json";
  const r = await fetch(API + ruta, { method: cuerpo ? "POST" : "GET", cache: "no-store", headers: cabeceras, body: cuerpo && JSON.stringify(cuerpo) })
    .catch(() => { throw new Error("sin_red"); });
  const t = await r.text().catch(() => "");
  if (/QUOTA/i.test(t)) throw new Error("cupo");
  if (r.status === 401 || r.status === 403) throw new Error("clave");
  if (r.status === 429) throw new Error("prisa");
  if (!r.ok) throw new Error("otro");
  try { return JSON.parse(t); } catch { return {}; }
}

/* Empareja los disparadores por su nombre: «Encender X» y «Apagar X» forman el enchufe X.
   Si a X le falta el suyo, se apaga con «Apagar todo», que apaga los demás a la vez. */
export function emparejar(lista) {
  const m = new Map(); let todo = null;
  for (const d of lista ?? []) {
    if (d.capability && d.capability !== "routines") continue;
    const [, orden, nombre] = /^\s*(encender|apagar)\s+(.+?)\s*$/i.exec(d.name ?? "") ?? [];
    if (!orden) continue;
    if (/^todos?$/i.test(nombre)) { if (/apagar/i.test(orden)) todo = d.id; continue; }
    const k = nombre.toLowerCase(), e = m.get(k) ?? { nombre };
    e[orden.toLowerCase() === "encender" ? "on" : "off"] = d.id;
    m.set(k, e);
  }
  const todos = [...m.values()].map((e) => (!e.off && todo ? { ...e, off: todo, todo: true } : e));
  return { listos: todos.filter((e) => e.on && e.off), cojos: todos.filter((e) => !(e.on && e.off)) };
}
const juntar = (n) => new Intl.ListFormat("es", { type: "conjunction" }).format(n);
export async function buscarEnchufes() {
  const { listos, cojos } = emparejar((await vm("/devices")).data);
  mem.set("enchufes", listos); pintarEnchufes();
  if (cojos.length) return `Falta ${juntar(cojos.map((e) => `${e.on ? "«Apagar" : "«Encender"} ${e.nombre}»`))} en Voice Monkey.`;
  if (!listos.length) return "La clave vale, pero no hay disparadores que empiecen por Encender o Apagar.";
  return `Listo: ${juntar(listos.map((e) => e.nombre))}.`;
}

/* ---------- Botones ---------- */
const ICONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3v4.5M15 3v4.5M6.5 7.5h11v3.6a5.5 5.5 0 0 1-11 0zM12 16.6V21"/></svg>';
const ocupados = new Set();
const nota = {}; // Lo que dice cada botón justo después de tocarlo.
let decir = () => {}, dudas = null;

export function pintarEnchufes() {
  const lista = mem.get("vm") ? mem.get("enchufes") ?? [] : [], sueltos = lista.some((e) => e.todo), estados = mem.get("encendidos") ?? {}, caja = $("enchufes");
  caja.hidden = !lista.length; document.body.classList.toggle("con-enchufes", !!lista.length);
  caja.classList.toggle("ordenes", sueltos);
  if (sueltos) return pintarOrdenes(lista, caja);
  const firma = lista.map((e) => e.nombre).join("|");
  if (caja.dataset.firma !== firma) {
    caja.dataset.firma = firma;
    caja.replaceChildren(...lista.map((e) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "enchufe"; b.dataset.nombre = e.nombre; b.setAttribute("role", "switch");
      b.innerHTML = `<span class="ficha">${ICONO}</span><span class="dos"><strong></strong><span></span></span>`;
      b.addEventListener("click", () => tocar(e.nombre));
      return pulsable(b, 0.96);
    }));
  }
  for (const b of caja.children) {
    const n = b.dataset.nombre, on = !!estados[n], duda = dudas === n;
    b.setAttribute("aria-checked", on); b.setAttribute("aria-busy", ocupados.has(n)); b.classList.toggle("duda", duda);
    b.querySelector("strong").textContent = duda ? "¿Apagar?" : n;
    b.querySelector(".dos span").textContent = duda ? (lista.find((e) => e.nombre === n).todo ? "Se apaga todo" : "Toca otra vez") : n in estados ? (on ? "Encendido" : "Apagado") : "Encender";
  }
}
/* Con «Apagar todo» cada botón es una orden suelta. Alexa no avisa de los cambios, así que no se enseña un estado que podría ser falso. */
function pintarOrdenes(lista, caja) {
  const ordenes = [...lista.map((e) => ({ id: e.on, nombre: e.nombre, hace: "Encender" })), { id: lista.find((e) => e.todo).off, nombre: "Todo", hace: "Apagar" }];
  const firma = "o|" + ordenes.map((o) => o.id + o.nombre).join("|");
  if (caja.dataset.firma !== firma) {
    caja.dataset.firma = firma;
    caja.replaceChildren(...ordenes.map((o) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `orden ${o.hace === "Apagar" ? "apaga" : "enciende"}`; b.innerHTML = "<strong></strong><span></span>";
      b.addEventListener("click", () => mandar(o));
      return pulsable(b, 0.95);
    }));
  }
  ordenes.forEach((o, i) => {
    const b = caja.children[i], duda = dudas === o.id;
    b.classList.toggle("duda", duda); b.classList.toggle("hecha-ya", nota[o.id] === "Hecho"); b.setAttribute("aria-busy", ocupados.has(o.id));
    b.setAttribute("aria-label", duda ? "Confirmar apagar todo" : o.hace === "Apagar" ? "Apagar todo" : `Encender ${o.nombre}`);
    b.children[0].textContent = duda ? "¿Todo?" : o.nombre;
    b.children[1].textContent = duda ? "Confirmar" : ocupados.has(o.id) ? "Enviando" : nota[o.id] ?? o.hace;
  });
}
async function mandar(o) {
  if (ocupados.has(o.id)) return;
  if (o.hace === "Apagar" && dudas !== o.id) return dudar(o.id);
  dudar(null); delete nota[o.id]; ocupados.add(o.id); pintarEnchufes();
  try { await vm("/trigger", { device: o.id }); nota[o.id] = "Hecho"; setTimeout(() => { delete nota[o.id]; pintarEnchufes(); }, 2500); }
  catch (fallo) { decir(motivo(fallo), true); }
  finally { ocupados.delete(o.id); pintarEnchufes(); }
}
function dudar(n) {
  dudas = n; clearTimeout(dudar.id); pintarEnchufes();
  if (n) dudar.id = setTimeout(() => dudar(null), 4000);
}
async function tocar(nombre) {
  if (ocupados.has(nombre)) return;
  const e = (mem.get("enchufes") ?? []).find((x) => x.nombre === nombre), antes = mem.get("encendidos") ?? {};
  const encender = !antes[nombre];
  // Cortar los cargadores puede dejar al propio panel sin corriente, y «Apagar todo» afecta a más de uno: pide un segundo toque.
  if (!encender && (e.todo || /cargador/i.test(nombre)) && dudas !== nombre) return dudar(nombre);
  dudar(null); ocupados.add(nombre);
  const cambia = !encender && e.todo ? mem.get("enchufes").map((x) => x.nombre) : [nombre];
  mem.set("encendidos", { ...antes, ...Object.fromEntries(cambia.map((n) => [n, encender])) }); pintarEnchufes();
  try { await vm("/trigger", { device: encender ? e.on : e.off }); }
  catch (fallo) {
    const ahora = { ...mem.get("encendidos") };
    for (const n of cambia) if (n in antes) ahora[n] = antes[n]; else delete ahora[n];
    mem.set("encendidos", ahora); decir(motivo(fallo), true);
  } finally { ocupados.delete(nombre); pintarEnchufes(); }
}

export function iniciarEnchufes(avisar) {
  decir = avisar; pintarEnchufes();
  $("form-vm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const v = $("vm").value.trim(), nota = $("vm-ayuda"), previa = mem.get("vm");
    if (!v && !previa) { nota.textContent = "Pega primero la clave de Voice Monkey."; return; }
    if (/\s/.test(v)) { nota.textContent = "Esa clave no parece completa. Cópiala entera, sin espacios."; return; }
    if (v) mem.set("vm", v);
    nota.textContent = "Buscando tus enchufes…";
    try { nota.textContent = await buscarEnchufes(); $("vm").value = ""; $("vm").placeholder = "Clave guardada"; }
    catch (fallo) { if (v) previa ? mem.set("vm", previa) : mem.del("vm"); pintarEnchufes(); nota.textContent = fallo.message === "clave" ? "Voice Monkey no acepta esa clave. Cópiala otra vez." : fallo.message === "sin_red" ? "Sin conexión. Prueba otra vez." : motivo(fallo); }
  });
}

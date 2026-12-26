// Lee el calendario que exporta Moodle (formato iCalendar) y prepara cada entrega para el panel.
export const ZONA = "Europe/Madrid";
const DIA = 86400000;
const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONA, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export function partes(ms) {
  const p = {};
  for (const { type, value } of fmt.formatToParts(ms)) p[type] = Number(value);
  return { a: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute, s: p.second };
}
export const numDia = (ms) => { const p = partes(ms); return Date.UTC(p.a, p.m - 1, p.d) / DIA; };

function aUTC(a, m, d, h = 0, min = 0, s = 0) {
  const ref = Date.UTC(a, m - 1, d, h, min, s);
  const desfase = (t) => { const p = partes(t); return Date.UTC(p.a, p.m - 1, p.d, p.h, p.min, p.s) - t; };
  const t = ref - desfase(ref);
  return ref - desfase(t);
}

function fecha(valor) {
  const x = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(valor.trim());
  if (!x) return NaN;
  const n = x.slice(1, 7).map((v) => Number(v || 0));
  return x[7] === "Z" ? Date.UTC(n[0], n[1] - 1, n[2], n[3], n[4], n[5]) : aUTC(...n);
}

const texto = (v) => v.replace(/\\([nN,;\\])/g, (_, c) => (c === "n" || c === "N" ? " " : c)).replace(/\s+/g, " ").trim();

const REGLAS = [
  ["entrega", /^Vencimiento de (.+)$/i], ["entrega", /^(.+?) (?:se )?cierra$/i], ["entrega", /^(.+?) (?:is due|closes|should be completed)$/i],
  ["abre", /^(.+?) (?:se )?abre$/i], ["abre", /^(.+?) opens$/i],
];
function clasificar(resumen) {
  for (const [tipo, re] of REGLAS) { const x = re.exec(resumen); if (x) return { tipo, titulo: x[1] }; }
  return { tipo: "evento", titulo: resumen };
}

export function leerCalendario(crudo) {
  const inicio = String(crudo).indexOf("BEGIN:VCALENDAR");
  if (inicio < 0) throw new Error("no_calendario");
  const lineas = crudo.slice(inicio).replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const lista = [];
  let ev = null;
  for (const l of lineas) {
    if (l === "BEGIN:VEVENT") { ev = {}; continue; }
    if (l === "END:VEVENT") {
      const at = fecha(ev?.DTSTART ?? "");
      if (ev && ev.SUMMARY && Number.isFinite(at)) {
        const fin = fecha(ev.DTEND ?? "");
        lista.push({ id: ev.UID || ev.SUMMARY + at, at, fin: Number.isFinite(fin) ? Math.max(fin, at) : at, ...clasificar(texto(ev.SUMMARY)) });
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const c = l.indexOf(":");
    if (c > 0) { const k = l.slice(0, c).split(";")[0].toUpperCase(); if (!(k in ev)) ev[k] = l.slice(c + 1); }
  }
  return lista.sort((a, b) => a.at - b.at);
}

const medianoche = (ms) => { const p = partes(ms); return p.h === 0 && p.min === 0; };
const limite = (e) => (e.tipo === "entrega" && medianoche(e.at) ? e.at - 60000 : e.at);

// Exámenes y periodos del curso: vienen de fechas.json, en el repositorio privado, con hora de Madrid.
const local = (s) => aUTC(...s.split(/[-T:]/).map(Number));
export function leerFechas(j) {
  const examenes = (j.examenes ?? []).map((x) => ({ id: x.id, tipo: "examen", titulo: x.titulo, at: local(x.inicio), fin: local(x.fin), aula: x.aula }));
  if (examenes.some((e) => !Number.isFinite(e.at) || !Number.isFinite(e.fin))) throw new Error("fechas");
  return { examenes, periodos: j.periodos ?? [] };
}
export function periodo(periodos, ahora) {
  const p = partes(ahora), dos = (n) => String(n).padStart(2, "0"), hoy = `${p.a}-${dos(p.m)}-${dos(p.d)}`;
  const x = periodos.find((q) => q.desde <= hoy && hoy <= q.hasta);
  if (!x) return "";
  if (x.desde === x.hasta) return x.texto;
  return x.hasta === hoy ? `${x.texto}, último día` : `${x.texto} hasta el ${fMes.format(local(x.hasta + "T12:00"))}`;
}

export function vigente(e, ahora) {
  if (e.tipo === "examen") return e.fin > ahora;
  if (e.tipo === "entrega" || e.tipo === "abre") return e.at > ahora;
  return e.fin > ahora || numDia(e.at) >= numDia(ahora);
}

const f = (o) => new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, ...o });
const fDia = f({ weekday: "long", day: "numeric", month: "long" });
const fMes = f({ day: "numeric", month: "long" });
const fHora = f({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const hora = (ms) => fHora.format(ms);
const alas = (ms) => { const p = partes(ms); return `${p.h === 1 ? "a la" : "a las"} ${p.h}:${String(p.min).padStart(2, "0")}`; };
export const diaLargo = (ms) => fDia.format(ms).replace(",", "");
export const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const fSemana = f({ weekday: "long" });
const fMesCorto = f({ month: "short" });
const DE_EXAMEN = /^examen de /i;

// Una entrega «el día 13 a las 00:00» se acaba en realidad la noche del 12: así se cuenta y así se escribe.
export function describir(e, ahora) {
  const lim = limite(e);
  const dias = numDia(lim) - numDia(ahora);
  const queda = e.at - ahora;
  let n, unidad;
  if (dias >= 1) [n, unidad] = [String(dias), dias === 1 ? "día" : "días"];
  else if (queda >= 3600000) [n, unidad] = [String(Math.floor(queda / 3600000)), "h"];
  else if (queda > 0) [n, unidad] = [String(Math.max(1, Math.floor(queda / 60000))), "min"];
  else [n, unidad] = [e.tipo === "examen" ? "Ahora" : "Hoy", ""];
  const semana = dias === 0 ? " hoy" : dias === 1 ? " mañana" : (dias < 7 ? " el " : ", ") + fSemana.format(lim);
  const sinHora = medianoche(e.at);
  let detalle;
  if (e.tipo === "entrega") detalle = `Entrega${semana} hasta las ${hora(lim).replace(/^0/, "")}`;
  else if (e.tipo === "examen") detalle = `Examen${semana} ${alas(e.at)}`;
  else if (e.tipo === "abre") detalle = `Se abre${semana.replace(/^, /, " el ")} ${alas(e.at)}`;
  else detalle = mayus(semana.replace(/^(?:, | el | )/, "")) + (sinHora ? ", todo el día" : ` ${alas(e.at)}`);
  return {
    n, unidad, detalle, dias, urge: dias <= 3,
    lugar: e.aula ? `Aula\u00a0${e.aula.replace(/-/g, "\u2011")}` : "",
    nombre: e.tipo === "examen" ? mayus(e.titulo.replace(DE_EXAMEN, "")) : e.titulo,
    dia: String(partes(lim).d), mes: fMesCorto.format(lim).replace(".", "").slice(0, 3),
  };
}

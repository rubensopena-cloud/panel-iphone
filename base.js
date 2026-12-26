// Piezas comunes: memoria, muelles, botones y sonido.
export const $ = (id) => document.getElementById(id);
export const quieto = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- Memoria del iPhone ---------- */
const ram = {};
export const mem = {
  get(k) { try { const v = localStorage.getItem("panel:" + k); return v === null ? ram[k] ?? null : JSON.parse(v); } catch { return ram[k] ?? null; } },
  set(k, v) { ram[k] = v; try { localStorage.setItem("panel:" + k, JSON.stringify(v)); } catch { /* sin almacenamiento: dura lo que la sesión */ } },
  del(k) { delete ram[k]; try { localStorage.removeItem("panel:" + k); } catch { /* igual */ } },
};

/* ---------- Muelle: parte del valor actual y conserva la velocidad ---------- */
export class Muelle {
  constructor(x, pintar) { this.x = x; this.v = 0; this.meta = x; this.pintar = pintar; this.id = 0; }
  a(meta, { v, respuesta = 0.35, amortigua = 1, fin } = {}) {
    this.meta = meta; if (v !== undefined) this.v = v; this.fin = fin;
    const w = (2 * Math.PI) / respuesta;
    this.k = w * w; this.c = 2 * amortigua * w;
    if (quieto.matches) return this.pon(meta), fin?.();
    if (!this.id) { this.t = performance.now(); this.id = requestAnimationFrame((t) => this.paso(t)); }
  }
  pon(x) { cancelAnimationFrame(this.id); this.id = 0; this.x = x; this.v = 0; this.pintar(x); }
  paso(t) {
    let dt = Math.min(0.05, (t - this.t) / 1000); this.t = t;
    for (; dt > 0; dt -= 0.004) { const h = Math.min(dt, 0.004); this.v += (this.k * (this.meta - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    const cerca = Math.abs(this.meta - this.x);
    const escala = this.escala ?? 1;
    if (cerca < 0.001 * escala && Math.abs(this.v) < 0.01 * escala) { this.id = 0; this.x = this.meta; this.v = 0; this.pintar(this.x); this.fin?.(); return; }
    this.pintar(this.x);
    this.id = requestAnimationFrame((s) => this.paso(s));
  }
}
// Los botones responden al apoyar el dedo, no al soltarlo.
export function pulsable(b, hondo = 0.95) {
  const m = new Muelle(1, (x) => { b.style.transform = x === 1 ? "" : `scale(${x})`; });
  b.addEventListener("pointerdown", () => m.a(hondo, { respuesta: 0.16 }));
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => m.a(1, { respuesta: 0.32 }));
  return b;
}

/* ---------- Sonido: tres notas suaves ---------- */
let audio;
export function prepararSonido() { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* sin sonido */ } }
export function sonar(notas) {
  if (!audio) return;
  notas.forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.22;
    o.type = "sine"; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 1.15);
  });
}

// Iconos propios, dibujados para el panel.
const svg = (d, v = "0 0 24 24") => `<svg viewBox="${v}" aria-hidden="true">${d}</svg>`;
const SOL = '<circle cx="12" cy="12" r="5" fill="#ffd60a"/><g stroke="#ffd60a" stroke-width="2" stroke-linecap="round"><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/></g>';
const NUBE = '<path fill="#e5e5ea" d="M7 19a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.9 9.6 4.75 4.75 0 0 1 17.5 19z"/>';
const NUBE_ALTA = '<path fill="#e5e5ea" d="M7 15.5a4.3 4.3 0 0 1-.5-8.57 5.8 5.8 0 0 1 11.1-.4A4.5 4.5 0 0 1 17.4 15.5z"/>';
export const ICONOS = {
  sol: svg(SOL),
  solnube: svg('<circle cx="16" cy="8" r="4.5" fill="#ffd60a"/><path fill="#e5e5ea" d="M6.5 20a4 4 0 0 1-.5-7.97 5.4 5.4 0 0 1 10.3-.4A4.2 4.2 0 0 1 16 20z"/>'),
  nube: svg(NUBE),
  lluvia: svg(NUBE_ALTA + '<path stroke="#64b5ff" stroke-width="2" stroke-linecap="round" d="M8 18.5l-1 3M12.5 18.5l-1 3M17 18.5l-1 3"/>'),
  nieve: svg(NUBE_ALTA + '<g fill="#fff"><circle cx="7.5" cy="20" r="1.4"/><circle cx="12" cy="21.4" r="1.4"/><circle cx="16.5" cy="20" r="1.4"/></g>'),
  hecho: svg('<path d="M6 12.6l4.1 4.1L18.2 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
};

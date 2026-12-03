// DJ RaphX Buchhaltung – Gemeinsamer Datenstand (D) und DOM-Helfer
// ===== BASIS: gemeinsamer Datenstand und kleine DOM-Helfer =====
// D ist der komplette Datenstand der Buchhaltung (Kunden, Gigs, Belege …).
// Andere Module lesen D über den Import; ersetzt wird er nur über setzeD().
let D = null;
function setzeD(d) { D = d; return D; }
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, typ) { const t = $('#toast'); const d = document.createElement('div'); d.className = 'toast ' + (typ || ''); d.textContent = msg; t.appendChild(d); setTimeout(() => d.classList.add('out'), 3600); setTimeout(() => d.remove(), 4200); }

export {
  $, $$, D, esc, setzeD, toast
};

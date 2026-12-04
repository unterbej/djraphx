// DJ RaphX Buchhaltung – Morgen-Briefing: oben auf der Übersicht in einem Blick, was heute und in den nächsten Tagen
// wichtig ist (Gigs, überfällige Zahlungen, erwartete Eingänge, dringende Schritte, Steuer-/SVS-Termine, fällige Rechnungen).
// Wird lokal aus dem Datenstand berechnet (keine Kosten, nichts verlässt das Gerät). „Vorlesen“ nutzt die Sprachausgabe des
// Geräts; „Mit dem Assistenten besprechen“ fragt bei Bedarf den Assistenten.
import { $, D, esc } from './base.js';
import { addDays, ausBezahlt, beauftragt, eur, faelligeRaten, fmtD, fmtDL, fmtWD, gigCalc, gigPhase, istRaten, kalEintraege, kassaStand, monatWerte, MONATE, naechsteAktion, todayISO } from './core.js';
import { kundeVon } from './docs.js';
import { erwarteteEingaenge, termine } from './steuer.js';
import { ACT, EXT, gigTitel, ico, render } from './ui.js';

const S = () => D.settings;
const LS = 'bh-briefing-aus';
const name = g => kundeVon(D, g).name || 'Neue Anfrage';
const summe = L => L.reduce((s, x) => s + x.betrag, 0);
const euroSprache = c => `${Math.round(c / 100)} Euro`;
const WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const tagText = (d, h, lang) => d === h ? 'heute' : d === addDays(h, 1) ? 'morgen' : d < h ? `seit ${fmtD(d).slice(0, 6)}` : `${fmtWD(d)}${lang ? ', ' : ' '}${lang || d.slice(0, 4) !== h.slice(0, 4) ? fmtD(d) : fmtD(d).slice(0, 6)}`;

// ===== Inhalt =====
function briefing() {
  const h = todayISO(), woche = addDays(h, 7), B = {};
  // Heute im Kalender
  B.heute = kalEintraege(D, h, h).filter(e => e.typ !== 'anfrage').map(e => e.gig
    ? { text: `${gigTitel(e.gig)}${e.beginn ? `, ${e.beginn}–${e.ende} Uhr` : ''}${e.gig.location && e.gig.location.name ? ` · ${e.gig.location.name}` : ''}`, href: `#heute-${e.gig.id}`, gig: e.gig, typ: e.typ }
    : { text: `${e.titel}${e.beginn ? `, ${e.beginn}–${e.ende} Uhr` : ''}`, typ: e.typ });
  // Gebuchte Gigs der nächsten 7 Tage
  B.woche = D.gigs.filter(g => beauftragt(g) && !g.abgesagt && g.datum > h && g.datum <= woche).sort((a, b) => a.datum.localeCompare(b.datum))
    .map(g => ({ datum: g.datum, text: gigTitel(g), sub: [g.beginn && `${g.beginn} Uhr`, g.location && g.location.name].filter(Boolean).join(' · '), href: `#gig-${g.id}` }));
  // Überfällige Kundenzahlungen
  B.ueber = D.gigs.map(g => ({ g, c: (beauftragt(g) || g.rechnung) ? gigCalc(g, S()) : null })).filter(x => x.c && x.c.ueberfaellig > 0)
    .map(({ g, c }) => ({ betrag: c.ueberfaellig, text: name(g), sub: `${gigTitel(g).split(' · ')[0]} am ${fmtD(g.datum)}`, href: `#gig-${g.id}` })).sort((a, b) => b.betrag - a.betrag);
  // Erwartete Eingänge diese Woche (noch nicht überfällig)
  B.eingang = erwarteteEingaenge().filter(e => e.datum >= h && e.datum <= woche).sort((a, b) => a.datum.localeCompare(b.datum))
    .map(e => ({ datum: e.datum, betrag: e.betrag, text: name(e.gig), sub: e.text.split(' · ')[0], href: `#gig-${e.gig.id}` }));
  // Dringende nächste Schritte und unbeantwortete Anfragen
  const schritte = D.gigs.map(g => ({ g, a: naechsteAktion(g, D) })).filter(x => x.a && x.a.ton === 'warn');
  B.dringend = schritte.sort((x, y) => x.g.datum.localeCompare(y.g.datum)).map(({ g, a }) => ({ text: a.label, sub: gigTitel(g), href: `#gig-${g.id}` }));
  B.anfragen = D.gigs.filter(g => !g.abgesagt && !beauftragt(g) && (g.datumOffen || g.datum >= h) && gigPhase(g, D).id === 'anfrage');
  B.gesendet = D.gigs.filter(g => !g.abgesagt && !beauftragt(g) && (g.datumOffen || g.datum >= h) && gigPhase(g, D).id === 'gesendet');
  // Eigene Zahlungen: Steuer-/SVS-Termine (14 Tage), Lieferantenrechnungen und Raten (7 Tage)
  const erl = (S().steuer && S().steuer.erledigt) || {};
  B.termine = termine(h, addDays(h, 14)).filter(t => !erl[t.id]).map(t => ({ datum: t.datum, text: t.titel, betrag: t.betrag || 0, href: '#steuer' }));
  B.zahlen = [
    ...D.ausgaben.filter(a => a.typ !== 'gutschrift' && !istRaten(a) && a.status !== 'bezahlt' && a.faellig && a.faellig <= woche && a.betrag - ausBezahlt(a) > 0)
      .map(a => ({ datum: a.faellig, betrag: a.betrag - ausBezahlt(a), text: a.lieferant || 'Rechnung', sub: a.belegNr || '', href: '#belege' })),
    ...faelligeRaten(D, woche).map(({ a, rp }) => ({ datum: rp.naechste.faellig, betrag: rp.naechste.offen, text: `${a.lieferant || 'Ratenkauf'} – Rate ${rp.naechste.nr}/${rp.n}`, sub: '', href: '#belege' }))
  ].sort((a, b) => a.datum.localeCompare(b.datum));
  // Zahlen zum Monat
  const d = new Date(), M = monatWerte(D, d.getFullYear(), d.getMonth() + 1);
  B.monat = { name: MONATE[d.getMonth()], eingang: M.sE, ausgaben: M.sA, kassa: kassaStand(D) };
  return B;
}

function gruss() { const s = new Date().getHours(); return s < 11 ? 'Guten Morgen' : s < 18 ? 'Hallo' : 'Guten Abend'; }

// Ein, zwei Sätze als Zusammenfassung (auch fürs Vorlesen)
function kurz(B, sprache) {
  const E = sprache ? euroSprache : eur, h = todayISO(), T = [];
  const gigsHeute = B.heute.filter(x => x.gig);
  if (gigsHeute.length) T.push(`Heute spielst du ${gigsHeute.map(x => `${gigTitel(x.gig)}${x.gig.beginn ? ` ab ${x.gig.beginn} Uhr` : ''}`).join(' und ')}.`);
  else if (B.woche.length) T.push(`Heute kein Gig. Als Nächstes: ${B.woche[0].text}, ${tagText(B.woche[0].datum, h, true)}.`);
  else T.push('Heute und in den nächsten sieben Tagen ist kein Gig gebucht.');
  if (B.ueber.length) T.push(`${B.ueber.length === 1 ? 'Eine Zahlung ist' : `${B.ueber.length} Zahlungen sind`} überfällig, zusammen ${E(summe(B.ueber))}.`);
  if (B.eingang.length) T.push(`Diese Woche erwartest du ${E(summe(B.eingang))}.`);
  const eigen = [...B.termine.filter(t => t.datum <= addDays(h, 7)), ...B.zahlen];
  if (eigen.length) T.push(`Du hast ${eigen.length === 1 ? 'eine eigene Zahlung oder Frist' : `${eigen.length} eigene Zahlungen oder Fristen`} in den nächsten sieben Tagen.`);
  if (B.dringend.length) T.push(`${B.dringend.length === 1 ? 'Ein Punkt ist' : `${B.dringend.length} Punkte sind`} dringend.`);
  if (B.anfragen.length) T.push(`${B.anfragen.length === 1 ? 'Eine Anfrage wartet' : `${B.anfragen.length} Anfragen warten`} auf ein Angebot.`);
  return T.join(' ');
}

// ===== Anzeige =====
const zeile = (x, rechts) => `<a class="brZeile" href="${x.href || '#start'}">${x.datum ? `<span class="brTag">${esc(tagText(x.datum, todayISO()))}</span>` : ''}<span class="brTx"><b>${esc(x.text)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>${rechts ? `<span class="num">${rechts}</span>` : ''}</a>`;
const block = (titel, ton, inhalt) => inhalt ? `<div class="brBlock ${ton || ''}"><h3>${titel}</h3>${inhalt}</div>` : '';

EXT.briefing = () => {
  if (!D || localStorage.getItem(LS) === todayISO()) return `<button class="brZu" data-act="brAuf">${ico('cal')} Briefing für heute einblenden</button>`;
  const B = briefing(), h = todayISO();
  const anfr = [...B.anfragen.map(g => ({ text: name(g), sub: `Anfrage · ${g.datumOffen ? 'Datum offen' : fmtD(g.datum)}`, href: `#gig-${g.id}` })), ...B.gesendet.map(g => ({ text: name(g), sub: `Angebot gesendet · ${fmtD(g.datum)} · auf Antwort warten`, href: `#gig-${g.id}` }))];
  return `<section class="card briefing" id="briefing">
    <div class="brKopf"><div><h2>${gruss()}</h2></div>
      <div class="row"><button class="btn ghost sm" data-act="brVorlesen" aria-label="Vorlesen">${ico('speaker')} <span class="brLbl">Vorlesen</span></button><button class="lnk small" data-act="brZu">für heute ausblenden</button></div></div>
    <p class="brKurz">${esc(kurz(B))}</p>
    <div class="brGrid">
      ${block('Heute', '', B.heute.map(x => zeile(x)).join(''))}
      ${block('Nächste 7 Tage', '', B.woche.map(x => zeile(x)).join(''))}
      ${block('Überfällig', 'warn', B.ueber.map(x => zeile(x, eur(x.betrag))).join(''))}
      ${block('Erwartete Zahlungen diese Woche', 'gut', B.eingang.map(x => zeile(x, eur(x.betrag))).join(''))}
      ${block('Dringend', 'warn', B.dringend.slice(0, 6).map(x => zeile(x)).join(''))}
      ${block('Du zahlst / Fristen', '', [...B.termine, ...B.zahlen].sort((a, b) => a.datum.localeCompare(b.datum)).map(x => zeile(x, x.betrag ? eur(x.betrag) : '')).join(''))}
      ${block('Anfragen & Angebote', '', anfr.slice(0, 6).map(x => zeile(x)).join(''))}
    </div>
    <div class="brFuss"><span class="small mut">${esc(B.monat.name)}: ${eur(B.monat.eingang)} eingegangen · ${eur(B.monat.ausgaben)} ausgegeben · Kassa ${eur(B.monat.kassa)}</span>
      <button class="lnk small" data-act="asFrage" data-t="Gib mir mein Briefing für heute: Was ist heute und diese Woche wichtig, was ist überfällig und was sollte ich zuerst erledigen?">Mit dem Assistenten besprechen →</button></div>
  </section>`;
};

ACT.brZu = () => { localStorage.setItem(LS, todayISO()); if ('speechSynthesis' in window) speechSynthesis.cancel(); render(); };
ACT.brAuf = () => { localStorage.removeItem(LS); render(); };

// ===== Vorlesen (Sprachausgabe des Geräts) =====
ACT.brVorlesen = el => {
  if (!('speechSynthesis' in window)) return;
  const sp = window.speechSynthesis;
  if (sp.speaking) { sp.cancel(); return; }
  const B = briefing(), h = todayISO(), teile = [`${gruss()}! Heute ist ${WT[new Date(h + 'T12:00').getDay()]}, der ${fmtDL(h).replace(/ \d{4}$/, '')}.`, kurz(B, true)];
  if (B.ueber.length) teile.push('Überfällig: ' + B.ueber.slice(0, 4).map(x => `${x.text}, ${euroSprache(x.betrag)}`).join('; ') + '.');
  const eigen = [...B.termine, ...B.zahlen].filter(x => x.datum <= addDays(h, 7)).sort((a, b) => a.datum.localeCompare(b.datum));
  if (eigen.length) teile.push('Zu zahlen oder zu erledigen: ' + eigen.slice(0, 4).map(x => `${x.text} ${tagText(x.datum, h, true)}${x.betrag ? `, ${euroSprache(x.betrag)}` : ''}`).join('; ') + '.');
  if (B.dringend.length) teile.push('Dringend: ' + B.dringend.slice(0, 3).map(x => `${x.text} bei ${x.sub}`).join('; ') + '.');
  const u = new SpeechSynthesisUtterance(teile.join(' ').replace(/ · /g, ', ').replace(/–/g, ' bis ').replace(/ & /g, ' und '));
  const stimmen = sp.getVoices(), v = stimmen.find(s => s.lang === 'de-AT') || stimmen.find(s => s.lang && s.lang.startsWith('de'));
  u.lang = v ? v.lang : 'de-AT'; if (v) u.voice = v; u.rate = 1.02;
  const knopf = () => { const b = $('[data-act="brVorlesen"] .brLbl'); if (b) b.textContent = sp.speaking ? 'Stopp' : 'Vorlesen'; };
  u.onend = u.onerror = () => setTimeout(knopf, 50);
  sp.cancel(); sp.speak(u); setTimeout(knopf, 100);
};

export { briefing };

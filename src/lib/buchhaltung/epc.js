// DJ RaphX Buchhaltung – Zahlungs-QR-Code (EPC-QR / „GiroCode“, Standard EPC069-12, Version 002, UTF-8).
// Banking-Apps in Österreich und Deutschland füllen damit Empfänger, IBAN, Betrag und Verwendungszweck automatisch aus.
// Hier: Anzeige auf der Gig-Seite („QR zum Bezahlen“, z. B. zum Herzeigen am Abend). Erzeugung in qr.js, Rechnung in brief.js.
import { D, esc } from './base.js';
import { eur, fmtD } from './core.js';
import { empfaengerName, epcHinweis, epcText, ibanNorm, qrSvg } from './qr.js';
import { ACT, EXT, closeModal, gigById, modal } from './ui.js';

const zweckFuer = g => g.rechnung && g.rechnung.nummer ? `Rechnung ${g.rechnung.nummer}` : g.angebot && g.angebot.nummer ? `Angebot ${g.angebot.nummer}` : `DJ ${fmtD(g.datum)}`;

ACT.zahlQrEinst = () => { closeModal(); location.hash = 'einstellungen'; };

// ===== Gig-Seite: „QR zum Bezahlen“ =====
EXT.zahlQr = (g, offen) => `<button class="btn ghost" data-act="zahlQr" data-id="${g.id}" data-b="${offen}">QR zum Bezahlen</button>`;
ACT.zahlQr = el => {
  const g = gigById(el.dataset.id), betrag = +el.dataset.b; if (!g) return;
  const t = epcText(D.settings, betrag, zweckFuer(g)), f = D.settings.firma;
  if (!t) { modal(`<h2>QR zum Bezahlen</h2><p class="hintbox warn">${esc(epcHinweis(D.settings) || 'Für diesen Betrag ist kein QR-Code möglich.')}</p><div class="row end"><button class="btn grad" data-act="zahlQrEinst">Zu den Einstellungen</button></div>`); return; }
  modal(`<h2>QR zum Bezahlen</h2>
    <div class="epcWrap">${qrSvg(t, { size: 260 })}
      <div class="epcInfo"><b class="num">${eur(betrag)}</b><span>an ${esc(empfaengerName(f))}</span><span class="mono">${esc(ibanNorm(f.iban).replace(/(.{4})/g, '$1 ').trim())}</span><span>Zweck: ${esc(zweckFuer(g))}</span></div></div>
    <p class="small mut">Mit der Banking-App scannen (z. B. „Scan & Pay“, „QR-Code“ oder „Foto-Überweisung“) – Empfänger, IBAN, Betrag und Verwendungszweck sind schon ausgefüllt. Funktioniert bei allen Banken, die den EPC-QR-Code (GiroCode) unterstützen.</p>
    <p class="small mut">Die Zahlung erfasst du wie gewohnt mit „+ Zahlung erfassen“, sobald sie eingegangen ist.</p>`, { nofocus: true });
};

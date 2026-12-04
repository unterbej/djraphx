// DJ RaphX Buchhaltung – Kundenkommunikation: E-Mail-Vorlagen (Sie-Form), Stornobedingungen & Stornorechnung,
// Foto-/Videofreigabe für Social Media, Instagram-Post
import { $, D, esc, toast } from './base.js';
import {
  FOTO, artLabel, beauftragt, direkt, eur, fmtD, fmtDL, fmtNum, gigCalc, nowTS, stornoBed, stornoBerechnen,
  stornoKopie, stornoLive, stornoProzent, stornoText, todayISO, uid
} from './core.js';
import { anlassText, anredeZeile } from './brief.js';
import { kundeVon } from './docs.js';
import {
  ACT, CX, EXT, HOOKS, chip, closeModal, fld, frage, gigHead, gigTitel, ico, log, modal, renderGig, renderGigLive, save, scrollSec
} from './ui.js';

// ===== E-Mail-Vorlagen =====
// Ton wie auf Angebot und Rechnung: Sie-Form, „Sehr geehrte …“, „Mit freundlichen Grüßen / Name - DJ RAPHX“.
// Eine Zeile, die nur aus einem leeren Platzhalter besteht, fällt weg.
const VORLAGEN = {
  anfrage_frei: {
    titel: 'Anfrage: Termin frei', frei: true,
    betreff: 'Ihre Anfrage für {art} am {datum} – DJ RaphX',
    text: `{anrede}

vielen Dank für Ihre Anfrage und das damit verbundene Vertrauen! Gerne bestätige ich Ihnen, dass ich am {datum_lang} noch verfügbar bin.

Damit ich Ihnen ein passendes Angebot erstellen kann, bitte ich Sie noch um ein paar Angaben:
– Veranstaltungsort und geplante Spielzeit
– ungefähre Anzahl der Gäste
– gewünschte Musikrichtung und besondere Programmpunkte
– ob vor Ort bereits Ton- oder Lichttechnik vorhanden ist

Auf Wunsch merke ich Ihnen den Termin gerne für {vormerk_tage} Tage unverbindlich vor.

{gruss}`
  },
  anfrage_belegt: {
    titel: 'Anfrage: Termin vergeben', frei: true,
    betreff: 'Ihre Anfrage für {art} am {datum} – DJ RaphX',
    text: `{anrede}

vielen Dank für Ihre Anfrage und das damit verbundene Vertrauen! Leider bin ich am {datum_lang} bereits gebucht und kann Ihnen für diesen Termin kein Angebot machen.

Gerne empfehle ich Ihnen einen geschätzten Kollegen – geben Sie mir dafür einfach kurz Bescheid.

Ich wünsche Ihnen schon jetzt eine wunderschöne Veranstaltung!

{gruss}`
  },
  vormerkung: {
    titel: 'Vormerkung bestätigen', frei: true,
    betreff: 'Vormerkung für {art} am {datum} – DJ RaphX',
    text: `{anrede}

gerne habe ich Ihnen den {datum_lang} bis zum {vormerk_bis} unverbindlich vorgemerkt. Bis dahin halte ich den Termin für Sie frei.

Bitte geben Sie mir bis zu diesem Datum Bescheid, ob Sie mein Angebot annehmen möchten. Danach wird der Termin wieder freigegeben.

{gruss}`
  },
  angebot: {
    titel: 'Angebot senden',
    betreff: 'Ihr Angebot {nummer} – DJ RaphX für {art} am {datum}',
    text: `{anrede}

vielen Dank für Ihre Anfrage und das damit verbundene Vertrauen! Anbei erhalten Sie mein Angebot {nummer} für das Auflegen bei {anlass} am {datum_lang}{location_klammer}.

Angebotssumme: {summe}
Zahlung: 50 % ({anzahlung}) bis {frist}, die restlichen 50 % ({rest}) am Veranstaltungstag – oder Vorauszahlung des Gesamtbetrags bis {frist} mit {skonto} % Skonto: dann nur {voraus}.

Mit Ihrer Unterschrift wird das Angebot zum verbindlichen Auftrag. Sie können es gerne unterschrieben an mich zurücksenden – oder wir unterschreiben gemeinsam beim nächsten Termin. Das Angebot ist gültig bis {gueltig}.

Für Fragen stehe ich Ihnen jederzeit gerne zur Verfügung.

{gruss}`
  },
  auftrag: {
    titel: 'Auftragsbestätigung (unterschrieben)',
    betreff: 'Auftragsbestätigung – unterschriebenes Angebot {nummer}',
    text: `{anrede}

vielen Dank für Ihren Auftrag! Anbei erhalten Sie die von beiden Seiten unterschriebene Fassung des Angebots {nummer} für {anlass} am {datum_lang}. Der Termin ist damit fix für Sie reserviert.

{zahlung_info}

Ich freue mich sehr auf Ihre Veranstaltung und melde mich rechtzeitig vorher, um den Ablauf und Ihre Musikwünsche mit Ihnen abzustimmen.

{gruss}`
  },
  vorbesprechung: {
    titel: 'Vor der Veranstaltung: Details', frei: true,
    betreff: 'Ihre Veranstaltung am {datum} – letzte Details',
    text: `{anrede}

Ihre Veranstaltung am {datum_lang} rückt näher und ich freue mich schon sehr darauf! Damit alles reibungslos klappt, möchte ich gerne die letzten Details mit Ihnen abstimmen:
– Ablauf des Abends und besondere Programmpunkte (z. B. Eröffnungstanz, Reden, Torte)
– Musikwünsche sowie Titel, die nicht gespielt werden sollen
– Ansprechperson vor Ort am Veranstaltungstag
– Zufahrt, Ladezone und mögliche Aufbauzeit

Gerne können wir das auch kurz telefonisch besprechen – Sie erreichen mich unter {telefon}.

{gruss}`
  },
  foto_frage: {
    titel: 'Fotofreigabe erfragen', frei: true,
    betreff: 'Fotos & Videos von Ihrer Veranstaltung am {datum}',
    text: `{anrede}

gerne würde ich ein paar Eindrücke von {anlass} am {datum_lang} auf Social Media (z. B. Instagram) und auf meiner Website zeigen.

Darf ich Fotos und Videos dafür verwenden? Bitte geben Sie mir kurz Bescheid, welche Variante für Sie passt:
– ja, Fotos und Videos dürfen verwendet werden
– nur ohne erkennbare Gäste (z. B. DJ-Pult, Lichtshow, Stimmung von hinten)
– bitte nicht veröffentlichen

Selbstverständlich respektiere ich Ihre Entscheidung.

{gruss}`
  },
  danke: {
    titel: 'Danke nach der Veranstaltung', frei: true,
    betreff: 'Herzlichen Dank – DJ RaphX',
    text: `{anrede}

herzlichen Dank, dass ich bei {anlass} am {datum_lang} für Sie auflegen durfte! Es hat mir große Freude gemacht, mit Ihnen und Ihren Gästen zu feiern.

{bewertung}

Ich wünsche Ihnen alles Gute und freue mich, wenn wir uns bei einer der nächsten Feiern wiedersehen.

{gruss}`
  },
  hochzeitstag: {
    titel: 'Gruß zum Hochzeitstag', frei: false,
    betreff: 'Alles Gute zum Hochzeitstag!',
    text: `{anrede}

heute vor {jahre} durfte ich bei Ihrer Hochzeit{location_klammer} für Sie auflegen – ich erinnere mich sehr gerne an diesen schönen Abend!

Ich wünsche Ihnen von Herzen alles Gute zum Hochzeitstag und noch viele glückliche gemeinsame Jahre.

Falls Sie wieder einmal etwas zu feiern haben, bin ich sehr gerne wieder für Sie da.

{gruss}`
  },
  absage: {
    titel: 'Absage bestätigen', frei: true,
    betreff: 'Bestätigung Ihrer Absage – {art} am {datum}',
    text: `{anrede}

hiermit bestätige ich Ihnen die Absage zu {anlass} am {datum_lang}. Schade, dass es diesmal nicht klappt.

{storno_hinweis}

Ich würde mich freuen, wenn wir bei einer zukünftigen Veranstaltung zusammenfinden.

{gruss}`
  },
  rechnung: {
    titel: 'Rechnung senden',
    betreff: 'Rechnung {nummer} – DJ RaphX',
    text: `{anrede}

vielen Dank, dass ich bei {anlass} am {datum_lang} für Sie auflegen durfte! Anbei erhalten Sie die Rechnung {nummer}.

Rechnungsbetrag: {betrag}
{zahlstand}

{gruss}`
  },
  storno: {
    titel: 'Stornorechnung senden',
    betreff: 'Stornorechnung {nummer} – DJ RaphX',
    text: `{anrede}

schade, dass Ihre Veranstaltung am {datum_lang} nicht wie geplant stattfinden kann. Gemäß den vereinbarten Stornobedingungen erhalten Sie anbei die Stornorechnung {nummer}.

Stornogebühr: {betrag}{storno_detail}
{zahlstand}

{gruss}`
  },
  erinnerung_anz: {
    titel: 'Zahlungserinnerung Anzahlung',
    betreff: 'Zahlungserinnerung Anzahlung – {nummer}',
    text: `{anrede}

ich darf Sie freundlich daran erinnern, dass für {anlass} am {datum_lang} die Anzahlung noch offen ist.

{offen_block}

Sollten Sie die Zahlung bereits veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos. Ich freue mich auf Ihre Veranstaltung!

{gruss}`
  },
  erinnerung: {
    titel: 'Zahlungserinnerung',
    betreff: 'Zahlungserinnerung – {nummer}',
    text: `{anrede}

ich hoffe, Sie hatten eine wunderschöne Feier! Laut meinen Unterlagen ist zu {nummer} noch ein Betrag offen.

{offen_block}

Sollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.

{gruss}`
  },
  mahnung: {
    titel: '1. Mahnung',
    betreff: '1. Mahnung – {nummer}',
    text: `{anrede}

leider konnte ich zu {nummer} trotz Fälligkeit noch keinen vollständigen Zahlungseingang feststellen.

{offen_block}

Bitte überweisen Sie den offenen Betrag innerhalb der nächsten 7 Tage. Bei Fragen erreichen Sie mich gerne direkt unter {telefon}.

{gruss}`
  },
  gutschrift: {
    titel: 'Gutschrift senden',
    betreff: 'Gutschrift {nummer} zu Rechnung {rechnung} – DJ RaphX',
    text: `{anrede}

anbei erhalten Sie die Gutschrift {nummer} zur Rechnung {rechnung} über {betrag}{grund_klammer}.

{saldo_text}

{gruss}`
  }
};
const PLATZHALTER = [
  ['anrede', 'Sehr geehrte Frau Huber,'], ['anlass', 'Ihrer Hochzeit'], ['art', 'Hochzeit'], ['datum', '12.06.2027'], ['datum_lang', '12. Juni 2027'],
  ['location', 'Name der Location'], ['nummer', 'Angebots- bzw. Rechnungsnummer'], ['summe', 'Angebotssumme'], ['anzahlung', '50 % Anzahlung'],
  ['frist', 'Zahlungsfrist'], ['gueltig', 'Angebot gültig bis'], ['vormerk_bis', 'Vormerkung bis'], ['zahlung_info', 'Zahlungshinweis mit Konto'],
  ['bank', 'Bankverbindung'], ['bewertung', 'Bitte um Google-Bewertung (Link aus den Einstellungen)'], ['telefon', 'deine Telefonnummer'], ['gruss', 'Mit freundlichen Grüßen + Name, Telefon, Web']
];
const vorlageText = key => ({ ...VORLAGEN[key], ...((D.settings.vorlagen || {})[key] || {}) });
function fuellen(text, v) {
  const out = [];
  for (const l of String(text || '').split('\n')) {
    const m = /^\s*\{(\w+)\}\s*$/.exec(l);
    if (m && m[1] in v && !String(v[m[1]] ?? '').trim()) continue;
    out.push(l.replace(/\{(\w+)\}/g, (all, k) => k in v ? String(v[k] ?? '') : all));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function mailVars(g, x = {}) {
  const S = D.settings, f = S.firma, k = kundeVon(D, g), c = gigCalc(g, S), a = g.angebot || {};
  const bank = `${f.inhaber}, IBAN ${f.iban || '—'}${f.bic ? ', BIC ' + f.bic : ''}`;
  const sk = String(S.skonto).replace('.', ',');
  const off = !!g.datumOffen;
  const zahlungInfo = !beauftragt(g) || direkt(g) || c.offen <= 0 ? '' : g.zahlungsweise === 'voraus' && !c.skontoOK
    ? `Bitte überweisen Sie den Gesamtbetrag abzüglich ${sk} % Skonto von ${eur(c.voraus)} bis ${fmtD(c.frist)} auf folgendes Konto:\n${bank}\nVerwendungszweck: ${a.nummer || ''}`
    : c.bezahlt < c.anz ? `Bitte überweisen Sie die Anzahlung von ${eur(c.anz - Math.max(0, c.bezahlt))} bis ${fmtD(c.frist)} auf folgendes Konto:\n${bank}\nVerwendungszweck: ${a.nummer || ''}` : '';
  return {
    anrede: anredeZeile(k), name: k.name || '', art: artLabel(g.art), anlass: anlassText(g),
    datum: off ? 'Ihrem Wunschtermin' : fmtD(g.datum), datum_lang: off ? 'Ihrem Wunschtermin' : fmtDL(g.datum),
    location: (g.location && g.location.name) || '', location_klammer: g.location && g.location.name ? ` (${g.location.name})` : '',
    nummer: a.nummer || '', summe: eur(c.sum), anzahlung: eur(c.anz), rest: eur(c.rest), voraus: eur(c.voraus), skonto: sk,
    frist: fmtD(c.frist), gueltig: a.gueltigBis ? fmtD(a.gueltigBis) : a.datum ? fmtD(new Date(new Date(a.datum).getTime() + 14 * 864e5).toISOString().slice(0, 10)) : '',
    vormerk_bis: g.vormerkung && g.vormerkung.bis ? fmtDL(g.vormerkung.bis) : fmtDL(new Date(Date.now() + (S.vormerkTage || 7) * 864e5).toISOString().slice(0, 10)),
    vormerk_tage: S.vormerkTage || 7, zahlung_info: zahlungInfo, storno_hinweis: stornoHinweisMail(g),
    bewertung: S.googleBewertung && /^https:\/\//i.test(S.googleBewertung) ? `Über eine kurze Bewertung auf Google würde ich mich sehr freuen – das dauert nur eine Minute:\n${S.googleBewertung}` : 'Über eine kurze Bewertung oder eine Weiterempfehlung würde ich mich sehr freuen.',
    bank, inhaber: f.inhaber, firma: f.name, telefon: f.telefon, email: f.email, web: f.web,
    gruss: `Mit freundlichen Grüßen\n${f.inhaber} - ${String(f.name || '').toUpperCase()}\n${[f.telefon, f.web].filter(Boolean).join(' · ')}`,
    ...x
  };
}
function vorlage(key, g, x) { const t = vorlageText(key), v = mailVars(g, x); return { subject: fuellen(t.betreff, v), body: fuellen(t.text, v) }; }

// Zahlstand für Rechnung/Stornorechnung (wie in der Mail bisher, aber in der Sie-Form)
function zahlstand(g, r) {
  const S = D.settings, f = S.firma, off = r.snap.total - gigCalc(g, S).bezahlt;
  if (r.barText) return r.barText + ' Die Rechnung dient Ihnen als Beleg – vielen Dank!';
  if (off > 0) return `${r.snap.total - off ? `Bereits bezahlt: ${eur(r.snap.total - off)}\n` : ''}Noch offen: ${eur(off)}\n\nBitte überweisen Sie den offenen Betrag unter Angabe der Rechnungsnummer auf folgendes Konto:\n${f.inhaber}, IBAN ${f.iban || '—'}${f.bic ? ', BIC ' + f.bic : ''}\nVerwendungszweck: ${r.nummer}`;
  if (off < 0) return `Bereits bezahlt: ${eur(r.snap.total - off)}\nDen zu viel bezahlten Betrag von ${eur(-off)} überweise ich Ihnen zurück. Bitte teilen Sie mir dafür Ihre Bankverbindung (IBAN) mit, falls ich sie noch nicht habe.`;
  return 'Der Betrag ist bereits vollständig beglichen – vielen Dank!';
}
function rechnungMail(g) {
  const r = g.rechnung;
  if (r.storno) return vorlage('storno', g, { nummer: r.nummer, betrag: eur(r.snap.total), storno_detail: ` (${String(r.storno.prozent).replace('.', ',')} % von ${eur(r.storno.basis)}, Absage ${r.storno.tage} Tage vor der Veranstaltung)`, zahlstand: zahlstand(g, r) });
  return vorlage('rechnung', g, { nummer: r.nummer, betrag: eur(r.snap.total) + (r.snap.skonto ? ` (inkl. ${String(D.settings.skonto).replace('.', ',')} % Skonto auf die gebuchten Leistungen)` : ''), zahlstand: zahlstand(g, r) });
}
function mahnMail(g, s) {
  const f = D.settings.firma, bank = `${f.inhaber}, IBAN ${f.iban || '—'}${f.bic ? ', BIC ' + f.bic : ''}`;
  const offen_block = `Offener Betrag: ${eur(s.offenBetrag)}\nFällig seit: ${fmtD(s.faellig)}\nBezug: ${s.nr}\nBankverbindung: ${bank}\nVerwendungszweck: ${s.nr}`;
  return vorlage(s.key === 'anz' ? 'erinnerung_anz' : s.key === 'er' ? 'erinnerung' : 'mahnung', g, { nummer: s.nr, offen_block });
}
function gutschriftMail(g, x) {
  const c = gigCalc(g, D.settings);
  return vorlage('gutschrift', g, {
    nummer: x.nummer, rechnung: g.rechnung.nummer, betrag: eur(x.total), grund_klammer: x.grund ? ` (${x.grund})` : '',
    saldo_text: c.offen < 0 ? `Den Betrag von ${eur(-c.offen)} überweise ich Ihnen zurück. Bitte teilen Sie mir dafür Ihre Bankverbindung (IBAN) mit, falls ich sie noch nicht habe.` : c.offen > 0 ? `Es bleiben noch ${eur(c.offen)} offen.` : 'Damit ist die Rechnung vollständig ausgeglichen.'
  });
}
function stornoHinweisMail(g) {
  if (!g.abgesagt || !beauftragt(g) || direkt(g)) return '';
  const c = gigCalc(g, D.settings);
  if (g.rechnung && g.rechnung.storno) return `Gemäß den vereinbarten Stornobedingungen fällt eine Stornogebühr von ${eur(g.rechnung.storno.basis * g.rechnung.storno.prozent / 100)} an – die Stornorechnung erhalten Sie gesondert.`;
  if (g.absage && g.absage.ohneStorno) return c.bezahlt > 0 ? `Es fällt keine Stornogebühr an. Die bereits geleisteten ${eur(c.bezahlt)} überweise ich Ihnen zurück – bitte teilen Sie mir dafür Ihre Bankverbindung (IBAN) mit.` : 'Es fällt keine Stornogebühr an.';
  const x = stornoBerechnen(g, D, (g.absage && g.absage.datum) || todayISO());
  return x.b && x.betrag > 0 ? `Gemäß den vereinbarten Stornobedingungen fällt eine Stornogebühr von ${x.prozent} % (${eur(x.betrag)}) an – die Stornorechnung erhalten Sie gesondert.` : '';
}

// Kundennachrichten im Gig
function vorschlag(g) {
  const h = todayISO();
  if (g.abgesagt) return 'absage';
  if (!g.angebot) return g.vormerkung ? 'vormerkung' : 'anfrage_frei';
  if (!beauftragt(g)) return '';
  if (g.datum < h) return 'danke';
  const tage = Math.round((new Date(g.datum) - new Date(h)) / 864e5);
  return tage <= 21 ? 'vorbesprechung' : '';
}
function nachrichtenKarte(g) {
  const vs = vorschlag(g), st = (g.foto && g.foto.status) || 'offen', F = FOTO[st];
  const posts = g.insta || [];
  return `<section class="card" id="sec-nachrichten"><div class="ch"><h2>Kundennachrichten</h2></div>
    <p class="small mut">Vorlagen in der Sie-Form – im Ton deiner Angebote und Rechnungen. Vor dem Versand prüfen und anpassen.</p>
    <div class="chips">${Object.entries(VORLAGEN).filter(([, t]) => t.frei).map(([k, t]) => `<button class="chip${k === vs ? ' blue' : ''}" data-act="nachricht" data-k="${k}">${esc(t.titel)}</button>`).join('')}</div>
    <h3>Instagram</h3><div class="row">${chip(F.kurz, F.ton)}<button class="btn ghost sm" data-act="instaPost">Instagram-Post vorbereiten</button></div>
    ${posts.length ? `<small class="mut">Gepostet: ${posts.map(p => fmtD(p.datum)).join(', ')}</small>` : ''}</section>`;
}
ACT.nachricht = el => {
  const g = CX.g, key = el.dataset.k, t = vorlage(key, g), k = kundeVon(D, g);
  EXT.mailModal({
    titel: VORLAGEN[key].titel, to: k.email, subject: t.subject, body: t.body, files: [],
    onSent: (kanal, an) => { log(g, `Nachricht „${VORLAGEN[key].titel}“ gesendet an ${an}`); save(); renderGigLive(); }
  });
};

// ===== Fotofreigabe =====
const fotoQuelle = f => f && f.datum ? `Dokumentiert am ${fmtD(f.datum)}${f.quelle ? ' · ' + f.quelle : ''}` : 'Noch nicht dokumentiert';
function fotoFeld(g) {
  if (!g.foto) g.foto = { status: 'offen', notiz: '', datum: '', quelle: '' };
  CX.gf = g.foto;
  const a = g.angebot, st = g.foto.status || 'offen';
  const imAngebot = a && a.foto && a.status !== 'entwurf' && a.foto.status !== st ? `<small class="warnc">Im ${a.status === 'unterschrieben' ? 'unterschriebenen' : 'versendeten'} Angebot steht: ${esc(FOTO[a.foto.status].label)} – seither geändert.</small>` : '';
  return `<div class="afeld" id="aFoto"><div class="ch"><h3>Fotos & Videos für Social Media</h3>${chip(FOTO[st].label, FOTO[st].ton)}</div>
    <div class="f2">${fld('Freigabe', 'gf.status', { type: 'select', opts: Object.entries(FOTO).map(([k, x]) => [k, x.label]) })}${fld('Notiz (optional)', 'gf.notiz', { ph: 'z. B. keine Kinder zeigen, Paar markieren' })}</div>
    <small class="mut">${esc(fotoQuelle(g.foto))}${!a || a.status === 'entwurf' ? ' · steht so im Angebot' : ''}</small>${imAngebot}</div>`;
}
HOOKS.gf = (p, v) => {
  const g = CX.g; if (!g) return;
  g.foto.datum = todayISO(); g.foto.quelle = 'in der App eingetragen';
  if (p === 'gf.status') { log(g, `Fotofreigabe: ${FOTO[v].label}`); renderGigLive(); const h = $('#gigHead'); if (h) h.outerHTML = gigHead(g); }
};
// Auswahl beim Unterschreiben vor Ort
function fotoWahl(g) {
  CX.sigFoto = (g.foto && g.foto.status) || 'offen';
  return `<div class="fotoWahl"><span class="small"><b>Fotos & Videos für Social Media</b> – bitte mit der Kundin / dem Kunden auswählen:</span><div class="seg sm" id="sigFotoSeg">${fotoSeg()}</div></div>`;
}
const fotoSeg = () => Object.entries(FOTO).map(([k, x]) => `<button class="${CX.sigFoto === k ? 'on' : ''}" data-act="sigFoto" data-v="${k}">${esc(k === 'offen' ? 'später klären' : x.label)}</button>`).join('');
ACT.sigFoto = el => { CX.sigFoto = el.dataset.v; const s = $('#sigFotoSeg'); if (s) s.innerHTML = fotoSeg(); };
function fotoBeimSignieren(g) {
  const st = CX.sigFoto || (g.foto && g.foto.status) || 'offen';
  g.foto = { ...(g.foto || {}), status: st, datum: todayISO(), quelle: 'bei der Unterschrift bestätigt' };
  return { status: st, notiz: g.foto.notiz || '' };
}
const kopfChip = g => { const st = (g.foto && g.foto.status) || 'offen'; return beauftragt(g) || st !== 'offen' ? chip(FOTO[st].kurz, FOTO[st].ton) : ''; };

// ===== Instagram =====
const IG_TAGS = { hochzeit: '#hochzeitsdj #hochzeit #wedding', firmenfeier: '#firmenfeier #eventdj', geburtstag: '#geburtstagsparty #party', club: '#clubnight #clubbing', maturaball: '#maturaball #ball', kirchtag: '#kirchtag #fest', oeffentlich: '#event #party', privat: '#privatparty #party' };
function instaText(g) {
  const loc = g.location && g.location.name, art = artLabel(g.art);
  return `${art}${loc ? ' @ ' + loc : ''} – was für ein Abend! 🎶\n\nDanke für das Vertrauen und die großartige Stimmung auf der Tanzfläche.\n\n#djraphx #dj #kärnten ${IG_TAGS[g.art] || '#party'}`;
}
ACT.instaPost = () => {
  const g = CX.g, f = g.foto || {}, st = f.status || 'offen', F = FOTO[st], ok = st === 'ja' || st === 'ohne_gaeste';
  CX.ig = { text: instaText(g) };
  modal(`<h2>Instagram-Post</h2><p class="small mut">${esc(gigTitel(g))} · ${fmtD(g.datum)}</p>
    <div class="fotoBanner ${F.ton}"><b>${esc(F.label)}</b><span>${esc(fotoQuelle(f))}</span>${f.notiz ? `<span>Hinweis: ${esc(f.notiz)}</span>` : ''}</div>
    ${ok ? `${st === 'ohne_gaeste' ? '<p class="hintbox warn">Nur Bilder und Videos verwenden, auf denen keine Gäste erkennbar sind.</p>' : ''}${fld('Text für den Post', 'ig.text', { type: 'area', rows: 8 })}
      <div class="row end"><button class="btn ghost" data-act="igCopy">Text kopieren</button><button class="btn grad" data-act="igDone">Als gepostet vermerken</button></div>`
    : st === 'offen' ? `<p class="hintbox warn">Für diesen Gig ist noch keine Freigabe dokumentiert. Bitte zuerst nachfragen und die Antwort im Angebot unter „Fotos & Videos“ eintragen.</p><div class="row end"><button class="btn ghost" data-act="mclose">Schließen</button><button class="btn grad" data-act="igFrage">Kunden um Freigabe bitten</button></div>`
    : `<p class="hintbox bad">Nicht veröffentlichen – ${esc(F.label)}.</p><div class="row end"><button class="btn ghost" data-act="mclose">Schließen</button></div>`}`, { nofocus: true });
};
HOOKS.ig = () => {};
ACT.igCopy = async () => { try { await navigator.clipboard.writeText(CX.ig.text); toast('Text kopiert.'); } catch (e) { toast('Kopieren nicht möglich.', 'err'); } };
ACT.igDone = () => { const g = CX.g, st = (g.foto && g.foto.status) || 'offen'; (g.insta = g.insta || []).push({ datum: todayISO(), freigabe: st }); log(g, `Instagram-Post erstellt (Freigabe: ${FOTO[st].label})`); save(); closeModal(); renderGigLive(); toast('Vermerkt.'); };
ACT.igFrage = () => { closeModal(); ACT.nachricht({ dataset: { k: 'foto_frage' } }); };

// ===== Stornobedingungen =====
function angebotFelder(g) {
  const a = g.angebot, S = D.settings;
  let storno = '';
  if (!direkt(g)) {
    const fest = a && a.status !== 'entwurf', sb = stornoBed(g, S);
    storno = `<div class="afeld" id="aStorno"><div class="ch"><h3>Stornobedingungen</h3>${fest ? chip(a.status === 'unterschrieben' ? 'vereinbart' : 'im Angebot', 'violet') : `<button class="btn ghost sm" data-act="stornoBearb">${ico('edit')} Anpassen</button>`}</div>
      <p class="small">${sb ? esc(stornoText(sb)) : fest ? 'In diesem Angebot wurden keine Stornobedingungen festgehalten.' : 'Keine Stornobedingungen im Angebot.'}</p>${!fest && g.storno ? `<small class="mut">${g.storno.keine ? 'Für diesen Gig ausgeschaltet' : 'Eigene Bedingungen für diesen Gig'}</small>` : ''}${fest && a.status === 'gesendet' ? '<small class="mut">Ändern über „Neue Version erstellen“.</small>' : ''}</div>`;
  }
  return storno + fotoFeld(g);
}
// Editor für die Staffel (Einstellungen und pro Gig)
function staffelHtml(root, b) {
  return `<div class="f2">${fld('Früher als die erste Stufe: Stornogebühr in %', root + '.frueh', { t: 'num' })}<div></div></div>
    ${b.staffel.map((x, i) => `<div class="f3 stufe">${fld('Ab … Tagen vor der Veranstaltung', `${root}.staffel.${i}.tage`, { t: 'num' })}${fld('Stornogebühr %', `${root}.staffel.${i}.prozent`, { t: 'num' })}<button class="ib" data-act="stufeDel" data-r="${root}" data-i="${i}" aria-label="Stufe entfernen">${ico('x')}</button></div>`).join('')}
    <button class="btn ghost sm" data-act="stufeAdd" data-r="${root}">+ Stufe</button>
    ${fld('Zusatz', root + '.zusatz', { ph: 'z. B. Bereits geleistete Zahlungen werden angerechnet.' })}`;
}
const rootObj = r => r === 's.storno' ? D.settings.storno : CX.gst;
ACT.stufeAdd = el => { const b = rootObj(el.dataset.r); const last = b.staffel[b.staffel.length - 1]; b.staffel.push({ tage: last ? Math.max(0, Math.round(last.tage / 2)) : 30, prozent: 100 }); staffelNeu(el.dataset.r); };
ACT.stufeDel = el => { const b = rootObj(el.dataset.r); b.staffel.splice(+el.dataset.i, 1); staffelNeu(el.dataset.r); };
function staffelNeu(r) {
  if (r === 's.storno') { save(); const c = $('#stornoCard'); if (c) c.outerHTML = stornoKarte(); }
  else { const f = $('#gstForm'); if (f) f.innerHTML = gstForm(); }
}
function stornoKarte() {
  const S = D.settings; if (!S.storno) S.storno = { aktiv: false, frueh: 0, staffel: [], zusatz: '' };
  return `<section class="card" id="stornoCard"><div class="ch"><h2>Stornobedingungen</h2></div>
    <p class="small mut">Stehen in jedem neuen Angebot. Beim Versenden bzw. Unterschreiben werden sie im Angebot festgehalten – spätere Änderungen hier betreffen nur neue Angebote.</p>
    ${fld('Stornobedingungen in neue Angebote aufnehmen', 's.storno.aktiv', { type: 'bool' })}
    ${S.storno.aktiv ? staffelHtml('s.storno', S.storno) + `<p class="hintbox" id="stornoVorschau">${esc(stornoText(stornoKopie(S.storno)))}</p>` : ''}</section>`;
}
const altS = HOOKS.s;
HOOKS.s = (p, v, e) => {
  if (altS) altS(p, v, e);
  if (p === 's.storno.aktiv') { const c = $('#stornoCard'); if (c) c.outerHTML = stornoKarte(); return; }
  if (p.startsWith('s.storno')) { const x = $('#stornoVorschau'); if (x) x.textContent = stornoText(stornoKopie(D.settings.storno)); }
};
// Pro Gig anpassen
ACT.stornoBearb = () => {
  const g = CX.g, x = g.storno, basis = x && x.eigen ? x : D.settings.storno || {};
  CX.gst = { modus: x ? (x.keine ? 'keine' : 'eigen') : 'standard', frueh: basis.frueh || 0, staffel: (basis.staffel || []).map(s => ({ ...s })), zusatz: basis.zusatz || '' };
  modal(`<h2>Stornobedingungen für diesen Gig</h2><div class="seg" id="gstSeg">${gstSeg()}</div><div id="gstForm">${gstForm()}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="gstSave">Übernehmen</button></div>`, { nofocus: true });
};
const gstSeg = () => [['standard', 'Standard aus Einstellungen'], ['eigen', 'Eigene Bedingungen'], ['keine', 'Keine']].map(([k, l]) => `<button class="${CX.gst.modus === k ? 'on' : ''}" data-act="gstModus" data-v="${k}">${l}</button>`).join('');
function gstForm() {
  const m = CX.gst.modus, S = D.settings;
  if (m === 'keine') return '<p class="hintbox">Im Angebot stehen keine Stornobedingungen.</p>';
  if (m === 'standard') return `<p class="hintbox">${S.storno && S.storno.aktiv ? esc(stornoText(stornoKopie(S.storno))) : 'In den Einstellungen sind keine Stornobedingungen aktiv.'}</p>`;
  return staffelHtml('gst', CX.gst) + `<p class="hintbox" id="gstVorschau">${esc(stornoText(stornoKopie(CX.gst)))}</p>`;
}
ACT.gstModus = el => { CX.gst.modus = el.dataset.v; $('#gstSeg').innerHTML = gstSeg(); $('#gstForm').innerHTML = gstForm(); };
HOOKS.gst = () => { const x = $('#gstVorschau'); if (x) x.textContent = stornoText(stornoKopie(CX.gst)); };
ACT.gstSave = () => {
  const g = CX.g, x = CX.gst;
  g.storno = x.modus === 'standard' ? null : x.modus === 'keine' ? { keine: true } : { eigen: true, ...stornoKopie(x) };
  log(g, 'Stornobedingungen: ' + (x.modus === 'standard' ? 'Standard' : x.modus === 'keine' ? 'keine' : 'eigene Bedingungen')); save(); closeModal(); renderGigLive();
};

// ===== Absage → Stornorechnung =====
function stornoHinweis(g) {
  if (!beauftragt(g) || direkt(g)) return '';
  const x = stornoBerechnen(g, D, (g.absage && g.absage.datum) || todayISO());
  return x.b ? `<p class="hintbox">Laut vereinbarten Stornobedingungen: Absage ${x.tage} Tage vor der Veranstaltung → <b>${x.prozent} % = ${eur(x.betrag)}</b>. Nach dem Speichern kannst du die Stornorechnung vorbereiten.</p>` : '<p class="hintbox">Im Angebot wurden keine Stornobedingungen festgehalten – eine Stornogebühr kannst du danach selbst festlegen.</p>';
}
function stornoBlock(g) {
  const S = D.settings, c = gigCalc(g, S), ab = g.absage || {};
  const rueck = c.bezahlt > 0 ? `<p class="hintbox warn">Bereits erhalten: ${eur(c.bezahlt)}.</p><div class="row"><button class="btn grad" data-act="stornoRueck">Rückzahlung erfassen</button></div>` : '';
  if (!beauftragt(g) || direkt(g)) return `<p class="mut">Abgesagt vor der Beauftragung – es fällt keine Stornogebühr an.</p>${rueck}`;
  if (ab.ohneStorno) return `<p class="mut">Ohne Stornogebühr abgeschlossen.</p>${rueck}<div class="row"><button class="btn ghost" data-act="nachricht" data-k="absage">Absage bestätigen (E-Mail)</button><button class="btn ghost sm" data-act="stornoDoch">Doch Stornorechnung erstellen</button></div>`;
  const datum = ab.datum || todayISO(), x = stornoBerechnen(g, D, datum), rest = x.betrag - c.bezahlt;
  return `<div class="storno"><p>${x.b ? `Laut vereinbarten Stornobedingungen: Absage am ${fmtD(datum)}, <b>${x.tage} Tage</b> vor der Veranstaltung → <b>${x.prozent} %</b> von ${eur(x.basis)} = <b class="num">${eur(x.betrag)}</b>` : 'Im Angebot wurden keine Stornobedingungen festgehalten – du kannst die Stornogebühr selbst festlegen.'}</p>
    <p class="small mut">Bereits erhalten: ${eur(c.bezahlt)}${x.b ? ` · ${rest >= 0 ? 'danach noch offen ' + eur(rest) : 'Rückzahlung ' + eur(-rest)}` : ''}</p>
    <div class="row"><button class="btn grad" data-act="stornoNeu">Stornorechnung vorbereiten</button><button class="btn ghost" data-act="nachricht" data-k="absage">Absage bestätigen (E-Mail)</button><button class="btn ghost sm" data-act="stornoOhne">Keine Stornogebühr</button></div></div>`;
}
ACT.stornoNeu = () => {
  const g = CX.g, datum = (g.absage && g.absage.datum) || todayISO(), x = stornoBerechnen(g, D, datum);
  CX.sto = { datum, prozent: x.prozent };
  modal(`<h2>Stornorechnung vorbereiten</h2><p class="small mut">Angebotsbetrag ${eur(x.basis)}${x.b ? ' · ' + esc(stornoText(x.b)) : ''}</p>
    <div class="f2">${fld('Absage erhalten am', 'sto.datum', { type: 'date' })}${fld('Stornogebühr in %', 'sto.prozent', { t: 'num', hint: x.b ? 'aus den vereinbarten Stornobedingungen – änderbar' : 'keine Bedingungen vereinbart' })}</div>
    <div id="stoRes" class="hintbox">${stoRes()}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="stornoSave">Als Rechnungsentwurf anlegen</button></div>`, { nofocus: true });
};
function stoRes() {
  const g = CX.g, x = stornoBerechnen(g, D, CX.sto.datum), p = +CX.sto.prozent || 0, b = Math.round(x.basis * p / 100), bez = gigCalc(g, D.settings).bezahlt;
  return `Absage ${x.tage} Tage vor der Veranstaltung · ${fmtNum(Math.round(p * 100), p % 1 ? 2 : 0)} % von ${eur(x.basis)} = <b>${eur(b)}</b><br>Bereits erhalten ${eur(bez)} → ${b - bez >= 0 ? 'noch offen ' + eur(b - bez) : 'Rückzahlung an den Kunden ' + eur(bez - b)}`;
}
HOOKS.sto = (p, v) => {
  if (p === 'sto.datum' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const x = stornoBerechnen(CX.g, D, v); if (x.b) { CX.sto.prozent = stornoProzent(x.b, x.tage); const i = $('#f_sto_prozent'); if (i) i.value = String(CX.sto.prozent).replace('.', ','); } }
  const r = $('#stoRes'); if (r) r.innerHTML = stoRes();
};
ACT.stornoSave = () => {
  const g = CX.g, s = CX.sto; if (!/^\d{4}-\d{2}-\d{2}$/.test(s.datum || '')) return toast('Bitte das Datum der Absage angeben.', 'err');
  const x = stornoBerechnen(g, D, s.datum), prozent = Math.min(100, Math.max(0, +s.prozent || 0)), betrag = Math.round(x.basis * prozent / 100);
  if (!(betrag > 0)) return toast('Die Stornogebühr ist 0 € – wähle stattdessen „Keine Stornogebühr“.', 'err');
  const c = gigCalc(g, D.settings), anp = {}; c.v.pos.forEach((p, i) => { anp[p.id || i] = { weg: true }; }); anp.verl = { weg: true };
  g.rechnung = {
    status: 'entwurf', created: nowTS(), gesendet: [], anp,
    extra: [{ text: 'Stornogebühr', detail: `${String(prozent).replace('.', ',')} % von ${eur(x.basis)} laut Stornobedingungen – Absage am ${fmtD(s.datum)}, ${x.tage} Tage vor der Veranstaltung`, menge: 1, einheit: 'pausch.', preis: betrag / 100 }],
    storno: { prozent, tage: x.tage, basis: x.basis, datum: s.datum }
  };
  if (g.absage) { g.absage.datum = s.datum; delete g.absage.ohneStorno; }
  log(g, `Stornorechnung vorbereitet: ${prozent} % = ${eur(betrag)}`); save(); closeModal(); renderGig(true); setTimeout(() => scrollSec('rechnung'), 60);
};
ACT.stornoOhne = async () => { const g = CX.g; if (!(await frage('Keine Stornogebühr?', 'Die Absage wird ohne Stornorechnung abgeschlossen. Bereits erhaltene Zahlungen solltest du danach zurückzahlen.', 'Ohne Gebühr abschließen'))) return; g.absage = g.absage || { datum: todayISO() }; g.absage.ohneStorno = true; log(g, 'Absage ohne Stornogebühr abgeschlossen'); save(); renderGig(true); };
ACT.stornoDoch = () => { const g = CX.g; if (g.absage) delete g.absage.ohneStorno; save(); renderGig(true); };
ACT.stornoRueck = () => {
  const g = CX.g, c = gigCalc(g, D.settings);
  CX.zr = { datum: todayISO(), betrag: Math.max(0, c.bezahlt), notiz: 'Rückzahlung nach Absage', art: 'bank' };
  modal(`<h2>Rückzahlung erfassen</h2><p class="mut small">Erhalten: ${eur(c.bezahlt)} – erfasse hier die Rückzahlung an die Kundin oder den Kunden.</p>
    <div class="f3">${fld('Datum', 'zr.datum', { type: 'date' })}${fld('Betrag', 'zr.betrag', { t: 'cent', pre: '€' })}${fld('Zahlungsweg', 'zr.art', { type: 'select', opts: [['bank', 'Überweisung'], ['bar', 'Bar (Kassabuch)']] })}</div>${fld('Notiz', 'zr.notiz')}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="stornoRueckSave">Rückzahlung speichern</button></div>`);
};
HOOKS.zr = () => {};
ACT.stornoRueckSave = () => {
  const g = CX.g, z = CX.zr, c = gigCalc(g, D.settings);
  if (!z.datum || !(z.betrag > 0)) return toast('Datum und Betrag angeben.', 'err');
  if (z.betrag > c.bezahlt) return toast(`Höchstens ${eur(c.bezahlt)} – so viel wurde bezahlt.`, 'err');
  g.zahlungen.push({ id: uid(), datum: z.datum, betrag: -z.betrag, notiz: z.notiz, art: z.art || 'bank', erfasst: nowTS() });
  log(g, `Rückzahlung ${eur(z.betrag)} vom ${fmtD(z.datum)} erfasst`); save(); closeModal(); toast('Rückzahlung erfasst.'); renderGig(true);
};

// ===== Einstellungen: Vorlagen bearbeiten =====
function vorlagenKarte() {
  const eig = D.settings.vorlagen || {};
  return `<section class="card" id="vorlagenCard"><div class="ch"><h2>E-Mail-Vorlagen</h2></div>
    <p class="small mut">Alle Kundennachrichten in der Sie-Form, passend zu Angebot und Rechnung. Platzhalter wie {anrede} oder {datum_lang} werden beim Versenden ausgefüllt.</p>
    <table class="tbl small"><tbody>${Object.entries(VORLAGEN).map(([k, t]) => `<tr class="click" data-act="vlEdit" data-k="${k}"><td><b>${esc(t.titel)}</b><small>${esc(vorlageText(k).betreff)}</small></td><td class="r">${eig[k] ? chip('angepasst', 'violet') : ''}</td></tr>`).join('')}</tbody></table></section>`;
}
ACT.vlEdit = el => {
  const k = el.dataset.k, t = vorlageText(k); CX.vl = { key: k, betreff: t.betreff, text: t.text };
  modal(`<h2>Vorlage: ${esc(VORLAGEN[k].titel)}</h2>${fld('Betreff', 'vl.betreff')}${fld('Text', 'vl.text', { type: 'area', rows: 16 })}
    <p class="small mut">Platzhalter antippen, um ihn an der Cursorposition einzufügen:</p><div class="chips">${PLATZHALTER.map(([p, d]) => `<button class="chip" data-act="vlPh" data-p="${p}" title="${esc(d)}">{${p}}</button>`).join('')}</div>
    <div class="row end"><button class="btn ghost sm" data-act="vlReset">Standard wiederherstellen</button><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="vlSave">Speichern</button></div>`, { wide: true, nofocus: true });
};
HOOKS.vl = () => {};
ACT.vlPh = el => { const ta = $('#f_vl_text'); if (!ta) return; const p = `{${el.dataset.p}}`, a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a; ta.value = ta.value.slice(0, a) + p + ta.value.slice(b); CX.vl.text = ta.value; ta.focus(); ta.selectionStart = ta.selectionEnd = a + p.length; };
ACT.vlReset = () => { const d = VORLAGEN[CX.vl.key]; CX.vl.betreff = d.betreff; CX.vl.text = d.text; $('#f_vl_betreff').value = d.betreff; $('#f_vl_text').value = d.text; };
ACT.vlSave = () => {
  const { key, betreff, text } = CX.vl, d = VORLAGEN[key], S = D.settings; S.vorlagen = S.vorlagen || {};
  if (betreff === d.betreff && text === d.text) delete S.vorlagen[key]; else S.vorlagen[key] = { betreff, text };
  save(); closeModal(); const c = $('#vorlagenCard'); if (c) c.outerHTML = vorlagenKarte(); toast('Vorlage gespeichert.');
};

// Verbindung zur Oberfläche
Object.assign(EXT, { angebotFelder, nachrichtenKarte, stornoBlock, stornoHinweis, fotoWahl, fotoBeimSignieren });
(EXT.kopfChips = EXT.kopfChips || []).push(kopfChip);
(EXT.liveInfo = EXT.liveInfo || []).push(g => { const st = (g.foto && g.foto.status) || 'offen'; return `<span class="small">${esc(FOTO[st].kurz)}</span>`; });
(EXT.einst = EXT.einst || []).push(stornoKarte, vorlagenKarte);

export { VORLAGEN, fotoBeimSignieren, gutschriftMail, mahnMail, rechnungMail, stornoLive, vorlage };

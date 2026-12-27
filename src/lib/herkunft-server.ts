// Wertet die vom Formular mitgeschickten Herkunftsdaten aus (siehe herkunft.ts).

const s = (v: unknown, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const QUELLEN: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)(yahoo|ecosia)\./, 'Suchmaschine'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)facebook\.com$|(^|\.)fb\.(com|me)$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)linktr\.ee$/, 'Linktree'],
  [/(^|\.)youtube\.com$/, 'YouTube'],
];

const UTM: Record<string, string> = {
  google: 'Google', ig: 'Instagram', instagram: 'Instagram', fb: 'Facebook', facebook: 'Facebook',
  tiktok: 'TikTok', whatsapp: 'WhatsApp', wa: 'WhatsApp', linktree: 'Linktree', qr: 'QR-Code',
  flyer: 'Flyer', plakat: 'Plakat', visitenkarte: 'Visitenkarte',
};

export function werteHerkunftAus(input: unknown) {
  const h = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const ref = s(h.ref).toLowerCase().replace(/[^a-z0-9.-]/g, '');
  const utm = s(h.utm_source).toLowerCase();
  const seite = s(h.seite, 120);
  const start = s(h.start, 120);

  let quelle = '';
  if (utm) quelle = UTM[utm] ?? s(h.utm_source, 40);
  else if (h.gclid) quelle = 'Google-Anzeige';
  else if (ref) quelle = QUELLEN.find(([re]) => re.test(ref))?.[1] ?? ref;
  else if (h.fbclid) quelle = 'Facebook/Instagram';
  else if (h.formular) quelle = 'Direkt oder unbekannt';
  if (s(h.utm_medium).toLowerCase() === 'cpc' && quelle && !quelle.includes('Anzeige')) quelle += '-Anzeige';

  const formular =
    h.formular === 'neu' ? 'Neue Website' :
    h.formular === 'v2' ? `Unterseite ${seite || '/v2'}` :
    h.formular === 'alt' ? (seite === '/alt' ? 'Alte Website (/alt)' : 'Alte Website') : '';

  const details = [
    ref && `Verweis: ${ref}`,
    start && `Einstieg: ${start}`,
    utm && `utm_source=${s(h.utm_source, 40)}`,
    s(h.utm_medium) && `utm_medium=${s(h.utm_medium, 40)}`,
    s(h.utm_campaign) && `utm_campaign=${s(h.utm_campaign, 60)}`,
  ].filter(Boolean).join(' · ');

  return { quelle, formular, details };
}

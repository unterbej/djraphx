// Herkunft einer Anfrage: Woher kam der Besucher (Google, Instagram, …) und über welches Formular?
// Gespeichert wird nur in sessionStorage des Besuchers (kein Cookie, keine IP) und erst beim Absenden
// zusammen mit der Anfrage an /api/booking geschickt.

export const HERKUNFT_KEY = 'djr-herkunft';

// Läuft beim ersten Seitenaufruf eines Besuchs und merkt sich Einstiegsseite, verweisende Website und
// Kampagnen-Parameter. Gleicher Code steht in public/v3/index.html (statische Seite).
export const HERKUNFT_SKRIPT = `(function(){try{var K='${HERKUNFT_KEY}';if(sessionStorage.getItem(K))return;var u=new URL(location.href),p=u.searchParams,r='',w=function(h){return h.replace(/^www\\./,'')};try{var h=new URL(document.referrer).hostname;if(h&&w(h)!==w(location.hostname))r=h}catch(e){}sessionStorage.setItem(K,JSON.stringify({ref:r,start:u.pathname,utm_source:p.get('utm_source')||'',utm_medium:p.get('utm_medium')||'',utm_campaign:p.get('utm_campaign')||'',gclid:p.has('gclid')?1:0,fbclid:p.has('fbclid')?1:0}))}catch(e){}})();`;

export type Formular = 'neu' | 'v2' | 'alt';

/** Im Browser: Herkunftsdaten für das Absenden einer Anfrage. */
export function herkunftFuerAnfrage(formular: Formular) {
  let h: Record<string, unknown> = {};
  try { h = JSON.parse(sessionStorage.getItem(HERKUNFT_KEY) || '{}'); } catch { /* ignorieren */ }
  return { ...h, formular, seite: typeof location !== 'undefined' ? location.pathname : '' };
}

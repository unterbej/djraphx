// DJ RaphX Buchhaltung – HTML-Grundgerüst der App
// ===== HÜLLE: Kopfleiste, Navigation, Bereiche für Inhalt, Dialoge und Meldungen =====
const SHELL_HTML = `<header class="top">
  <a class="brand" href="#start" aria-label="DJ RaphX Buchhaltung – Übersicht">
    <svg viewBox="0 0 250 48" aria-hidden="true"><defs><linearGradient id="lg1" x1="0" x2="1"><stop offset="0" stop-color="#6ee9f2"/><stop offset="1" stop-color="#3d6ff2"/></linearGradient><linearGradient id="lg2" x1="0" x2="1"><stop offset="0" stop-color="#d8f6ff"/><stop offset="1" stop-color="#4f7df5"/></linearGradient></defs>
      <g fill="url(#lg1)" stroke="url(#lg1)" stroke-width="1.4"><path d="M6 14C9.5 19 9.5 29 6 34C2.5 29 2.5 19 6 14Z" stroke="none"/><path d="M14 7C17.5 15 17.5 33 14 41C10.5 33 10.5 15 14 7Z" stroke="none"/><path d="M22 0C25.5 12 25.5 36 22 48C18.5 36 18.5 12 22 0Z" stroke="none"/><path d="M30 5C33.5 14 33.5 34 30 43C26.5 34 26.5 14 30 5Z" stroke="none"/><path d="M38 9C41.5 17 41.5 31 38 39C34.5 31 34.5 17 38 9Z" stroke="none"/><path d="M46 14C49.5 19 49.5 29 46 34C42.5 29 42.5 19 46 14Z" stroke="none"/><path d="M14 24H22M30 24H38" fill="none"/></g>
      <text x="60" y="34" font-family="DM Sans, sans-serif" font-weight="700" font-size="27" fill="url(#lg2)" letter-spacing=".5">DJ RAPHX</text></svg>
    <span class="bsub">Buchhaltung</span>
  </a>
  <nav class="tabs" aria-label="Hauptnavigation">
    <a href="#start" data-nav="start">Übersicht</a><a href="#heute" data-nav="heute">Heute</a><a href="#gigs" data-nav="gigs">Gigs</a><a href="#kalender" data-nav="kalender">Kalender</a><a href="#kunden" data-nav="kunden">Kunden</a><a href="#belege" data-nav="belege">Ausgaben</a><a href="#kassa" data-nav="kassa">Kassa</a><a href="#privat" data-nav="privat">Privat</a><a href="#anlagen" data-nav="anlagen">Anlagen</a><a href="#technik" data-nav="technik">Technik</a><a href="#musik" data-nav="musik">Musik</a><a href="#sparen" data-nav="sparen">Sparen</a><a href="#auswertung" data-nav="auswertung">Auswertung</a><a href="#einstellungen" data-nav="einstellungen" class="gear" aria-label="Einstellungen" title="Einstellungen"><i data-ico="gear"></i></a><a href="/admin" class="gear" aria-label="Zurück zum Website-Admin" title="Zurück zum Website-Admin"><i data-ico="admin"></i></a>
  </nav>
  <div class="tools"><span id="saveState" class="save busy">Lädt …</span><button class="btn ghost sm suchbtn asbtn" data-act="assistent" aria-label="Assistent (Strg/⌘ + J)" title="Assistent (Strg/⌘ + J)"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.4l-1.8-4.9L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg></button><button class="btn ghost sm suchbtn" data-act="suche" aria-label="Suchen (Strg/⌘ + K)" title="Suchen (Strg/⌘ + K)"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></button><button class="btn grad sm" data-act="neueAnfrage">+ Anfrage</button></div>
</header>
<div id="banner"></div>
<main id="main"></main>
<nav class="bnav" aria-label="Navigation">
  <a href="#start" data-nav="start"><i data-ico="home"></i>Übersicht</a><a href="#gigs" data-nav="gigs"><i data-ico="gigs"></i>Gigs</a><a href="#heute" data-nav="heute"><i data-ico="play"></i>Heute</a><a href="#kalender" data-nav="kalender"><i data-ico="cal"></i>Kalender</a><a href="#mehr" data-nav="mehr"><i data-ico="more"></i>Mehr</a>
</nav>
<input type="file" id="fileIn" hidden>
<div id="modalRoot"></div><div id="toast" class="toastwrap" aria-live="polite"></div>`;

export {
  SHELL_HTML
};

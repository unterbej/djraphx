import type { NextConfig } from "next";

// Unterseiten der neuen Website 3.0 (public/v3neu). Je Seite gibt es eine fertige HTML-Datei
// in public/v3neu/seiten/<pfad>.html, erzeugt mit `python3 scripts/v3-seiten.py`.
const V3_SEITEN = [
  'hochzeits-dj-kaernten', 'geburtstags-dj-kaernten', 'firmenfeier-dj-kaernten', 'club-dj-kaernten',
  'maturaball-dj-kaernten', 'zeltfest-dj-kaernten', 'ueber-mich', 'termine', 'faq', 'partner',
  'bewertungen', 'anfrage', 'impressum', 'datenschutz', 'agb',
];
const SEITEN = `:slug(${V3_SEITEN.join('|')})`;

// Launch-Schalter: Erst wenn in Vercel die Umgebungsvariable V3_LIVE=1 gesetzt ist, wird die
// neue Website zur Startseite. Ohne den Schalter bleibt alles wie bisher und die neue Seite ist
// nur als Vorschau unter /v3 erreichbar (für Suchmaschinen gesperrt). Zurück: Variable entfernen
// und neu deployen.
const V3_LIVE = process.env.V3_LIVE === '1';

// Alte Adressen -> neue Adressen (nur nach dem Launch aktiv)
const ALT_ZU_NEU: [string, string][] = [
  ['/hochzeit', '/hochzeits-dj-kaernten'],
  ['/firmenfeier', '/firmenfeier-dj-kaernten'],
  ['/weihnachtsfeier', '/firmenfeier-dj-kaernten'],
  ['/geburtstag', '/geburtstags-dj-kaernten'],
  ['/maturaball', '/maturaball-dj-kaernten'],
  ['/zeltfest', '/zeltfest-dj-kaernten'],
  ['/club', '/club-dj-kaernten'],
  ['/v3/rechtliches', '/impressum'],
  ['/v3', '/'],
  [`/v3/${SEITEN}`, '/:slug'],
];

const nextConfig: NextConfig = {
  images: {
    localPatterns: [{ pathname: '/**' }],
  },
  serverExternalPackages: ['bcryptjs', '@libsql/client', 'sharp'],
  allowedDevOrigins: ['unterbej.at'],
  async redirects() {
    return V3_LIVE ? ALT_ZU_NEU.map(([source, destination]) => ({ source, destination, permanent: true })) : [];
  },
  async headers() {
    // Vorschau nicht in Google aufnehmen (Crawlen bleibt erlaubt, damit die Sperre gelesen wird)
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return [
      { source: '/v3neu/index.html', headers: noindex },
      { source: '/v3neu/seiten/:path*', headers: noindex },
      ...(V3_LIVE ? [] : [
        { source: '/v3', headers: noindex },
        { source: `/v3/${SEITEN}`, headers: noindex },
      ]),
    ];
  },
  // Startseite = Website 3 (fertige statische Seite in public/v3). Die alte Startseite liegt unter /alt.
  async rewrites() {
    return {
      // Neue Website 3.0 mit Terminplakaten (public/v3neu) unter /v3. Die Startseite bleibt vorerst wie sie ist.
      // beforeFiles, weil sonst der Ordner public/v3 (index.html) zuerst ausgeliefert wird.
      beforeFiles: [
        { source: '/v3', destination: '/v3neu/index.html' },
        { source: `/v3/${SEITEN}`, destination: '/v3neu/seiten/:slug.html' },
        ...(V3_LIVE ? [
          { source: '/', destination: '/v3neu/index.html' },
          { source: `/${SEITEN}`, destination: '/v3neu/seiten/:slug.html' },
        ] : []),
      ],
      afterFiles: [
        { source: '/', destination: '/v3/index.html' },
        { source: '/v3/rechtliches', destination: '/v3/rechtliches.html' },
        // Erlebnis-Unterseiten je Anlass (public/v3/anlass/*.html, erzeugt aus einer Vorlage)
        ...['hochzeit', 'firmenfeier', 'weihnachtsfeier', 'geburtstag', 'maturaball', 'zeltfest', 'club'].map((s) => ({ source: `/${s}`, destination: `/v3/anlass/${s}.html` })),
      ],
      fallback: [],
    };
  },
};

export default nextConfig;

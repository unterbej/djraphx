import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    localPatterns: [{ pathname: '/**' }],
  },
  serverExternalPackages: ['bcryptjs', '@libsql/client', 'sharp'],
  allowedDevOrigins: ['unterbej.at'],
  // Startseite = Website 3 (fertige statische Seite in public/v3). Die alte Startseite liegt unter /alt.
  async rewrites() {
    return [
      { source: '/', destination: '/v3/index.html' },
      // Website 3.0 auch direkt unter /v3 erreichbar (canonical zeigt auf die Startseite)
      { source: '/v3', destination: '/v3/index.html' },
      { source: '/v3/rechtliches', destination: '/v3/rechtliches.html' },
      // Erlebnis-Unterseiten je Anlass (public/v3/anlass/*.html, erzeugt aus einer Vorlage)
      ...['hochzeit', 'firmenfeier', 'weihnachtsfeier', 'geburtstag', 'maturaball', 'zeltfest', 'club'].map((s) => ({ source: `/${s}`, destination: `/v3/anlass/${s}.html` })),
    ];
  },
};

export default nextConfig;

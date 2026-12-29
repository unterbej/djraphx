import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    localPatterns: [{ pathname: '/**' }],
  },
  serverExternalPackages: ['bcryptjs', '@libsql/client', 'sharp'],
  allowedDevOrigins: ['unterbej.at'],
  // Startseite = neue Website 3.0 (public/v3neu). Ganz alte Startseite unter /alt.
  async rewrites() {
    return {
      // Neue Website 3.0 mit Terminplakaten (public/v3neu) unter /v3. Die Startseite bleibt vorerst wie sie ist.
      // beforeFiles, weil sonst der Ordner public/v3 (index.html) zuerst ausgeliefert wird.
      // Seit 29.12.2026 ist sie auch die Startseite. Die vorige Startseite liegt weiter unter /v3/index.html.
      beforeFiles: [
        { source: '/', destination: '/v3neu/index.html' },
        { source: '/v3', destination: '/v3neu/index.html' },
      ],
      afterFiles: [
        { source: '/v3/rechtliches', destination: '/v3/rechtliches.html' },
        // Erlebnis-Unterseiten je Anlass (public/v3/anlass/*.html, erzeugt aus einer Vorlage)
        ...['hochzeit', 'firmenfeier', 'weihnachtsfeier', 'geburtstag', 'maturaball', 'zeltfest', 'club'].map((s) => ({ source: `/${s}`, destination: `/v3/anlass/${s}.html` })),
      ],
      fallback: [],
    };
  },
};

export default nextConfig;

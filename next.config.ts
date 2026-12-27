import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    localPatterns: [{ pathname: '/**' }],
  },
  serverExternalPackages: ['bcryptjs', '@libsql/client', 'sharp'],
  allowedDevOrigins: ['unterbej.at'],
  // Startseite = Website 3 (fertige statische Seite in public/v3). Die alte Startseite liegt unter /alt.
  async redirects() {
    return [{ source: '/v3', destination: '/', permanent: false }];
  },
  async rewrites() {
    return [
      { source: '/', destination: '/v3/index.html' },
      { source: '/v3/rechtliches', destination: '/v3/rechtliches.html' },
    ];
  },
};

export default nextConfig;

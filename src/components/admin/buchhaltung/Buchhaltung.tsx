'use client';

// DJ RaphX Buchhaltung – lädt die App-Module (src/lib/buchhaltung) erst im Browser
// und baut sie in das <div class="bh"> ein (auch eingebettet im Admin, dann mit fremdeRouten = Admin-Seiten). Daten kommen über /api/admin/buchhaltung.
import { useEffect, useRef } from 'react';

export default function Buchhaltung({ fremdeRouten }: { fremdeRouten?: string[] } = {}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vorbei = false;
    let stoppe: (() => void) | null = null;
    import('@/lib/buchhaltung/index').then(app => {
      if (vorbei || !ref.current) return;
      app.starteBuchhaltung(ref.current, { debug: process.env.NODE_ENV !== 'production', fremdeRouten });
      stoppe = app.stoppeBuchhaltung;
    });
    return () => {
      vorbei = true;
      if (stoppe) stoppe();
    };
  }, []);

  return (
    <>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:opsz,wght@9..40,400..700&display=swap"
        precedence="default"
      />
      <div ref={ref} className="bh" />
    </>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { StudioLogo } from './studio-icons';
import { useRouter } from 'next/navigation';

export default function AdminLogin() {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const [thema, setThema] = useState('dunkel');
  useEffect(() => { try { const t = localStorage.getItem('studio-thema'); if (t === 'hell' || (!t && matchMedia('(prefers-color-scheme: light)').matches)) setThema('hell'); } catch { /* egal */ } }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    if (res.ok) {
      router.push('/admin');
      router.refresh();
    } else {
      const data = await res.json();
      setError(data.error || 'Falsches Passwort');
      setLoading(false);
    }
  };

  return (
    <div className="adm" data-theme={thema}>
      <main className="adm-login">
        <div className="adm-login-box">
          <div className="adm-login-marke"><StudioLogo /></div>
          <div className="adm-card" style={{ padding: 'clamp(24px,5vw,36px)' }}>
            <h1 style={{ marginBottom: '6px' }}>Anmelden</h1>
            <p style={{ color: 'var(--dim)', fontSize: '14.5px', marginBottom: '22px' }}>Willkommen in DJ RAPHX Studio. Melde dich mit deinem Passwort an.</p>
            <form onSubmit={handleLogin}>
              <div className="field" style={{ marginBottom: '20px' }}>
                <label htmlFor="pw">Passwort</label>
                <input
                  type="password"
                  id="pw"
                  value={pw}
                  onChange={e => setPw(e.target.value)}
                  placeholder="Passwort"
                  autoComplete="current-password"
                  autoFocus
                />
              </div>
              {error && <p role="alert" style={{ color: '#f87171', fontSize: '14px', marginBottom: '16px' }}>{error}</p>}
              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: '46px', fontSize: '15px' }} disabled={loading}>
                {loading ? 'Anmelden …' : 'Anmelden'}
              </button>
            </form>
          </div>
          <p style={{ textAlign: 'center', marginTop: '20px', fontSize: '14px' }}>
            <a href="/" style={{ color: 'var(--dim)', textDecoration: 'none' }}>← Zurück zur Webseite</a>
          </p>
        </div>
      </main>
    </div>
  );
}

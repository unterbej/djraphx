'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminLogin() {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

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
    <div className="adm">
      <main className="adm-login">
        <div className="adm-login-box">
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <span className="adm-logo" style={{ fontSize: '34px' }}>DJ RAPHX</span>
            <p style={{ color: 'var(--dim)', fontSize: '15px', marginTop: '10px' }}>Admin-Bereich</p>
          </div>
          <div className="adm-card" style={{ padding: 'clamp(24px,5vw,36px)' }}>
            <h1 style={{ marginBottom: '6px' }}>Anmelden</h1>
            <p style={{ color: 'var(--dim)', fontSize: '15px', marginBottom: '24px' }}>Mit deinem Admin-Passwort.</p>
            <form onSubmit={handleLogin}>
              <div className="field" style={{ marginBottom: '20px' }}>
                <label htmlFor="pw">Passwort</label>
                <input
                  type="password"
                  id="pw"
                  value={pw}
                  onChange={e => setPw(e.target.value)}
                  placeholder="Admin-Passwort"
                  autoComplete="current-password"
                  autoFocus
                />
              </div>
              {error && <p role="alert" style={{ color: '#f87171', fontSize: '14px', marginBottom: '16px' }}>{error}</p>}
              <button type="submit" className="btn btn-primary" style={{ width: '100%', minHeight: '52px', fontSize: '16px' }} disabled={loading}>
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

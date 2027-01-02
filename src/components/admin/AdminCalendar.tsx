'use client';

import { useEffect, useState } from 'react';
import { IcoPlus, IcoEdit, IcoTrash, IcoSave, IcoClose } from './icons';
import { PRIVAT_TITEL } from '@/lib/kalender-oeffentlich';

interface CalEvent { id: number; date: string; title: string; location?: string; oeffentlich?: boolean; zeit?: string; zeit_bis?: string; }

const zeitText = (von?: string, bis?: string) => (von && bis ? `${von}–${bis} Uhr` : von ? `ab ${von} Uhr` : bis ? `bis ${bis} Uhr` : '');

export default function AdminCalendar() {
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDate, setNewDate] = useState('');
  const [newZeit, setNewZeit] = useState('');
  const [newZeitBis, setNewZeitBis] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newLocation, setNewLocation] = useState('');
  // null = noch nicht angeklickt: dann am Titel erkennen („Privat …“ = nicht öffentlich)
  const [newPub, setNewPub] = useState<boolean | null>(null);
  const newPubShown = newPub ?? !PRIVAT_TITEL.test(newTitle);
  const [adding, setAdding] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editZeit, setEditZeit] = useState('');
  const [editZeitBis, setEditZeitBis] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editPub, setEditPub] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/calendar');
    const data = await res.json();
    setEvents(Array.isArray(data) ? data : []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const addEvent = async () => {
    if (!newDate || !newTitle.trim()) { setError('Datum und Titel erforderlich'); return; }
    setAdding(true); setError('');
    const res = await fetch('/api/admin/calendar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: newDate, title: newTitle, location: newLocation, oeffentlich: newPubShown, zeit: newZeit, zeitBis: newZeitBis }),
    });
    if (res.ok) { setNewDate(''); setNewTitle(''); setNewLocation(''); setNewPub(null); setNewZeit(''); setNewZeitBis(''); load(); }
    else { const d = await res.json(); setError(d.error || 'Fehler'); }
    setAdding(false);
  };

  const startEdit = (ev: CalEvent) => { setEditId(ev.id); setEditDate(ev.date); setEditTitle(ev.title); setEditLocation(ev.location || ''); setEditPub(ev.oeffentlich !== false); setEditZeit(ev.zeit || ''); setEditZeitBis(ev.zeit_bis || ''); };

  const saveEdit = async () => {
    if (!editDate || !editTitle.trim()) return;
    setSaving(true);
    await fetch('/api/admin/calendar', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editId, date: editDate, title: editTitle, location: editLocation, oeffentlich: editPub, zeit: editZeit, zeitBis: editZeitBis }),
    });
    setEditId(null); setSaving(false); load();
  };

  // Bisher verwendete Locations als Vorschläge
  const knownLocations = Array.from(new Set(events.map(e => (e.location || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'de'));

  const deleteEvent = async (id: number) => {
    if (!confirm('Event wirklich löschen?')) return;
    await fetch('/api/admin/calendar', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    load();
  };

  const timeIn: React.CSSProperties = { background: 'rgba(255,255,255,.05)', border: '1px solid var(--border2)', color: 'var(--text)', padding: '8px 10px', borderRadius: '8px', fontFamily: 'inherit', fontSize: '13px', width: '110px' };
  const pubLabel: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text)', cursor: 'pointer', minHeight: '46px', whiteSpace: 'nowrap' };
  const pubBox: React.CSSProperties = { width: '18px', height: '18px', accentColor: '#2563eb', cursor: 'pointer' };

  const card = { background: 'var(--card)', border: '1px solid var(--ln)', borderRadius: '16px' };
  const iconBtn = (color = 'var(--text)', borderColor = 'var(--border2)'): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: '6px',
    minHeight: '38px', padding: '0 16px', borderRadius: '99px', border: `1px solid ${borderColor}`,
    color, fontSize: '14px', fontWeight: 500, cursor: 'pointer', background: 'transparent',
    fontFamily: 'inherit', transition: 'all .2s', whiteSpace: 'nowrap',
  });

  return (
    <div>
      <h1>Kalender</h1>
      <p style={{ color: 'var(--dim)', fontSize: '15px', margin: '6px 0 24px' }}>Termine eintragen. Sie erscheinen automatisch auf der Webseite.</p>

      {/* Add new event */}
      <div style={{ ...card, padding: '24px', marginBottom: '24px' }}>
        <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Neuer Termin</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <div className="field">
            <label>Datum</label>
            <input type="date" value={newDate} onChange={e => setNewDate(e.target.value)} style={{ color: 'var(--text)' }} />
          </div>
          <div className="field">
            <label>Uhrzeit <span style={{ color: 'var(--muted)' }}>(optional)</span></label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input type="time" aria-label="Beginn" value={newZeit} onChange={e => setNewZeit(e.target.value)} style={{ color: 'var(--text)', minWidth: 0 }} />
              <span style={{ color: 'var(--muted)' }}>–</span>
              <input type="time" aria-label="Ende" value={newZeitBis} onChange={e => setNewZeitBis(e.target.value)} style={{ color: 'var(--text)', minWidth: 0 }} />
            </div>
          </div>
          <div className="field">
            <label>Titel</label>
            <input type="text" value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="z.B. Privat ausgebucht" style={{ color: 'var(--text)' }} />
          </div>
          <div className="field">
            <label>Location <span style={{ color: 'var(--muted)' }}>(optional)</span></label>
            <input type="text" list="cal-locations" value={newLocation} onChange={e => setNewLocation(e.target.value)} placeholder="z.B. Senita's Treff, Feffernitz" style={{ color: 'var(--text)' }} />
          </div>
          <label style={pubLabel}>
            <input type="checkbox" checked={newPubShown} onChange={e => setNewPub(e.target.checked)} style={pubBox} />
            Öffentliche Veranstaltung
          </label>
          <button onClick={addEvent} disabled={adding} className="btn btn-primary" style={{ minHeight: '48px' }}>
            <IcoPlus size={14} /> {adding ? 'Hinzufügen …' : 'Hinzufügen'}
          </button>
        </div>
        <datalist id="cal-locations">{knownLocations.map(l => <option key={l} value={l} />)}</datalist>
        <p style={{ color: 'var(--dim)', fontSize: '13px', marginTop: '12px', lineHeight: 1.6 }}>Mehrere Termine am selben Tag sind möglich. Öffentliche Veranstaltungen erscheinen auf der Webseite blau, mit Titel, Uhrzeit und Location. Alle anderen Termine zeigen nur „schon gebucht“ – Titel und Location bleiben intern.</p>
        {error && <p style={{ color: '#f87171', fontSize: '14px', marginTop: '8px' }}>{error}</p>}
      </div>

      {/* Event list */}
      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--ln)' }}>
          <h3 style={{ fontSize: '20px' }}>Termine ({events.length})</h3>
        </div>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--dim)' }}>Laden …</div>
        ) : events.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--dim)' }}>Keine Events.</div>
        ) : (
          <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
            {events.map(ev => (
              <div key={ev.id} style={{ padding: '14px 24px', borderBottom: '1px solid var(--ln)', display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                {editId === ev.id ? (
                  <>
                    <input type="date" value={editDate} onChange={e => setEditDate(e.target.value)} style={{ background: 'rgba(255,255,255,.05)', border: '1px solid var(--border2)', color: 'var(--text)', padding: '8px 12px', borderRadius: '8px', fontFamily: 'inherit', fontSize: '13px', width: '160px' }} />
                    <input type="time" aria-label="Beginn" value={editZeit} onChange={e => setEditZeit(e.target.value)} style={timeIn} />
                    <input type="time" aria-label="Ende" value={editZeitBis} onChange={e => setEditZeitBis(e.target.value)} style={timeIn} />
                    <input type="text" value={editTitle} onChange={e => setEditTitle(e.target.value)} placeholder="Titel" style={{ background: 'rgba(255,255,255,.05)', border: '1px solid var(--border2)', color: 'var(--text)', padding: '8px 12px', borderRadius: '8px', fontFamily: 'inherit', fontSize: '13px', flex: 1, minWidth: '160px' }} />
                    <input type="text" list="cal-locations" value={editLocation} onChange={e => setEditLocation(e.target.value)} placeholder="Location (optional)" aria-label="Location" style={{ background: 'rgba(255,255,255,.05)', border: '1px solid var(--border2)', color: 'var(--text)', padding: '8px 12px', borderRadius: '8px', fontFamily: 'inherit', fontSize: '13px', flex: 1, minWidth: '160px' }} />
                    <label style={pubLabel}>
                      <input type="checkbox" checked={editPub} onChange={e => setEditPub(e.target.checked)} style={pubBox} />
                      Öffentlich
                    </label>
                    <button onClick={saveEdit} disabled={saving} style={{ ...iconBtn('#fff', 'transparent'), background: 'linear-gradient(90deg,#22d3ee,#2563eb)' }}>
                      <IcoSave /> {saving ? 'Speichern …' : 'Speichern'}
                    </button>
                    <button onClick={() => setEditId(null)} style={iconBtn()}>
                      <IcoClose size={13} /> Abbrechen
                    </button>
                  </>
                ) : (
                  <>
                    <span style={{ fontFamily: 'var(--d)', fontWeight: 700, fontSize: '16px', color: 'var(--text)', minWidth: '120px' }}>
                      {new Date(ev.date + 'T12:00:00').toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      {zeitText(ev.zeit, ev.zeit_bis) && <span style={{ display: 'block', fontFamily: 'var(--font-b)', fontWeight: 400, fontSize: '13px', color: 'var(--dim)' }}>{zeitText(ev.zeit, ev.zeit_bis)}</span>}
                    </span>
                    <span style={{ flex: 1, fontSize: '14px', color: 'var(--text)' }}>
                      {ev.title}
                      <span className={`adm-badge ${ev.oeffentlich ? 'new' : 'done'}`} style={{ marginLeft: '10px', verticalAlign: 'middle', fontSize: '12px', padding: '2px 10px' }}>
                        {ev.oeffentlich ? 'Öffentlich' : 'Privat'}
                      </span>
                      {ev.location && <span style={{ display: 'block', fontSize: '13px', color: 'var(--dim)', marginTop: '3px' }}>{ev.location}</span>}
                    </span>
                    <button
                      onClick={() => startEdit(ev)}
                      style={iconBtn()}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,.06)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <IcoEdit /> Bearbeiten
                    </button>
                    <button onClick={() => deleteEvent(ev.id)} style={iconBtn('#f87171', 'rgba(239,68,68,.4)')}>
                      <IcoTrash /> Löschen
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

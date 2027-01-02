'use client';

import { useEffect, useState } from 'react';
import { IcoClose, IcoTrash, IcoSave } from './icons';

interface Booking {
  id: number;
  name: string;
  email: string;
  phone: string;
  event_date: string;
  event_type: string;
  message: string;
  status: string;
  created_at: string;
  notes: string;
  quelle?: string;
  formular?: string;
  herkunft?: string;
}

// created_at kommt aus SQLite als UTC ohne Zeitzone ("2026-12-21 15:23:46")
const eingang = (s: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z');

const STATUS_COLORS: Record<string, string> = {
  new: '#0EA5FF',
  confirmed: '#22c55e',
  cancelled: '#ff5577',
  done: '#9aa0c4',
};

const STATUS_LABELS: Record<string, string> = {
  new: 'Neu',
  confirmed: 'Bestätigt',
  cancelled: 'Abgesagt',
  done: 'Erledigt',
};

export default function AdminBookings({ oeffneId, startFilter }: { oeffneId?: number | null; startFilter?: string } = {}) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState(startFilter || 'all');

  const load = async () => {
    setLoading(true);
    const res = await fetch('/api/admin/bookings');
    const data = await res.json();
    setBookings(data);
    setLoading(false);
    return data as Booking[];
  };

  useEffect(() => {
    load().then(list => {
      // aus dem Dashboard: bestimmte Anfrage gleich öffnen
      const b = oeffneId ? list.find(x => x.id === oeffneId) : null;
      if (b) { setSelected(b); setEditNotes(b.notes || ''); setEditStatus(b.status); }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oeffneId]);

  const openBooking = (b: Booking) => {
    setSelected(b);
    setEditNotes(b.notes || '');
    setEditStatus(b.status);
  };

  const saveBooking = async () => {
    if (!selected) return;
    setSaving(true);
    await fetch('/api/admin/bookings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: selected.id, status: editStatus, notes: editNotes }),
    });
    setSaving(false);
    setSelected(null);
    load();
  };

  const deleteBooking = async (id: number) => {
    if (!confirm('Buchung wirklich löschen?')) return;
    await fetch('/api/admin/bookings', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    setSelected(null);
    load();
  };

  const filtered = filter === 'all' ? bookings : bookings.filter(b => b.status === filter);

  const anzahl = (st: string) => bookings.filter(b => b.status === st).length;

  return (
    <div>
      <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',marginBottom:'24px',flexWrap:'wrap',gap:'16px'}}>
        <div>
          <h1>Buchungen</h1>
          <p style={{color:'var(--dim)',fontSize:'15px',marginTop:'6px'}}>Alle Anfragen aus dem Formular. Zum Bearbeiten eine Anfrage anklicken.</p>
        </div>
      </div>

      {/* Kennzahlen im Stil von „DJ RAPHX in Zahlen“ */}
      <div className="adm-stats" style={{marginBottom:'28px'}}>
        {[
          { label: 'Anfragen gesamt', value: bookings.length },
          { label: 'Neu', value: anzahl('new') },
          { label: 'Bestätigt', value: anzahl('confirmed') },
          { label: 'Abgesagt', value: anzahl('cancelled') },
        ].map(s => (
          <div key={s.label} className="adm-stat"><b>{loading ? '–' : s.value}</b><span>{s.label}</span></div>
        ))}
      </div>

      <div role="group" aria-label="Nach Status filtern" style={{display:'flex',gap:'8px',flexWrap:'wrap',marginBottom:'16px'}}>
        {['all', 'new', 'confirmed', 'cancelled', 'done'].map(f => (
          <button key={f} type="button" className="adm-pill" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'Alle' : STATUS_LABELS[f]}
            <small>{f === 'all' ? bookings.length : anzahl(f)}</small>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="adm-card" style={{textAlign:'center',padding:'56px',color:'var(--dim)'}}>Laden …</div>
      ) : filtered.length === 0 ? (
        <div className="adm-card" style={{padding:'56px',textAlign:'center'}}>
          <p style={{color:'var(--dim)'}}>Keine Buchungen gefunden.</p>
        </div>
      ) : (
        <div style={{display:'flex',flexDirection:'column',gap:'10px'}}>
          {filtered.map(b => (
            <button type="button" key={b.id} onClick={() => openBooking(b)} className="adm-card klick" style={{
              padding:'18px 22px', cursor:'pointer', display:'flex', alignItems:'center', gap:'18px', flexWrap:'wrap',
              textAlign:'left', color:'inherit', font:'inherit', width:'100%',
            }}>
              <div style={{flex:1,minWidth:'200px'}}>
                <div style={{fontFamily:'var(--d)',fontWeight:700,fontSize:'17px',marginBottom:'3px'}}>{b.name}</div>
                <div style={{fontSize:'14px',color:'var(--dim)'}}>{[b.email, b.phone].filter(Boolean).join(' · ')}</div>
                {b.quelle && <div style={{fontSize:'13px',color:'var(--cyan)',marginTop:'4px'}}>Woher: {b.quelle}{b.formular ? ` · ${b.formular}` : ''}</div>}
              </div>
              <div style={{minWidth:'130px'}}>
                <div style={{fontSize:'15px',color:'var(--text)',fontWeight:600}}>{b.event_date ? new Date(b.event_date).toLocaleDateString('de-AT', {day:'2-digit',month:'2-digit',year:'numeric'}) : 'Datum offen'}</div>
                <div style={{fontSize:'13px',color:'var(--dim)',marginTop:'2px'}}>{b.event_type}</div>
              </div>
              <div style={{minWidth:'110px',textAlign:'right'}}>
                <span className={`adm-badge ${STATUS_COLORS[b.status] ? b.status : 'done'}`}>{STATUS_LABELS[b.status] || b.status}</span>
              </div>
              <div style={{fontSize:'13px',color:'var(--muted)',minWidth:'86px',textAlign:'right'}}>
                {eingang(b.created_at).toLocaleDateString('de-AT')}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detail-Fenster */}
      {selected && (
        <div className="adm-modal-bg" onClick={e => { if (e.target === e.currentTarget) setSelected(null); }}>
          <div className="adm-modal" role="dialog" aria-modal="true" aria-labelledby="bk-h">
            <button type="button" className="adm-x" onClick={() => setSelected(null)} aria-label="Schließen"><IcoClose /></button>
            <div style={{display:'flex',alignItems:'center',gap:'12px',flexWrap:'wrap',marginBottom:'22px',paddingRight:'44px'}}>
              <h2 id="bk-h" style={{fontSize:'26px'}}>Buchung #{selected.id}</h2>
              <span className={`adm-badge ${STATUS_COLORS[selected.status] ? selected.status : 'done'}`}>{STATUS_LABELS[selected.status] || selected.status}</span>
            </div>

            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:'12px',marginBottom:'20px'}}>
              {[
                ['Name', selected.name],
                ['E-Mail', selected.email || '—'],
                ['Telefon', selected.phone || '—'],
                ['Event-Datum', (selected.event_date ? new Date(selected.event_date).toLocaleDateString('de-AT', {weekday:'long',day:'2-digit',month:'long',year:'numeric'}) : 'Noch offen')],
                ['Eventtyp', selected.event_type],
                ['Eingegangen', eingang(selected.created_at).toLocaleString('de-AT', {timeZone:'Europe/Vienna'})],
                ['Woher', selected.quelle || 'Nicht erfasst (vor dem 27.12.2026)'],
                ['Formular', selected.formular || '—'],
                ...(selected.herkunft ? [['Details', selected.herkunft]] : []),
              ].map(([l, v]) => (
                <div key={l} className="adm-info">
                  <small>{l}</small>
                  <div style={{fontSize:'15px',fontWeight:500,overflowWrap:'anywhere'}}>{v}</div>
                </div>
              ))}
            </div>

            {selected.message && (
              <div style={{marginBottom:'20px'}}>
                <div style={{fontSize:'13px',color:'var(--dim)',marginBottom:'8px',fontWeight:500}}>Nachricht</div>
                <div className="adm-info" style={{fontSize:'15px',color:'#e6e9ef',lineHeight:1.65,whiteSpace:'pre-wrap'}}>{selected.message}</div>
              </div>
            )}

            <div className="field" style={{marginBottom:'16px',maxWidth:'280px'}}>
              <label htmlFor="bk-st">Status</label>
              <select id="bk-st" value={editStatus} onChange={e => setEditStatus(e.target.value)}>
                <option value="new">Neu</option>
                <option value="confirmed">Bestätigt</option>
                <option value="cancelled">Abgesagt</option>
                <option value="done">Erledigt</option>
              </select>
            </div>
            <div className="field" style={{marginBottom:'24px'}}>
              <label htmlFor="bk-no">Interne Notizen</label>
              <textarea id="bk-no" value={editNotes} onChange={e => setEditNotes(e.target.value)} placeholder="Notizen zur Buchung …" style={{minHeight:'96px',resize:'vertical'}} />
            </div>

            <div style={{display:'flex',gap:'10px',justifyContent:'flex-end',flexWrap:'wrap'}}>
              <button type="button" onClick={() => deleteBooking(selected.id)} className="btn" style={{border:'1px solid rgba(239,68,68,.4)',background:'transparent',color:'#f87171'}}>
                <IcoTrash /> Löschen
              </button>
              <button type="button" onClick={saveBooking} className="btn btn-primary" disabled={saving}>
                <IcoSave size={14} /> {saving ? 'Speichern …' : 'Speichern'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

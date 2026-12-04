// Veranstaltungsfragebogen für Kund:innen (öffentlich, nur mit geheimem Link)
// Der Link wird in der Buchhaltung pro Gig erzeugt. Antworten landen in buchhaltung_fragebogen und werden in der App übernommen.

export type Punkt = { id: string; titel: string; zeit: string; song: string; version: string; start: string; zeichen: string; notiz: string };
export type Kontakt = { id: string; name: string; rolle: string; telefon: string };
export type Antwort = { punkte: Punkt[]; kontakte: Kontakt[]; nogos: string; wuensche: string; playlistLink: string; nachricht: string };
export type Vorlage = Antwort & { titel: string; datum: string; kunde: string; dj: string };

const str = (v: unknown, max: number) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const id = (v: unknown) => { const s = str(v, 40); return /^[\w-]+$/.test(s) ? s : 'k' + Math.random().toString(36).slice(2, 10); };
const liste = (v: unknown, max: number) => (Array.isArray(v) ? v : []).slice(0, max) as Record<string, unknown>[];

export function bereinige(x: unknown): Antwort {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const link = str(o.playlistLink, 500);
  return {
    punkte: liste(o.punkte, 40).map(p => ({
      id: id(p.id), titel: str(p.titel, 120), zeit: /^\d{1,2}:\d{2}$/.test(str(p.zeit, 5)) ? str(p.zeit, 5) : '',
      song: str(p.song, 200), version: str(p.version, 120), start: str(p.start, 12), zeichen: str(p.zeichen, 120), notiz: str(p.notiz, 600),
    })).filter(p => p.titel || p.song || p.notiz),
    kontakte: liste(o.kontakte, 12).map(k => ({ id: id(k.id), name: str(k.name, 120), rolle: str(k.rolle, 120), telefon: str(k.telefon, 40) })).filter(k => k.name || k.telefon),
    nogos: str(o.nogos, 4000), wuensche: str(o.wuensche, 6000),
    playlistLink: /^https:\/\/[^\s<>"']+$/i.test(link) ? link : '',
    nachricht: str(o.nachricht, 3000),
  };
}
export function bereinigeVorlage(x: unknown): Vorlage {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { ...bereinige(o), titel: str(o.titel, 200), datum: str(o.datum, 60), kunde: str(o.kunde, 120), dj: str(o.dj, 80) };
}

// 'YYYY-MM-DD HH:MM:SS' (UTC aus SQLite) → „12.06.2027, 21:30 Uhr“ (Wien)
export function wienZeit(utc: string): string {
  const d = new Date(utc.replace(' ', 'T') + 'Z');
  return isNaN(+d) ? '' : d.toLocaleString('de-AT', { timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export function seite(token: string, v: Vorlage, antwort: Antwort | null, eingereicht: string | null): string {
  const start = antwort || v;
  const daten = JSON.stringify({ t: token, a: { punkte: start.punkte, kontakte: start.kontakte, nogos: start.nogos, wuensche: start.wuensche, playlistLink: start.playlistLink, nachricht: antwort ? antwort.nachricht : '' } }).replace(/</g, '\\u003c');
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<title>Fragebogen – ${esc(v.dj || 'DJ RaphX')}</title>
<style>
:root{color-scheme:dark;--bg:#05060d;--c:#0f1120;--c2:#161a30;--t:#eceeff;--d:#9aa0c4;--a:#0ea5ff;--v:#7c3aff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 80px}h1{font-size:26px;margin:8px 0 4px}h2{font-size:18px;margin:28px 0 8px}
.mut{color:var(--d);font-size:14px}.card{background:var(--c);border:1px solid #ffffff14;border-radius:16px;padding:14px;margin:10px 0}
label{display:block;font-size:13px;color:var(--d);margin:8px 0 4px}input,textarea{width:100%;background:var(--c2);color:var(--t);border:1px solid #ffffff1f;border-radius:10px;padding:10px 12px;font:inherit}
textarea{min-height:90px}.g2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 12px}
@media(max-width:560px){.g2,.g3{grid-template-columns:1fr}}
button{font:inherit;border-radius:999px;border:1px solid #ffffff26;background:transparent;color:var(--t);padding:9px 16px;cursor:pointer}
.go{background:linear-gradient(90deg,var(--a),var(--v));border:0;font-weight:700;padding:13px 24px;width:100%;font-size:17px}
.x{float:right;padding:4px 10px;font-size:13px;color:var(--d)}.ok{background:#22c55e1c;border:1px solid #22c55e55;border-radius:12px;padding:12px;margin:12px 0}
.err{background:#ff5d731c;border:1px solid #ff5d7355;border-radius:12px;padding:12px;margin:12px 0}.brand{font-weight:800;letter-spacing:.08em;background:linear-gradient(90deg,var(--a),var(--v));-webkit-background-clip:text;color:transparent}
</style></head><body><main>
<div class="brand">${esc((v.dj || 'DJ RaphX').toUpperCase())}</div>
<h1>Fragebogen zu Ihrer Veranstaltung</h1>
<p class="mut">${[v.titel, v.datum, v.kunde].filter(Boolean).map(esc).join(' · ')}</p>
<p>Bitte tragen Sie hier Ihre Wünsche für den Ablauf und die Musik ein. Sie können den Fragebogen jederzeit erneut öffnen und ändern – ich sehe jede Änderung.</p>
${eingereicht ? `<div class="ok">Zuletzt gesendet am ${esc(eingereicht)}. Sie können Ihre Angaben hier weiter anpassen.</div>` : ''}
<form id="f" autocomplete="off">
<h2>Ablauf & Programmpunkte</h2><p class="mut">z. B. Einzug, Eröffnungstanz, Reden, Tortenanschnitt. Bei Liedern gerne die genaue Version (z. B. Akustikversion) und ab welcher Sekunde gestartet werden soll.</p>
<div id="punkte"></div><button type="button" id="pNeu">+ Programmpunkt</button>
<h2>Ansprechpersonen am Veranstaltungstag</h2><p class="mut">z. B. Trauzeug:in oder Organisator:in – wer mir vor Ort das Zeichen gibt.</p>
<div id="kontakte"></div><button type="button" id="kNeu">+ Ansprechperson</button>
<h2>Musik</h2>
<label for="wuensche">Musikwünsche (ein Titel pro Zeile, am besten „Interpret – Titel“)</label><textarea id="wuensche" rows="6"></textarea>
<label for="nogos">Musikalische No-Gos (was auf keinen Fall gespielt werden soll)</label><textarea id="nogos" rows="4"></textarea>
<label for="playlistLink">Link zu Ihrer Playlist (Spotify, Apple Music …)</label><input id="playlistLink" type="url" placeholder="https://">
<h2>Nachricht an mich</h2><textarea id="nachricht" rows="3" placeholder="Alles, was ich sonst noch wissen sollte"></textarea>
<div id="msg"></div><p><button class="go" type="submit" id="send">Angaben senden</button></p>
</form></main>
<script id="d" type="application/json">${daten}</script>
<script>
(function(){
var D=JSON.parse(document.getElementById('d').textContent),A=D.a,$=function(s){return document.querySelector(s)};
function uid(){return 'k'+Math.random().toString(36).slice(2,10)}
function e(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function f(l,k,i,v,t,ph){return '<div><label>'+l+'</label><input data-l="'+k+'" data-i="'+i+'" data-f="'+t+'" value="'+e(v)+'"'+(ph?' placeholder="'+e(ph)+'"':'')+(t==='zeit'?' inputmode="numeric" pattern="\\\\d{1,2}:\\\\d{2}"':'')+'></div>'}
function rp(){$('#punkte').innerHTML=A.punkte.map(function(p,i){return '<div class="card"><button type="button" class="x" data-del="punkte" data-i="'+i+'">Entfernen</button><div class="g2">'+f('Programmpunkt','punkte',i,p.titel,'titel','z. B. Eröffnungstanz')+f('Uhrzeit (ca.)','punkte',i,p.zeit,'zeit','21:30')+'</div><div class="g2">'+f('Lied (Interpret – Titel)','punkte',i,p.song,'song','')+f('Version','punkte',i,p.version,'version','z. B. Akustikversion')+'</div><div class="g2">'+f('Start ab (Minute:Sekunde)','punkte',i,p.start,'start','z. B. 0:18')+f('Auf Zeichen von','punkte',i,p.zeichen,'zeichen','z. B. der Braut')+'</div>'+f('Notiz','punkte',i,p.notiz,'notiz','')+'</div>'}).join('')}
function rk(){$('#kontakte').innerHTML=A.kontakte.map(function(k,i){return '<div class="card"><button type="button" class="x" data-del="kontakte" data-i="'+i+'">Entfernen</button><div class="g3">'+f('Name','kontakte',i,k.name,'name','')+f('Rolle','kontakte',i,k.rolle,'rolle','z. B. Trauzeugin')+f('Telefon','kontakte',i,k.telefon,'telefon','')+'</div></div>'}).join('')}
rp();rk();['wuensche','nogos','playlistLink','nachricht'].forEach(function(k){$('#'+k).value=A[k]||''});
document.addEventListener('input',function(ev){var t=ev.target;if(t.dataset&&t.dataset.l){A[t.dataset.l][+t.dataset.i][t.dataset.f]=t.value}});
document.addEventListener('click',function(ev){var t=ev.target;if(t.dataset&&t.dataset.del){A[t.dataset.del].splice(+t.dataset.i,1);rp();rk()}});
$('#pNeu').onclick=function(){A.punkte.push({id:uid(),titel:'',zeit:'',song:'',version:'',start:'',zeichen:'',notiz:''});rp()};
$('#kNeu').onclick=function(){A.kontakte.push({id:uid(),name:'',rolle:'',telefon:''});rk()};
$('#f').onsubmit=function(ev){ev.preventDefault();['wuensche','nogos','playlistLink','nachricht'].forEach(function(k){A[k]=$('#'+k).value});
var b=$('#send');b.disabled=true;b.textContent='Wird gesendet …';
fetch('/api/fragebogen',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({t:D.t,antwort:A})}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j.error||'Fehler');return j})})
.then(function(){$('#msg').innerHTML='<div class="ok"><b>Vielen Dank!</b> Ihre Angaben sind bei mir angekommen. Sie können sie hier jederzeit noch ändern.</div>'})
.catch(function(x){$('#msg').innerHTML='<div class="err">Senden hat nicht geklappt: '+e(x.message)+'. Bitte später erneut versuchen.</div>'})
.finally(function(){b.disabled=false;b.textContent='Angaben senden'})};
})();
</script></body></html>`;
}

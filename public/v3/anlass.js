/* Anlass-Unterseiten: Menü, Glaseffekt, Einblenden, Parallax, Videos, Verfügbarkeitsprüfung */
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const gn=$('#gn'),mb=$('#mb'),B=document.body;

const setMenu=o=>{gn.classList.toggle('open',o);mb.setAttribute('aria-expanded',String(o));mb.setAttribute('aria-label',o?'Menü schließen':'Menü öffnen');B.style.overflow=o?'hidden':''};
mb.addEventListener('click',()=>setMenu(!gn.classList.contains('open')));
$$('#gnav a').forEach(a=>a.addEventListener('click',()=>setMenu(false)));

/* Einblenden */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
$$('.rv').forEach(el=>RM?el.classList.add('in'):io.observe(el));

/* Videos nur abspielen, wenn sichtbar */
const vio=new IntersectionObserver(es=>es.forEach(e=>{const v=e.target;if(RM)return;if(e.isIntersecting){if(v.preload==='none')v.preload='metadata';v.play().catch(()=>{})}else v.pause()}),{threshold:.35});
$$('video[data-auto]').forEach(v=>vio.observe(v));

/* Technik-Reiter */
$$('.tt').forEach(tl=>{const bs=[...tl.querySelectorAll('[role=tab]')];
 const sel=b=>bs.forEach(x=>{const on=x===b;x.setAttribute('aria-selected',on);x.tabIndex=on?0:-1;$('#'+x.getAttribute('aria-controls')).hidden=!on});
 bs.forEach((b,i)=>{b.addEventListener('click',()=>sel(b));b.addEventListener('keydown',e=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(d){const n=bs[(i+d+bs.length)%bs.length];sel(n);n.focus()}})});});

/* Clips anklicken: großer Player mit Ton */
const vp=$('#vp');
if(vp){const pv=vp.querySelector('video');let last=null;
 const close=()=>{pv.pause();pv.removeAttribute('src');pv.load();vp.hidden=true;B.style.overflow='';if(last)last.focus()};
 $$('.clip[data-src]').forEach(c=>c.addEventListener('click',()=>{last=c;pv.src=c.dataset.src;pv.poster=c.dataset.poster;pv.muted=false;vp.hidden=false;B.style.overflow='hidden';vp.querySelector('.vp-x').focus();pv.play().catch(()=>{})}));
 vp.querySelector('.vp-x').addEventListener('click',close);
 vp.addEventListener('click',e=>{if(e.target===vp)close()});
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!vp.hidden)close()});}

/* Glaseffekt und dezenter Parallax */
const px=$$('.frame img, .frame video');let t=false;
const tick=()=>{t=false;gn.classList.toggle('sc',scrollY>8);if(RM)return;const h=innerHeight;px.forEach(el=>{const r=el.parentElement.getBoundingClientRect();if(r.bottom<0||r.top>h)return;el.style.setProperty('--py',(((r.top+r.height/2-h/2)/h)*-30).toFixed(1)+'px')})};
addEventListener('scroll',()=>{if(!t){t=true;requestAnimationFrame(tick)}},{passive:true});tick();

/* Verfügbarkeit prüfen: liest den öffentlichen Kalender (/api/calendar?format=liste) */
const f=$('#chk-f'),inp=$('#chk-d'),out=$('#chk-r');
const pad=n=>String(n).padStart(2,'0'),d0=new Date(),heute=`${d0.getFullYear()}-${pad(d0.getMonth()+1)}-${pad(d0.getDate())}`;
inp.min=heute;
let liste=null;
const laden=()=>liste||(liste=fetch('/api/calendar?format=liste',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>null));
const de=v=>{const [y,m,d]=v.split('-');return new Date(+y,+m-1,+d).toLocaleDateString('de-AT',{weekday:'long',day:'numeric',month:'long',year:'numeric'})};
const link=v=>`/?anlass=${encodeURIComponent(B.dataset.anlass)}&paket=${encodeURIComponent(B.dataset.paket)}&datum=${v}#anfrage`;
f.addEventListener('submit',async e=>{
 e.preventDefault();const v=inp.value;if(!v)return;
 if(v<heute){out.innerHTML='<div class="chk-no"><b>Das Datum liegt in der Vergangenheit.</b><p>Bitte wählt einen Tag ab heute.</p></div>';return}
 out.innerHTML='<p style="color:var(--mut)">Ich schaue im Kalender nach …</p>';
 const L=await laden();
 if(!Array.isArray(L)){liste=null;out.innerHTML=`<div class="chk-no"><b>Der Kalender ist gerade nicht erreichbar.</b><p>Schreibt mir einfach, ich sage euch innerhalb von 24 Stunden Bescheid.</p><a class="pill glow" href="${link(v)}">Jetzt anfragen</a></div>`;return}
 const belegt=L.some(r=>r&&r.d===v);
 out.innerHTML=belegt
  ?`<div class="chk-no"><b>Am ${de(v)} habe ich schon einen Termin eingetragen.</b><p>Fragt trotzdem an: Manchmal geht sich ein zweiter Auftritt am selben Tag aus, ich sage euch schnell Bescheid.</p><a class="pill glow" href="${link(v)}">Trotzdem anfragen</a></div>`
  :`<div class="chk-ok"><b>Der ${de(v)} ist bei mir noch frei.</b><p>Sichert euch den Tag mit einer kurzen Anfrage. Fix ist der Termin mit eurer Unterschrift auf dem Angebot.</p><a class="pill glow" href="${link(v)}">Termin anfragen</a></div>`;
});
})();

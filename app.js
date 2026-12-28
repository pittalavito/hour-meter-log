{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- date (sempre locali, mai UTC) ----------
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dt = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d||1); };
const addD = (s,n) => { const d = dt(s); d.setDate(d.getDate()+n); return iso(d); };
const addM = (ym,n) => { const d = dt(ym+'-01'); d.setMonth(d.getMonth()+n); return iso(d).slice(0,7); };
const monthEnd = ym => addD(addM(ym,1)+'-01', -1);
const days = (a,b) => Math.round((dt(b)-dt(a))/864e5);
const today = () => iso(new Date());
const long = s => dt(s).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
const short = s => dt(s).toLocaleDateString('it-IT',{weekday:'short',day:'numeric'});
const dm = s => s.slice(8)+'/'+s.slice(5,7);
const mName = ym => dt(ym+'-01').toLocaleDateString('it-IT',{month:'long',year:'numeric'});
const cap = s => s[0].toUpperCase()+s.slice(1);

// ---------- numeri ----------
const r1 = n => Math.round(n*10)/10;
const num = n => n.toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false});
function parse(s){
  s = String(s).replace(/\s/g,'');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g,'').replace(',','.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,''); // 1.234 = migliaia
  return /^\d+(\.\d*)?$/.test(s) ? r1(+s) : NaN;
}
const drum = n => `<span class="drum" aria-label="${num(n)} ore">${[...num(n).replace(',','').padStart(5,'0')].map(c=>`<i>${c}</i>`).join('')}</span>`;

// ---------- archivio sul telefono ----------
let R = new Map(), V = new Map(), K = {}, idb = null;
const open = () => new Promise((ok,no) => {
  const q = indexedDB.open('letture-ore',1);
  q.onupgradeneeded = () => ['readings','vehicles','photos','kv'].forEach(s => q.result.createObjectStore(s));
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
const tx = (store,mode,fn) => new Promise((ok,no) => {
  if (!idb) return ok(undefined);
  const t = idb.transaction(store,mode), q = fn(t.objectStore(store));
  t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error);
});
const put = (s,k,v) => tx(s,'readwrite',o => o.put(v,k));
const del = (s,k) => tx(s,'readwrite',o => o.delete(k));
const get = (s,k) => tx(s,'readonly',o => o.get(k));
const all = s => tx(s,'readonly',o => o.getAll());
const key = r => r.date+'|'+r.vid;
async function saveR(r){ R.set(key(r),r); await put('readings',key(r),r); }
async function delR(k){ R.delete(k); await del('readings',k); await del('photos',k); }
async function saveV(v){ V.set(v.vid,v); await put('vehicles',v.vid,v); }
async function setK(k,v){ K[k]=v; await put('kv',k,v); }

// ---------- calcoli ----------
const real = vid => [...R.values()].filter(r => r.vid===vid && r.ore!=null).sort((a,b) => a.date<b.date?-1:1);
const prevOf = (vid,d) => real(vid).filter(r => r.date<d).pop();
const nextOf = (vid,d) => real(vid).find(r => r.date>d);
const state = r => r.ore!=null ? 'letta' : r.foto ? (r.ai!=null ? 'confermare' : 'leggere') : 'stima';
// media delle ore fatte tra una lettura e l'altra, ultimi 35 giorni
function rate(vid,before){
  const l = real(vid).filter(r => r.date<before && days(r.date,before)<=35);
  return l.length<2 ? null : (l.at(-1).ore-l[0].ore)/(l.length-1);
}
const lastDays = ym => [3,2,1,0].map(n => addD(monthEnd(ym),-n));
const inMonth = ym => [...R.values()].filter(r => r.date.startsWith(ym));
const activeIn = ym => [...new Set(inMonth(ym).filter(r => r.ore!=null).map(r => r.vid))].sort();
async function estimate(ym,sel){
  for (const r of inMonth(ym)) if (state(r)==='stima') await delR(key(r));
  let made = 0;
  for (const vid of activeIn(ym)) {
    for (const d of lastDays(ym).filter(d => sel.includes(d))) {
      const cur = R.get(d+'|'+vid);
      if (cur) continue; // c'e' gia' una lettura o una foto
      const base = prevOf(vid,d), h = rate(vid,d), v = V.get(vid)||{};
      const n = sel.filter(x => x>base.date && x<=d && !(R.get(x+'|'+vid)?.ore!=null)).length;
      await saveR({date:d,vid,cliente:base.cliente,utilizzatore:base.utilizzatore,turno:base.turno||v.turno||'giorno',
        ore:null,stima:h==null?null:r1(base.ore+h*n),foto:false,ai:null});
      made++;
    }
  }
  return made;
}
function csvRows(ym,cli){
  return inMonth(ym).filter(r => (r.ore ?? r.stima)!=null && (state(r)==='letta'||state(r)==='stima') && (!cli||r.cliente===cli))
    .sort((a,b) => a.date===b.date ? a.vid.localeCompare(b.vid) : a.date<b.date?-1:1)
    .map(r => [r.date.split('-').reverse().join('/'),r.cliente,r.turno,num(r.ore ?? r.stima),r.utilizzatore,r.vid].concat(K.segna?[r.ore!=null?'effettiva':'stima']:[]));
}
const head = () => ['data','cliente','giorno/notte','lettura ore fine giornata','utilizzatore','id mezzo'].concat(K.segna?['tipo']:[]);
const cell = s => /[;"\n\r]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
const csv = (ym,cli) => '\ufeff'+[head(),...csvRows(ym,cli)].map(l => l.map(x => cell(String(x??''))).join(';')).join('\r\n')+'\r\n';
// stime del mese prima contro la prima lettura vera successiva
function drift(ym){
  const p = addM(ym,-1);
  return [...new Set(inMonth(p).filter(r => r.stima!=null).map(r => r.vid))].sort().map(vid => {
    const e = inMonth(p).filter(r => r.vid===vid && r.stima!=null).sort((a,b)=>a.date<b.date?-1:1).pop();
    const t = real(vid).find(r => r.date>=e.date);
    return t && {vid,e,t,diff:r1(t.ore-e.stima)};
  }).filter(Boolean);
}

// ---------- file ----------
let dl = null, sample = null, canRead = false;
const caps = (async () => {
  if (!window.claude?.use) return;
  claude.use('downloads').then(d => { dl = d; }).catch(()=>{});
  try { sample = await claude.use('sample'); canRead = !!sample && !!(await sample.limits()).images; } catch { canRead = false; }
  if (canRead) { draw(); aiBtn(); }
})();
async function saveFile(name,text,type){
  try {
    if (dl) { await dl.save({filename:name,data:new Blob([text],{type})}); toast('File pronto'); return true; }
    if (window.claude?.use) return toast('Qui non posso salvare file. Usa "Copia".');
    const f = new File([text],name,{type});
    if (navigator.canShare?.({files:[f]}) && matchMedia('(pointer:coarse)').matches) { await navigator.share({files:[f]}); toast('File condiviso'); return true; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),5000); toast('File salvato'); return true;
  } catch { toast('File non salvato'); }
}
let tt; function toast(m){ const t=$('#toast'); t.textContent=m; t.hidden=false; clearTimeout(tt); tt=setTimeout(()=>t.hidden=true,3200); }

// ---------- lettura della foto ----------
async function shrink(file){
  const u = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = u; await im.decode();
    const k = Math.min(1,1400/Math.max(im.naturalWidth,im.naturalHeight));
    const c = document.createElement('canvas'); c.width = im.naturalWidth*k; c.height = im.naturalHeight*k;
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',.82);
  } finally { URL.revokeObjectURL(u); }
}
function toBlob(u){ const b = atob(u.split(',')[1]); return new Blob([Uint8Array.from(b,c=>c.charCodeAt(0))],{type:'image/jpeg'}); }
const PROMPT = `La foto mostra il contaore di un mezzo da lavoro. Leggi il totale delle ore di lavoro.
Regole: ignora orologio, giri motore, velocità, chilometri, temperatura, contatori parziali. Se l'ultima cifra è in un colore diverso o dopo un punto, è il decimo di ora: scrivila come decimale. Non inventare: se una cifra non si legge con certezza, "sicura" è false; se il totale ore non si vede, "lettura" è null.
Rispondi solo con JSON: {"lettura": numero con il punto decimale oppure null, "sicura": true oppure false}`;
async function readPhoto(url){
  const j = await sample.json(PROMPT,{images:[toBlob(url)]});
  const n = typeof j?.lettura==='number' ? j.lettura : typeof j?.lettura==='string' ? parse(j.lettura) : null;
  return {n: Number.isFinite(n) && n>=0 ? r1(n) : null, sure: j?.sicura===true};
}
const usable = () => canRead && navigator.onLine;
const pending = () => [...R.values()].filter(r => state(r)==='leggere');
let busy = false;
async function readPending(){
  if (busy || !usable()) return;
  busy = true; draw();
  let ok = 0, ko = 0;
  for (const r of pending()) {
    try {
      const p = await get('photos',key(r)); if (!p) { ko++; continue; }
      const a = await readPhoto(p);
      const now = R.get(key(r));
      if (a.n==null) ko++; else if (now && state(now)==='leggere') { await saveR({...now,ai:a.n}); ok++; }
    } catch (e) { ko++; if (['rate_limited','not_granted'].includes(e?.code)) break; }
  }
  busy = false; draw();
  toast(ok ? `${ok} da confermare`+(ko?`, ${ko} da scrivere a mano`:'') : 'Non sono riuscito a leggere le foto');
}

// ---------- scheda lettura ----------
let F = null; // {old, photo, turno, ai}
function openForm(r,extra={}){
  F = {old:r?.date&&R.has(key(r))?key(r):null, photo:null, newPhoto:false, turno:r?.turno||'giorno', ai:r?.ai??null, run:0};
  $('#f-title').textContent = F.old && state(R.get(F.old))!=='stima' ? 'Modifica lettura' : 'Nuova lettura';
  $('#f-ore').value = r?.ore!=null ? num(r.ore) : F.ai!=null ? num(F.ai) : '';
  $('#f-vid').value = r?.vid||''; $('#f-cli').value = r?.cliente||''; $('#f-ute').value = r?.utilizzatore||'';
  $('#f-date').value = r?.date||S.day; $('#f-date').max = today();
  $('#f-del').hidden = !F.old || state(R.get(F.old))==='stima'; $('#f-del').textContent = 'Elimina lettura'; delete $('#f-del').dataset.sure;
  $('#pic').hidden = true; $('#pic').removeAttribute('src');
  setTurno(F.turno); chips(); aiBtn(); check();
  if (F.ai!=null && r?.ore==null) say('Numero letto dalla foto: controllalo e salva.');
  if (!$('#dlg').open) $('#dlg').showModal();
  $('#dlg').scrollTop = 0;
  if (F.old && r.foto) { const me = F; get('photos',F.old).then(p => { if (p && F===me && !F.photo) setPic(p); }); }
  if (extra.file) takePhoto(extra.file);
}
const say = (m,bad) => { const e=$('#f-msg'); e.textContent=m; e.className='small'+(bad?' err':''); };
function setPic(u){ F.photo=u; $('#pic').src=u; $('#pic').hidden=false; aiBtn(); }
function aiBtn(){ $('#f-ai').hidden = !(F?.photo && canRead); }
function setTurno(t){ F.turno=t; document.querySelectorAll('[data-turno]').forEach(b => b.setAttribute('aria-pressed',b.dataset.turno===t)); }
const formVid = () => $('#f-vid').value.trim().toUpperCase();
function chips(){
  const d = $('#f-date').value, cur = formVid();
  const l = [...V.values()].filter(v => !v.off && (v.vid===cur || (!cur||V.has(cur)||v.vid.includes(cur)) && !['letta','leggere','confermare'].includes(R.has(d+'|'+v.vid)?state(R.get(d+'|'+v.vid)):'')));
  $('#f-chips').innerHTML = l.sort((a,b)=>a.vid.localeCompare(b.vid)).map(v => `<button type="button" data-v="${esc(v.vid)}" aria-pressed="${v.vid===cur}">${esc(v.vid)}</button>`).join('');
}
function pick(vid){
  const v = V.get(vid); if (!v) return;
  $('#f-vid').value = vid; $('#f-cli').value = v.cliente||''; $('#f-ute').value = v.utilizzatore||''; setTurno(v.turno||'giorno'); chips(); check();
}
function check(){
  const o = parse($('#f-ore').value), vid = formVid(), d = $('#f-date').value;
  if (Number.isNaN(o)) return say('Scrivi solo il numero, per esempio 1234,5.',true);
  if (!vid || !d) return say('');
  const p = prevOf(vid,d), n = nextOf(vid,d);
  if (o!=null && p && o<p.ore) return say(`Attenzione: è meno dell'ultima lettura (${num(p.ore)} del ${dm(p.date)}).`,true);
  if (o!=null && p && o-p.ore>24*days(p.date,d)) return say(`Attenzione: sono ${num(o-p.ore)} ore in più dell'ultima lettura (${num(p.ore)} del ${dm(p.date)}).`,true);
  if (o!=null && n && o>n.ore) return say(`Attenzione: è più della lettura dopo (${num(n.ore)} del ${dm(n.date)}).`,true);
  const k = d+'|'+vid;
  if (k!==F.old && R.has(k) && state(R.get(k))!=='stima') return say('Questo mezzo ha già una lettura in questa data: salvando la sostituisci.',true);
  say(p ? `Ultima lettura: ${num(p.ore)} del ${dm(p.date)}`+(o!=null?`, +${num(o-p.ore)} ore.`:'.') : 'Prima lettura di questo mezzo.');
}
async function takePhoto(file){
  const me = F;
  let u; try { u = await shrink(file); } catch { return say('Non riesco ad aprire questa foto.',true); }
  if (F!==me) return;
  F.newPhoto = true; F.ai = null; setPic(u);
  if (usable()) runAi(); else say(canRead ? 'Sei senza rete: scrivi il numero, oppure salva e la leggo dopo.' : 'Scrivi il numero che vedi nella foto.');
}
async function runAi(){
  const me = F, run = ++F.run, before = $('#f-ore').value;
  say('Leggo il numero...'); $('#f-ai').disabled = true;
  try {
    const a = await readPhoto(F.photo);
    if (F!==me || run!==F.run) return;
    if (a.n==null) return say('Non riesco a leggerlo: scrivilo a mano.',true);
    F.ai = a.n;
    if ($('#f-ore').value!==before) return say(`Dalla foto leggo ${num(a.n)}. Ho lasciato il numero che hai scritto.`);
    $('#f-ore').value = num(a.n); check();
    if (!$('#f-msg').classList.contains('err')) say((a.sure?'Letto dalla foto, controllalo. ':'Non sono sicuro di qualche cifra: controlla bene. ')+$('#f-msg').textContent,!a.sure);
  } catch (e) {
    if (F===me) say(e?.code==='not_granted' ? 'Lettura automatica non autorizzata: scrivi il numero a mano.' : 'Lettura non riuscita: scrivi il numero, oppure salva e riprova dopo.',true);
  } finally { $('#f-ai').disabled = false; }
}
async function submit(){
  const o = parse($('#f-ore').value), vid = formVid(), date = $('#f-date').value;
  if (!vid) { say("Manca l'id del mezzo.",true); return $('#f-vid').focus(); }
  if (!date || date>today()) return say('Controlla la data.',true);
  if (Number.isNaN(o)) return check();
  if (o==null && !F.photo) return say('Scrivi le ore o scatta una foto.',true);
  const k = date+'|'+vid, old = R.get(F.old), had = R.get(k);
  const r = {date,vid,cliente:$('#f-cli').value.trim(),utilizzatore:$('#f-ute').value.trim(),turno:F.turno,ore:o,
    stima:had?.stima??null,foto:!!F.photo,ai:F.ai};
  const f = F;
  try {
    if (f.photo) await put('photos',k,f.photo); else await del('photos',k);
    await saveR(r);
    if (f.old && f.old!==k) { if (old?.stima!=null) { await saveR({...old,ore:null,ai:null,foto:false}); await del('photos',f.old); } else await delR(f.old); }
    await saveV({vid,cliente:r.cliente,utilizzatore:r.utilizzatore,turno:r.turno,off:false});
  } catch { return say('Non sono riuscito a salvare: memoria del telefono piena?',true); }
  F = null; $('#dlg').close(); S.day = date; draw(); toast(o==null ? 'Salvata: numero da leggere' : 'Lettura salvata');
}

// ---------- schermate ----------
const S = {tab:'oggi',day:today(),month:today().slice(0,7),cli:'',sel:null};
const views = {
  oggi(){
    const list = [...R.values()].filter(r => r.date===S.day && state(r)!=='stima'), done = new Set(list.map(r=>r.vid));
    const todo = [...V.values()].filter(v => !v.off && !done.has(v.vid)).sort((a,b)=>a.vid.localeCompare(b.vid));
    const tot = list.length+todo.length;
    $('#head').innerHTML = `<div class="nav"><button data-day="-1" aria-label="Giorno prima">‹</button><div><h1>${S.day===today()?'Oggi':esc(cap(long(S.day)))}</h1>${S.day===today()?esc(long(S.day)):''}</div><button data-day="1" aria-label="Giorno dopo" ${S.day>=today()?'disabled':''}>›</button></div>
      ${tot?`<p style="margin-top:12px"><b>${list.length} di ${tot}</b> mezzi fatti</p><div class="bar"><i style="width:${list.length/tot*100}%"></i></div>`:''}
      <button class="main" id="shoot"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/></svg>Fotografa il contaore</button>`;
    const pend = pending().length;
    return (pend?`<div class="note"><span>${pend===1?'1 foto ancora da leggere':pend+' foto ancora da leggere'}</span>${canRead?`<button id="readall" ${busy||!navigator.onLine?'disabled':''}>${busy?'Leggo...':navigator.onLine?'Leggi ora':'Senza rete'}</button>`:''}</div>`:'')
      + (todo.length?`<h2>Da fare</h2><ul>${todo.map(v => { const p = prevOf(v.vid,S.day); return `<li><button class="row" data-new="${esc(v.vid)}"><span><b>${esc(v.vid)}</b><span class="small mut">${esc(v.cliente)}</span></span><span class="small mut">${p?`${dm(p.date)}: ${num(p.ore)}`:'nessuna lettura'}</span></button></li>`; }).join('')}</ul>`:'')
      + (list.length?`<h2>Fatti</h2><ul>${list.sort((a,b)=>a.vid.localeCompare(b.vid)).map(r => `<li><button class="row" data-edit="${esc(key(r))}"><span><b>${esc(r.vid)}</b><span class="small mut">${esc([r.cliente,r.utilizzatore,r.turno].filter(Boolean).join(', '))}</span></span>${r.ore!=null?drum(r.ore):`<span class="tag r">${state(r)==='leggere'?'Da leggere':'Da confermare'}</span>`}</button></li>`).join('')}</ul>`:'')
      + (tot?'':'<h2>Nessun mezzo ancora</h2><p>Fotografa il primo contaore e scrivi l\'id del mezzo: l\'app se lo ricorda per i giorni dopo.</p>');
  },
  mese(){
    const ym = S.month, cur = today().slice(0,7), t = today();
    $('#head').innerHTML = `<div class="nav"><button data-mon="-1" aria-label="Mese prima">‹</button><h1>${esc(cap(mName(ym)))}</h1><button data-mon="1" aria-label="Mese dopo" ${ym>=cur?'disabled':''}>›</button></div>`;
    const ms = inMonth(ym), act = activeIn(ym), ld = lastDays(ym), ests = ms.filter(r => state(r)==='stima');
    const sel = S.sel ?? (ests.length ? [...new Set(ests.map(r=>r.date))] : ld.filter(d => d>t && dt(d).getDay()!==0));
    S.shown = sel;
    const clis = [...new Set(ms.map(r=>r.cliente).filter(Boolean))].sort();
    if (S.cli && !clis.includes(S.cli)) S.cli = '';
    const rows = csvRows(ym,S.cli), wait = ms.filter(r => ['leggere','confermare'].includes(state(r))).length, blank = ests.filter(r=>r.stima==null).length;
    const dr = drift(ym);
    return `<div class="figs"><div><b>${act.length}</b>mezzi</div><div><b>${ms.filter(r=>r.ore!=null).length}</b>letture</div><div><b>${ests.filter(r=>r.stima!=null).length}</b>stime</div></div>
      <h2>Stime di fine mese</h2>${act.length?`<p>Scegli i giorni da stimare.</p><div class="chips">${ld.map(d=>`<button data-est="${d}" aria-pressed="${sel.includes(d)}">${esc(short(d))}</button>`).join('')}</div>
      <div class="acts"><button class="main" id="calc" ${sel.length?'':'disabled'}>${ests.length?'Ricalcola le stime':'Calcola le stime'}</button>${ests.length?'<button id="noest">Togli le stime</button>':''}</div>
      <p class="small mut">Ultima lettura più la media di ore al giorno del mezzo. Ogni numero si può correggere; ricalcolando, le correzioni si perdono.</p>`:'<p class="mut">Servono prima delle letture in questo mese.</p>'}
      ${ests.length?`<ul>${[...new Set(ests.map(r=>r.vid))].sort().map(vid => { const h = rate(vid,ests[0].date); return `<li class="est"><b>${esc(vid)}</b> <span class="small mut">${h==null?'una sola lettura: scrivi tu le ore':`media ${num(h)} ore al giorno`}</span><div class="days">${ests.filter(r=>r.vid===vid).sort((a,b)=>a.date<b.date?-1:1).map(r=>`<label>${esc(short(r.date))}<input inputmode="decimal" data-stima="${esc(key(r))}" value="${r.stima==null?'':num(r.stima)}"></label>`).join('')}</div></li>`; }).join('')}</ul>`:''}
      ${dr.length?`<h2>Stime del mese prima</h2><p class="small mut">Ultima stima inviata e prima lettura vera dopo.</p><ul>${dr.map(x=>`<li class="row" style="cursor:default"><span><b>${esc(x.vid)}</b><span class="small mut">stima ${dm(x.e.date)}: ${num(x.e.stima)}, letta ${dm(x.t.date)}: ${num(x.t.ore)}</span></span><b>${x.diff>0?'+':x.diff<0?'−':''}${num(Math.abs(x.diff))} h</b></li>`).join('')}</ul>`:''}
      <h2>CSV</h2>
      ${wait?`<p class="err">${wait} ${wait===1?'foto senza numero confermato resta fuori':'foto senza numero confermato restano fuori'} dal CSV.</p>`:''}${blank?`<p class="err">${blank} ${blank===1?'stima vuota resta fuori':'stime vuote restano fuori'} dal CSV.</p>`:''}
      ${K['sent:'+ym]?`<p class="small mut">Già esportato il ${esc(K['sent:'+ym])}.</p>`:''}
      <label>Cliente<select id="cli"><option value="">Tutti</option>${clis.map(c=>`<option ${c===S.cli?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
      <label class="sw"><input type="checkbox" id="segna" ${K.segna?'checked':''}>Aggiungi una colonna che segna le stime</label>
      <div class="acts"><button class="main" id="csv" ${rows.length?'':'disabled'}>Esporta CSV (${rows.length} righe)</button><button id="copy" ${rows.length?'':'disabled'}>Copia</button></div>
      ${rows.length?`<details><summary>Anteprima delle ultime righe</summary><div class="scroll"><table><tr>${head().map(h=>`<th>${h}</th>`).join('')}</tr>${rows.slice(-12).map(l=>`<tr>${l.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div></details>`:''}`;
  },
  mezzi(){
    const l = [...V.values()].sort((a,b)=>a.vid.localeCompare(b.vid));
    $('#head').innerHTML = `<h1>Mezzi</h1><p>${l.filter(v=>!v.off).length} in uso</p>`;
    return `<p class="mut small" style="margin-top:14px">Un mezzo si aggiunge da solo alla prima lettura. Cliente, utilizzatore e turno seguono l'ultima lettura salvata.</p>
      <ul>${l.map(v => { const p = real(v.vid).pop(); return `<li class="row" style="cursor:default"><span><b>${esc(v.vid)}</b><span class="small mut">${esc([v.cliente,v.utilizzatore].filter(Boolean).join(', '))}${p?`<br>${num(p.ore)} il ${dm(p.date)}`:''}</span></span><button data-off="${esc(v.vid)}">${v.off?'Rimetti in uso':'Non in uso'}</button></li>`; }).join('')}</ul>
      <h2>Backup</h2><p>I dati stanno solo su questo telefono. Salva un backup ogni tanto: contiene letture e mezzi, non le foto.</p>
      ${K.backup?`<p class="small mut">Ultimo backup: ${esc(K.backup)}</p>`:''}
      <div class="acts"><button class="main" id="bk">Salva backup</button><button id="rs">Ripristina</button><button id="wipe">Cancella tutto</button></div>`;
  }
};
function draw(){
  const y = scrollY;
  $('#view').innerHTML = (idb?'':'<p class="err">Questo browser non salva i dati: chiudendo la pagina si perdono.</p>')
    + (K.demo?'<div class="note"><span>Mezzi e letture di esempio.</span><button id="undemo">Svuota e inizia</button></div>':'') + views[S.tab]();
  document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab===S.tab ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  scrollTo(0,y);
}
async function wipe(){
  for (const s of ['readings','vehicles','photos','kv']) await tx(s,'readwrite',o => o.clear());
  R.clear(); V.clear(); K = {}; await setK('init',1); S.sel=null; S.cli='';
}
const stamp = () => new Date().toLocaleString('it-IT',{dateStyle:'short',timeStyle:'short'});
async function restore(file){
  let j; try { j = JSON.parse(await file.text()); } catch {}
  const okD = s => /^\d{4}-\d\d-\d\d$/.test(s), n = x => typeof x==='number'&&isFinite(x)?x:null, s = x => String(x??'');
  if (j?.app!=='letture-ore' || !Array.isArray(j.readings) || !Array.isArray(j.vehicles)) return toast('Questo file non è un backup');
  await wipe();
  for (const v of j.vehicles) if (v?.vid) await saveV({vid:s(v.vid),cliente:s(v.cliente),utilizzatore:s(v.utilizzatore),turno:v.turno==='notte'?'notte':'giorno',off:!!v.off});
  // senza foto: una lettura mai confermata resta fuori, a meno che abbia una stima
  for (const r of j.readings) if (r?.vid && okD(r.date) && (n(r.ore)!=null||n(r.stima)!=null))
    await saveR({date:r.date,vid:s(r.vid),cliente:s(r.cliente),utilizzatore:s(r.utilizzatore),turno:r.turno==='notte'?'notte':'giorno',ore:n(r.ore),stima:n(r.stima),foto:false,ai:null});
  if (j.segna) await setK('segna',true);
  draw(); toast(`Ripristinate ${R.size} letture`);
}

// ---------- eventi ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { S.tab=d.tab; S.sel=null; draw(); scrollTo(0,0); }
  else if (d.day) { S.day=addD(S.day,+d.day); draw(); }
  else if (d.mon) { S.month=addM(S.month,+d.mon); S.sel=null; draw(); }
  else if (d.new) openForm({...V.get(d.new),date:S.day});
  else if (d.edit) openForm(R.get(d.edit));
  else if (d.v) pick(d.v);
  else if (d.turno) setTurno(d.turno);
  else if (d.est) { S.sel = S.shown.includes(d.est) ? S.shown.filter(x=>x!==d.est) : [...S.shown,d.est].sort(); draw(); }
  else if (d.off) { const v=V.get(d.off); await saveV({...v,off:!v.off}); draw(); }
  else switch (b.id) {
    case 'shoot': S.fresh=true; $('#cam').click(); break;
    case 'f-cam': S.fresh=false; $('#cam').click(); break;
    case 'f-lib': S.fresh=false; $('#lib').click(); break;
    case 'f-ai': if (navigator.onLine) runAi(); else say('Sei senza rete.',true); break;
    case 'f-close': F=null; $('#dlg').close(); break;
    case 'f-del': if (!d.sure) { d.sure=1; b.textContent='Tocca ancora per eliminare'; } else { const r=R.get(F.old); if (r.stima!=null) { await saveR({...r,ore:null,ai:null,foto:false}); await del('photos',F.old); } else await delR(F.old); F=null; $('#dlg').close(); draw(); toast('Lettura eliminata'); } break;
    case 'readall': readPending(); break;
    case 'calc': { const n = await estimate(S.month,S.shown); S.sel=null; draw(); toast(n?`${n} stime calcolate`:'In quei giorni ci sono già letture vere'); break; }
    case 'noest': await estimate(S.month,[]); S.sel=null; draw(); break;
    case 'csv': { const cli=S.cli, ym=S.month; if (await saveFile(`letture-${ym}${cli?'-'+cli.toLowerCase().replace(/[^a-z0-9]+/g,'-'):''}.csv`,csv(ym,cli),'text/csv')) { await setK('sent:'+ym,stamp()); draw(); } break; }
    case 'copy': try { await navigator.clipboard.writeText(csv(S.month,S.cli).slice(1)); toast('CSV copiato'); } catch { toast('Copia non riuscita'); } break;
    case 'bk': if (await saveFile(`backup-letture-${today()}.json`,JSON.stringify({app:'letture-ore',v:1,segna:!!K.segna,vehicles:[...V.values()],readings:[...R.values()]}),'application/json')) { await setK('backup',stamp()); draw(); } break;
    case 'rs': if (!d.sure && R.size && !K.demo) { d.sure=1; b.textContent='Sostituisce i dati: tocca ancora'; } else $('#imp').click(); break;
    case 'wipe': if (!d.sure) { d.sure=1; b.textContent='Tocca ancora per cancellare tutto'; break; }
    case 'undemo': await wipe(); draw(); toast('Pronta: fotografa il primo contaore'); break;
  }
});
for (const id of ['#cam','#lib']) $(id).addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value=''; if (!f) return;
  if (S.fresh || !F) openForm({date:S.day},{file:f}); else takePhoto(f);
});
$('#imp').addEventListener('change', e => { const f=e.target.files[0]; e.target.value=''; if (f) restore(f); });
$('#form').addEventListener('submit', e => { e.preventDefault(); submit(); });
$('#dlg').addEventListener('cancel', () => { F=null; });
$('#f-ore').addEventListener('input', check);
$('#f-date').addEventListener('input', () => { chips(); check(); });
$('#f-vid').addEventListener('input', () => { const v=V.get(formVid()); if (v) pick(v.vid); else { chips(); check(); } });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id==='cli') { S.cli=t.value; draw(); }
  else if (t.id==='segna') { await setK('segna',t.checked); draw(); }
  else if (t.dataset?.stima) {
    const r = R.get(t.dataset.stima), n = parse(t.value), p = prevOf(r.vid,r.date);
    if (Number.isNaN(n)) { t.classList.add('bad'); return toast('Scrivi solo il numero'); }
    await saveR({...r,stima:n}); t.value = n==null?'':num(n);
    const bad = n!=null && p && n<p.ore; t.classList.toggle('bad',!!bad);
    if (bad) toast(`È meno dell'ultima lettura (${num(p.ore)})`);
  }
});
addEventListener('online', () => { draw(); if (pending().length) readPending(); });
addEventListener('offline', () => draw());
let seen = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today()!==seen) { if (S.day===seen) S.day=today(); seen=today(); if (!F) draw(); } });

// ---------- dati di esempio ----------
async function demo(){
  const C = ['Edilnova','Scavi Costa','Porto Est'], U = ['Marco','Luca','Giovanni','Paolo','Rosario'];
  const ids = ['ESC-01','ESC-02','ESC-03','PALA-01','PALA-02','GRU-01','RULLO-01','MULETTO-01','MULETTO-02','TERNA-01'];
  let i = 0;
  for (const vid of ids) {
    const v = {vid,cliente:C[i%3],utilizzatore:U[i%5],turno:i%5===4?'notte':'giorno',off:false};
    let ore = 480+i*613.7, n = 0; await saveV(v);
    for (let d = addD(today(),-40); d<=today(); d = addD(d,1)) {
      if (dt(d).getDay()===0) continue;
      if (d===today() && i>3) break;
      ore += 4+((i*7+n*5)%9)*.5; n++;
      await saveR({date:d,...v,off:undefined,ore:r1(ore),stima:null,foto:false,ai:null});
    }
    i++;
  }
  await setK('demo',1); await setK('init',1);
}

// ---------- avvio ----------
async function start(h){
  try { idb = await open(); } catch { idb = null; }
  if (idb) {
    for (const r of await all('readings')) R.set(key(r),r);
    for (const v of await all('vehicles')) V.set(v.vid,v);
    const ks = await tx('kv','readonly',o=>o.getAllKeys()), vs = await all('kv'); ks.forEach((k,i)=>K[k]=vs[i]);
    navigator.storage?.persist?.().catch(()=>{});
  }
  if (!K.init) await demo();
  if (h?.tab) { S.tab=h.tab; S.day=h.day; S.month=h.month; }
  draw();
  if (h?.form) { openForm(h.old && R.get(h.old) || {date:h.day}); for (const [i,x] of Object.entries(h.form)) $('#'+i).value=x; setTurno(h.turno); chips(); check(); }
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({tab:S.tab,day:S.day,month:S.month,old:F?.old,turno:F?.turno,form:F?Object.fromEntries(['f-ore','f-vid','f-cli','f-ute','f-date'].map(i=>[i,$('#'+i).value])):null}));
if (hot?.ready) hot.ready(start); else start(hot?.data);
if (!window.claude && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}

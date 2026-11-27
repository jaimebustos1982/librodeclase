{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nid=()=>Date.now().toString(36).slice(-4)+Math.random().toString(36).slice(2,8);
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const num=v=>{if(v==null||v==='')return null;const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:null};
const f1=n=>n==null||!isFinite(n)?'—':n.toFixed(1).replace('.',',');
const pc=n=>n==null||!isFinite(n)?'—':Math.round(n)+'%';
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dm=s=>s?s.slice(8,10)+'/'+s.slice(5,7):'';
const COLORS=['#2f6fed','#0f8b8d','#c77700','#6b4fd8','#d94f30','#44546a'];
const TIPOS=['Taller','Laboratorio','Parcial','Quiz','Proyecto','Exposición','Otro'];
const ASN={P:'Presente',A:'Ausente',T:'Tarde',E:'Excusa'};
const blankCd=()=>({ins:[],acts:[],notas:{},ses:[],asis:{}});
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const median=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const sd=a=>{if(a.length<2)return null;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))};

let S={cfg:{semestre:'2026-2'},cursos:[],est:{},cd:{}};
let V={view:'inicio',cid:null,tab:'notas',qe:''};
try{Object.assign(V,JSON.parse(localStorage.getItem('lc_view')||'{}'))}catch(e){}
let mode='cargando';
/* ---------- guardado local + Google Sheets (Apps Script) ---------- */
const LK='lc_state_v1',LSY='lc_sync_v2',LSRV='lc_srv_v1';
let SY={rev:'',dirty:false,last:null,hoja:'',url:''};
try{Object.assign(SY,JSON.parse(localStorage.getItem(LSY)||'{}'))}catch(e){}
const saveSY=()=>{try{localStorage.setItem(LSY,JSON.stringify(SY))}catch(e){}};
const SRV={url:(window.LC_CONFIG&&LC_CONFIG.scriptUrl)||'',clave:''};
try{const v=JSON.parse(localStorage.getItem(LSRV)||'{}');if(v.url)SRV.url=v.url;SRV.clave=v.clave||''}catch(e){}
const saveSRV=()=>{try{localStorage.setItem(LSRV,JSON.stringify({url:SRV.url,clave:SRV.clave}))}catch(e){}};
const srvOk=()=>!!(SRV.url&&SRV.clave);
let tSave=null,tPush=null,rev=0;
const G={busy:false,err:null};
function saveLocal(){try{localStorage.setItem(LK,JSON.stringify(S))}catch(e){toast('No hay espacio en este dispositivo: descarga un respaldo')}}
function mark(){rev++;S.updated=new Date().toISOString();clearTimeout(tSave);tSave=setTimeout(saveLocal,250);SY.dirty=true;saveSY();schedPush();syncUI()}
const markAll=mark;
function saveView(){try{localStorage.setItem('lc_view',JSON.stringify(V))}catch(e){}}
async function srv(accion,params={},post){
  if(!srvOk())throw new Error('Falta conectar la hoja de Google Sheets');
  if(navigator.onLine===false)throw new Error('Sin conexión a internet');
  let r;
  try{
    if(post)r=await fetch(SRV.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({accion,clave:SRV.clave,...params}),cache:'no-store'});
    else r=await fetch(SRV.url+'?'+new URLSearchParams({accion,clave:SRV.clave,...params}),{cache:'no-store'});
  }catch(e){throw new Error('No se pudo contactar el servicio de Google (revisa la URL y la conexión)')}
  let j;try{j=await r.json()}catch(e){throw new Error('El servicio no respondió como se esperaba. ¿La URL termina en /exec y la implementación es "Cualquier usuario"?')}
  if(!j.ok&&!j.conflict){const e=new Error(j.error||'Error del servicio');e.code=j.code;throw e}
  return j;
}
/* hojas legibles: solo se envían las que cambiaron */
let sentSheets={};
function hojasLegibles(){
  const out=[];if(!S.cursos.length)return out;
  for(const c of S.cursos){const t=tablasCurso(c);const base=(c.corto||c.nombre).slice(0,40)+(c.grupo?' G'+c.grupo:'');
    out.push({nombre:'Notas · '+base,filas:t.N,encabezado:t.enc},{nombre:'Asistencia · '+base,filas:t.A,encabezado:t.enc})}
  const E=[...membrete(),[],['Código','Nombre','Correo','Cursos']];
  for(const s of Object.values(S.est).sort((a,b)=>norm(a.nombre).localeCompare(norm(b.nombre))))E.push([s.codigo||'',s.nombre,s.correo||'',cursosDe(s.id).map(c=>(c.corto||c.nombre)+(c.grupo?' G'+c.grupo:'')).join(', ')]);
  out.push({nombre:'Estudiantes',filas:E,encabezado:membrete().length});
  return out;
}
function schedPush(){clearTimeout(tPush);if(srvOk())tPush=setTimeout(()=>push().catch(()=>{}),3500)}
async function push(forzar){
  if(G.busy){schedPush();return}
  if(!SY.dirty&&!forzar)return;
  G.busy=true;syncUI();const r0=rev;
  try{
    const all=hojasLegibles();const hojas=all.filter(h=>sentSheets[h.nombre]!==JSON.stringify(h.filas));
    const j=await srv('guardar',{baseRev:SY.rev||'',forzar:!!forzar,estado:S,nombres:all.map(h=>h.nombre),hojas},true);
    if(j.conflict){G.busy=false;syncUI();return conflict(j)}
    hojas.forEach(h=>sentSheets[h.nombre]=JSON.stringify(h.filas));
    SY.rev=j.rev;if(rev===r0)SY.dirty=false;SY.last=new Date().toISOString();saveSY();G.err=null;
  }catch(e){G.err=e}
  G.busy=false;syncUI();if(SY.dirty&&!G.err)schedPush();
}
async function loadRemote(){
  const j=await srv('leer');
  if(!j.estado||!Array.isArray(j.estado.cursos))throw new Error('La hoja no tiene datos válidos');
  const perfilLocal=S.perfil;applyState(j.estado);if(!S.perfil&&perfilLocal)S.perfil=perfilLocal;
  SY.rev=j.rev;SY.dirty=false;SY.last=new Date().toISOString();saveSY();saveLocal();sentSheets={};render();toast('Datos actualizados desde tu hoja de Google');
}
async function conflict(j){
  const useRemote=await ask(`Tu hoja de Google tiene una versión guardada el ${fdt(j.actualizado)} desde otro dispositivo, y en este hay cambios sin subir. ¿Cuál conservo?`,'Usar la de la hoja',false,'Conservar la de este dispositivo');
  if(useRemote)await loadRemote();else await push(true);
}
async function pull(){
  G.busy=true;syncUI();
  try{
    const p=await srv('ping');SY.hoja=p.hoja||'';SY.url=p.url||'';saveSY();G.busy=false;
    if(!p.rev){if(S.cursos.length||S.perfil){SY.dirty=true;await push(true)}return}
    if(p.rev===SY.rev){if(SY.dirty)await push();return}
    if(!SY.dirty||!S.cursos.length)await loadRemote();else await conflict(p);
    G.err=null;
  }catch(e){G.err=e;throw e}finally{G.busy=false;syncUI()}
}
const fdt=s=>{try{return new Date(s).toLocaleString('es-CO',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return s||''}};
function syncUI(){
  const s=$('#sync');if(!s)return;let t,bad=false;
  if(!srvOk()){t='Solo en este dispositivo';bad=true}
  else if(G.busy)t='Guardando en Sheets…';
  else if(G.err){t=navigator.onLine===false?'Sin conexión · se guardará luego':'Error al sincronizar';bad=true}
  else if(SY.dirty)t='Cambios pendientes…';
  else t='Sincronizado'+(SY.last?' · '+new Date(SY.last).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}):'');
  s.classList.toggle('bad',bad);s.lastElementChild.textContent=t;s.title=G.err?G.err.message:(SY.hoja?'Hoja: '+SY.hoja:'');
}
function applyState(d){
  S=Object.assign({cfg:{semestre:'2026-2'},cursos:[],est:{},cd:{},perfil:null},d);
  for(const c of S.cursos){const x=S.cd[c.id]=S.cd[c.id]||blankCd();x.ins=x.ins||[];x.acts=x.acts||[];x.notas=x.notas||{};x.ses=x.ses||[];x.asis=x.asis||{}}
}
/* ---------- perfil docente y membrete ---------- */
const FACULTADES=['Facultad de Ingeniería','Facultad de Ciencias Exactas y Naturales','Facultad de Ciencias de la Salud','Facultad de Ciencias Sociales y Humanas','Facultad de Ciencias Jurídicas y Políticas','Facultad de Economía y Administración','Facultad de Educación'];
const P=()=>S.perfil||{};
function membrete(c){
  const p=P();const r=[['UNIVERSIDAD SURCOLOMBIANA'],[[p.facultad,p.programa].filter(Boolean).join(' · ')||'—'],['Docente: '+(p.nombre||'—')]];
  if(c)r.push([`${c.nombre}${c.codigo?' ('+c.codigo+')':''}${c.grupo?' · Grupo '+c.grupo:''} · Semestre ${S.cfg.semestre}`]);
  else r.push(['Semestre '+S.cfg.semestre]);
  return r;
}
function letterhead(){
  const p=P();
  $('#lhsub').textContent=[p.facultad,p.programa].filter(Boolean).join(' · ')||'Configura tu facultad y programa';
  $('#lhdoc').innerHTML=p.nombre?`Docente: <b>${esc(p.nombre)}</b>`:'<b>Personaliza tu libro</b>';
}
function perfilM(first){
  const p=P();
  openM(`<h2>${first?'Bienvenido a tu libro de clase':'Perfil del docente'}</h2>${first?'<p class="muted" style="margin-top:0">Estos datos aparecen en el membrete de la app, en las hojas de Google Sheets y en los archivos de Excel que exportes.</p>':''}
  <form id="fp"><label class="f">Nombre del docente (como quieres que aparezca)<input name="nombre" required value="${esc(p.nombre||'')}" placeholder="D. Sc. Nombre Apellido"></label>
  <label class="f">Facultad<input name="facultad" list="dlfac" required value="${esc(p.facultad||'')}" placeholder="Facultad de Ingeniería"></label><datalist id="dlfac">${FACULTADES.map(f=>`<option value="${f}">`).join('')}</datalist>
  <label class="f">Programa<input name="programa" required value="${esc(p.programa||'')}" placeholder="Programa de Ingeniería Agroindustrial"></label>
  <label class="f">Correo institucional (opcional)<input name="correo" type="email" value="${esc(p.correo||'')}" placeholder="nombre@usco.edu.co"></label>
  <div class="row end">${first?'':'<button type="button" class="btn" data-do="modal-close">Cancelar</button>'}<button class="btn pri">${first?'Comenzar':'Guardar'}</button></div></form>`);
}

/* ---------- cálculos ---------- */
const C=id=>S.cursos.find(c=>c.id===id);
const totalCortes=c=>c.cortes.reduce((s,k)=>s+(+k.peso||0),0);
function pesos(c,cd){const m={};for(const k of c.cortes){const as=cd.acts.filter(a=>a.corte===k.id);const t=as.reduce((s,a)=>s+(+a.peso||0),0);for(const a of as)m[a.id]=t?(+k.peso||0)*(+a.peso||0)/t:0}return m}
const evaluada=(cd,a)=>{const n=cd.notas[a.id];return!!n&&Object.values(n).some(v=>v!=null&&v!=='')};
function resumen(c,cd,eid,W){
  W=W||pesos(c,cd);let acum=0,ev=0;const ks={};
  for(const k of c.cortes){let s=0,w=0;for(const a of cd.acts){if(a.corte!==k.id||!evaluada(cd,a))continue;const wa=+a.peso||0;w+=wa;s+=wa*(num(cd.notas[a.id]?.[eid])??0)}ks[k.id]=w?s/w:null}
  for(const a of cd.acts){if(!evaluada(cd,a))continue;const w=W[a.id]||0;ev+=w;acum+=w*(num(cd.notas[a.id]?.[eid])??0)}
  const tot=totalCortes(c)||100,actual=ev>0.01?acum/ev:null,rest=tot-ev;
  const nec=rest>0.01?((c.min||3)*tot-acum)/rest:null;
  let fallas=0,tard=0,reg=0,pres=0;
  for(const s of cd.ses){const v=cd.asis[s.id]?.[eid];if(!v)continue;reg++;if(v==='A')fallas++;else{pres++;if(v==='T')tard++}}
  const fPct=fallas/(+c.sesProg||1)*100,asis=reg?pres/reg*100:null;
  const why=[];let nivel=0;const min=c.min||3,um=+c.umbral||20;
  if(nec!=null&&nec>5){why.push('No alcanza '+f1(min));nivel=2}
  else if(nec==null&&actual!=null&&actual<min){why.push('Reprobado');nivel=2}
  else if(actual!=null&&actual<min&&ev>=15){why.push('Nota '+f1(actual));nivel=Math.max(nivel,1)}
  if(nec!=null&&nec>=4&&nec<=5){why.push('Necesita '+f1(nec));nivel=Math.max(nivel,1)}
  if(fPct>=um){why.push('Fallas '+pc(fPct));nivel=2}else if(fPct>=um*.75){why.push('Fallas '+pc(fPct));nivel=Math.max(nivel,1)}
  return{acum:acum/100,ev,tot,actual,nec,ks,fallas,tard,fPct,asis,nivel,why};
}
const insSorted=cd=>cd.ins.filter(id=>S.est[id]).sort((a,b)=>norm(S.est[a].nombre).localeCompare(norm(S.est[b].nombre)));
const cursosDe=eid=>S.cursos.filter(c=>S.cd[c.id]?.ins.includes(eid));
const necTxt=r=>r.nec==null?(r.actual==null?'—':'Final'):r.nec<=0?'Asegurado':r.nec>5?'No alcanza':f1(r.nec);
const gcls=(v,c)=>v==null?'':v<(c.min||3)?'lo':v>=4?'hi':'';

/* ---------- UI base ---------- */
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2800)}
function openM(html,wide){$('#sheet').className='sheet'+(wide?' wide':'');$('#sheet').innerHTML=html;$('#modal').hidden=false;setTimeout(()=>{const f=$('#sheet input,#sheet select,#sheet textarea');if(f&&window.innerWidth>700)f.focus()},30)}
function closeM(){$('#modal').hidden=true;$('#sheet').innerHTML=''}
function ask(text,ok='Confirmar',danger=true,no='Cancelar'){return new Promise(res=>{const d=$('#dlg');$('#dlgb').innerHTML=`<p style="margin-top:0">${text}</p><div class="row end"><button class="btn" id="dn">${esc(no)}</button><button class="btn ${danger?'dan':'pri'}" id="dy">${esc(ok)}</button></div>`;d.hidden=false;const done=v=>{d.hidden=true;res(v)};$('#dn').onclick=()=>done(false);$('#dy').onclick=()=>done(true);$('#dy').focus()})}
async function copy(text,msg){try{await navigator.clipboard.writeText(text);toast(msg||'Copiado')}catch(e){openM(`<h2>Copiar</h2><p class="muted">Selecciona y copia el texto.</p><textarea readonly>${esc(text)}</textarea><div class="row end" style="margin-top:12px"><button class="btn" data-do="modal-close">Cerrar</button></div>`)}}
function dl(filename,data){
  try{const blob=data instanceof Blob?data:new Blob([data],{type:'application/octet-stream'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);toast('Descargado: '+filename)}
  catch(e){toast('No se pudo descargar: '+e.message)}
}

/* ---------- navegación ---------- */
function nav(){
  const n=$('#nav');const act=S.cursos.filter(c=>!c.arch);
  n.innerHTML=`<button data-do="go-inicio" class="${V.view==='inicio'?'on':''}">Inicio</button>`+
  act.map(c=>`<button data-do="go-curso" data-id="${c.id}" class="${V.view==='curso'&&V.cid===c.id?'on':''}"><span class="dot" style="background:${c.color}"></span>${esc(c.corto||c.nombre)}${c.grupo?' · G'+esc(c.grupo):''}</button>`).join('')+
  `<button data-do="go-est" class="${V.view==='est'?'on':''}">Estudiantes</button><button data-do="respaldo">Datos y respaldo</button>`;
}
function render(){
  nav();letterhead();const app=$('#app');
  if(mode==='cargando'){app.innerHTML=`<div class="band"><div class="wrap empty"><h2>Abriendo tu libro de clase…</h2></div></div>`;return}
  if(V.view==='curso'&&!C(V.cid))V.view='inicio';
  if(V.view==='curso')app.innerHTML=vCurso();else if(V.view==='est')app.innerHTML=vEst();else app.innerHTML=vInicio();
  if(V.view==='curso'&&V.tab==='stats')drawCharts();
  if(V.view==='curso'&&V.tab==='clases')pintarThumbs();
  saveView();
}

/* ---------- inicio ---------- */
function vInicio(){
  const banner=!srvOk()?`<div class="warnbox" style="color:var(--ink)">Tus datos están solo en este dispositivo. <button class="nm" data-do="respaldo" style="color:var(--ok)">Conecta tu hoja de Google Sheets</button> para respaldarlos, abrirlos desde otros equipos y leer Classroom.</div>`:'';
  if(!S.cursos.length)return`<section class="band"><div class="wrap">${banner}<div class="panel empty"><h1>Tus cursos, notas y asistencia en un solo lugar</h1><p class="muted">Crea tus grupos, pega la lista de estudiantes desde Excel y empieza a registrar notas por cortes y asistencia. Los estudiantes que ven varios cursos contigo se reconocen automáticamente por código o correo.</p><div class="row" style="justify-content:center"><button class="btn pri" data-do="nuevo-curso">Crear mi primer curso</button><button class="btn" data-do="respaldo">Restaurar un respaldo</button><button class="btn" data-do="demo">Explorar con datos de ejemplo</button></div></div></div></section>`;
  const act=S.cursos.filter(c=>!c.arch);
  const uniq=new Set(),multi=new Set();const cnt={};
  for(const c of act)for(const e of S.cd[c.id].ins){cnt[e]=(cnt[e]||0)+1;uniq.add(e);if(cnt[e]>1)multi.add(e)}
  const alerts=[];const allAct=[];
  for(const c of act){const cd=S.cd[c.id],W=pesos(c,cd);for(const e of insSorted(cd)){const r=resumen(c,cd,e,W);if(r.actual!=null)allAct.push(r.actual);if(r.nivel)alerts.push({c,e,r})}}
  alerts.sort((a,b)=>b.r.nivel-a.r.nivel||(a.r.actual??9)-(b.r.actual??9));
  const cards=act.map(c=>{const cd=S.cd[c.id],W=pesos(c,cd);const rs=insSorted(cd).map(e=>resumen(c,cd,e,W));const a=rs.map(r=>r.actual).filter(v=>v!=null);
    const bins=[0,0,0,0,0];a.forEach(v=>bins[Math.min(4,Math.floor(v))]++);const mx=Math.max(1,...bins);
    const as=rs.map(r=>r.asis).filter(v=>v!=null);const risk=rs.filter(r=>r.nivel).length;
    const ev=rs[0]?.ev??0;
    return`<article class="card" style="--c:${c.color}"><div class="ch"><h3>${esc(c.nombre)}</h3><div class="small muted">${c.grupo?'Grupo '+esc(c.grupo)+' · ':''}${cd.ins.length} estudiantes${c.horario?' · '+esc(c.horario):''}</div></div>
    <div class="cb"><div class="mini"><div><b>${f1(mean(a))}</b>promedio</div><div><b>${a.length?pc(a.filter(v=>v>=(c.min||3)).length/a.length*100):'—'}</b>aprueban</div><div><b class="${risk?'lo':''}">${risk}</b>en riesgo</div></div>
    <div class="dist" aria-label="Distribución de notas actuales">${bins.map((b,i)=>`<i class="${i<3?'lo':''}" style="height:${b/mx*100}%" title="${i}–${i+1}: ${b}"></i>`).join('')}</div><div class="distl"><span>0–1</span><span>1–2</span><span>2–3</span><span>3–4</span><span>4–5</span></div>
    <p class="small muted" style="margin:10px 0 0">Evaluado ${pc(ev/(totalCortes(c)||100)*100)} del curso · asistencia ${pc(mean(as))} · ${cd.ses.length} sesiones</p></div>
    <div class="cf"><button class="btn sm pri" data-do="go-curso" data-id="${c.id}">Abrir</button><button class="btn sm" data-do="go-curso" data-id="${c.id}" data-t="asistencia">Pasar lista</button>${c.classroom?`<a class="btn sm ghost" href="${esc(c.classroom)}" target="_blank" rel="noopener">Classroom ↗</a>`:''}</div></article>`}).join('');
  const arch=S.cursos.filter(c=>c.arch);
  return`<section class="band hero"><div class="wrap"><div class="row"><div><h1>Semestre ${esc(S.cfg.semestre)}</h1><p class="muted" style="margin:6px 0 18px">${act.length} cursos activos · nota mínima aprobatoria y cortes configurables por curso</p></div></div>
  <div class="kpis"><div class="kpi"><b>${uniq.size}</b><span>estudiantes distintos</span></div><div class="kpi"><b>${multi.size}</b><span>ven más de un curso contigo</span></div><div class="kpi"><b>${f1(mean(allAct))}</b><span>promedio general actual</span></div><div class="kpi ${alerts.length?'alert':''}"><b>${alerts.length}</b><span>alertas de riesgo</span></div></div></div></section>
  <section class="band"><div class="wrap">${banner}<div class="cards">${cards}<button class="new" data-do="nuevo-curso">+ Nuevo curso</button></div>
  ${arch.length?`<p class="small muted" style="margin-top:14px">Archivados: ${arch.map(c=>`<button class="nm small" data-do="go-curso" data-id="${c.id}">${esc(c.nombre)}</button>`).join(', ')}</p>`:''}</div></section>
  <section class="band" style="padding-top:0"><div class="wrap"><h2 style="margin-bottom:12px">Estudiantes que requieren atención</h2>
  ${alerts.length?`<div class="panel scroll" style="padding:6px 12px"><table><thead><tr><th>Estudiante</th><th>Curso</th><th class="n">Nota actual</th><th class="n">Necesita</th><th class="n">Fallas</th><th>Motivo</th></tr></thead><tbody>${alerts.slice(0,40).map(({c,e,r})=>`<tr><td><button class="nm" data-do="ficha" data-e="${e}">${esc(S.est[e].nombre)}</button></td><td><span class="tag"><span class="dot" style="background:${c.color}"></span>${esc(c.corto||c.nombre)}</span></td><td class="n ${gcls(r.actual,c)}">${f1(r.actual)}</td><td class="n">${necTxt(r)}</td><td class="n">${r.fallas}</td><td>${r.why.map(w=>`<span class="tag ${r.nivel>1?'r':'w'}">${esc(w)}</span>`).join('')}</td></tr>`).join('')}</tbody></table></div>`:`<p class="muted">Nadie en riesgo con los datos registrados hasta ahora.</p>`}
  <p class="note">Riesgo: nota actual bajo el mínimo, nota necesaria en lo que falta ≥ 4,0 o imposible, o fallas ≥ 75% del límite del curso.</p></div></section>`;
}

/* ---------- curso ---------- */
function vCurso(){
  const c=C(V.cid),cd=S.cd[c.id];
  const T=[['notas','Notas'],['asistencia','Asistencia'],['actividades','Actividades'],['inscritos','Estudiantes'],['clases','Clases'],['stats','Estadísticas'],['classroom','Classroom'],['ajustes','Ajustes']];
  if(!T.some(t=>t[0]===V.tab))V.tab='notas';
  const body={notas:tNotas,asistencia:tAsis,actividades:tActs,inscritos:tIns,stats:tStats,classroom:tClass,clases:tClases,ajustes:tAjustes}[V.tab](c,cd);
  return`<section class="chead" style="border-top:5px solid ${c.color}"><div class="wrap"><div class="row"><div><h1>${esc(c.nombre)}</h1><div class="muted" style="margin-top:4px">${[c.codigo&&'Código '+esc(c.codigo),c.grupo&&'Grupo '+esc(c.grupo),c.horario&&esc(c.horario),cd.ins.length+' estudiantes'].filter(Boolean).join(' · ')}${c.arch?' · archivado':''}</div></div><span class="sp"></span>${c.classroom?`<a class="btn sm" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.3)" href="${esc(c.classroom)}" target="_blank" rel="noopener">Abrir en Classroom ↗</a>`:''}</div>
  <div class="tabs" role="tablist">${T.map(([k,l])=>`<button role="tab" data-do="tab" data-t="${k}" class="${V.tab===k?'on':''}">${l}</button>`).join('')}</div></div></section>
  <section class="band" style="padding-top:18px"><div class="wrap">${body}</div></section>`;
}
function emptyIns(){return`<div class="panel empty"><h2>Este curso aún no tiene estudiantes</h2><p class="muted">Pega la lista desde tu Excel (código, nombre, correo) o importa el archivo. Si un estudiante ya está en otro de tus cursos, se reutiliza su ficha.</p><button class="btn pri" data-do="est-import">Importar lista</button></div>`}

function tNotas(c,cd){
  if(!cd.ins.length)return emptyIns();
  const W=pesos(c,cd),ins=insSorted(cd);
  const tot=totalCortes(c);
  const warn=Math.abs(tot-100)>0.01?`<div class="warnbox">Los cortes suman ${tot}%, no 100%. Corrígelo en Ajustes.</div>`:'';
  if(!cd.acts.length)return warn+`<div class="panel empty"><h2>Crea las actividades evaluables</h2><p class="muted">Talleres, laboratorios, parciales… cada una pertenece a un corte y tiene un peso dentro de él. Después registras las notas aquí.</p><button class="btn pri" data-do="act-new">Nueva actividad</button></div>`;
  const byK=c.cortes.map(k=>({k,as:cd.acts.filter(a=>a.corte===k.id).sort((x,y)=>(x.fecha||'').localeCompare(y.fecha||''))}));
  const h1=byK.map(({k,as})=>`<th colspan="${as.length+1}" style="text-align:center">${esc(k.nombre)} · ${k.peso}%</th>`).join('');
  const h2=byK.map(({k,as})=>as.map(a=>`<th class="ah" title="${esc(a.nombre)}"><button class="nm small" data-do="act-edit" data-id="${a.id}">${esc(a.nombre)}</button><small>${(W[a.id]||0).toFixed(1).replace('.',',')}% del final</small></th>`).join('')+`<th class="ah kc">Nota corte</th>`).join('');
  const rows=ins.map(e=>{const r=resumen(c,cd,e,W);return`<tr data-e="${e}"><th class="stk"><button class="nm" data-do="ficha" data-e="${e}">${esc(S.est[e].nombre)}</button><small>${esc(S.est[e].codigo||S.est[e].correo||'')}</small></th>${byK.map(({k,as})=>as.map(a=>{const v=num(cd.notas[a.id]?.[e]);const ev=evaluada(cd,a);return`<td class="c"><input class="gi ${gcls(v,c)} ${ev&&v==null?'bad':''}" inputmode="decimal" data-a="${a.id}" data-e="${e}" value="${v==null?'':f1(v)}" aria-label="${esc(a.nombre)} – ${esc(S.est[e].nombre)}"></td>`}).join('')+`<td class="n kc ${gcls(r.ks[k.id],c)}" data-k="${k.id}">${f1(r.ks[k.id])}</td>`).join('')}<td class="n" data-r="acum">${f1(r.acum)}</td><td class="n res ${gcls(r.actual,c)}" data-r="act">${f1(r.actual)}</td><td class="n" data-r="nec">${necTxt(r)}</td></tr>`}).join('');
  const foot=byK.map(({k,as})=>as.map(a=>{const vs=ins.map(e=>num(cd.notas[a.id]?.[e])).filter(v=>v!=null);return`<td class="n small" data-fa="${a.id}">${f1(mean(vs))}</td>`}).join('')+`<td class="kc"></td>`).join('');
  return warn+`<div class="row" style="margin-bottom:12px"><button class="btn pri sm" data-do="act-new">Nueva actividad</button><button class="btn sm" data-do="cls-import">Importar notas de Classroom</button><button class="btn sm" data-do="export-curso">Exportar a Excel</button><span class="sp"></span><span class="small muted">Escribe la nota (0–5) y pulsa Enter para bajar. Se guarda solo.</span></div>
  <div class="panel scroll" style="padding:0;max-height:75vh;overflow:auto"><table class="grid"><thead><tr><th rowspan="2" class="stk">Estudiante</th>${h1}<th colspan="3" style="text-align:center">Resultado</th></tr><tr>${h2}<th class="ah n" title="Puntos ya ganados sobre 5,0">Acumulado</th><th class="ah n" title="Promedio ponderado de lo evaluado">Nota actual</th><th class="ah n" title="Promedio que necesita en lo que falta para aprobar">Necesita</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th class="stk small">Promedio del grupo</th>${foot}<td colspan="3"></td></tr></tfoot></table></div>
  <p class="note">Una actividad cuenta como evaluada en cuanto tiene al menos una nota; desde ese momento, las casillas vacías (resaltadas) cuentan como 0. "Acumulado" son los puntos ya ganados sobre 5,0; "Nota actual" es el promedio ponderado de lo evaluado; "Necesita" es el promedio requerido en lo que falta para llegar a ${f1(c.min||3)}.</p>`;
}
function updRow(c,cd,e){
  const tr=document.querySelector(`tr[data-e="${e}"]`);if(!tr)return;const r=resumen(c,cd,e);
  for(const k of c.cortes){const td=tr.querySelector(`[data-k="${k.id}"]`);if(td){td.textContent=f1(r.ks[k.id]);td.className='n kc '+gcls(r.ks[k.id],c)}}
  tr.querySelector('[data-r=acum]').textContent=f1(r.acum);const a=tr.querySelector('[data-r=act]');a.textContent=f1(r.actual);a.className='n res '+gcls(r.actual,c);tr.querySelector('[data-r=nec]').textContent=necTxt(r);
}

function tAsis(c,cd){
  if(!cd.ins.length)return emptyIns();
  const ins=insSorted(cd),ses=[...cd.ses].sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const head=ses.map(s=>`<th class="ah" style="text-align:center"><button class="nm small" data-do="ses-lista" data-id="${s.id}" title="${esc(s.tema||'')}">${dm(s.fecha)}</button><small>${esc((s.tema||'').slice(0,14))}</small></th>`).join('');
  const rows=ins.map(e=>{const r=resumen(c,cd,e);return`<tr><th class="stk"><button class="nm" data-do="ficha" data-e="${e}">${esc(S.est[e].nombre)}</button><small>${esc(S.est[e].codigo||'')}</small></th>${ses.map(s=>{const v=cd.asis[s.id]?.[e]||'';return`<td class="c"><button class="as ${v}" data-do="as-cell" data-s="${s.id}" data-e="${e}" title="${ASN[v]||'Sin registro'}">${v||'·'}</button></td>`}).join('')}<td class="n ${r.fPct>=(+c.umbral||20)?'lo res':''}">${r.fallas}</td><td class="n ${r.fPct>=(+c.umbral||20)*.75?'lo':''}">${pc(r.fPct)}</td><td class="n">${pc(r.asis)}</td></tr>`}).join('');
  return`<div class="panel" style="margin-bottom:14px"><div class="row"><label class="f" style="margin:0;flex:0 1 180px">Fecha<input type="date" id="sf" value="${today()}"></label><label class="f" style="margin:0;flex:1 1 220px">Tema (opcional)<input id="st" placeholder="p. ej. Laboratorio 3: secado"></label><button class="btn pri" data-do="ses-new" style="align-self:flex-end">Pasar lista</button></div>
  <p class="note" style="margin-bottom:0">${cd.ses.length} de ${c.sesProg} sesiones programadas registradas · límite de fallas: ${c.umbral}% (${Math.floor((+c.sesProg||0)*(+c.umbral||0)/100)} sesiones). Toca una casilla para cambiar: P presente, A ausente, T tarde, E excusa.</p></div>
  ${ses.length?`<div class="panel scroll" style="padding:0;max-height:75vh;overflow:auto"><table class="grid"><thead><tr><th class="stk">Estudiante</th>${head}<th class="ah n">Fallas</th><th class="ah n">% del límite base</th><th class="ah n">Asistencia</th></tr></thead><tbody>${rows}</tbody></table></div>`:`<p class="muted">Aún no hay sesiones. Elige la fecha y pulsa "Pasar lista".</p>`}`;
}
function listaM(cid,sid){
  const c=C(cid),cd=S.cd[cid],s=cd.ses.find(x=>x.id===sid);if(!s)return;const ins=insSorted(cd);const a=cd.asis[sid]||{};
  const n={P:0,A:0,T:0,E:0};ins.forEach(e=>{if(a[e])n[a[e]]++});
  openM(`<h2>Lista · ${dm(s.fecha)} ${s.tema?'· '+esc(s.tema):''}</h2><div class="row" style="margin-bottom:8px"><button class="btn sm" data-do="lista-todos" data-s="${sid}">Marcar vacíos como presentes</button><span class="sp"></span><span class="small muted" id="lcnt">P ${n.P} · A ${n.A} · T ${n.T} · E ${n.E}</span></div>
  <div class="lst">${ins.map(e=>`<div><span style="flex:1 1 180px"><b>${esc(S.est[e].nombre)}</b><br><span class="small muted">${esc(S.est[e].codigo||'')}</span></span><span class="seg">${['P','A','T','E'].map(k=>`<button class="as ${a[e]===k?k:''}" data-do="lista-set" data-s="${sid}" data-e="${e}" data-v="${k}" aria-pressed="${a[e]===k}" title="${ASN[k]}">${k}</button>`).join('')}</span></div>`).join('')}</div>
  <div class="row" style="margin-top:14px"><button class="btn dan sm" data-do="ses-del" data-id="${sid}">Eliminar sesión</button><span class="sp"></span><button class="btn pri" data-do="modal-close">Listo</button></div>`);
}

function tActs(c,cd){
  const W=pesos(c,cd),n=cd.ins.length;
  const rows=c.cortes.map(k=>{const as=cd.acts.filter(a=>a.corte===k.id).sort((x,y)=>(x.fecha||'').localeCompare(y.fecha||''));
    return`<tr><th colspan="7" style="background:var(--soft);color:var(--ink)">${esc(k.nombre)} · ${k.peso}% del curso</th></tr>`+(as.length?as.map(a=>{const g=Object.values(cd.notas[a.id]||{}).filter(v=>v!=null&&v!=='').length;
    return`<tr><td><button class="nm" data-do="act-edit" data-id="${a.id}">${esc(a.nombre)}</button>${a.desc?`<small class="muted" style="display:block">${esc(a.desc)}</small>`:''}</td><td><span class="tag">${esc(a.tipo)}</span></td><td class="n">${a.fecha?dm(a.fecha):'—'}</td><td class="n">${a.peso}</td><td class="n"><b>${(W[a.id]||0).toFixed(1).replace('.',',')}%</b></td><td class="n">${g}/${n}</td><td>${a.url?`<a href="${esc(a.url)}" target="_blank" rel="noopener">Classroom ↗</a>`:'<span class="muted small">sin enlace</span>'}</td></tr>`}).join(''):`<tr><td colspan="7" class="muted small">Sin actividades en este corte</td></tr>`)}).join('');
  return`<div class="row" style="margin-bottom:12px"><button class="btn pri sm" data-do="act-new">Nueva actividad</button><span class="sp"></span><span class="small muted">El peso es relativo dentro del corte: dos talleres con peso 1 y un parcial con peso 2 valen 25%, 25% y 50% del corte.</span></div>
  <div class="panel scroll" style="padding:4px 12px"><table><thead><tr><th>Actividad</th><th>Tipo</th><th class="n">Entrega</th><th class="n">Peso</th><th class="n">% del final</th><th class="n">Con nota</th><th>Material</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p class="note">Guarda en cada actividad el enlace a la tarea o guía en Classroom, para tener el registro y el material juntos.</p>`;
}
function actM(cid,aid){
  const c=C(cid),cd=S.cd[cid],a=cd.acts.find(x=>x.id===aid)||{id:'',nombre:'',tipo:'Taller',corte:c.cortes[0]?.id,peso:1,fecha:'',url:'',desc:''};
  openM(`<h2>${aid?'Editar actividad':'Nueva actividad'}</h2><form id="fa" data-c="${cid}" data-a="${aid||''}">
  <label class="f">Nombre<input name="nombre" required value="${esc(a.nombre)}" placeholder="p. ej. Taller 2: psicrometría"></label>
  <div class="g3"><label class="f">Tipo<select name="tipo">${TIPOS.map(t=>`<option ${t===a.tipo?'selected':''}>${t}</option>`).join('')}</select></label>
  <label class="f">Corte<select name="corte">${c.cortes.map(k=>`<option value="${k.id}" ${k.id===a.corte?'selected':''}>${esc(k.nombre)} (${k.peso}%)</option>`).join('')}</select></label>
  <label class="f">Peso en el corte<input name="peso" inputmode="decimal" value="${a.peso}"></label></div>
  <div class="g2"><label class="f">Fecha de entrega<input type="date" name="fecha" value="${esc(a.fecha)}"></label><label class="f">Enlace en Classroom<input name="url" type="url" value="${esc(a.url)}" placeholder="https://classroom.google.com/…"></label></div>
  <label class="f">Descripción (opcional)<input name="desc" value="${esc(a.desc||'')}"></label>
  <div class="row">${aid?`<button type="button" class="btn dan" data-do="act-del" data-id="${aid}">Eliminar</button>`:''}<span class="sp"></span><button type="button" class="btn" data-do="modal-close">Cancelar</button><button class="btn pri">Guardar</button></div></form>`);
}

function tIns(c,cd){
  const ins=insSorted(cd),W=pesos(c,cd);
  return`<div class="row" style="margin-bottom:12px"><button class="btn pri sm" data-do="est-import">Importar lista</button><button class="btn sm" data-do="est-add">Agregar estudiante</button><button class="btn sm" data-do="est-copy">Copiar correos</button><span class="sp"></span><span class="small muted">${ins.length} inscritos</span></div>
  ${ins.length?`<div class="panel scroll" style="padding:4px 12px"><table><thead><tr><th>Estudiante</th><th>Correo</th><th>Otros cursos contigo</th><th class="n">Nota actual</th><th class="n">Fallas</th><th></th></tr></thead><tbody>${ins.map(e=>{const s=S.est[e],r=resumen(c,cd,e,W),o=cursosDe(e).filter(x=>x.id!==c.id);
  return`<tr><td><button class="nm" data-do="ficha" data-e="${e}">${esc(s.nombre)}</button><small>${esc(s.codigo||'')}</small></td><td class="small">${esc(s.correo||'')}</td><td>${o.map(x=>`<span class="tag"><span class="dot" style="background:${x.color}"></span>${esc(x.corto||x.nombre)}</span>`).join('')||'<span class="muted small">—</span>'}</td><td class="n ${gcls(r.actual,c)}">${f1(r.actual)}</td><td class="n">${r.fallas}</td><td class="n"><button class="btn sm ghost dan" data-do="est-quitar" data-e="${e}">Retirar</button></td></tr>`}).join('')}</tbody></table></div>`:emptyIns()}
  <p class="note">"Copiar correos" te deja la lista lista para pegar en Classroom (invitar estudiantes) o en un correo.</p>`;
}

function tStats(c,cd){
  if(!cd.ins.length)return emptyIns();
  const W=pesos(c,cd),ins=insSorted(cd),rs=ins.map(e=>({e,r:resumen(c,cd,e,W)}));
  const a=rs.map(x=>x.r.actual).filter(v=>v!=null),min=c.min||3;
  const bins=[0,0,0,0,0];a.forEach(v=>bins[Math.min(4,Math.floor(v))]++);const mx=Math.max(1,...bins);
  const as=rs.map(x=>x.r.asis).filter(v=>v!=null),risk=rs.filter(x=>x.r.nivel).sort((p,q)=>q.r.nivel-p.r.nivel||(p.r.actual??9)-(q.r.actual??9));
  const ev=rs[0]?.r.ev||0;
  const acts=cd.acts.filter(x=>evaluada(cd,x)).sort((x,y)=>(x.fecha||'').localeCompare(y.fecha||''));
  const actRows=acts.map(x=>{const vs=ins.map(e=>num(cd.notas[x.id]?.[e]));const g=vs.filter(v=>v!=null);const m=mean(g.length?g:[0]);const lo=g.filter(v=>v<min).length;return`<div class="bar"><span title="${esc(x.nombre)}">${esc(x.nombre)}</span><span class="t"><i class="${m<min?'lo':''}" style="width:${m/5*100}%"></i></span><span class="n">${f1(m)}</span></div><div class="small muted" style="margin:-4px 0 4px">${g.length}/${ins.length} con nota · ${lo} bajo ${f1(min)} · DE ${f1(sd(g))}</div>`}).join('');
  const ks=c.cortes.map(k=>{const vs=rs.map(x=>x.r.ks[k.id]).filter(v=>v!=null);const m=mean(vs);return`<div class="bar"><span>${esc(k.nombre)} (${k.peso}%)</span><span class="t"><i class="${m!=null&&m<min?'lo':''}" style="width:${(m||0)/5*100}%"></i></span><span class="n">${f1(m)}</span></div>`}).join('');
  return`<div class="kpis" style="margin-bottom:16px"><div class="kpi"><b>${f1(mean(a))}</b><span>promedio actual</span></div><div class="kpi"><b>${f1(median(a))}</b><span>mediana</span></div><div class="kpi"><b>${f1(sd(a))}</b><span>desviación estándar</span></div><div class="kpi"><b>${a.length?pc(a.filter(v=>v>=min).length/a.length*100):'—'}</b><span>aprueban hoy (≥ ${f1(min)})</span></div><div class="kpi"><b>${pc(mean(as))}</b><span>asistencia media</span></div><div class="kpi ${risk.length?'alert':''}"><b>${risk.length}</b><span>en riesgo</span></div></div>
  <p class="small muted" style="margin:-4px 0 16px">Evaluado hasta hoy: ${pc(ev/(totalCortes(c)||100)*100)} del curso. Las cifras usan la nota actual (promedio ponderado de lo evaluado).</p>
  <div class="sgrid"><div class="panel"><h3 style="margin-bottom:12px">Distribución de notas actuales</h3><div class="bars">${['0,0–0,9','1,0–1,9','2,0–2,9','3,0–3,9','4,0–5,0'].map((l,i)=>`<div class="bar"><span>${l}</span><span class="t"><i class="${i<3?'lo':''}" style="width:${bins[i]/mx*100}%"></i></span><span class="n">${bins[i]}</span></div>`).join('')}</div></div>
  <div class="panel"><h3 style="margin-bottom:12px">Promedio por corte</h3><div class="bars">${ks}</div></div>
  <div class="panel"><h3 style="margin-bottom:12px">Rendimiento por actividad</h3>${actRows?`<div class="bars">${actRows}</div>`:'<p class="muted">Sin actividades calificadas.</p>'}</div>
  <div class="panel"><h3 style="margin-bottom:6px">Asistencia por sesión</h3><p class="small muted" style="margin:0 0 6px">% de presentes (incluye tardes y excusas) sobre los registrados</p>${cd.ses.length?`<div class="fig" id="fasis"><svg role="img" aria-label="Asistencia por sesión"></svg></div>`:'<p class="muted">Sin sesiones registradas.</p>'}</div></div>
  <h3 style="margin:22px 0 10px">Estudiantes en riesgo</h3>${risk.length?`<div class="panel scroll" style="padding:4px 12px"><table><thead><tr><th>Estudiante</th><th class="n">Nota actual</th><th class="n">Acumulado</th><th class="n">Necesita</th><th class="n">Fallas</th><th>Motivo</th></tr></thead><tbody>${risk.map(({e,r})=>`<tr><td><button class="nm" data-do="ficha" data-e="${e}">${esc(S.est[e].nombre)}</button></td><td class="n ${gcls(r.actual,c)}">${f1(r.actual)}</td><td class="n">${f1(r.acum)}</td><td class="n">${necTxt(r)}</td><td class="n">${r.fallas}</td><td>${r.why.map(w=>`<span class="tag ${r.nivel>1?'r':'w'}">${esc(w)}</span>`).join('')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">Nadie en riesgo por ahora.</p>'}`;
}
function drawCharts(){
  const box=document.getElementById('fasis');if(!box)return;const s=box.querySelector('svg');const c=C(V.cid),cd=S.cd[c.id];
  const ses=[...cd.ses].sort((a,b)=>a.fecha.localeCompare(b.fecha));const ins=cd.ins;
  const pts=ses.map(x=>{let r=0,p=0;for(const e of ins){const v=cd.asis[x.id]?.[e];if(v){r++;if(v!=='A')p++}}return{f:x.fecha,v:r?p/r*100:null}}).filter(p=>p.v!=null);
  const draw=()=>{const Wd=s.clientWidth,H=s.clientHeight;if(!Wd)return;const L=36,R=10,T=10,B=26;const n=pts.length;
    const x=i=>L+(n<2?(Wd-L-R)/2:i*(Wd-L-R)/(n-1)),y=v=>T+(100-v)/100*(H-T-B);
    let g='';[0,50,100].forEach(v=>{g+=`<line x1="${L}" x2="${Wd-R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" opacity=".15"/><text x="${L-6}" y="${y(v)+4}" font-size="11" text-anchor="end" fill="currentColor" opacity=".6">${v}%</text>`});
    const step=Math.max(1,Math.ceil(n/(Wd<520?4:8)));
    pts.forEach((p,i)=>{if(i%step===0||i===n-1)g+=`<text x="${x(i)}" y="${H-6}" font-size="11" text-anchor="middle" fill="currentColor" opacity=".6">${dm(p.f)}</text>`});
    if(n>1)g+=`<polyline fill="none" stroke="var(--ok)" stroke-width="2.5" points="${pts.map((p,i)=>x(i)+','+y(p.v)).join(' ')}"/>`;
    pts.forEach((p,i)=>{g+=`<circle cx="${x(i)}" cy="${y(p.v)}" r="4" fill="${p.v<80?'var(--acc)':'var(--ok)'}"><title>${dm(p.f)}: ${Math.round(p.v)}%</title></circle>`});
    s.innerHTML=g};
  if(drawCharts.ro)drawCharts.ro.disconnect();drawCharts.ro=new ResizeObserver(draw);drawCharts.ro.observe(s);draw();
}

function tAjustes(c,cd){
  return`<form id="fc" data-c="${c.id}" class="panel"><h2>Datos del curso</h2><div style="height:12px"></div>${cursoFields(c)}
  <div class="row end"><button class="btn pri">Guardar cambios</button></div></form>
  <div class="panel" style="margin-top:16px"><h2 style="margin-bottom:8px">Datos del curso</h2><div class="row"><button class="btn" data-do="export-curso">Exportar a Excel</button><button class="btn" data-do="cls-import">Importar notas de Classroom</button><button class="btn" data-do="curso-arch">${c.arch?'Reactivar curso':'Archivar curso'}</button><button class="btn dan" data-do="curso-del">Eliminar curso</button></div><p class="note">Archivar oculta el curso de la barra superior sin borrar nada (útil al cerrar el semestre). Eliminar borra notas y asistencia de este curso; las fichas de los estudiantes se conservan.</p></div>`;
}
function cursoFields(c){
  return`<div class="g2"><label class="f">Nombre del curso<input name="nombre" required value="${esc(c.nombre)}" placeholder="Balance de Materia y Energía"></label><label class="f">Nombre corto para la barra<input name="corto" value="${esc(c.corto||'')}" placeholder="BME"></label></div>
  <div class="g3"><label class="f">Código<input name="codigo" value="${esc(c.codigo||'')}"></label><label class="f">Grupo<input name="grupo" value="${esc(c.grupo||'')}"></label><label class="f">Horario<input name="horario" value="${esc(c.horario||'')}" placeholder="Lun y Mié 7–9"></label></div>
  <label class="f">Enlace del curso en Classroom<input name="classroom" type="url" value="${esc(c.classroom||'')}" placeholder="https://classroom.google.com/c/…"></label>
  <div class="g3"><label class="f">Nota mínima aprobatoria<input name="min" inputmode="decimal" value="${f1(c.min||3)}"></label><label class="f">Sesiones programadas<input name="sesProg" inputmode="numeric" value="${c.sesProg||32}"></label><label class="f">Límite de fallas (%)<input name="umbral" inputmode="numeric" value="${c.umbral??20}"></label></div>
  <fieldset style="border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:0 0 14px"><legend class="small" style="font-weight:600;color:var(--mute);padding:0 6px">Cortes y porcentajes</legend><div id="cortes">${c.cortes.map(k=>corteRow(k)).join('')}</div><div class="row"><button type="button" class="btn sm" data-do="corte-add">+ Agregar corte</button><span class="small muted" id="csum"></span></div></fieldset>
  <label class="f">Color<span class="row" style="margin-top:6px">${COLORS.map(col=>`<label style="cursor:pointer"><input type="radio" name="color" value="${col}" ${col===c.color?'checked':''} style="position:absolute;opacity:0;width:1px;min-height:0"><span class="dot" style="background:${col};width:32px;height:32px;border-radius:8px;outline:${col===c.color?'3px solid var(--ink)':'none'};outline-offset:2px"></span></label>`).join('')}</span></label>`;
}
const corteRow=k=>`<div class="row cr" data-id="${k.id}" style="margin-bottom:8px"><input name="kn" value="${esc(k.nombre)}" style="flex:1 1 160px" aria-label="Nombre del corte"><input name="kp" inputmode="decimal" value="${k.peso}" style="flex:0 0 90px" aria-label="Porcentaje"><span>%</span><button type="button" class="btn sm ghost dan" data-do="corte-del" aria-label="Quitar corte">✕</button></div>`;
function readCurso(form,c){
  const fd=new FormData(form);const g=k=>String(fd.get(k)||'').trim();
  Object.assign(c,{nombre:g('nombre')||'Curso',corto:g('corto'),codigo:g('codigo'),grupo:g('grupo'),horario:g('horario'),classroom:g('classroom'),min:num(g('min'))??3,sesProg:Math.max(1,parseInt(g('sesProg'))||32),umbral:num(g('umbral'))??20,color:g('color')||c.color});
  c.cortes=[...form.querySelectorAll('.cr')].map(r=>({id:r.dataset.id,nombre:r.querySelector('[name=kn]').value.trim()||'Corte',peso:num(r.querySelector('[name=kp]').value)??0}));
}
function cursoM(){
  const c={id:'',nombre:'',corto:'',color:COLORS[S.cursos.length%COLORS.length],min:3,sesProg:32,umbral:20,cortes:[{id:nid(),nombre:'Primer corte',peso:30},{id:nid(),nombre:'Segundo corte',peso:30},{id:nid(),nombre:'Tercer corte',peso:40}]};
  openM(`<h2>Nuevo curso</h2><form id="fn">${cursoFields(c)}<div class="row end"><button type="button" class="btn" data-do="modal-close">Cancelar</button><button class="btn pri">Crear curso</button></div></form>`);csum();
}
function csum(){const el=$('#csum');if(!el)return;const t=[...document.querySelectorAll('.cr [name=kp]')].reduce((s,i)=>s+(num(i.value)||0),0);el.textContent='Suman '+t+'%';el.className='small '+(Math.abs(t-100)>0.01?'lo':'muted')}

/* ---------- estudiantes ---------- */
function vEst(){
  const q=norm(V.qe);const all=Object.values(S.est).filter(s=>!q||norm(s.nombre+' '+s.codigo+' '+s.correo).includes(q)).sort((a,b)=>norm(a.nombre).localeCompare(norm(b.nombre)));
  return`<section class="band hero" style="padding-bottom:24px"><div class="wrap"><h1>Estudiantes</h1><p class="muted" style="margin:6px 0 14px">${Object.keys(S.est).length} fichas · una por estudiante, compartida entre todos tus cursos</p><input id="qe" type="search" placeholder="Buscar por nombre, código o correo" value="${esc(V.qe)}" style="max-width:520px"></div></section>
  <section class="band"><div class="wrap">${all.length?`<div class="panel scroll" style="padding:4px 12px"><table><thead><tr><th>Estudiante</th><th>Correo</th><th>Cursos y nota actual</th></tr></thead><tbody>${all.map(s=>`<tr><td><button class="nm" data-do="ficha" data-e="${s.id}">${esc(s.nombre)}</button><small>${esc(s.codigo||'')}</small></td><td class="small">${esc(s.correo||'')}</td><td>${cursosDe(s.id).map(c=>{const r=resumen(c,S.cd[c.id],s.id);return`<span class="tag ${r.nivel>1?'r':r.nivel?'w':''}"><span class="dot" style="background:${c.color}"></span>${esc(c.corto||c.nombre)} ${f1(r.actual)}</span>`}).join('')||'<span class="muted small">sin cursos</span>'}</td></tr>`).join('')}</tbody></table></div>`:`<p class="muted">${q?'Sin resultados.':'Aún no hay estudiantes. Entra a un curso e importa su lista.'}</p>`}</div></section>`;
}
function fichaM(eid){
  const s=S.est[eid];if(!s)return;const cs=cursosDe(eid);
  const blocks=cs.map(c=>{const cd=S.cd[c.id],W=pesos(c,cd),r=resumen(c,cd,eid,W);
    return`<div class="panel" style="margin-bottom:12px;border-top:5px solid ${c.color}"><div class="row"><h3>${esc(c.nombre)}</h3><span class="sp"></span>${r.why.map(w=>`<span class="tag ${r.nivel>1?'r':'w'}">${esc(w)}</span>`).join('')}</div>
    <div class="mini" style="grid-template-columns:repeat(4,minmax(0,1fr))"><div><b class="${gcls(r.actual,c)}">${f1(r.actual)}</b>nota actual</div><div><b>${f1(r.acum)}</b>acumulado</div><div><b>${necTxt(r)}</b>necesita</div><div><b>${r.fallas}</b>fallas (${pc(r.fPct)})</div></div>
    <div class="scroll"><table><tbody>${cd.acts.filter(a=>evaluada(cd,a)).map(a=>{const v=num(cd.notas[a.id]?.[eid]);return`<tr><td class="small">${esc(a.nombre)} <span class="muted">· ${(W[a.id]||0).toFixed(1).replace('.',',')}%</span></td><td class="n ${gcls(v,c)}">${v==null?'<span class="lo">sin nota (0)</span>':f1(v)}</td></tr>`}).join('')||'<tr><td class="muted small">Sin actividades calificadas</td></tr>'}</tbody></table></div></div>`}).join('');
  openM(`<h2>${esc(s.nombre)}</h2><form id="fe" data-e="${eid}"><div class="g3"><label class="f">Nombre completo<input name="nombre" value="${esc(s.nombre)}" required></label><label class="f">Código<input name="codigo" value="${esc(s.codigo||'')}"></label><label class="f">Correo<input name="correo" type="email" value="${esc(s.correo||'')}"></label></div>
  <label class="f">Observaciones<textarea name="obs" style="min-height:70px" placeholder="Notas privadas sobre el estudiante">${esc(s.obs||'')}</textarea></label>
  <div class="row end" style="margin-bottom:16px"><button type="button" class="btn dan sm" data-do="est-borrar" data-e="${eid}">Eliminar ficha</button><span class="sp"></span><button class="btn pri sm">Guardar ficha</button></div></form>
  ${blocks||'<p class="muted">No está inscrito en ningún curso.</p>'}<div class="row end"><button class="btn" data-do="modal-close">Cerrar</button></div>`,true);
}
function findEst(p){
  const all=Object.values(S.est);
  if(p.codigo){const m=all.find(s=>s.codigo&&s.codigo===p.codigo);if(m)return m}
  if(p.correo){const m=all.find(s=>s.correo&&s.correo.toLowerCase()===p.correo.toLowerCase());if(m)return m}
  const n=norm(p.nombre);if(n.length>5){const m=all.find(s=>norm(s.nombre)===n);if(m)return m}
  return null;
}
function splitText(t){
  return t.split(/\r?\n/).map(l=>{if(l.includes('\t'))return l.split('\t');if(l.includes(';'))return l.split(';');if(l.includes('@')&&l.includes(','))return l.split(',');return[l]});
}
function parseEst(rows){
  const out=[];
  for(const r0 of rows){const r=r0.map(x=>String(x??'').trim()).filter(x=>x!=='');if(!r.length)continue;
    const hasMail=r.some(x=>x.includes('@')),hasCode=r.some(x=>/^[A-Za-z]?\d{5,}$/.test(x.replace(/\s/g,'')));
    if(!hasMail&&!hasCode&&/(^|\s)(codigo|cod\.?|nombres?|apellidos?|correo|email|estudiante)(\s|$)/.test(norm(r.join(' '))))continue;
    let correo='',codigo='';const txt=[];
    for(const x of r){const y=x.replace(/\s/g,'');if(!correo&&/^[^@\s]+@[^@\s]+$/.test(y))correo=y.toLowerCase();else if(!codigo&&/^[A-Za-z]?\d{5,}$/.test(y))codigo=y;else if(/^\d{1,3}\.?$/.test(y)){}else if(!/^\d+([.,]\d+)?$/.test(y))txt.push(x)}
    const nombre=txt.join(' ').replace(/\s+/g,' ').trim();if(!nombre&&!correo&&!codigo)continue;
    out.push({codigo,nombre:nombre||correo||codigo,correo});
  }
  return out;
}
async function readFile(file){
  const name=file.name.toLowerCase();
  if(/\.(xlsx|xls|ods)$/.test(name)){if(!window.XLSX)throw new Error('No se cargó el lector de Excel; guarda como CSV');const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''})}
  const t=await file.text();
  if(window.XLSX){const wb=XLSX.read(t,{type:'string'});return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''})}
  return splitText(t);
}
let pend=[];
function importM(){
  pend=[];openM(`<h2>Importar estudiantes a ${esc(C(V.cid).nombre)}</h2>
  <p class="muted" style="margin-top:0">Copia desde tu Excel las columnas de código, nombre y correo (en cualquier orden; los encabezados se ignoran) y pégalas aquí, o sube el archivo .xlsx o .csv.</p>
  <label class="f">Pegar desde Excel<textarea id="ipaste" placeholder="20231101234&#9;Pérez Gómez Ana María&#9;u20231101234@usco.edu.co"></textarea></label>
  <label class="f">O subir archivo<input type="file" id="ifile" accept=".xlsx,.xls,.csv,.ods,.txt"></label>
  <div id="iprev"></div>
  <div class="row end"><button class="btn" data-do="modal-close">Cancelar</button><button class="btn pri" data-do="import-ok" id="iok" disabled>Importar</button></div>`,true);
}
function prevImport(){
  const c=C(V.cid),cd=S.cd[c.id];let nw=0,ex=0,al=0;
  const rows=pend.map(p=>{const m=findEst(p);let st;if(m&&cd.ins.includes(m.id)){st='<span class="tag">ya inscrito</span>';al++}else if(m){st='<span class="tag w">ficha existente</span>';ex++}else{st='<span class="tag">nuevo</span>';nw++}return`<tr><td>${esc(p.codigo)}</td><td>${esc(p.nombre)}</td><td class="small">${esc(p.correo)}</td><td>${st}</td></tr>`}).join('');
  $('#iprev').innerHTML=pend.length?`<p><b>${pend.length}</b> filas: ${nw} nuevos, ${ex} ya están en otro curso tuyo, ${al} ya inscritos aquí.</p><div class="scroll" style="max-height:260px;overflow:auto;margin-bottom:12px"><table><thead><tr><th>Código</th><th>Nombre</th><th>Correo</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="muted">No reconocí estudiantes en esos datos.</p>';
  $('#iok').disabled=!pend.length;$('#iok').textContent='Importar '+(pend.length-al);
}
function doImport(){
  const c=C(V.cid),cd=S.cd[c.id];let n=0;
  for(const p of pend){let m=findEst(p);if(!m){m={id:nid(),...p};S.est[m.id]=m}else{if(!m.codigo&&p.codigo)m.codigo=p.codigo;if(!m.correo&&p.correo)m.correo=p.correo}if(!cd.ins.includes(m.id)){cd.ins.push(m.id);n++}}
  mark('est','c_'+c.id);closeM();render();toast(n+' estudiantes agregados');
}
function addEstM(){
  openM(`<h2>Agregar estudiante</h2><label class="f">Buscar en tus otros cursos<input id="qa" type="search" placeholder="Nombre, código o correo"></label><div id="qar" class="lst" style="margin-bottom:14px"></div>
  <form id="fne"><h3 style="margin-bottom:10px">O crear ficha nueva</h3><div class="g3"><label class="f">Nombre completo<input name="nombre" required></label><label class="f">Código<input name="codigo"></label><label class="f">Correo<input name="correo" type="email"></label></div><div class="row end"><button type="button" class="btn" data-do="modal-close">Cerrar</button><button class="btn pri">Crear y agregar</button></div></form>`);
}

/* ---------- Classroom ---------- */
let cls=null;
function analizaCls(rows){
  rows=rows.map(r=>(r||[]).map(x=>String(x??'').trim()));const W=Math.max(0,...rows.map(r=>r.length));
  let ec=-1,best=0;for(let j=0;j<W;j++){const n=rows.filter(r=>/@/.test(r[j]||'')).length;if(n>best){best=n;ec=j}}
  if(ec<0)return null;
  const sr=rows.map((r,i)=>i).filter(i=>/^[^@\s]+@[^@\s]+$/.test(rows[i][ec]||''));const first=sr[0];
  let hi=-1;for(let i=0;i<first;i++){if(rows[i].filter(x=>x).length>=2){hi=i;break}}
  const head=hi>=0?rows[hi]:[];
  const isNum=x=>/^\d+([.,]\d+)?$/.test(x);
  const nameCols=[],cols=[];
  for(let j=0;j<W;j++){if(j===ec)continue;const vals=sr.map(i=>rows[i][j]||'').filter(x=>x);const nums=vals.filter(isNum).length;
    if(vals.length&&nums/vals.length<.3&&j<ec+3)nameCols.push(j);
    else if(nums>0){let max=null;for(let i=0;i<first;i++){if(i===hi)continue;const lab=norm(rows[i].slice(0,Math.min(3,j)).join(' '));if(/punt|point|max/.test(lab)&&isNum(rows[i][j]||''))max=num(rows[i][j])}
      if(max==null){const mx=Math.max(...vals.filter(isNum).map(num));max=mx<=5?5:mx<=10?10:mx<=20?20:100}
      cols.push({j,titulo:head[j]||('Columna '+(j+1)),max,n:nums})}}
  return{rows,ec,sr,nameCols,cols};
}
function clsM(){
  cls=null;openM(`<h2>Importar notas de Classroom</h2><p class="muted" style="margin-top:0">En Classroom ve a <b>Calificaciones</b> y descarga las notas como CSV (o expórtalas a Hojas de cálculo y descarga como .xlsx). Súbelo aquí: emparejo a los estudiantes por correo y convierto los puntos a la escala de 0 a 5.</p>
  <label class="f">Archivo de Classroom<input type="file" id="cfile" accept=".csv,.xlsx,.xls"></label><div id="cprev"></div>
  <div class="row end"><button class="btn" data-do="modal-close">Cancelar</button><button class="btn pri" data-do="cls-ok" id="cok" disabled>Aplicar notas</button></div>`,true);
}
function matchCls(cd,row,a){
  const mail=(row[a.ec]||'').toLowerCase();let e=cd.ins.find(id=>(S.est[id].correo||'').toLowerCase()===mail);if(e)return e;
  const toks=norm(a.nameCols.map(j=>row[j]).join(' ')).split(' ').filter(t=>t.length>2);if(toks.length<2)return null;
  return cd.ins.find(id=>{const n=norm(S.est[id].nombre);return toks.every(t=>n.includes(t))})||null;
}
function prevCls(){
  const c=C(V.cid),cd=S.cd[c.id],a=cls;
  if(!a||!a.cols.length){$('#cprev').innerHTML='<p class="lo">No encontré columnas de correo y notas en ese archivo.</p>';return}
  const matched=a.sr.filter(i=>matchCls(cd,a.rows[i],a)).length;
  const opts=sel=>`<option value="">— no importar —</option><option value="new" ${sel==='new'?'selected':''}>Crear actividad nueva</option>`+cd.acts.map(x=>`<option value="${x.id}" ${sel===x.id?'selected':''}>${esc(x.nombre)}</option>`).join('');
  $('#cprev').innerHTML=`<p><b>${matched}</b> de ${a.sr.length} estudiantes del archivo coinciden con los inscritos en este curso.</p>
  <div class="scroll"><table><thead><tr><th>Tarea en Classroom</th><th class="n">Notas</th><th>Guardar como</th><th class="n">Puntos máx.</th></tr></thead><tbody>${a.cols.map((k,i)=>{const guess=cd.acts.find(x=>norm(x.nombre)===norm(k.titulo));return`<tr><td>${esc(k.titulo)}</td><td class="n">${k.n}</td><td><select data-ci="${i}" class="cmap">${opts(guess?guess.id:'')}</select></td><td class="n"><input class="cmax" data-ci="${i}" inputmode="decimal" value="${k.max}" style="width:90px"></td></tr>`}).join('')}</tbody></table></div>
  <p class="note">Nota = puntos ÷ puntos máximos × 5, redondeada a una décima. Revisa los puntos máximos de cada tarea antes de aplicar. Las notas existentes de esas actividades se reemplazan.</p>`;
  $('#cok').disabled=false;
}
function applyCls(){
  const c=C(V.cid),cd=S.cd[c.id],a=cls;let n=0,na=0;
  document.querySelectorAll('.cmap').forEach(s=>{if(!s.value)return;const k=a.cols[+s.dataset.ci];const max=num(document.querySelector(`.cmax[data-ci="${s.dataset.ci}"]`).value)||k.max;
    let aid=s.value;if(aid==='new'){aid=nid();cd.acts.push({id:aid,nombre:k.titulo,tipo:'Taller',corte:c.cortes[0]?.id,peso:1,fecha:'',url:'',desc:'Importada de Classroom'});na++}
    cd.notas[aid]=cd.notas[aid]||{};
    for(const i of a.sr){const e=matchCls(cd,a.rows[i],a);if(!e)continue;const v=num(a.rows[i][k.j]);if(v==null)continue;cd.notas[aid][e]=Math.round(Math.min(5,Math.max(0,v/max*5))*10)/10;n++}});
  mark('c_'+c.id);closeM();V.tab='notas';render();toast(n+' notas importadas'+(na?` · ${na} actividades nuevas en el primer corte`:''));
}

/* ---------- Classroom (API) ---------- */
const CL={courses:[],roster:null,work:null};
const loadingM=t=>openM(`<h2>${esc(t)}</h2><p class="muted">Consultando Google Classroom…</p>`);
function errM(e){
  const hint=e.code==='classroom'?'':'<p class="small">Si el mensaje habla de permisos, abre el script y ejecuta la función <b>autorizar</b> para aceptar los permisos de Classroom, y vuelve a implementar. Mientras tanto puedes usar "Importar notas de Classroom" con el archivo descargado.</p>';
  openM(`<h2>No se pudo consultar Classroom</h2><p class="lo">${esc(e.message)}</p>${hint}<div class="row end"><button class="btn" data-do="modal-close">Cerrar</button></div>`);
}
function tClass(c,cd){
  if(!srvOk())return`<div class="panel empty"><h2>Conecta la app con tu hoja de Google</h2><p class="muted">Con la conexión puedes vincular este curso con su clase de Classroom, traer la lista de estudiantes y las tareas con sus calificaciones, sin descargar archivos.</p><button class="btn pri" data-do="respaldo">Conectar Google Sheets</button><p class="note">Sin conexión, aún puedes <button class="nm small" data-do="cls-import" style="color:var(--ok)">importar el archivo de calificaciones</button> descargado de Classroom.</p></div>`;
  const linked=c.gid?`<div class="row"><div><div class="small muted">Vinculado con</div><h3>${esc(c.gname||'Curso de Classroom')}</h3></div><span class="sp"></span>${c.classroom?`<a class="btn sm" href="${esc(c.classroom)}" target="_blank" rel="noopener">Abrir ↗</a>`:''}<button class="btn sm" data-do="cl-pick">Cambiar</button><button class="btn sm ghost dan" data-do="cl-unlink">Desvincular</button></div>`:`<div class="row"><p style="margin:0;flex:1 1 260px">Este curso aún no está vinculado con una clase de Classroom.</p><button class="btn pri" data-do="cl-pick">Elegir clase de Classroom</button></div>`;
  return`<div class="panel" style="margin-bottom:16px">${linked}</div>
  ${c.gid?`<div class="sgrid"><div class="panel"><h3 style="margin-bottom:6px">Estudiantes</h3><p class="small muted" style="margin:0 0 12px">Compara la lista de Classroom con la de este curso y agrega a quienes falten. Los estudiantes que ya tienes en otros cursos se reconocen por correo.${c.gsyncR?' Última vez: '+fdt(c.gsyncR)+'.':''}</p><button class="btn" data-do="cl-roster">Sincronizar estudiantes</button></div>
  <div class="panel"><h3 style="margin-bottom:6px">Tareas y calificaciones</h3><p class="small muted" style="margin:0 0 12px">Trae las tareas calificables con su enlace y fecha, y convierte los puntos a la escala de 0 a 5. Tú decides a qué actividad y corte va cada una.${c.gsyncW?' Última vez: '+fdt(c.gsyncW)+'.':''}</p><button class="btn" data-do="cl-work">Traer tareas y notas</button></div></div>`:''}
  <p class="note">La app solo lee Classroom: no publica, no califica ni cambia nada allí. Si tu cuenta no permite el acceso, usa <button class="nm small" data-do="cls-import" style="color:var(--ok)">importar el archivo de calificaciones</button>.</p>`;
}
async function clPick(){
  loadingM('Elegir clase de Classroom');
  try{CL.courses=(await srv('cursos')).cursos||[]}catch(e){return errM(e)}
  const c=C(V.cid);
  openM(`<h2>Elegir clase de Classroom</h2>${CL.courses.length?`<div class="lst">${CL.courses.map(k=>`<div><span style="flex:1 1 220px"><b>${esc(k.name)}</b><br><span class="small muted">${esc(k.section||'')}${k.room?' · '+esc(k.room):''}</span></span><button class="btn sm ${k.id===c.gid?'':'pri'}" data-do="cl-link" data-g="${k.id}">${k.id===c.gid?'Vinculado':'Vincular'}</button></div>`).join('')}</div>`:'<p class="muted">No encontré clases activas en las que seas profesor con esta cuenta.</p>'}<div class="row end" style="margin-top:14px"><button class="btn" data-do="modal-close">Cerrar</button></div>`);
}
function matchG(p,pool){
  const all=pool||Object.values(S.est);
  let m=all.find(s=>s.gid&&s.gid===p.gid);if(m)return m;
  if(p.correo){m=all.find(s=>s.correo&&s.correo.toLowerCase()===p.correo.toLowerCase());if(m)return m}
  const toks=norm(p.nombre).split(' ').filter(t=>t.length>2);
  if(toks.length>=2){m=all.find(s=>{const n=norm(s.nombre);return toks.every(t=>n.includes(t))});if(m)return m}
  return null;
}
async function fetchRoster(c){return (await srv('estudiantes',{curso:c.gid})).estudiantes||[]}
async function clRoster(){
  const c=C(V.cid),cd=S.cd[c.id];loadingM('Sincronizar estudiantes');
  let ro;try{ro=await fetchRoster(c)}catch(e){return errM(e)}
  CL.roster=ro.map(p=>{const m=matchG(p);return{p,m,st:m?(cd.ins.includes(m.id)?'ok':'ex'):'new'}});
  const seen=new Set(CL.roster.filter(x=>x.m).map(x=>x.m.id));const extra=cd.ins.filter(e=>!seen.has(e));
  const n=k=>CL.roster.filter(x=>x.st===k).length;
  openM(`<h2>Estudiantes en Classroom: ${ro.length}</h2><p style="margin-top:0">${n('ok')} ya están en este curso · ${n('ex')} tienen ficha en otro curso tuyo · ${n('new')} son nuevos.</p>
  <div class="scroll" style="max-height:300px;overflow:auto"><table><thead><tr><th>Classroom</th><th>Correo</th><th></th></tr></thead><tbody>${CL.roster.map(x=>`<tr><td>${esc(x.p.nombre)}${x.m&&norm(x.m.nombre)!==norm(x.p.nombre)?`<small class="muted" style="display:block">en tu lista: ${esc(x.m.nombre)}</small>`:''}</td><td class="small">${esc(x.p.correo)}</td><td>${x.st==='ok'?'<span class="tag">ya inscrito</span>':x.st==='ex'?'<span class="tag w">se agrega (ficha existente)</span>':'<span class="tag">se agrega (nuevo)</span>'}</td></tr>`).join('')}</tbody></table></div>
  ${extra.length?`<div class="warnbox" style="margin-top:12px">${extra.length} estudiante(s) de este curso no aparecen en Classroom: ${extra.slice(0,8).map(e=>esc(S.est[e].nombre)).join(', ')}${extra.length>8?'…':''}. No los retiro automáticamente.</div>`:''}
  <div class="row end" style="margin-top:12px"><button class="btn" data-do="modal-close">Cancelar</button><button class="btn pri" data-do="cl-roster-ok" ${n('ex')+n('new')?'':'disabled'}>Agregar ${n('ex')+n('new')}</button></div>`,true);
}
function clRosterApply(){
  const c=C(V.cid),cd=S.cd[c.id];let n=0;
  for(const x of CL.roster){let m=x.m;if(!m){m={id:nid(),codigo:'',nombre:x.p.nombre,correo:x.p.correo};S.est[m.id]=m}m.gid=x.p.gid;if(!m.correo)m.correo=x.p.correo;if(!cd.ins.includes(m.id)){cd.ins.push(m.id);n++}}
  c.gsyncR=new Date().toISOString();mark();closeM();render();toast(n+' estudiantes agregados desde Classroom');
}
const gDate=d=>d&&d.year?`${d.year}-${String(d.month).padStart(2,'0')}-${String(d.day).padStart(2,'0')}`:'';
async function clWork(){
  const c=C(V.cid),cd=S.cd[c.id];loadingM('Traer tareas y notas');
  let cw,subs,ro;
  try{const j=await srv('tareas',{curso:c.gid});cw=j.tareas||[];subs=j.entregas||[];ro=j.estudiantes||[]}catch(e){return errM(e)}
  const pool=cd.ins.map(e=>S.est[e]);const map={};
  for(const p of ro){const m=matchG(p,pool);if(m){map[p.gid]=m.id;if(!m.gid)m.gid=p.gid}}
  const graded=cw.filter(w=>w.maxPoints>0).sort((a,b)=>gDate(a.dueDate).localeCompare(gDate(b.dueDate))||(a.creationTime||'').localeCompare(b.creationTime||''));
  const bySub={};for(const s of subs){(bySub[s.courseWorkId]=bySub[s.courseWorkId]||[]).push(s)}
  CL.work={graded,bySub,map};
  const unm=ro.filter(p=>!map[p.gid]).length;
  const row=(w,i)=>{const ss=bySub[w.id]||[];const ag=ss.filter(s=>s.assignedGrade!=null).length,dg=ss.filter(s=>s.assignedGrade==null&&s.draftGrade!=null).length;
    const linked=cd.acts.find(a=>a.gid===w.id),byName=cd.acts.find(a=>norm(a.nombre)===norm(w.title));const sel=linked?linked.id:byName?byName.id:(ag+dg?'new':'');
    return`<tr><td><b>${esc(w.title)}</b><small class="muted" style="display:block">${gDate(w.dueDate)?'Entrega '+dm(gDate(w.dueDate))+' · ':''}${ag} devueltas${dg?' · '+dg+' en borrador':''}</small></td>
    <td><select class="wmap" data-i="${i}"><option value="">— no traer —</option><option value="new" ${sel==='new'?'selected':''}>Actividad nueva</option>${cd.acts.map(a=>`<option value="${a.id}" ${sel===a.id?'selected':''}>${esc(a.nombre)}</option>`).join('')}</select></td>
    <td><select class="wk" data-i="${i}" aria-label="Corte para actividad nueva">${c.cortes.map(k=>`<option value="${k.id}" ${linked&&linked.corte===k.id?'selected':''}>${esc(k.nombre)}</option>`).join('')}</select></td>
    <td class="n">${w.maxPoints}</td></tr>`};
  openM(`<h2>Tareas calificables en Classroom: ${graded.length}</h2>
  ${unm?`<div class="warnbox">${unm} estudiante(s) de Classroom no están en este curso; sus notas no se importan. Usa "Sincronizar estudiantes" primero si deben estar.</div>`:''}
  ${graded.length?`<div class="scroll" style="max-height:340px;overflow:auto"><table><thead><tr><th>Tarea</th><th>Guardar como</th><th>Corte (si es nueva)</th><th class="n">Puntos</th></tr></thead><tbody>${graded.map(row).join('')}</tbody></table></div>
  <label class="row small" style="margin:12px 0;gap:8px;cursor:pointer"><input type="checkbox" id="wdraft" checked style="width:20px;min-height:20px"> Incluir calificaciones en borrador (aún no devueltas al estudiante)</label>
  <p class="note">Nota = puntos ÷ puntos de la tarea × 5, con una décima. Reemplaza las notas que ya tengas en esas actividades solo para los estudiantes calificados en Classroom.</p>`:'<p class="muted">No hay tareas con puntaje en esta clase.</p>'}
  <div class="row end" style="margin-top:12px"><button class="btn" data-do="modal-close">Cancelar</button><button class="btn pri" data-do="cl-work-ok" ${graded.length?'':'disabled'}>Aplicar</button></div>`,true);
}
function clWorkApply(){
  const c=C(V.cid),cd=S.cd[c.id],{graded,bySub,map}=CL.work;const draft=$('#wdraft')?.checked;let n=0,na=0;
  document.querySelectorAll('.wmap').forEach(sel=>{
    if(!sel.value)return;const w=graded[+sel.dataset.i];const k=document.querySelector(`.wk[data-i="${sel.dataset.i}"]`).value;
    let a=sel.value==='new'?null:cd.acts.find(x=>x.id===sel.value);
    if(!a){a={id:nid(),nombre:w.title,tipo:/lab/i.test(w.title)?'Laboratorio':/parcial|examen/i.test(w.title)?'Parcial':/quiz/i.test(w.title)?'Quiz':'Taller',corte:k,peso:1,fecha:gDate(w.dueDate),url:w.alternateLink||'',desc:''};cd.acts.push(a);na++}
    a.gid=w.id;if(!a.url)a.url=w.alternateLink||'';if(!a.fecha)a.fecha=gDate(w.dueDate);
    const m=cd.notas[a.id]=cd.notas[a.id]||{};
    for(const s of bySub[w.id]||[]){const e=map[s.userId];if(!e)continue;const g=s.assignedGrade!=null?s.assignedGrade:(draft?s.draftGrade:null);if(g==null)continue;m[e]=Math.round(Math.min(5,Math.max(0,g/w.maxPoints*5))*10)/10;n++}
  });
  c.gsyncW=new Date().toISOString();mark();closeM();V.tab='notas';render();toast(`${n} notas traídas de Classroom${na?' · '+na+' actividades nuevas':''}`);
}

/* ---------- Clases: grabación, adjuntos, transcripción y mapa conceptual ---------- */
const SEG_MIN=10;                       // minutos por segmento de audio
const REC={on:false,cid:null,kid:null,stream:null,rec:null,n:0,segT0:0,timer:null,rot:null,wake:null,ctx:null,an:null,raf:0,acum:0};
let IA={gasto:null,tope:null,ia:null};
const PUMP={busy:false,t:null,act:''};
/* IndexedDB: cola de audio y miniaturas (solo en este dispositivo) */
let _db=null;
function idb(){return _db||(_db=new Promise((res,rej)=>{const r=indexedDB.open('lc_media',1);r.onupgradeneeded=()=>{r.result.createObjectStore('q',{keyPath:'id'});r.result.createObjectStore('th')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))}
async function idbDo(store,mode,fn){const d=await idb();return new Promise((res,rej)=>{const tx=d.transaction(store,mode);const st=tx.objectStore(store);const r=fn(st);tx.oncomplete=()=>res(r&&r.result);tx.onerror=()=>rej(tx.error)})}
const qPut=it=>idbDo('q','readwrite',s=>s.put(it));
const qAll=()=>idbDo('q','readonly',s=>s.getAll());
const qDel=id=>idbDo('q','readwrite',s=>s.delete(id));
const thPut=(k,v)=>idbDo('th','readwrite',s=>s.put(v,k)).catch(()=>{});
const thGet=k=>idbDo('th','readonly',s=>s.get(k)).catch(()=>null);
const b64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
const mmss=s=>{s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
const usd=n=>n==null?'—':'USD '+n.toFixed(2).replace('.',',');
function claseDe(cid,kid){const cd=S.cd[cid];return cd&&(cd.clases||[]).find(k=>k.id===kid)}
function cursoNombre(c){return(c.corto||c.nombre)+(c.grupo?' G'+c.grupo:'')}

/* --- grabación --- */
function mimeAudio(){for(const t of['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'])if(window.MediaRecorder&&MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t))return t;return''}
async function wakeOn(){try{if('wakeLock' in navigator)REC.wake=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(REC.on&&document.visibilityState==='visible')wakeOn()});
window.addEventListener('beforeunload',e=>{if(REC.on){e.preventDefault();e.returnValue=''}});
async function recStart(cid,kid){
  if(REC.on){toast('Ya hay una grabación en curso');return}
  if(!navigator.mediaDevices||!window.MediaRecorder){toast('Este navegador no permite grabar audio');return}
  try{REC.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}
  catch(e){toast('No se pudo usar el micrófono: '+(e.message||e.name));return}
  Object.assign(REC,{on:true,cid,kid,acum:0});
  const k=claseDe(cid,kid);k.estado='grabando';REC.n=(k.segs||[]).reduce((m,s)=>Math.max(m,s.n),0);mark();
  try{REC.ctx=new (window.AudioContext||window.webkitAudioContext)();REC.an=REC.ctx.createAnalyser();REC.an.fftSize=512;REC.ctx.createMediaStreamSource(REC.stream).connect(REC.an)}catch(e){REC.an=null}
  await wakeOn();segStart();render();tick();
}
function segStart(){
  const mt=mimeAudio();const r=new MediaRecorder(REC.stream,mt?{mimeType:mt,audioBitsPerSecond:24000}:{audioBitsPerSecond:24000});
  const chunks=[];const n=++REC.n;const t0=Date.now();
  r.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  r.onstop=async()=>{
    const dur=(Date.now()-t0)/1000;const blob=new Blob(chunks,{type:(r.mimeType||mt||'audio/webm')});
    const k=claseDe(r._cid,r._kid);
    if(blob.size<2000||dur<3){if(r._next)segStart();return}
    if(k){k.segs=k.segs||[];k.segs.push({n,dur:Math.round(dur),est:'cola'});mark()}
    try{await qPut({id:r._kid+'-'+n,cid:r._cid,kid:r._kid,n,mime:blob.type,blob,dur})}catch(e){toast('No se pudo guardar el audio en el dispositivo')}
    if(r._next)segStart();pump();rerenderClase();
  };
  r._cid=REC.cid;r._kid=REC.kid;r._next=false;
  r.start(1000);REC.rec=r;REC.segT0=t0;
  clearTimeout(REC.rot);REC.rot=setTimeout(()=>{if(REC.rec===r&&r.state==='recording'){r._next=true;r.stop()}},SEG_MIN*60000);
}
function recPause(){if(!REC.on||!REC.rec)return;clearTimeout(REC.rot);REC.acum+=(Date.now()-REC.segT0)/1000;const r=REC.rec;REC.rec=null;r._next=false;if(r.state!=='inactive')r.stop();render()}
function recResume(){if(!REC.on||REC.rec)return;segStart();render()}
function recStop(){
  if(!REC.on)return;clearTimeout(REC.rot);const r=REC.rec;REC.rec=null;if(r){r._next=false;if(r.state!=='inactive')r.stop()}
  try{REC.stream.getTracks().forEach(t=>t.stop())}catch(e){}try{REC.ctx&&REC.ctx.close()}catch(e){}try{REC.wake&&REC.wake.release()}catch(e){}
  cancelAnimationFrame(REC.raf);clearInterval(REC.timer);
  const k=claseDe(REC.cid,REC.kid);if(k&&k.estado==='grabando')k.estado='grabada';
  Object.assign(REC,{on:false,stream:null,ctx:null,an:null,wake:null});mark();render();toast('Grabación terminada. La transcripción sigue en segundo plano.');
}
function tick(){
  clearInterval(REC.timer);REC.timer=setInterval(()=>{const el=$('#rtime');if(!el||!REC.on)return;const k=claseDe(REC.cid,REC.kid);const prev=(k&&k.segs||[]).reduce((s,x)=>s+x.dur,0);el.textContent=mmss(prev+(REC.rec?(Date.now()-REC.segT0)/1000:0));const sg=$('#rseg');if(sg)sg.textContent=REC.rec?'Parte '+REC.n+' · se guarda cada '+SEG_MIN+' min':'En pausa'},500);
  const buf=new Uint8Array(256);const lvl=()=>{const b=$('#rlvl');if(b&&REC.an&&REC.rec){REC.an.getByteTimeDomainData(buf);let m=0;for(const v of buf)m=Math.max(m,Math.abs(v-128));b.style.width=Math.min(100,m/90*100)+'%'}else if(b)b.style.width='0%';if(REC.on)REC.raf=requestAnimationFrame(lvl)};lvl();
}

/* --- cola: subir y transcribir --- */
async function pump(){
  if(PUMP.busy||!srvOk()||navigator.onLine===false)return;PUMP.busy=true;let fallo=false;
  try{
    for(const it of await qAll()){
      const c=C(it.cid),k=claseDe(it.cid,it.kid);if(!c||!k){await qDel(it.id);continue}
      const sg=(k.segs||[]).find(s=>s.n===it.n);if(sg&&sg.fileId){await qDel(it.id);continue}
      if(sg){sg.est='subiendo';rerenderClase()}PUMP.act='Subiendo audio parte '+it.n;
      try{const j=await srv('subir_segmento',{curso:cursoNombre(c),clase:k.fecha+' '+k.id,n:it.n,mime:it.mime,nombre:'parte-'+String(it.n).padStart(2,'0')+(it.mime.includes('mp4')?'.m4a':'.webm'),data:await b64(it.blob)},true);
        if(sg){sg.fileId=j.fileId;sg.est='subido';delete sg.err}await qDel(it.id);mark()}
      catch(e){if(sg){sg.est='error';sg.err=e.message}fallo=true;mark();break}
    }
    if(!fallo)for(const c of S.cursos)for(const k of (S.cd[c.id].clases||[]))for(const sg of (k.segs||[])){
      if(!sg.fileId||sg.textoId||(sg.est==='error'&&sg.intentos>=3))continue;
      sg.est='transcribiendo';PUMP.act='Transcribiendo parte '+sg.n;rerenderClase();
      try{const j=await srv('transcribir',{fileId:sg.fileId,n:sg.n},true);sg.textoId=j.textoId;sg.prev=String(j.texto||'').slice(0,240);sg.est='transcrito';delete sg.err;k.costo=(k.costo||0)+(j.costo||0);IA.gasto=j.gastoMes;mark()}
      catch(e){sg.est='error';sg.err=e.message;sg.intentos=(sg.intentos||0)+1;fallo=true;mark();if(/tope|GEMINI_API_KEY/.test(e.message))break}
    }
  }finally{PUMP.busy=false;PUMP.act='';rerenderClase()}
  clearTimeout(PUMP.t);if(fallo)PUMP.t=setTimeout(pump,30000);
}
window.addEventListener('online',()=>pump());
function rerenderClase(){if(V.view==='curso'&&V.tab==='clases'&&$('#modal').hidden&&!document.activeElement?.closest?.('.cl-edit'))render()}

/* --- adjuntos (fotos del tablero, diapositivas, PDF) --- */
async function comprimir(file,max,q){
  const url=URL.createObjectURL(file);try{const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
  const s=Math.min(1,max/Math.max(im.width,im.height));const cv=document.createElement('canvas');cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
  return await new Promise(r=>cv.toBlob(r,'image/jpeg',q))}finally{URL.revokeObjectURL(url)}
}
async function adjuntar(cid,kid,files){
  const c=C(cid),k=claseDe(cid,kid);if(!srvOk()){toast('Conecta tu hoja de Google para subir fotos');return}
  k.adj=k.adj||[];let n=0;
  for(const f of files){
    try{
      let blob=f,mime=f.type||'application/octet-stream';
      if(/^image\//.test(mime)){blob=await comprimir(f,1800,.82);mime='image/jpeg'}
      else if(mime!=='application/pdf'){toast(f.name+': solo imágenes o PDF');continue}
      if(blob.size>15*1024*1024){toast(f.name+' supera 15 MB');continue}
      toast('Subiendo '+(f.name||'imagen')+'…');
      const j=await srv('subir_adjunto',{curso:cursoNombre(c),clase:k.fecha+' '+k.id,mime,nombre:(f.name||'foto.jpg').replace(/\.[^.]+$/,'')+(mime==='image/jpeg'?'.jpg':'.pdf'),data:await b64(blob)},true);
      k.adj.push({fileId:j.fileId,nombre:f.name||'foto',mime,usar:true});n++;
      if(mime==='image/jpeg'){const th=await comprimir(blob,220,.6);const r=new FileReader();r.onload=()=>{thPut(j.fileId,r.result);rerenderClase()};r.readAsDataURL(th)}
      mark();
    }catch(e){toast('No se pudo subir '+(f.name||'el archivo')+': '+e.message)}
  }
  if(n)toast(n+' archivo(s) agregados');render();
}
async function pintarThumbs(){for(const el of document.querySelectorAll('[data-th]')){const d=await thGet(el.dataset.th);if(d)el.style.backgroundImage=`url(${d})`}}

/* --- resumen con IA --- */
async function generarResumen(cid,kid){
  const c=C(cid),k=claseDe(cid,kid),p=P();
  const pend=(k.segs||[]).filter(s=>!s.textoId);
  if(pend.length&&!(await ask(`${pend.length} parte(s) del audio aún no están transcritas${pend.some(s=>s.est==='error')?' (alguna con error)':''}. ¿Generar el resumen sin ellas?`,'Generar igual',false)))return;
  const textos=(k.segs||[]).filter(s=>s.textoId).sort((a,b)=>a.n-b.n).map(s=>s.textoId);
  const adj=(k.adj||[]).filter(a=>a.usar!==false).map(a=>a.fileId);
  if(!textos.length&&!adj.length){toast('Graba la clase o agrega fotos primero');return}
  openM(`<h2>Preparando la síntesis</h2><p class="muted">Leyendo ${textos.length} parte(s) de la transcripción y ${adj.length} adjunto(s). Puede tardar uno o dos minutos.</p><div class="cl-bar"><i></i></div>`);
  try{
    const j=await srv('resumir',{textos,adjuntos:adj,curso:c.nombre,tema:k.tema||'',docente:p.nombre||'',programa:[p.programa,'Universidad Surcolombiana'].filter(Boolean).join(', ')},true);
    k.res=normRes(j.resumen);k.revisado=false;k.costo=(k.costo||0)+(j.costo||0);IA.gasto=j.gastoMes;if(!k.tema&&k.res.titulo)k.tema=k.res.titulo;k.estado='resumen';mark();closeM();render();toast('Síntesis lista. Revísala antes de publicarla.');
  }catch(e){closeM();toast('No se pudo generar: '+e.message)}
}
function normRes(r){
  r=r||{};const m=r.mapa||{};
  return{titulo:r.titulo||'',resumen:r.resumen||'',mapa:{nodos:(m.nodos||[]).filter(n=>n&&n.id&&n.texto),enlaces:(m.enlaces||[]).filter(e=>e&&e.de&&e.a)},secciones:r.secciones||[],ecuaciones:r.ecuaciones||[],terminos:r.terminos||[],preguntas:r.preguntas||[],anuncios:r.anuncios||[],dudas:r.dudas||[]};
}

/* --- mapa conceptual (SVG) --- */
function wrapTxt(t,max){const w=String(t).split(/\s+/);const L=[];let cur='';for(const x of w){if((cur+' '+x).trim().length>max&&cur){L.push(cur);cur=x}else cur=(cur+' '+x).trim()}if(cur)L.push(cur);return L.slice(0,4)}
function mapaLayout(m){
  const N=new Map();(m.nodos||[]).forEach(n=>N.set(n.id,{...n,kids:[],lines:wrapTxt(n.texto,n.tipo==='central'?18:20)}));
  if(!N.size)return null;
  const root=[...N.values()].find(n=>n.tipo==='central')||[...N.values()][0];root.tipo='central';
  const out={};(m.enlaces||[]).forEach(e=>{(out[e.de]=out[e.de]||[]).push(e)});
  const seen=new Set([root.id]),q=[root],cross=[];
  while(q.length){const n=q.shift();for(const e of out[n.id]||[]){const t=N.get(e.a);if(!t)continue;if(!seen.has(t.id)){seen.add(t.id);t.lab=e.etiqueta;n.kids.push(t);q.push(t)}else if(t!==n)cross.push(e)}}
  for(const n of N.values())if(!seen.has(n.id)){seen.add(n.id);n.lab='';root.kids.push(n)}
  const BW=200,LH=17,PAD=14,GAP=14,COL=BW+150;let cur=20,maxD=0;
  const place=(n,d)=>{n.d=d;maxD=Math.max(maxD,d);n.h=n.lines.length*LH+PAD*2-4;n.x=20+d*COL;
    if(!n.kids.length){n.y=cur+n.h/2;cur+=n.h+GAP}else{n.kids.forEach(k=>place(k,d+1));const a=n.kids[0].y,b=n.kids[n.kids.length-1].y;n.y=(a+b)/2;if(n.y-n.h/2<20)n.y=20+n.h/2}};
  place(root,0);
  return{N,root,cross,W:20+(maxD)*COL+BW+20,H:Math.max(cur,root.y+root.h/2+20)+10,BW,LH,PAD};
}
function mapaSVG(m,opts={}){
  const L=mapaLayout(m);if(!L)return'<p class="muted">El mapa no tiene conceptos.</p>';
  const{N,cross,W,H,BW,LH,PAD}=L;const F='Arial,Helvetica,sans-serif';
  const col={central:['#6D1B2B','#6D1B2B','#fff'],concepto:['#ffffff','#6D1B2B','#2A2521'],detalle:['#F3EEE3','#B9862E','#2A2521']};
  let edges='',labels='',boxes='';
  const lab=(x,y,t)=>{if(!t)return'';const ls=wrapTxt(t,18);return ls.map((l,i)=>`<text x="${x}" y="${y+(i-(ls.length-1)/2)*13+4}" text-anchor="middle" font-size="11.5" font-style="italic" fill="#71695E" stroke="#fff" stroke-width="4" paint-order="stroke" font-family="${F}">${esc(l)}</text>`).join('')};
  for(const n of N.values())for(const k of n.kids){const x1=n.x+BW,y1=n.y,x2=k.x,y2=k.y;edges+=`<path d="M${x1} ${y1} C${x1+70} ${y1},${x2-70} ${y2},${x2} ${y2}" fill="none" stroke="#B9862E" stroke-width="1.8" marker-end="url(#ar)"/>`;labels+=lab((x1+x2)/2,(y1+y2)/2,k.lab)}
  for(const e of cross){const a=N.get(e.de),b=N.get(e.a);if(!a||!b)continue;const x1=a.x+BW/2,y1=a.y+(b.y>a.y?a.h/2:-a.h/2),x2=b.x+BW/2,y2=b.y+(b.y>a.y?-b.h/2:b.h/2);edges+=`<path d="M${x1} ${y1} C${x1} ${(y1+y2)/2},${x2} ${(y1+y2)/2},${x2} ${y2}" fill="none" stroke="#6D1B2B" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ar2)"/>`;labels+=lab((x1+x2)/2,(y1+y2)/2,e.etiqueta)}
  for(const n of N.values()){const[f,s,t]=col[n.tipo]||col.concepto;const y0=n.y-n.h/2;
    boxes+=`<g><rect x="${n.x}" y="${y0}" width="${BW}" height="${n.h}" rx="${n.tipo==='central'?14:9}" fill="${f}" stroke="${s}" stroke-width="${n.tipo==='detalle'?1.2:2}"/>${n.lines.map((l,i)=>`<text x="${n.x+BW/2}" y="${y0+PAD+12+i*LH}" text-anchor="middle" font-size="${n.tipo==='central'?15:13.5}" font-weight="${n.tipo==='detalle'?400:700}" fill="${t}" font-family="${F}">${esc(l)}</text>`).join('')}</g>`}
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${opts.fit?'100%':W}" ${opts.fit?'':`height="${H}"`} role="img" aria-label="Mapa conceptual"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#B9862E"/></marker><marker id="ar2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#6D1B2B"/></marker></defs><rect width="${W}" height="${H}" fill="#fff"/>${edges}${labels}${boxes}</svg>`;
}
async function mapaPNG(m){
  const svg=mapaSVG(m);const L=mapaLayout(m);if(!L)return null;const sc=Math.min(2,2400/L.W);
  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=url});
  const cv=document.createElement('canvas');cv.width=Math.round(L.W*sc);cv.height=Math.round(L.H*sc);const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);
  return cv.toDataURL('image/png').split(',')[1];
}

/* --- vistas --- */
const CLASE_ACC=new Set(['cl-open','cl-back','rec-start','rec-pause','rec-resume','rec-stop','cl-retry','adj-tog','cl-gen','cl-editres','cl-ok','cl-png','cl-copy','cl-trans','cl-copytxt','cl-del','en-add','en-del','ee-add','ee-del','map-fit']);
const EST_CL={nueva:['Nueva',''],grabando:['Grabando','r'],grabada:['Grabada',''],resumen:['Síntesis por revisar','w'],publicada:['Publicada','']};
function tClases(c,cd){
  cd.clases=cd.clases||[];
  if(V.clase&&claseDe(c.id,V.clase))return vClase(c,cd,claseDe(c.id,V.clase));
  const ks=[...cd.clases].sort((a,b)=>b.fecha.localeCompare(a.fecha)||b.id.localeCompare(a.id));
  const ia=IA.gasto!=null?`<span class="small muted">Gasto de IA este mes: ${usd(IA.gasto)} de ${usd(IA.tope)}</span>`:'';
  return`${srvOk()?'':`<div class="warnbox">Para grabar y generar síntesis necesitas conectar tu hoja de Google (Datos y respaldo). <button class="nm" data-do="respaldo" style="color:var(--ok)">Conectar</button></div>`}
  <div class="panel" style="margin-bottom:16px"><form id="fkn" class="row"><label class="f" style="margin:0;flex:0 1 170px">Fecha<input type="date" name="fecha" value="${today()}"></label><label class="f" style="margin:0;flex:1 1 240px">Tema (opcional)<input name="tema" placeholder="p. ej. Balance de energía en evaporadores"></label><button class="btn pri" style="align-self:flex-end">Nueva clase</button></form>
  <p class="note" style="margin-bottom:0">Graba la clase desde aquí, agrega fotos del tablero o tus diapositivas, y la app arma el mapa conceptual y la síntesis para tus estudiantes. ${ia}</p></div>
  ${ks.length?`<div class="cards">${ks.map(k=>{const d=(k.segs||[]).reduce((s,x)=>s+x.dur,0);const e=EST_CL[k.estado]||EST_CL.nueva;return`<article class="card"><div class="ch" style="--c:${c.color}"><div class="small muted">${esc(fdate(k.fecha))}</div><h3>${esc(k.tema||k.res?.titulo||'Clase sin tema')}</h3></div><div class="cb"><span class="tag ${e[1]}">${e[0]}</span> <span class="small muted">${d?mmss(d)+' de audio · ':''}${(k.adj||[]).length} adjunto(s)</span></div><div class="cf"><button class="btn sm pri" data-do="cl-open" data-k="${k.id}">Abrir</button>${k.url?`<a class="btn sm ghost" href="${esc(k.url)}" target="_blank" rel="noopener">Ver síntesis ↗</a>`:''}</div></article>`}).join('')}</div>`:`<p class="muted">Aún no hay clases registradas en este curso.</p>`}`;
}
const fdate=s=>{try{return new Date(s+'T12:00').toLocaleDateString('es-CO',{weekday:'long',day:'numeric',month:'long'})}catch(e){return s}};
function vClase(c,cd,k){
  const segs=[...(k.segs||[])].sort((a,b)=>a.n-b.n);const dur=segs.reduce((s,x)=>s+x.dur,0);const aqui=REC.on&&REC.kid===k.id;
  const ESG={cola:'en espera de conexión',subiendo:'subiendo…',subido:'en cola para transcribir',transcribiendo:'transcribiendo…',transcrito:'transcrita ✓',error:'error'};
  const rec=aqui?`<div class="rec on"><div class="rt"><span class="dotrec"></span><b id="rtime">0:00</b></div><div class="lvl"><i id="rlvl"></i></div><div class="small" id="rseg"></div>
    <div class="row" style="justify-content:center;margin-top:10px">${REC.rec?'<button class="btn" data-do="rec-pause">Pausar</button>':'<button class="btn pri" data-do="rec-resume">Reanudar</button>'}<button class="btn dan" data-do="rec-stop">Terminar clase</button></div>
    <p class="note" style="text-align:center">Deja la app abierta y el dispositivo cerca de ti. La pantalla se mantiene encendida; si sales de la app, la grabación puede detenerse.</p></div>`
    :`<div class="rec"><button class="recbtn" data-do="rec-start" ${REC.on||!srvOk()?'disabled':''} aria-label="Grabar clase"><span></span></button><div><b>${segs.length?'Continuar grabación':'Grabar la clase'}</b><div class="small muted">${REC.on?'Hay otra grabación en curso.':segs.length?mmss(dur)+' grabados en '+segs.length+' parte(s).':'Se guarda en partes de '+SEG_MIN+' minutos para no perder nada si se corta.'}</div></div></div>`;
  const segl=segs.length?`<div class="lst" style="margin-top:8px">${segs.map(s=>`<div><span style="flex:1 1 200px"><b>Parte ${s.n}</b> <span class="small muted">· ${mmss(s.dur)} · ${ESG[s.est]||s.est}</span>${s.err?`<br><span class="small lo">${esc(s.err)}</span>`:''}${s.prev?`<br><span class="small muted">“${esc(s.prev.slice(0,140))}…”</span>`:''}</span>${s.est==='error'?`<button class="btn sm" data-do="cl-retry" data-k="${k.id}">Reintentar</button>`:''}</div>`).join('')}</div>`:'';
  const adj=(k.adj||[]);
  const res=k.res;
  return`<div class="row" style="margin-bottom:12px"><button class="btn sm ghost" data-do="cl-back">← Clases</button><span class="sp"></span>${k.costo?`<span class="small muted">Costo de IA de esta clase: ${usd(k.costo)}</span>`:''}</div>
  <form id="fkt" class="row cl-edit" style="margin-bottom:14px" data-k="${k.id}"><label class="f" style="margin:0;flex:0 1 170px">Fecha<input type="date" name="fecha" value="${esc(k.fecha)}"></label><label class="f" style="margin:0;flex:1 1 260px">Tema<input name="tema" value="${esc(k.tema||'')}" placeholder="Tema de la clase"></label><button class="btn sm" style="align-self:flex-end">Guardar</button></form>
  <div class="sgrid">
   <div class="panel"><h3 style="margin-bottom:10px">1. Audio de la clase</h3>${rec}${segl}${PUMP.act?`<p class="small muted">${esc(PUMP.act)}…</p>`:''}</div>
   <div class="panel"><h3 style="margin-bottom:10px">2. Tablero y diapositivas</h3>
    <label class="btn" style="cursor:pointer">Tomar foto o subir archivo<input type="file" id="kfile" data-k="${k.id}" accept="image/*,application/pdf" multiple hidden></label>
    ${adj.length?`<div class="thumbs">${adj.map((a,i)=>`<div class="th ${a.usar===false?'off':''}" ${a.mime==='image/jpeg'?`data-th="${a.fileId}"`:''}><span>${a.mime==='application/pdf'?'PDF':''}</span><small>${esc(a.nombre.slice(0,22))}</small><button class="nm small" data-do="adj-tog" data-k="${k.id}" data-i="${i}">${a.usar===false?'Usar':'No usar'}</button></div>`).join('')}</div>`:'<p class="small muted">Fotos del tablero, de tus apuntes o tus diapositivas en PDF. La IA las lee junto con el audio.</p>'}
   </div></div>
  <div class="panel" style="margin-top:16px"><div class="row"><h3>3. Mapa conceptual y síntesis</h3><span class="sp"></span><button class="btn ${res?'':'pri'}" data-do="cl-gen" data-k="${k.id}" ${srvOk()&&!REC.on?'':'disabled'}>${res?'Volver a generar':'Generar mapa y síntesis'}</button></div>
   ${res?vRes(k,res):'<p class="small muted" style="margin-bottom:0">Cuando termines de grabar y agregar fotos, genera la síntesis. Podrás revisarla y corregirla antes de publicarla.</p>'}</div>
  ${res?vPub(c,k):''}
  <div class="row" style="margin-top:16px"><button class="btn sm ghost" data-do="cl-trans" data-k="${k.id}" ${segs.some(s=>s.textoId)?'':'disabled'}>Ver transcripción</button><span class="sp"></span><button class="btn sm ghost dan" data-do="cl-del" data-k="${k.id}">Eliminar clase</button></div>`;
}
function vRes(k,r){
  const li=a=>a.map(x=>`<li>${esc(x)}</li>`).join('');
  return`<div class="row" style="margin:6px 0 10px"><span class="tag ${k.revisado?'':'w'}">${k.revisado?'Revisada':'Por revisar'}</span><span class="sp"></span><button class="btn sm" data-do="cl-editres" data-k="${k.id}">Editar</button><button class="btn sm" data-do="map-fit">Ajustar al ancho</button><button class="btn sm" data-do="cl-png" data-k="${k.id}">Descargar mapa</button>${k.revisado?'':`<button class="btn sm pri" data-do="cl-ok" data-k="${k.id}">Marcar como revisada</button>`}</div>
  <h2 style="margin:4px 0 8px">${esc(r.titulo)}</h2><p style="margin-top:0">${esc(r.resumen)}</p>
  <div class="mapbox scroll">${mapaSVG(r.mapa)}</div>
  <div class="sgrid" style="margin-top:14px"><div>${r.secciones.map(s=>`<h3 style="margin:10px 0 4px">${esc(s.titulo)}</h3><ul class="ul">${li(s.puntos||[])}</ul>`).join('')}</div>
  <div>${r.ecuaciones.length?`<h3 style="margin:10px 0 4px">Ecuaciones</h3><ul class="ul">${r.ecuaciones.map(e=>`<li><b>${esc(e.expresion)}</b> — ${esc(e.descripcion)}</li>`).join('')}</ul>`:''}
  ${r.terminos.length?`<h3 style="margin:10px 0 4px">Términos clave</h3><ul class="ul">${r.terminos.map(e=>`<li><b>${esc(e.termino)}:</b> ${esc(e.definicion)}</li>`).join('')}</ul>`:''}
  ${r.anuncios.length?`<h3 style="margin:10px 0 4px">Avisos y tareas</h3><ul class="ul">${li(r.anuncios)}</ul>`:''}
  ${r.preguntas.length?`<h3 style="margin:10px 0 4px">Preguntas de repaso</h3><ol class="ul">${li(r.preguntas)}</ol>`:''}
  ${r.dudas.length?`<div class="warnbox" style="margin-top:12px"><b>Solo para ti · dudas de los estudiantes:</b><ul class="ul">${li(r.dudas)}</ul></div>`:''}</div></div>`;
}
function vPub(c,k){
  return`<div class="panel" style="margin-top:16px"><h3 style="margin-bottom:8px">4. Compartir con los estudiantes</h3>
  ${k.url?`<p style="margin-top:0">Publicada el ${esc(fdt(k.pub))} como Google Doc. <a href="${esc(k.url)}" target="_blank" rel="noopener">Abrir ↗</a> <button class="nm" data-do="cl-copy" data-k="${k.id}" style="color:var(--ok)">Copiar enlace</button></p>`:''}
  ${k.revisado?'':'<div class="warnbox">Revisa la síntesis antes de publicarla: la IA puede equivocarse en valores, ecuaciones o nombres.</div>'}
  <form id="fpub" data-k="${k.id}"><label class="row small" style="gap:8px;cursor:pointer;margin-bottom:8px"><input type="checkbox" name="usco" checked style="width:20px;min-height:20px"> Solo cuentas de la universidad pueden abrirla</label>
  <label class="row small" style="gap:8px;cursor:pointer;margin-bottom:8px"><input type="checkbox" name="fotos" ${(k.adj||[]).some(a=>a.mime==='image/jpeg')?'checked':''} style="width:20px;min-height:20px"> Incluir las fotos del tablero</label>
  ${c.gid?`<label class="row small" style="gap:8px;cursor:pointer;margin-bottom:12px"><input type="checkbox" name="cls" checked style="width:20px;min-height:20px"> Publicar un anuncio en Classroom (${esc(c.gname||'clase vinculada')})</label>`:'<p class="small muted">Vincula el curso con Classroom (pestaña Classroom) para publicar el anuncio automáticamente.</p>'}
  <button class="btn pri" ${k.revisado?'':'disabled'}>${k.url?'Actualizar publicación':'Publicar como Google Doc'}</button></form></div>`;
}
function editResM(k){
  const r=k.res,m=r.mapa;
  const opt=sel=>m.nodos.map(n=>`<option value="${esc(n.id)}" ${n.id===sel?'selected':''}>${esc(n.texto.slice(0,40))}</option>`).join('');
  openM(`<h2>Editar síntesis</h2><form id="fres" data-k="${k.id}">
  <label class="f">Título<input name="titulo" value="${esc(r.titulo)}"></label>
  <label class="f">Resumen<textarea name="resumen" style="min-height:110px">${esc(r.resumen)}</textarea></label>
  <h3 style="margin:14px 0 6px">Conceptos del mapa</h3><div id="enodos">${m.nodos.map(n=>`<div class="row en" data-id="${esc(n.id)}" style="margin-bottom:6px"><input name="nt" value="${esc(n.texto)}" style="flex:1 1 200px"><select name="np" style="flex:0 0 130px">${['central','concepto','detalle'].map(t=>`<option ${t===n.tipo?'selected':''}>${t}</option>`).join('')}</select><button type="button" class="btn sm ghost dan" data-do="en-del">✕</button></div>`).join('')}</div>
  <button type="button" class="btn sm" data-do="en-add">+ Concepto</button>
  <h3 style="margin:14px 0 6px">Relaciones</h3><div id="eenl">${m.enlaces.map(e=>`<div class="row ee" style="margin-bottom:6px"><select name="ed" style="flex:1 1 140px">${opt(e.de)}</select><input name="el" value="${esc(e.etiqueta)}" style="flex:1 1 120px" placeholder="se relaciona con"><select name="ea" style="flex:1 1 140px">${opt(e.a)}</select><button type="button" class="btn sm ghost dan" data-do="ee-del">✕</button></div>`).join('')}</div>
  <button type="button" class="btn sm" data-do="ee-add">+ Relación</button>
  <label class="f" style="margin-top:14px">Secciones (una línea "## Título" y debajo "- punto")<textarea name="secciones" style="min-height:160px">${esc(r.secciones.map(s=>'## '+s.titulo+'\n'+(s.puntos||[]).map(p=>'- '+p).join('\n')).join('\n\n'))}</textarea></label>
  <label class="f">Ecuaciones (expresión | descripción, una por línea)<textarea name="ecuaciones">${esc(r.ecuaciones.map(e=>e.expresion+' | '+e.descripcion).join('\n'))}</textarea></label>
  <label class="f">Términos (término | definición)<textarea name="terminos">${esc(r.terminos.map(e=>e.termino+' | '+e.definicion).join('\n'))}</textarea></label>
  <label class="f">Avisos y tareas (una por línea)<textarea name="anuncios" style="min-height:70px">${esc(r.anuncios.join('\n'))}</textarea></label>
  <label class="f">Preguntas de repaso (una por línea)<textarea name="preguntas" style="min-height:90px">${esc(r.preguntas.join('\n'))}</textarea></label>
  <div class="row end"><button type="button" class="btn" data-do="modal-close">Cancelar</button><button class="btn pri">Guardar cambios</button></div></form>`,true);
}
function leerResForm(f,k){
  const fd=new FormData(f),g=n=>String(fd.get(n)||'').trim(),lines=n=>g(n).split('\n').map(x=>x.trim()).filter(Boolean);
  const nodos=[...f.querySelectorAll('.en')].map(r=>({id:r.dataset.id,texto:r.querySelector('[name=nt]').value.trim(),tipo:r.querySelector('[name=np]').value})).filter(n=>n.texto);
  const ids=new Set(nodos.map(n=>n.id));
  const enlaces=[...f.querySelectorAll('.ee')].map(r=>({de:r.querySelector('[name=ed]').value,a:r.querySelector('[name=ea]').value,etiqueta:r.querySelector('[name=el]').value.trim()})).filter(e=>ids.has(e.de)&&ids.has(e.a)&&e.de!==e.a);
  const secs=[];for(const l of g('secciones').split('\n')){const t=l.trim();if(!t)continue;if(t.startsWith('#'))secs.push({titulo:t.replace(/^#+\s*/,''),puntos:[]});else{if(!secs.length)secs.push({titulo:'Desarrollo',puntos:[]});secs[secs.length-1].puntos.push(t.replace(/^[-•*]\s*/,''))}}
  const pares=(n,a,b)=>lines(n).map(l=>{const i=l.indexOf('|');return i<0?{[a]:l,[b]:''}:{[a]:l.slice(0,i).trim(),[b]:l.slice(i+1).trim()}});
  k.res={...k.res,titulo:g('titulo'),resumen:g('resumen'),mapa:{nodos,enlaces},secciones:secs,ecuaciones:pares('ecuaciones','expresion','descripcion'),terminos:pares('terminos','termino','definicion'),anuncios:lines('anuncios'),preguntas:lines('preguntas')};
}
async function publicar(c,k,f){
  const fd=new FormData(f);const p=P();
  openM(`<h2>Publicando…</h2><p class="muted">Creando el Google Doc${fd.get('cls')?' y el anuncio en Classroom':''}.</p><div class="cl-bar"><i></i></div>`);
  try{
    const png=await mapaPNG(k.res.mapa).catch(()=>null);
    const j=await srv('publicar',{resumen:k.res,png,docId:k.docId||'',curso:cursoNombre(c),grupo:c.grupo||'',fecha:k.fecha,docente:p.nombre||'',facultad:p.facultad||'',programa:p.programa||'',soloUsco:!!fd.get('usco'),fotos:fd.get('fotos')?(k.adj||[]).filter(a=>a.mime==='image/jpeg'&&a.usar!==false).map(a=>a.fileId):[],classroom:fd.get('cls')&&c.gid?{curso:c.gid,texto:`Síntesis de la clase del ${fdate(k.fecha)}: ${k.res.titulo}`}:null},true);
    k.docId=j.docId;k.url=j.url;k.pub=new Date().toISOString();k.estado='publicada';mark();closeM();render();
    toast(j.anuncio&&String(j.anuncio).startsWith('error')?'Publicada, pero no se pudo crear el anuncio en Classroom':'Síntesis publicada'+(j.anuncio?' y anunciada en Classroom':''));
  }catch(e){closeM();toast('No se pudo publicar: '+e.message)}
}
async function claseAcciones(d,b,c,cd){
  const k=b.dataset.k?claseDe(c.id,b.dataset.k):(V.clase?claseDe(c.id,V.clase):null);
  switch(d){
    case'cl-open':V.clase=b.dataset.k;render();scrollTo(0,0);pintarThumbs();return true;
    case'cl-back':V.clase=null;render();return true;
    case'rec-start':await recStart(c.id,k.id);return true;
    case'rec-pause':recPause();return true;
    case'rec-resume':recResume();return true;
    case'rec-stop':if(await ask('¿Terminar la grabación de esta clase? Podrás continuarla después si lo necesitas.','Terminar',false))recStop();return true;
    case'cl-retry':(k.segs||[]).forEach(s=>{if(s.est==='error'){s.est=s.fileId?'subido':'cola';s.intentos=0;delete s.err}});mark();pump();render();return true;
    case'adj-tog':{const a=k.adj[+b.dataset.i];a.usar=a.usar===false;mark();render();pintarThumbs();return true}
    case'cl-gen':if(k.res&&!(await ask('¿Generar de nuevo? Se reemplazará la síntesis actual y tus correcciones.','Generar de nuevo')))return true;await generarResumen(c.id,k.id);return true;
    case'cl-editres':editResM(k);return true;
    case'cl-ok':k.revisado=true;mark();render();return true;
    case'map-fit':{const m=document.querySelector('.mapbox');if(m){m.classList.toggle('fit');b.textContent=m.classList.contains('fit')?'Tamaño real':'Ajustar al ancho'}return true}
    case'cl-png':{const d64=await mapaPNG(k.res.mapa);if(d64){const bin=atob(d64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);dl(`Mapa ${cursoNombre(c)} ${k.fecha}.png`,new Blob([u],{type:'image/png'}))}return true}
    case'cl-copy':copy(k.url,'Enlace copiado: pégalo en Classroom o en un correo');return true;
    case'cl-trans':{openM('<h2>Transcripción</h2><p class="muted">Cargando…</p>',true);try{const ids=(k.segs||[]).filter(s=>s.textoId).sort((a,b)=>a.n-b.n).map(s=>s.textoId);const j=await srv('textos',{ids});const txt=j.textos.join('\n\n');openM(`<h2>Transcripción</h2><p class="small muted">Generada con IA; puede tener errores.</p><div style="white-space:pre-wrap;max-height:60vh;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:12px">${esc(txt)}</div><div class="row end" style="margin-top:12px"><button class="btn" data-do="cl-copytxt">Copiar</button><button class="btn pri" data-do="modal-close">Cerrar</button></div>`,true);CL.txt=txt}catch(e){closeM();toast(e.message)}return true}
    case'cl-copytxt':copy(CL.txt||'','Transcripción copiada');return true;
    case'cl-del':{if(!(await ask('¿Eliminar esta clase? Se borran su audio, transcripción y fotos de tu Drive. Si ya la publicaste, el Google Doc se conserva.','Eliminar')))return true;
      const ids=[...(k.segs||[]).flatMap(s=>[s.fileId,s.textoId]),...(k.adj||[]).map(a=>a.fileId)].filter(Boolean);
      if(ids.length&&srvOk())srv('borrar_clase',{ids},true).catch(()=>{});
      for(const it of await qAll().catch(()=>[]))if(it.kid===k.id)await qDel(it.id);
      cd.clases=cd.clases.filter(x=>x!==k);V.clase=null;mark();render();return true}
    case'en-add':{const w=$('#enodos');const id='n'+Date.now().toString(36);w.insertAdjacentHTML('beforeend',`<div class="row en" data-id="${id}" style="margin-bottom:6px"><input name="nt" placeholder="Nuevo concepto" style="flex:1 1 200px"><select name="np" style="flex:0 0 130px"><option>concepto</option><option>detalle</option><option>central</option></select><button type="button" class="btn sm ghost dan" data-do="en-del">✕</button></div>`);w.lastElementChild.querySelector('input').focus();return true}
    case'en-del':b.closest('.en').remove();return true;
    case'ee-add':{const nodos=[...document.querySelectorAll('#enodos .en')].map(r=>({id:r.dataset.id,t:r.querySelector('[name=nt]').value||'(nuevo)'}));const o=nodos.map(n=>`<option value="${esc(n.id)}">${esc(n.t.slice(0,40))}</option>`).join('');$('#eenl').insertAdjacentHTML('beforeend',`<div class="row ee" style="margin-bottom:6px"><select name="ed" style="flex:1 1 140px">${o}</select><input name="el" placeholder="se relaciona con" style="flex:1 1 120px"><select name="ea" style="flex:1 1 140px">${o}</select><button type="button" class="btn sm ghost dan" data-do="ee-del">✕</button></div>`);return true}
    case'ee-del':b.closest('.ee').remove();return true;
  }
  return false;
}
async function cargarGasto(){if(!srvOk())return;try{const j=await srv('gasto');IA={gasto:j.gastoMes,tope:j.tope,ia:j.ia};if(V.tab==='clases')rerenderClase()}catch(e){}}

/* ---------- exportar / respaldo ---------- */
const safeSheet=s=>s.replace(/[\[\]:*?\/\\]/g,' ').slice(0,31);
function tablasCurso(c){
  const cd=S.cd[c.id],W=pesos(c,cd),ins=insSorted(cd);const acts=[...cd.acts].sort((x,y)=>c.cortes.findIndex(k=>k.id===x.corte)-c.cortes.findIndex(k=>k.id===y.corte)||(x.fecha||'').localeCompare(y.fecha||''));
  const N=[['Código','Nombre','Correo',...acts.map(a=>`${a.nombre} (${(W[a.id]||0).toFixed(1)}%)`),...c.cortes.map(k=>`${k.nombre} (${k.peso}%)`),'Acumulado','Nota actual','Necesita','Fallas','% fallas']];
  for(const e of ins){const s=S.est[e],r=resumen(c,cd,e,W);const rd=v=>v==null?'':Math.round(v*100)/100;
    N.push([s.codigo||'',s.nombre,s.correo||'',...acts.map(a=>rd(num(cd.notas[a.id]?.[e]))),...c.cortes.map(k=>rd(r.ks[k.id])),rd(r.acum),rd(r.actual),r.nec==null?'':r.nec>5?'No alcanza':rd(Math.max(0,r.nec)),r.fallas,Math.round(r.fPct)])}
  const ses=[...cd.ses].sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const A=[['Código','Nombre',...ses.map(s=>s.fecha+(s.tema?' '+s.tema:'')),'Fallas']];
  for(const e of ins){const s=S.est[e];A.push([s.codigo||'',s.nombre,...ses.map(x=>cd.asis[x.id]?.[e]||''),ses.filter(x=>cd.asis[x.id]?.[e]==='A').length])}
  const M=membrete(c);return{N:[...M,[],...N],A:[...M,[],...A],enc:M.length};
}
function sheetsCurso(wb,c,prefix){
  const t=tablasCurso(c);
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(t.N),safeSheet((prefix||'')+'Notas'));
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(t.A),safeSheet((prefix||'')+'Asistencia'));
  return t.N;
}
function exportCurso(){
  const c=C(V.cid);if(!window.XLSX){toast('No se cargó la librería de Excel');return}
  const wb=XLSX.utils.book_new();const N=sheetsCurso(wb,c);
  const cd=S.cd[c.id];XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([...membrete(c),[],['Actividad','Tipo','Corte','Peso en corte','% del final','Entrega','Enlace'],...cd.acts.map(a=>[a.nombre,a.tipo,c.cortes.find(k=>k.id===a.corte)?.nombre||'',a.peso,Math.round((pesos(c,cd)[a.id]||0)*10)/10,a.fecha,a.url])]),'Actividades');
  const out=XLSX.write(wb,{bookType:'xlsx',type:'array'});
  dl(`${(c.corto||c.nombre).replace(/[^\wáéíóúñÁÉÍÓÚÑ -]/g,'')} G${c.grupo||''} ${S.cfg.semestre}.xlsx`.replace(/\s+/g,' '),new Blob([out]),N.map(r=>r.join('\t')).join('\n'));
}
function exportTodo(){
  if(!window.XLSX){toast('No se cargó la librería de Excel');return}
  const wb=XLSX.utils.book_new();S.cursos.forEach((c,i)=>sheetsCurso(wb,c,(c.corto||c.nombre).slice(0,14)+' G'+(c.grupo||i+1)+' '));
  if(!wb.SheetNames.length){toast('No hay cursos');return}
  dl(`Libro de clase ${S.cfg.semestre}.xlsx`,new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})]));
}
function respaldoM(){
  openM(`<h2>Datos y respaldo</h2>
  <div class="panel" style="margin-bottom:16px"><div class="row"><h3>Perfil del docente</h3><span class="sp"></span><button class="btn sm" data-do="perfil">Editar</button></div><p class="small" style="margin:6px 0 0">${esc(P().nombre||'Sin configurar')}<br><span class="muted">${esc([P().facultad,P().programa].filter(Boolean).join(' · '))}</span></p></div>
  <div class="panel" style="margin-bottom:16px"><h3 style="margin-bottom:6px">Hoja de Google Sheets</h3>
  <p class="small" style="margin:0 0 10px">${srvOk()?`Conectada${SY.hoja?' a <b>'+esc(SY.hoja)+'</b>':''}. Cada cambio se guarda en este dispositivo y en tu hoja, que además muestra pestañas legibles de notas, asistencia y estudiantes.${SY.last?' Última sincronización: '+fdt(SY.last)+'.':''}`:`Crea una hoja de cálculo con el script del Libro de clase (ver la <a href="https://github.com/jaimebustos1982/librodeclase#conectar-con-google-sheets" target="_blank" rel="noopener">guía</a>) y pega aquí la URL de la aplicación web y tu clave docente.`}</p>
  <form id="fsrv"><label class="f">URL de la aplicación web (termina en /exec)<input name="url" type="url" value="${esc(SRV.url)}" placeholder="https://script.google.com/macros/s/…/exec"></label><label class="f">Clave docente<input name="clave" type="password" autocomplete="current-password" value="${esc(SRV.clave)}"></label>
  <div class="row"><button class="btn sm pri">${srvOk()?'Guardar y probar':'Conectar'}</button>${srvOk()?`<button type="button" class="btn sm" data-do="g-sync">Sincronizar ahora</button>${SY.url?`<a class="btn sm ghost" href="${esc(SY.url)}" target="_blank" rel="noopener">Abrir la hoja ↗</a>`:''}<button type="button" class="btn sm ghost dan" data-do="g-disc">Desconectar</button>`:''}</div></form>
  <p class="note" style="margin-bottom:0">La clave se guarda solo en este dispositivo; no está en el código de la app.</p></div>
  <div class="panel" style="margin-bottom:16px"><h3 style="margin-bottom:6px">Instalar la app</h3>${matchMedia('(display-mode: standalone)').matches?'<p class="small" style="margin:0">Ya la estás usando como app instalada.</p>':`<p class="small" style="margin:0 0 10px">En Chrome o Edge (computador o Android): botón de abajo o menú ⋮ → Instalar. En iPhone/iPad (Safari): Compartir → Agregar a inicio.</p>${installEv?'<button class="btn sm pri" data-do="install">Instalar ahora</button>':''}`}</div>
  <form id="fg" class="row" style="margin-bottom:16px"><label class="f" style="margin:0;flex:1 1 200px">Semestre actual<input name="sem" value="${esc(S.cfg.semestre)}"></label><button class="btn" style="align-self:flex-end">Guardar</button></form>
  <div class="lst"><div><span style="flex:1 1 240px"><b>Exportar todo a Excel</b><br><span class="small muted">Una hoja de notas y una de asistencia por curso</span></span><button class="btn" data-do="export-todo">Descargar .xlsx</button></div>
  <div><span style="flex:1 1 240px"><b>Respaldo completo</b><br><span class="small muted">Archivo .json para restaurar todo (recomendado cada semana)</span></span><button class="btn" data-do="json-down">Descargar respaldo</button></div>
  <div><span style="flex:1 1 240px"><b>Restaurar respaldo</b><br><span class="small muted">Reemplaza todos los datos actuales</span></span><label class="btn" style="cursor:pointer">Elegir archivo<input type="file" id="jfile" accept=".json" hidden></label></div>
  ${S.cursos.length?'':`<div><span style="flex:1 1 240px"><b>Datos de ejemplo</b><br><span class="small muted">Tres cursos ficticios para probar la app</span></span><button class="btn" data-do="demo">Cargar ejemplo</button></div>`}
  <div><span style="flex:1 1 240px"><b>Borrar todo</b><br><span class="small muted">Elimina cursos, estudiantes, notas y asistencia</span></span><button class="btn dan" data-do="borrar-todo">Borrar todo</button></div></div>
  <div class="row end" style="margin-top:14px"><button class="btn" data-do="modal-close">Cerrar</button></div>`);
}
function replaceAll(d){const pf=S.perfil;applyState(d);if(!S.perfil)S.perfil=pf;mark()}
function demo(){
  const nombres=['Andrade Rojas Laura','Bermeo Silva Juan Pablo','Cabrera Ortiz Valentina','Calderón Perdomo Santiago','Cerquera Díaz Mariana','Charry Losada Daniela','Cuéllar Polanía Andrés','Díaz Trujillo Camila','Escobar Vargas Felipe','Falla Medina Isabela','Gómez Cuenca Sebastián','Guzmán Salas Natalia','Herrera Quintero Mateo','Lozano Artunduaga Sara','Manrique Ospina Tomás','Medina Rivera Paula','Molina Cortés Nicolás','Ortiz Ramírez Juliana','Perdomo Vanegas David','Polanía Suárez Sofía','Quintero Rojas Alejandro','Ramírez Cabrera Luisa','Rojas Bonilla Esteban','Salazar Murcia Gabriela','Sánchez Tovar Miguel','Silva Peña Valeria','Trujillo Castro Samuel','Vargas Hoyos Antonia','Vásquez León Julián','Zambrano Ruiz María José'];
  const est={};nombres.forEach((n,i)=>{const cod='2023'+String(1100100+i*37);est['e'+i]={id:'e'+i,nombre:n,codigo:cod,correo:'u'+cod+'@ejemplo.edu.co'}});
  const mk=(nombre,corto,grupo,color,idx,acts)=>{const id=nid(),ks=[{id:nid(),nombre:'Primer corte',peso:30},{id:nid(),nombre:'Segundo corte',peso:30},{id:nid(),nombre:'Tercer corte',peso:40}];
    const c={id,nombre,corto,grupo,color,codigo:'',horario:'',classroom:'',min:3,sesProg:32,umbral:20,cortes:ks};const cd=blankCd();cd.ins=idx.map(i=>'e'+i);
    const ability={};cd.ins.forEach((e,i)=>ability[e]=2.4+((i*7)%10)/4.2);
    acts.forEach(([n,t,k,p,day],j)=>{const a={id:nid(),nombre:n,tipo:t,corte:ks[k].id,peso:p,fecha:'2026-'+day,url:'',desc:''};cd.acts.push(a);if(k<2){cd.notas[a.id]={};cd.ins.forEach((e,i)=>{if((i+j)%13===5)return;let v=ability[e]+(((i*3+j*5)%7)-3)/5;cd.notas[a.id][e]=Math.round(Math.max(0,Math.min(5,v))*10)/10})}});
    for(let w=0;w<16;w++){const d=new Date(2026,7,3+w*3.5);const s={id:nid(),fecha:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),tema:''};cd.ses.push(s);cd.asis[s.id]={};cd.ins.forEach((e,i)=>{const r=(i*11+w*7)%23;cd.asis[s.id][e]=(i%9===4&&r<9)||r===0?'A':r===1?'T':r===2?'E':'P'})}
    return[c,cd]};
  const A=mk('Almacenamiento de Productos Biológicos','Almacenamiento','1',COLORS[0],[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17],[['Taller 1: actividad de agua','Taller',0,1,'08-14'],['Laboratorio 1: isotermas','Laboratorio',0,1,'08-21'],['Parcial 1','Parcial',0,2,'08-28'],['Taller 2: respiración','Taller',1,1,'09-25'],['Laboratorio 2: silos','Laboratorio',1,1,'10-02'],['Parcial 2','Parcial',1,2,'10-09'],['Proyecto final','Proyecto',2,2,'11-27'],['Parcial final','Parcial',2,2,'12-04']]);
  const B=mk('Balance de Materia y Energía','BME','2',COLORS[1],[10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25],[['Taller 1: diagramas de bloques','Taller',0,1,'08-12'],['Quiz 1','Quiz',0,1,'08-19'],['Parcial 1','Parcial',0,2,'08-26'],['Taller 2: balances con reacción','Taller',1,1,'09-23'],['Parcial 2','Parcial',1,2,'10-07'],['Proyecto: balance de planta','Proyecto',2,1,'11-25'],['Parcial final','Parcial',2,2,'12-02']]);
  const D=mk('Operaciones Unitarias','OU','3',COLORS[3],[20,21,22,23,24,25,26,27,28,29,0,1],[['Laboratorio 1: secado','Laboratorio',0,1,'08-15'],['Parcial 1','Parcial',0,2,'08-29'],['Laboratorio 2: tostión','Laboratorio',1,1,'09-26'],['Parcial 2','Parcial',1,2,'10-10'],['Parcial final','Parcial',2,1,'12-05']]);
  replaceAll({cfg:{semestre:'2026-2'},cursos:[A[0],B[0],D[0]],est,cd:{[A[0].id]:A[1],[B[0].id]:B[1],[D[0].id]:D[1]}});
  closeM();V.view='inicio';render();toast('Datos de ejemplo cargados (ficticios). Bórralos en "Datos y respaldo" cuando quieras empezar.');
}

/* ---------- eventos ---------- */
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-do]');if(!b)return;const d=b.dataset.do;const c=V.cid?C(V.cid):null,cd=c?S.cd[c.id]:null;
  if(c&&CLASE_ACC.has(d)){try{await claseAcciones(d,b,c,cd)}catch(e){toast(e.message)}return}
  switch(d){
  case'go-inicio':V.view='inicio';render();scrollTo(0,0);break;
  case'go-est':V.view='est';render();scrollTo(0,0);break;
  case'go-curso':V.view='curso';V.cid=b.dataset.id;V.clase=null;if(b.dataset.t)V.tab=b.dataset.t;closeM();render();scrollTo(0,0);break;
  case'tab':V.tab=b.dataset.t;if(V.tab!=='clases'&&!REC.on)V.clase=null;render();if(V.tab==='clases')cargarGasto();break;
  case'modal-close':closeM();render();break;
  case'nuevo-curso':cursoM();break;
  case'respaldo':respaldoM();break;
  case'install':if(installEv){installEv.prompt();installEv=null;closeM()}break;
  case'perfil':perfilM(false);break;
  case'g-sync':if(!srvOk()){respaldoM();break}try{await pull();if(SY.dirty)await push(true);toast('Sincronizado con tu hoja')}catch(e){toast(e.message)}if($('#modal').hidden)render();else respaldoM();break;
  case'g-disc':if(!(await ask('¿Desconectar la hoja de Google en este dispositivo? Tus datos siguen aquí y en la hoja.','Desconectar',false)))break;SRV.clave='';saveSRV();SY={rev:'',dirty:SY.dirty,last:null,hoja:'',url:''};saveSY();syncUI();respaldoM();render();break;
  case'cl-pick':clPick();break;
  case'cl-link':{c.gid=b.dataset.g;c.gname=CL.courses.find(x=>x.id===c.gid)?.name||'';const u=CL.courses.find(x=>x.id===c.gid)?.alternateLink;if(u)c.classroom=u;mark();closeM();render();toast('Curso vinculado con Classroom');break}
  case'cl-unlink':c.gid='';c.gname='';mark();render();break;
  case'cl-roster':clRoster();break;
  case'cl-roster-ok':clRosterApply();break;
  case'cl-work':clWork();break;
  case'cl-work-ok':clWorkApply();break;
  case'demo':if(S.cursos.length&&!(await ask('Esto reemplaza tus datos actuales por datos de ejemplo. ¿Continuar?','Reemplazar')))break;demo();break;
  case'corte-add':{const w=document.getElementById('cortes');w.insertAdjacentHTML('beforeend',corteRow({id:nid(),nombre:'Nuevo corte',peso:0}));csum();break}
  case'corte-del':{const r=b.closest('.cr');const k=r.dataset.id;const f=b.closest('form');const cc=f.dataset.c?C(f.dataset.c):null;if(cc&&S.cd[cc.id].acts.some(a=>a.corte===k)){toast('Ese corte tiene actividades: muévelas a otro corte primero');break}r.remove();csum();break}
  case'act-new':actM(c.id,null);break;
  case'act-edit':actM(c.id,b.dataset.id);break;
  case'act-del':{const a=cd.acts.find(x=>x.id===b.dataset.id);const n=Object.keys(cd.notas[a.id]||{}).length;if(!(await ask(`¿Eliminar "${esc(a.nombre)}"${n?` y sus ${n} notas`:''}?`,'Eliminar')))break;cd.acts=cd.acts.filter(x=>x.id!==a.id);delete cd.notas[a.id];mark('c_'+c.id);closeM();render();break}
  case'ses-new':{const f=$('#sf').value||today();const s={id:nid(),fecha:f,tema:$('#st').value.trim()};cd.ses.push(s);cd.asis[s.id]={};mark('c_'+c.id);render();listaM(c.id,s.id);break}
  case'ses-lista':listaM(c.id,b.dataset.id);break;
  case'ses-del':{if(!(await ask('¿Eliminar esta sesión y su registro de asistencia?','Eliminar')))break;cd.ses=cd.ses.filter(x=>x.id!==b.dataset.id);delete cd.asis[b.dataset.id];mark('c_'+c.id);closeM();render();break}
  case'as-cell':{const o=['','P','A','T','E'];const m=cd.asis[b.dataset.s]=cd.asis[b.dataset.s]||{};const v=o[(o.indexOf(m[b.dataset.e]||'')+1)%o.length];if(v)m[b.dataset.e]=v;else delete m[b.dataset.e];mark('c_'+c.id);render();break}
  case'lista-set':{const m=cd.asis[b.dataset.s]=cd.asis[b.dataset.s]||{};const v=b.dataset.v;if(m[b.dataset.e]===v)delete m[b.dataset.e];else m[b.dataset.e]=v;b.parentElement.querySelectorAll('.as').forEach(x=>{const on=m[b.dataset.e]===x.dataset.v;x.className='as '+(on?x.dataset.v:'');x.setAttribute('aria-pressed',on)});const n={P:0,A:0,T:0,E:0};cd.ins.forEach(e=>{if(m[e])n[m[e]]++});$('#lcnt').textContent=`P ${n.P} · A ${n.A} · T ${n.T} · E ${n.E}`;mark('c_'+c.id);break}
  case'lista-todos':{const m=cd.asis[b.dataset.s]=cd.asis[b.dataset.s]||{};cd.ins.forEach(e=>{if(!m[e])m[e]='P'});mark('c_'+c.id);listaM(c.id,b.dataset.s);break}
  case'est-import':importM();break;
  case'import-ok':doImport();break;
  case'est-add':addEstM();break;
  case'est-pick':{if(!cd.ins.includes(b.dataset.e)){cd.ins.push(b.dataset.e);mark('c_'+c.id)}closeM();render();toast('Agregado');break}
  case'est-copy':{const m=insSorted(cd).map(e=>S.est[e].correo).filter(Boolean);if(!m.length){toast('No hay correos registrados');break}copy(m.join(', '),m.length+' correos copiados');break}
  case'est-quitar':{const e=b.dataset.e;if(!(await ask(`¿Retirar a ${esc(S.est[e].nombre)} de este curso? Sus notas y asistencia en el curso se borran; la ficha se conserva.`,'Retirar')))break;cd.ins=cd.ins.filter(x=>x!==e);for(const a in cd.notas)delete cd.notas[a][e];for(const s in cd.asis)delete cd.asis[s][e];mark('c_'+c.id);render();break}
  case'ficha':fichaM(b.dataset.e);break;
  case'est-borrar':{const e=b.dataset.e;const cs=cursosDe(e);if(!(await ask(`¿Eliminar la ficha de ${esc(S.est[e].nombre)}${cs.length?` y retirarlo de ${cs.length} curso(s)`:''}?`,'Eliminar')))break;for(const x of cs){const xd=S.cd[x.id];xd.ins=xd.ins.filter(i=>i!==e);for(const a in xd.notas)delete xd.notas[a][e];for(const s in xd.asis)delete xd.asis[s][e];mark('c_'+x.id)}delete S.est[e];mark('est');closeM();render();break}
  case'cls-import':clsM();break;
  case'cls-ok':applyCls();break;
  case'export-curso':exportCurso();break;
  case'export-todo':exportTodo();break;
  case'json-down':dl(`libro-de-clase-respaldo-${today()}.json`,JSON.stringify(S),JSON.stringify(S));break;
  case'curso-arch':c.arch=!c.arch;mark('meta');render();toast(c.arch?'Curso archivado':'Curso reactivado');break;
  case'curso-del':{if(!(await ask(`¿Eliminar "${esc(c.nombre)}" con todas sus notas y asistencia? No se puede deshacer (descarga antes un respaldo si lo necesitas).`,'Eliminar curso')))break;S.cursos=S.cursos.filter(x=>x.id!==c.id);delete S.cd[c.id];mark();V.view='inicio';render();break}
  case'borrar-todo':{if(!(await ask('¿Borrar todos los cursos, estudiantes, notas y asistencia? No se puede deshacer.','Borrar todo')))break;replaceAll({});closeM();V.view='inicio';render();break}
  }
});
document.addEventListener('submit',ev=>{
  const f=ev.target;ev.preventDefault();
  if(f.id==='fn'){const c={id:nid(),cortes:[]};readCurso(f,c);S.cursos.push(c);S.cd[c.id]=blankCd();mark('meta','c_'+c.id);closeM();V.view='curso';V.cid=c.id;V.tab='inscritos';render();toast('Curso creado. Ahora importa la lista de estudiantes.')}
  else if(f.id==='fc'){const c=C(f.dataset.c);readCurso(f,c);mark('meta');render();toast('Cambios guardados')}
  else if(f.id==='fa'){const c=C(f.dataset.c),cd=S.cd[c.id],fd=new FormData(f);const o={nombre:String(fd.get('nombre')).trim(),tipo:fd.get('tipo'),corte:fd.get('corte'),peso:num(fd.get('peso'))??1,fecha:fd.get('fecha')||'',url:String(fd.get('url')||'').trim(),desc:String(fd.get('desc')||'').trim()};
    if(f.dataset.a)Object.assign(cd.acts.find(x=>x.id===f.dataset.a),o);else cd.acts.push({id:nid(),...o});mark('c_'+c.id);closeM();render()}
  else if(f.id==='fe'){const s=S.est[f.dataset.e],fd=new FormData(f);s.nombre=String(fd.get('nombre')).trim()||s.nombre;s.codigo=String(fd.get('codigo')).trim();s.correo=String(fd.get('correo')).trim().toLowerCase();s.obs=String(fd.get('obs')||'');mark('est');closeM();render();toast('Ficha guardada')}
  else if(f.id==='fne'){const fd=new FormData(f);const p={nombre:String(fd.get('nombre')).trim(),codigo:String(fd.get('codigo')).trim(),correo:String(fd.get('correo')).trim().toLowerCase()};let m=findEst(p);if(!m){m={id:nid(),...p};S.est[m.id]=m}const cd=S.cd[V.cid];if(!cd.ins.includes(m.id))cd.ins.push(m.id);mark('est','c_'+V.cid);closeM();render();toast('Estudiante agregado')}
  else if(f.id==='fsrv'){const fd=new FormData(f);SRV.url=String(fd.get('url')||'').trim();SRV.clave=String(fd.get('clave')||'');saveSRV();syncUI();
    if(!srvOk()){toast('Escribe la URL y la clave');return}
    (async()=>{try{await pull();toast('Conectado a la hoja '+(SY.hoja||''));G.err=null}catch(e){toast(e.message)}respaldoM();render()})()}
  else if(f.id==='fp'){const fd=new FormData(f);S.perfil={nombre:String(fd.get('nombre')).trim(),facultad:String(fd.get('facultad')).trim(),programa:String(fd.get('programa')).trim(),correo:String(fd.get('correo')||'').trim()};mark();closeM();render();toast('Perfil guardado')}
  else if(f.id==='fkn'){const fd=new FormData(f),cd=S.cd[V.cid];cd.clases=cd.clases||[];const k={id:nid(),fecha:String(fd.get('fecha')||today()),tema:String(fd.get('tema')||'').trim(),estado:'nueva',segs:[],adj:[]};cd.clases.push(k);V.clase=k.id;mark();render();scrollTo(0,0)}
  else if(f.id==='fkt'){const k=claseDe(V.cid,f.dataset.k),fd=new FormData(f);k.fecha=String(fd.get('fecha')||k.fecha);k.tema=String(fd.get('tema')||'').trim();mark();render();toast('Guardado')}
  else if(f.id==='fres'){const k=claseDe(V.cid,f.dataset.k);leerResForm(f,k);k.revisado=false;mark();closeM();render();toast('Cambios guardados. Márcala como revisada cuando esté lista.')}
  else if(f.id==='fpub'){const c=C(V.cid);publicar(c,claseDe(c.id,f.dataset.k),f)}
  else if(f.id==='fg'){S.cfg.semestre=new FormData(f).get('sem').trim()||S.cfg.semestre;mark('meta');closeM();render()}
});
document.addEventListener('input',ev=>{
  const t=ev.target;
  if(t.id==='qe'){V.qe=t.value;const pos=t.selectionStart;render();const n=$('#qe');n.focus();n.setSelectionRange(pos,pos)}
  else if(t.id==='ipaste'){pend=parseEst(splitText(t.value));prevImport()}
  else if(t.matches('.cr [name=kp]'))csum();
  else if(t.id==='qa'){const q=norm(t.value),cd=S.cd[V.cid];const r=q.length<2?[]:Object.values(S.est).filter(s=>!cd.ins.includes(s.id)&&norm(s.nombre+' '+s.codigo+' '+s.correo).includes(q)).slice(0,8);
    $('#qar').innerHTML=r.map(s=>`<div><span style="flex:1"><b>${esc(s.nombre)}</b> <span class="small muted">${esc(s.codigo||'')} · ${cursosDe(s.id).map(c=>esc(c.corto||c.nombre)).join(', ')||'sin cursos'}</span></span><button class="btn sm" data-do="est-pick" data-e="${s.id}">Agregar</button></div>`).join('')||(q.length>=2?'<p class="small muted">Sin coincidencias</p>':'')}
});
document.addEventListener('change',async ev=>{
  const t=ev.target;
  if(t.classList.contains('gi')){const c=C(V.cid),cd=S.cd[c.id];const raw=t.value.trim();let v=num(raw);
    if(raw!==''&&(v==null||v<0||v>5)){t.classList.add('bad');toast('Nota fuera de rango (0 a 5)');return}
    const m=cd.notas[t.dataset.a]=cd.notas[t.dataset.a]||{};const wasEval=evaluada(cd,{id:t.dataset.a});
    if(v==null)delete m[t.dataset.e];else m[t.dataset.e]=Math.round(v*100)/100;
    t.value=v==null?'':f1(v);t.className='gi '+gcls(v,c);mark('c_'+c.id);
    if(wasEval!==evaluada(cd,{id:t.dataset.a})){const ae=document.activeElement;const key=ae&&ae.classList.contains('gi')?[ae.dataset.a,ae.dataset.e]:null;render();if(key){const n=document.querySelector(`.gi[data-a="${key[0]}"][data-e="${key[1]}"]`);n&&n.focus()}}
    else{updRow(c,cd,t.dataset.e);const vs=cd.ins.map(e=>num(m[e])).filter(x=>x!=null);const fa=document.querySelector(`[data-fa="${t.dataset.a}"]`);if(fa)fa.textContent=f1(mean(vs))}}
  else if(t.id==='kfile'&&t.files.length){const fs=[...t.files];t.value='';await adjuntar(V.cid,t.dataset.k,fs)}
  else if(t.id==='ifile'&&t.files[0]){try{pend=parseEst(await readFile(t.files[0]));prevImport()}catch(e){toast(e.message)}}
  else if(t.id==='cfile'&&t.files[0]){try{cls=analizaCls(await readFile(t.files[0]));prevCls()}catch(e){toast(e.message)}}
  else if(t.id==='jfile'&&t.files[0]){try{const d=JSON.parse(await t.files[0].text());if(!Array.isArray(d.cursos))throw new Error('El archivo no es un respaldo de esta app');if(!(await ask(`Restaurar ${d.cursos.length} cursos y ${Object.keys(d.est||{}).length} estudiantes, reemplazando los datos actuales?`,'Restaurar')))return;replaceAll(d);closeM();V.view='inicio';render();toast('Respaldo restaurado')}catch(e){toast(e.message)}}
  else if(t.name==='color'){t.closest('.row').querySelectorAll('.dot').forEach(d=>d.style.outline='none');t.nextElementSibling.style.outline='3px solid var(--ink)'}
});
document.addEventListener('keydown',ev=>{
  const t=ev.target;
  if(t.classList&&t.classList.contains('gi')&&['Enter','ArrowDown','ArrowUp'].includes(ev.key)){ev.preventDefault();const tr=t.closest('tr');const sib=ev.key==='ArrowUp'?tr.previousElementSibling:tr.nextElementSibling;t.dispatchEvent(new Event('change',{bubbles:true}));const n=sib&&sib.querySelector(`.gi[data-a="${t.dataset.a}"]`);const tgt=n||document.querySelector(`.gi[data-a="${t.dataset.a}"][data-e="${sib?.dataset.e}"]`);if(tgt){tgt.focus();tgt.select()}}
  if(ev.key==='Escape'&&!$('#dlg').hidden){$('#dn')?.click()}else if(ev.key==='Escape'&&!$('#modal').hidden){closeM();render()}
});
$('#modal').addEventListener('click',ev=>{if(ev.target.id==='modal'&&!(document.getElementById('fp')&&!P().nombre)){closeM();render()}});

/* ---------- arranque ---------- */
let installEv=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;const b=$('#inst');if(b)b.hidden=false});
window.addEventListener('appinstalled',()=>{installEv=null;const b=$('#inst');if(b)b.hidden=true;toast('App instalada')});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&srvOk()&&!G.busy)pull().catch(()=>{})});
window.addEventListener('online',()=>{if(srvOk())pull().catch(()=>{})});
function boot(){
  try{const d=JSON.parse(localStorage.getItem(LK)||'null');if(d&&Array.isArray(d.cursos))applyState(d)}catch(e){}
  mode='ok';render();syncUI();
  if(srvOk()){pull().catch(()=>{}).finally(()=>{pump();cargarGasto()})}
  if(!P().nombre)perfilM(true);
  if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
  window.addEventListener('load',()=>syncUI());
}
boot();
}

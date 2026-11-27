/**
 * Libro de clase — servicio de Google Apps Script (versión 1)
 *
 * Guarda los datos de la app en ESTA hoja de cálculo y lee Google Classroom con
 * tu cuenta. La app solo entra con la clave docente; cámbiala antes de implementar.
 * Instrucciones completas: README del repositorio (sección "Conectar con Google Sheets").
 */
const CLAVE_DOCENTE = 'cambia-esta-clave';   // ← escribe aquí tu clave (la misma que pondrás en la app)
const VERSION = 1;
const HOJA_ESTADO = '_estado';                // hoja oculta con el respaldo completo (no la edites)
const TROZO = 45000;                          // caracteres por celda (límite de Sheets: 50 000)

function doGet(e) { return responder_(manejar_((e && e.parameter) || {})); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return responder_({ ok: false, error: 'Solicitud inválida' }); }
  return responder_(manejar_(p));
}
function responder_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function manejar_(p) {
  if (String(p.clave || '') !== CLAVE_DOCENTE || CLAVE_DOCENTE === 'cambia-esta-clave') {
    Utilities.sleep(700);
    return { ok: false, code: 'clave', error: CLAVE_DOCENTE === 'cambia-esta-clave' ? 'Cambia la clave en el script antes de usarlo' : 'Clave incorrecta' };
  }
  try {
    switch (p.accion) {
      case 'ping': { const ss = SpreadsheetApp.getActive(); const m = leerMeta_(); return { ok: true, version: VERSION, rev: m.rev, actualizado: m.fecha, hoja: ss.getName(), url: ss.getUrl() }; }
      case 'leer': return leer_();
      case 'guardar': return guardar_(p);
      case 'cursos': return cursos_();
      case 'estudiantes': return { ok: true, estudiantes: estudiantes_(p.curso) };
      case 'tareas': return tareas_(p.curso);
      default: return { ok: false, error: 'Acción desconocida: ' + p.accion };
    }
  } catch (err) {
    const m = String(err && err.message || err);
    if (/Classroom is not defined/.test(m)) return { ok: false, code: 'classroom', error: 'Falta activar el servicio "Google Classroom API" en el editor de Apps Script (Servicios → +).' };
    return { ok: false, error: m };
  }
}

/* ---------- estado completo (respaldo) ---------- */
function hojaEstado_() {
  const ss = SpreadsheetApp.getActive();
  let h = ss.getSheetByName(HOJA_ESTADO);
  if (!h) { h = ss.insertSheet(HOJA_ESTADO); h.getRange('A1:D1').setValues([['rev', 'actualizado', 'trozos', 'hojas']]); h.hideSheet(); }
  return h;
}
function leerMeta_() {
  const h = hojaEstado_(); const v = h.getRange('A2:D2').getValues()[0];
  let hojas = []; try { hojas = JSON.parse(v[3] || '[]'); } catch (e) {}
  return { rev: String(v[0] || ''), fecha: v[1] ? new Date(v[1]).toISOString() : '', trozos: Number(v[2] || 0), hojas: hojas };
}
function leer_() {
  const m = leerMeta_(); if (!m.trozos) return { ok: true, rev: m.rev, estado: null };
  const vals = hojaEstado_().getRange(3, 1, m.trozos, 1).getValues().map(r => r[0]).join('');
  return { ok: true, rev: m.rev, actualizado: m.fecha, estado: JSON.parse(vals) };
}
function guardar_(p) {
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    const m = leerMeta_();
    if (m.rev && p.baseRev !== m.rev && !p.forzar) return { ok: false, conflict: true, rev: m.rev, actualizado: m.fecha };
    const h = hojaEstado_();
    const txt = JSON.stringify(p.estado || {});
    const trozos = []; for (let i = 0; i < txt.length; i += TROZO) trozos.push([txt.slice(i, i + TROZO)]);
    const max = Math.max(h.getLastRow(), 3);
    h.getRange(3, 1, max - 2, 1).clearContent();
    if (trozos.length) h.getRange(3, 1, trozos.length, 1).setValues(trozos);
    // Hojas legibles para el docente
    const nombres = Array.isArray(p.nombres) ? p.nombres : m.hojas;
    (p.hojas || []).forEach(escribirHoja_);
    const ss = SpreadsheetApp.getActive();
    m.hojas.filter(n => nombres.indexOf(n) < 0).forEach(n => { const s = ss.getSheetByName(n); if (s && ss.getSheets().length > 2) ss.deleteSheet(s); });
    const rev = String(Date.now()), fecha = new Date();
    h.getRange('A2:D2').setValues([[rev, fecha, trozos.length, JSON.stringify(nombres)]]);
    return { ok: true, rev: rev, actualizado: fecha.toISOString() };
  } finally { lock.releaseLock(); }
}
function escribirHoja_(o) {
  const ss = SpreadsheetApp.getActive();
  const nombre = String(o.nombre).slice(0, 90);
  let s = ss.getSheetByName(nombre); if (!s) s = ss.insertSheet(nombre);
  s.clear();
  const filas = o.filas || []; if (!filas.length) return;
  const ancho = Math.max.apply(null, filas.map(f => f.length));
  const datos = filas.map(f => { const r = f.slice(); while (r.length < ancho) r.push(''); return r; });
  s.getRange(1, 1, datos.length, ancho).setValues(datos);
  const enc = Number(o.encabezado || 0);   // filas de membrete (institución, docente, curso)
  if (enc) s.getRange(1, 1, enc, 1).setFontWeight('bold').setFontColor('#6D1B2B');
  const t = enc ? enc + 1 : 0;              // fila de títulos de la tabla (después de una fila vacía)
  if (datos.length > t) {
    s.getRange(t + 1, 1, 1, ancho).setFontWeight('bold').setBackground('#EFE9DC');
    s.setFrozenRows(t + 1); s.setFrozenColumns(Math.min(2, ancho));
  }
  s.autoResizeColumns(1, Math.min(ancho, 40));
}

/* ---------- Google Classroom (solo lectura) ---------- */
function todas_(fn, clave) {
  let out = [], tok;
  do { const r = fn(tok); out = out.concat(r[clave] || []); tok = r.nextPageToken; } while (tok);
  return out;
}
function cursos_() {
  const cs = todas_(t => Classroom.Courses.list({ teacherId: 'me', courseStates: ['ACTIVE'], pageSize: 100, pageToken: t }), 'courses');
  return { ok: true, cursos: cs.map(c => ({ id: c.id, name: c.name, section: c.section || '', room: c.room || '', alternateLink: c.alternateLink })) };
}
function estudiantes_(curso) {
  const st = todas_(t => Classroom.Courses.Students.list(curso, { pageSize: 100, pageToken: t }), 'students');
  return st.map(x => ({ gid: x.userId, nombre: (x.profile && x.profile.name && x.profile.name.fullName) || '', correo: String((x.profile && x.profile.emailAddress) || '').toLowerCase() }));
}
function tareas_(curso) {
  const cw = todas_(t => Classroom.Courses.CourseWork.list(curso, { pageSize: 100, pageToken: t }), 'courseWork');
  const subs = todas_(t => Classroom.Courses.CourseWork.StudentSubmissions.list(curso, '-', { pageSize: 100, pageToken: t }), 'studentSubmissions');
  return {
    ok: true,
    tareas: cw.map(w => ({ id: w.id, title: w.title, maxPoints: w.maxPoints || 0, dueDate: w.dueDate || null, alternateLink: w.alternateLink, creationTime: w.creationTime })),
    entregas: subs.map(s => ({ courseWorkId: s.courseWorkId, userId: s.userId, assignedGrade: s.assignedGrade == null ? null : s.assignedGrade, draftGrade: s.draftGrade == null ? null : s.draftGrade })),
    estudiantes: estudiantes_(curso)
  };
}

/** Ejecuta esta función una vez desde el editor para autorizar los permisos. */
function autorizar() {
  hojaEstado_();
  try { Classroom.Courses.list({ teacherId: 'me', pageSize: 1 }); } catch (e) { Logger.log('Classroom: ' + e.message); }
  Logger.log('Listo. Ahora implementa como aplicación web.');
}

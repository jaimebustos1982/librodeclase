/**
 * Libro de clase — servicio de Google Apps Script (versión 2: incluye resúmenes de clase con IA)
 *
 * Guarda los datos de la app en ESTA hoja de cálculo y lee Google Classroom con
 * tu cuenta. La app solo entra con la clave docente; cámbiala antes de implementar.
 * Instrucciones completas: README del repositorio (sección "Conectar con Google Sheets").
 */
const CLAVE_DOCENTE = 'cambia-esta-clave';   // ← escribe aquí tu clave (la misma que pondrás en la app)
const VERSION = 2;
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
      case 'subir_segmento': return { ok: true, fileId: subirArchivo_(p, 'audio') };
      case 'subir_adjunto': return { ok: true, fileId: subirArchivo_(p, 'adjuntos') };
      case 'transcribir': return transcribir_(p);
      case 'resumir': return resumir_(p);
      case 'textos': return leerTextos_(p);
      case 'publicar': return publicar_(p);
      case 'borrar_clase': return borrarClase_(p);
      case 'gasto': return { ok: true, gastoMes: gastoMes_(), tope: TOPE_MENSUAL_USD, ia: !!PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') };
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
  carpeta_([]);
  try { UrlFetchApp.fetch('https://generativelanguage.googleapis.com/', { muteHttpExceptions: true }); } catch (e) {}
  try { const d = DocumentApp.create('prueba-libro-de-clase'); DriveApp.getFileById(d.getId()).setTrashed(true); } catch (e) {}
  try { Classroom.Courses.list({ teacherId: 'me', pageSize: 1 }); } catch (e) { Logger.log('Classroom: ' + e.message); }
  Logger.log('Listo. Ahora implementa como aplicación web.');
}

/* =====================================================================
 * Resúmenes de clase con IA (Gemini): audio por segmentos, fotos,
 * transcripción, mapa conceptual y publicación para estudiantes.
 * La clave de Gemini va en Propiedades del script: GEMINI_API_KEY
 * ===================================================================== */
const MODELO_GEMINI = 'gemini-3.8-flash';        // cámbialo si Google renombra el modelo
const PRECIO_ENTRADA_USD = 0.75;                 // por millón de tokens (verifica en ai.google.dev/pricing)
const PRECIO_SALIDA_USD = 3.75;
const TOPE_MENSUAL_USD = 10;                     // la app se detiene al llegar a este gasto estimado
const CONSERVAR_AUDIO = false;                   // false: el audio se borra al transcribirlo
const CARPETA_RAIZ = 'Libro de clase';

function carpeta_(ruta) {
  let f = null;
  const it0 = DriveApp.getFoldersByName(CARPETA_RAIZ);
  f = it0.hasNext() ? it0.next() : DriveApp.createFolder(CARPETA_RAIZ);
  ruta.forEach(n => { n = String(n).slice(0, 100); const it = f.getFoldersByName(n); f = it.hasNext() ? it.next() : f.createFolder(n); });
  return f;
}
function mesClave_() { return 'uso_' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM'); }
function gastoMes_() { return Number(PropertiesService.getScriptProperties().getProperty(mesClave_()) || 0); }
function sumarGasto_(u) {
  if (!u) return 0;
  const costo = (Number(u.promptTokenCount || 0) * PRECIO_ENTRADA_USD + (Number(u.candidatesTokenCount || 0) + Number(u.thoughtsTokenCount || 0)) * PRECIO_SALIDA_USD) / 1e6;
  const p = PropertiesService.getScriptProperties(); const k = mesClave_();
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { p.setProperty(k, String(Number(p.getProperty(k) || 0) + costo)); } finally { lock.releaseLock(); }
  return costo;
}
function gemini_(partes, config) {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('Falta la clave GEMINI_API_KEY en Propiedades del script');
  if (gastoMes_() >= TOPE_MENSUAL_USD) throw new Error('Se alcanzó el tope mensual de ' + TOPE_MENSUAL_USD + ' USD. Súbelo en el script si lo necesitas.');
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODELO_GEMINI + ':generateContent';
  const body = { contents: [{ role: 'user', parts: partes }], generationConfig: Object.assign({ temperature: 0.2 }, config || {}) };
  const r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body), muteHttpExceptions: true });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error('Gemini: ' + ((j.error && j.error.message) || ('HTTP ' + r.getResponseCode())));
  const costo = sumarGasto_(j.usageMetadata);
  const c = j.candidates && j.candidates[0];
  const texto = c && c.content && c.content.parts ? c.content.parts.map(p => p.text || '').join('') : '';
  if (!texto) throw new Error('Gemini no devolvió texto (' + ((c && c.finishReason) || 'sin candidato') + ')');
  return { texto: texto, costo: costo };
}
function subirArchivo_(p, sub) {
  const f = carpeta_(['Clases', p.curso || 'curso', p.clase || 'clase'].concat(sub ? [sub] : []));
  const blob = Utilities.newBlob(Utilities.base64Decode(p.data), p.mime || 'application/octet-stream', p.nombre || ('archivo-' + Date.now()));
  return f.createFile(blob).getId();
}
function transcribir_(p) {
  const file = DriveApp.getFileById(p.fileId);
  const blob = file.getBlob();
  if (blob.getBytes().length > 19 * 1024 * 1024) throw new Error('El segmento de audio supera 19 MB');
  const r = gemini_([
    { text: 'Transcribe en español este fragmento (parte ' + (p.n || '?') + ') de una clase universitaria de Ingeniería Agroindustrial. ' +
            'Escribe solo lo que se dice, en párrafos, con puntuación correcta y números y unidades como se escriben en ingeniería (por ejemplo 25 °C, 3,5 kg/h). ' +
            'Si una parte no se entiende, escribe [inaudible]. Si no hay voz, responde exactamente: [sin voz]. No agregues comentarios.' },
    { inline_data: { mime_type: String(blob.getContentType() || p.mime || 'audio/webm').split(';')[0], data: Utilities.base64Encode(blob.getBytes()) } }
  ], { maxOutputTokens: 16000 });
  const carpeta = file.getParents().hasNext() ? file.getParents().next() : carpeta_(['Clases']);
  const t = carpeta.createFile('transcripcion-' + String(p.n || 0).padStart(2, '0') + '.txt', r.texto, MimeType.PLAIN_TEXT);
  if (!CONSERVAR_AUDIO) file.setTrashed(true);
  return { ok: true, textoId: t.getId(), texto: r.texto, costo: r.costo, gastoMes: gastoMes_() };
}
const ESQUEMA_RESUMEN = {
  type: 'OBJECT',
  properties: {
    titulo: { type: 'STRING' }, resumen: { type: 'STRING' },
    mapa: { type: 'OBJECT', properties: {
      nodos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { id: { type: 'STRING' }, texto: { type: 'STRING' }, tipo: { type: 'STRING', enum: ['central', 'concepto', 'detalle'] } }, required: ['id', 'texto', 'tipo'] } },
      enlaces: { type: 'ARRAY', items: { type: 'OBJECT', properties: { de: { type: 'STRING' }, a: { type: 'STRING' }, etiqueta: { type: 'STRING' } }, required: ['de', 'a', 'etiqueta'] } } },
      required: ['nodos', 'enlaces'] },
    secciones: { type: 'ARRAY', items: { type: 'OBJECT', properties: { titulo: { type: 'STRING' }, puntos: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['titulo', 'puntos'] } },
    ecuaciones: { type: 'ARRAY', items: { type: 'OBJECT', properties: { expresion: { type: 'STRING' }, descripcion: { type: 'STRING' } }, required: ['expresion', 'descripcion'] } },
    terminos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { termino: { type: 'STRING' }, definicion: { type: 'STRING' } }, required: ['termino', 'definicion'] } },
    preguntas: { type: 'ARRAY', items: { type: 'STRING' } },
    anuncios: { type: 'ARRAY', items: { type: 'STRING' } },
    dudas: { type: 'ARRAY', items: { type: 'STRING' } }
  },
  required: ['titulo', 'resumen', 'mapa', 'secciones', 'ecuaciones', 'terminos', 'preguntas', 'anuncios', 'dudas']
};
function resumir_(p) {
  const textos = (p.textos || []).map(id => DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8')).filter(t => t && t.trim() !== '[sin voz]');
  const partes = [{ text:
    'Eres el asistente del docente ' + (p.docente || '') + ' (' + (p.programa || 'Universidad Surcolombiana') + '). ' +
    'Con la transcripción de su clase del curso "' + (p.curso || '') + '"' + (p.tema ? ' sobre "' + p.tema + '"' : '') + ' y las imágenes del tablero o diapositivas adjuntas, prepara una síntesis para los estudiantes. Reglas:\n' +
    '- Usa solo lo que está en la clase y en las imágenes; no agregues contenido externo. Si algo del tablero no se lee, omítelo.\n' +
    '- mapa: un mapa conceptual de 12 a 25 nodos. Exactamente un nodo "central" con el tema de la clase; nodos "concepto" para las ideas principales y "detalle" para ejemplos, valores o condiciones. ' +
    'Cada enlace va de un nodo general a uno más específico y su etiqueta es un verbo o frase corta en minúscula que forme una proposición (por ejemplo "se calcula con", "depende de", "es un tipo de"). Textos de nodo de máximo 6 palabras. ids cortos (n1, n2...).\n' +
    '- resumen: un párrafo de 80 a 140 palabras.\n- secciones: los momentos de la clase en orden, con 2 a 6 puntos concretos cada una (incluye ejemplos y valores numéricos que se usaron).\n' +
    '- ecuaciones: las que se usaron, en texto plano legible (ej. "m_in = m_out + m_acum").\n- terminos: definiciones dadas en clase.\n' +
    '- preguntas: 3 a 5 preguntas de repaso.\n- anuncios: tareas, fechas o avisos que dijo el docente (vacío si no hay).\n- dudas: preguntas que hicieron los estudiantes (vacío si no hay). No incluyas nombres de estudiantes.\n\n' +
    'TRANSCRIPCIÓN:\n' + (textos.join('\n\n') || '(sin transcripción: usa solo las imágenes)') }];
  (p.adjuntos || []).forEach(id => {
    const b = DriveApp.getFileById(id).getBlob(); const mt = String(b.getContentType() || '');
    if (/^image\/|pdf$/.test(mt)) partes.push({ inline_data: { mime_type: mt, data: Utilities.base64Encode(b.getBytes()) } });
  });
  const r = gemini_(partes, { responseMimeType: 'application/json', responseSchema: ESQUEMA_RESUMEN, maxOutputTokens: 12000 });
  let json; try { json = JSON.parse(r.texto); } catch (e) { throw new Error('La IA devolvió un resumen mal formado; intenta de nuevo'); }
  return { ok: true, resumen: json, costo: r.costo, gastoMes: gastoMes_() };
}
function leerTextos_(p) { return { ok: true, textos: (p.ids || []).map(id => DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8')) }; }
function publicar_(p) {
  const s = p.resumen || {};
  const carpeta = carpeta_(['Síntesis para estudiantes', p.curso || 'curso']);
  let doc;
  if (p.docId) { try { doc = DocumentApp.openById(p.docId); } catch (e) { doc = null; } }
  if (!doc) { doc = DocumentApp.create((p.fecha || '') + ' · ' + (s.titulo || 'Síntesis de clase')); DriveApp.getFileById(doc.getId()).moveTo(carpeta); }
  else doc.setName((p.fecha || '') + ' · ' + (s.titulo || 'Síntesis de clase'));
  const b = doc.getBody(); b.clear();
  const vino = '#6D1B2B';
  b.appendParagraph('UNIVERSIDAD SURCOLOMBIANA').setForegroundColor(vino).setBold(true).setFontSize(10);
  b.appendParagraph([p.facultad, p.programa].filter(String).join(' · ')).setFontSize(9).setBold(false).setForegroundColor('#71695E');
  b.appendParagraph(s.titulo || 'Síntesis de clase').setHeading(DocumentApp.ParagraphHeading.TITLE).setForegroundColor(vino);
  b.appendParagraph((p.curso || '') + (p.grupo ? ' · Grupo ' + p.grupo : '') + ' · ' + (p.fecha || '') + ' · Docente: ' + (p.docente || '')).setForegroundColor('#71695E').setFontSize(10);
  b.appendParagraph('Síntesis elaborada con apoyo de IA a partir de la clase y revisada por el docente.').setItalic(true).setFontSize(9).setForegroundColor('#71695E');
  b.appendParagraph('Resumen').setHeading(DocumentApp.ParagraphHeading.HEADING2).setItalic(false);
  b.appendParagraph(s.resumen || '').setForegroundColor('#2A2521').setFontSize(11);
  if (p.png) {
    b.appendParagraph('Mapa conceptual').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    const img = b.appendImage(Utilities.newBlob(Utilities.base64Decode(p.png), 'image/png', 'mapa.png'));
    const w = img.getWidth(), h = img.getHeight(), max = 468; if (w > max) { img.setWidth(max); img.setHeight(Math.round(h * max / w)); }
  }
  (s.secciones || []).forEach(sec => { b.appendParagraph(sec.titulo).setHeading(DocumentApp.ParagraphHeading.HEADING2); (sec.puntos || []).forEach(t => b.appendListItem(t).setGlyphType(DocumentApp.GlyphType.BULLET)); });
  if ((s.ecuaciones || []).length) { b.appendParagraph('Ecuaciones').setHeading(DocumentApp.ParagraphHeading.HEADING2); s.ecuaciones.forEach(e => { const q = b.appendListItem(e.expresion + ' — ' + e.descripcion); if (e.expresion) q.editAsText().setBold(0, e.expresion.length - 1, true); }); }
  if ((s.terminos || []).length) { b.appendParagraph('Términos clave').setHeading(DocumentApp.ParagraphHeading.HEADING2); s.terminos.forEach(e => { const q = b.appendListItem(e.termino + ': ' + e.definicion); if (e.termino) q.editAsText().setBold(0, e.termino.length, true); }); }
  if ((s.anuncios || []).length) { b.appendParagraph('Avisos y tareas').setHeading(DocumentApp.ParagraphHeading.HEADING2); s.anuncios.forEach(t => b.appendListItem(t)); }
  if ((s.preguntas || []).length) { b.appendParagraph('Preguntas de repaso').setHeading(DocumentApp.ParagraphHeading.HEADING2); s.preguntas.forEach(t => b.appendListItem(t).setGlyphType(DocumentApp.GlyphType.NUMBER)); }
  (p.fotos || []).forEach((id, i) => { try { if (i === 0) b.appendParagraph('Tablero y diapositivas').setHeading(DocumentApp.ParagraphHeading.HEADING2); const im = b.appendImage(DriveApp.getFileById(id).getBlob()); const w = im.getWidth(), h = im.getHeight(); if (w > 468) { im.setWidth(468); im.setHeight(Math.round(h * 468 / w)); } } catch (e) {} });
  doc.saveAndClose();
  const f = DriveApp.getFileById(doc.getId());
  try { f.setSharing(p.soloUsco ? DriveApp.Access.DOMAIN_WITH_LINK : DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  catch (e) { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }
  const url = doc.getUrl();
  let anuncio = null;
  if (p.classroom && p.classroom.curso) {
    try {
      const a = Classroom.Courses.Announcements.create({ text: p.classroom.texto || ('Síntesis de la clase: ' + (s.titulo || '')), materials: [{ link: { url: url, title: s.titulo || 'Síntesis de clase' } }], state: 'PUBLISHED' }, p.classroom.curso);
      anuncio = a.alternateLink || true;
    } catch (e) { anuncio = 'error: ' + e.message; }
  }
  return { ok: true, docId: doc.getId(), url: url, anuncio: anuncio };
}
function borrarClase_(p) {
  (p.ids || []).forEach(id => { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} });
  return { ok: true };
}

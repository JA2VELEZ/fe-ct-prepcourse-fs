/**
 * Recibe las solicitudes de la app y las guarda en esta hoja.
 * Además calcula la ruta (recogida → parada → entrega), los kilómetros y los minutos.
 * Esa información queda solo en esta hoja: el cliente no la ve.
 * Pegar en: Google Sheets → Extensiones → Apps Script (reemplaza todo lo que haya).
 */
const EMPRESA = 'Mi Empresa de Acarreos';   // ← nombre de la empresa (sale en el mensaje de cotización)
const CLAVE_PANEL = 'CAMBIA-ESTA-CLAVE';         // ← clave del ADMINISTRADOR (tú): acceso total, puede editar y eliminar
const CLAVE_VISOR = 'CLAVE-AYUDANTE';            // ← clave de AYUDANTE/CONDUCTOR: solo ver y operar, NO edita ni elimina
const HOJA = 'Solicitudes';

// Elementos del formulario: cada uno tiene su propia columna con la cantidad
const ELEMENTOS = ['Cama sencilla','Cama doble','Camas desarmables','Colchón','Nevera','Lavadora','Estufa','Sofá','Comedor','Escritorio','Closet / armario','Televisor','Cajas','Bolsas','Costales','Sillas Rimax','Mesas Rimax','Moto','Mercancía','Baldosa (m²)','Materiales de construcción'];

function lugarCols(p, nombre) {
  return [
    [p + '_departamento', nombre + ' - Departamento'],
    [p + '_municipio', nombre + ' - Municipio'],
    [p + '_barrio', nombre + ' - Barrio'],
    [p + '_direccion', nombre + ' - Dirección'],
    [p + '_piso', nombre + ' - Piso'],
    [p + '_tipo_acceso', nombre + ' - Acceso (escaleras/ascensor)'],
    [p + '_mapa', nombre + ' - Mapa'],
  ];
}

// [clave, título de la columna]
const COLUMNAS = [
  ['recibido', 'Fecha de solicitud'],
  ['nombre', 'Nombres y apellidos'],
  ['celular', 'Celular'],
  ['codigo', 'Código'],
  ['precio', 'Precio cotizado'],      // ← lo escribes tú
  ['enviar', 'Enviar cotización'],    // ← enlace a WhatsApp (se llena solo)
  ['acepto', '¿Aceptó? (Sí/No)'],     // ← lo escribes tú
  ['agendar', '📅 Agendar'],           // ← marca la casilla para agendar en tu calendario
  ['fecha', 'Fecha del trasteo'],
  ['hora', 'Hora'],
  ['ya_mismo', '¿Ya mismo?'],
  ['ruta', 'Ruta en el mapa'],
  ['km', 'Kilómetros'],
  ['minutos', 'Minutos aprox.'],
  ...lugarCols('o', 'Recogida'),
  ...lugarCols('d', 'Entrega'),
  ['parada', '¿Parada adicional?'],
  ...lugarCols('p', 'Parada'),
  ['p_que', 'Parada - Qué se recoge o deja'],
  ['vehiculo', 'Vehículo'],
  ['modalidad', 'Modalidad'],
  ['embalaje', '¿Embalaje?'],
  ['desarme', '¿Desarme y armado?'],
  ['pago', 'Forma de pago'],
  ['total_elementos', 'Total elementos'],
  ...ELEMENTOS.map((n) => ['item:' + n, n]),
  ['otros', 'Otros elementos o detalles'],
  ['elementos', 'Resumen de elementos'],
  ['politicas', 'Políticas y condiciones'],
  ['id', 'ID solicitud'],
  ['archivado', '🗄️ Archivado'],   // ← Sí = solicitud archivada (no perdemos los datos)
  ['externo', '📨 Enviado a otro conductor'],
  ['externo_tel', 'Otro conductor - WhatsApp'],
  ['externo_precio', 'Otro conductor - cobra'],
];

// Columnas que llenas tú después de cotizar
const COLUMNAS_TUYAS = ['Notas'];
const columna = (clave) => COLUMNAS.findIndex(([c]) => c === clave) + 1;
const COL_PRECIO = columna('precio');  // escribe aquí el valor
const COL_ENVIAR = columna('enviar');  // enlace que abre WhatsApp con el mensaje para el cliente
const COL_ACEPTO = columna('acepto');
const COL_AGENDAR = columna('agendar');
const COL_ARCHIVADO = columna('archivado');

// Pestaña de Finanzas: un cierre guardado por día (solo administrador)
const HOJA_FIN = 'Finanzas';
const FIN_COLS = ['Fecha', 'Día', 'Servicios', 'Gastos', 'Conceptos de gastos', 'Queda (neto)', 'Conductor (30%)', 'Propietario (70%)', 'Guardado', 'Libro'];
const COL_NOTAS = COLUMNAS.length + 1 + COLUMNAS_TUYAS.indexOf('Notas');  // 1ª columna tuya = Notas

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const datos = JSON.parse(e.postData.contents);
    const hoja = obtenerHoja();
    if (datos.id && yaExiste(hoja, String(datos.id))) return respuesta('repetida');
    guardar(hoja, datos);
    return respuesta('ok');
  } catch (err) {
    return respuesta('error: ' + err);
  } finally {
    lock.releaseLock();
  }
}

function guardar(hoja, datos) {
  datos.recibido = new Date();
  Object.assign(datos, calcularRuta(datos));
  hoja.appendRow(COLUMNAS.map(([clave]) => limpiar(datos[clave])));
  const fila = hoja.getLastRow();
  hoja.getRange(fila, COL_ENVIAR).setFormula(formulaCotizacion(datos, fila));
  hoja.getRange(fila, COL_PRECIO).setNumberFormat('$#,##0');
  hoja.getRange(fila, COL_ACEPTO).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Sí', 'No'], true).build());
  hoja.getRange(fila, COL_AGENDAR).insertCheckboxes();
}

// Atiende el navegador y el Panel de control (lectura y acciones vía JSONP)
function doGet(e) {
  const p = (e && e.parameter) || {};
  const cb = p.callback;
  if (!p.api && !p.action) { obtenerHoja(); return respuesta(EMPRESA + ': conexión activa ✅'); }
  const esAdmin = (p.clave === CLAVE_PANEL);
  const esValido = esAdmin || (p.clave === CLAVE_VISOR);
  if (!esValido) return jsonp(cb, { error: 'clave' });
  try {
    if (p.api === 'listar') return jsonp(cb, { ok: true, empresa: EMPRESA, admin: esAdmin, filas: listarSolicitudes() });
    if (p.api === 'finanzas') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, { ok: true, filas: finListar() }); }
    if (p.action === 'agendar') return jsonp(cb, agendarPorId(p.id));
    if (p.action === 'precio') return jsonp(cb, fijarValor(p.id, COL_PRECIO, Number(p.valor) || ''));
    if (p.action === 'acepto') return jsonp(cb, fijarValor(p.id, COL_ACEPTO, p.valor));
    if (p.action === 'eliminar') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, eliminarPorId(p.id)); }
    if (p.action === 'editar') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, editarPorId(p.id, p.datos)); }
    if (p.action === 'archivar') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, fijarValor(p.id, COL_ARCHIVADO, (p.valor === 'No' || p.valor === '') ? '' : 'Sí')); }
    if (p.action === 'externo') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); fijarValor(p.id, columna('externo'), (p.quitar === '1') ? '' : 'Sí'); fijarValor(p.id, columna('externo_tel'), String(p.tel || '')); return jsonp(cb, fijarValor(p.id, columna('externo_precio'), Number(p.precio) || '')); }
    if (p.action === 'fin-guardar') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, finGuardar(JSON.parse(p.datos || '{}'))); }
    if (p.action === 'fin-eliminar') { if (!esAdmin) return jsonp(cb, { error: 'solo-admin' }); return jsonp(cb, finEliminar(p.fecha, p.libro)); }
    return jsonp(cb, { error: 'accion' });
  } catch (err) { return jsonp(cb, { error: String(err) }); }
}

function jsonp(cb, obj) {
  const json = JSON.stringify(obj);
  if (!cb) return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
  return ContentService.createTextOutput(cb + '(' + json + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
}

// Lista las solicitudes (más recientes primero) para el Panel
function listarSolicitudes() {
  const hoja = obtenerHoja();
  const ultima = hoja.getLastRow();
  if (ultima < 2) return [];
  const ancho = COLUMNAS.length + COLUMNAS_TUYAS.length;
  const datos = hoja.getRange(2, 1, ultima - 1, ancho).getValues();
  const out = [];
  datos.forEach(function (fila, i) {
    const d = { _fila: i + 2 };
    COLUMNAS.forEach(function (c, k) { d[c[0]] = fila[k]; });
    d.notas = fila[COL_NOTAS - 1] || '';
    d.recibido = d.recibido ? Utilities.formatDate(new Date(d.recibido), 'America/Bogota', 'yyyy-MM-dd HH:mm') : '';
    if (d.fecha instanceof Date) d.fecha = Utilities.formatDate(d.fecha, 'America/Bogota', 'yyyy-MM-dd');
    if (d.hora instanceof Date) d.hora = Utilities.formatDate(d.hora, 'America/Bogota', 'HH:mm');
    delete d.enviar;
    out.push(d);
  });
  return out.reverse();
}

function filaPorId(id) {
  const hoja = obtenerHoja();
  const ultima = hoja.getLastRow();
  if (ultima < 2) return null;
  const col = COLUMNAS.findIndex(function (c) { return c[0] === 'id'; }) + 1;
  const celda = hoja.getRange(2, col, ultima - 1, 1).createTextFinder(String(id)).matchEntireCell(true).findNext();
  return celda ? { hoja: hoja, fila: celda.getRow() } : null;
}

function fijarValor(id, columna, valor) {
  const r = filaPorId(id);
  if (!r) return { error: 'no encontrado' };
  r.hoja.getRange(r.fila, columna).setValue(valor);
  return { ok: true };
}

function eliminarPorId(id) {
  const r = filaPorId(id);
  if (!r) return { error: 'no encontrado' };
  r.hoja.deleteRow(r.fila);
  return { ok: true };
}

// Código del servicio: ddMM-HH:MM-InicRecInicEnt+Modalidad+emoji
function inicialLugarGS(d, p) {
  var base = String(d[p + '_barrio'] || d[p + '_municipio'] || '');
  if (base.normalize) base = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  var m = base.match(/[A-Za-z0-9]/);
  return m ? m[0].toUpperCase() : 'X';
}
function codigoGS(d) {
  var f = d.fecha instanceof Date ? Utilities.formatDate(d.fecha, 'America/Bogota', 'yyyy-MM-dd') : String(d.fecha || '');
  var fm = f.match(/(\d{4})-(\d{2})-(\d{2})/);
  var ddMM = fm ? fm[3] + fm[2] : '----';
  var hora = d.hora instanceof Date ? Utilities.formatDate(d.hora, 'America/Bogota', 'HH:mm') : String(d.hora || '');
  var HHmm = /^\d{1,2}:\d{2}/.test(hora) ? hora : '--:--';
  var modo = String(d.modalidad || '').toLowerCase();
  var n = /2|dos/.test(modo) ? '2' : '1';
  var emoji = n === '2' ? '👷👷' : '👷';
  return ddMM + '-' + HHmm + '-' + inicialLugarGS(d, 'o') + inicialLugarGS(d, 'd') + n + emoji;
}

function editarPorId(id, datosStr) {
  var r = filaPorId(id);
  if (!r) return { error: 'no encontrado' };
  var cambios = JSON.parse(datosStr || '{}');
  var actual = filaComoObjeto(r.hoja, r.fila);
  var merged = {};
  for (var k in actual) merged[k] = actual[k];
  for (var c in cambios) merged[c] = cambios[c];
  // recalcular ruta y código con los datos nuevos
  var ruta = calcularRuta(merged);
  if (ruta.ruta !== undefined) cambios.ruta = ruta.ruta;
  if (ruta.km !== undefined) cambios.km = ruta.km;
  if (ruta.minutos !== undefined) cambios.minutos = ruta.minutos;
  cambios.codigo = codigoGS(merged);
  for (var clave in cambios) {
    var col = COLUMNAS.findIndex(function (x) { return x[0] === clave; }) + 1;
    if (col > 0) r.hoja.getRange(r.fila, col).setValue(cambios[clave]);
  }
  return { ok: true, codigo: cambios.codigo };
}

function agendarPorId(id) {
  const r = filaPorId(id);
  if (!r) return { error: 'no encontrado' };
  const notaCell = r.hoja.getRange(r.fila, COL_NOTAS);
  if (String(notaCell.getValue()).indexOf('✅ Agendado') === 0) return { ok: true, ya: true };
  const d = filaComoObjeto(r.hoja, r.fila);
  const ev = crearEventoCalendario(d);
  r.hoja.getRange(r.fila, COL_AGENDAR).setValue(true);
  const txt = '✅ Agendado ' + Utilities.formatDate(ev.getStartTime(), 'America/Bogota', 'dd/MM/yyyy HH:mm');
  notaCell.setValue(txt);
  return { ok: true, nota: txt };
}

// Para probar desde el editor: elige "probar" arriba y toca ▶ Ejecutar. Debe aparecer una fila de prueba.
function probar() {
  guardar(obtenerHoja(), {
    nombre: 'PRUEBA (puedes borrar esta fila)', celular: '3000000000', fecha: '2026-12-05', hora: '08:00',
    o_departamento: 'Antioquia', o_municipio: 'Medellín', o_barrio: 'Laureles', o_direccion: 'Carrera 76 # 33-20',
    d_departamento: 'Antioquia', d_municipio: 'Envigado', d_barrio: 'Zúñiga', d_direccion: 'Calle 40 Sur # 27-15',
    o_piso: 3, o_tipo_acceso: 'Escaleras', d_piso: 1, d_tipo_acceso: 'Ascensor', ya_mismo: 'No',
    parada: 'No', elementos: '1 × Nevera', total_elementos: 1, 'item:Nevera': 1, vehiculo: 'Camión mediano', modalidad: 'Transporte + 1 ayudante',
    embalaje: 'No', desarme: 'Sí', pago: 'Efectivo', politicas: 'Aceptadas',
    id: 'prueba-' + Date.now(),
  });
}

// ───────── Ruta, kilómetros y minutos ─────────
function punto(d, p) {
  const c = String(d[p + '_mapa'] || '').match(/[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (c) return c[1] + ',' + c[2];
  const dir = String(d[p + '_direccion'] || '').replace(/\s*\(aprox\. según el mapa\)\s*$/, '');
  const partes = [dir, d[p + '_barrio'], d[p + '_municipio'], d[p + '_departamento']].filter(Boolean);
  if (!d[p + '_municipio'] && !dir) return null;
  return partes.concat('Colombia').join(', ');
}

function calcularRuta(d) {
  const puntos = [punto(d, 'o')];
  if (d.parada === 'Sí') puntos.push(punto(d, 'p'));
  puntos.push(punto(d, 'd'));
  if (puntos.some((x) => !x)) return {};
  const origen = puntos[0], destino = puntos[puntos.length - 1], medio = puntos.slice(1, -1);
  let ruta = 'https://www.google.com/maps/dir/?api=1&travelmode=driving'
    + '&origin=' + encodeURIComponent(origen) + '&destination=' + encodeURIComponent(destino);
  if (medio.length) ruta += '&waypoints=' + encodeURIComponent(medio.join('|'));
  const salida = { ruta: ruta };
  try {
    const f = Maps.newDirectionFinder().setOrigin(origen).setDestination(destino)
      .setMode(Maps.DirectionFinder.Mode.DRIVING).setLanguage('es').setRegion('co');
    medio.forEach((w) => f.addWaypoint(w));
    const r = f.getDirections();
    if (r.routes && r.routes[0]) {
      let metros = 0, segundos = 0;
      r.routes[0].legs.forEach((l) => { metros += l.distance.value; segundos += l.duration.value; });
      salida.km = Math.round(metros / 100) / 10;
      salida.minutos = Math.round(segundos / 60);
    }
  } catch (err) { /* si Google no encuentra la ruta, queda solo el enlace */ }
  return salida;
}

// ───────── Mensaje de cotización para el cliente ─────────
// Cuando escribes el precio en "Precio cotizado", la columna "Enviar cotización" se vuelve un enlace:
// al tocarlo se abre WhatsApp con el chat del cliente y el mensaje listo para enviar.
function numeroWhatsApp(celular) {
  let n = String(celular || '').replace(/\D/g, '');
  if (n.length === 10) n = '57' + n;          // celular colombiano sin indicativo
  return n;
}
function lugar(d, p) {
  const partes = [d[p + '_barrio'], d[p + '_municipio']].filter(Boolean);
  return partes.length ? partes.join(', ') : 'según el punto del mapa';
}
function textoFormula(t) {
  // Convierte un texto en una cadena de fórmula de Sheets (comillas dobles y saltos de línea)
  return '"' + String(t).replace(/"/g, '""').split('\n').join('"&CHAR(10)&"') + '"';
}
function formulaCotizacion(d, fila) {
  const numero = numeroWhatsApp(d.celular);
  if (!numero) return '';
  const nombre = String(d.nombre || '').split(' ')[0];
  const fecha = d.fecha ? Utilities.formatDate(new Date(d.fecha + 'T12:00:00'), 'America/Bogota', 'dd/MM/yyyy') : '';
  const antes = [
    '¡Hola' + (nombre ? ' ' + nombre : '') + '! 👋',
    'Gracias por escribir a *' + EMPRESA + '* 🚚💨',
    '',
    'Esta es la cotización de su trasteo:',
    '',
    '📅 *Fecha:* ' + (d.ya_mismo === 'Sí' ? '⚡ Ya mismo (hoy ' + fecha + ')' : fecha + (d.hora ? ' · ' + d.hora : '')),
    '📍 *Recogida:* ' + lugar(d, 'o'),
  ];
  if (d.parada === 'Sí') antes.push('🛑 *Parada:* ' + lugar(d, 'p'));
  antes.push('🏁 *Entrega:* ' + lugar(d, 'd'));
  if (d.vehiculo || d.modalidad) antes.push('🚚 *Servicio:* ' + [d.vehiculo, d.modalidad].filter(Boolean).join(' · '));
  antes.push('', '💰 *Valor total: $');
  const despues = [
    '*',
    '',
    '¿Desea confirmar el servicio? Quedamos atentos. ✅',
  ].join('\n');
  const celda = hojaA1(fila, COL_PRECIO);
  return '=IF(' + celda + '="","✍️ Escribe el precio",HYPERLINK("https://wa.me/' + numero + '?text="&ENCODEURL('
    + textoFormula(antes.join('\n')) + '&TEXT(' + celda + ',"#,##0")&' + textoFormula(despues)
    + '),"📲 Enviar cotización"))';
}
function hojaA1(fila, col) {
  let letras = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras + fila;
}

// ───────── Agendar en Google Calendar ─────────
// Instalar UNA vez: elige la función 'instalarAgendar' arriba y pulsa Ejecutar (acepta los permisos de Calendario).
function instalarAgendar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'alMarcarAgendar') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('alMarcarAgendar').forSpreadsheet(ss).onEdit().create();
  CalendarApp.getDefaultCalendar().getName();   // fuerza el permiso de Calendario
  SpreadsheetApp.getActive().toast('Listo. Marca la casilla "📅 Agendar" para agendar un servicio.', 'Agendado activado', 8);
}

// Se ejecuta cuando marcas una casilla de la columna "📅 Agendar"
function alMarcarAgendar(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet();
  if (hoja.getName() !== HOJA) return;
  if (e.range.getColumn() !== COL_AGENDAR || e.range.getRow() < 2) return;
  if (e.value !== 'TRUE') return;                       // solo al marcar
  const fila = e.range.getRow();
  const notaCell = hoja.getRange(fila, COL_NOTAS);
  if (String(notaCell.getValue()).indexOf('✅ Agendado') === 0) return;   // ya estaba agendado
  try {
    const d = filaComoObjeto(hoja, fila);
    const ev = crearEventoCalendario(d);
    notaCell.setValue('✅ Agendado ' + Utilities.formatDate(ev.getStartTime(), 'America/Bogota', 'dd/MM/yyyy HH:mm'));
  } catch (err) {
    hoja.getRange(fila, COL_AGENDAR).setValue(false);
    SpreadsheetApp.getActive().toast('No se pudo agendar: ' + err, 'Error', 8);
  }
}

function filaComoObjeto(hoja, fila) {
  const vals = hoja.getRange(fila, 1, 1, COLUMNAS.length).getValues()[0];
  const d = {};
  COLUMNAS.forEach(function (c, i) { d[c[0]] = vals[i]; });
  return d;
}

function crearEventoCalendario(d) {
  // Fecha y hora de inicio
  var inicio;
  if (d.ya_mismo === 'Sí') {
    inicio = new Date();
  } else if (d.fecha instanceof Date) {
    inicio = new Date(d.fecha.getTime());
    var hh = 8, mm = 0;
    if (d.hora instanceof Date) { hh = d.hora.getHours(); mm = d.hora.getMinutes(); }
    else if (typeof d.hora === 'string' && d.hora.indexOf(':') >= 0) { var q = d.hora.split(':'); hh = +q[0]; mm = +q[1]; }
    inicio.setHours(hh, mm, 0, 0);
  } else {
    var partes = String(d.fecha || '').split('-');
    var hm = String(d.hora || '08:00').split(':');
    if (partes.length !== 3) inicio = new Date();
    else inicio = new Date(+partes[0], +partes[1] - 1, +partes[2], +(hm[0] || 8), +(hm[1] || 0), 0);
  }
  // Duración: minutos de ruta + 1 hora de cargue/descargue (mínimo 2 horas)
  var dur = (Number(d.minutos) || 0) + 60;
  if (dur < 120) dur = 120;
  var fin = new Date(inicio.getTime() + dur * 60000);

  var titulo = '🚚 Trasteo – ' + (d.nombre || 'Cliente');
  var lugarRec = [d.o_direccion, d.o_barrio, d.o_municipio].filter(Boolean).join(', ');
  var desc = [
    'Cliente: ' + (d.nombre || ''),
    'Celular: ' + (d.celular || ''),
    d.precio ? 'Precio: $' + d.precio : '',
    'Recogida: ' + lugar(d, 'o') + (d.o_direccion ? ' (' + d.o_direccion + ')' : ''),
    (d.parada === 'Sí' ? 'Parada: ' + lugar(d, 'p') : ''),
    'Entrega: ' + lugar(d, 'd') + (d.d_direccion ? ' (' + d.d_direccion + ')' : ''),
    (d.vehiculo || d.modalidad ? 'Servicio: ' + [d.vehiculo, d.modalidad].filter(Boolean).join(' · ') : ''),
    d.ruta ? 'Ruta: ' + d.ruta : ''
  ].filter(Boolean).join('\n');

  var cal = CalendarApp.getDefaultCalendar();
  var ev = cal.createEvent(titulo, inicio, fin, { location: lugarRec, description: desc });
  try { ev.addPopupReminder(2 * 24 * 60); ev.addPopupReminder(1 * 24 * 60); } catch (e2) {}  // avisa 2 días y 1 día antes
  return ev;
}

// ───────── Hoja ─────────
function obtenerHoja() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = libro.getSheetByName(HOJA) || libro.insertSheet(HOJA);
  const titulos = COLUMNAS.map(([, t]) => t).concat(COLUMNAS_TUYAS);
  const actuales = hoja.getLastRow() ? hoja.getRange(1, 1, 1, titulos.length).getValues()[0] : [];
  if (actuales.join('|') !== titulos.join('|')) {
    hoja.getRange(1, 1, 1, titulos.length).setValues([titulos])
      .setFontWeight('bold').setBackground('#c3f21f');
    hoja.getRange(1, COLUMNAS.length + 1, 1, COLUMNAS_TUYAS.length).setBackground('#ffe08a');
    [COL_PRECIO, COL_ENVIAR, COL_ACEPTO, COL_AGENDAR].forEach((c) => hoja.getRange(1, c).setBackground('#ffe08a'));
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function yaExiste(hoja, id) {
  const ultima = hoja.getLastRow();
  if (ultima < 2) return false;
  const col = COLUMNAS.findIndex(([c]) => c === 'id') + 1;
  return !!hoja.getRange(2, col, ultima - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
}

// Evita que un texto que empieza con = + - @ se convierta en fórmula
function limpiar(valor) {
  if (valor === undefined || valor === null) return '';
  if (valor instanceof Date || typeof valor === 'number') return valor;
  const texto = String(valor).slice(0, 2000);
  return /^[=+\-@]/.test(texto) ? "'" + texto : texto;
}

function respuesta(texto) {
  return ContentService.createTextOutput(texto).setMimeType(ContentService.MimeType.TEXT);
}

// ───────── Finanzas (un cierre por día) ─────────
function obtenerHojaFin() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = libro.getSheetByName(HOJA_FIN) || libro.insertSheet(HOJA_FIN);
  const actuales = hoja.getLastRow() ? hoja.getRange(1, 1, 1, FIN_COLS.length).getValues()[0] : [];
  if (actuales.join('|') !== FIN_COLS.join('|')) {
    hoja.getRange(1, 1, 1, FIN_COLS.length).setValues([FIN_COLS]).setFontWeight('bold').setBackground('#c3f21f');
    hoja.setFrozenRows(1);
  }
  return hoja;
}
function finFila(hoja, fechaStr, libro) {
  const ultima = hoja.getLastRow();
  if (ultima < 2) return 0;
  const vals = hoja.getRange(2, 1, ultima - 1, FIN_COLS.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    var v = vals[i][0];
    var sfe = v instanceof Date ? Utilities.formatDate(v, 'America/Bogota', 'yyyy-MM-dd') : String(v).slice(0, 10);
    var lib = String(vals[i][9] || 'general');
    if (sfe === fechaStr && lib === libro) return i + 2;
  }
  return 0;
}
function finGuardar(datos) {
  const fechaStr = String(datos.fecha || '').slice(0, 10);
  if (!fechaStr) return { error: 'fecha' };
  const libro = (datos.libro === 'mias') ? 'mias' : 'general';
  const hoja = obtenerHojaFin();
  const fila = finFila(hoja, fechaStr, libro) || (hoja.getLastRow() + 1);
  const valores = [fechaStr, datos.dia || '', Number(datos.servicios) || 0, Number(datos.gastos) || 0,
    String(datos.detalle || ''), Number(datos.neto) || 0, Number(datos.conductor) || 0, Number(datos.propietario) || 0, new Date(), libro];
  hoja.getRange(fila, 1, 1, FIN_COLS.length).setValues([valores]);
  [3, 4, 6, 7, 8].forEach(function (c) { hoja.getRange(fila, c).setNumberFormat('$#,##0'); });
  hoja.getRange(fila, 9).setNumberFormat('yyyy-MM-dd HH:mm');
  return { ok: true, guardado: fechaStr, libro: libro };
}
function finListar() {
  const hoja = obtenerHojaFin();
  const ultima = hoja.getLastRow();
  if (ultima < 2) return [];
  const vals = hoja.getRange(2, 1, ultima - 1, FIN_COLS.length).getValues();
  return vals.map(function (f) {
    var fecha = f[0] instanceof Date ? Utilities.formatDate(f[0], 'America/Bogota', 'yyyy-MM-dd') : String(f[0]).slice(0, 10);
    return { fecha: fecha, dia: f[1], servicios: Number(f[2]) || 0, gastos: Number(f[3]) || 0,
      detalle: f[4], neto: Number(f[5]) || 0, conductor: Number(f[6]) || 0, propietario: Number(f[7]) || 0, libro: String(f[9] || 'general') };
  }).filter(function (x) { return x.fecha; }).sort(function (a, b) { return b.fecha.localeCompare(a.fecha); });
}
function finEliminar(fecha, libro) {
  const hoja = obtenerHojaFin();
  const fila = finFila(hoja, String(fecha || '').slice(0, 10), (libro === 'mias') ? 'mias' : 'general');
  if (!fila) return { error: 'no-existe' };
  hoja.deleteRow(fila);
  return { ok: true };
}

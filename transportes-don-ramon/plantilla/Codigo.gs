/**
 * Recibe las solicitudes de la app y las guarda en esta hoja.
 * Además calcula la ruta (recogida → parada → entrega), los kilómetros y los minutos.
 * Esa información queda solo en esta hoja: el cliente no la ve.
 * Pegar en: Google Sheets → Extensiones → Apps Script (reemplaza todo lo que haya).
 */
const EMPRESA = 'Mi Empresa de Acarreos';   // ← nombre de la empresa (sale en el mensaje de cotización)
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
];

// Columnas que llenas tú después de cotizar
const COLUMNAS_TUYAS = ['Notas'];
const columna = (clave) => COLUMNAS.findIndex(([c]) => c === clave) + 1;
const COL_PRECIO = columna('precio');  // escribe aquí el valor
const COL_ENVIAR = columna('enviar');  // enlace que abre WhatsApp con el mensaje para el cliente
const COL_ACEPTO = columna('acepto');
const COL_AGENDAR = columna('agendar');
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

// Abre el enlace /exec en el navegador para comprobar que está activo
function doGet() {
  obtenerHoja();
  return respuesta(EMPRESA + ': conexión activa ✅');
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
  var f = String(d.fecha || '');
  var partes = f.split('-');
  var hm = String(d.hora || '08:00').split(':');
  var inicio;
  if (d.ya_mismo === 'Sí' || partes.length !== 3) inicio = new Date();
  else inicio = new Date(+partes[0], +partes[1] - 1, +partes[2], +(hm[0] || 8), +(hm[1] || 0), 0);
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
  try { ev.addPopupReminder(120); ev.addPopupReminder(60); } catch (e2) {}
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

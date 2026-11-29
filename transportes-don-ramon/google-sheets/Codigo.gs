/**
 * Transportes Don Ramón — recibe las solicitudes de la app y las guarda en esta hoja.
 * Además calcula la ruta (recogida → parada → entrega), los kilómetros y los minutos.
 * Esa información queda solo en esta hoja: el cliente no la ve.
 * Pegar en: Google Sheets → Extensiones → Apps Script (reemplaza todo lo que haya).
 */
const HOJA = 'Solicitudes';

// [clave, título de la columna]
const COLUMNAS = [
  ['recibido', 'Fecha de solicitud'],
  ['nombre', 'Nombre'],
  ['celular', 'Celular'],
  ['fecha', 'Fecha del trasteo'],
  ['hora', 'Hora'],
  ['ruta', 'Ruta en el mapa'],
  ['km', 'Kilómetros'],
  ['minutos', 'Minutos aprox.'],
  ['o_departamento', 'Recogida - Departamento'],
  ['o_municipio', 'Recogida - Municipio'],
  ['o_barrio', 'Recogida - Barrio'],
  ['o_direccion', 'Recogida - Dirección'],
  ['o_acceso', 'Recogida - Acceso'],
  ['o_mapa', 'Recogida - Mapa'],
  ['d_departamento', 'Entrega - Departamento'],
  ['d_municipio', 'Entrega - Municipio'],
  ['d_barrio', 'Entrega - Barrio'],
  ['d_direccion', 'Entrega - Dirección'],
  ['d_acceso', 'Entrega - Acceso'],
  ['d_mapa', 'Entrega - Mapa'],
  ['parada', '¿Parada adicional?'],
  ['p_departamento', 'Parada - Departamento'],
  ['p_municipio', 'Parada - Municipio'],
  ['p_barrio', 'Parada - Barrio'],
  ['p_direccion', 'Parada - Dirección'],
  ['p_acceso', 'Parada - Acceso'],
  ['p_mapa', 'Parada - Mapa'],
  ['p_que', 'Parada - Qué se recoge o deja'],
  ['elementos', 'Elementos'],
  ['total_elementos', 'Total elementos'],
  ['vehiculo', 'Vehículo'],
  ['modalidad', 'Modalidad'],
  ['opciones', 'Opciones'],
  ['pago', 'Forma de pago'],
  ['politicas', 'Políticas y condiciones'],
  ['id', 'ID solicitud'],
];

// Columnas que llenas tú después de cotizar
const COLUMNAS_TUYAS = ['Precio cotizado', '¿Aceptó? (Sí/No)', 'Notas'];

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
}

// Abre el enlace /exec en el navegador para comprobar que está activo
function doGet() {
  obtenerHoja();
  return respuesta('Transportes Don Ramón: conexión activa ✅');
}

// Para probar desde el editor: elige "probar" arriba y toca ▶ Ejecutar. Debe aparecer una fila de prueba.
function probar() {
  guardar(obtenerHoja(), {
    nombre: 'PRUEBA (puedes borrar esta fila)', celular: '3000000000', fecha: '2026-12-05', hora: '08:00',
    o_departamento: 'Antioquia', o_municipio: 'Medellín', o_barrio: 'Laureles', o_direccion: 'Carrera 76 # 33-20',
    d_departamento: 'Antioquia', d_municipio: 'Envigado', d_barrio: 'Zúñiga', d_direccion: 'Calle 40 Sur # 27-15',
    parada: 'No', elementos: '1 × Nevera', total_elementos: 1, vehiculo: 'Camión pequeño', modalidad: 'Transporte + 1 ayudante', pago: 'Efectivo',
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

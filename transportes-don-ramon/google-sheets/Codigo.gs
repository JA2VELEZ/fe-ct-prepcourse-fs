/**
 * Transportes Don Ramón — recibe las solicitudes de la app y las guarda en esta hoja.
 * Pegar en: Google Sheets → Extensiones → Apps Script (reemplaza todo lo que haya).
 */
const HOJA = 'Solicitudes';

// [clave que envía la app, título de la columna]
const COLUMNAS = [
  ['recibido', 'Fecha de solicitud'],
  ['nombre', 'Nombre'],
  ['celular', 'Celular'],
  ['fecha', 'Fecha del trasteo'],
  ['hora', 'Hora'],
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
    datos.recibido = new Date();
    const fila = COLUMNAS.map(([clave]) => limpiar(datos[clave]));
    hoja.appendRow(fila);
    return respuesta('ok');
  } catch (err) {
    return respuesta('error: ' + err);
  } finally {
    lock.releaseLock();
  }
}

// Abre el enlace /exec en el navegador para comprobar que está activo
function doGet() {
  obtenerHoja();
  return respuesta('Transportes Don Ramón: conexión activa ✅');
}

function obtenerHoja() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = libro.getSheetByName(HOJA);
  if (!hoja) hoja = libro.insertSheet(HOJA);
  if (hoja.getLastRow() === 0) {
    const titulos = COLUMNAS.map(([, t]) => t).concat(COLUMNAS_TUYAS);
    hoja.appendRow(titulos);
    hoja.getRange(1, 1, 1, titulos.length).setFontWeight('bold').setBackground('#c3f21f');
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

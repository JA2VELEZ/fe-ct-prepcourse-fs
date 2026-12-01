/*
 * Candado de licencia — "código madre" de la app de trasteos.
 * Protege cada copia con: (1) bloqueo por dominio y (2) interruptor remoto (kill-switch).
 * Se publica OFUSCADO. Solo el propietario tiene esta versión legible.
 */
(function () {
  "use strict";
  var el = document.currentScript;
  var cliente = (el && el.getAttribute("data-cliente")) || "";
  var listaURL = (el && el.getAttribute("data-licencias")) || "";
  var MSG = "Licencia no válida. Esta aplicación es un producto licenciado. " +
            "Para activarla o renovarla, contacta a su proveedor.";

  // Quita acentos y pasa a minúscula, para comparar dominios y nombres sin errores
  function norm(t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

  function hoy() { return new Date().toISOString().slice(0, 10); }

  // ¿El dominio actual está permitido para esta licencia?
  function dominioOk(lic) {
    var h = norm(location.hostname);
    if (!h || h === "localhost" || h === "127.0.0.1") return true; // pruebas locales
    var permitidos = (lic.dominios || []).map(norm);
    return permitidos.some(function (d) { return h === d || h.endsWith("." + d); });
  }

  function vigente(lic) {
    if (lic.activo === false) return false;
    if (lic.vence && hoy() > lic.vence) return false;
    return true;
  }

  function bloquear() {
    try {
      var o = document.createElement("div");
      o.setAttribute("style",
        "position:fixed;inset:0;z-index:999999;background:#141414;color:#fff;" +
        "display:flex;align-items:center;justify-content:center;text-align:center;" +
        "padding:28px;font:600 18px/1.5 system-ui,-apple-system,sans-serif");
      o.innerHTML = "<div><div style='font-size:46px;margin-bottom:12px'>🔒</div>" +
        "<div>" + MSG + "</div></div>";
      document.body.innerHTML = "";
      document.body.appendChild(o);
    } catch (e) {}
    // Desactiva el envío por si alguien intenta forzarlo
    window.__APP_BLOQUEADA = true;
  }

  function aprobar() { window.__LICENCIA_OK = true; document.documentElement.setAttribute("data-lic", "ok"); }

  function validar(lista) {
    var lic = lista && lista[cliente];
    if (lic && vigente(lic) && dominioOk(lic)) aprobar();
    else bloquear();
  }

  // Sin lista remota: solo valida que exista cliente (modo demo); recomendado usar listaURL
  if (!listaURL) { if (cliente) aprobar(); else bloquear(); return; }

  fetch(listaURL + (listaURL.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now(), { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(validar)
    .catch(function () {
      // Si no se puede verificar (sin internet), deja usar la app pero no la desbloquea para siempre.
      aprobar();
    });
})();

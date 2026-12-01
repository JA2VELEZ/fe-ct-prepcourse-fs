# Plantilla: app de cotización de trasteos

Formulario para que los clientes de una empresa de trasteos o acarreos pidan su cotización y la envíen
por WhatsApp. Opcionalmente guarda cada solicitud en Google Sheets, con ruta, kilómetros y un botón
para enviar la cotización.

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html` | La app completa. Solo se edita la sección **CONFIGURACIÓN** |
| `logo.jpg` | Logo de la empresa (cuadrado, mínimo 300×300) |
| `fotos/` | Fotos del vehículo para la galería (opcional) |
| `Codigo.gs` | Código para Google Sheets (opcional) |

## Crear una copia para un cliente nuevo (unos 15 minutos)

1. **Copia la carpeta `plantilla`** completa y ponle el nombre del cliente, por ejemplo `acarreos-juan`.
2. **Logo:** reemplaza `logo.jpg` por el del cliente, con el mismo nombre.
3. **Fotos (opcional):** pon las fotos en `fotos/` (horizontales o verticales, menos de 300 KB cada una).
4. **Abre `index.html`** con un editor de texto y busca `CONFIGURACIÓN DE LA EMPRESA`. Cambia:
   - `nombre`, `eslogan` e `intro`
   - `whatsapp`: indicativo + número, sin `+` ni espacios. Ejemplo: `"573001234567"`
   - `colores.acento`: color del botón principal, por ejemplo `"#ffcc00"`
   - `galeria.fotos`: una línea por foto, por ejemplo `{ src: "fotos/vehiculo-1.jpg", alt: "Camión de frente" }`
   - `vehiculos`, `modalidades`, `opciones`, `pagos` y `elementos`
   - `ubicacion`: departamento principal y municipios que salen primero
   - `politicas`: texto de políticas y condiciones del cliente
5. **Publica la carpeta** en un hosting (ver abajo).
6. **Prueba:** abre el enlace en un celular, llena una solicitud y confirma que llegue al WhatsApp del cliente.

## Dónde publicar (sin depender de GitHub ni de Claude)

- **Netlify** (gratis): crea una cuenta en netlify.com → *Add new site → Deploy manually* → arrastra la carpeta.
- **Cloudflare Pages** (gratis): *Workers & Pages → Create → Pages → Upload assets* → sube la carpeta.
- **Hosting con dominio propio** (Hostinger u otro): sube los archivos a `public_html` con el administrador de archivos.
- **GitHub Pages**: una carpeta por cliente dentro de un repositorio público.

La app es un solo archivo HTML. No necesita servidor, base de datos ni instalar nada.

## Google Sheets (opcional, para guardar cada solicitud)

Se hace en la cuenta de Google **del cliente**, para que los datos de sus clientes sean suyos.

1. En la cuenta del cliente, crea una hoja nueva en Google Sheets.
2. **Extensiones → Apps Script**: borra todo, pega `Codigo.gs` y cambia `EMPRESA` por el nombre del cliente. Guarda.
3. Elige la función **probar** → **Ejecutar** → acepta los permisos. Debe aparecer una fila de prueba en la pestaña *Solicitudes*.
4. **Implementar → Nueva implementación → App web**. *Ejecutar como:* Yo. *Acceso:* **Cualquiera**. Copia la URL `/exec`.
5. Pega esa URL en `googleSheets` dentro de la CONFIGURACIÓN de `index.html` y vuelve a publicar.
6. Borra la fila de prueba.

Si después cambias `Codigo.gs`, usa **Implementar → Gestionar implementaciones → ✏️ → Nueva versión**. Así la URL no cambia.

## Notas

- El mapa usa OpenStreetMap, que es gratis para poco tráfico. Con muchos clientes conviene un proveedor de mapas con plan propio.
- Cada cliente debe usar su propio logo, nombre y políticas.

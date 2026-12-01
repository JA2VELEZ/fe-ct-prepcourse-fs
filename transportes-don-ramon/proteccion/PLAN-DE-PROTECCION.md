# Plan para proteger tu app y venderla con licencia

Objetivo: que puedas **venderle la app a otras empresas de acarreos** sin que ellas (o un técnico que
contraten) la copien y la regalen o la revendan.

---

## 1. La verdad primero

Toda página web se puede ver y guardar desde el navegador. **Protección 100 % no existe.**
Lo que sí se logra es que copiar tu app sea **difícil, inútil o ilegal**. Con eso basta en la práctica,
porque tus clientes son empresas de trasteos, no piratas de software.

La protección tiene **tres capas**. Úsalas juntas.

---

## 2. Capa 1 — Candado de licencia (lo más importante)

Es un "interruptor" que tú controlas. Si una copia sale de tu control, deja de funcionar.

**Cómo funciona**
- Cada cliente tiene un **identificador** (ej: `juan`) y su app lleе tu **lista de licencias** (`licencias.json`).
- La lista dice, por cada cliente: si está **activo**, en qué **dominios** puede funcionar y hasta qué **fecha**.
- Al abrir la app, revisa la lista:
  - ✅ Cliente activo + dominio correcto + no vencido → la app funciona.
  - 🔒 Cualquier fallo → muestra **"Licencia no válida"** y se bloquea.

**Qué frena**
- Si copian la app a **otro dominio**, el dominio no coincide → bloqueada.
- Si un cliente **deja de pagar**, pones `activo: false` → su app se bloquea sola.
- Si vence el plazo, se bloquea hasta que renueve.

**Archivos de esta carpeta**
- `motor-licencia.js` — el candado (tú lo guardas; se publica ofuscado).
- `licencias.json` — tu lista de clientes (la editas tú cuando alguien paga o deja de pagar).
- `index-con-licencia.html` — ejemplo de una app ya protegida con el candado.

**Dónde va la lista**
`licencias.json` debe estar en **un sitio que solo tú controles** (tu dominio, Netlify o Cloudflare Pages
de tu cuenta). Así ningún cliente puede editarla. Puedes cambiar `activo` o `vence` cuando quieras, y todas
las apps lo respetan la próxima vez que se abren.

> Límite honesto: un técnico avanzado podría borrar la línea del candado del archivo que tiene el cliente.
> Por eso existen las otras dos capas. La versión realmente blindada (Capa 3) guarda la lógica en tu servidor,
> de modo que sin tu servidor la app no arma el mensaje ni envía nada.

---

## 3. Capa 2 — Código difícil de leer (ofuscación)

El código se publica "ofuscado": convertido en texto ilegible para una persona, aunque la máquina lo entienda.
No impide copiar, pero hace **muy difícil** modificarlo o quitarle el candado.

**Cómo ofuscar** (lo haces tú, una vez, en el computador):
1. Instala Node.js (gratis, nodejs.org).
2. En la carpeta, ejecuta:
   ```
   npx javascript-obfuscator motor-licencia.js --output motor-licencia.min.js --compact true --self-defending true
   ```
3. Publica `motor-licencia.min.js` (el ofuscado) y en el HTML cambia el `src` a ese archivo.

Guarda SIEMPRE la versión legible (`motor-licencia.js`) solo para ti: es tu "código madre".

---

## 4. Capa 3 — Código madre en tu servidor (blindaje real, para después)

Cuando ya tengas clientes pagando, se da el paso fuerte:

```
         TU SERVIDOR (solo tú)                 EL CLIENTE
   ┌───────────────────────────┐         ┌──────────────────┐
   │ motor.js  (toda la lógica)│◄────────│ index.html pequeño│
   │ licencias.json            │  carga  │ solo su config:   │
   └───────────────────────────┘         │ nombre, logo, WA  │
                                         └──────────────────┘
```

- El cliente solo tiene un archivo con **su configuración**. La lógica (armar el mensaje, calcular ruta, enviar)
  vive en **tu servidor**.
- Si copian el archivo del cliente, no sirve: necesita tu servidor, y tu servidor valida la licencia antes de responder.
- Tú actualizas a todos los clientes a la vez cambiando un solo archivo.

Esto necesita un pequeño servidor (gratis: **Cloudflare Workers**). Es más trabajo de montaje; se hace cuando
el negocio ya lo justifique.

---

## 5. Capa legal (gratis, en Colombia)

- **Registra el software a tu nombre** en la Dirección Nacional de Derecho de Autor: **derechodeautor.gov.co**.
  Es en línea y gratis. Te da prueba legal de que la app es tuya.
- **Contrato de licencia** con cada cliente (una página). Debe decir:
  - Le vendes una **licencia de uso**, no el código.
  - **No puede** copiar, revender, ceder ni publicar el código.
  - La licencia depende del pago; si deja de pagar, se suspende.
  - El código y la marca de la app son de tu propiedad.
- Pon un aviso en el pie de la app: *"Software licenciado. Prohibida su copia o reventa."*

---

## 6. Modelo de cobro sugerido (referencia)

| Concepto | Precio orientativo (COP) |
|---|---|
| Instalación (app + hoja de cálculo + afiche con QR) | $250.000 – $500.000 |
| Mensualidad (alojamiento, licencia, soporte y cambios) | $30.000 – $70.000 / mes |
| Landing page / dominio propio / ficha de Google Maps | $100.000 – $300.000 c/u |

La **mensualidad** es clave: es tu ingreso recurrente y, además, el motivo por el que el candado tiene sentido
(si no pagan, se bloquea).

---

## 7. Qué hacer ahora, por pasos

1. **Hoy:** usa la plantilla para conseguir tus primeros 2–3 clientes.
2. **Al primer cliente de pago:** aplica la **Capa 1 (candado)** + **Capa 2 (ofuscación)** + registro legal.
3. **Cuando tengas varios clientes:** monta la **Capa 3** (código madre en tu servidor).

Cada paso lo podemos hacer juntos cuando llegues a él.

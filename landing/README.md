# Landing de Turnero

Página de venta estática (solo HTML, CSS y JS) con una demo interactiva del turnero.

## Archivos

- `index.html` — estructura de la landing y diálogos de la demo.
- `styles.css` — estilos, animaciones y reglas responsive.
- `app.js` — navegación, enlaces configurables y lógica de la demo.
- `privacidad.html` y `terminos.html` — páginas legales enlazadas desde el footer.

No tiene dependencias, ni build, ni backend. No usa fuentes externas ni imágenes:
la tipografía es del sistema (Segoe UI como primera opción) y la iconografía son
símbolos SVG inline.

## Sistema visual

- Paleta corporativa: azul principal (`#0078d4`), azul oscuro (`#123b5d`), azul
  secundario (`#2b88d8`), fondos blanco (`#ffffff`) y gris claro (`#f5f7fa`),
  superficies (`#eaecf0`), texto (`#242424` / `#616161`), bordes (`#d1d5db`) y
  verde de confirmación (`#107c41`).
- Tipografía Segoe UI con jerarquía por tamaño y peso (semibold, sin pesos
  extrabold en la landing). Contenedor máximo de 1240 px y grilla de 12 columnas
  en funcionalidades.
- La landing no usa gradientes decorativos, glassmorphism, blobs, neones,
  animaciones de entrada ni elementos flotantes. Los radios son moderados (4–10 px)
  y las sombras muy suaves solo en los mockups de producto.
- Cada sección tiene una composición propia: hero de dos columnas con mockup del
  panel, problema editorial en lista, solución alternando texto y mockups,
  funcionalidades en bloques de distinto ancho, pasos horizontales/verticales,
  confianza con la pantalla de Configuración y CTA final en azul oscuro.
- La demo interactiva conserva la apariencia original de la app (variables y
  estilos propios acotados a `.demo-frame`, `.demo-dialog` y `.demo-toast`), sin
  cambios en su marcado ni en su lógica.

## Cómo verla

Opción 1: abrir `index.html` directamente en el navegador (doble click).

Opción 2: servir la carpeta con cualquier servidor estático:

```bash
cd landing
python -m http.server 4173
```

Y entrar a `http://127.0.0.1:4173/`.

Para publicarla alcanza con subir el contenido de `landing/` a cualquier hosting
estático (GitHub Pages, Netlify, Cloudflare Pages, etc.).

## Configurar los enlaces de venta

En la parte superior de `app.js` están las dos URLs que usan los botones de
contacto y GitHub:

```js
const GITHUB_URL = "https://github.com/JoaquinRomero36/turnero-micro";
const CONTACT_URL = `${GITHUB_URL}/issues/new?title=...`;
```

- `GITHUB_URL`: enlace "Ver código en GitHub".
- `CONTACT_URL`: enlace de "Solicitar demostración", "Solicitar una demostración",
  "Consultas y soporte" y el CTA final. Cambialo por tu WhatsApp, email, formulario
  o pasarela de pago cuando lo tengas.

Los elementos con `data-link="github"` y `data-link="contact"` en `index.html`
toman automáticamente esos valores.

## Demo interactiva

La demo replica la agenda de Turnero con la misma apariencia que la app (barra
superior, almanaque, tarjetas de turno, estados de color y diálogos). Sus estilos
están acotados a `.demo-frame`, `.demo-dialog` y `.demo-toast` para no afectar el
resto de la landing:

- Almanaque de 5 semanas con navegación ◀ ▶ / Hoy.
- Crear, editar y reprogramar turnos.
- Confirmar, atender (solo el mismo día), marcar ausente, cancelar con motivo
  y reactivar.
- Cliente nuevo rápido desde el formulario del turno.
- Validaciones: horario del profesional, duración del servicio y superposición
  de turnos.
- Botón "Reiniciar" para volver al estado inicial.

Todo el estado vive en variables en memoria (`state` en `app.js`). No se usa
`localStorage`, `sessionStorage`, cookies ni backend: al refrescar o salir de la
página, los cambios se borran y la demo vuelve a su estado inicial.

# Landing de Turnero

Página de venta estática (solo HTML, CSS y JS) con una demo interactiva del turnero.

## Archivos

- `index.html` — estructura de la landing y diálogos de la demo.
- `styles.css` — estilos, animaciones y reglas responsive.
- `app.js` — navegación, enlaces configurables y lógica de la demo.

No tiene dependencias, ni build, ni backend. No usa fuentes externas ni imágenes:
las fuentes son del sistema (una serif para títulos y una sans para texto/UI).

## Sistema visual

- Paleta de la landing: papel cálido (`#f3eee3` / `#e8e1d2`), tinta (`#1a1916`) y un
  único acento brick (`#a63322`). Los colores de estado de la demo son funcionales.
- La landing no usa gradientes, sombras, glassmorphism, animaciones de entrada ni
  elementos flotantes. La demo interactiva conserva la apariencia original de la app.
- Radios chicos y consistentes (3–8 px), botones rectangulares y jerarquía por
  tipografía, espacio y reglas finas en lugar de tarjetas. La demo mantiene sus
  propios controles y radios de la app.
- Cada sección tiene su propia composición (listas editoriales, ficha de licencia,
  pasos en columnas, FAQ en dos columnas, etc.).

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

- `GITHUB_URL`: enlace "Ver el proyecto en GitHub".
- `CONTACT_URL`: enlace de "Consultar disponibilidad" y "Quiero Turnero".
  Cambialo por tu WhatsApp, email, formulario o pasarela de pago cuando lo tengas.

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

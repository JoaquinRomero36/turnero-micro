# Landing de Turnero

Página de venta estática (solo HTML, CSS y JS) con una demo interactiva del turnero.

## Archivos

- `index.html` — estructura de la landing y diálogos de la demo.
- `styles.css` — estilos, animaciones y reglas responsive.
- `app.js` — navegación, enlaces configurables y lógica de la demo.

No tiene dependencias, ni build, ni backend. No usa fuentes externas ni imágenes:
los íconos son SVG inline y las fuentes son del sistema.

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

La demo replica la agenda de Turnero:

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

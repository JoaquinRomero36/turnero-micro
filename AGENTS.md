# AGENTS.md

## Qué es

Turnero: mini-app de escritorio (Tauri v2) para gestionar turnos en peluquerías,
barberías, consultorios y centros de estética. Corre 100% local en la PC del negocio —
sin servidor, sin internet. El dueño anota a mano los turnos que llegan por teléfono.

Español en toda la UI y los mensajes. Sin moneda/precios.

## Comandos (verificados)

```bash
npm install              # una vez
npm run tauri dev        # dev: Vite + compila Rust + abre ventana
npm run build            # typecheck (tsc) + build de Vite

cd src-tauri
cargo fmt --check        # formato — corregir con `cargo fmt`
cargo clippy --all-targets
cargo test               # tests de Rust
```

Orden de verificación: `cargo fmt --check → cargo clippy → cargo test → npm run build`.
`npm run tauri dev` necesita `%USERPROFILE%\.cargo\bin` en el PATH (rustup se instaló
vía winget; una sesión de terminal nueva lo resuelve sola).

## Arquitectura

- `src-tauri/src/lib.rs` — setup: crea la DB en el app-data dir, la registra como
  Tauri state, registra todos los commands en `generate_handler![]`.
- `src-tauri/src/models.rs` — structs serde/`FromRow` (espejo del esquema SQL).
- `src-tauri/src/commands.rs` — CRUD + validaciones en funciones que toman
  `&SqlitePool` (testables sin Tauri); abajo los wrappers `#[tauri::command]`.
  Los tests viven en el mismo archivo.
- `src-tauri/src/db.rs` — pool sqlx + `sqlx::migrate!("./migrations")`. Tests con
  `init_memory_db()`.
- `src-tauri/migrations/*.sql` — migraciones embebidas en el binario. **Nunca**
  alterar una migración ya aplicada en producción; agregar un archivo nuevo.
- `src/api.ts` — tipos + wrappers de `invoke` de todo el frontend. Un solo lugar.
- `src/App.tsx` — nav con las 6 secciones (Agenda, Recordatorios, Clientes,
  Profesionales, Panel, Configuración); render por `useState`, sin router. El Panel
  muestra el resumen administrativo (`panel_resumen`).
- `src/sections/Profesionales.tsx` — sección fase 2 (CRUD profesionales +
  horarios + servicios).
- `src/sections/Clientes.tsx` — sección fase 3 (CRUD clientes con búsqueda y
  contador de turnos).
- `src/sections/Agenda.tsx` — sección fase 3: almanaque de 5 semanas (semana
  actual + 4, lunes a domingo) con indicadores de colores por estado, leyenda
  `(!)` y navegación ◀ ▶ / Hoy (`turno_rango`). Click en un día o semana abre el
  detalle y el formulario de turno (crear / reprogramar con disponibilidad en
  vivo, estados, cancelar con motivo, reactivar).
- `src/sections/Recordatorios.tsx` — sección fase 4 (recordatorios pendientes,
  crear recordatorio vinculado a un turno, marcar como enviado).
- `src/sections/Configuracion.tsx` — sección fase 5: ruta del archivo de datos,
  botón para mostrarlo en el explorador (`revealItemInDir` del plugin opener),
  instrucciones de respaldo y versión de la app (`getVersion`).

## Convención de comandos y datos

- Commands Rust: `entidad_accion` (`profesional_crear`, `horario_reemplazar`…).
  **Argumentos JS en camelCase** (`profesionalId`, `duracionMin`) — convención de
  Tauri; **structs serializados en snake_case** (`dia_semana`, `hora_inicio`).
- Fechas `YYYY-MM-DD`, horas `HH:MM`, todo TEXT.
- `turnos.estado` restringido por CHECK: pendiente/confirmado/atendido/cancelado/ausente.
- Marcar un turno como **atendido** solo se permite el mismo día agendado: se valida en
  backend contra la fecha local (`date('now','localtime')`) y la UI oculta el botón
  "Atender" en otros días. Las demás acciones no dependen del día.
- `horarios.dia_semana`: 0 = domingo … 6 = sábado.
- Bajas en la UI: **confirmación en dos clicks** (Eliminar → "¿Seguro?"), sin
  `window.confirm`. Errores/mensajes en banners, nunca `alert`.
- Eliminar entidad con turnos asociados → el backend rechaza y sugiere desactivar.
- La DB vive en `%APPDATA%\com.turnero.micro\turnero.db` (nombre = identifier de
  `tauri.conf.json`; nunca junto al .exe: `Program Files` no es escribible).
  Backup = copiar ese archivo.

## Quirks

- SQLite `:memory:` + pool = cada conexión crea una DB vacía nueva. Los tests usan
  `max_connections(1)` por esto — no "arreglar" el pool quítandole el límite.
- `create-tauri-app` borra archivos sueltos del repo con `-f` (pasó con AGENTS.md).
- Compilación Rust inicial: ~4 min. Cambios incrementales: ~25-60s.
- Si automatizás la ventana con PowerShell/UIA: los `.ps1` **necesitan BOM UTF-8**
  si tienen acentos (PowerShell 5.1 lee sin BOM como ANSI y rompe los strings);
  `input[type=number]` es `ControlType.Spinner` (no `Edit`) y las filas fuera de
  pantalla necesitan `ScrollItemPattern.ScrollIntoView()` antes de hacer click.
- `npm run tauri dev` necesita `%USERPROFILE%\.cargo\bin` en el PATH (rustup se
  instaló vía winget; una sesión de terminal nueva lo resuelve sola).

## Fases

1. ✅ Setup: scaffold, DB + migraciones, wiring, tests
2. ✅ CRUD profesionales, horarios y servicios (10 tests Rust + E2E por UI)
3. ✅ Agenda y turnos (disponibilidad, cancelar/reprogramar), clientes
4. ✅ Panel administrativo + recordatorios in-app (migración `0002_recordatorios.sql`);
   35 tests Rust al cerrar fase 5
5. ✅ Instalador (`npm run tauri build`) + README para el cliente

# Turnero

Aplicación de escritorio para anotar y organizar los turnos de tu peluquería,
barbería, consultorio o centro de estética.

Funciona **100 % local**: no necesita internet ni cuentas, y todos los datos quedan
en tu computadora.

---

## Instalación

1. Copiá el instalador a la PC del negocio. Vas a encontrar dos opciones:
   - **`Turnero_0.1.0_x64-setup.exe`** — recomendado, instalación simple.
   - `Turnero_0.1.0_x64_en-US.msi` — alternativa para instalaciones administradas.
2. Hacé doble clic en el instalador y seguí el asistente.
3. Si Windows muestra el aviso **“Windows protegió tu PC”**, hacé clic en
   **Más información → Ejecutar de todas formas**. Es normal: la aplicación no
   tiene firma digital.
4. Al terminar, abrí **Turnero** desde el acceso directo del escritorio o del menú
   Inicio.

No hace falta tener internet para instalar ni para usar la aplicación.

---

## Primeros pasos

### 1. Profesionales

En **Profesionales** cargá a cada persona que atiende:

- Nombre y especialidad (opcional).
- **Horarios** de atención por día de la semana.
- **Servicios** con su duración en minutos (por ejemplo, Corte, 30 min).

El horario y la duración del servicio se usan para controlar que los turnos no se
superpongan.

### 2. Clientes

En **Clientes** podés cargar nombre, teléfono, email y notas. También podés crear un
cliente nuevo directamente desde la Agenda con **“+ Agregar cliente rápido”**.

### 3. Agenda

La Agenda es la pantalla principal:

- Muestra un **almanaque de 5 semanas** (la semana actual y las 4 siguientes).
- Cada día indica cuántos turnos tiene y con qué estado.
- Usá **◀ / ▶** para moverte entre semanas y **Hoy** para volver a la fecha actual.
- Hacé clic en un **día** para ver sus turnos y crear uno nuevo.
- Hacé clic en una **semana** para ver todos sus turnos agrupados por día.

El botón **(!)** junto a “Almanaque” explica el significado de cada color:

| Color | Estado |
| --- | --- |
| Amarillo | Pendiente |
| Azul | Confirmado |
| Verde | Atendido |
| Violeta | Ausente |

Los turnos cancelados no se cuentan en el almanaque.

### 4. Crear y gestionar turnos

Para crear un turno elegí fecha, hora, cliente, profesional y servicio. La Agenda
avisa en el momento si el horario está libre o si se superpone con otro turno.

Sobre cada turno podés:

- **Confirmar** el turno.
- **Atender** (solo el mismo día del turno).
- Marcar **Ausente**.
- **Cancelar** indicando el motivo.
- **Reactivar** un turno cancelado.
- **Reprogramar** fecha, hora, profesional o servicio.

### 5. Recordatorios

En **Recordatorios** anotá los avisos que tenés que dar a tus clientes y vinculalos
a un turno. Cuando ya lo hiciste, marcalo como **Enviado**.

Turnero **no envía** mensajes automáticamente: es una lista de tareas para que no se
te pase ningún aviso.

### 6. Panel

En **Panel** ves un resumen del día: cantidad de turnos por estado, profesionales
activos, clientes, servicios y recordatorios pendientes.

### 7. Configuración

En **Configuración** encontrás la ubicación del archivo de datos, un botón para
mostrarlo en el explorador y la versión instalada de Turnero.

---

## Respaldo de los datos (muy importante)

Todos los datos se guardan en un solo archivo:

```
%APPDATA%\com.turnero.micro\turnero.db
```

Para hacer un respaldo:

1. En **Configuración**, usá **“Mostrar archivo en el explorador”** para ubicar
   `turnero.db`.
2. **Cerrá Turnero.**
3. Copiá el archivo `turnero.db` a un pendrive, a otra carpeta segura o a tu nube
   personal.
4. Guardá una copia por semana, o antes de una actualización importante.

Para restaurar un respaldo:

1. Cerrá Turnero.
2. Copiá el archivo de respaldo en la misma ubicación, reemplazando el actual.
3. Abrí Turnero.

No borres ni edites el archivo `turnero.db` a mano.

---

## Preguntas frecuentes

**¿Necesita internet?**
No. Funciona completamente en la computadora del negocio.

**¿Dónde están los datos?**
En `%APPDATA%\com.turnero.micro\turnero.db`. La app no usa servidores ni la nube.

**¿Puedo llevarla a otra computadora?**
Sí. Instalá Turnero en la otra PC y copiá el archivo `turnero.db` en la misma
ubicación, con la aplicación cerrada.

**¿Cómo actualizo?**
Instalá la nueva versión sobre la anterior. El archivo de datos se conserva. Igual,
hacé un respaldo antes de actualizar.

**¿Cómo desinstalo?**
Desde **Configuración → Aplicaciones → Turnero → Desinstalar**. El archivo de datos
no se borra automáticamente; si querés eliminar también los datos, borrá la carpeta
`%APPDATA%\com.turnero.micro`.

**¿Por qué Windows muestra una advertencia?**
Porque el instalador no está firmado digitalmente. La aplicación es local y no se
conecta a internet.

**¿Los recordatorios se envían solos?**
No. Son una lista de avisos para hacer manualmente desde el teléfono o WhatsApp.

---

## Para desarrollo

Requisitos: Rust (toolchain stable, MSVC), Node.js LTS y Visual Studio 2022 con
“Desarrollo de escritorio con C++”.

```bash
npm install              # una vez
npm run tauri dev        # desarrollo: Vite + Rust + ventana
npm run build            # typecheck + build del frontend
npm run tauri build      # instaladores en src-tauri/target/release/bundle/
```

Verificación en este orden:

```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets
cargo test
cd ..
npm run build
```

Stack: Tauri v2 · Rust (sqlx + SQLite) · React + TypeScript + Vite.
Las migraciones están embebidas en el binario (`src-tauri/migrations/`).

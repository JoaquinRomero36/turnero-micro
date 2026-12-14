# Turnero

Mini-app de escritorio para gestionar turnos en peluquerías, barberías, consultorios y
centros de estética. Corre 100% local en la computadora del negocio: sin servidor, sin
internet, sin cuentas.

**Estado:** Fase 2 ✅ — CRUD de profesionales, horarios y servicios, verificado
end-to-end (UI real → Rust → SQLite). Pendientes: agenda y turnos (fase 3),
panel administrativo y recordatorios (fase 4), instalador (fase 5).

## Requisitos

- [Rust](https://rustup.rs/) (toolchain stable, MSVC)
- Node.js LTS
- Windows: Visual Studio 2022 con "Desarrollo de escritorio con C++"

## Desarrollo

```bash
npm install        # una vez
npm run tauri dev  # levanta Vite + compila Rust + abre la ventana
```

## Verificación (en este orden)

```bash
cd src-tauri
cargo fmt --check   # formato
cargo clippy        # lints
cargo test          # tests de Rust (3 tests de BD)
cd ..
npm run build       # typecheck (tsc) + build de Vite
```

## Instalador para el cliente

```bash
npm run tauri build   # genera el instalador en src-tauri/target/release/bundle/
```

## Datos

La base de datos (SQLite) vive en `%APPDATA%\com.turnero.micro\turnero.db`
(carpeta = `identifier` de `src-tauri/tauri.conf.json`).
**Backup:** copiar ese archivo. Migraciones: `src-tauri/migrations/` (embebidas en el binario).

## Stack

Tauri v2 · Rust (sqlx + SQLite) · React + TypeScript + Vite

mod commands;
mod db;
mod models;

use std::path::PathBuf;

use sqlx::SqlitePool;
use tauri::Manager;

/// Pool de SQLite + ruta del archivo, disponibles para los commands.
pub struct DbState {
    pub pool: SqlitePool,
    pub path: PathBuf,
}

#[derive(serde::Serialize)]
pub struct DbInfo {
    db_path: String,
    tablas: i64,
    migracion: i64,
}

/// Estado de la base de datos para la pantalla de bienvenida.
#[tauri::command]
async fn db_info(state: tauri::State<'_, DbState>) -> Result<DbInfo, String> {
    let tablas: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
           AND name <> '_sqlx_migrations'",
    )
    .fetch_one(&state.pool)
    .await
    .map_err(|e| e.to_string())?;

    let migracion: i64 =
        sqlx::query_scalar("SELECT COALESCE(MAX(version), 0) FROM _sqlx_migrations")
            .fetch_one(&state.pool)
            .await
            .map_err(|e| e.to_string())?;

    Ok(DbInfo {
        db_path: state.path.display().to_string(),
        tablas,
        migracion,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            // DB en AppData, no junto al .exe (Program Files no es escribible).
            let data_dir: PathBuf = app
                .path()
                .app_data_dir()
                .expect("no se pudo resolver el directorio de datos");

            let pool = tauri::async_runtime::block_on(db::init_db(&data_dir))
                .expect("no se pudo inicializar la base de datos");

            app.manage(DbState {
                path: data_dir.join("turnero.db"),
                pool,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_info,
            commands::profesional_listar,
            commands::profesional_crear,
            commands::profesional_actualizar,
            commands::profesional_eliminar,
            commands::horario_listar,
            commands::horario_reemplazar,
            commands::servicio_listar,
            commands::servicio_crear,
            commands::servicio_actualizar,
            commands::servicio_eliminar,
            commands::cliente_listar,
            commands::cliente_crear,
            commands::cliente_actualizar,
            commands::cliente_eliminar,
            commands::turno_listar,
            commands::turno_rango,
            commands::turno_proximos,
            commands::turno_crear,
            commands::turno_actualizar,
            commands::turno_cambiar_estado,
            commands::turno_verificar,
            commands::recordatorio_listar_pendientes,
            commands::recordatorio_crear,
            commands::recordatorio_marcar_enviado,
            commands::panel_resumen,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

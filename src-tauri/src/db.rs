use std::path::Path;

use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};

/// Crea (si no existe) y migra la base de datos en `data_dir`.
///
/// La DB vive en el directorio de datos de la app (`AppData\Roaming\turnero-micro`),
/// nunca junto al `.exe`: `Program Files` no es escribible en Windows.
pub async fn init_db(data_dir: &Path) -> Result<SqlitePool, sqlx::Error> {
    std::fs::create_dir_all(data_dir).expect("no se pudo crear el directorio de datos");
    let db_path = data_dir.join("turnero.db");

    let options = SqliteConnectOptions::new()
        .filename(&db_path)
        .create_if_missing(true)
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

/// Base de datos en memoria para tests: mismas migraciones que producción.
///
/// `max_connections(1)` es obligatorio con SQLite en memoria: cada conexión
/// a `:memory:` crea una base vacía nueva, así que todo debe compartir la misma.
#[cfg(test)]
pub async fn init_memory_db() -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::new()
        .in_memory(true)
        .foreign_keys(true);
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await?;
    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn las_migraciones_crear_el_esquema_completo() {
        let pool = init_memory_db().await.expect("falló la migración");

        let tablas: Vec<String> = sqlx::query_scalar(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .fetch_all(&pool)
        .await
        .unwrap();

        for esperada in [
            "clientes",
            "horarios",
            "profesionales",
            "recordatorios",
            "servicios",
            "turnos",
        ] {
            assert!(
                tablas.contains(&esperada.to_string()),
                "falta la tabla {esperada}"
            );
        }
    }

    #[tokio::test]
    async fn se_puede_insertar_y_leer_un_profesional() {
        let pool = init_memory_db().await.unwrap();

        sqlx::query(
            "INSERT INTO profesionales (nombre, especialidad) VALUES ('Ana', 'Peluquería')",
        )
        .execute(&pool)
        .await
        .unwrap();

        let (nombre, activo): (String, i64) =
            sqlx::query_as("SELECT nombre, activo FROM profesionales")
                .fetch_one(&pool)
                .await
                .unwrap();

        assert_eq!(nombre, "Ana");
        assert_eq!(activo, 1);
    }

    #[tokio::test]
    async fn el_estado_de_un_turno_valido_esta_restringido_por_check() {
        let pool = init_memory_db().await.unwrap();

        sqlx::query(
            "INSERT INTO profesionales (nombre) VALUES ('Ana');
             INSERT INTO clientes (nombre) VALUES ('Luis');
             INSERT INTO turnos (profesional_id, cliente_id, fecha, hora)
             VALUES (1, 1, '2026-12-20', '10:00')",
        )
        .execute(&pool)
        .await
        .unwrap();

        let resultado = sqlx::query("UPDATE turnos SET estado = 'inventado' WHERE id = 1")
            .execute(&pool)
            .await;

        assert!(resultado.is_err(), "un estado inválido debió ser rechazado");
    }
}

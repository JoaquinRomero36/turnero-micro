use sqlx::SqlitePool;

use crate::DbState;
use crate::models::{Horario, HorarioInput, Profesional, Servicio};

pub const DIAS: [&str; 7] = [
    "domingo",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado",
];

fn err(e: sqlx::Error) -> String {
    match &e {
        sqlx::Error::Database(db) => {
            let msg = db.message();
            if msg.contains("UNIQUE") {
                "Ya existe un registro con esos datos.".into()
            } else if msg.contains("FOREIGN KEY") {
                "No se puede completar: el registro tiene datos relacionados.".into()
            } else {
                format!("Error en la base de datos: {msg}")
            }
        }
        sqlx::Error::RowNotFound => "Registro no encontrado.".into(),
        _ => format!("Error de base de datos: {e}"),
    }
}

// ---------- validación ----------

fn validar_nombre(nombre: &str) -> Result<(), String> {
    let nombre = nombre.trim();
    if nombre.is_empty() {
        return Err("El nombre es obligatorio.".into());
    }
    if nombre.chars().count() > 120 {
        return Err("El nombre no puede superar los 120 caracteres.".into());
    }
    Ok(())
}

fn es_hora_valida(h: &str) -> bool {
    let b = h.as_bytes();
    let formato_ok = b.len() == 5
        && b[0].is_ascii_digit()
        && b[1].is_ascii_digit()
        && b[2] == b':'
        && b[3].is_ascii_digit()
        && b[4].is_ascii_digit();
    if !formato_ok {
        return false;
    }
    // rango real: HH <= 23, MM <= 59 (no alcanza con el formato)
    let horas: u32 = h[..2].parse().unwrap_or(99);
    let minutos: u32 = h[3..].parse().unwrap_or(99);
    horas < 24 && minutos < 60
}

fn validar_horario(h: &HorarioInput) -> Result<(), String> {
    if !(0..=6).contains(&h.dia_semana) {
        return Err("Día de la semana inválido (0 = domingo … 6 = sábado).".into());
    }
    if !es_hora_valida(&h.hora_inicio) || !es_hora_valida(&h.hora_fin) {
        return Err(format!(
            "Horario inválido en {}: usá el formato HH:MM (ej: 09:00).",
            DIAS[h.dia_semana as usize]
        ));
    }
    if h.hora_inicio >= h.hora_fin {
        return Err(format!(
            "En {} la hora de fin debe ser posterior a la de inicio.",
            DIAS[h.dia_semana as usize]
        ));
    }
    Ok(())
}

/// Los horarios de un mismo día no pueden solaparse.
fn validar_solapes(horarios: &[HorarioInput]) -> Result<(), String> {
    for dia in 0..7i64 {
        let mut del_dia: Vec<&HorarioInput> =
            horarios.iter().filter(|h| h.dia_semana == dia).collect();
        if del_dia.len() < 2 {
            continue;
        }
        del_dia.sort_by(|a, b| a.hora_inicio.cmp(&b.hora_inicio));
        for par in del_dia.windows(2) {
            if par[0].hora_fin > par[1].hora_inicio {
                return Err(format!(
                    "Los horarios de {} se solapan ({}-{} y {}-{}).",
                    DIAS[dia as usize],
                    par[0].hora_inicio,
                    par[0].hora_fin,
                    par[1].hora_inicio,
                    par[1].hora_fin
                ));
            }
        }
    }
    Ok(())
}

async fn existe_profesional(pool: &SqlitePool, id: i64) -> Result<bool, String> {
    let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM profesionales WHERE id = ?")
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(err)?;
    Ok(n > 0)
}

// ---------- profesionales ----------

pub async fn listar_profesionales(pool: &SqlitePool) -> Result<Vec<Profesional>, String> {
    sqlx::query_as::<_, Profesional>(
        "SELECT id, nombre, especialidad, activo
         FROM profesionales
         ORDER BY activo DESC, nombre COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await
    .map_err(err)
}

pub async fn crear_profesional(
    pool: &SqlitePool,
    nombre: &str,
    especialidad: Option<&str>,
) -> Result<Profesional, String> {
    validar_nombre(nombre)?;
    let nombre = nombre.trim();
    let repetidos: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM profesionales WHERE LOWER(nombre) = LOWER(?) AND id <> -1",
    )
    .bind(nombre)
    .fetch_one(pool)
    .await
    .map_err(err)?;
    if repetidos > 0 {
        return Err(format!("Ya existe un profesional llamado \"{nombre}\"."));
    }
    let especialidad = especialidad.map(str::trim).filter(|s| !s.is_empty());
    sqlx::query_as::<_, Profesional>(
        "INSERT INTO profesionales (nombre, especialidad)
         VALUES (?, ?)
         RETURNING id, nombre, especialidad, activo",
    )
    .bind(nombre)
    .bind(especialidad)
    .fetch_one(pool)
    .await
    .map_err(err)
}

pub async fn actualizar_profesional(
    pool: &SqlitePool,
    id: i64,
    nombre: &str,
    especialidad: Option<&str>,
    activo: bool,
) -> Result<(), String> {
    validar_nombre(nombre)?;
    let nombre = nombre.trim();
    let repetidos: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM profesionales WHERE LOWER(nombre) = LOWER(?) AND id <> ?",
    )
    .bind(nombre)
    .bind(id)
    .fetch_one(pool)
    .await
    .map_err(err)?;
    if repetidos > 0 {
        return Err(format!("Ya existe otro profesional llamado \"{nombre}\"."));
    }
    let especialidad = especialidad.map(str::trim).filter(|s| !s.is_empty());
    let res = sqlx::query(
        "UPDATE profesionales SET nombre = ?, especialidad = ?, activo = ? WHERE id = ?",
    )
    .bind(nombre)
    .bind(especialidad)
    .bind(activo)
    .bind(id)
    .execute(pool)
    .await
    .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Profesional no encontrado.".into());
    }
    Ok(())
}

pub async fn eliminar_profesional(pool: &SqlitePool, id: i64) -> Result<(), String> {
    // COUNT + DELETE en la misma transacción: nada puede insertarse en el medio
    let mut tx = pool.begin().await.map_err(err)?;
    let turnos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM turnos WHERE profesional_id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(err)?;
    if turnos > 0 {
        return Err(format!(
            "No se puede eliminar: tiene {turnos} turno(s) asociados. Desactívalo en su lugar."
        ));
    }
    let res = sqlx::query("DELETE FROM profesionales WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Profesional no encontrado.".into());
    }
    tx.commit().await.map_err(err)?;
    Ok(())
}

// ---------- horarios ----------

pub async fn listar_horarios(
    pool: &SqlitePool,
    profesional_id: i64,
) -> Result<Vec<Horario>, String> {
    sqlx::query_as::<_, Horario>(
        "SELECT id, profesional_id, dia_semana, hora_inicio, hora_fin
         FROM horarios
         WHERE profesional_id = ?
         ORDER BY dia_semana, hora_inicio",
    )
    .bind(profesional_id)
    .fetch_all(pool)
    .await
    .map_err(err)
}

/// Reemplaza toda la grilla de horarios de un profesional (borra y reinserta).
pub async fn reemplazar_horarios(
    pool: &SqlitePool,
    profesional_id: i64,
    horarios: &[HorarioInput],
) -> Result<(), String> {
    if !existe_profesional(pool, profesional_id).await? {
        return Err("Profesional no encontrado.".into());
    }
    for h in horarios {
        validar_horario(h)?;
    }
    validar_solapes(horarios)?;

    let mut tx = pool.begin().await.map_err(err)?;
    sqlx::query("DELETE FROM horarios WHERE profesional_id = ?")
        .bind(profesional_id)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    for h in horarios {
        sqlx::query(
            "INSERT INTO horarios (profesional_id, dia_semana, hora_inicio, hora_fin)
             VALUES (?, ?, ?, ?)",
        )
        .bind(profesional_id)
        .bind(h.dia_semana)
        .bind(&h.hora_inicio)
        .bind(&h.hora_fin)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    }
    tx.commit().await.map_err(err)?;
    Ok(())
}

// ---------- servicios ----------

pub async fn listar_servicios(
    pool: &SqlitePool,
    incluir_inactivos: bool,
) -> Result<Vec<Servicio>, String> {
    let sql = if incluir_inactivos {
        "SELECT id, nombre, duracion_min, activo FROM servicios ORDER BY nombre COLLATE NOCASE"
    } else {
        "SELECT id, nombre, duracion_min, activo FROM servicios
         WHERE activo = 1 ORDER BY nombre COLLATE NOCASE"
    };
    sqlx::query_as::<_, Servicio>(sql)
        .fetch_all(pool)
        .await
        .map_err(err)
}

pub async fn crear_servicio(
    pool: &SqlitePool,
    nombre: &str,
    duracion_min: i64,
) -> Result<Servicio, String> {
    validar_nombre(nombre)?;
    validar_duracion(duracion_min)?;
    let nombre = nombre.trim();
    let repetidos: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM servicios WHERE LOWER(nombre) = LOWER(?) AND id <> -1",
    )
    .bind(nombre)
    .fetch_one(pool)
    .await
    .map_err(err)?;
    if repetidos > 0 {
        return Err(format!("Ya existe un servicio llamado \"{nombre}\"."));
    }
    sqlx::query_as::<_, Servicio>(
        "INSERT INTO servicios (nombre, duracion_min)
         VALUES (?, ?)
         RETURNING id, nombre, duracion_min, activo",
    )
    .bind(nombre)
    .bind(duracion_min)
    .fetch_one(pool)
    .await
    .map_err(err)
}

pub async fn actualizar_servicio(
    pool: &SqlitePool,
    id: i64,
    nombre: &str,
    duracion_min: i64,
    activo: bool,
) -> Result<(), String> {
    validar_nombre(nombre)?;
    validar_duracion(duracion_min)?;
    let nombre = nombre.trim();
    let repetidos: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM servicios WHERE LOWER(nombre) = LOWER(?) AND id <> ?",
    )
    .bind(nombre)
    .bind(id)
    .fetch_one(pool)
    .await
    .map_err(err)?;
    if repetidos > 0 {
        return Err(format!("Ya existe otro servicio llamado \"{nombre}\"."));
    }
    let res =
        sqlx::query("UPDATE servicios SET nombre = ?, duracion_min = ?, activo = ? WHERE id = ?")
            .bind(nombre)
            .bind(duracion_min)
            .bind(activo)
            .bind(id)
            .execute(pool)
            .await
            .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Servicio no encontrado.".into());
    }
    Ok(())
}

pub async fn eliminar_servicio(pool: &SqlitePool, id: i64) -> Result<(), String> {
    // COUNT + DELETE en la misma transacción: nada puede insertarse en el medio
    let mut tx = pool.begin().await.map_err(err)?;
    let turnos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM turnos WHERE servicio_id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(err)?;
    if turnos > 0 {
        return Err(format!(
            "No se puede eliminar: tiene {turnos} turno(s) asociados. Desactívalo en su lugar."
        ));
    }
    let res = sqlx::query("DELETE FROM servicios WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Servicio no encontrado.".into());
    }
    tx.commit().await.map_err(err)?;
    Ok(())
}

fn validar_duracion(min: i64) -> Result<(), String> {
    if !(5..=720).contains(&min) {
        return Err("La duración debe estar entre 5 y 720 minutos.".into());
    }
    Ok(())
}

// ---------- commands de Tauri ----------

#[tauri::command]
pub async fn profesional_listar(
    state: tauri::State<'_, DbState>,
) -> Result<Vec<Profesional>, String> {
    listar_profesionales(&state.pool).await
}

#[tauri::command]
pub async fn profesional_crear(
    state: tauri::State<'_, DbState>,
    nombre: String,
    especialidad: Option<String>,
) -> Result<Profesional, String> {
    crear_profesional(&state.pool, &nombre, especialidad.as_deref()).await
}

#[tauri::command]
pub async fn profesional_actualizar(
    state: tauri::State<'_, DbState>,
    id: i64,
    nombre: String,
    especialidad: Option<String>,
    activo: bool,
) -> Result<(), String> {
    actualizar_profesional(&state.pool, id, &nombre, especialidad.as_deref(), activo).await
}

#[tauri::command]
pub async fn profesional_eliminar(state: tauri::State<'_, DbState>, id: i64) -> Result<(), String> {
    eliminar_profesional(&state.pool, id).await
}

#[tauri::command]
pub async fn horario_listar(
    state: tauri::State<'_, DbState>,
    profesional_id: i64,
) -> Result<Vec<Horario>, String> {
    listar_horarios(&state.pool, profesional_id).await
}

#[tauri::command]
pub async fn horario_reemplazar(
    state: tauri::State<'_, DbState>,
    profesional_id: i64,
    horarios: Vec<HorarioInput>,
) -> Result<(), String> {
    reemplazar_horarios(&state.pool, profesional_id, &horarios).await
}

#[tauri::command]
pub async fn servicio_listar(
    state: tauri::State<'_, DbState>,
    incluir_inactivos: bool,
) -> Result<Vec<Servicio>, String> {
    listar_servicios(&state.pool, incluir_inactivos).await
}

#[tauri::command]
pub async fn servicio_crear(
    state: tauri::State<'_, DbState>,
    nombre: String,
    duracion_min: i64,
) -> Result<Servicio, String> {
    crear_servicio(&state.pool, &nombre, duracion_min).await
}

#[tauri::command]
pub async fn servicio_actualizar(
    state: tauri::State<'_, DbState>,
    id: i64,
    nombre: String,
    duracion_min: i64,
    activo: bool,
) -> Result<(), String> {
    actualizar_servicio(&state.pool, id, &nombre, duracion_min, activo).await
}

#[tauri::command]
pub async fn servicio_eliminar(state: tauri::State<'_, DbState>, id: i64) -> Result<(), String> {
    eliminar_servicio(&state.pool, id).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_memory_db;

    fn h(dia: i64, ini: &str, fin: &str) -> HorarioInput {
        HorarioInput {
            dia_semana: dia,
            hora_inicio: ini.into(),
            hora_fin: fin.into(),
        }
    }

    #[tokio::test]
    async fn profesional_crud_completo() {
        let pool = init_memory_db().await.unwrap();

        let p = crear_profesional(&pool, "  Ana  ", Some("Peluquería"))
            .await
            .unwrap();
        assert_eq!(p.nombre, "Ana", "debería guardar sin espacios extra");
        assert!(p.activo);

        actualizar_profesional(&pool, p.id, "Ana López", None, false)
            .await
            .unwrap();
        let todos = listar_profesionales(&pool).await.unwrap();
        assert_eq!(todos.len(), 1);
        assert_eq!(todos[0].nombre, "Ana López");
        assert_eq!(todos[0].especialidad, None);
        assert!(!todos[0].activo);

        eliminar_profesional(&pool, p.id).await.unwrap();
        assert!(listar_profesionales(&pool).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn nombre_vacio_es_rechazado() {
        let pool = init_memory_db().await.unwrap();
        assert!(crear_profesional(&pool, "   ", None).await.is_err());

        let p = crear_profesional(&pool, "Ana", None).await.unwrap();
        assert!(
            actualizar_profesional(&pool, p.id, "   ", None, true)
                .await
                .is_err(),
            "editar a nombre vacío debe rechazarse"
        );
    }

    #[tokio::test]
    async fn nombres_duplicados_y_largos_son_rechazados() {
        let pool = init_memory_db().await.unwrap();
        let p = crear_profesional(&pool, "Ana", None).await.unwrap();

        let e = crear_profesional(&pool, "  ana  ", None).await.unwrap_err();
        assert!(e.contains("Ya existe"), "error inesperado: {e}");

        crear_profesional(&pool, "Berta", None).await.unwrap();
        let e = actualizar_profesional(&pool, p.id, "berta", None, true)
            .await
            .unwrap_err();
        assert!(e.contains("otro profesional"), "error inesperado: {e}");

        // el propio nombre del profesional no cuenta como duplicado
        actualizar_profesional(&pool, p.id, "Ana", None, true)
            .await
            .unwrap();

        let largo = "X".repeat(121);
        let e = crear_profesional(&pool, &largo, None).await.unwrap_err();
        assert!(e.contains("120"), "error inesperado: {e}");

        crear_servicio(&pool, "Corte", 30).await.unwrap();
        let e = crear_servicio(&pool, "corte", 45).await.unwrap_err();
        assert!(e.contains("servicio"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn no_se_elimina_un_profesional_con_turnos() {
        let pool = init_memory_db().await.unwrap();
        let p = crear_profesional(&pool, "Ana", None).await.unwrap();
        let cid: i64 =
            sqlx::query_scalar("INSERT INTO clientes (nombre) VALUES ('Luis') RETURNING id")
                .fetch_one(&pool)
                .await
                .unwrap();
        sqlx::query(
            "INSERT INTO turnos (profesional_id, cliente_id, fecha, hora)
             VALUES (?, ?, '2026-12-20', '10:00')",
        )
        .bind(p.id)
        .bind(cid)
        .execute(&pool)
        .await
        .unwrap();

        let e = eliminar_profesional(&pool, p.id).await.unwrap_err();
        assert!(e.contains("turno"), "error inesperado: {e}");

        // desactivarlo sí debe funcionar
        actualizar_profesional(&pool, p.id, "Ana", None, false)
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn horarios_reemplaza_y_lee_ordenado() {
        let pool = init_memory_db().await.unwrap();
        let p = crear_profesional(&pool, "Ana", None).await.unwrap();

        reemplazar_horarios(
            &pool,
            p.id,
            &[
                h(6, "10:00", "14:00"),
                h(6, "09:00", "10:00"),
                h(1, "09:00", "13:00"),
            ],
        )
        .await
        .unwrap();

        let leidos = listar_horarios(&pool, p.id).await.unwrap();
        assert_eq!(leidos.len(), 3);
        assert_eq!(leidos[0].dia_semana, 1, "debe ordenar por día");
        assert_eq!(leidos[1].hora_inicio, "09:00", "y por hora de inicio");

        // reemplazar con lista vacía borra todo
        reemplazar_horarios(&pool, p.id, &[]).await.unwrap();
        assert!(listar_horarios(&pool, p.id).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn horarios_invalidos_y_solapes_son_rechazados() {
        let pool = init_memory_db().await.unwrap();
        let p = crear_profesional(&pool, "Ana", None).await.unwrap();

        let e = reemplazar_horarios(&pool, p.id, &[h(1, "10am", "11:00")])
            .await
            .unwrap_err();
        assert!(e.contains("HH:MM"), "error inesperado: {e}");

        let e = reemplazar_horarios(&pool, p.id, &[h(1, "11:00", "10:00")])
            .await
            .unwrap_err();
        assert!(e.contains("fin"), "error inesperado: {e}");

        let e = reemplazar_horarios(
            &pool,
            p.id,
            &[h(1, "09:00", "12:00"), h(1, "11:00", "13:00")],
        )
        .await
        .unwrap_err();
        assert!(e.contains("solapan"), "error inesperado: {e}");

        let e = reemplazar_horarios(&pool, 999, &[h(1, "09:00", "12:00")])
            .await
            .unwrap_err();
        assert!(e.contains("no encontrado"), "error inesperado: {e}");

        // fuera de rango: el formato solo no alcanza
        let e = reemplazar_horarios(&pool, p.id, &[h(1, "25:00", "26:00")])
            .await
            .unwrap_err();
        assert!(e.contains("HH:MM"), "error inesperado: {e}");

        let e = reemplazar_horarios(&pool, p.id, &[h(1, "10:99", "11:00")])
            .await
            .unwrap_err();
        assert!(e.contains("HH:MM"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn servicios_crud_con_validaciones() {
        let pool = init_memory_db().await.unwrap();

        let s = crear_servicio(&pool, "Corte", 30).await.unwrap();
        assert!(s.activo);
        assert!(
            crear_servicio(&pool, "Corte", 3).await.is_err(),
            "duración mínima 5"
        );
        assert!(
            crear_servicio(&pool, "", 30).await.is_err(),
            "nombre obligatorio"
        );

        actualizar_servicio(&pool, s.id, "Corte + barba", 45, false)
            .await
            .unwrap();
        let con_inactivos = listar_servicios(&pool, true).await.unwrap();
        assert_eq!(con_inactivos.len(), 1);
        assert!(!con_inactivos[0].activo);
        assert!(
            listar_servicios(&pool, false).await.unwrap().is_empty(),
            "sin inactivos no debe devolverlo"
        );

        eliminar_servicio(&pool, s.id).await.unwrap();
        assert!(listar_servicios(&pool, true).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn no_se_elimina_un_servicio_con_turnos() {
        let pool = init_memory_db().await.unwrap();
        let p = crear_profesional(&pool, "Ana", None).await.unwrap();
        let s = crear_servicio(&pool, "Corte", 30).await.unwrap();
        let cid: i64 =
            sqlx::query_scalar("INSERT INTO clientes (nombre) VALUES ('Luis') RETURNING id")
                .fetch_one(&pool)
                .await
                .unwrap();
        sqlx::query(
            "INSERT INTO turnos (profesional_id, cliente_id, servicio_id, fecha, hora)
             VALUES (?, ?, ?, '2026-12-20', '10:00')",
        )
        .bind(p.id)
        .bind(cid)
        .bind(s.id)
        .execute(&pool)
        .await
        .unwrap();

        let e = eliminar_servicio(&pool, s.id).await.unwrap_err();
        assert!(e.contains("turno"), "error inesperado: {e}");
    }
}

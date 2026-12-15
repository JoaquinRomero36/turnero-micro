use sqlx::SqlitePool;

use crate::DbState;
use crate::models::{
    Cliente, Horario, HorarioInput, PanelResumen, Profesional, Recordatorio, RecordatorioInput,
    Servicio, TurnoDetalle, TurnoInput,
};

pub const DIAS: [&str; 7] = [
    "domingo",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado",
];

/// En plural para mensajes: "no atiende los domingos", "los lunes", etc.
const DIAS_PLURAL: [&str; 7] = [
    "domingos",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábados",
];

const MAX_NOMBRE: usize = 120;
const MAX_ESPECIALIDAD: usize = 80;
const MAX_TELEFONO: usize = 40;
const MAX_EMAIL: usize = 254;
const MAX_NOTAS_CLIENTE: usize = 1000;
const MAX_NOTAS_TURNO: usize = 500;
const MAX_MOTIVO_CANCELACION: usize = 300;
const MAX_MENSAJE_RECORDATORIO: usize = 500;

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
    if nombre.chars().count() > MAX_NOMBRE {
        return Err(format!(
            "El nombre no puede superar los {MAX_NOMBRE} caracteres."
        ));
    }
    Ok(())
}

/// Valida el largo de un campo de texto opcional (se mide ya recortado).
fn validar_largo_opcional(valor: Option<&str>, campo: &str, max: usize) -> Result<(), String> {
    if let Some(v) = valor {
        if v.trim().chars().count() > max {
            return Err(format!("{campo} no puede superar los {max} caracteres."));
        }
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

/// ¿Ya existe un registro con ese nombre (sin distinguir mayúsculas ni acentos)?
/// Se compara en Rust porque LOWER/COLLATE NOCASE de SQLite solo cubre ASCII.
async fn nombre_repetido(
    pool: &SqlitePool,
    tabla: &str,
    nombre: &str,
    excluir_id: i64,
) -> Result<bool, String> {
    let nombres: Vec<String> =
        sqlx::query_scalar(&format!("SELECT nombre FROM {tabla} WHERE id <> ?"))
            .bind(excluir_id)
            .fetch_all(pool)
            .await
            .map_err(err)?;
    let buscado = nombre.trim().to_lowercase();
    Ok(nombres.iter().any(|n| n.trim().to_lowercase() == buscado))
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
    validar_largo_opcional(especialidad, "La especialidad", MAX_ESPECIALIDAD)?;
    let nombre = nombre.trim();
    if nombre_repetido(pool, "profesionales", nombre, -1).await? {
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
    validar_largo_opcional(especialidad, "La especialidad", MAX_ESPECIALIDAD)?;
    let nombre = nombre.trim();
    if nombre_repetido(pool, "profesionales", nombre, id).await? {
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
    if nombre_repetido(pool, "servicios", nombre, -1).await? {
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
    if nombre_repetido(pool, "servicios", nombre, id).await? {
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

// ---------- fechas (sin chrono: validación manual) ----------

fn es_bisiesto(anio: i32) -> bool {
    (anio % 4 == 0 && anio % 100 != 0) || anio % 400 == 0
}

fn dias_del_mes(anio: i32, mes: u32) -> u32 {
    match mes {
        2 if es_bisiesto(anio) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

/// Fecha real en formato YYYY-MM-DD (rechaza 2026-02-30, 2026-13-01, etc.).
fn validar_fecha(f: &str) -> Result<(), String> {
    let b = f.as_bytes();
    let formato_ok = b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && (0..4)
            .chain(5..7)
            .chain(8..10)
            .all(|i| b[i].is_ascii_digit());
    if !formato_ok {
        return Err("La fecha debe tener formato AAAA-MM-DD (ej: 2026-12-14).".into());
    }
    let anio: i32 = f[..4].parse().unwrap_or(0);
    let mes: u32 = f[5..7].parse().unwrap_or(0);
    let dia: u32 = f[8..10].parse().unwrap_or(0);
    if !(1900..=2100).contains(&anio) || mes == 0 || mes > 12 {
        return Err(format!("\"{f}\" no es una fecha válida."));
    }
    if dia == 0 || dia > dias_del_mes(anio, mes) {
        return Err(format!("\"{f}\" no es una fecha válida."));
    }
    Ok(())
}

/// Días desde una época arbitraria (algoritmo civil de Hinnant), para medir rangos.
/// Recibe una fecha ya validada con `validar_fecha`.
fn fecha_a_dias(f: &str) -> i64 {
    let anio: i64 = f[..4].parse().unwrap_or(0);
    let mes: i64 = f[5..7].parse().unwrap_or(1);
    let dia: i64 = f[8..10].parse().unwrap_or(1);
    let y = if mes <= 2 { anio - 1 } else { anio };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let doy = (153 * (if mes > 2 { mes - 3 } else { mes + 9 }) + 2) / 5 + dia - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe
}

/// Fecha y hora reales en formato "YYYY-MM-DD HH:MM".
fn validar_fecha_hora(fecha_hora: &str) -> Result<(), String> {
    if fecha_hora.len() != 16 || fecha_hora.as_bytes().get(10) != Some(&b' ') {
        return Err(
            "La fecha y hora debe tener formato AAAA-MM-DD HH:MM (ej: 2026-12-14 09:45).".into(),
        );
    }
    validar_fecha(&fecha_hora[..10])?;
    if !es_hora_valida(&fecha_hora[11..]) {
        return Err("La hora del recordatorio debe ser HH:MM válida (00:00 a 23:59).".into());
    }
    Ok(())
}

/// Día de la semana de una fecha ya válida: 0 = domingo … 6 = sábado.
/// (Sakamoto — sin dependencias.)
fn dia_semana(fecha: &str) -> i64 {
    let anio: i32 = fecha[..4].parse().unwrap_or(0);
    let mes: i32 = fecha[5..7].parse().unwrap_or(1);
    let dia: i32 = fecha[8..10].parse().unwrap_or(1);
    let t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 1, 4];
    let anio = if mes < 3 { anio - 1 } else { anio };
    ((anio + anio / 4 - anio / 100 + anio / 400 + t[(mes - 1) as usize] + dia) % 7) as i64
}

/// Minutos desde 00:00, o None si la hora no es válida.
fn a_minutos(hhmm: &str) -> Option<i64> {
    if !es_hora_valida(hhmm) {
        return None;
    }
    let h: i64 = hhmm[..2].parse().ok()?;
    let m: i64 = hhmm[3..].parse().ok()?;
    Some(h * 60 + m)
}

fn a_hhmm(min: i64) -> String {
    format!("{:02}:{:02}", min / 60, min % 60)
}

/// Duración efectiva de un turno (servicio o 30 min por defecto).
async fn duracion_turno(pool: &SqlitePool, servicio_id: Option<i64>) -> Result<i64, String> {
    match servicio_id {
        None => Ok(30),
        Some(sid) => {
            let d: Option<i64> =
                sqlx::query_scalar("SELECT duracion_min FROM servicios WHERE id = ?")
                    .bind(sid)
                    .fetch_optional(pool)
                    .await
                    .map_err(err)?;
            d.ok_or_else(|| "Servicio no encontrado.".into())
        }
    }
}

/// Rechaza servicios inactivos para turnos nuevos. Al reprogramar un turno
/// existente se permite conservar el servicio que ya tenía asignado.
async fn validar_servicio_activo(
    pool: &SqlitePool,
    servicio_id: Option<i64>,
    excluir: Option<i64>,
) -> Result<(), String> {
    let Some(sid) = servicio_id else {
        return Ok(());
    };
    let servicio: Option<(String, bool)> =
        sqlx::query_as("SELECT nombre, activo FROM servicios WHERE id = ?")
            .bind(sid)
            .fetch_optional(pool)
            .await
            .map_err(err)?;
    let (nombre, activo) = servicio.ok_or("Servicio no encontrado.")?;
    if activo {
        return Ok(());
    }
    if let Some(id_turno) = excluir {
        let actual: Option<Option<i64>> =
            sqlx::query_scalar("SELECT servicio_id FROM turnos WHERE id = ?")
                .bind(id_turno)
                .fetch_optional(pool)
                .await
                .map_err(err)?;
        if actual.flatten() == Some(sid) {
            return Ok(());
        }
    }
    Err(format!(
        "{nombre} está inactivo: no se puede usar en turnos nuevos."
    ))
}

// ---------- clientes ----------

const CLIENTE_SQL: &str = "SELECT c.id, c.nombre, c.telefono, c.email, c.notas,
        (SELECT COUNT(*) FROM turnos t WHERE t.cliente_id = c.id) AS turnos
     FROM clientes c";

async fn obtener_cliente(pool: &SqlitePool, id: i64) -> Result<Cliente, String> {
    sqlx::query_as::<_, Cliente>(&format!("{CLIENTE_SQL} WHERE c.id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(err)?
        .ok_or_else(|| "Cliente no encontrado.".into())
}

fn normalizar_contacto(v: Option<&str>) -> Option<String> {
    v.map(str::trim).filter(|s| !s.is_empty()).map(String::from)
}

fn validar_email(email: Option<&str>) -> Result<(), String> {
    let Some(e) = email.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(());
    };
    if e.chars().count() > MAX_EMAIL {
        return Err(format!(
            "El email no puede superar los {MAX_EMAIL} caracteres."
        ));
    }
    let invalido = || format!("\"{e}\" no es un email válido.");
    if e.chars().any(char::is_whitespace) {
        return Err(invalido());
    }
    let mut partes = e.split('@');
    let local = partes.next().unwrap_or("");
    let dominio = partes.next().unwrap_or("");
    if local.is_empty()
        || dominio.is_empty()
        || partes.next().is_some()
        || local.starts_with('.')
        || local.ends_with('.')
        || local.contains("..")
        || !dominio.contains('.')
        || dominio.starts_with('.')
        || dominio.ends_with('.')
        || dominio.contains("..")
    {
        return Err(invalido());
    }
    Ok(())
}

pub async fn listar_clientes(
    pool: &SqlitePool,
    busqueda: Option<&str>,
) -> Result<Vec<Cliente>, String> {
    let texto = busqueda.map(str::trim).filter(|s| !s.is_empty());
    match texto {
        None => {
            sqlx::query_as::<_, Cliente>(&format!("{CLIENTE_SQL} ORDER BY c.nombre COLLATE NOCASE"))
                .fetch_all(pool)
                .await
                .map_err(err)
        }
        Some(t) => {
            // escape de comodines: el usuario no debe poder usar % o _
            let pat = format!(
                "%{}%",
                t.replace('\\', "\\\\")
                    .replace('%', "\\%")
                    .replace('_', "\\_")
            );
            sqlx::query_as::<_, Cliente>(&format!(
                "{CLIENTE_SQL}
                 WHERE c.nombre LIKE ? ESCAPE '\\'
                    OR COALESCE(c.telefono, '') LIKE ? ESCAPE '\\'
                    OR COALESCE(c.email, '') LIKE ? ESCAPE '\\'
                 ORDER BY c.nombre COLLATE NOCASE"
            ))
            .bind(&pat)
            .bind(&pat)
            .bind(&pat)
            .fetch_all(pool)
            .await
            .map_err(err)
        }
    }
}

pub async fn crear_cliente(
    pool: &SqlitePool,
    nombre: &str,
    telefono: Option<&str>,
    email: Option<&str>,
    notas: Option<&str>,
) -> Result<Cliente, String> {
    validar_nombre(nombre)?;
    validar_largo_opcional(telefono, "El teléfono", MAX_TELEFONO)?;
    validar_email(email)?;
    validar_largo_opcional(notas, "Las notas", MAX_NOTAS_CLIENTE)?;
    let res =
        sqlx::query("INSERT INTO clientes (nombre, telefono, email, notas) VALUES (?, ?, ?, ?)")
            .bind(nombre.trim())
            .bind(normalizar_contacto(telefono))
            .bind(normalizar_contacto(email))
            .bind(normalizar_contacto(notas))
            .execute(pool)
            .await
            .map_err(err)?;
    obtener_cliente(pool, res.last_insert_rowid()).await
}

pub async fn actualizar_cliente(
    pool: &SqlitePool,
    id: i64,
    nombre: &str,
    telefono: Option<&str>,
    email: Option<&str>,
    notas: Option<&str>,
) -> Result<Cliente, String> {
    validar_nombre(nombre)?;
    validar_largo_opcional(telefono, "El teléfono", MAX_TELEFONO)?;
    validar_email(email)?;
    validar_largo_opcional(notas, "Las notas", MAX_NOTAS_CLIENTE)?;
    let res = sqlx::query(
        "UPDATE clientes SET nombre = ?, telefono = ?, email = ?, notas = ? WHERE id = ?",
    )
    .bind(nombre.trim())
    .bind(normalizar_contacto(telefono))
    .bind(normalizar_contacto(email))
    .bind(normalizar_contacto(notas))
    .bind(id)
    .execute(pool)
    .await
    .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Cliente no encontrado.".into());
    }
    obtener_cliente(pool, id).await
}

pub async fn eliminar_cliente(pool: &SqlitePool, id: i64) -> Result<(), String> {
    // COUNT + DELETE en la misma transacción: nada puede insertarse en el medio
    let mut tx = pool.begin().await.map_err(err)?;
    let turnos: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM turnos WHERE cliente_id = ?")
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(err)?;
    if turnos > 0 {
        return Err(format!(
            "No se puede eliminar: tiene {turnos} turno(s) asociados. El cliente se conserva en el historial."
        ));
    }
    let res = sqlx::query("DELETE FROM clientes WHERE id = ?")
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Cliente no encontrado.".into());
    }
    tx.commit().await.map_err(err)?;
    Ok(())
}

// ---------- turnos: disponibilidad ----------

/// Valida un turno contra horario semanal y solapes. Devuelve la duración.
/// `excluir` permite reprogramar un turno sin chocar consigo mismo.
async fn validar_turno(
    pool: &SqlitePool,
    turno: &TurnoInput,
    excluir: Option<i64>,
) -> Result<i64, String> {
    validar_fecha(&turno.fecha)?;
    let inicio = a_minutos(&turno.hora).ok_or("La hora debe ser HH:MM válida (00:00 a 23:59).")?;

    let prof: Option<(String, bool)> =
        sqlx::query_as("SELECT nombre, activo FROM profesionales WHERE id = ?")
            .bind(turno.profesional_id)
            .fetch_optional(pool)
            .await
            .map_err(err)?;
    let (nombre_prof, activo) = prof.ok_or("Profesional no encontrado.")?;
    if !activo {
        return Err(format!(
            "{nombre_prof} está inactivo: no puede recibir turnos nuevos."
        ));
    }

    let clientes: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM clientes WHERE id = ?")
        .bind(turno.cliente_id)
        .fetch_one(pool)
        .await
        .map_err(err)?;
    if clientes == 0 {
        return Err("Cliente no encontrado.".into());
    }

    validar_servicio_activo(pool, turno.servicio_id, excluir).await?;
    let dur = duracion_turno(pool, turno.servicio_id).await?;
    validar_duracion(dur)?;
    let fin = inicio + dur;
    if fin > 1440 {
        return Err(format!(
            "El turno ({dur} min desde {}) terminaría después de las 24:00: elegí una hora anterior.",
            turno.hora
        ));
    }

    // horario semanal del profesional ese día
    let dia = dia_semana(&turno.fecha);
    let bloques: Vec<(String, String)> = sqlx::query_as(
        "SELECT hora_inicio, hora_fin FROM horarios WHERE profesional_id = ? AND dia_semana = ?",
    )
    .bind(turno.profesional_id)
    .bind(dia)
    .fetch_all(pool)
    .await
    .map_err(err)?;
    if bloques.is_empty() {
        return Err(format!(
            "{nombre_prof} no atiende los {}.",
            DIAS_PLURAL[dia as usize]
        ));
    }
    let cabe = bloques.iter().any(|(ini, fin_bloque)| {
        a_minutos(ini).is_some_and(|i| i <= inicio)
            && a_minutos(fin_bloque).is_some_and(|f| fin <= f)
    });
    if !cabe {
        let mut rango = String::new();
        for (i, (ini, f)) in bloques.iter().enumerate() {
            if i > 0 {
                rango.push_str(" y ");
            }
            rango.push_str(&format!("{ini} a {f}"));
        }
        return Err(format!(
            "Los {} {nombre_prof} atiende de {rango}; un turno de {dur} min desde {} no cabe en ese horario.",
            DIAS_PLURAL[dia as usize], turno.hora
        ));
    }

    // solapes con otros turnos del mismo profesional ese día (los cancelados no ocupan)
    let existentes: Vec<(String, Option<i64>)> = sqlx::query_as(
        "SELECT hora, servicio_id FROM turnos
         WHERE profesional_id = ? AND fecha = ? AND estado <> 'cancelado'
           AND (? IS NULL OR id <> ?)",
    )
    .bind(turno.profesional_id)
    .bind(&turno.fecha)
    .bind(excluir)
    .bind(excluir)
    .fetch_all(pool)
    .await
    .map_err(err)?;
    for (hora_existente, sid) in existentes {
        let dur_ex = duracion_turno(pool, sid).await?;
        let ini_ex = a_minutos(&hora_existente).unwrap_or(0);
        let fin_ex = ini_ex + dur_ex;
        if ini_ex < fin && inicio < fin_ex {
            return Err(format!(
                "Horario ocupado: {nombre_prof} ya tiene un turno de {hora_existente} a {} ese día.",
                a_hhmm(fin_ex)
            ));
        }
    }

    Ok(dur)
}

// ---------- turnos ----------

const TURNO_SQL: &str = "SELECT t.id, t.profesional_id, p.nombre AS profesional,
        t.cliente_id, c.nombre AS cliente, c.telefono AS cliente_telefono,
        t.servicio_id, s.nombre AS servicio, s.duracion_min,
        t.fecha, t.hora, t.estado, t.motivo_cancelacion, t.notas
     FROM turnos t
     JOIN profesionales p ON p.id = t.profesional_id
     JOIN clientes c ON c.id = t.cliente_id
     LEFT JOIN servicios s ON s.id = t.servicio_id";

async fn obtener_turno(pool: &SqlitePool, id: i64) -> Result<TurnoDetalle, String> {
    sqlx::query_as::<_, TurnoDetalle>(&format!("{TURNO_SQL} WHERE t.id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(err)?
        .ok_or_else(|| "Turno no encontrado.".into())
}

pub async fn listar_turnos(pool: &SqlitePool, fecha: &str) -> Result<Vec<TurnoDetalle>, String> {
    validar_fecha(fecha)?;
    sqlx::query_as::<_, TurnoDetalle>(&format!(
        "{TURNO_SQL} WHERE t.fecha = ? ORDER BY t.hora, t.id"
    ))
    .bind(fecha)
    .fetch_all(pool)
    .await
    .map_err(err)
}

/// Días máximos que puede abarcar una consulta de rango (el almanaque usa 35).
pub const MAX_DIAS_RANGO: i64 = 370;

/// Turnos entre dos fechas inclusive (incluye cancelados), ordenados por fecha y hora.
/// Los usa el almanaque para marcar los días con turnos y mostrar el detalle.
pub async fn listar_turnos_rango(
    pool: &SqlitePool,
    desde: &str,
    hasta: &str,
) -> Result<Vec<TurnoDetalle>, String> {
    validar_fecha(desde)?;
    validar_fecha(hasta)?;
    if desde > hasta {
        return Err("La fecha de inicio no puede ser posterior a la fecha de fin.".into());
    }
    let dias = fecha_a_dias(hasta) - fecha_a_dias(desde) + 1;
    if dias > MAX_DIAS_RANGO {
        return Err(format!(
            "El rango no puede superar los {MAX_DIAS_RANGO} días."
        ));
    }
    sqlx::query_as::<_, TurnoDetalle>(&format!(
        "{TURNO_SQL} WHERE t.fecha >= ? AND t.fecha <= ? ORDER BY t.fecha, t.hora, t.id"
    ))
    .bind(desde)
    .bind(hasta)
    .fetch_all(pool)
    .await
    .map_err(err)
}

/// Próximos turnos desde una fecha (sin cancelados), para vincular recordatorios.
pub async fn listar_turnos_proximos(
    pool: &SqlitePool,
    desde: &str,
) -> Result<Vec<TurnoDetalle>, String> {
    validar_fecha(desde)?;
    sqlx::query_as::<_, TurnoDetalle>(&format!(
        "{TURNO_SQL} WHERE t.fecha >= ? AND t.estado <> 'cancelado'
         ORDER BY t.fecha, t.hora, t.id LIMIT 200"
    ))
    .bind(desde)
    .fetch_all(pool)
    .await
    .map_err(err)
}

pub async fn crear_turno(pool: &SqlitePool, turno: &TurnoInput) -> Result<TurnoDetalle, String> {
    validar_largo_opcional(
        turno.notas.as_deref(),
        "Las notas del turno",
        MAX_NOTAS_TURNO,
    )?;
    validar_turno(pool, turno, None).await?;
    let res = sqlx::query(
        "INSERT INTO turnos (profesional_id, cliente_id, servicio_id, fecha, hora, notas)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(turno.profesional_id)
    .bind(turno.cliente_id)
    .bind(turno.servicio_id)
    .bind(&turno.fecha)
    .bind(&turno.hora)
    .bind(normalizar_contacto(turno.notas.as_deref()))
    .execute(pool)
    .await
    .map_err(err)?;
    obtener_turno(pool, res.last_insert_rowid()).await
}

pub async fn actualizar_turno(
    pool: &SqlitePool,
    id: i64,
    turno: &TurnoInput,
) -> Result<TurnoDetalle, String> {
    let estado: Option<String> = sqlx::query_scalar("SELECT estado FROM turnos WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(err)?;
    let estado = estado.ok_or("Turno no encontrado.")?;
    if estado == "atendido" {
        return Err("No se puede reprogramar un turno ya atendido.".into());
    }
    if estado == "cancelado" {
        return Err("El turno está cancelado: primero reactivalo y después reprogramalo.".into());
    }
    validar_largo_opcional(
        turno.notas.as_deref(),
        "Las notas del turno",
        MAX_NOTAS_TURNO,
    )?;
    validar_turno(pool, turno, Some(id)).await?;
    let res = sqlx::query(
        "UPDATE turnos SET profesional_id = ?, cliente_id = ?, servicio_id = ?,
                fecha = ?, hora = ?, notas = ?, actualizado_en = datetime('now')
         WHERE id = ?",
    )
    .bind(turno.profesional_id)
    .bind(turno.cliente_id)
    .bind(turno.servicio_id)
    .bind(&turno.fecha)
    .bind(&turno.hora)
    .bind(normalizar_contacto(turno.notas.as_deref()))
    .bind(id)
    .execute(pool)
    .await
    .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Turno no encontrado.".into());
    }
    obtener_turno(pool, id).await
}

pub const ESTADOS_TURNO: [&str; 5] = [
    "pendiente",
    "confirmado",
    "atendido",
    "cancelado",
    "ausente",
];

/// Fecha local de hoy (YYYY-MM-DD) según SQLite, para reglas que dependen del día.
async fn fecha_hoy_local(pool: &SqlitePool) -> Result<String, String> {
    sqlx::query_scalar::<_, String>("SELECT date('now', 'localtime')")
        .fetch_one(pool)
        .await
        .map_err(err)
}

pub async fn cambiar_estado_turno(
    pool: &SqlitePool,
    id: i64,
    estado: &str,
    motivo: Option<&str>,
) -> Result<(), String> {
    let hoy = fecha_hoy_local(pool).await?;
    aplicar_cambio_estado(pool, id, estado, motivo, &hoy).await
}

/// Aplica un cambio de estado tomando `hoy` como fecha local (testeable sin reloj real).
async fn aplicar_cambio_estado(
    pool: &SqlitePool,
    id: i64,
    estado: &str,
    motivo: Option<&str>,
    hoy: &str,
) -> Result<(), String> {
    if !ESTADOS_TURNO.contains(&estado) {
        return Err(format!("Estado inválido: \"{estado}\"."));
    }
    let motivo = motivo.map(str::trim).filter(|s| !s.is_empty());
    validar_largo_opcional(
        motivo,
        "El motivo de la cancelación",
        MAX_MOTIVO_CANCELACION,
    )?;
    // el motivo solo se guarda (y se exige) al cancelar
    let motivo = if estado == "cancelado" {
        Some(motivo.ok_or("Indicá el motivo de la cancelación.")?)
    } else {
        None
    };

    let actual: Option<(String, String)> =
        sqlx::query_as("SELECT estado, fecha FROM turnos WHERE id = ?")
            .bind(id)
            .fetch_optional(pool)
            .await
            .map_err(err)?;
    let (estado_actual, fecha) = actual.ok_or("Turno no encontrado.")?;

    if estado_actual == "atendido" && estado != "atendido" {
        return Err("Un turno ya atendido no se puede modificar.".into());
    }
    if estado_actual == "cancelado" && estado != "pendiente" {
        return Err("El turno está cancelado: solo se puede reactivar.".into());
    }
    // solo se puede marcar como atendido el mismo día en que está agendado
    if estado == "atendido" && estado_actual != "atendido" && fecha != hoy {
        return Err(
            "Solo se puede marcar como atendido un turno el mismo día en que está agendado.".into(),
        );
    }
    if estado_actual == "cancelado" && estado == "pendiente" {
        // reactivar vuelve a ocupar el horario: revalidar disponibilidad
        let (profesional_id, cliente_id, servicio_id, fecha, hora, notas): (
            i64,
            i64,
            Option<i64>,
            String,
            String,
            Option<String>,
        ) = sqlx::query_as(
            "SELECT profesional_id, cliente_id, servicio_id, fecha, hora, notas
             FROM turnos WHERE id = ?",
        )
        .bind(id)
        .fetch_one(pool)
        .await
        .map_err(err)?;
        let input = TurnoInput {
            profesional_id,
            cliente_id,
            servicio_id,
            fecha,
            hora,
            notas,
        };
        validar_turno(pool, &input, Some(id)).await?;
    }

    let res = sqlx::query(
        "UPDATE turnos SET estado = ?, motivo_cancelacion = ?, actualizado_en = datetime('now')
         WHERE id = ?",
    )
    .bind(estado)
    .bind(motivo)
    .bind(id)
    .execute(pool)
    .await
    .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Turno no encontrado.".into());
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

#[tauri::command]
pub async fn cliente_listar(
    state: tauri::State<'_, DbState>,
    busqueda: Option<String>,
) -> Result<Vec<Cliente>, String> {
    listar_clientes(&state.pool, busqueda.as_deref()).await
}

#[tauri::command]
pub async fn cliente_crear(
    state: tauri::State<'_, DbState>,
    nombre: String,
    telefono: Option<String>,
    email: Option<String>,
    notas: Option<String>,
) -> Result<Cliente, String> {
    crear_cliente(
        &state.pool,
        &nombre,
        telefono.as_deref(),
        email.as_deref(),
        notas.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn cliente_actualizar(
    state: tauri::State<'_, DbState>,
    id: i64,
    nombre: String,
    telefono: Option<String>,
    email: Option<String>,
    notas: Option<String>,
) -> Result<Cliente, String> {
    actualizar_cliente(
        &state.pool,
        id,
        &nombre,
        telefono.as_deref(),
        email.as_deref(),
        notas.as_deref(),
    )
    .await
}

#[tauri::command]
pub async fn cliente_eliminar(state: tauri::State<'_, DbState>, id: i64) -> Result<(), String> {
    eliminar_cliente(&state.pool, id).await
}

#[tauri::command]
pub async fn turno_listar(
    state: tauri::State<'_, DbState>,
    fecha: String,
) -> Result<Vec<TurnoDetalle>, String> {
    listar_turnos(&state.pool, &fecha).await
}

#[tauri::command]
pub async fn turno_rango(
    state: tauri::State<'_, DbState>,
    desde: String,
    hasta: String,
) -> Result<Vec<TurnoDetalle>, String> {
    listar_turnos_rango(&state.pool, &desde, &hasta).await
}

#[tauri::command]
pub async fn turno_proximos(
    state: tauri::State<'_, DbState>,
    desde: String,
) -> Result<Vec<TurnoDetalle>, String> {
    listar_turnos_proximos(&state.pool, &desde).await
}

#[tauri::command]
pub async fn turno_crear(
    state: tauri::State<'_, DbState>,
    turno: TurnoInput,
) -> Result<TurnoDetalle, String> {
    crear_turno(&state.pool, &turno).await
}

#[tauri::command]
pub async fn turno_actualizar(
    state: tauri::State<'_, DbState>,
    id: i64,
    turno: TurnoInput,
) -> Result<TurnoDetalle, String> {
    actualizar_turno(&state.pool, id, &turno).await
}

#[tauri::command]
pub async fn turno_cambiar_estado(
    state: tauri::State<'_, DbState>,
    id: i64,
    estado: String,
    motivo: Option<String>,
) -> Result<(), String> {
    cambiar_estado_turno(&state.pool, id, &estado, motivo.as_deref()).await
}

/// Chequeo de disponibilidad sin guardar (la agenda lo llama mientras se edita).
#[tauri::command]
pub async fn turno_verificar(
    state: tauri::State<'_, DbState>,
    turno: TurnoInput,
    excluir_id: Option<i64>,
) -> Result<(), String> {
    validar_turno(&state.pool, &turno, excluir_id)
        .await
        .map(|_| ())
}

// ---------- recordatorios ----------

/// Lista recordatorios pendientes (enviado = 0) con datos del turno vinculado.
pub async fn listar_recordatorios_pendientes(
    pool: &SqlitePool,
) -> Result<Vec<Recordatorio>, String> {
    sqlx::query_as::<_, Recordatorio>(
        "SELECT id, turno_id, fecha_hora, mensaje, enviado, creado_en
         FROM recordatorios
         WHERE enviado = 0
         ORDER BY fecha_hora ASC, id ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(err)
}

/// Crea un recordatorio vinculado a un turno existente.
pub async fn crear_recordatorio(
    pool: &SqlitePool,
    recordatorio: &RecordatorioInput,
) -> Result<Recordatorio, String> {
    let mensaje = recordatorio.mensaje.trim();
    if mensaje.is_empty() {
        return Err("Escribí el mensaje del recordatorio.".into());
    }
    if mensaje.chars().count() > MAX_MENSAJE_RECORDATORIO {
        return Err(format!(
            "El mensaje del recordatorio no puede superar los {MAX_MENSAJE_RECORDATORIO} caracteres."
        ));
    }
    validar_fecha_hora(&recordatorio.fecha_hora)?;

    // validar que el turno exista y no esté cancelado
    let estado: Option<String> = sqlx::query_scalar("SELECT estado FROM turnos WHERE id = ?")
        .bind(recordatorio.turno_id)
        .fetch_optional(pool)
        .await
        .map_err(err)?;
    let estado = estado.ok_or("Turno no encontrado.")?;
    if estado == "cancelado" {
        return Err("El turno está cancelado: no se le pueden agregar recordatorios.".into());
    }

    let res = sqlx::query(
        "INSERT INTO recordatorios (turno_id, fecha_hora, mensaje)
         VALUES (?, ?, ?)",
    )
    .bind(recordatorio.turno_id)
    .bind(&recordatorio.fecha_hora)
    .bind(mensaje)
    .execute(pool)
    .await
    .map_err(err)?;

    sqlx::query_as::<_, Recordatorio>(
        "SELECT id, turno_id, fecha_hora, mensaje, enviado, creado_en
         FROM recordatorios WHERE id = ?",
    )
    .bind(res.last_insert_rowid())
    .fetch_one(pool)
    .await
    .map_err(err)
}

/// Marca un recordatorio como enviado.
pub async fn marcar_recordatorio_enviado(pool: &SqlitePool, id: i64) -> Result<(), String> {
    let res = sqlx::query("UPDATE recordatorios SET enviado = 1 WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await
        .map_err(err)?;
    if res.rows_affected() == 0 {
        return Err("Recordatorio no encontrado.".into());
    }
    Ok(())
}

/// Cuenta turnos de una fecha y estado dados.
async fn contar_estado_turnos(pool: &SqlitePool, hoy: &str, estado: &str) -> Result<i64, String> {
    sqlx::query_scalar("SELECT COUNT(*) FROM turnos WHERE fecha = ? AND estado = ?")
        .bind(hoy)
        .bind(estado)
        .fetch_one(pool)
        .await
        .map_err(err)
}

/// Resumen del panel: totales y conteos de turnos de hoy por estado.
pub async fn panel_resumen_inner(pool: &SqlitePool, hoy: &str) -> Result<PanelResumen, String> {
    validar_fecha(hoy)?;
    let profesionales_activos: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM profesionales WHERE activo = 1")
            .fetch_one(pool)
            .await
            .map_err(err)?;
    let clientes_totales: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM clientes")
        .fetch_one(pool)
        .await
        .map_err(err)?;
    let servicios_activos: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM servicios WHERE activo = 1")
            .fetch_one(pool)
            .await
            .map_err(err)?;

    let turnos_hoy_total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM turnos WHERE fecha = ?")
        .bind(hoy)
        .fetch_one(pool)
        .await
        .map_err(err)?;
    let turnos_hoy_pendiente = contar_estado_turnos(pool, hoy, "pendiente").await?;
    let turnos_hoy_confirmado = contar_estado_turnos(pool, hoy, "confirmado").await?;
    let turnos_hoy_atendido = contar_estado_turnos(pool, hoy, "atendido").await?;
    let turnos_hoy_cancelado = contar_estado_turnos(pool, hoy, "cancelado").await?;
    let turnos_hoy_ausente = contar_estado_turnos(pool, hoy, "ausente").await?;

    let recordatorios_pendientes: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM recordatorios WHERE enviado = 0")
            .fetch_one(pool)
            .await
            .map_err(err)?;

    Ok(PanelResumen {
        profesionales_activos,
        clientes_totales,
        servicios_activos,
        turnos_hoy_total,
        turnos_hoy_pendiente,
        turnos_hoy_confirmado,
        turnos_hoy_atendido,
        turnos_hoy_cancelado,
        turnos_hoy_ausente,
        recordatorios_pendientes,
    })
}

// ---------- commands de Tauri: recordatorios y panel ----------

#[tauri::command]
pub async fn recordatorio_listar_pendientes(
    state: tauri::State<'_, DbState>,
) -> Result<Vec<Recordatorio>, String> {
    listar_recordatorios_pendientes(&state.pool).await
}

#[tauri::command]
pub async fn recordatorio_crear(
    state: tauri::State<'_, DbState>,
    recordatorio: RecordatorioInput,
) -> Result<Recordatorio, String> {
    crear_recordatorio(&state.pool, &recordatorio).await
}

#[tauri::command]
pub async fn recordatorio_marcar_enviado(
    state: tauri::State<'_, DbState>,
    id: i64,
) -> Result<(), String> {
    marcar_recordatorio_enviado(&state.pool, id).await
}

#[tauri::command]
pub async fn panel_resumen(
    state: tauri::State<'_, DbState>,
    hoy: String,
) -> Result<PanelResumen, String> {
    panel_resumen_inner(&state.pool, &hoy).await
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

        // mayúsculas con acento también cuentan como duplicado (Unicode, no solo ASCII)
        crear_profesional(&pool, "Sofía", None).await.unwrap();
        let e = crear_profesional(&pool, "SOFÍA", None).await.unwrap_err();
        assert!(e.contains("Ya existe"), "error inesperado: {e}");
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

    // ---------- fase 3: clientes, agenda y turnos ----------

    /// Profesional con horario lun-vie 09:00-18:00 y sáb 10:00-14:00.
    async fn sembrar(pool: &SqlitePool) -> (Profesional, Cliente, Servicio) {
        let p = crear_profesional(pool, "Ana", None).await.unwrap();
        reemplazar_horarios(
            pool,
            p.id,
            &[
                h(1, "09:00", "18:00"),
                h(2, "09:00", "18:00"),
                h(3, "09:00", "18:00"),
                h(4, "09:00", "18:00"),
                h(5, "09:00", "18:00"),
                h(6, "10:00", "14:00"),
            ],
        )
        .await
        .unwrap();
        let c = crear_cliente(pool, "  Luis  ", Some("11 5555-0001"), None, None)
            .await
            .unwrap();
        let s = crear_servicio(pool, "Corte", 30).await.unwrap();
        (p, c, s)
    }

    fn turno_de(
        p: &Profesional,
        c: &Cliente,
        s: Option<&Servicio>,
        fecha: &str,
        hora: &str,
    ) -> TurnoInput {
        TurnoInput {
            profesional_id: p.id,
            cliente_id: c.id,
            servicio_id: s.map(|x| x.id),
            fecha: fecha.into(),
            hora: hora.into(),
            notas: None,
        }
    }

    #[test]
    fn fechas_validas_y_dia_de_semana() {
        assert!(validar_fecha("2026-12-14").is_ok());
        assert!(validar_fecha("2024-02-29").is_ok(), "año bisiesto");
        assert!(validar_fecha("2026-02-29").is_err(), "no bisiesto");
        assert!(validar_fecha("2026-13-01").is_err(), "mes 13");
        assert!(validar_fecha("2026-00-10").is_err(), "mes 0");
        assert!(validar_fecha("2026-12-32").is_err(), "día fuera de rango");
        assert!(validar_fecha("2026-12-1").is_err(), "formato corto");
        assert!(validar_fecha("mañana").is_err(), "texto libre");

        // 2026-12-14 es lunes, 19 sábado, 20 domingo
        assert_eq!(dia_semana("2026-12-14"), 1);
        assert_eq!(dia_semana("2026-12-19"), 6);
        assert_eq!(dia_semana("2026-12-20"), 0);
    }

    #[tokio::test]
    async fn cliente_crud_con_busqueda_y_bajas() {
        let pool = init_memory_db().await.unwrap();

        let c = crear_cliente(&pool, "  Luis  ", Some(" 11 5555-0001 "), None, None)
            .await
            .unwrap();
        assert_eq!(c.nombre, "Luis");
        assert_eq!(c.telefono.as_deref(), Some("11 5555-0001"));
        assert_eq!(c.turnos, 0);

        assert!(
            crear_cliente(&pool, "María", Some("111"), Some("mail"), None)
                .await
                .is_err(),
            "email inválido"
        );

        crear_cliente(&pool, "Carla Gómez", None, Some("carla@mail.com"), None)
            .await
            .unwrap();

        let todos = listar_clientes(&pool, None).await.unwrap();
        assert_eq!(todos.len(), 2, "orden alfabético");

        let por_tel = listar_clientes(&pool, Some("5555")).await.unwrap();
        assert_eq!(por_tel.len(), 1, "búsqueda por teléfono");
        assert_eq!(por_tel[0].nombre, "Luis");

        assert!(
            listar_clientes(&pool, Some("zzz"))
                .await
                .unwrap()
                .is_empty(),
            "sin resultados"
        );

        let actualizado = actualizar_cliente(
            &pool,
            c.id,
            "Luis Pérez",
            None,
            None,
            Some("Cliente frecuente"),
        )
        .await
        .unwrap();
        assert_eq!(actualizado.nombre, "Luis Pérez");
        assert_eq!(actualizado.notas.as_deref(), Some("Cliente frecuente"));

        eliminar_cliente(&pool, actualizado.id).await.unwrap();
        assert_eq!(listar_clientes(&pool, None).await.unwrap().len(), 1);
    }

    #[tokio::test]
    async fn turno_crea_y_lista_con_nombres_resueltos() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        let t = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        assert_eq!(t.estado, "pendiente");
        assert_eq!(t.profesional, "Ana");
        assert_eq!(t.cliente, "Luis");
        assert_eq!(t.cliente_telefono.as_deref(), Some("11 5555-0001"));
        assert_eq!(t.servicio.as_deref(), Some("Corte"));
        assert_eq!(t.duracion_min, Some(30));

        let dia = listar_turnos(&pool, "2026-12-14").await.unwrap();
        assert_eq!(dia.len(), 1);
        assert!(listar_turnos(&pool, "2026-12-15").await.unwrap().is_empty());
        assert!(listar_turnos(&pool, "2026-13-14").await.is_err());
    }

    #[tokio::test]
    async fn turno_respeta_el_horario_semanal() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        // antes de la hora de entrada
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "08:00"))
            .await
            .unwrap_err();
        assert!(e.contains("no cabe"), "error inesperado: {e}");

        // domingo: no tiene horario cargado
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-20", "10:00"))
            .await
            .unwrap_err();
        assert!(
            e.contains("no atiende los domingos"),
            "error inesperado: {e}"
        );

        // sábado atiende 10:00-14:00: 13:45 + 30 min no cabe
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-19", "13:45"))
            .await
            .unwrap_err();
        assert!(e.contains("no cabe"), "error inesperado: {e}");

        // sí cabe en el sábado
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-19", "13:00"))
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn turno_detecta_solapes() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        // 10:00-10:30 ocupado: empieza adentro
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:15"))
            .await
            .unwrap_err();
        assert!(e.contains("Horario ocupado"), "error inesperado: {e}");

        // lo pisa por atrás (09:45 + 30 = 10:15 > 10:00)
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "09:45"))
            .await
            .unwrap_err();
        assert!(e.contains("Horario ocupado"), "error inesperado: {e}");

        // justo al final: entra
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:30"))
            .await
            .unwrap();

        // otro profesional no choca con Ana
        let p2 = crear_profesional(&pool, "Berta", None).await.unwrap();
        reemplazar_horarios(&pool, p2.id, &[h(1, "09:00", "18:00")])
            .await
            .unwrap();
        crear_turno(&pool, &turno_de(&p2, &c, Some(&s), "2026-12-14", "10:15"))
            .await
            .unwrap();

        // un turno cancelado no ocupa el hueco
        let lista = listar_turnos(&pool, "2026-12-14").await.unwrap();
        let id_1000 = lista.iter().find(|t| t.hora == "10:00").unwrap().id;
        let id_1030 = lista.iter().find(|t| t.hora == "10:30").unwrap().id;

        // con ambos activos el 10:15 sigue tomado (10:15-10:45 pisa 10:30-11:00)
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:15"))
            .await
            .unwrap_err();
        assert!(e.contains("Horario ocupado"), "error inesperado: {e}");

        // cancelados, el 10:15 queda libre: ya no chocan con el de 10:00-10:30
        cambiar_estado_turno(&pool, id_1000, "cancelado", Some("el cliente avisó"))
            .await
            .unwrap();
        cambiar_estado_turno(&pool, id_1030, "cancelado", Some("reprogramado"))
            .await
            .unwrap();
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:15"))
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn turno_rechaza_fecha_hora_invalidas_y_medianoche() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-02-30", "10:00"))
            .await
            .unwrap_err();
        assert!(e.contains("fecha"), "error inesperado: {e}");

        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "25:00"))
            .await
            .unwrap_err();
        assert!(e.contains("HH:MM"), "error inesperado: {e}");

        // 23:45 + 60 min cruzaría la medianoche
        let largo = crear_servicio(&pool, "Tinte largo", 60).await.unwrap();
        let e = crear_turno(
            &pool,
            &turno_de(&p, &c, Some(&largo), "2026-12-14", "23:45"),
        )
        .await
        .unwrap_err();
        assert!(e.contains("24:00"), "error inesperado: {e}");

        // profesional o cliente inexistentes
        let mut t = turno_de(&p, &c, None, "2026-12-14", "10:00");
        t.profesional_id = 999;
        let e = crear_turno(&pool, &t).await.unwrap_err();
        assert!(e.contains("Profesional"), "error inesperado: {e}");

        let mut t = turno_de(&p, &c, None, "2026-12-14", "10:00");
        t.cliente_id = 999;
        let e = crear_turno(&pool, &t).await.unwrap_err();
        assert!(e.contains("Cliente"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn turno_reprograma_sin_chocar_consigo_mismo() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        let a = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        // guardarlo en la misma hora no debe chocar consigo mismo
        actualizar_turno(
            &pool,
            a.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"),
        )
        .await
        .unwrap();

        let b = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "12:00"))
            .await
            .unwrap();

        // mover B a 10:15 choca con A (10:00-10:30)
        let e = actualizar_turno(
            &pool,
            b.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "10:15"),
        )
        .await
        .unwrap_err();
        assert!(e.contains("Horario ocupado"), "error inesperado: {e}");

        // a 10:30 queda libre
        let movido = actualizar_turno(
            &pool,
            b.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "10:30"),
        )
        .await
        .unwrap();
        assert_eq!(movido.hora, "10:30");

        // atendido no se reprograma
        aplicar_cambio_estado(&pool, a.id, "atendido", None, "2026-12-14")
            .await
            .unwrap();
        let e = actualizar_turno(
            &pool,
            a.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "15:00"),
        )
        .await
        .unwrap_err();
        assert!(e.contains("atendido"), "error inesperado: {e}");

        // cancelado tampoco: primero se reactiva
        cambiar_estado_turno(&pool, b.id, "cancelado", Some("se mudó"))
            .await
            .unwrap();
        let e = actualizar_turno(
            &pool,
            b.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "16:00"),
        )
        .await
        .unwrap_err();
        assert!(e.contains("cancelado"), "error inesperado: {e}");

        cambiar_estado_turno(&pool, b.id, "pendiente", None)
            .await
            .unwrap();
        actualizar_turno(
            &pool,
            b.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "16:00"),
        )
        .await
        .unwrap();
    }

    #[tokio::test]
    async fn turno_estados_validos_y_cancelacion_con_motivo() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;
        let t = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        let e = cambiar_estado_turno(&pool, t.id, "volando", None)
            .await
            .unwrap_err();
        assert!(e.contains("inválido"), "error inesperado: {e}");

        let e = cambiar_estado_turno(&pool, t.id, "cancelado", None)
            .await
            .unwrap_err();
        assert!(e.contains("motivo"), "error inesperado: {e}");

        cambiar_estado_turno(&pool, t.id, "confirmado", None)
            .await
            .unwrap();
        cambiar_estado_turno(&pool, t.id, "cancelado", Some("  el cliente canceló  "))
            .await
            .unwrap();

        let dia = listar_turnos(&pool, "2026-12-14").await.unwrap();
        assert_eq!(dia[0].estado, "cancelado");
        assert_eq!(
            dia[0].motivo_cancelacion.as_deref(),
            Some("el cliente canceló"),
            "el motivo se guarda recortado"
        );

        // reactivar limpia el motivo
        cambiar_estado_turno(&pool, t.id, "pendiente", None)
            .await
            .unwrap();
        let dia = listar_turnos(&pool, "2026-12-14").await.unwrap();
        assert_eq!(dia[0].estado, "pendiente");
        assert!(dia[0].motivo_cancelacion.is_none());

        let e = cambiar_estado_turno(&pool, 999, "confirmado", None)
            .await
            .unwrap_err();
        assert!(e.contains("no encontrado"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn profesional_inactivo_no_recibe_turnos_ni_verifica() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        actualizar_profesional(&pool, p.id, "Ana", None, false)
            .await
            .unwrap();

        let t = turno_de(&p, &c, Some(&s), "2026-12-14", "10:00");
        let e = crear_turno(&pool, &t).await.unwrap_err();
        assert!(e.contains("inactivo"), "error inesperado: {e}");

        // la verificación también lo rechaza y no guarda nada
        let e = validar_turno(&pool, &t, None).await.unwrap_err();
        assert!(e.contains("inactivo"), "error inesperado: {e}");
        assert!(
            listar_turnos(&pool, "2026-12-14").await.unwrap().is_empty(),
            "verificar no debe insertar"
        );
    }

    #[tokio::test]
    async fn cliente_con_turnos_no_se_puede_eliminar() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        let lista = listar_clientes(&pool, None).await.unwrap();
        assert_eq!(lista[0].turnos, 1, "debe contar sus turnos");

        let e = eliminar_cliente(&pool, c.id).await.unwrap_err();
        assert!(e.contains("turno"), "error inesperado: {e}");

        // y un cliente inexistente
        let e = eliminar_cliente(&pool, 999).await.unwrap_err();
        assert!(e.contains("no encontrado"), "error inesperado: {e}");
    }

    // ---------- fase 4: recordatorios y panel ----------

    async fn sembrar_turno(pool: &SqlitePool) -> (Profesional, Cliente, Servicio, i64) {
        let (p, c, s) = sembrar(pool).await;
        let t = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        (p, c, s, t.id)
    }

    #[tokio::test]
    async fn recordatorio_crea_y_lista_pendientes() {
        let pool = init_memory_db().await.unwrap();
        let (_p, _c, _s, turno_id) = sembrar_turno(&pool).await;

        // inicialmente sin recordatorios
        let pendientes = listar_recordatorios_pendientes(&pool).await.unwrap();
        assert!(pendientes.is_empty());

        let r = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "Llamar al cliente para confirmar".into(),
            },
        )
        .await
        .unwrap();
        assert_eq!(r.turno_id, turno_id);
        assert_eq!(r.mensaje, "Llamar al cliente para confirmar");
        assert!(!r.enviado);

        let pendientes = listar_recordatorios_pendientes(&pool).await.unwrap();
        assert_eq!(pendientes.len(), 1);
        assert_eq!(pendientes[0].id, r.id);
    }

    #[tokio::test]
    async fn recordatorio_marcar_enviado_saca_de_pendientes() {
        let pool = init_memory_db().await.unwrap();
        let (_p, _c, _s, turno_id) = sembrar_turno(&pool).await;

        let r = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "Recordatorio".into(),
            },
        )
        .await
        .unwrap();

        marcar_recordatorio_enviado(&pool, r.id).await.unwrap();

        let pendientes = listar_recordatorios_pendientes(&pool).await.unwrap();
        assert!(pendientes.is_empty(), "debe desaparecer de pendientes");
    }

    #[tokio::test]
    async fn recordatorio_rechaza_turno_inexistente() {
        let pool = init_memory_db().await.unwrap();

        let e = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id: 999,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "Test".into(),
            },
        )
        .await
        .unwrap_err();
        assert!(e.contains("no encontrado"), "error inesperado: {e}");

        // y no debe haber creado nada
        let pendientes = listar_recordatorios_pendientes(&pool).await.unwrap();
        assert!(pendientes.is_empty());
    }

    #[tokio::test]
    async fn recordatorio_marcar_enviado_inexistente_da_error() {
        let pool = init_memory_db().await.unwrap();

        let e = marcar_recordatorio_enviado(&pool, 999).await.unwrap_err();
        assert!(e.contains("no encontrado"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn turno_proximos_lista_desde_la_fecha_sin_cancelados() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        // 14 (lun), 16 (mié) y 17 (jue) — sembrar() tiene lun-vie 09:00-18:00
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        let futuro = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-16", "11:00"))
            .await
            .unwrap();
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-17", "12:00"))
            .await
            .unwrap();

        let desde_15 = listar_turnos_proximos(&pool, "2026-12-15").await.unwrap();
        assert_eq!(desde_15.len(), 2, "solo los de hoy en adelante");
        assert_eq!(desde_15[0].id, futuro.id, "ordenados por fecha");

        // un turno cancelado no se ofrece para recordatorio
        cambiar_estado_turno(&pool, futuro.id, "cancelado", Some("no viene"))
            .await
            .unwrap();
        let desde_15 = listar_turnos_proximos(&pool, "2026-12-15").await.unwrap();
        assert_eq!(desde_15.len(), 1);

        assert!(
            listar_turnos_proximos(&pool, "mañana").await.is_err(),
            "fecha inválida"
        );
    }

    #[tokio::test]
    async fn panel_resumen_conteo_correcto() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s, turno_id) = sembrar_turno(&pool).await;

        // crear un segundo turno hoy en otro estado
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "11:00"))
            .await
            .unwrap();
        cambiar_estado_turno(&pool, turno_id, "confirmado", None)
            .await
            .unwrap();

        // crear un recordatorio pendiente
        crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "Test".into(),
            },
        )
        .await
        .unwrap();

        // desactivar al profesional para probar contados de activos
        actualizar_profesional(&pool, p.id, "Ana", None, false)
            .await
            .unwrap();

        let resumen = panel_resumen_inner(&pool, "2026-12-14").await.unwrap();

        assert_eq!(resumen.profesionales_activos, 0, "Ana está inactiva");
        assert_eq!(resumen.clientes_totales, 1);
        assert_eq!(resumen.servicios_activos, 1);
        assert_eq!(resumen.turnos_hoy_total, 2);
        assert_eq!(resumen.turnos_hoy_confirmado, 1);
        assert_eq!(resumen.turnos_hoy_pendiente, 1);
        assert_eq!(resumen.recordatorios_pendientes, 1);
    }

    // ---------- pulido: validaciones ----------

    #[tokio::test]
    async fn recordatorio_valida_mensaje_fecha_hora_y_turno_cancelado() {
        let pool = init_memory_db().await.unwrap();
        let (_p, _c, _s, turno_id) = sembrar_turno(&pool).await;

        // mensaje vacío o solo espacios
        for mensaje in ["", "   "] {
            let e = crear_recordatorio(
                &pool,
                &RecordatorioInput {
                    turno_id,
                    fecha_hora: "2026-12-14 09:45".into(),
                    mensaje: mensaje.into(),
                },
            )
            .await
            .unwrap_err();
            assert!(e.contains("mensaje"), "error inesperado: {e}");
        }

        // mensaje demasiado largo
        let e = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "x".repeat(501),
            },
        )
        .await
        .unwrap_err();
        assert!(e.contains("500"), "error inesperado: {e}");

        // fecha_hora con formato o valores inválidos
        for fh in [
            "mañana",
            "2026-12-14",
            "2026-02-30 09:45",
            "2026-12-14 25:00",
            "2026-12-14 9:45",
        ] {
            let e = crear_recordatorio(
                &pool,
                &RecordatorioInput {
                    turno_id,
                    fecha_hora: fh.into(),
                    mensaje: "Llamar".into(),
                },
            )
            .await
            .unwrap_err();
            assert!(
                e.contains("fecha") || e.contains("hora"),
                "para {fh}, error inesperado: {e}"
            );
        }

        // el mensaje se guarda recortado
        let r = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "  Llamar al cliente  ".into(),
            },
        )
        .await
        .unwrap();
        assert_eq!(r.mensaje, "Llamar al cliente");

        // un turno cancelado no admite recordatorios
        cambiar_estado_turno(&pool, turno_id, "cancelado", Some("no viene"))
            .await
            .unwrap();
        let e = crear_recordatorio(
            &pool,
            &RecordatorioInput {
                turno_id,
                fecha_hora: "2026-12-14 09:45".into(),
                mensaje: "Llamar".into(),
            },
        )
        .await
        .unwrap_err();
        assert!(e.contains("cancelado"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn panel_resumen_rechaza_fecha_invalida() {
        let pool = init_memory_db().await.unwrap();
        let e = panel_resumen_inner(&pool, "2026-13-01").await.unwrap_err();
        assert!(e.contains("fecha"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn email_y_textos_largos_son_validados() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        for email in [
            "a b@mail.com",
            "a@@mail.com",
            "a@mail",
            "a@mail.",
            ".a@mail.com",
            "a..b@mail.com",
        ] {
            assert!(
                crear_cliente(&pool, "Test", None, Some(email), None)
                    .await
                    .is_err(),
                "email inválido aceptado: {email}"
            );
        }
        // con espacios alrededor se recorta y se acepta
        let c2 = crear_cliente(
            &pool,
            "Ana 2",
            Some(" 11 5555 "),
            Some("  ana@mail.com  "),
            None,
        )
        .await
        .unwrap();
        assert_eq!(c2.email.as_deref(), Some("ana@mail.com"));

        // límites de largo de campos opcionales
        let esp_larga = "x".repeat(81);
        let e = crear_profesional(&pool, "Berta", Some(esp_larga.as_str()))
            .await
            .unwrap_err();
        assert!(e.contains("especialidad"), "error inesperado: {e}");

        let tel_largo = "1".repeat(41);
        let e = crear_cliente(&pool, "Luis", Some(tel_largo.as_str()), None, None)
            .await
            .unwrap_err();
        assert!(e.contains("teléfono"), "error inesperado: {e}");

        let notas_largas = "n".repeat(1001);
        let e = crear_cliente(&pool, "Luis", None, None, Some(notas_largas.as_str()))
            .await
            .unwrap_err();
        assert!(e.contains("notas"), "error inesperado: {e}");

        let mut t = turno_de(&p, &c, Some(&s), "2026-12-14", "10:00");
        t.notas = Some("n".repeat(501));
        let e = crear_turno(&pool, &t).await.unwrap_err();
        assert!(e.contains("notas"), "error inesperado: {e}");

        let t2 = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        let motivo_largo = "m".repeat(301);
        let e = cambiar_estado_turno(&pool, t2.id, "cancelado", Some(motivo_largo.as_str()))
            .await
            .unwrap_err();
        assert!(e.contains("motivo"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn servicio_inactivo_no_se_usa_en_turnos_nuevos() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;
        let existente = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        actualizar_servicio(&pool, s.id, "Corte", 30, false)
            .await
            .unwrap();

        // crear un turno nuevo con el servicio inactivo se rechaza
        let e = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "11:00"))
            .await
            .unwrap_err();
        assert!(e.contains("inactivo"), "error inesperado: {e}");

        // reprogramar el turno que ya tenía ese servicio sí se permite
        actualizar_turno(
            &pool,
            existente.id,
            &turno_de(&p, &c, Some(&s), "2026-12-14", "10:30"),
        )
        .await
        .unwrap();
    }

    #[tokio::test]
    async fn reactivar_turno_cancelado_revalida_disponibilidad() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        let a = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        cambiar_estado_turno(&pool, a.id, "cancelado", Some("avisó"))
            .await
            .unwrap();

        // el hueco 10:00-10:30 se ocupa con otro turno
        let b = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        // reactivar A ahora choca con B y no debe cambiar de estado
        let e = cambiar_estado_turno(&pool, a.id, "pendiente", None)
            .await
            .unwrap_err();
        assert!(e.contains("Horario ocupado"), "error inesperado: {e}");
        let dia = listar_turnos(&pool, "2026-12-14").await.unwrap();
        assert_eq!(
            dia.iter().find(|t| t.id == a.id).unwrap().estado,
            "cancelado"
        );

        // al cancelar B el hueco queda libre y reactivar A funciona
        cambiar_estado_turno(&pool, b.id, "cancelado", Some("se liberó"))
            .await
            .unwrap();
        cambiar_estado_turno(&pool, a.id, "pendiente", None)
            .await
            .unwrap();
        let dia = listar_turnos(&pool, "2026-12-14").await.unwrap();
        assert_eq!(
            dia.iter().find(|t| t.id == a.id).unwrap().estado,
            "pendiente"
        );
    }

    #[tokio::test]
    async fn estados_terminales_no_se_cambian_arbitrariamente() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;
        let t = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        cambiar_estado_turno(&pool, t.id, "cancelado", Some("avisó"))
            .await
            .unwrap();
        let e = cambiar_estado_turno(&pool, t.id, "confirmado", None)
            .await
            .unwrap_err();
        assert!(
            e.contains("solo se puede reactivar"),
            "error inesperado: {e}"
        );

        cambiar_estado_turno(&pool, t.id, "pendiente", None)
            .await
            .unwrap();
        aplicar_cambio_estado(&pool, t.id, "atendido", None, "2026-12-14")
            .await
            .unwrap();
        let e = cambiar_estado_turno(&pool, t.id, "cancelado", Some("tarde"))
            .await
            .unwrap_err();
        assert!(e.contains("atendido"), "error inesperado: {e}");
        let e = cambiar_estado_turno(&pool, t.id, "pendiente", None)
            .await
            .unwrap_err();
        assert!(e.contains("atendido"), "error inesperado: {e}");
    }

    #[tokio::test]
    async fn atender_solo_el_mismo_dia_del_turno() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;
        let t = crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();

        // atender otro día (antes o después) se rechaza y no cambia el estado
        for hoy in ["2026-12-13", "2026-12-15"] {
            let e = aplicar_cambio_estado(&pool, t.id, "atendido", None, hoy)
                .await
                .unwrap_err();
            assert!(e.contains("mismo día"), "error inesperado: {e}");
            assert_eq!(
                obtener_turno(&pool, t.id).await.unwrap().estado,
                "pendiente"
            );
        }

        // el resto de las acciones sí se permiten cualquier día
        aplicar_cambio_estado(&pool, t.id, "confirmado", None, "2026-12-10")
            .await
            .unwrap();
        aplicar_cambio_estado(&pool, t.id, "ausente", None, "2026-12-20")
            .await
            .unwrap();

        // el mismo día del turno sí se puede atender
        aplicar_cambio_estado(&pool, t.id, "atendido", None, "2026-12-14")
            .await
            .unwrap();
        assert_eq!(obtener_turno(&pool, t.id).await.unwrap().estado, "atendido");

        // ya atendido: volver a marcar atendido no falla, pero no se puede revertir
        aplicar_cambio_estado(&pool, t.id, "atendido", None, "2026-12-15")
            .await
            .unwrap();
        let e = aplicar_cambio_estado(&pool, t.id, "pendiente", None, "2026-12-14")
            .await
            .unwrap_err();
        assert!(e.contains("atendido"), "error inesperado: {e}");
    }

    // ---------- almanaque: turnos por rango ----------

    #[tokio::test]
    async fn turnos_en_rango_por_fechas_inclusive() {
        let pool = init_memory_db().await.unwrap();
        let (p, c, s) = sembrar(&pool).await;

        // 14/12/2026 lunes, 16 miércoles, 18 viernes
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-14", "10:00"))
            .await
            .unwrap();
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-16", "11:00"))
            .await
            .unwrap();
        crear_turno(&pool, &turno_de(&p, &c, Some(&s), "2026-12-18", "09:30"))
            .await
            .unwrap();

        // rango con bordes inclusive y orden por fecha/hora
        let r = listar_turnos_rango(&pool, "2026-12-14", "2026-12-16")
            .await
            .unwrap();
        assert_eq!(r.len(), 2);
        assert_eq!(r[0].fecha, "2026-12-14");
        assert_eq!(r[1].fecha, "2026-12-16");

        // días intermedios sin turnos
        let r = listar_turnos_rango(&pool, "2026-12-15", "2026-12-15")
            .await
            .unwrap();
        assert!(r.is_empty());
        let r = listar_turnos_rango(&pool, "2026-12-15", "2026-12-17")
            .await
            .unwrap();
        assert_eq!(r.len(), 1, "solo el turno del 16 dentro del rango");

        // un solo día
        let r = listar_turnos_rango(&pool, "2026-12-18", "2026-12-18")
            .await
            .unwrap();
        assert_eq!(r.len(), 1);

        // el rango del almanaque (35 días) entra sin problema
        let r = listar_turnos_rango(&pool, "2026-12-14", "2027-01-17")
            .await
            .unwrap();
        assert_eq!(r.len(), 3);

        // validaciones
        let e = listar_turnos_rango(&pool, "2026-12-16", "2026-12-14")
            .await
            .unwrap_err();
        assert!(e.contains("posterior"), "error inesperado: {e}");

        let e = listar_turnos_rango(&pool, "2026-12-14", "2026-13-01")
            .await
            .unwrap_err();
        assert!(e.contains("fecha"), "error inesperado: {e}");

        let e = listar_turnos_rango(&pool, "2025-01-01", "2027-01-02")
            .await
            .unwrap_err();
        assert!(e.contains("370"), "error inesperado: {e}");
    }
}

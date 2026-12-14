use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Profesional {
    pub id: i64,
    pub nombre: String,
    pub especialidad: Option<String>,
    pub activo: bool,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Horario {
    pub id: i64,
    pub profesional_id: i64,
    pub dia_semana: i64,
    pub hora_inicio: String,
    pub hora_fin: String,
}

/// Horario enviado desde la UI para reemplazar la grilla completa.
#[derive(Debug, Clone, Deserialize)]
pub struct HorarioInput {
    pub dia_semana: i64,
    pub hora_inicio: String,
    pub hora_fin: String,
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Servicio {
    pub id: i64,
    pub nombre: String,
    pub duracion_min: i64,
    pub activo: bool,
}

/// Cliente con el conteo de sus turnos (para decidir bajas).
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct Cliente {
    pub id: i64,
    pub nombre: String,
    pub telefono: Option<String>,
    pub email: Option<String>,
    pub notas: Option<String>,
    pub turnos: i64,
}

/// Turno con los nombres ya resueltos (lo que muestra la agenda).
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct TurnoDetalle {
    pub id: i64,
    pub profesional_id: i64,
    pub profesional: String,
    pub cliente_id: i64,
    pub cliente: String,
    pub cliente_telefono: Option<String>,
    pub servicio_id: Option<i64>,
    pub servicio: Option<String>,
    pub duracion_min: Option<i64>,
    pub fecha: String,
    pub hora: String,
    pub estado: String,
    pub motivo_cancelacion: Option<String>,
    pub notas: Option<String>,
}

/// Turno enviado desde la UI para crear o reprogramar.
#[derive(Debug, Clone, Deserialize)]
pub struct TurnoInput {
    pub profesional_id: i64,
    pub cliente_id: i64,
    pub servicio_id: Option<i64>,
    pub fecha: String,
    pub hora: String,
    pub notas: Option<String>,
}

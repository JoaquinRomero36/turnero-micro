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

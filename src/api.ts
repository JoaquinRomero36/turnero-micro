import { invoke } from "@tauri-apps/api/core";

// Tipos espejo de src-tauri/src/models.rs (serde serializa en snake_case).
export type Profesional = {
  id: number;
  nombre: string;
  especialidad: string | null;
  activo: boolean;
};

export type Horario = {
  id: number;
  profesional_id: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
};

export type HorarioInput = {
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
};

export type Servicio = {
  id: number;
  nombre: string;
  duracion_min: number;
  activo: boolean;
};

export const DIAS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];

// Los argumentos de los commands van en camelCase (convención de Tauri).
export type DbInfo = {
  db_path: string;
  tablas: number;
  migracion: number;
};

/** Mensaje legible para cualquier error lanzado por invoke/Rust. */
export function mensajeError(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export const api = {
  dbInfo: () => invoke<DbInfo>("db_info"),

  profesionalListar: () => invoke<Profesional[]>("profesional_listar"),

  profesionalCrear: (nombre: string, especialidad: string | null) =>
    invoke<Profesional>("profesional_crear", { nombre, especialidad }),

  profesionalActualizar: (
    id: number,
    nombre: string,
    especialidad: string | null,
    activo: boolean,
  ) => invoke<void>("profesional_actualizar", { id, nombre, especialidad, activo }),

  profesionalEliminar: (id: number) => invoke<void>("profesional_eliminar", { id }),

  horarioListar: (profesionalId: number) =>
    invoke<Horario[]>("horario_listar", { profesionalId }),

  horarioReemplazar: (profesionalId: number, horarios: HorarioInput[]) =>
    invoke<void>("horario_reemplazar", { profesionalId, horarios }),

  servicioListar: (incluirInactivos: boolean) =>
    invoke<Servicio[]>("servicio_listar", { incluirInactivos }),

  servicioCrear: (nombre: string, duracionMin: number) =>
    invoke<Servicio>("servicio_crear", { nombre, duracionMin }),

  servicioActualizar: (id: number, nombre: string, duracionMin: number, activo: boolean) =>
    invoke<void>("servicio_actualizar", { id, nombre, duracionMin, activo }),

  servicioEliminar: (id: number) => invoke<void>("servicio_eliminar", { id }),
};

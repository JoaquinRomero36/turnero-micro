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

export type Cliente = {
  id: number;
  nombre: string;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  turnos: number;
};

export type TurnoDetalle = {
  id: number;
  profesional_id: number;
  profesional: string;
  cliente_id: number;
  cliente: string;
  cliente_telefono: string | null;
  servicio_id: number | null;
  servicio: string | null;
  duracion_min: number | null;
  fecha: string;
  hora: string;
  estado: string;
  motivo_cancelacion: string | null;
  notas: string | null;
};

/** Lo que se envía para crear o reprogramar un turno (snake_case: es un struct Rust). */
export type TurnoInput = {
  profesional_id: number;
  cliente_id: number;
  servicio_id: number | null;
  fecha: string;
  hora: string;
  notas: string | null;
};

/** Recordatorio vinculado a un turno. */
export type Recordatorio = {
  id: number;
  turno_id: number;
  fecha_hora: string;
  mensaje: string;
  enviado: boolean;
  creado_en: string;
};

/** Datos para crear un recordatorio. */
export type RecordatorioInput = {
  turno_id: number;
  fecha_hora: string;
  mensaje: string;
};

/** Resumen del panel administrativo. */
export type PanelResumen = {
  profesionales_activos: number;
  clientes_totales: number;
  servicios_activos: number;
  turnos_hoy_total: number;
  turnos_hoy_pendiente: number;
  turnos_hoy_confirmado: number;
  turnos_hoy_atendido: number;
  turnos_hoy_cancelado: number;
  turnos_hoy_ausente: number;
  recordatorios_pendientes: number;
};

export const ESTADOS = [
  "pendiente",
  "confirmado",
  "atendido",
  "cancelado",
  "ausente",
] as const;

export type EstadoTurno = (typeof ESTADOS)[number];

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

  clienteListar: (busqueda: string | null) =>
    invoke<Cliente[]>("cliente_listar", { busqueda }),

  clienteCrear: (
    nombre: string,
    telefono: string | null,
    email: string | null,
    notas: string | null,
  ) => invoke<Cliente>("cliente_crear", { nombre, telefono, email, notas }),

  clienteActualizar: (
    id: number,
    nombre: string,
    telefono: string | null,
    email: string | null,
    notas: string | null,
  ) => invoke<Cliente>("cliente_actualizar", { id, nombre, telefono, email, notas }),

  clienteEliminar: (id: number) => invoke<void>("cliente_eliminar", { id }),

  turnoListar: (fecha: string) => invoke<TurnoDetalle[]>("turno_listar", { fecha }),

  /** Turnos entre dos fechas inclusive, para el almanaque (incluye cancelados). */
  turnoRango: (desde: string, hasta: string) =>
    invoke<TurnoDetalle[]>("turno_rango", { desde, hasta }),

  /** Turnos desde `desde` (inclusive), sin cancelados. Para vincular recordatorios. */
  turnoProximos: (desde: string) => invoke<TurnoDetalle[]>("turno_proximos", { desde }),

  turnoCrear: (turno: TurnoInput) => invoke<TurnoDetalle>("turno_crear", { turno }),

  turnoActualizar: (id: number, turno: TurnoInput) =>
    invoke<TurnoDetalle>("turno_actualizar", { id, turno }),

  turnoCambiarEstado: (id: number, estado: EstadoTurno, motivo: string | null) =>
    invoke<void>("turno_cambiar_estado", { id, estado, motivo }),

  /** Chequea disponibilidad sin guardar. `excluirId` al reprogramar. */
  turnoVerificar: (turno: TurnoInput, excluirId: number | null) =>
    invoke<void>("turno_verificar", { turno, excluirId }),

  // ---------- fase 4: recordatorios y panel ----------

  recordatorioListarPendientes: () =>
    invoke<Recordatorio[]>("recordatorio_listar_pendientes"),

  recordatorioCrear: (recordatorio: RecordatorioInput) =>
    invoke<Recordatorio>("recordatorio_crear", { recordatorio }),

  recordatorioMarcarEnviado: (id: number) =>
    invoke<void>("recordatorio_marcar_enviado", { id }),

  panelResumen: (hoy: string) => invoke<PanelResumen>("panel_resumen", { hoy }),
};

import { useEffect, useState } from "react";
import {
  api,
  mensajeError,
  type Cliente,
  type EstadoTurno,
  type Profesional,
  type Servicio,
  type TurnoDetalle,
  type TurnoInput,
} from "../api";

const MESES_CORTOS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const DIAS_SEMANA = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];

const ESTADOS_CALENDARIO: { estado: EstadoTurno; etiqueta: string }[] = [
  { estado: "pendiente", etiqueta: "Pendiente" },
  { estado: "confirmado", etiqueta: "Confirmado" },
  { estado: "atendido", etiqueta: "Atendido" },
  { estado: "ausente", etiqueta: "Ausente" },
];

/** Cantidad de semanas que muestra el almanaque (la actual + 4 siguientes). */
const SEMANAS_VISIBLES = 5;
const DIAS_VISIBLES = SEMANAS_VISIBLES * 7;

function aFecha(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function hoy(): string {
  return aFecha(new Date());
}

function parsear(fecha: string): Date {
  return new Date(`${fecha}T00:00:00`);
}

function sumarDias(fecha: string, dias: number): string {
  const d = parsear(fecha);
  d.setDate(d.getDate() + dias);
  return aFecha(d);
}

/** Lunes de la semana a la que pertenece `fecha`. */
function lunesDe(fecha: string): string {
  const d = parsear(fecha);
  return sumarDias(fecha, -((d.getDay() + 6) % 7));
}

function fechaLarga(fecha: string): string {
  const s = parsear(fecha).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function diaCorto(fecha: string): string {
  const d = parsear(fecha);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

function etiquetaDiaSemana(fecha: string): string {
  const s = parsear(fecha).toLocaleDateString("es-AR", { weekday: "long" });
  return `${s.charAt(0).toUpperCase()}${s.slice(1)} ${diaCorto(fecha)}`;
}

function rangoSemanaCorto(inicio: string): string {
  const fin = sumarDias(inicio, 6);
  const a = parsear(inicio);
  const b = parsear(fin);
  const ma = MESES_CORTOS[a.getMonth()];
  const mb = MESES_CORTOS[b.getMonth()];
  if (a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear()) {
    return `${a.getDate()} ${ma}–${b.getDate()} ${mb}`;
  }
  return `${a.getDate()}–${b.getDate()} ${ma}`;
}

function mesesDelRango(desde: string, hasta: string): string {
  const vistos = new Set<string>();
  const nombres: string[] = [];
  let actual = desde;
  while (actual <= hasta) {
    const d = parsear(actual);
    const clave = `${d.getFullYear()}-${d.getMonth()}`;
    if (!vistos.has(clave)) {
      vistos.add(clave);
      const nombre = d.toLocaleDateString("es-AR", { month: "long" });
      nombres.push(`${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${d.getFullYear()}`);
    }
    actual = sumarDias(actual, 1);
  }
  return nombres.join(" – ");
}

function ariaDia(fecha: string, total: number): string {
  const s = parsear(fecha).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const nombre = `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
  return `${nombre}: ${total === 0 ? "sin turnos" : `${total} turno${total === 1 ? "" : "s"}`}`;
}

/** Cantidad de turnos activos (no cancelados) y por estado para un día. */
function resumenDia(turnosDelDia: TurnoDetalle[]): {
  total: number;
  conteo: Record<string, number>;
} {
  const conteo: Record<string, number> = {};
  let total = 0;
  for (const t of turnosDelDia) {
    if (t.estado === "cancelado") continue;
    total++;
    conteo[t.estado] = (conteo[t.estado] ?? 0) + 1;
  }
  return { total, conteo };
}

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  atendido: "Atendido",
  cancelado: "Cancelado",
  ausente: "Ausente",
};

type Disponibilidad = { ok: true } | { ok: false; msg: string } | null;

type Seleccion =
  | { tipo: "dia"; fecha: string }
  | { tipo: "semana"; inicio: string }
  | null;

export default function Agenda() {
  const [inicioSemana, setInicioSemana] = useState(() => lunesDe(hoy()));
  const [seleccion, setSeleccion] = useState<Seleccion>(() => ({
    tipo: "dia",
    fecha: hoy(),
  }));
  const [fechaForm, setFechaForm] = useState(hoy);
  const [turnosRango, setTurnosRango] = useState<TurnoDetalle[]>([]);
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [mostrarLeyenda, setMostrarLeyenda] = useState(false);

  // formulario de turno
  const [hora, setHora] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [profesionalId, setProfesionalId] = useState("");
  const [servicioId, setServicioId] = useState("");
  const [notas, setNotas] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoTelefono, setNuevoTelefono] = useState("");

  const [editando, setEditando] = useState<TurnoDetalle | null>(null);
  const [disponibilidad, setDisponibilidad] = useState<Disponibilidad>(null);

  // cancelación en dos pasos con motivo
  const [cancelando, setCancelando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");

  const limpiarAvisos = () => {
    setError(null);
    setMensaje(null);
  };

  // datos de los selects (una sola vez)
  useEffect(() => {
    api
      .profesionalListar()
      .then(setProfesionales)
      .catch((e) => setError(mensajeError(e)));
    api
      .servicioListar(false)
      .then(setServicios)
      .catch((e) => setError(mensajeError(e)));
    api
      .clienteListar(null)
      .then(setClientes)
      .catch((e) => setError(mensajeError(e)));
  }, []);

  // turnos de las 5 semanas visibles (para los indicadores y el detalle)
  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    api
      .turnoRango(inicioSemana, sumarDias(inicioSemana, DIAS_VISIBLES - 1))
      .then((ts) => {
        if (!cancelado) setTurnosRango(ts);
      })
      .catch((e) => {
        if (!cancelado) setError(mensajeError(e));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [inicioSemana]);

  async function refrescarRango() {
    const ts = await api.turnoRango(
      inicioSemana,
      sumarDias(inicioSemana, DIAS_VISIBLES - 1),
    );
    setTurnosRango(ts);
  }

  const inputTurno = (): TurnoInput => ({
    profesional_id: Number(profesionalId),
    cliente_id: Number(clienteId),
    servicio_id: servicioId === "" ? null : Number(servicioId),
    fecha: fechaForm,
    hora,
    notas: notas.trim() || null,
  });

  // disponibilidad en vivo (con debounce, cancelable) mientras se completa el form
  useEffect(() => {
    if (
      !hora ||
      !profesionalId ||
      clienteId === "" ||
      clienteId === "__nuevo"
    ) {
      setDisponibilidad(null);
      return;
    }
    let cancelado = false;
    const t = window.setTimeout(() => {
      api
        .turnoVerificar(inputTurno(), editando?.id ?? null)
        .then(() => {
          if (!cancelado) setDisponibilidad({ ok: true });
        })
        .catch((e) => {
          if (!cancelado) setDisponibilidad({ ok: false, msg: mensajeError(e) });
        });
    }, 400);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
    // inputTurno/editando se leen al momento de verificar a propósito
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fechaForm, hora, profesionalId, servicioId, clienteId, editando]);

  function resetFormulario(conservarProfesional = true) {
    setHora("");
    setClienteId("");
    setNotas("");
    setNuevoNombre("");
    setNuevoTelefono("");
    setDisponibilidad(null);
    setEditando(null);
    if (!conservarProfesional) setProfesionalId("");
    setServicioId("");
  }

  function asegurarVentana(fecha: string) {
    if (fecha < inicioSemana || fecha > sumarDias(inicioSemana, DIAS_VISIBLES - 1)) {
      setInicioSemana(lunesDe(fecha));
    }
  }

  function seleccionarDia(fecha: string) {
    limpiarAvisos();
    resetFormulario();
    setCancelando(null);
    setSeleccion({ tipo: "dia", fecha });
    setFechaForm(fecha);
    asegurarVentana(fecha);
  }

  function seleccionarSemana(inicio: string) {
    limpiarAvisos();
    resetFormulario();
    setCancelando(null);
    setSeleccion({ tipo: "semana", inicio });
    setInicioSemana(inicio);
    const h = hoy();
    const fin = sumarDias(inicio, 6);
    setFechaForm(h >= inicio && h <= fin ? h : inicio);
  }

  function moverVentana(dias: number) {
    limpiarAvisos();
    resetFormulario();
    setCancelando(null);
    setSeleccion(null);
    setInicioSemana((s) => sumarDias(s, dias));
  }

  function irHoy() {
    limpiarAvisos();
    resetFormulario();
    setCancelando(null);
    const h = hoy();
    setInicioSemana(lunesDe(h));
    setSeleccion({ tipo: "dia", fecha: h });
    setFechaForm(h);
  }

  /** Cambiar la fecha desde el formulario de día (conserva la edición en curso). */
  function cambiarFechaDia(nueva: string) {
    setFechaForm(nueva);
    setSeleccion({ tipo: "dia", fecha: nueva });
    asegurarVentana(nueva);
  }

  async function guardarTurno() {
    limpiarAvisos();
    if (!hora) {
      setError("Elegí la hora del turno.");
      return;
    }
    if (!profesionalId) {
      setError("Elegí el profesional.");
      return;
    }
    let cid = clienteId;
    if (clienteId === "__nuevo") {
      if (!nuevoNombre.trim()) {
        setError("Poné el nombre del cliente nuevo.");
        return;
      }
      try {
        const c = await api.clienteCrear(nuevoNombre, nuevoTelefono, null, null);
        setClientes((prev) =>
          [...prev, c].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
        );
        cid = String(c.id);
        // el cliente ya quedó creado: si el turno falla, reintentar no debe duplicarlo
        setClienteId(cid);
        setNuevoNombre("");
        setNuevoTelefono("");
      } catch (e) {
        setError(mensajeError(e));
        return;
      }
    }
    if (!cid) {
      setError("Elegí o creá el cliente.");
      return;
    }

    const input: TurnoInput = { ...inputTurno(), cliente_id: Number(cid) };
    try {
      if (editando) {
        await api.turnoActualizar(editando.id, input);
        setMensaje("Turno reprogramado.");
      } else {
        await api.turnoCrear(input);
        setMensaje("Turno creado.");
      }
      resetFormulario();
      // refrescamos el rango desde el servidor para quedar sincronizados
      await refrescarRango();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function cambiarEstado(t: TurnoDetalle, estado: EstadoTurno) {
    limpiarAvisos();
    if (estado === "cancelado" && !motivo.trim()) {
      setError("Indicá el motivo de la cancelación.");
      return;
    }
    try {
      await api.turnoCambiarEstado(
        t.id,
        estado,
        estado === "cancelado" ? motivo.trim() : null,
      );
      setTurnosRango((prev) =>
        prev.map((x) =>
          x.id === t.id
            ? {
                ...x,
                estado,
                motivo_cancelacion:
                  estado === "cancelado" ? motivo.trim() : null,
              }
            : x,
        ),
      );
      setCancelando(null);
      setMotivo("");
      setMensaje(
        estado === "cancelado"
          ? "Turno cancelado."
          : `Turno marcado como ${ETIQUETA_ESTADO[estado].toLowerCase()}.`,
      );
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  function empezarEdicion(t: TurnoDetalle) {
    limpiarAvisos();
    setSeleccion({ tipo: "dia", fecha: t.fecha });
    setFechaForm(t.fecha);
    asegurarVentana(t.fecha);
    setEditando(t);
    setHora(t.hora);
    setClienteId(String(t.cliente_id));
    setProfesionalId(String(t.profesional_id));
    setServicioId(t.servicio_id === null ? "" : String(t.servicio_id));
    setNotas(t.notas ?? "");
    setCancelando(null);
  }

  const activos = profesionales.filter((p) => p.activo);
  const desde = inicioSemana;
  const hasta = sumarDias(inicioSemana, DIAS_VISIBLES - 1);
  const semanas = Array.from({ length: SEMANAS_VISIBLES }, (_, s) => {
    const inicio = sumarDias(inicioSemana, s * 7);
    return {
      inicio,
      dias: Array.from({ length: 7 }, (_, i) => sumarDias(inicio, i)),
    };
  });

  const porFecha = new Map<string, TurnoDetalle[]>();
  for (const t of turnosRango) {
    const lista = porFecha.get(t.fecha);
    if (lista) lista.push(t);
    else porFecha.set(t.fecha, [t]);
  }

  const diasSemanaSeleccionada =
    seleccion?.tipo === "semana"
      ? Array.from({ length: 7 }, (_, i) => sumarDias(seleccion.inicio, i))
      : [];
  const delDia =
    seleccion?.tipo === "dia" ? (porFecha.get(seleccion.fecha) ?? []) : [];
  const pendientes = delDia.filter((t) => t.estado === "pendiente").length;
  const h = hoy();

  return (
    <div className="seccion">
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {mensaje && <div className="banner ok">{mensaje}</div>}

      <section className="tarjeta almanaque">
        <div className="almanaque-cabecera">
          <div className="almanaque-titulo">
            <h2>Almanaque</h2>
            <button
              type="button"
              className={`btn-leyenda${mostrarLeyenda ? " activa" : ""}`}
              aria-label="Qué significa cada color"
              title="Qué significa cada color"
              onClick={() => setMostrarLeyenda((v) => !v)}
            >
              <svg
                viewBox="0 0 24 24"
                width="15"
                height="15"
                aria-hidden="true"
                focusable="false"
              >
                <circle
                  cx="12"
                  cy="12"
                  r="9.25"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="7.9" r="1.2" fill="currentColor" />
                <path
                  d="M12 11v5.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <span className="almanaque-meses">{mesesDelRango(desde, hasta)}</span>
          <div className="almanaque-nav">
            <button
              type="button"
              className="btn btn-chico"
              title="Semana anterior"
              aria-label="Semana anterior"
              onClick={() => moverVentana(-7)}
            >
              ◀
            </button>
            <button type="button" className="btn btn-chico" onClick={irHoy}>
              Hoy
            </button>
            <button
              type="button"
              className="btn btn-chico"
              title="Semana siguiente"
              aria-label="Semana siguiente"
              onClick={() => moverVentana(7)}
            >
              ▶
            </button>
          </div>
        </div>

        {mostrarLeyenda && (
          <div className="leyenda" role="note">
            <strong>¿Qué significa cada color?</strong>
            <ul>
              {ESTADOS_CALENDARIO.map((e) => (
                <li key={e.estado}>
                  <span className={`cal-punto cal-punto-${e.estado}`} />
                  {e.etiqueta}
                </li>
              ))}
            </ul>
            <p>
              El número indica la cantidad de turnos del día. Los turnos cancelados
              no se cuentan.
            </p>
          </div>
        )}

        {cargando && <p className="vacio">Cargando turnos…</p>}

        <div className="cal-grid">
          <div className="cal-fila cal-cabecera-semana">
            <span className="cal-esquina" />
            {DIAS_SEMANA.map((d) => (
              <span key={d} className="cal-dia-nombre">
                {d}
              </span>
            ))}
          </div>
          {semanas.map((semana) => (
            <div className="cal-fila" key={semana.inicio}>
              <button
                type="button"
                className={`cal-semana${
                  seleccion?.tipo === "semana" && seleccion.inicio === semana.inicio
                    ? " cal-seleccionado"
                    : ""
                }`}
                title="Ver los turnos de esta semana"
                onClick={() => seleccionarSemana(semana.inicio)}
              >
                <span className="cal-semana-etq">Semana</span>
                <strong>{rangoSemanaCorto(semana.inicio)}</strong>
              </button>
              {semana.dias.map((f) => {
                const d = parsear(f);
                const esHoy = f === h;
                const esSeleccionado =
                  seleccion?.tipo === "dia" && seleccion.fecha === f;
                const { total, conteo } = resumenDia(porFecha.get(f) ?? []);
                const mostrarMes = f === desde || d.getDate() === 1;
                return (
                  <button
                    type="button"
                    key={f}
                    className={`cal-dia${esHoy ? " cal-hoy" : ""}${
                      esSeleccionado ? " cal-seleccionado" : ""
                    }`}
                    aria-label={ariaDia(f, total)}
                    onClick={() => seleccionarDia(f)}
                  >
                    <span className="cal-dia-top">
                      <span className="cal-num">{d.getDate()}</span>
                      {esHoy && <span className="cal-hoy-tag">Hoy</span>}
                      {mostrarMes && (
                        <span className="cal-mes">{MESES_CORTOS[d.getMonth()]}</span>
                      )}
                    </span>
                    <span className="cal-indicadores">
                      {total > 0 && <span className="cal-cant">{total}</span>}
                      {ESTADOS_CALENDARIO.filter(
                        (e) => (conteo[e.estado] ?? 0) > 0,
                      ).map((e) => (
                        <span
                          key={e.estado}
                          className={`cal-punto cal-punto-${e.estado}`}
                          title={`${conteo[e.estado]} ${e.etiqueta.toLowerCase()}`}
                        />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {!seleccion && (
        <p className="vacio">
          Elegí un día o una semana en el almanaque para ver los turnos y crear
          uno nuevo.
        </p>
      )}

      {seleccion && (
        <div className="grid-2">
          <section className="tarjeta">
            <h2>{editando ? "Reprogramar turno" : "Nuevo turno"}</h2>

            {seleccion.tipo === "semana" ? (
              <div className="campo">
                <label htmlFor="turno-fecha">Día del turno</label>
                <select
                  id="turno-fecha"
                  value={fechaForm}
                  onChange={(e) => setFechaForm(e.currentTarget.value)}
                >
                  {diasSemanaSeleccionada.map((f) => (
                    <option key={f} value={f}>
                      {etiquetaDiaSemana(f)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="campo">
                <label htmlFor="turno-fecha">Fecha</label>
                <input
                  id="turno-fecha"
                  type="date"
                  value={fechaForm}
                  onChange={(e) => {
                    if (e.currentTarget.value) cambiarFechaDia(e.currentTarget.value);
                  }}
                />
              </div>
            )}

            <div className="campo">
              <label htmlFor="turno-hora">Hora</label>
              <input
                id="turno-hora"
                type="time"
                value={hora}
                onChange={(e) => setHora(e.currentTarget.value)}
              />
            </div>

            <div className="campo">
              <label htmlFor="turno-cliente">Cliente</label>
              <select
                id="turno-cliente"
                value={clienteId}
                onChange={(e) => setClienteId(e.currentTarget.value)}
              >
                <option value="">Elegí un cliente…</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                    {c.telefono ? ` — ${c.telefono}` : ""}
                  </option>
                ))}
                <option value="__nuevo">+ Agregar cliente rápido</option>
              </select>
            </div>

            {clienteId === "__nuevo" && (
              <div className="campo-inline">
                <input
                  placeholder="Nombre del cliente *"
                  maxLength={120}
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.currentTarget.value)}
                />
                <input
                  placeholder="Teléfono"
                  maxLength={40}
                  value={nuevoTelefono}
                  onChange={(e) => setNuevoTelefono(e.currentTarget.value)}
                />
              </div>
            )}

            <div className="campo">
              <label htmlFor="turno-profesional">Profesional</label>
              <select
                id="turno-profesional"
                value={profesionalId}
                onChange={(e) => setProfesionalId(e.currentTarget.value)}
              >
                <option value="">Elegí un profesional…</option>
                {activos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                    {p.especialidad ? ` — ${p.especialidad}` : ""}
                  </option>
                ))}
                {editando &&
                  !activos.some((p) => p.id === editando.profesional_id) && (
                    <option value={editando.profesional_id}>
                      {editando.profesional} (inactivo)
                    </option>
                  )}
              </select>
            </div>

            <div className="campo">
              <label htmlFor="turno-servicio">Servicio</label>
              <select
                id="turno-servicio"
                value={servicioId}
                onChange={(e) => setServicioId(e.currentTarget.value)}
              >
                <option value="">Sin servicio (30 min)</option>
                {servicios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre} ({s.duracion_min} min)
                  </option>
                ))}
                {editando &&
                  editando.servicio_id !== null &&
                  !servicios.some((s) => s.id === editando.servicio_id) && (
                    <option value={editando.servicio_id}>
                      {editando.servicio} (inactivo)
                    </option>
                  )}
              </select>
            </div>

            <div className="campo">
              <label htmlFor="turno-notas">Notas</label>
              <input
                id="turno-notas"
                placeholder="Ej: pide lavado previo"
                maxLength={500}
                value={notas}
                onChange={(e) => setNotas(e.currentTarget.value)}
              />
            </div>

            {disponibilidad?.ok === true && (
              <p className="disp ok">✓ Disponible: el horario está libre.</p>
            )}
            {disponibilidad?.ok === false && (
              <p className="disp error">✗ {disponibilidad.msg}</p>
            )}

            <div className="acciones">
              <button className="btn btn-primario" onClick={() => void guardarTurno()}>
                {editando ? "Guardar cambios" : "Crear turno"}
              </button>
              {editando && (
                <button className="btn" onClick={() => resetFormulario()}>
                  Cancelar edición
                </button>
              )}
            </div>
            {editando && (
              <p className="nota">
                Editando el turno de las {editando.hora} de {editando.cliente}.
              </p>
            )}
          </section>

          {seleccion.tipo === "dia" ? (
            <section className="tarjeta">
              <h2>Turnos del día</h2>
              <p className="agenda-sub">
                {fechaLarga(seleccion.fecha)} · {delDia.length} turno
                {delDia.length === 1 ? "" : "s"}
                {pendientes > 0 &&
                  ` · ${pendientes} pendiente${pendientes === 1 ? "" : "s"}`}
              </p>
              {cargando && <p className="vacio">Cargando…</p>}
              {!cargando && delDia.length === 0 && (
                <p className="vacio">Sin turnos para este día.</p>
              )}
              <ul className="lista">
                {delDia.map((t) => (
                  <li key={t.id} className="turno">
                    <div className="turno-principal">
                      <span className="turno-hora">{t.hora}</span>
                      <div className="turno-cuerpo">
                        <span className="turno-cliente">
                          {t.cliente}
                          {t.cliente_telefono && (
                            <span className="item-detalle"> · {t.cliente_telefono}</span>
                          )}
                        </span>
                        <span className="turno-detalle">
                          {t.profesional}
                          {t.servicio ? ` · ${t.servicio}` : ""}
                          {t.duracion_min ? ` · ${t.duracion_min} min` : ""}
                        </span>
                        {t.notas && <span className="turno-notas">✎ {t.notas}</span>}
                        {t.estado === "cancelado" && t.motivo_cancelacion && (
                          <span className="turno-notas">
                            Cancelado: {t.motivo_cancelacion}
                          </span>
                        )}
                      </div>
                      <span className={`estado estado-${t.estado}`}>
                        {ETIQUETA_ESTADO[t.estado] ?? t.estado}
                      </span>
                    </div>

                    {cancelando === t.id ? (
                      <div className="turno-cancelar">
                        <input
                          placeholder="Motivo de la cancelación *"
                          maxLength={300}
                          value={motivo}
                          onChange={(e) => setMotivo(e.currentTarget.value)}
                        />
                        <button
                          className="btn btn-peligro"
                          onClick={() => void cambiarEstado(t, "cancelado")}
                        >
                          Confirmar
                        </button>
                        <button
                          className="btn"
                          onClick={() => {
                            setCancelando(null);
                            setMotivo("");
                          }}
                        >
                          Volver
                        </button>
                      </div>
                    ) : (
                      <div className="turno-acciones">
                        {t.estado === "pendiente" && (
                          <button
                            className="btn btn-chico"
                            onClick={() => void cambiarEstado(t, "confirmado")}
                          >
                            Confirmar
                          </button>
                        )}
                        {(t.estado === "pendiente" ||
                          t.estado === "confirmado" ||
                          t.estado === "ausente") &&
                          t.fecha === h && (
                            <button
                              className="btn btn-chico"
                              onClick={() => void cambiarEstado(t, "atendido")}
                            >
                              Atender
                            </button>
                          )}
                        {(t.estado === "pendiente" ||
                          t.estado === "confirmado" ||
                          t.estado === "ausente") && (
                          <button
                            className="btn btn-chico"
                            onClick={() => void cambiarEstado(t, "ausente")}
                          >
                            Ausente
                          </button>
                        )}
                        {(t.estado === "pendiente" ||
                          t.estado === "confirmado" ||
                          t.estado === "ausente") && (
                          <button
                            className="btn btn-chico btn-peligro"
                            onClick={() => {
                              setCancelando(t.id);
                              setMotivo("");
                            }}
                          >
                            Cancelar
                          </button>
                        )}
                        {t.estado === "cancelado" && (
                          <button
                            className="btn btn-chico"
                            onClick={() => void cambiarEstado(t, "pendiente")}
                          >
                            Reactivar
                          </button>
                        )}
                        {(t.estado === "pendiente" ||
                          t.estado === "confirmado" ||
                          t.estado === "ausente") && (
                          <button
                            className="btn btn-chico"
                            onClick={() => empezarEdicion(t)}
                          >
                            Reprogramar
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <section className="tarjeta">
              <h2>Turnos de la semana</h2>
              <p className="agenda-sub">
                Del lunes {diaCorto(seleccion.inicio)} al domingo{" "}
                {diaCorto(sumarDias(seleccion.inicio, 6))}
              </p>
              {cargando && <p className="vacio">Cargando…</p>}
              {diasSemanaSeleccionada.map((f) => {
                const ts = porFecha.get(f) ?? [];
                return (
                  <div className="semana-dia" key={f}>
                    <div className="semana-dia-cabecera">
                      <strong>{etiquetaDiaSemana(f)}</strong>
                      <button
                        type="button"
                        className="btn btn-chico"
                        onClick={() => seleccionarDia(f)}
                      >
                        Ver día
                      </button>
                    </div>
                    {!cargando && ts.length === 0 && (
                      <p className="vacio">Sin turnos.</p>
                    )}
                    {ts.length > 0 && (
                      <ul className="lista">
                        {ts.map((t) => (
                          <li key={t.id} className="semana-turno">
                            <span className="turno-hora">{t.hora}</span>
                            <span className="semana-turno-texto">
                              {t.cliente} · {t.profesional}
                              {t.servicio ? ` · ${t.servicio}` : ""}
                            </span>
                            <span className={`estado estado-${t.estado}`}>
                              {ETIQUETA_ESTADO[t.estado] ?? t.estado}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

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

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function moverFecha(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00`);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function fechaLarga(fecha: string): string {
  const s = new Date(`${fecha}T00:00:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const ETIQUETA_ESTADO: Record<string, string> = {
  pendiente: "Pendiente",
  confirmado: "Confirmado",
  atendido: "Atendido",
  cancelado: "Cancelado",
  ausente: "Ausente",
};

type Disponibilidad = { ok: true } | { ok: false; msg: string } | null;

export default function Agenda() {
  const [fecha, setFecha] = useState(hoy);
  const [turnos, setTurnos] = useState<TurnoDetalle[]>([]);
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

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

  // turnos del día seleccionado
  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    api
      .turnoListar(fecha)
      .then((ts) => {
        if (!cancelado) setTurnos(ts);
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
  }, [fecha]);

  const inputTurno = (): TurnoInput => ({
    profesional_id: Number(profesionalId),
    cliente_id: Number(clienteId),
    servicio_id: servicioId === "" ? null : Number(servicioId),
    fecha,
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
  }, [fecha, hora, profesionalId, servicioId, clienteId, editando]);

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
      // refrescamos el día desde el servidor para quedar sincronizados
      const ts = await api.turnoListar(fecha);
      setTurnos(ts);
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
      setTurnos((prev) =>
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
    setEditando(t);
    setHora(t.hora);
    setClienteId(String(t.cliente_id));
    setProfesionalId(String(t.profesional_id));
    setServicioId(t.servicio_id === null ? "" : String(t.servicio_id));
    setNotas(t.notas ?? "");
    setCancelando(null);
  }

  const activos = profesionales.filter((p) => p.activo);
  const delDia = turnos;
  const pendientes = turnos.filter((t) => t.estado === "pendiente").length;

  return (
    <div className="seccion">
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {mensaje && <div className="banner ok">{mensaje}</div>}

      <div className="agenda-cabecera">
        <button
          className="btn btn-icono"
          title="Día anterior"
          onClick={() => setFecha((f) => moverFecha(f, -1))}
        >
          ◀
        </button>
        <input
          type="date"
          value={fecha}
          aria-label="Fecha de la agenda"
          onChange={(e) => {
            if (e.currentTarget.value) setFecha(e.currentTarget.value);
          }}
        />
        <button
          className="btn btn-icono"
          title="Día siguiente"
          onClick={() => setFecha((f) => moverFecha(f, 1))}
        >
          ▶
        </button>
        <button className="btn" onClick={() => setFecha(hoy())}>
          Hoy
        </button>
        <span className="fecha-larga">{fechaLarga(fecha)}</span>
        <span className="agenda-resumen">
          {delDia.length} turno{delDia.length === 1 ? "" : "s"}
          {pendientes > 0 && ` · ${pendientes} pendiente${pendientes === 1 ? "" : "s"}`}
        </span>
      </div>

      <div className="grid-2">
        <section className="tarjeta">
          <h2>{editando ? "Reprogramar turno" : "Nuevo turno"}</h2>

          <div className="campo">
            <label htmlFor="turno-fecha">Fecha</label>
            <input
              id="turno-fecha"
              type="date"
              value={fecha}
              onChange={(e) => {
                if (e.currentTarget.value) setFecha(e.currentTarget.value);
              }}
            />
          </div>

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

        <section className="tarjeta">
          <h2>Turnos del día</h2>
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
                      t.estado === "ausente") && (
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
      </div>
    </div>
  );
}

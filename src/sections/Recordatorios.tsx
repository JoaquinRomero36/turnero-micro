import { useEffect, useState } from "react";
import {
  api,
  mensajeError,
  type Recordatorio,
  type RecordatorioInput,
  type TurnoDetalle,
} from "../api";

function formatearFechaHora(fechaHora: string): string {
  // "2026-12-14 09:45" -> "14/12 09:45"
  const [fecha, hora] = fechaHora.split(" ");
  if (!fecha || !hora) return fechaHora;
  const [, mes, dia] = fecha.split("-");
  return `${dia}/${mes} ${hora}`;
}

/** Fecha local de hoy en formato YYYY-MM-DD (evita el desfase UTC de toISOString). */
function fechaLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/** Fecha y hora local en formato "YYYY-MM-DD HH:MM" para el input datetime-local. */
function fechaHoraLocal(d: Date): string {
  return `${fechaLocal(d)} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

export default function Recordatorios() {
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([]);
  const [turnos, setTurnos] = useState<TurnoDetalle[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // formulario de nuevo recordatorio
  const [turnoId, setTurnoId] = useState("");
  const [fechaHora, setFechaHora] = useState("");
  const [mensajeTexto, setMensajeTexto] = useState("");

  const limpiarAvisos = () => {
    setError(null);
    setMensaje(null);
  };

  // fecha/hora por defecto: ahora + 30 minutos
  useEffect(() => {
    const ahora = new Date();
    ahora.setMinutes(ahora.getMinutes() + 30);
    setFechaHora(fechaHoraLocal(ahora));
  }, []);

  useEffect(() => {
    setCargando(true);
    api
      .recordatorioListarPendientes()
      .then(setRecordatorios)
      .catch((e) => setError(mensajeError(e)));

    api
      .turnoProximos(fechaLocal(new Date()))
      .then(setTurnos)
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargando(false));
  }, []);

  async function crearRecordatorio() {
    limpiarAvisos();
    if (!turnoId) {
      setError("Elegí un turno.");
      return;
    }
    if (!fechaHora) {
      setError("Elegí la fecha y hora del recordatorio.");
      return;
    }
    if (!mensajeTexto.trim()) {
      setError("Escribí el mensaje del recordatorio.");
      return;
    }

    const input: RecordatorioInput = {
      turno_id: Number(turnoId),
      fecha_hora: fechaHora,
      mensaje: mensajeTexto.trim(),
    };

    try {
      await api.recordatorioCrear(input);
      setMensaje("Recordatorio creado.");
      setTurnoId("");
      setMensajeTexto("");
      // refrescar listas localmente
      const rs = await api.recordatorioListarPendientes();
      setRecordatorios(rs);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function marcarEnviado(id: number) {
    limpiarAvisos();
    try {
      await api.recordatorioMarcarEnviado(id);
      setRecordatorios((prev) => prev.filter((r) => r.id !== id));
      setMensaje("Recordatorio marcado como enviado.");
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  const turnoPorId = (id: number) => turnos.find((t) => t.id === id);

  return (
    <div className="seccion">
      {error && (
        <div className="banner error" role="alert">{error}</div>
      )}
      {mensaje && <div className="banner ok">{mensaje}</div>}

      <div className="grid-2">
        <section className="tarjeta">
          <h2>Recordatorios pendientes</h2>
          {cargando && <p className="vacio">Cargando…</p>}
          {!cargando && recordatorios.length === 0 && (
            <p className="vacio">Sin recordatorios pendientes.</p>
          )}
          <ul className="lista">
            {recordatorios.map((r) => {
              const t = turnoPorId(r.turno_id);
              return (
                <li key={r.id} className="recordatorio">
                  <div className="recordatorio-principal">
                    <span className="recordatorio-fecha">
                      {formatearFechaHora(r.fecha_hora)}
                    </span>
                    <div className="recordatorio-cuerpo">
                      <span className="recordatorio-mensaje">{r.mensaje}</span>
                      {t && (
                        <span className="recordatorio-turno">
                          Turno de {t.cliente} ({t.profesional}) — {t.fecha}{" "}
                          {t.hora}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn btn-primario btn-chico"
                    onClick={() => void marcarEnviado(r.id)}
                  >
                    Enviado
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="tarjeta">
          <h2>Nuevo recordatorio</h2>
          <p className="nota">
            Vinculá un recordatorio a un turno para que se recuerde en la fecha
            y hora indicadas.
          </p>

          <div className="campo">
            <label htmlFor="recordatorio-turno">Turno</label>
            <select
              id="recordatorio-turno"
              value={turnoId}
              onChange={(e) => setTurnoId(e.currentTarget.value)}
            >
              <option value="">Elegí un turno…</option>
              {turnos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fecha} {t.hora} — {t.cliente} ({t.profesional})
                  {t.estado !== "pendiente" && ` [${t.estado}]`}
                </option>
              ))}
            </select>
          </div>

          <div className="campo">
            <label htmlFor="recordatorio-fecha-hora">Fecha y hora</label>
            <input
              id="recordatorio-fecha-hora"
              type="datetime-local"
              value={fechaHora.replace(" ", "T")}
              onChange={(e) =>
                setFechaHora(e.currentTarget.value.replace("T", " "))
              }
            />
          </div>

          <div className="campo">
            <label htmlFor="recordatorio-mensaje">Mensaje</label>
            <textarea
              id="recordatorio-mensaje"
              rows={3}
              maxLength={500}
              placeholder="Ej: recordarle que traiga su turno anterior"
              value={mensajeTexto}
              onChange={(e) => setMensajeTexto(e.currentTarget.value)}
            />
          </div>

          <div className="acciones">
            <button
              className="btn btn-primario"
              onClick={() => void crearRecordatorio()}
            >
              Crear recordatorio
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

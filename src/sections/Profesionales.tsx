import { useEffect, useRef, useState } from "react";
import {
  api,
  mensajeError,
  DIAS,
  type HorarioInput,
  type Profesional,
  type Servicio,
} from "../api";

type Borrador = { nombre: string; especialidad: string; activo: boolean };

/** Confirmación de borrado en dos clics con timeout auto-cancelable. */
function useConfirmacion(ms = 4000) {
  const [id, setId] = useState<number | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const armar = (nuevo: number) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setId(nuevo);
    timer.current = window.setTimeout(() => {
      setId(null);
      timer.current = null;
    }, ms);
  };

  const limpiar = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setId(null);
  };

  return { armado: id, armar, limpiar };
}

function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function aHhMm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Primer hueco libre de >= 30 min en la semana, priorizando 09:00-17:00.
 * Devuelve null si no queda ningún espacio (evita filas que siempre solapan).
 */
function primerHuecoLibre(horarios: HorarioInput[]): HorarioInput | null {
  const diaInicial = 9 * 60; // 09:00
  for (const dia of [1, 2, 3, 4, 5, 6, 0]) {
    const delDia = horarios
      .filter((h) => h.dia_semana === dia)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
    let libre = diaInicial;
    for (const r of delDia) {
      const inicio = aMinutos(r.hora_inicio);
      if (inicio - libre >= 30) {
        return {
          dia_semana: dia,
          hora_inicio: aHhMm(libre),
          hora_fin: aHhMm(Math.min(inicio, libre + 480)),
        };
      }
      libre = Math.max(libre, aMinutos(r.hora_fin));
    }
    if (1439 - libre >= 30) {
      return {
        dia_semana: dia,
        hora_inicio: aHhMm(libre),
        hora_fin: aHhMm(Math.min(1439, libre + 480)),
      };
    }
  }
  return null;
}

function duracionValida(min: number): boolean {
  return Number.isInteger(min) && min >= 5 && min <= 720;
}

export default function Profesionales() {
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [horarios, setHorarios] = useState<HorarioInput[]>([]);
  const [cargandoHorarios, setCargandoHorarios] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const confProf = useConfirmacion();
  const confServ = useConfirmacion();

  // alta rápida de profesional
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaEspecialidad, setNuevaEspecialidad] = useState("");

  // alta de servicio
  const [nuevoServicio, setNuevoServicio] = useState("");
  const [nuevaDuracion, setNuevaDuracion] = useState<number>(30);

  const limpiarAvisos = () => {
    setError(null);
    setMensaje(null);
  };

  // Carga inicial única. Después los updates son locales: un re-fetch
  // pisaría ediciones sin guardar en otras filas/fichas.
  useEffect(() => {
    api
      .profesionalListar()
      .then(setProfesionales)
      .catch((e) => setError(mensajeError(e)));
    api
      .servicioListar(true)
      .then(setServicios)
      .catch((e) => setError(mensajeError(e)));
  }, []);

  // Al cambiar de selección: reset sincrónico (la grilla vieja no puede
  // pisar la del nuevo profesional) + fetch cancelable.
  // Deps SOLO [seleccion]: recargar la lista no debe tocar la edición actual.
  useEffect(() => {
    confProf.limpiar();
    setError(null);
    if (seleccion === null) {
      setBorrador(null);
      setHorarios([]);
      setCargandoHorarios(false);
      return;
    }
    const p = profesionales.find((x) => x.id === seleccion);
    setBorrador(
      p ? { nombre: p.nombre, especialidad: p.especialidad ?? "", activo: p.activo } : null,
    );
    setHorarios([]);
    setCargandoHorarios(true);
    let cancelado = false;
    api
      .horarioListar(seleccion)
      .then((hs) => {
        if (!cancelado) {
          setHorarios(
            hs.map((h) => ({
              dia_semana: h.dia_semana,
              hora_inicio: h.hora_inicio,
              hora_fin: h.hora_fin,
            })),
          );
        }
      })
      .catch((e) => {
        if (!cancelado) setError(mensajeError(e));
      })
      .finally(() => {
        if (!cancelado) setCargandoHorarios(false);
      });
    return () => {
      cancelado = true;
    };
    // profesionales se lee al momento del cambio de selección a propósito
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccion]);

  async function crearProfesional() {
    limpiarAvisos();
    try {
      const p = await api.profesionalCrear(
        nuevoNombre,
        nuevaEspecialidad.trim() || null,
      );
      setNuevoNombre("");
      setNuevaEspecialidad("");
      setMensaje(`Profesional "${p.nombre}" creado.`);
      setProfesionales((prev) => [...prev, p]);
      setSeleccion(p.id);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function guardarFicha() {
    if (seleccion === null || !borrador) return;
    limpiarAvisos();
    try {
      await api.profesionalActualizar(
        seleccion,
        borrador.nombre,
        borrador.especialidad.trim() || null,
        borrador.activo,
      );
      setMensaje("Ficha guardada.");
      const nombre = borrador.nombre.trim();
      const especialidad = borrador.especialidad.trim() || null;
      setProfesionales((prev) =>
        prev.map((x) =>
          x.id === seleccion ? { ...x, nombre, especialidad, activo: borrador.activo } : x,
        ),
      );
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function guardarHorarios() {
    if (seleccion === null || cargandoHorarios) return;
    limpiarAvisos();
    try {
      await api.horarioReemplazar(seleccion, horarios);
      setMensaje("Horarios guardados.");
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function eliminarProfesional() {
    if (seleccion === null) return;
    limpiarAvisos();
    try {
      await api.profesionalEliminar(seleccion);
      setMensaje("Profesional eliminado.");
      setProfesionales((prev) => prev.filter((x) => x.id !== seleccion));
      setSeleccion(null);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  function agregarHorario() {
    const hueco = primerHuecoLibre(horarios);
    if (!hueco) {
      setError(
        "No quedan espacios libres en la semana. Quitá o acortá un horario primero.",
      );
      return;
    }
    setHorarios((prev) => [...prev, hueco]);
  }

  async function crearServicio() {
    limpiarAvisos();
    if (!duracionValida(nuevaDuracion)) {
      setError("La duración debe estar entre 5 y 720 minutos.");
      return;
    }
    try {
      const s = await api.servicioCrear(nuevoServicio, nuevaDuracion);
      setMensaje(`Servicio "${s.nombre}" creado.`);
      setNuevoServicio("");
      setNuevaDuracion(30);
      setServicios((prev) => [...prev, s]);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function guardarServicio(s: Servicio) {
    limpiarAvisos();
    if (!duracionValida(s.duracion_min)) {
      setError("La duración debe estar entre 5 y 720 minutos.");
      return;
    }
    try {
      await api.servicioActualizar(s.id, s.nombre, s.duracion_min, s.activo);
      setMensaje("Servicio guardado.");
      // el estado local ya tiene los valores editados: no hace falta re-fetch
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function eliminarServicio(s: Servicio) {
    limpiarAvisos();
    try {
      await api.servicioEliminar(s.id);
      setMensaje(`Servicio "${s.nombre}" eliminado.`);
      setServicios((prev) => prev.filter((x) => x.id !== s.id));
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <div className="seccion">
      {error && (
        <div className="banner error" role="alert">
          {error}
        </div>
      )}
      {mensaje && <div className="banner ok">{mensaje}</div>}

      <div className="grid-2">
        <section className="tarjeta">
          <h2>Profesionales</h2>
          <form
            className="fila-alta"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void crearProfesional();
            }}
          >
            <input
              placeholder="Nombre *"
              maxLength={120}
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.currentTarget.value)}
            />
            <input
              placeholder="Especialidad"
              maxLength={80}
              value={nuevaEspecialidad}
              onChange={(e) => setNuevaEspecialidad(e.currentTarget.value)}
            />
            <button className="btn" type="submit">
              + Agregar
            </button>
          </form>

          <ul className="lista">
            {profesionales.length === 0 && (
              <li className="vacio">Sin profesionales todavía.</li>
            )}
            {profesionales.map((p) => (
              <li
                key={p.id}
                className={p.id === seleccion ? "item activo" : "item"}
                onClick={() => setSeleccion(p.id)}
              >
                <span className="item-nombre">
                  {p.nombre}
                  {!p.activo && <span className="badge">inactivo</span>}
                </span>
                <span className="item-detalle">{p.especialidad}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="tarjeta">
          <h2>Ficha y horarios</h2>
          {!borrador && (
            <p className="vacio">Elegí un profesional de la lista para editar.</p>
          )}
          {borrador && seleccion !== null && (
            <>
              <div className="campo">
                <label htmlFor="ficha-nombre">Nombre</label>
                <input
                  id="ficha-nombre"
                  maxLength={120}
                  value={borrador.nombre}
                  onChange={(e) =>
                    setBorrador({ ...borrador, nombre: e.currentTarget.value })
                  }
                />
              </div>
              <div className="campo">
                <label htmlFor="ficha-especialidad">Especialidad</label>
                <input
                  id="ficha-especialidad"
                  maxLength={80}
                  value={borrador.especialidad}
                  onChange={(e) =>
                    setBorrador({ ...borrador, especialidad: e.currentTarget.value })
                  }
                />
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={borrador.activo}
                  onChange={(e) =>
                    setBorrador({ ...borrador, activo: e.currentTarget.checked })
                  }
                />
                Activo (puede recibir turnos)
              </label>

              <h3>Horarios semanales</h3>
              {cargandoHorarios && <p className="vacio">Cargando horarios…</p>}
              {!cargandoHorarios && horarios.length === 0 && (
                <p className="vacio">Sin horarios cargados.</p>
              )}
              {horarios.map((h, i) => (
                <div
                  className="fila-horario"
                  key={`${h.dia_semana}-${h.hora_inicio}-${h.hora_fin}-${i}`}
                >
                  <select
                    value={h.dia_semana}
                    onChange={(e) => {
                      const copia = [...horarios];
                      copia[i] = { ...h, dia_semana: Number(e.currentTarget.value) };
                      setHorarios(copia);
                    }}
                  >
                    {DIAS.map((d, idx) => (
                      <option key={d} value={idx}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={h.hora_inicio}
                    onChange={(e) => {
                      const copia = [...horarios];
                      copia[i] = { ...h, hora_inicio: e.currentTarget.value };
                      setHorarios(copia);
                    }}
                  />
                  <span>a</span>
                  <input
                    type="time"
                    value={h.hora_fin}
                    onChange={(e) => {
                      const copia = [...horarios];
                      copia[i] = { ...h, hora_fin: e.currentTarget.value };
                      setHorarios(copia);
                    }}
                  />
                  <button
                    className="btn-icono"
                    title="Quitar horario"
                    onClick={() => setHorarios(horarios.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button className="btn btn-secundario" onClick={agregarHorario}>
                + Agregar horario
              </button>

              <div className="acciones">
                <button className="btn btn-primario" onClick={() => void guardarFicha()}>
                  Guardar ficha
                </button>
                <button
                  className="btn btn-primario"
                  disabled={cargandoHorarios}
                  onClick={() => void guardarHorarios()}
                >
                  Guardar horarios
                </button>
                <button
                  className="btn btn-peligro"
                  onClick={() => {
                    if (confProf.armado === seleccion) {
                      confProf.limpiar();
                      void eliminarProfesional();
                    } else {
                      confProf.armar(seleccion);
                    }
                  }}
                >
                  {confProf.armado === seleccion ? "¿Seguro?" : "Eliminar"}
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      <section className="tarjeta">
        <h2>Servicios</h2>
        <form
          className="fila-alta"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void crearServicio();
          }}
        >
          <input
            placeholder="Nombre del servicio *"
            maxLength={120}
            value={nuevoServicio}
            onChange={(e) => setNuevoServicio(e.currentTarget.value)}
          />
          <input
            type="number"
            min={5}
            max={720}
            step={5}
            aria-label="Duración en minutos"
            value={Number.isFinite(nuevaDuracion) ? nuevaDuracion : ""}
            onChange={(e) =>
              setNuevaDuracion(
                e.currentTarget.value === "" ? Number.NaN : Number(e.currentTarget.value),
              )
            }
          />
          <span className="unidad">min</span>
          <button className="btn" type="submit">
            + Agregar
          </button>
        </form>

        <ul className="lista">
          {servicios.length === 0 && (
            <li className="vacio">Sin servicios todavía.</li>
          )}
          {servicios.map((s) => (
            <li className="item item-servicio" key={s.id}>
              <input
                className="input-nombre"
                value={s.nombre}
                maxLength={120}
                aria-label="Nombre del servicio"
                onChange={(e) =>
                  setServicios(
                    servicios.map((x) =>
                      x.id === s.id ? { ...x, nombre: e.currentTarget.value } : x,
                    ),
                  )
                }
              />
              <input
                className="input-duracion"
                type="number"
                min={5}
                max={720}
                step={5}
                aria-label="Duración en minutos"
                value={Number.isFinite(s.duracion_min) ? s.duracion_min : ""}
                onChange={(e) =>
                  setServicios(
                    servicios.map((x) =>
                      x.id === s.id
                        ? {
                            ...x,
                            duracion_min:
                              e.currentTarget.value === ""
                                ? Number.NaN
                                : Number(e.currentTarget.value),
                          }
                        : x,
                    ),
                  )
                }
              />
              <span className="unidad">min</span>
              <label className="check">
                <input
                  type="checkbox"
                  checked={s.activo}
                  onChange={(e) =>
                    setServicios(
                      servicios.map((x) =>
                        x.id === s.id ? { ...x, activo: e.currentTarget.checked } : x,
                      ),
                    )
                  }
                />
                Activo
              </label>
              <div className="acciones">
                <button className="btn" onClick={() => void guardarServicio(s)}>
                  Guardar
                </button>
                <button
                  className="btn btn-peligro"
                  onClick={() => {
                    if (confServ.armado === s.id) {
                      confServ.limpiar();
                      void eliminarServicio(s);
                    } else {
                      confServ.armar(s.id);
                    }
                  }}
                >
                  {confServ.armado === s.id ? "¿Seguro?" : "Eliminar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

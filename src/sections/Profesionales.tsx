import { useCallback, useEffect, useState } from "react";
import {
  api,
  DIAS,
  type HorarioInput,
  type Profesional,
  type Servicio,
} from "../api";

type Borrador = { nombre: string; especialidad: string; activo: boolean };

function formatearEspecialidad(e: string | null): string {
  return e ?? "";
}

export default function Profesionales() {
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [horarios, setHorarios] = useState<HorarioInput[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [confirmaProf, setConfirmaProf] = useState<number | null>(null);
  const [confirmaServ, setConfirmaServ] = useState<number | null>(null);

  // alta rápida de profesional
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaEspecialidad, setNuevaEspecialidad] = useState("");

  // alta de servicio
  const [nuevoServicio, setNuevoServicio] = useState("");
  const [nuevaDuracion, setNuevaDuracion] = useState(30);

  const mostrarError = (e: unknown) => setError(String(e));
  const limpiar = () => {
    setError(null);
    setMensaje(null);
  };

  const recargarProfesionales = useCallback(async () => {
    try {
      setProfesionales(await api.profesionalListar());
    } catch (e) {
      mostrarError(e);
    }
  }, []);

  const recargarServicios = useCallback(async () => {
    try {
      setServicios(await api.servicioListar(true));
    } catch (e) {
      mostrarError(e);
    }
  }, []);

  useEffect(() => {
    void recargarProfesionales();
    void recargarServicios();
  }, [recargarProfesionales, recargarServicios]);

  // al seleccionar un profesional: cargar ficha + horarios
  useEffect(() => {
    if (seleccion === null) {
      setBorrador(null);
      setHorarios([]);
      return;
    }
    const p = profesionales.find((x) => x.id === seleccion);
    if (p) {
      setBorrador({
        nombre: p.nombre,
        especialidad: formatearEspecialidad(p.especialidad),
        activo: p.activo,
      });
    }
    api
      .horarioListar(seleccion)
      .then((hs) =>
        setHorarios(
          hs.map((h) => ({
            dia_semana: h.dia_semana,
            hora_inicio: h.hora_inicio,
            hora_fin: h.hora_fin,
          })),
        ),
      )
      .catch(mostrarError);
  }, [seleccion, profesionales]);

  async function crearProfesional() {
    limpiar();
    try {
      const p = await api.profesionalCrear(
        nuevoNombre,
        nuevaEspecialidad.trim() || null,
      );
      setNuevoNombre("");
      setNuevaEspecialidad("");
      setMensaje(`Profesional "${p.nombre}" creado.`);
      await recargarProfesionales();
      setSeleccion(p.id);
    } catch (e) {
      mostrarError(e);
    }
  }

  async function guardarFicha() {
    if (seleccion === null || !borrador) return;
    limpiar();
    try {
      await api.profesionalActualizar(
        seleccion,
        borrador.nombre,
        borrador.especialidad.trim() || null,
        borrador.activo,
      );
      setMensaje("Ficha guardada.");
      await recargarProfesionales();
    } catch (e) {
      mostrarError(e);
    }
  }

  async function guardarHorarios() {
    if (seleccion === null) return;
    limpiar();
    try {
      await api.horarioReemplazar(seleccion, horarios);
      setMensaje("Horarios guardados.");
    } catch (e) {
      mostrarError(e);
    }
  }

  async function eliminarProfesional() {
    if (seleccion === null) return;
    limpiar();
    try {
      await api.profesionalEliminar(seleccion);
      setMensaje("Profesional eliminado.");
      setSeleccion(null);
      await recargarProfesionales();
    } catch (e) {
      mostrarError(e);
    }
  }

  function agregarHorario() {
    const dias = new Set(horarios.map((h) => h.dia_semana));
    const diaLibre = [1, 2, 3, 4, 5, 6, 0].find((d) => !dias.has(d)) ?? 1;
    setHorarios([
      ...horarios,
      { dia_semana: diaLibre, hora_inicio: "09:00", hora_fin: "18:00" },
    ]);
  }

  async function crearServicio() {
    limpiar();
    try {
      const s = await api.servicioCrear(nuevoServicio, nuevaDuracion);
      setMensaje(`Servicio "${s.nombre}" creado.`);
      setNuevoServicio("");
      setNuevaDuracion(30);
      await recargarServicios();
    } catch (e) {
      mostrarError(e);
    }
  }

  async function guardarServicio(s: Servicio) {
    limpiar();
    try {
      await api.servicioActualizar(s.id, s.nombre, s.duracion_min, s.activo);
      setMensaje("Servicio guardado.");
      await recargarServicios();
    } catch (e) {
      mostrarError(e);
    }
  }

  async function eliminarServicio(s: Servicio) {
    limpiar();
    try {
      await api.servicioEliminar(s.id);
      setMensaje(`Servicio "${s.nombre}" eliminado.`);
      await recargarServicios();
    } catch (e) {
      mostrarError(e);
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
            onSubmit={(e) => {
              e.preventDefault();
              void crearProfesional();
            }}
          >
            <input
              placeholder="Nombre *"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.currentTarget.value)}
            />
            <input
              placeholder="Especialidad"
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
              {horarios.length === 0 && (
                <p className="vacio">Sin horarios cargados.</p>
              )}
              {horarios.map((h, i) => (
                <div className="fila-horario" key={i}>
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
                <button className="btn btn-primario" onClick={() => void guardarHorarios()}>
                  Guardar horarios
                </button>
                <button
                  className="btn btn-peligro"
                  onClick={() => {
                    if (confirmaProf === seleccion) {
                      setConfirmaProf(null);
                      void eliminarProfesional();
                    } else {
                      setConfirmaProf(seleccion);
                      window.setTimeout(() => setConfirmaProf(null), 4000);
                    }
                  }}
                >
                  {confirmaProf === seleccion ? "¿Seguro?" : "Eliminar"}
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
          onSubmit={(e) => {
            e.preventDefault();
            void crearServicio();
          }}
        >
          <input
            placeholder="Nombre del servicio *"
            value={nuevoServicio}
            onChange={(e) => setNuevoServicio(e.currentTarget.value)}
          />
          <input
            type="number"
            min={5}
            max={720}
            step={5}
            aria-label="Duración en minutos"
            value={nuevaDuracion}
            onChange={(e) => setNuevaDuracion(Number(e.currentTarget.value))}
            title="Duración en minutos"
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
                value={s.duracion_min}
                onChange={(e) =>
                  setServicios(
                    servicios.map((x) =>
                      x.id === s.id
                        ? { ...x, duracion_min: Number(e.currentTarget.value) }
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
                    if (confirmaServ === s.id) {
                      setConfirmaServ(null);
                      void eliminarServicio(s);
                    } else {
                      setConfirmaServ(s.id);
                      window.setTimeout(() => setConfirmaServ(null), 4000);
                    }
                  }}
                >
                  {confirmaServ === s.id ? "¿Seguro?" : "Eliminar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { api, mensajeError, type Cliente } from "../api";

type Borrador = {
  nombre: string;
  telefono: string;
  email: string;
  notas: string;
};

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

const vacio = (c: Cliente): Borrador => ({
  nombre: c.nombre,
  telefono: c.telefono ?? "",
  email: c.email ?? "",
  notas: c.notas ?? "",
});

export default function Clientes() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const conf = useConfirmacion();

  // alta rápida
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevoTelefono, setNuevoTelefono] = useState("");

  const limpiarAvisos = () => {
    setError(null);
    setMensaje(null);
  };

  // Carga inicial + refiltro con debounce. Después los updates son locales.
  useEffect(() => {
    let cancelado = false;
    const t = window.setTimeout(() => {
      api
        .clienteListar(busqueda.trim() || null)
        .then((cs) => {
          if (!cancelado) setClientes(cs);
        })
        .catch((e) => {
          if (!cancelado) setError(mensajeError(e));
        });
    }, 200);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
  }, [busqueda]);

  // Al cambiar de selección: borrador local desde la lista ya cargada.
  useEffect(() => {
    conf.limpiar();
    if (seleccion === null) {
      setBorrador(null);
      return;
    }
    const c = clientes.find((x) => x.id === seleccion);
    setBorrador(c ? vacio(c) : null);
    // clientes se lee al momento del cambio a propósito
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccion]);

  async function crearCliente() {
    limpiarAvisos();
    try {
      const c = await api.clienteCrear(nuevoNombre, nuevoTelefono, null, null);
      setMensaje(`Cliente "${c.nombre}" creado.`);
      setNuevoNombre("");
      setNuevoTelefono("");
      setClientes((prev) => [...prev, c].sort(byNombre));
      setSeleccion(c.id);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function guardarFicha() {
    if (seleccion === null || !borrador) return;
    limpiarAvisos();
    try {
      const actualizado = await api.clienteActualizar(
        seleccion,
        borrador.nombre,
        borrador.telefono,
        borrador.email,
        borrador.notas,
      );
      setMensaje("Ficha guardada.");
      setBorrador(vacio(actualizado));
      setClientes((prev) =>
        prev.map((x) => (x.id === seleccion ? actualizado : x)).sort(byNombre),
      );
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  async function eliminarCliente() {
    if (seleccion === null) return;
    limpiarAvisos();
    try {
      await api.clienteEliminar(seleccion);
      setMensaje("Cliente eliminado.");
      setClientes((prev) => prev.filter((x) => x.id !== seleccion));
      setSeleccion(null);
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  const actual = clientes.find((x) => x.id === seleccion);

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
          <h2>Clientes</h2>
          <form
            className="fila-alta"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void crearCliente();
            }}
          >
            <input
              placeholder="Nombre *"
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
            <button className="btn" type="submit">
              + Agregar
            </button>
          </form>

          <input
            className="buscar"
            placeholder="Buscar por nombre, teléfono o email…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.currentTarget.value)}
          />

          <ul className="lista">
            {clientes.length === 0 && (
              <li className="vacio">
                {busqueda ? "Ningún cliente coincide con la búsqueda." : "Sin clientes todavía."}
              </li>
            )}
            {clientes.map((c) => (
              <li
                key={c.id}
                className={c.id === seleccion ? "item activo" : "item"}
                onClick={() => setSeleccion(c.id)}
              >
                <span className="item-nombre">
                  {c.nombre}
                  {c.turnos > 0 && <span className="badge">{c.turnos} turnos</span>}
                </span>
                <span className="item-detalle">{c.telefono}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="tarjeta">
          <h2>Ficha del cliente</h2>
          {!borrador && (
            <p className="vacio">Elegí un cliente de la lista para editar.</p>
          )}
          {borrador && seleccion !== null && (
            <>
              <div className="campo">
                <label htmlFor="cliente-nombre">Nombre</label>
                <input
                  id="cliente-nombre"
                  maxLength={120}
                  value={borrador.nombre}
                  onChange={(e) =>
                    setBorrador({ ...borrador, nombre: e.currentTarget.value })
                  }
                />
              </div>
              <div className="campo">
                <label htmlFor="cliente-tel">Teléfono</label>
                <input
                  id="cliente-tel"
                  maxLength={40}
                  value={borrador.telefono}
                  onChange={(e) =>
                    setBorrador({ ...borrador, telefono: e.currentTarget.value })
                  }
                />
              </div>
              <div className="campo">
                <label htmlFor="cliente-email">Email</label>
                <input
                  id="cliente-email"
                  maxLength={254}
                  value={borrador.email}
                  onChange={(e) =>
                    setBorrador({ ...borrador, email: e.currentTarget.value })
                  }
                />
              </div>
              <div className="campo">
                <label htmlFor="cliente-notas">Notas</label>
                <textarea
                  id="cliente-notas"
                  rows={3}
                  maxLength={1000}
                  value={borrador.notas}
                  onChange={(e) =>
                    setBorrador({ ...borrador, notas: e.currentTarget.value })
                  }
                />
              </div>

              <div className="acciones">
                <button className="btn btn-primario" onClick={() => void guardarFicha()}>
                  Guardar ficha
                </button>
                <button
                  className="btn btn-peligro"
                  disabled={(actual?.turnos ?? 0) > 0}
                  title={
                    (actual?.turnos ?? 0) > 0
                      ? "Tiene turnos en el historial: no se puede eliminar"
                      : undefined
                  }
                  onClick={() => {
                    if (conf.armado === seleccion) {
                      conf.limpiar();
                      void eliminarCliente();
                    } else {
                      conf.armar(seleccion);
                    }
                  }}
                >
                  {conf.armado === seleccion ? "¿Seguro?" : "Eliminar"}
                </button>
              </div>
              {(actual?.turnos ?? 0) > 0 && (
                <p className="nota">
                  Tiene {actual?.turnos} turno(s) en el historial: por eso no se puede
                  eliminar.
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function byNombre(a: Cliente, b: Cliente): number {
  return a.nombre.localeCompare(b.nombre, "es");
}

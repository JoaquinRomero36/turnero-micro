import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { api, mensajeError, type DbInfo } from "../api";

export default function Configuracion() {
  const [db, setDb] = useState<DbInfo | null>(null);
  const [version, setVersion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    api
      .dbInfo()
      .then(setDb)
      .catch((e) => setError(mensajeError(e)));
    getVersion()
      .then(setVersion)
      .catch(() => setVersion(""));
  }, []);

  async function mostrarUbicacion() {
    if (!db) return;
    setError(null);
    setAviso(null);
    try {
      await revealItemInDir(db.db_path);
      setAviso("Se abrió la ubicación del archivo en el explorador.");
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
      {aviso && <div className="banner ok">{aviso}</div>}

      <section className="tarjeta">
        <h2>Datos y respaldo</h2>
        <p>
          Turnero guarda toda la información en un único archivo en esta
          computadora. No se envía nada a internet.
        </p>
        <div className="campo">
          <label>Ubicación del archivo</label>
          {db ? (
            <code className="ruta-db">{db.db_path}</code>
          ) : (
            <p className="vacio">Cargando…</p>
          )}
        </div>
        <div className="acciones">
          <button
            className="btn"
            onClick={() => void mostrarUbicacion()}
            disabled={!db}
          >
            Mostrar archivo en el explorador
          </button>
        </div>
        <div className="aviso-respaldo">
          <strong>Cómo hacer un respaldo</strong>
          <ol>
            <li>
              Hacé clic en “Mostrar archivo en el explorador” para ubicar{" "}
              <code>turnero.db</code>.
            </li>
            <li>Cerrá Turnero.</li>
            <li>
              Copiá el archivo <code>turnero.db</code> a un pendrive o a otra
              carpeta segura.
            </li>
            <li>
              Para restaurarlo, con Turnero cerrado, copiá el respaldo en la misma
              ubicación reemplazando el archivo actual.
            </li>
          </ol>
        </div>
      </section>

      <section className="tarjeta">
        <h2>Acerca de Turnero</h2>
        <ul className="resumen-lista">
          <li>
            <strong>Versión:</strong> {version || "—"}
          </li>
          <li>
            <strong>Funcionamiento:</strong> 100% local, sin internet ni cuentas.
          </li>
          <li>
            <strong>Datos:</strong> se guardan solamente en esta computadora.
          </li>
        </ul>
        <p className="nota">
          Ante cualquier problema, guardá una copia del archivo de datos antes de
          hacer cambios.
        </p>
      </section>
    </div>
  );
}

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";

type DbInfo = {
  db_path: string;
  tablas: number;
  migracion: number;
};

const SECCIONES = [
  "Panel",
  "Agenda",
  "Profesionales",
  "Clientes",
  "Configuración",
];

function App() {
  const [db, setDb] = useState<DbInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    invoke<DbInfo>("db_info")
      .then(setDb)
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Turnero</h1>
        <nav>
          {SECCIONES.map((s, i) => (
            <span key={s} className={i === 0 ? "nav-item activa" : "nav-item"}>
              {s}
            </span>
          ))}
        </nav>
      </header>

      <main className="contenido">
        <section className="tarjeta">
          <h2>Estado del sistema</h2>
          {error && <p className="error">Error al consultar la base: {error}</p>}
          {db && (
            <ul>
              <li>
                <strong>Base de datos:</strong> conectada
              </li>
              <li>
                <strong>Archivo:</strong> <code>{db.db_path}</code>
              </li>
              <li>
                <strong>Migración aplicada:</strong> v{db.migracion}
              </li>
              <li>
                <strong>Tablas:</strong> {db.tablas}
              </li>
            </ul>
          )}
          {!db && !error && <p>Conectando con Rust…</p>}
        </section>

        <section className="tarjeta pendiente">
          <h2>Próximas fases</h2>
          <p>
            Fase 2: profesionales, horarios y servicios. Fase 3: agenda y turnos.
            Fase 4: panel administrativo y recordatorios. Fase 5: instalador.
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Profesionales from "./sections/Profesionales";
import "./App.css";

type DbInfo = {
  db_path: string;
  tablas: number;
  migracion: number;
};

const SECCIONES = [
  { id: "panel", etiqueta: "Panel" },
  { id: "agenda", etiqueta: "Agenda" },
  { id: "profesionales", etiqueta: "Profesionales" },
  { id: "clientes", etiqueta: "Clientes" },
  { id: "config", etiqueta: "Configuración" },
] as const;

type SeccionId = (typeof SECCIONES)[number]["id"];

function Panel() {
  const [db, setDb] = useState<DbInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    invoke<DbInfo>("db_info")
      .then(setDb)
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <div className="seccion">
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
          Fase 3: agenda y turnos. Fase 4: panel administrativo y recordatorios.
          Fase 5: instalador.
        </p>
      </section>
    </div>
  );
}

function EnConstruccion({ titulo, fase }: { titulo: string; fase: string }) {
  return (
    <div className="seccion">
      <section className="tarjeta pendiente">
        <h2>{titulo}</h2>
        <p>Sección disponible en la {fase}.</p>
      </section>
    </div>
  );
}

function App() {
  const [seccion, setSeccion] = useState<SeccionId>("panel");

  return (
    <div className="app">
      <header className="topbar">
        <h1>Turnero</h1>
        <nav>
          {SECCIONES.map((s) => (
            <button
              key={s.id}
              className={s.id === seccion ? "nav-item activa" : "nav-item"}
              onClick={() => setSeccion(s.id)}
            >
              {s.etiqueta}
            </button>
          ))}
        </nav>
      </header>

      <main className="contenido">
        {seccion === "panel" && <Panel />}
        {seccion === "profesionales" && <Profesionales />}
        {seccion === "agenda" && <EnConstruccion titulo="Agenda" fase="fase 3" />}
        {seccion === "clientes" && <EnConstruccion titulo="Clientes" fase="fase 3" />}
        {seccion === "config" && (
          <EnConstruccion titulo="Configuración" fase="fase 4" />
        )}
      </main>
    </div>
  );
}

export default App;

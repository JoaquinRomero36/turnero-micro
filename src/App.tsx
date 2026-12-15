import { useEffect, useState } from "react";
import {
  api,
  mensajeError,
  type DbInfo,
  type PanelResumen,
} from "./api";
import Agenda from "./sections/Agenda";
import Clientes from "./sections/Clientes";
import Profesionales from "./sections/Profesionales";
import Recordatorios from "./sections/Recordatorios";
import "./App.css";

const SECCIONES = [
  { id: "agenda", etiqueta: "Agenda" },
  { id: "recordatorios", etiqueta: "Recordatorios" },
  { id: "clientes", etiqueta: "Clientes" },
  { id: "profesionales", etiqueta: "Profesionales" },
  { id: "panel", etiqueta: "Panel" },
  { id: "config", etiqueta: "Configuración" },
] as const;

type SeccionId = (typeof SECCIONES)[number]["id"];

function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function Panel() {
  const [db, setDb] = useState<DbInfo | null>(null);
  const [resumen, setResumen] = useState<PanelResumen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    api
      .dbInfo()
      .then(setDb)
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    setCargando(true);
    api
      .panelResumen(hoy())
      .then(setResumen)
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargando(false));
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

      <section className="tarjeta">
        <h2>Resumen del día ({hoy()})</h2>
        {cargando && <p className="vacio">Cargando…</p>}
        {!cargando && resumen && (
          <ul className="resumen-lista">
            <li>
              <strong>Profesionales activos:</strong>{" "}
              {resumen.profesionales_activos}
            </li>
            <li>
              <strong>Clientes totales:</strong> {resumen.clientes_totales}
            </li>
            <li>
              <strong>Servicios activos:</strong> {resumen.servicios_activos}
            </li>
            <li>
              <strong>Turnos hoy:</strong> {resumen.turnos_hoy_total}
            </li>
            <li>
              <strong>Pendientes:</strong> {resumen.turnos_hoy_pendiente}
            </li>
            <li>
              <strong>Confirmados:</strong> {resumen.turnos_hoy_confirmado}
            </li>
            <li>
              <strong>Atendidos:</strong> {resumen.turnos_hoy_atendido}
            </li>
            <li>
              <strong>Cancelados:</strong> {resumen.turnos_hoy_cancelado}
            </li>
            <li>
              <strong>Ausentes:</strong> {resumen.turnos_hoy_ausente}
            </li>
            <li>
              <strong>Recordatorios pendientes:</strong>{" "}
              {resumen.recordatorios_pendientes}
            </li>
          </ul>
        )}
      </section>

      <section className="tarjeta pendiente">
        <h2>Próximas fases</h2>
        <p>Fase 5: instalador y README para el cliente.</p>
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
  const [seccion, setSeccion] = useState<SeccionId>("agenda");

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
        {seccion === "agenda" && <Agenda />}
        {seccion === "clientes" && <Clientes />}
        {seccion === "recordatorios" && <Recordatorios />}
        {seccion === "config" && (
          <EnConstruccion titulo="Configuración" fase="fase 5" />
        )}
      </main>
    </div>
  );
}

export default App;

-- Esquema inicial de Turnero.
-- Convención: fechas 'YYYY-MM-DD', horas 'HH:MM', estados como TEXT con CHECK.

CREATE TABLE profesionales (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre      TEXT    NOT NULL,
    especialidad TEXT,
    activo      INTEGER NOT NULL DEFAULT 1,
    creado_en   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- dia_semana: 0 = domingo, 6 = sábado
CREATE TABLE horarios (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    profesional_id INTEGER NOT NULL REFERENCES profesionales (id) ON DELETE CASCADE,
    dia_semana     INTEGER NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    hora_inicio    TEXT    NOT NULL,
    hora_fin       TEXT    NOT NULL
);

CREATE TABLE servicios (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre       TEXT    NOT NULL,
    duracion_min INTEGER NOT NULL DEFAULT 30,
    activo       INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE clientes (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre    TEXT NOT NULL,
    telefono  TEXT,
    email     TEXT,
    notas     TEXT,
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE turnos (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    profesional_id     INTEGER NOT NULL REFERENCES profesionales (id),
    cliente_id         INTEGER NOT NULL REFERENCES clientes (id),
    servicio_id        INTEGER REFERENCES servicios (id),
    fecha              TEXT    NOT NULL,
    hora               TEXT    NOT NULL,
    estado             TEXT    NOT NULL DEFAULT 'pendiente'
                             CHECK (estado IN ('pendiente', 'confirmado', 'atendido', 'cancelado', 'ausente')),
    motivo_cancelacion TEXT,
    notas              TEXT,
    creado_en          TEXT    NOT NULL DEFAULT (datetime('now')),
    actualizado_en     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_turnos_fecha ON turnos (fecha);
CREATE INDEX idx_turnos_profesional_fecha ON turnos (profesional_id, fecha);
CREATE INDEX idx_turnos_cliente ON turnos (cliente_id);

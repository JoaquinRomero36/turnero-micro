-- Migración 0002: recordatorios in-app.
-- Un recordatorio está vinculado a un turno y se dispara en una fecha/hora dada.
-- `enviado` indica si ya se mostró al usuario (0 = pendiente, 1 = enviado).

CREATE TABLE recordatorios (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    turno_id    INTEGER NOT NULL REFERENCES turnos (id) ON DELETE CASCADE,
    fecha_hora  TEXT    NOT NULL,
    mensaje     TEXT    NOT NULL,
    enviado     INTEGER NOT NULL DEFAULT 0,
    creado_en   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_recordatorios_turno ON recordatorios (turno_id);
CREATE INDEX idx_recordatorios_pendientes ON recordatorios (enviado, fecha_hora);

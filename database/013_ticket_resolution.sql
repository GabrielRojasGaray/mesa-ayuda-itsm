USE mesa_ayuda;

/* ==========================================
   CONFIRMACIÓN Y REAPERTURA DE TICKETS
========================================== */

ALTER TABLE tickets

    ADD COLUMN closure_type ENUM(
        'Solicitante',
        'Administrador',
        'Automatico'
    ) NULL,

    ADD COLUMN confirmation_due_at DATETIME(3) NULL,

    ADD COLUMN sla_paused_ms BIGINT UNSIGNED
        NOT NULL DEFAULT 0,

    ADD COLUMN reopen_count INT UNSIGNED
        NOT NULL DEFAULT 0,

    ADD CONSTRAINT chk_ticket_closure_type
        CHECK (
            closure_type IS NULL
            OR status = 'Cerrado'
        ),

    ADD CONSTRAINT chk_ticket_confirmation_due
        CHECK (
            confirmation_due_at IS NULL
            OR (
                status = 'Resuelto'
                AND resolved_at IS NOT NULL
                AND confirmation_due_at > resolved_at
            )
        ),

    ADD INDEX idx_ticket_confirmation_due (
        status,
        confirmation_due_at
    );


/* ==========================================
   IDENTIFICACIÓN DEL TIPO DE MOVIMIENTO
========================================== */

ALTER TABLE ticket_status_changes

    ADD COLUMN event_type ENUM(
        'Inicio',
        'Resolucion',
        'Reapertura',
        'Confirmacion',
        'Cierre administrativo',
        'Cierre automatico'
    ) NULL;


/* ==========================================
   CLASIFICAR MOVIMIENTOS EXISTENTES
========================================== */

UPDATE ticket_status_changes

SET event_type = CASE

    WHEN previous_status = 'Abierto'
         AND new_status = 'En Proceso'
        THEN 'Inicio'

    WHEN previous_status = 'En Proceso'
         AND new_status = 'Resuelto'
        THEN 'Resolucion'

    WHEN previous_status = 'Resuelto'
         AND new_status = 'Cerrado'
        THEN 'Cierre administrativo'

    WHEN previous_status = 'Resuelto'
         AND new_status = 'En Proceso'
        THEN 'Reapertura'

    ELSE NULL

END

WHERE event_type IS NULL;


/* ==========================================
   IDENTIFICAR CIERRES ADMINISTRATIVOS PREVIOS
========================================== */

UPDATE tickets

SET closure_type = 'Administrador'

WHERE status = 'Cerrado'
  AND closure_type IS NULL;
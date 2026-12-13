USE mesa_ayuda;

/* ==========================================
   CONFIGURACIÓN DE CIERRE AUTOMÁTICO
========================================== */

ALTER TABLE sla_policies

    ADD COLUMN confirmation_days TINYINT UNSIGNED
        NOT NULL DEFAULT 2,

    ADD CONSTRAINT chk_sla_confirmation_days
        CHECK (
            confirmation_days BETWEEN 1 AND 30
        );


/* ==========================================
   AUTOR DE MOVIMIENTOS AUTOMÁTICOS
========================================== */

ALTER TABLE ticket_status_changes

    MODIFY COLUMN changed_by INT UNSIGNED NULL,

    ADD CONSTRAINT chk_ticket_status_change_actor
        CHECK (
            (
                event_type IS NOT NULL
                AND event_type = 'Cierre automatico'
                AND changed_by IS NULL
            )
            OR
            (
                changed_by IS NOT NULL
                AND (
                    event_type IS NULL
                    OR event_type <> 'Cierre automatico'
                )
            )
        );
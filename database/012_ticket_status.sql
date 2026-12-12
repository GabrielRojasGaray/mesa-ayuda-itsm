USE mesa_ayuda;

/* ==========================================
   RESOLUCIÓN Y CIERRE DE TICKETS
========================================== */

ALTER TABLE tickets

    ADD COLUMN solution TEXT NULL,

    ADD COLUMN resolved_at DATETIME(3) NULL,

    ADD COLUMN closed_at DATETIME(3) NULL,

    ADD CONSTRAINT chk_ticket_solution
        CHECK (
            solution IS NULL
            OR CHAR_LENGTH(TRIM(solution)) > 0
        ),

    ADD CONSTRAINT chk_ticket_resolution
        CHECK (
            (
                status IN ('Abierto', 'En Proceso')
                AND solution IS NULL
                AND resolved_at IS NULL
                AND closed_at IS NULL
            )
            OR
            (
                status = 'Resuelto'
                AND solution IS NOT NULL
                AND resolved_at IS NOT NULL
                AND closed_at IS NULL
            )
            OR
            (
                status = 'Cerrado'
                AND solution IS NOT NULL
                AND resolved_at IS NOT NULL
                AND closed_at IS NOT NULL
                AND closed_at >= resolved_at
            )
        );


/* ==========================================
   HISTORIAL DE CAMBIOS DE ESTADO
========================================== */

CREATE TABLE ticket_status_changes (

    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    ticket_id INT UNSIGNED NOT NULL,

    changed_by INT UNSIGNED NOT NULL,

    previous_status ENUM(
        'Abierto',
        'En Proceso',
        'Resuelto',
        'Cerrado'
    ) NOT NULL,

    new_status ENUM(
        'Abierto',
        'En Proceso',
        'Resuelto',
        'Cerrado'
    ) NOT NULL,

    observation TEXT NULL,

    created_at DATETIME(3) NOT NULL,

    CONSTRAINT fk_status_change_ticket
        FOREIGN KEY (ticket_id)
        REFERENCES tickets(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_status_change_user
        FOREIGN KEY (changed_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_status_change_different
        CHECK (
            previous_status <> new_status
        ),

    CONSTRAINT chk_status_change_observation
        CHECK (
            observation IS NULL
            OR CHAR_LENGTH(TRIM(observation)) > 0
        ),

    INDEX idx_status_change_ticket_date (
        ticket_id,
        created_at,
        id
    )

) ENGINE=InnoDB;
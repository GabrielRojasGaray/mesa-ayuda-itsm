USE mesa_ayuda;

ALTER TABLE tickets
    ADD COLUMN assigned_to INT UNSIGNED NULL
        AFTER requester_id,

    ADD COLUMN technical_priority
        ENUM('Baja', 'Media', 'Alta', 'Crítica') NULL
        AFTER urgency,

    ADD CONSTRAINT fk_tickets_assigned_to
        FOREIGN KEY (assigned_to)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT;
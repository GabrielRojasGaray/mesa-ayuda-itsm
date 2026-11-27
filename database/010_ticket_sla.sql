USE mesa_ayuda;

ALTER TABLE tickets
    ADD COLUMN sla_policy_id INT UNSIGNED NULL,
    ADD COLUMN sla_started_at DATETIME(3) NULL,
    ADD COLUMN sla_target_minutes INT UNSIGNED NULL,
    ADD COLUMN sla_due_at DATETIME(3) NULL,

    ADD CONSTRAINT fk_tickets_sla_policy
        FOREIGN KEY (sla_policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    ADD CONSTRAINT chk_tickets_sla_complete
        CHECK (
            (
                sla_policy_id IS NULL
                AND sla_started_at IS NULL
                AND sla_target_minutes IS NULL
                AND sla_due_at IS NULL
            )
            OR
            (
                sla_policy_id IS NOT NULL
                AND sla_started_at IS NOT NULL
                AND sla_target_minutes IS NOT NULL
                AND sla_due_at IS NOT NULL
                AND sla_target_minutes > 0
                AND sla_due_at >= sla_started_at
            )
        );
        
USE mesa_ayuda;

CREATE TABLE sla_policies (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    timezone VARCHAR(50) NOT NULL DEFAULT 'America/Santiago',
    status ENUM('Borrador', 'Activa', 'Archivada')
        NOT NULL DEFAULT 'Borrador',
    created_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    active_slot TINYINT
        GENERATED ALWAYS AS (
            CASE WHEN status = 'Activa' THEN 1 ELSE NULL END
        ) STORED,

    CONSTRAINT uq_sla_active_policy UNIQUE (active_slot),

    CONSTRAINT fk_sla_policy_creator
        FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE sla_weekly_schedule (
    policy_id INT UNSIGNED NOT NULL,
    weekday TINYINT UNSIGNED NOT NULL,
    opens_at TIME NOT NULL,
    closes_at TIME NOT NULL,

    PRIMARY KEY (policy_id, weekday),

    CONSTRAINT fk_sla_schedule_policy
        FOREIGN KEY (policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_sla_schedule_weekday
        CHECK (weekday BETWEEN 1 AND 7),

    CONSTRAINT chk_sla_schedule_hours
        CHECK (
            opens_at >= '00:00:00'
            AND opens_at < closes_at
            AND closes_at < '24:00:00'
        )
) ENGINE=InnoDB;

CREATE TABLE sla_date_exceptions (
    policy_id INT UNSIGNED NOT NULL,
    exception_date DATE NOT NULL,
    description VARCHAR(200) NOT NULL,
    is_working_day BOOLEAN NOT NULL DEFAULT FALSE,
    opens_at TIME NULL,
    closes_at TIME NULL,

    PRIMARY KEY (policy_id, exception_date),

    CONSTRAINT fk_sla_exception_policy
        FOREIGN KEY (policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_sla_exception_hours
        CHECK (
            (
                is_working_day = FALSE
                AND opens_at IS NULL
                AND closes_at IS NULL
            )
            OR
            (
                is_working_day = TRUE
                AND opens_at IS NOT NULL
                AND closes_at IS NOT NULL
                AND opens_at >= '00:00:00'
                AND opens_at < closes_at
                AND closes_at < '24:00:00'
            )
        )
) ENGINE=InnoDB;

CREATE TABLE sla_priority_targets (
    policy_id INT UNSIGNED NOT NULL,
    priority ENUM('Baja', 'Media', 'Alta', 'Crítica') NOT NULL,
    target_minutes INT UNSIGNED NOT NULL,

    PRIMARY KEY (policy_id, priority),

    CONSTRAINT fk_sla_target_policy
        FOREIGN KEY (policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_sla_target_minutes
        CHECK (target_minutes > 0)
) ENGINE=InnoDB;

START TRANSACTION;

INSERT INTO sla_policies (name)
VALUES ('Calendario laboral inicial');

SET @initial_sla_policy_id = LAST_INSERT_ID();

-- Días: 1 lunes, 2 martes, ... 7 domingo.
-- La ausencia de un día significa que no se trabaja.
INSERT INTO sla_weekly_schedule (
    policy_id,
    weekday,
    opens_at,
    closes_at
)
VALUES
    (@initial_sla_policy_id, 1, '08:30:00', '18:00:00'),
    (@initial_sla_policy_id, 2, '08:30:00', '18:00:00'),
    (@initial_sla_policy_id, 3, '08:30:00', '18:00:00'),
    (@initial_sla_policy_id, 4, '08:30:00', '18:00:00'),
    (@initial_sla_policy_id, 5, '08:30:00', '17:30:00');

INSERT INTO sla_priority_targets (
    policy_id,
    priority,
    target_minutes
)
VALUES
    (@initial_sla_policy_id, 'Crítica', 120),
    (@initial_sla_policy_id, 'Alta', 240),
    (@initial_sla_policy_id, 'Media', 480),
    (@initial_sla_policy_id, 'Baja', 720);

COMMIT;
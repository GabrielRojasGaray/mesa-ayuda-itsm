USE mesa_ayuda;

CREATE TABLE sla_configuration (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    active_policy_id INT UNSIGNED NULL,

    CONSTRAINT chk_sla_configuration_singleton
        CHECK (id = 1),

    CONSTRAINT fk_sla_configuration_active_policy
        FOREIGN KEY (active_policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE=InnoDB;

INSERT INTO sla_configuration (id, active_policy_id)
VALUES (1, NULL);
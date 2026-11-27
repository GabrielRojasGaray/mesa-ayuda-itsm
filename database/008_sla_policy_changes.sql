USE mesa_ayuda;

CREATE TABLE sla_policy_changes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    policy_id INT UNSIGNED NOT NULL,
    changed_by INT UNSIGNED NOT NULL,
    section VARCHAR(30) NOT NULL,
    previous_values JSON NOT NULL,
    new_values JSON NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_sla_change_policy
        FOREIGN KEY (policy_id)
        REFERENCES sla_policies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_sla_change_user
        FOREIGN KEY (changed_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE=InnoDB;

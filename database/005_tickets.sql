USE mesa_ayuda;

CREATE TABLE tickets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    company_id INT UNSIGNED NOT NULL,
    area_id INT UNSIGNED NOT NULL,
    requester_id INT UNSIGNED NOT NULL,
    category_id INT UNSIGNED NOT NULL,
    urgency ENUM('Baja', 'Media', 'Alta') NOT NULL,
    description TEXT NOT NULL,
    status ENUM(
        'Abierto',
        'En Proceso',
        'Resuelto',
        'Cerrado'
    ) NOT NULL DEFAULT 'Abierto',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_tickets_company_area
        FOREIGN KEY (company_id, area_id)
        REFERENCES company_areas(company_id, area_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_tickets_requester
        FOREIGN KEY (requester_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_tickets_category
        FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_tickets_description
        CHECK (CHAR_LENGTH(TRIM(description)) > 0)
) ENGINE=InnoDB;
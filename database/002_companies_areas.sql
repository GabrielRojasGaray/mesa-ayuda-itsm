USE mesa_ayuda;

CREATE TABLE companies (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    email_domain VARCHAR(100) NOT NULL,

    CONSTRAINT uq_companies_code UNIQUE (code),
    CONSTRAINT uq_companies_email_domain UNIQUE (email_domain)
) ENGINE=InnoDB;

CREATE TABLE areas (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,

    CONSTRAINT uq_areas_name UNIQUE (name)
) ENGINE=InnoDB;

CREATE TABLE company_areas (
    company_id INT UNSIGNED NOT NULL,
    area_id INT UNSIGNED NOT NULL,

    PRIMARY KEY (company_id, area_id),

    CONSTRAINT fk_company_areas_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_company_areas_area
        FOREIGN KEY (area_id)
        REFERENCES areas(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE=InnoDB;

INSERT INTO companies (code, name, email_domain)
VALUES
    ('TSM', 'Transportes Santa María', 'tsm.cl'),
    ('PA', 'PetroAmerica', 'petroamerica.cl');

INSERT INTO areas (name)
VALUES
    ('Operaciones y Logística'),
    ('Administración y Finanzas'),
    ('HSEQ'),
    ('Gestión de Personas'),
    ('Adquisición y Bodega'),
    ('Mantenimiento');

-- TSM tiene todas las áreas del catálogo inicial.
INSERT INTO company_areas (company_id, area_id)
SELECT c.id, a.id
FROM companies AS c
CROSS JOIN areas AS a
WHERE c.code = 'TSM';

-- PetroAmerica no tiene Gestión de Personas ni Mantenimiento.
INSERT INTO company_areas (company_id, area_id)
SELECT c.id, a.id
FROM companies AS c
CROSS JOIN areas AS a
WHERE c.code = 'PA'
  AND a.name NOT IN ('Gestión de Personas', 'Mantenimiento');
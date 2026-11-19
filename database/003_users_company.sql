USE mesa_ayuda;

ALTER TABLE users
    ADD COLUMN company_id INT UNSIGNED NULL AFTER role_id,
    ADD CONSTRAINT fk_users_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT;

-- Asignación inicial por coincidencia exacta del dominio.
UPDATE users AS u
INNER JOIN companies AS c
    ON LOWER(SUBSTRING_INDEX(u.email, '@', -1)) = c.email_domain
SET u.company_id = c.id
WHERE u.company_id IS NULL;

-- Asignación explícita del usuario ficticio existente.
UPDATE users AS u
INNER JOIN companies AS c ON c.code = 'TSM'
SET u.company_id = c.id
WHERE u.email = 'usuario@example.com'
  AND u.company_id IS NULL;
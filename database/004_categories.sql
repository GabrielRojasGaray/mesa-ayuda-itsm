USE mesa_ayuda;

CREATE TABLE categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,

    CONSTRAINT uq_categories_name UNIQUE (name)
) ENGINE=InnoDB;

INSERT INTO categories (name)
VALUES
    ('ERP'),
    ('Redes'),
    ('Hardware'),
    ('RPA'),
    ('Power BI'),
    ('Aplicación móvil');
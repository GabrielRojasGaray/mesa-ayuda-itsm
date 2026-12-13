USE mesa_ayuda;

/* ==========================================
   COMENTARIOS Y NOTAS INTERNAS
========================================== */

CREATE TABLE ticket_comments (

    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    ticket_id INT UNSIGNED NOT NULL,

    author_id INT UNSIGNED NOT NULL,

    visibility ENUM(
        'Publico',
        'Interno'
    ) NOT NULL DEFAULT 'Publico',

    message TEXT NOT NULL,

    created_at DATETIME(3) NOT NULL,

    CONSTRAINT fk_ticket_comment_ticket
        FOREIGN KEY (ticket_id)
        REFERENCES tickets(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_ticket_comment_author
        FOREIGN KEY (author_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_ticket_comment_message
        CHECK (
            CHAR_LENGTH(TRIM(message)) > 0
            AND CHAR_LENGTH(message) <= 5000
        ),

    INDEX idx_ticket_comment_date (
        ticket_id,
        created_at,
        id
    ),

    INDEX idx_ticket_comment_visibility (
        ticket_id,
        visibility,
        created_at,
        id
    )

) ENGINE=InnoDB;
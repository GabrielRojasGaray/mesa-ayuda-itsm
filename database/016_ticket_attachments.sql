USE mesa_ayuda;

/* ==========================================
   ARCHIVOS ADJUNTOS Y EVIDENCIAS
========================================== */

ALTER TABLE ticket_comments

    ADD UNIQUE INDEX uq_ticket_comment_reference (
        ticket_id,
        id
    );


CREATE TABLE ticket_attachments (

    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    ticket_id INT UNSIGNED NOT NULL,

    comment_id BIGINT UNSIGNED NULL,

    uploaded_by INT UNSIGNED NOT NULL,

    original_name VARCHAR(255) NOT NULL,

    storage_name VARCHAR(100) NOT NULL,

    mime_type VARCHAR(100) NOT NULL,

    size_bytes INT UNSIGNED NOT NULL,

    created_at DATETIME(3) NOT NULL,

    CONSTRAINT uq_ticket_attachment_storage
        UNIQUE (storage_name),

    CONSTRAINT fk_ticket_attachment_ticket
        FOREIGN KEY (ticket_id)
        REFERENCES tickets(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_ticket_attachment_comment
        FOREIGN KEY (ticket_id, comment_id)
        REFERENCES ticket_comments(ticket_id, id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_ticket_attachment_user
        FOREIGN KEY (uploaded_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT chk_ticket_attachment_size
        CHECK (
            size_bytes BETWEEN 1 AND 5242880
        ),

    CONSTRAINT chk_ticket_attachment_name
        CHECK (
            CHAR_LENGTH(TRIM(original_name)) > 0
        ),

    CONSTRAINT chk_ticket_attachment_type
        CHECK (
            mime_type IN (
                'image/jpeg',
                'image/png',
                'image/webp',
                'application/pdf'
            )
        ),

    INDEX idx_ticket_attachment_reference (
        ticket_id,
        comment_id,
        created_at
    ),

    INDEX idx_ticket_attachment_user (
        uploaded_by
    )

) ENGINE=InnoDB;
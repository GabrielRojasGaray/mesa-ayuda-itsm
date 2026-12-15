USE mesa_ayuda;

-- Registrar las notificaciones asociadas a solicitudes.
CREATE TABLE ticket_notifications (

    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    ticket_id INT UNSIGNED NOT NULL,

    recipient_id INT UNSIGNED NOT NULL,

    recipient_email VARCHAR(254) NOT NULL,

    event_type ENUM(
        'Creacion',
        'Asignacion',
        'Inicio',
        'Comentario',
        'Resolucion',
        'Reapertura',
        'Confirmacion',
        'Cierre automatico',
        'Cierre administrativo'
    ) NOT NULL,

    event_key VARCHAR(150) NOT NULL,

    subject VARCHAR(255) NOT NULL,

    payload JSON NOT NULL,

    status ENUM(
        'Pendiente',
        'Procesando',
        'Enviada',
        'Fallida'
    ) NOT NULL DEFAULT 'Pendiente',

    attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,

    max_attempts TINYINT UNSIGNED NOT NULL DEFAULT 3,

    next_attempt_at DATETIME(3) NOT NULL,

    processing_at DATETIME(3) NULL,

    processing_token CHAR(36) NULL,

    sent_at DATETIME(3) NULL,

    last_error VARCHAR(500) NULL,

    message_id VARCHAR(255) NULL,

    created_at DATETIME(3) NOT NULL,

    CONSTRAINT fk_ticket_notification_ticket
        FOREIGN KEY (ticket_id)
        REFERENCES tickets(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT fk_ticket_notification_recipient
        FOREIGN KEY (recipient_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,

    CONSTRAINT uq_ticket_notification_event
        UNIQUE (event_key, recipient_id),

    CONSTRAINT chk_ticket_notification_email
        CHECK (
            CHAR_LENGTH(TRIM(recipient_email)) > 0
        ),

    CONSTRAINT chk_ticket_notification_subject
        CHECK (
            CHAR_LENGTH(TRIM(subject)) > 0
        ),

    CONSTRAINT chk_ticket_notification_event_key
        CHECK (
            CHAR_LENGTH(TRIM(event_key)) > 0
        ),

    CONSTRAINT chk_ticket_notification_attempts
        CHECK (
            max_attempts BETWEEN 1 AND 10
            AND attempts <= max_attempts
        ),

    CONSTRAINT chk_ticket_notification_payload
        CHECK (
            JSON_TYPE(payload) = 'OBJECT'
        ),

    CONSTRAINT chk_ticket_notification_sent
        CHECK (
            (status = 'Enviada' AND sent_at IS NOT NULL)
            OR
            (status <> 'Enviada' AND sent_at IS NULL)
        ),

    CONSTRAINT chk_ticket_notification_processing
        CHECK (
            (
                status = 'Procesando'
                AND processing_at IS NOT NULL
                AND processing_token IS NOT NULL
            )
            OR
            (
                status <> 'Procesando'
                AND processing_at IS NULL
                AND processing_token IS NULL
            )
        ),

    INDEX idx_ticket_notification_pending (
        status,
        next_attempt_at,
        id
    ),

    INDEX idx_ticket_notification_processing (
        status,
        processing_at
    ),

    INDEX idx_ticket_notification_ticket (
        ticket_id,
        created_at
    ),

    INDEX idx_ticket_notification_recipient (
        recipient_id,
        created_at
    )

) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_0900_ai_ci;
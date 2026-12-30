CREATE TABLE IF NOT EXISTS likes (
    id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id        BIGINT UNSIGNED NOT NULL                  COMMENT 'who liked',
    likeable_type  VARCHAR(50)     NOT NULL                  COMMENT 'entity type: episode | podcast | comment',
    likeable_id    BIGINT UNSIGNED NOT NULL                  COMMENT 'entity primary key',
    created_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_likes_user_entity (user_id, likeable_type, likeable_id),
    KEY idx_likes_entity (likeable_type, likeable_id),
    CONSTRAINT fk_likes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

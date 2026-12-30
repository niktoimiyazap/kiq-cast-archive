ALTER TABLE users
    ADD COLUMN author_status ENUM('regular','trusted') NOT NULL DEFAULT 'regular' AFTER is_banned,
    ADD COLUMN author_setup_complete TINYINT(1) NOT NULL DEFAULT 0 AFTER author_status,
    ADD COLUMN trusted_at DATETIME NULL AFTER author_setup_complete,
    ADD INDEX idx_users_author_status (author_status);

CREATE TABLE trusted_author_codes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    code_hash CHAR(64) NOT NULL,
    code_prefix VARCHAR(16) NOT NULL,
    label VARCHAR(100) NOT NULL DEFAULT '',
    created_by BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NULL,
    used_by BIGINT UNSIGNED NULL,
    used_at DATETIME NULL,
    revoked_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_trusted_author_codes_hash (code_hash),
    KEY idx_trusted_author_codes_state (used_at, revoked_at, expires_at),
    KEY idx_trusted_author_codes_created_by (created_by),
    KEY idx_trusted_author_codes_used_by (used_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

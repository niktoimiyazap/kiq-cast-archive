CREATE TABLE IF NOT EXISTS videos (
    id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id       BIGINT UNSIGNED NOT NULL,
    title         VARCHAR(255)    NOT NULL,
    description   TEXT            NULL,
    video_url     VARCHAR(512)    NOT NULL,
    thumbnail_url VARCHAR(512)    NOT NULL DEFAULT '',
    duration      VARCHAR(50)     NOT NULL DEFAULT '00:00',
    views_count   BIGINT UNSIGNED NOT NULL DEFAULT 0,
    created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_videos_user_id (user_id),
    KEY idx_videos_created_at (created_at),
    KEY idx_videos_views_count (views_count),
    CONSTRAINT fk_videos_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

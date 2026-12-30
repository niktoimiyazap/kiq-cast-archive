CREATE TABLE moderation_appeals (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 video_id BIGINT UNSIGNED NULL,
 subject VARCHAR(160) NOT NULL,
 message TEXT NOT NULL,
 status ENUM('pending','resolved','rejected') NOT NULL DEFAULT 'pending',
 response TEXT NULL,
 reviewed_by BIGINT UNSIGNED NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at DATETIME NULL,
 INDEX idx_appeals_status_created (status, created_at),
 INDEX idx_appeals_user_created (user_id, created_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (video_id) REFERENCES videos(id) ON DELETE SET NULL
);

CREATE TABLE author_publication_sanctions (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 actor_id BIGINT UNSIGNED NOT NULL,
 reason VARCHAR(1000) NOT NULL,
 starts_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 expires_at DATETIME NULL,
 revoked_at DATETIME NULL,
 INDEX idx_sanctions_user_expiry (user_id, expires_at),
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

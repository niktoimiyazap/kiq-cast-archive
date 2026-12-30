CREATE TABLE comment_reports (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 comment_id BIGINT UNSIGNED NOT NULL,
 reporter_id BIGINT UNSIGNED NOT NULL,
 reason VARCHAR(32) NOT NULL,
 details VARCHAR(500) NOT NULL DEFAULT '',
 status VARCHAR(16) NOT NULL DEFAULT 'pending',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_at DATETIME NULL,
 reviewed_by BIGINT UNSIGNED NULL,
 UNIQUE KEY uq_comment_report (comment_id, reporter_id),
 INDEX idx_comment_reports_status (status, created_at),
 FOREIGN KEY (comment_id) REFERENCES video_comments(id) ON DELETE CASCADE,
 FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

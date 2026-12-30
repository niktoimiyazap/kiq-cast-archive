ALTER TABLE videos
    MODIFY COLUMN status ENUM('processing','pending','ready','rejected','error') NOT NULL DEFAULT 'ready',
    ADD COLUMN visibility ENUM('public','unlisted','private') NOT NULL DEFAULT 'public' AFTER status,
    ADD COLUMN moderation_reason VARCHAR(1000) NOT NULL DEFAULT '' AFTER visibility,
    ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER moderation_reason,
    ADD COLUMN moderated_at DATETIME NULL AFTER moderated_by,
    ADD INDEX idx_video_moderation (status, visibility, created_at);


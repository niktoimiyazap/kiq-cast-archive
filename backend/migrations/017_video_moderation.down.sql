ALTER TABLE videos DROP INDEX idx_video_moderation;

UPDATE videos SET status = 'ready' WHERE status = 'pending';
UPDATE videos SET status = 'error' WHERE status = 'rejected';

ALTER TABLE videos
    DROP COLUMN moderated_at,
    DROP COLUMN moderated_by,
    DROP COLUMN moderation_reason,
    DROP COLUMN visibility,
    MODIFY COLUMN status ENUM('processing','ready','error') NOT NULL DEFAULT 'ready';


DROP TABLE admin_audit;
DROP TABLE media_uploads;
ALTER TABLE videos DROP INDEX idx_video_visibility, DROP COLUMN block_reason, DROP COLUMN is_blocked;
DROP TABLE platform_settings;

ALTER TABLE videos ADD COLUMN status ENUM('processing','ready','error') NOT NULL DEFAULT 'ready' AFTER views_count;
ALTER TABLE videos ADD COLUMN compressed_url VARCHAR(512) NULL AFTER video_url;

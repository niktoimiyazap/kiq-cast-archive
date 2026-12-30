ALTER TABLE videos ADD COLUMN public_uuid CHAR(36) NULL AFTER id;
UPDATE videos SET public_uuid = LOWER(CONCAT(
  HEX(RANDOM_BYTES(4)), '-', HEX(RANDOM_BYTES(2)), '-4',
  SUBSTR(HEX(RANDOM_BYTES(2)), 1, 3), '-8',
  SUBSTR(HEX(RANDOM_BYTES(2)), 1, 3), '-', HEX(RANDOM_BYTES(6))
)) WHERE public_uuid IS NULL;
ALTER TABLE videos MODIFY COLUMN public_uuid CHAR(36) NOT NULL, ADD UNIQUE KEY idx_videos_public_uuid (public_uuid);

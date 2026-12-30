DROP TABLE IF EXISTS trusted_author_codes;

ALTER TABLE users
    DROP INDEX idx_users_author_status,
    DROP COLUMN trusted_at,
    DROP COLUMN author_setup_complete,
    DROP COLUMN author_status;

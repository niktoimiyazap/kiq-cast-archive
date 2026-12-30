ALTER TABLE users
    ADD COLUMN username     VARCHAR(50)  NULL UNIQUE AFTER email,
    ADD COLUMN display_name VARCHAR(100) NOT NULL DEFAULT '' AFTER username,
    ADD COLUMN bio          TEXT         NULL AFTER display_name,
    ADD COLUMN avatar_url   VARCHAR(512) NOT NULL DEFAULT '' AFTER bio;

DROP INDEX idx_users_role ON users;
ALTER TABLE users DROP COLUMN is_banned;
ALTER TABLE users DROP COLUMN role;

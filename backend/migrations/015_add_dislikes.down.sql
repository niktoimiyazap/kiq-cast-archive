ALTER TABLE likes
    DROP INDEX idx_likes_entity_reaction,
    DROP COLUMN reaction;

ALTER TABLE likes
    ADD COLUMN reaction ENUM('like', 'dislike') NOT NULL DEFAULT 'like' AFTER likeable_id,
    ADD KEY idx_likes_entity_reaction (likeable_type, likeable_id, reaction);

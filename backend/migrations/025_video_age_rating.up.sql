ALTER TABLE videos ADD COLUMN age_rating VARCHAR(7) NOT NULL DEFAULT 'unrated' AFTER visibility;

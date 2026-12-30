ALTER TABLE trusted_author_applications
    ADD COLUMN review_video_1_id BIGINT UNSIGNED NULL AFTER agrees_rules,
    ADD COLUMN review_video_2_id BIGINT UNSIGNED NULL AFTER review_video_1_id,
    ADD KEY idx_trusted_author_applications_review_video_1 (review_video_1_id),
    ADD KEY idx_trusted_author_applications_review_video_2 (review_video_2_id);

ALTER TABLE trusted_author_applications
    DROP KEY idx_trusted_author_applications_review_video_1,
    DROP KEY idx_trusted_author_applications_review_video_2,
    DROP COLUMN review_video_2_id,
    DROP COLUMN review_video_1_id;

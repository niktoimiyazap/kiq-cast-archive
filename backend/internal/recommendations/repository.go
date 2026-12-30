package recommendations

import (
	"fmt"

	"github.com/jmoiron/sqlx"
	"github.com/kiq_cast/backend/internal/videos"
)

// Repository handles recommendation queries.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new recommendations Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

// GetForUser returns recommended videos for an authenticated user.
// Strategy:
//  1. Videos from followed authors (not yet watched by user — no watch history yet, so we skip duplicates by created_at)
//  2. Topped up with popular videos (by views_count)
func (r *Repository) GetForUser(userID uint64, limit int) ([]videos.VideoWithAuthor, error) {
	query := `
		SELECT
			v.id,
			v.user_id,
			v.title,
			v.description,
			v.video_url,
			v.thumbnail_url,
			v.duration,
			v.views_count,
			v.status,
			v.visibility,
			v.moderation_reason,
			v.moderated_at,
			v.created_at,
			v.updated_at,
			u.username  AS author_username,
			COALESCE(u.display_name, '') AS author_display_name,
			COALESCE(u.avatar_url, '')   AS author_avatar_url,
			IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.is_blocked = 0 AND v.status = 'ready' AND v.visibility = 'public' AND u.is_banned = 0 AND (
			v.user_id IN (SELECT followed_id FROM follows WHERE follower_id = ?)
			OR v.views_count > 0
		)
		ORDER BY
			(v.user_id IN (SELECT followed_id FROM follows WHERE follower_id = ?)) DESC,
			v.views_count DESC,
			v.created_at DESC
		LIMIT ?
	`
	var items []videos.VideoWithAuthor
	if err := r.db.Select(&items, query, userID, userID, limit); err != nil {
		return nil, fmt.Errorf("repo: get recommendations for user: %w", err)
	}
	return items, nil
}

// GetPopular returns popular videos for anonymous users.
func (r *Repository) GetPopular(limit int) ([]videos.VideoWithAuthor, error) {
	query := `
		SELECT
			v.id,
			v.user_id,
			v.title,
			v.description,
			v.video_url,
			v.thumbnail_url,
			v.duration,
			v.views_count,
			v.status,
			v.visibility,
			v.moderation_reason,
			v.moderated_at,
			v.created_at,
			v.updated_at,
			u.username  AS author_username,
			COALESCE(u.display_name, '') AS author_display_name,
			COALESCE(u.avatar_url, '')   AS author_avatar_url,
			IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.is_blocked = 0 AND v.status = 'ready' AND v.visibility = 'public' AND u.is_banned = 0
		ORDER BY v.views_count DESC, v.created_at DESC
		LIMIT ?
	`
	var items []videos.VideoWithAuthor
	if err := r.db.Select(&items, query, limit); err != nil {
		return nil, fmt.Errorf("repo: get popular videos: %w", err)
	}
	return items, nil
}

// GetRelated returns related videos for a given video.
// Strategy: same author first, then popular videos excluding the current one.
func (r *Repository) GetRelated(videoID, authorID uint64, limit int) ([]videos.VideoWithAuthor, error) {
	query := `
		SELECT
			v.id,
			v.user_id,
			v.title,
			v.description,
			v.video_url,
			v.thumbnail_url,
			v.duration,
			v.views_count,
			v.status,
			v.visibility,
			v.moderation_reason,
			v.moderated_at,
			v.created_at,
			v.updated_at,
			u.username  AS author_username,
			COALESCE(u.display_name, '') AS author_display_name,
			COALESCE(u.avatar_url, '')   AS author_avatar_url,
			IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.id != ? AND v.is_blocked = 0 AND v.status = 'ready' AND v.visibility = 'public' AND u.is_banned = 0
		ORDER BY
			(v.user_id = ?) DESC,
			v.views_count DESC,
			v.created_at DESC
		LIMIT ?
	`
	var items []videos.VideoWithAuthor
	if err := r.db.Select(&items, query, videoID, authorID, limit); err != nil {
		return nil, fmt.Errorf("repo: get related videos: %w", err)
	}
	return items, nil
}

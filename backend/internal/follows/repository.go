package follows

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/jmoiron/sqlx"
)

// Repository handles database operations for follows.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new follows Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

// Follow creates a follow record (idempotent via INSERT IGNORE).
func (r *Repository) Follow(followerID, followedID uint64) error {
	_, err := r.db.Exec(
		`INSERT IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)`,
		followerID, followedID,
	)
	if err != nil {
		return fmt.Errorf("repo: follow: %w", err)
	}
	return nil
}

// Unfollow deletes a follow record (idempotent).
func (r *Repository) Unfollow(followerID, followedID uint64) error {
	_, err := r.db.Exec(
		`DELETE FROM follows WHERE follower_id = ? AND followed_id = ?`,
		followerID, followedID,
	)
	if err != nil {
		return fmt.Errorf("repo: unfollow: %w", err)
	}
	return nil
}

// IsFollowing checks if followerID follows followedID.
func (r *Repository) IsFollowing(followerID, followedID uint64) (bool, error) {
	var count int
	err := r.db.Get(
		&count,
		`SELECT COUNT(*) FROM follows WHERE follower_id = ? AND followed_id = ?`,
		followerID, followedID,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("repo: is following: %w", err)
	}
	return count > 0, nil
}

// CountFollowers counts how many users follow target userID.
func (r *Repository) CountFollowers(userID uint64) (int64, error) {
	var count int64
	err := r.db.Get(
		&count,
		`SELECT COUNT(*) FROM follows WHERE followed_id = ?`,
		userID,
	)
	if err != nil {
		return 0, fmt.Errorf("repo: count followers: %w", err)
	}
	return count, nil
}

// CountFollowing counts how many users target userID follows.
func (r *Repository) CountFollowing(userID uint64) (int64, error) {
	var count int64
	err := r.db.Get(
		&count,
		`SELECT COUNT(*) FROM follows WHERE follower_id = ?`,
		userID,
	)
	if err != nil {
		return 0, fmt.Errorf("repo: count following: %w", err)
	}
	return count, nil
}

// GetFollowers returns a paginated list of followers of userID.
func (r *Repository) GetFollowers(targetUserID, viewerID uint64, offset, limit int) ([]UserFollowItem, int64, error) {
	total, err := r.CountFollowers(targetUserID)
	if err != nil {
		return nil, 0, err
	}

	query := `
		SELECT 
			u.id, 
			u.username, 
			u.display_name, 
			u.avatar_url, 
			u.bio,
			IF(u.author_status = 'trusted', 1, 0) AS is_trusted,
			IF(viewer_f.follower_id IS NOT NULL, 1, 0) AS is_following
		FROM follows f
		JOIN users u ON u.id = f.follower_id
		LEFT JOIN follows viewer_f ON viewer_f.follower_id = ? AND viewer_f.followed_id = u.id
		WHERE f.followed_id = ?
		ORDER BY f.created_at DESC
		LIMIT ? OFFSET ?
	`

	var items []UserFollowItem
	err = r.db.Select(&items, query, viewerID, targetUserID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("repo: get followers: %w", err)
	}

	return items, total, nil
}

// GetFollowing returns a paginated list of users that targetUserID is following.
func (r *Repository) GetFollowing(targetUserID, viewerID uint64, offset, limit int) ([]UserFollowItem, int64, error) {
	total, err := r.CountFollowing(targetUserID)
	if err != nil {
		return nil, 0, err
	}

	query := `
		SELECT 
			u.id, 
			u.username, 
			u.display_name, 
			u.avatar_url, 
			u.bio,
			IF(u.author_status = 'trusted', 1, 0) AS is_trusted,
			IF(viewer_f.follower_id IS NOT NULL, 1, 0) AS is_following
		FROM follows f
		JOIN users u ON u.id = f.followed_id
		LEFT JOIN follows viewer_f ON viewer_f.follower_id = ? AND viewer_f.followed_id = u.id
		WHERE f.follower_id = ?
		ORDER BY f.created_at DESC
		LIMIT ? OFFSET ?
	`

	var items []UserFollowItem
	err = r.db.Select(&items, query, viewerID, targetUserID, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("repo: get following: %w", err)
	}

	return items, total, nil
}

package likes

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/jmoiron/sqlx"
)

// Repository handles all database operations for the likes domain.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) CanAccessVideo(viewerID, videoID uint64) (bool, error) {
	var allowed bool
	err := r.db.Get(&allowed, `
		SELECT EXISTS(
			SELECT 1
			FROM videos v
			JOIN users u ON u.id = v.user_id
			WHERE v.id = ?
			  AND v.is_blocked = 0
			  AND v.status = 'ready'
			  AND u.is_banned = 0
			  AND (
			    v.visibility IN ('public','unlisted')
			    OR (v.visibility = 'private' AND v.user_id = ? AND ? <> 0)
			  )
		)
	`, videoID, viewerID, viewerID)
	if err != nil {
		return false, fmt.Errorf("repo: check video reaction access: %w", err)
	}
	return allowed, nil
}

func (r *Repository) SetReaction(userID uint64, lt LikeableType, entityID uint64, reaction Reaction) error {
	_, err := r.db.Exec(
		`INSERT INTO likes (user_id, likeable_type, likeable_id, reaction)
		 VALUES (?, ?, ?, ?)
		 ON DUPLICATE KEY UPDATE reaction = VALUES(reaction), created_at = CURRENT_TIMESTAMP`,
		userID, lt, entityID, reaction,
	)
	if err != nil {
		return fmt.Errorf("repo: set reaction: %w", err)
	}
	return nil
}

func (r *Repository) RemoveReaction(userID uint64, lt LikeableType, entityID uint64, reaction Reaction) error {
	_, err := r.db.Exec(
		`DELETE FROM likes WHERE user_id = ? AND likeable_type = ? AND likeable_id = ? AND reaction = ?`,
		userID, lt, entityID, reaction,
	)
	if err != nil {
		return fmt.Errorf("repo: remove reaction: %w", err)
	}
	return nil
}

func (r *Repository) CountReaction(lt LikeableType, entityID uint64, reaction Reaction) (int64, error) {
	var count int64
	err := r.db.Get(
		&count,
		`SELECT COUNT(*) FROM likes WHERE likeable_type = ? AND likeable_id = ? AND reaction = ?`,
		lt, entityID, reaction,
	)
	if err != nil {
		return 0, fmt.Errorf("repo: count reaction: %w", err)
	}
	return count, nil
}

func (r *Repository) HasReaction(userID uint64, lt LikeableType, entityID uint64, reaction Reaction) (bool, error) {
	var id uint64
	err := r.db.Get(
		&id,
		`SELECT id FROM likes WHERE user_id = ? AND likeable_type = ? AND likeable_id = ? AND reaction = ? LIMIT 1`,
		userID, lt, entityID, reaction,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("repo: has reaction: %w", err)
	}
	return true, nil
}

// LikedIDsByUser returns IDs of all entities of a given type liked by the user.
// Useful for bulk "is liked?" checks when rendering feed pages.
func (r *Repository) LikedIDsByUser(userID uint64, lt LikeableType) ([]uint64, error) {
	var ids []uint64
	if lt == TypeVideo {
		err := r.db.Select(&ids, `
			SELECT l.likeable_id
			FROM likes l
			JOIN videos v ON v.id = l.likeable_id
			JOIN users u ON u.id = v.user_id
			WHERE l.user_id = ?
			  AND l.likeable_type = ?
			  AND l.reaction = ?
			  AND v.is_blocked = 0
			  AND v.status = 'ready'
			  AND u.is_banned = 0
			  AND (
			    v.visibility IN ('public','unlisted')
			    OR (v.visibility = 'private' AND v.user_id = ?)
			  )
			ORDER BY l.created_at DESC
		`, userID, lt, ReactionLike, userID)
		if err != nil {
			return nil, fmt.Errorf("repo: liked video ids by user: %w", err)
		}
		return ids, nil
	}

	err := r.db.Select(
		&ids,
		`SELECT likeable_id FROM likes WHERE user_id = ? AND likeable_type = ? AND reaction = ? ORDER BY created_at DESC`,
		userID, lt, ReactionLike,
	)
	if err != nil {
		return nil, fmt.Errorf("repo: liked ids by user: %w", err)
	}
	return ids, nil
}

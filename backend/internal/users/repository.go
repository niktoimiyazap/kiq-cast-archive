package users

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jmoiron/sqlx"
)

// Repository handles database operations for users and profiles.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new users Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

// GetByID returns a user by ID, or nil if not found.
func (r *Repository) GetByID(id uint64) (*User, error) {
	var u User
	err := r.db.Get(&u, `SELECT * FROM users WHERE id = ? LIMIT 1`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get user by id: %w", err)
	}
	return &u, nil
}

// GetByUsername returns a user by unique username (case-insensitive), or nil if not found.
func (r *Repository) GetByUsername(username string) (*User, error) {
	var u User
	err := r.db.Get(&u, `SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1`, username)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get user by username: %w", err)
	}
	return &u, nil
}

// ListAuthors returns verified, non-banned users with a public username.
func (r *Repository) ListAuthors(limit int) ([]AuthorListItem, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}

	items := []AuthorListItem{}
	err := r.db.Select(&items, `
		SELECT
			id,
			username,
			display_name,
			avatar_url,
			bio,
			(author_status = 'trusted') AS is_trusted
		FROM users
		WHERE is_verified = 1
		  AND is_banned = 0
		  AND username IS NOT NULL
		  AND username <> ''
		ORDER BY created_at DESC
		LIMIT ?
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("repo: list authors: %w", err)
	}
	return items, nil
}

// IsUsernameTaken checks if a username is already used by another user.
func (r *Repository) IsUsernameTaken(username string, excludeUserID uint64) (bool, error) {
	var count int
	query := `SELECT COUNT(*) FROM users WHERE LOWER(username) = LOWER(?) AND id != ?`
	err := r.db.Get(&count, query, username, excludeUserID)
	if err != nil {
		return false, fmt.Errorf("repo: check username taken: %w", err)
	}
	return count > 0, nil
}

// UpdateProfile updates the profile fields of a user.
func (r *Repository) UpdateProfile(id uint64, req UpdateProfileRequest) (*User, error) {
	setClauses := []string{}
	args := []interface{}{}

	if req.Username != nil {
		setClauses = append(setClauses, "username = ?")
		args = append(args, *req.Username)
	}
	if req.DisplayName != nil {
		setClauses = append(setClauses, "display_name = ?")
		args = append(args, *req.DisplayName)
	}
	if req.Bio != nil {
		setClauses = append(setClauses, "bio = ?")
		args = append(args, *req.Bio)
	}
	if req.AvatarURL != nil {
		setClauses = append(setClauses, "avatar_url = ?")
		args = append(args, *req.AvatarURL)
	}
	if req.BannerURL != nil {
		setClauses = append(setClauses, "banner_url = ?")
		args = append(args, *req.BannerURL)
	}
	if req.YouTubeURL != nil {
		setClauses = append(setClauses, "youtube_url = ?")
		args = append(args, *req.YouTubeURL)
	}
	if req.TelegramURL != nil {
		setClauses = append(setClauses, "telegram_url = ?")
		args = append(args, *req.TelegramURL)
	}
	if req.SocialLinks != nil {
		payload, err := json.Marshal(*req.SocialLinks)
		if err != nil {
			return nil, fmt.Errorf("repo: encode channel links: %w", err)
		}
		setClauses = append(setClauses, "social_links = ?")
		args = append(args, string(payload))
	}

	if len(setClauses) == 0 {
		return r.GetByID(id)
	}

	query := fmt.Sprintf("UPDATE users SET %s WHERE id = ?", strings.Join(setClauses, ", "))
	args = append(args, id)

	_, err := r.db.Exec(query, args...)
	if err != nil {
		return nil, fmt.Errorf("repo: update profile: %w", err)
	}

	return r.GetByID(id)
}

// UpdatePassword updates the user's password hash.
func (r *Repository) UpdatePassword(id uint64, passwordHash string) error {
	_, err := r.db.Exec(`UPDATE users SET password_hash = ? WHERE id = ?`, passwordHash, id)
	if err != nil {
		return fmt.Errorf("repo: update password: %w", err)
	}
	return nil
}

// RevokeAllRefreshTokens invalidates every active session after a password change.
func (r *Repository) RevokeAllRefreshTokens(userID uint64) error {
	_, err := r.db.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ? AND revoked = 0`, userID)
	if err != nil {
		return fmt.Errorf("repo: revoke user refresh tokens: %w", err)
	}
	return nil
}

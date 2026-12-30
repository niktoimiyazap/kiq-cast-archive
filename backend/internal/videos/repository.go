package videos

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
)

// Repository handles video database queries.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new videos Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

const selectVideoWithAuthor = `
SELECT
    v.id, v.public_uuid, v.user_id, v.title, v.description, v.video_url, v.thumbnail_url, v.duration, v.views_count,
    v.status, v.visibility, v.age_rating, v.series_title, v.season_number, v.episode_number, v.moderation_reason, v.moderated_at, v.created_at, v.updated_at,
    u.username AS author_username,
    u.display_name AS author_display_name,
    u.avatar_url AS author_avatar_url,
    IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
FROM videos v
INNER JOIN users u ON v.user_id = u.id
`

const discoverableVideo = ` v.is_blocked = 0 AND v.status = 'ready' AND v.visibility = 'public' AND u.is_banned = 0 `

// Create inserts a new video record.
func (r *Repository) Create(userID uint64, req CreateVideoRequest) (uint64, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	var enabled bool
	if err = tx.Get(&enabled, `SELECT uploads_enabled FROM platform_settings WHERE id = 1 FOR UPDATE`); err != nil {
		return 0, err
	}
	if !enabled {
		return 0, fiber.NewError(403, "uploads temporarily disabled by administrator")
	}

	res, err := tx.Exec(`UPDATE media_uploads SET claimed = 1 WHERE url = ? AND user_id = ? AND claimed = 0`, req.VideoURL, userID)
	if err != nil {
		return 0, err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return 0, err
	}
	if rows != 1 {
		return 0, fiber.NewError(400, "upload your own video before publishing; this file is unavailable or already published")
	}

	var activeSanctions int
	if err = tx.Get(&activeSanctions, `SELECT COUNT(*) FROM author_publication_sanctions WHERE user_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())`, userID); err != nil { return 0, err }
	if activeSanctions > 0 { return 0, fiber.NewError(403, "author publishing temporarily suspended") }

	var authorStatus string
	if err = tx.Get(&authorStatus, `SELECT CASE WHEN author_status = 'trusted' AND DATE_ADD(trusted_at, INTERVAL 6 MONTH) > NOW() THEN 'trusted' ELSE 'regular' END FROM users WHERE id = ? FOR UPDATE`, userID); err != nil {
		return 0, fmt.Errorf("repo: get author status: %w", err)
	}

	status := "pending"
	if req.Visibility == "private" || authorStatus == "trusted" {
		status = "ready"
	}

	query := `
INSERT INTO videos (public_uuid, user_id, title, description, video_url, thumbnail_url, duration, status, visibility, age_rating, series_title, season_number, episode_number)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`
	res, err = tx.Exec(query, uuid.NewString(), userID, req.Title, req.Description, req.VideoURL, req.ThumbnailURL, req.Duration, status, req.Visibility, req.AgeRating, req.SeriesTitle, req.SeasonNumber, req.EpisodeNumber)
	if err != nil {
		return 0, fmt.Errorf("repo: create video: %w", err)
	}

	id, err := res.LastInsertId()
	if err != nil {
		return 0, fmt.Errorf("repo: get last insert id: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return 0, err
	}
	return uint64(id), nil
}

// ResolvePublicUUID maps a shareable UUID to an internal numeric video ID.
func (r *Repository) ResolvePublicUUID(uuid string) (uint64, error) {
	var id uint64
	err := r.db.Get(&id, "SELECT id FROM videos WHERE public_uuid = ? LIMIT 1", uuid)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	return id, err
}

// GetByID finds a publicly viewable video by ID.
func (r *Repository) GetByID(id uint64) (*VideoWithAuthor, error) {
	return r.GetByIDForViewer(id, 0)
}

// GetByIDForViewer also allows the owner to open their own private ready video.
func (r *Repository) GetByIDForViewer(id, viewerID uint64) (*VideoWithAuthor, error) {
	var item VideoWithAuthor
	query := selectVideoWithAuthor + `
		WHERE v.id = ?
		  AND v.is_blocked = 0
		  AND v.status = 'ready'
		  AND u.is_banned = 0
		  AND (
		    v.visibility IN ('public','unlisted')
		    OR (v.visibility = 'private' AND v.user_id = ? AND ? <> 0)
		  )
		LIMIT 1
	`
	err := r.db.Get(&item, query, id, viewerID, viewerID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get video by id for viewer: %w", err)
	}
	return &item, nil
}

// GetOwnedByID returns a video to its owner regardless of moderation state.
func (r *Repository) GetOwnedByID(id, userID uint64) (*VideoWithAuthor, error) {
	var item VideoWithAuthor
	query := selectVideoWithAuthor + ` WHERE v.id = ? AND v.user_id = ? LIMIT 1`
	err := r.db.Get(&item, query, id, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get owned video by id: %w", err)
	}
	return &item, nil
}

// UpdateVisibility changes access for an owned video and reapplies moderation rules when needed.
func (r *Repository) UpdateVisibility(id, userID uint64, visibility string) (*VideoWithAuthor, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var current struct {
		Status     string `db:"status"`
		Visibility string `db:"visibility"`
	}
	err = tx.Get(&current, `
		SELECT status, visibility
		FROM videos
		WHERE id = ? AND user_id = ?
		FOR UPDATE
	`, id, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: lock video visibility: %w", err)
	}

	var activeSanctions int
	if err = tx.Get(&activeSanctions, `SELECT COUNT(*) FROM author_publication_sanctions WHERE user_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW())`, userID); err != nil { return nil, err }
	if activeSanctions > 0 && visibility != "private" { return nil, fiber.NewError(403, "author publishing temporarily suspended") }

	var authorStatus string
	if err = tx.Get(&authorStatus, `SELECT CASE WHEN author_status = 'trusted' AND DATE_ADD(trusted_at, INTERVAL 6 MONTH) > NOW() THEN 'trusted' ELSE 'regular' END FROM users WHERE id = ? FOR UPDATE`, userID); err != nil {
		return nil, fmt.Errorf("repo: get author status for visibility: %w", err)
	}

	nextStatus := current.Status
	clearModeration := false
	switch {
	case visibility == "private":
		nextStatus = "ready"
	case authorStatus == "trusted":
		nextStatus = "ready"
	case current.Visibility == "private" || current.Status == "rejected":
		nextStatus = "pending"
		clearModeration = true
	case current.Status == "ready":
		nextStatus = "ready"
	}

	if clearModeration {
		_, err = tx.Exec(`
			UPDATE videos
			SET visibility = ?, status = ?, moderation_reason = '', moderated_by = NULL, moderated_at = NULL
			WHERE id = ? AND user_id = ?
		`, visibility, nextStatus, id, userID)
	} else {
		_, err = tx.Exec(`
			UPDATE videos
			SET visibility = ?, status = ?
			WHERE id = ? AND user_id = ?
		`, visibility, nextStatus, id, userID)
	}
	if err != nil {
		return nil, fmt.Errorf("repo: update video visibility: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r.GetOwnedByID(id, userID)
}

func (r *Repository) UpdateDetails(id, userID uint64, title, description string, thumbnailURL *string, ageRating, seriesTitle string, season, episode int) (*VideoWithAuthor, error) {
	query := `UPDATE videos SET title = ?, description = ?, age_rating = ?, series_title = ?, season_number = ?, episode_number = ? WHERE id = ? AND user_id = ?`
	args := []any{title, description, ageRating, seriesTitle, season, episode, id, userID}
	if thumbnailURL != nil {
		query = `UPDATE videos SET title = ?, description = ?, thumbnail_url = ?, age_rating = ?, series_title = ?, season_number = ?, episode_number = ? WHERE id = ? AND user_id = ?`
		args = []any{title, description, *thumbnailURL, ageRating, seriesTitle, season, episode, id, userID}
	}
	result, err := r.db.Exec(query, args...)
	if err != nil {
		return nil, fmt.Errorf("repo: update video details: %w", err)
	}
	count, err := result.RowsAffected()
	if err != nil {
		return nil, err
	}
	if count == 0 {
		return nil, nil
	}
	return r.GetOwnedByID(id, userID)
}

// IncrementViews increments the view counter.
func (r *Repository) IncrementViews(id uint64) error {
	_, err := r.db.Exec(`UPDATE videos SET views_count = views_count + 1 WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("repo: increment video views: %w", err)
	}
	return nil
}

// List returns discoverable public videos sorted by creation date or views count.
func (r *Repository) List(limit int, sortBy string, search string) ([]VideoWithAuthor, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}

	orderClause := "ORDER BY v.created_at DESC"
	if sortBy == "popular" {
		orderClause = "ORDER BY v.views_count DESC, v.created_at DESC"
	} else if sortBy == "old" {
		orderClause = "ORDER BY v.created_at ASC"
	}

	query := fmt.Sprintf("%s WHERE %s AND (? = '' OR v.title LIKE ? OR u.display_name LIKE ?) %s LIMIT %d", selectVideoWithAuthor, discoverableVideo, orderClause, limit)
	var list []VideoWithAuthor
	if err := r.db.Select(&list, query, search, "%"+search+"%", "%"+search+"%"); err != nil {
		return nil, fmt.Errorf("repo: list videos: %w", err)
	}
	return list, nil
}

// ListByUserID returns discoverable public videos uploaded by a user ID.
func (r *Repository) ListByUserID(userID uint64) ([]VideoWithAuthor, error) {
	query := selectVideoWithAuthor + ` WHERE ` + discoverableVideo + ` AND v.user_id = ? ORDER BY v.created_at DESC`
	var list []VideoWithAuthor
	if err := r.db.Select(&list, query, userID); err != nil {
		return nil, fmt.Errorf("repo: list videos by user id: %w", err)
	}
	return list, nil
}

// ListByUsername returns discoverable public videos uploaded by a username.
func (r *Repository) ListByUsername(username string) ([]VideoWithAuthor, error) {
	query := selectVideoWithAuthor + ` WHERE ` + discoverableVideo + ` AND LOWER(u.username) = LOWER(?) ORDER BY v.created_at DESC`
	var list []VideoWithAuthor
	if err := r.db.Select(&list, query, username); err != nil {
		return nil, fmt.Errorf("repo: list videos by username: %w", err)
	}
	return list, nil
}

// ListOwnedByUserID returns every video for Studio, including pending/rejected/private.
func (r *Repository) ListOwnedByUserID(userID uint64) ([]VideoWithAuthor, error) {
	query := selectVideoWithAuthor + ` WHERE v.user_id = ? ORDER BY v.created_at DESC`
	var list []VideoWithAuthor
	if err := r.db.Select(&list, query, userID); err != nil {
		return nil, fmt.Errorf("repo: list owned videos: %w", err)
	}
	return list, nil
}

// Delete removes a video by ID if it belongs to the given user.
func (r *Repository) Delete(id uint64, userID uint64) error {
	res, err := r.db.Exec(`DELETE FROM videos WHERE id = ? AND user_id = ?`, id, userID)
	if err != nil {
		return fmt.Errorf("repo: delete video: %w", err)
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("repo: rows affected: %w", err)
	}
	if rows == 0 {
		return errors.New("video not found or permission denied")
	}
	return nil
}

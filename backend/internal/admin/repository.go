package admin

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/go-sql-driver/mysql"
	"github.com/jmoiron/sqlx"
)

type Repository struct {
	db *sqlx.DB
}

func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) GetStats() (*AdminStats, error) {
	stats := &AdminStats{}

	err := r.db.Get(&stats.TotalUsers, `SELECT COUNT(*) FROM users`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: count users: %w", err)
	}

	err = r.db.Get(&stats.TotalAdmins, `SELECT COUNT(*) FROM users WHERE role = 'admin'`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: count admins: %w", err)
	}

	err = r.db.Get(&stats.BannedUsers, `SELECT COUNT(*) FROM users WHERE is_banned = 1`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: count banned: %w", err)
	}

	err = r.db.Get(&stats.TotalVideos, `SELECT COUNT(*) FROM videos`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: count videos: %w", err)
	}

	err = r.db.Get(&stats.PendingVideos, `SELECT COUNT(*) FROM videos WHERE status = 'pending'`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: count pending videos: %w", err)
	}

	var sumViews sql.NullInt64
	err = r.db.Get(&sumViews, `SELECT SUM(views_count) FROM videos`)
	if err != nil {
		return nil, fmt.Errorf("admin repo: sum views: %w", err)
	}
	if sumViews.Valid {
		stats.TotalViews = sumViews.Int64
	}

	return stats, nil
}

func (r *Repository) ListUsers(search string, page, limit int) ([]AdminUserItem, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit

	pattern := "%" + search + "%"

	var total int64
	countQuery := `
		SELECT COUNT(*) FROM users
		WHERE (? = '' OR email LIKE ? OR username LIKE ? OR display_name LIKE ?)
	`
	if err := r.db.Get(&total, countQuery, search, pattern, pattern, pattern); err != nil {
		return nil, 0, fmt.Errorf("admin repo: count users search: %w", err)
	}

	query := `
		SELECT u.id, u.email, u.username, u.display_name, u.avatar_url, u.role, u.is_banned, u.is_verified,
		       u.author_status, u.trusted_at, IF(u.author_status = 'trusted', 1, 0) AS is_trusted, u.created_at,
		       COALESCE(COUNT(v.id), 0) AS video_count
		FROM users u
		LEFT JOIN videos v ON v.user_id = u.id
		WHERE (? = '' OR u.email LIKE ? OR u.username LIKE ? OR u.display_name LIKE ?)
		GROUP BY u.id
		ORDER BY u.id DESC
		LIMIT ? OFFSET ?
	`

	items := []AdminUserItem{}
	if err := r.db.Select(&items, query, search, pattern, pattern, pattern, limit, offset); err != nil {
		return nil, 0, fmt.Errorf("admin repo: list users: %w", err)
	}

	return items, total, nil
}

func (r *Repository) GetUserByID(id uint64) (*AdminUserItem, error) {
	var item AdminUserItem
	query := `
		SELECT u.id, u.email, u.username, u.display_name, u.avatar_url, u.role, u.is_banned, u.is_verified,
		       u.author_status, u.trusted_at, IF(u.author_status = 'trusted', 1, 0) AS is_trusted, u.created_at,
		       COALESCE(COUNT(v.id), 0) AS video_count
		FROM users u
		LEFT JOIN videos v ON v.user_id = u.id
		WHERE u.id = ?
		GROUP BY u.id
		LIMIT 1
	`
	if err := r.db.Get(&item, query, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("admin repo: get user by id: %w", err)
	}
	return &item, nil
}

func (r *Repository) SetUserBan(id uint64, banned bool) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`UPDATE users SET is_banned = ? WHERE id = ?`, banned, id)
	if err != nil {
		return fmt.Errorf("admin repo: set user ban: %w", err)
	}
	if banned {
		if _, err = tx.Exec(`UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?`, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (r *Repository) SetUserRole(id uint64, role string) error {
	_, err := r.db.Exec(`UPDATE users SET role = ? WHERE id = ?`, role, id)
	if err != nil {
		return fmt.Errorf("admin repo: set user role: %w", err)
	}
	return nil
}

func (r *Repository) CreateAdmin(email, username, displayName, passwordHash string) (*AdminUserItem, error) {
	res, err := r.db.Exec(`
		INSERT INTO users (email, username, display_name, password_hash, role, is_verified)
		VALUES (?, ?, ?, ?, 'admin', 1)
	`, email, username, displayName, passwordHash)
	if err != nil {
		var duplicate *mysql.MySQLError
		if errors.As(err, &duplicate) && duplicate.Number == 1062 {
			return nil, ErrEmailAlreadyExists
		}
		return nil, fmt.Errorf("admin repo: create admin: %w", err)
	}

	id, err := res.LastInsertId()
	if err != nil {
		return nil, fmt.Errorf("admin repo: last insert id: %w", err)
	}

	return r.GetUserByID(uint64(id))
}

func (r *Repository) ListVideos(search string, page, limit int) ([]AdminVideoItem, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit

	pattern := "%" + search + "%"

	var total int64
	countQuery := `
		SELECT COUNT(*) FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE (? = '' OR v.title LIKE ? OR u.display_name LIKE ? OR u.email LIKE ?)
	`
	if err := r.db.Get(&total, countQuery, search, pattern, pattern, pattern); err != nil {
		return nil, 0, fmt.Errorf("admin repo: count videos search: %w", err)
	}

	query := `
		SELECT v.id, v.user_id, v.title, v.description, v.video_url, v.thumbnail_url, v.duration, v.views_count, v.created_at, v.is_blocked, v.block_reason, v.status, v.visibility, v.moderation_reason, v.moderated_at,
		       COALESCE(u.display_name, '') AS author_name,
		       COALESCE(u.email, '') AS author_email,
		       IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE (? = '' OR v.title LIKE ? OR u.display_name LIKE ? OR u.email LIKE ?)
		ORDER BY v.id DESC
		LIMIT ? OFFSET ?
	`

	items := []AdminVideoItem{}
	if err := r.db.Select(&items, query, search, pattern, pattern, pattern, limit, offset); err != nil {
		return nil, 0, fmt.Errorf("admin repo: list videos: %w", err)
	}

	return items, total, nil
}

func (r *Repository) GetVideoByID(id uint64) (*AdminVideoItem, error) {
	var item AdminVideoItem
	query := `
		SELECT v.id, v.user_id, v.title, v.description, v.video_url, v.thumbnail_url, v.duration, v.views_count, v.created_at, v.is_blocked, v.block_reason, v.status, v.visibility, v.moderation_reason, v.moderated_at,
		       COALESCE(u.display_name, '') AS author_name,
		       COALESCE(u.email, '') AS author_email,
		       IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.id = ?
		LIMIT 1
	`
	if err := r.db.Get(&item, query, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, nil
		}
		return nil, fmt.Errorf("admin repo: get video by id: %w", err)
	}
	return &item, nil
}

func (r *Repository) DeleteVideo(id uint64) error {
	_, err := r.db.Exec(`DELETE FROM videos WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("admin repo: delete video: %w", err)
	}
	return nil
}

func (r *Repository) ListModerationVideos(search string, page, limit int) ([]AdminVideoItem, int64, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit
	pattern := "%" + search + "%"

	var total int64
	countQuery := `
		SELECT COUNT(*)
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.status = 'pending'
		  AND (? = '' OR v.title LIKE ? OR u.display_name LIKE ? OR u.email LIKE ?)
	`
	if err := r.db.Get(&total, countQuery, search, pattern, pattern, pattern); err != nil {
		return nil, 0, fmt.Errorf("admin repo: count moderation videos: %w", err)
	}

	query := `
		SELECT v.id, v.user_id, v.title, v.description, v.video_url, v.thumbnail_url, v.duration, v.views_count,
		       v.created_at, v.is_blocked, v.block_reason, v.status, v.visibility, v.moderation_reason, v.moderated_at,
		       COALESCE(u.display_name, '') AS author_name,
		       COALESCE(u.email, '') AS author_email,
		       IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.status = 'pending'
		  AND (? = '' OR v.title LIKE ? OR u.display_name LIKE ? OR u.email LIKE ?)
		ORDER BY v.created_at ASC, v.id ASC
		LIMIT ? OFFSET ?
	`

	items := []AdminVideoItem{}
	if err := r.db.Select(&items, query, search, pattern, pattern, pattern, limit, offset); err != nil {
		return nil, 0, fmt.Errorf("admin repo: list moderation videos: %w", err)
	}
	return items, total, nil
}

func (r *Repository) ReviewVideo(actorID, id uint64, decision, reason string) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var status string
	if err = tx.Get(&status, `SELECT status FROM videos WHERE id = ? FOR UPDATE`, id); errors.Is(err, sql.ErrNoRows) {
		return ErrVideoNotFound
	} else if err != nil {
		return fmt.Errorf("admin repo: lock moderation video: %w", err)
	}
	if status != "pending" {
		return ErrVideoNotPending
	}

	nextStatus := "ready"
	action := "video.approve"
	if decision == "reject" {
		nextStatus = "rejected"
		action = "video.reject"
	}

	if _, err = tx.Exec(`
		UPDATE videos
		SET status = ?, moderation_reason = ?, moderated_by = ?, moderated_at = NOW()
		WHERE id = ?
	`, nextStatus, reason, actorID, id); err != nil {
		return fmt.Errorf("admin repo: review video: %w", err)
	}

	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, ?, ?, ?)
	`, actorID, action, id, reason); err != nil {
		return fmt.Errorf("admin repo: write review audit: %w", err)
	}

	return tx.Commit()
}

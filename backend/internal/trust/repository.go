package trust

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/jmoiron/sqlx"
)

type Repository struct {
	db *sqlx.DB
}

func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) CompleteRegularSetup(userID uint64) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var status string
	err = tx.Get(&status, `SELECT author_status FROM users WHERE id = ? FOR UPDATE`, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrUserNotFound
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock regular author: %w", err)
	}
	if status == "trusted" {
		return ErrUserAlreadyTrusted
	}

	if _, err = tx.Exec(`UPDATE users SET author_setup_complete = 1 WHERE id = ?`, userID); err != nil {
		return fmt.Errorf("trust repo: complete regular setup: %w", err)
	}
	return tx.Commit()
}

func (r *Repository) RedeemTrustedCode(userID uint64, codeHash string) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var status string
	err = tx.Get(&status, `SELECT author_status FROM users WHERE id = ? FOR UPDATE`, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrUserNotFound
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock user: %w", err)
	}

	if status == "trusted" {
		return ErrUserAlreadyTrusted
	}

	var codeID uint64
	err = tx.Get(&codeID, `
		SELECT id
		FROM trusted_author_codes
		WHERE code_hash = ?
		  AND used_at IS NULL
		  AND revoked_at IS NULL
		  AND (expires_at IS NULL OR expires_at > NOW())
		LIMIT 1
		FOR UPDATE
	`, codeHash)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrInvalidTrustedCode
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock trusted code: %w", err)
	}

	if _, err = tx.Exec(`
		UPDATE users
		SET author_status = 'trusted',
		    author_setup_complete = 1,
		    trusted_at = NOW()
		WHERE id = ?
	`, userID); err != nil {
		return fmt.Errorf("trust repo: trust user: %w", err)
	}

	if _, err = tx.Exec(`
		UPDATE trusted_author_applications
		SET status = 'approved', reviewed_at = NOW(), review_note = 'Activated with trusted code'
		WHERE user_id = ? AND status = 'pending'
	`, userID); err != nil {
		return fmt.Errorf("trust repo: close pending application after code redeem: %w", err)
	}

	res, err := tx.Exec(`
		UPDATE trusted_author_codes
		SET used_by = ?, used_at = NOW()
		WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL
	`, userID, codeID)
	if err != nil {
		return fmt.Errorf("trust repo: consume trusted code: %w", err)
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return fmt.Errorf("trust repo: consume trusted code rows: %w", err)
	}
	if rows != 1 {
		return ErrInvalidTrustedCode
	}

	return tx.Commit()
}

func (r *Repository) CreateTrustedCode(codeHash, codePrefix, label string, actorID uint64, expiresAt time.Time) (*TrustedCode, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	res, err := tx.Exec(`
		INSERT INTO trusted_author_codes (code_hash, code_prefix, label, created_by, expires_at)
		VALUES (?, ?, ?, ?, ?)
	`, codeHash, codePrefix, label, actorID, expiresAt)
	if err != nil {
		return nil, fmt.Errorf("trust repo: create trusted code: %w", err)
	}
	id, err := res.LastInsertId()
	if err != nil {
		return nil, fmt.Errorf("trust repo: trusted code id: %w", err)
	}

	details := label
	if details == "" {
		details = codePrefix
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, 'trusted_code.create', ?, ?)
	`, actorID, id, details); err != nil {
		return nil, fmt.Errorf("trust repo: audit trusted code creation: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r.GetTrustedCode(uint64(id))
}

func (r *Repository) GetTrustedCode(id uint64) (*TrustedCode, error) {
	var item TrustedCode
	err := r.db.Get(&item, `
		SELECT id, code_prefix, label, created_by, created_at, expires_at, used_by, used_at, revoked_at
		FROM trusted_author_codes
		WHERE id = ?
		LIMIT 1
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTrustedCodeNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("trust repo: get trusted code: %w", err)
	}
	return &item, nil
}

func (r *Repository) ListTrustedCodes() ([]TrustedCode, error) {
	items := []TrustedCode{}
	err := r.db.Select(&items, `
		SELECT id, code_prefix, label, created_by, created_at, expires_at, used_by, used_at, revoked_at
		FROM trusted_author_codes
		ORDER BY id DESC
		LIMIT 200
	`)
	if err != nil {
		return nil, fmt.Errorf("trust repo: list trusted codes: %w", err)
	}
	return items, nil
}

func (r *Repository) UpdateTrustedCode(actorID, id uint64, label string, expiresAt time.Time) (*TrustedCode, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var state struct {
		UsedAt    *time.Time `db:"used_at"`
		RevokedAt *time.Time `db:"revoked_at"`
	}
	err = tx.Get(&state, `
		SELECT used_at, revoked_at
		FROM trusted_author_codes
		WHERE id = ?
		FOR UPDATE
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTrustedCodeNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("trust repo: lock trusted code for update: %w", err)
	}
	if state.UsedAt != nil || state.RevokedAt != nil {
		return nil, ErrTrustedCodeNotEditable
	}

	if _, err = tx.Exec(`
		UPDATE trusted_author_codes
		SET label = ?, expires_at = ?
		WHERE id = ?
	`, label, expiresAt, id); err != nil {
		return nil, fmt.Errorf("trust repo: update trusted code: %w", err)
	}

	details := label
	if details == "" {
		details = "updated"
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, 'trusted_code.update', ?, ?)
	`, actorID, id, details); err != nil {
		return nil, fmt.Errorf("trust repo: audit trusted code update: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r.GetTrustedCode(id)
}

func (r *Repository) DeleteTrustedCode(actorID, id uint64) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var item struct {
		CodePrefix string `db:"code_prefix"`
		Label      string `db:"label"`
	}
	err = tx.Get(&item, `
		SELECT code_prefix, label
		FROM trusted_author_codes
		WHERE id = ?
		FOR UPDATE
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrTrustedCodeNotFound
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock trusted code for delete: %w", err)
	}

	details := item.Label
	if details == "" {
		details = item.CodePrefix
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, 'trusted_code.delete', ?, ?)
	`, actorID, id, details); err != nil {
		return fmt.Errorf("trust repo: audit trusted code delete: %w", err)
	}

	if _, err = tx.Exec(`DELETE FROM trusted_author_codes WHERE id = ?`, id); err != nil {
		return fmt.Errorf("trust repo: delete trusted code: %w", err)
	}

	return tx.Commit()
}

func (r *Repository) RevokeTrustedCode(actorID, id uint64) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var state struct {
		UsedAt    *time.Time `db:"used_at"`
		RevokedAt *time.Time `db:"revoked_at"`
	}
	err = tx.Get(&state, `
		SELECT used_at, revoked_at
		FROM trusted_author_codes
		WHERE id = ?
		FOR UPDATE
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrTrustedCodeNotFound
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock trusted code for revoke: %w", err)
	}
	if state.UsedAt != nil || state.RevokedAt != nil {
		return ErrTrustedCodeNotRevocable
	}

	if _, err = tx.Exec(`UPDATE trusted_author_codes SET revoked_at = NOW() WHERE id = ?`, id); err != nil {
		return fmt.Errorf("trust repo: revoke trusted code: %w", err)
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, 'trusted_code.revoke', ?, '')
	`, actorID, id); err != nil {
		return fmt.Errorf("trust repo: audit trusted code revoke: %w", err)
	}

	return tx.Commit()
}

func (r *Repository) CreateTrustedApplication(userID uint64, about string, originalContent, agreesRules bool, video1ID, video2ID uint64) (*TrustedApplication, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var status string
	if err = tx.Get(&status, `SELECT author_status FROM users WHERE id = ? FOR UPDATE`, userID); errors.Is(err, sql.ErrNoRows) {
		return nil, ErrUserNotFound
	} else if err != nil {
		return nil, fmt.Errorf("trust repo: lock application user: %w", err)
	}
	if status == "trusted" {
		return nil, ErrUserAlreadyTrusted
	}

	var pending struct {
		ID             uint64  `db:"id"`
		ReviewVideo1ID *uint64 `db:"review_video_1_id"`
		ReviewVideo2ID *uint64 `db:"review_video_2_id"`
	}
	err = tx.Get(&pending, `
		SELECT id, review_video_1_id, review_video_2_id
		FROM trusted_author_applications
		WHERE user_id = ? AND status = 'pending'
		ORDER BY id DESC LIMIT 1 FOR UPDATE
	`, userID)
	if err == nil && pending.ReviewVideo1ID != nil && pending.ReviewVideo2ID != nil {
		return nil, ErrTrustedApplicationPending
	}
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, fmt.Errorf("trust repo: check pending application: %w", err)
	}

	if pending.ID == 0 {
		var applicationsEnabled bool
		if err = tx.Get(&applicationsEnabled, `SELECT trusted_applications_enabled FROM platform_settings WHERE id = 1`); err != nil {
			return nil, fmt.Errorf("trust repo: read trusted applications setting: %w", err)
		}
		if !applicationsEnabled {
			return nil, ErrTrustedApplicationsClosed
		}
	}

	var reviewVideoCount int
	if err = tx.Get(&reviewVideoCount, `
		SELECT COUNT(*)
		FROM videos
		WHERE user_id = ?
		  AND id IN (?, ?)
		  AND status IN ('ready', 'pending')
		  AND video_url <> ''
	`, userID, video1ID, video2ID); err != nil {
		return nil, fmt.Errorf("trust repo: validate application videos: %w", err)
	}
	if reviewVideoCount != 2 {
		return nil, ErrInvalidTrustedApplicationVideos
	}

	if pending.ID != 0 {
		if _, err = tx.Exec(`
			UPDATE trusted_author_applications
			SET about = ?,
			    original_content = ?,
			    agrees_rules = ?,
			    review_video_1_id = ?,
			    review_video_2_id = ?
			WHERE id = ? AND user_id = ? AND status = 'pending'
		`, about, originalContent, agreesRules, video1ID, video2ID, pending.ID, userID); err != nil {
			return nil, fmt.Errorf("trust repo: repair pending application videos: %w", err)
		}
		if err = tx.Commit(); err != nil {
			return nil, err
		}
		return r.GetTrustedApplication(pending.ID)
	}

	res, err := tx.Exec(`
		INSERT INTO trusted_author_applications (user_id, about, original_content, agrees_rules, review_video_1_id, review_video_2_id)
		VALUES (?, ?, ?, ?, ?, ?)
	`, userID, about, originalContent, agreesRules, video1ID, video2ID)
	if err != nil {
		return nil, fmt.Errorf("trust repo: create application: %w", err)
	}
	id, err := res.LastInsertId()
	if err != nil {
		return nil, fmt.Errorf("trust repo: application id: %w", err)
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r.GetTrustedApplication(uint64(id))
}

func (r *Repository) GetTrustedApplication(id uint64) (*TrustedApplication, error) {
	var item TrustedApplication
	err := r.db.Get(&item, `
		SELECT a.id, a.user_id, a.about, a.original_content, a.agrees_rules,
		       a.review_video_1_id, a.review_video_2_id, a.status,
		       a.created_at, a.reviewed_by, a.reviewed_at, a.review_note,
		       u.display_name, u.username, u.email, u.avatar_url
		FROM trusted_author_applications a
		JOIN users u ON u.id = a.user_id
		WHERE a.id = ?
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTrustedApplicationNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("trust repo: get application: %w", err)
	}
	if err = r.loadTrustedApplicationVideos(&item); err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) GetLatestTrustedApplication(userID uint64) (*TrustedApplication, error) {
	var item TrustedApplication
	err := r.db.Get(&item, `
		SELECT a.id, a.user_id, a.about, a.original_content, a.agrees_rules,
		       a.review_video_1_id, a.review_video_2_id, a.status,
		       a.created_at, a.reviewed_by, a.reviewed_at, a.review_note,
		       u.display_name, u.username, u.email, u.avatar_url
		FROM trusted_author_applications a
		JOIN users u ON u.id = a.user_id
		WHERE a.user_id = ?
		ORDER BY a.id DESC
		LIMIT 1
	`, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTrustedApplicationNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("trust repo: get latest application: %w", err)
	}
	if err = r.loadTrustedApplicationVideos(&item); err != nil {
		return nil, err
	}
	return &item, nil
}

func (r *Repository) ListTrustedApplications(status string) ([]TrustedApplication, error) {
	items := []TrustedApplication{}
	err := r.db.Select(&items, `
		SELECT a.id, a.user_id, a.about, a.original_content, a.agrees_rules,
		       a.review_video_1_id, a.review_video_2_id, a.status,
		       a.created_at, a.reviewed_by, a.reviewed_at, a.review_note,
		       u.display_name, u.username, u.email, u.avatar_url
		FROM trusted_author_applications a
		JOIN users u ON u.id = a.user_id
		WHERE a.status = ?
		ORDER BY a.created_at ASC
		LIMIT 200
	`, status)
	if err != nil {
		return nil, fmt.Errorf("trust repo: list applications: %w", err)
	}
	for i := range items {
		if err = r.loadTrustedApplicationVideos(&items[i]); err != nil {
			return nil, err
		}
	}
	return items, nil
}

func (r *Repository) loadTrustedApplicationVideos(item *TrustedApplication) error {
	item.ReviewVideos = []TrustedApplicationVideo{}
	if item.ReviewVideo1ID == nil && item.ReviewVideo2ID == nil {
		return nil
	}

	var firstID, secondID uint64
	if item.ReviewVideo1ID != nil {
		firstID = *item.ReviewVideo1ID
	}
	if item.ReviewVideo2ID != nil {
		secondID = *item.ReviewVideo2ID
	}

	if err := r.db.Select(&item.ReviewVideos, `
		SELECT id, title, thumbnail_url, video_url, duration, status, visibility
		FROM videos
		WHERE user_id = ? AND id IN (?, ?)
		ORDER BY CASE id WHEN ? THEN 0 WHEN ? THEN 1 ELSE 2 END
	`, item.UserID, firstID, secondID, firstID, secondID); err != nil {
		return fmt.Errorf("trust repo: load application videos: %w", err)
	}
	return nil
}

func (r *Repository) ReviewTrustedApplication(actorID, id uint64, approve bool, note string) (*TrustedApplication, error) {
	tx, err := r.db.Beginx()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	var app struct {
		UserID         uint64  `db:"user_id"`
		Status         string  `db:"status"`
		ReviewVideo1ID *uint64 `db:"review_video_1_id"`
		ReviewVideo2ID *uint64 `db:"review_video_2_id"`
	}
	err = tx.Get(&app, `
		SELECT user_id, status, review_video_1_id, review_video_2_id
		FROM trusted_author_applications
		WHERE id = ?
		FOR UPDATE
	`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTrustedApplicationNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("trust repo: lock application: %w", err)
	}
	if app.Status != "pending" {
		return nil, ErrTrustedApplicationNotReviewable
	}
	if app.ReviewVideo1ID == nil || app.ReviewVideo2ID == nil {
		return nil, ErrInvalidTrustedApplicationVideos
	}

	nextStatus := "rejected"
	action := "trusted_application.reject"
	if approve {
		nextStatus = "approved"
		action = "trusted_application.approve"
		if _, err = tx.Exec(`
			UPDATE users
			SET author_status = 'trusted', author_setup_complete = 1, trusted_at = NOW()
			WHERE id = ?
		`, app.UserID); err != nil {
			return nil, fmt.Errorf("trust repo: approve application user: %w", err)
		}
	}

	if _, err = tx.Exec(`
		UPDATE trusted_author_applications
		SET status = ?, reviewed_by = ?, reviewed_at = NOW(), review_note = ?
		WHERE id = ?
	`, nextStatus, actorID, note, id); err != nil {
		return nil, fmt.Errorf("trust repo: review application: %w", err)
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, ?, ?, ?)
	`, actorID, action, app.UserID, note); err != nil {
		return nil, fmt.Errorf("trust repo: audit application review: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return r.GetTrustedApplication(id)
}

// RenewTrustedAuthor starts another six-month grant after an administrator review.
func (r *Repository) RenewTrustedAuthor(actorID, userID uint64) error {
    tx, err := r.db.Beginx()
    if err != nil { return err }
    defer tx.Rollback()
    var state struct { Status string `db:"author_status"`; TrustedAt *time.Time `db:"trusted_at"` }
    err = tx.Get(&state, "SELECT author_status, trusted_at FROM users WHERE id = ? FOR UPDATE", userID)
    if errors.Is(err, sql.ErrNoRows) { return ErrUserNotFound }
    if err != nil { return err }
    if state.Status != "trusted" && state.TrustedAt == nil { return ErrUserNotTrusted }
    if _, err = tx.Exec("UPDATE users SET author_status = 'trusted', trusted_at = NOW() WHERE id = ?", userID); err != nil { return err }
    if _, err = tx.Exec("INSERT INTO admin_audit (actor_id, action, target_id, details) VALUES (?, 'trusted_author.renew', ?, 'Renewed for 6 months')", actorID, userID); err != nil { return err }
    return tx.Commit()
}

func (r *Repository) RevokeTrustedAuthor(actorID, userID uint64) error {
	tx, err := r.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var status string
	err = tx.Get(&status, `SELECT author_status FROM users WHERE id = ? FOR UPDATE`, userID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrUserNotFound
	}
	if err != nil {
		return fmt.Errorf("trust repo: lock trusted author: %w", err)
	}
	if status != "trusted" {
		return ErrUserNotTrusted
	}

	if _, err = tx.Exec(`
		UPDATE users
		SET author_status = 'regular',
		    author_setup_complete = 1,
		    trusted_at = NULL
		WHERE id = ?
	`, userID); err != nil {
		return fmt.Errorf("trust repo: revoke trusted author: %w", err)
	}
	if _, err = tx.Exec(`
		INSERT INTO admin_audit (actor_id, action, target_id, details)
		VALUES (?, 'trusted_author.revoke', ?, '')
	`, actorID, userID); err != nil {
		return fmt.Errorf("trust repo: audit trusted author revoke: %w", err)
	}

	return tx.Commit()
}

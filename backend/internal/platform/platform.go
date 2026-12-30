// Package platform owns persisted feature switches and moderation policies.
package platform

import (
	"database/sql"
	"encoding/json"
	"errors"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/jmoiron/sqlx"
	"github.com/kiq_cast/backend/internal/middleware"
)

type Settings struct {
	UploadsEnabled             bool      `db:"uploads_enabled" json:"uploads_enabled"`
	RegistrationEnabled        bool      `db:"registration_enabled" json:"registration_enabled"`
	TrustedApplicationsEnabled bool      `db:"trusted_applications_enabled" json:"trusted_applications_enabled"`
	UpdatedAt                  time.Time `db:"updated_at" json:"updated_at"`
}

type Handler struct{ db *sqlx.DB }

func NewHandler(db *sqlx.DB) *Handler { return &Handler{db: db} }

func (h *Handler) RegisterRoutes(api fiber.Router, adminMW fiber.Handler) {
	api.Get("/platform/settings", h.GetSettings)
	group := api.Group("/admin", adminMW)
	group.Get("/settings", h.GetSettings)
	group.Patch("/settings", h.UpdateSettings)
	group.Patch("/videos/:id/moderation", h.ModerateVideo)
	group.Get("/audit", h.Audit)
}

func (h *Handler) settings() (*Settings, error) {
	var s Settings
	err := h.db.Get(&s, `SELECT uploads_enabled, registration_enabled, trusted_applications_enabled, updated_at FROM platform_settings WHERE id = 1`)
	return &s, err
}

func (h *Handler) GetSettings(c *fiber.Ctx) error {
	s, err := h.settings()
	if err != nil {
		return err
	}
	c.Set("Cache-Control", "no-store")
	return c.JSON(s)
}

func (h *Handler) Require(feature string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		s, err := h.settings()
		if err != nil {
			return err
		}
		enabled := false
		switch feature {
		case "uploads":
			enabled = s.UploadsEnabled
		case "registration":
			enabled = s.RegistrationEnabled
		case "trusted_applications":
			enabled = s.TrustedApplicationsEnabled
		}
		if !enabled {
			return fiber.NewError(fiber.StatusForbidden, feature+" temporarily disabled by administrator")
		}
		return c.Next()
	}
}

func (h *Handler) UpdateSettings(c *fiber.Ctx) error {
	var req struct {
		Uploads             *bool `json:"uploads_enabled"`
		Registration        *bool `json:"registration_enabled"`
		TrustedApplications *bool `json:"trusted_applications_enabled"`
	}
	if err := c.BodyParser(&req); err != nil || (req.Uploads == nil && req.Registration == nil && req.TrustedApplications == nil) {
		return fiber.NewError(400, "provide at least one boolean setting")
	}
	tx, err := h.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`
		UPDATE platform_settings
		SET uploads_enabled = COALESCE(?, uploads_enabled),
		    registration_enabled = COALESCE(?, registration_enabled),
		    trusted_applications_enabled = COALESCE(?, trusted_applications_enabled)
		WHERE id = 1
	`, req.Uploads, req.Registration, req.TrustedApplications)
	if err != nil {
		return err
	}
	details, _ := json.Marshal(req)
	if _, err = tx.Exec(`INSERT INTO admin_audit (actor_id, action, details) VALUES (?, 'settings.update', ?)`, middleware.UserIDFromCtx(c), string(details)); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return h.GetSettings(c)
}

func (h *Handler) ModerateVideo(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(400, "invalid video id")
	}
	var req struct {
		Blocked *bool  `json:"is_blocked"`
		Reason  string `json:"reason"`
	}
	if err := c.BodyParser(&req); err != nil || req.Blocked == nil {
		return fiber.NewError(400, "is_blocked must be a boolean")
	}
	req.Reason = strings.TrimSpace(req.Reason)
	if len([]rune(req.Reason)) > 1000 || (*req.Blocked && req.Reason == "") {
		return fiber.NewError(400, "blocking requires a reason of 1 to 1000 characters")
	}
	if !*req.Blocked {
		req.Reason = ""
	}
	tx, err := h.db.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var existing uint64
	if err = tx.Get(&existing, `SELECT id FROM videos WHERE id = ? FOR UPDATE`, id); errors.Is(err, sql.ErrNoRows) {
		return fiber.NewError(404, "video not found")
	} else if err != nil {
		return err
	}
	if _, err = tx.Exec(`UPDATE videos SET is_blocked = ?, block_reason = ? WHERE id = ?`, *req.Blocked, req.Reason, id); err != nil {
		return err
	}
	action := "video.unblock"
	if *req.Blocked {
		action = "video.block"
	}
	if _, err = tx.Exec(`INSERT INTO admin_audit (actor_id, action, target_id, details) VALUES (?, ?, ?, ?)`, middleware.UserIDFromCtx(c), action, id, req.Reason); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	return c.JSON(fiber.Map{"message": "moderation updated"})
}

func (h *Handler) Audit(c *fiber.Ctx) error {
	type Entry struct {
		ID        uint64    `db:"id" json:"id"`
		ActorID   uint64    `db:"actor_id" json:"actor_id"`
		Action    string    `db:"action" json:"action"`
		TargetID  *uint64   `db:"target_id" json:"target_id"`
		Details   string    `db:"details" json:"details"`
		CreatedAt time.Time `db:"created_at" json:"created_at"`
	}
	entries := []Entry{}
	err := h.db.Select(&entries, `SELECT id, actor_id, action, target_id, details, created_at FROM admin_audit ORDER BY id DESC LIMIT 100`)
	if err != nil {
		return err
	}
	return c.JSON(entries)
}

// MediaGuard checks visibility before EVERY file/range request. Never mount the
// videos directory as unguarded static storage, including encoded derivatives.
func (h *Handler) checkMedia(c *fiber.Ctx) error {
	requested := c.Path()
	if strings.ContainsAny(requested, "\\%") || path.Clean(requested) != requested {
		return fiber.ErrNotFound
	}
	var allowed bool
	err := h.db.Get(&allowed, `SELECT EXISTS(SELECT 1 FROM videos v JOIN users u ON u.id = v.user_id WHERE v.video_url = ? AND v.is_blocked = 0 AND v.status = 'ready' AND v.visibility IN ('public','unlisted') AND u.is_banned = 0)`, requested)
	if err != nil {
		return err
	}
	if !allowed {
		return fiber.ErrNotFound
	}
	c.Set("Cache-Control", "no-store")
	return nil
}

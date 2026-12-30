package videos

import (
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

type Comment struct {
	ID         uint64    `db:"id" json:"id"`
	UserID     uint64    `db:"user_id" json:"user_id"`
	Body       string    `db:"body" json:"body"`
	CreatedAt  time.Time `db:"created_at" json:"created_at"`
	AuthorName string    `db:"author_name" json:"author_name"`
	AvatarURL  string    `db:"avatar_url" json:"avatar_url"`
	IsTrusted  bool      `db:"is_trusted" json:"is_trusted"`
}

func (h *Handler) ListComments(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(400, "invalid video id")
	}
	video, err := h.svc.repo.GetByIDForViewer(id, middleware.UserIDFromCtx(c))
	if err != nil {
		return err
	}
	if video == nil {
		return fiber.ErrNotFound
	}
	before, _ := strconv.ParseUint(c.Query("before"), 10, 64)
	items := []Comment{}
	err = h.svc.repo.db.Select(&items, `SELECT c.id,c.user_id,c.body,c.created_at,u.display_name AS author_name,u.avatar_url,IF(u.author_status='trusted',1,0) AS is_trusted FROM video_comments c JOIN users u ON u.id=c.user_id WHERE c.video_id=? AND u.is_banned=0 AND (?=0 OR c.id < ?) ORDER BY c.id DESC LIMIT 50`, id, before, before)
	if err != nil {
		return err
	}
	return c.JSON(items)
}

func (h *Handler) CreateComment(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(400, "invalid video id")
	}
	var req struct {
		Body string `json:"body"`
	}
	if err = c.BodyParser(&req); err != nil {
		return fiber.NewError(400, "invalid comment")
	}
	req.Body = strings.TrimSpace(req.Body)
	if req.Body == "" || len([]rune(req.Body)) > 2000 {
		return fiber.NewError(400, "comment must contain 1 to 2000 characters")
	}
	userID := middleware.UserIDFromCtx(c)
	res, err := h.svc.repo.db.Exec(`
		INSERT INTO video_comments(video_id,user_id,body)
		SELECT v.id, ?, ?
		FROM videos v
		JOIN users u ON u.id = v.user_id
		WHERE v.id = ?
		  AND v.is_blocked = 0
		  AND v.status = 'ready'
		  AND u.is_banned = 0
		  AND (v.visibility IN ('public','unlisted') OR (v.visibility = 'private' AND v.user_id = ?))
	`, userID, req.Body, id, userID)
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return fiber.ErrNotFound
	}
	return c.Status(201).JSON(fiber.Map{"message": "comment added"})
}

func (h *Handler) DeleteComment(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("commentID"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(400, "invalid comment id")
	}
	res, err := h.svc.repo.db.Exec(`DELETE FROM video_comments WHERE id=? AND (user_id=? OR ?='admin')`, id, middleware.UserIDFromCtx(c), middleware.UserRoleFromCtx(c))
	if err != nil {
		return err
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rows == 0 {
		return fiber.ErrNotFound
	}
	return c.SendStatus(204)
}

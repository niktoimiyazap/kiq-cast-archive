package videos

import (
 "database/sql"
 "errors"
 "strconv"
 "strings"
 "time"

 "github.com/gofiber/fiber/v2"
 "github.com/kiq_cast/backend/internal/middleware"
)

type CommentReport struct {
 ID uint64 `db:"id" json:"id"`
 CommentID uint64 `db:"comment_id" json:"comment_id"`
 VideoID uint64 `db:"video_id" json:"video_id"`
 ReporterID uint64 `db:"reporter_id" json:"reporter_id"`
 Reason string `db:"reason" json:"reason"`
 Details string `db:"details" json:"details"`
 Status string `db:"status" json:"status"`
 CommentBody string `db:"comment_body" json:"comment_body"`
 AuthorName string `db:"author_name" json:"author_name"`
 CreatedAt time.Time `db:"created_at" json:"created_at"`
}

func (h *Handler) ReportComment(c *fiber.Ctx) error {
 id, err := strconv.ParseUint(c.Params("commentID"),10,64)
 if err != nil || id == 0 { return fiber.NewError(400,"invalid comment id") }
 userID := middleware.UserIDFromCtx(c)
 if userID == 0 { return fiber.ErrUnauthorized }
 var req struct { Reason string `json:"reason"`; Details string `json:"details"` }
 if err := c.BodyParser(&req); err != nil { return fiber.NewError(400,"invalid report") }
 req.Reason = strings.TrimSpace(req.Reason)
 req.Details = strings.TrimSpace(req.Details)
 switch req.Reason {
 case "spam","harassment","hate","misinformation","other":
 default: return fiber.NewError(400,"invalid report reason")
 }
 if len([]rune(req.Details)) > 500 { return fiber.NewError(400,"report details too long") }
 var author uint64
 err = h.svc.repo.db.Get(&author,"SELECT user_id FROM video_comments WHERE id=?",id)
 if errors.Is(err,sql.ErrNoRows) { return fiber.ErrNotFound }
 if err != nil { return fiber.ErrInternalServerError }
 if author == userID { return fiber.NewError(403,"cannot report your own comment") }
 _, err = h.svc.repo.db.Exec("INSERT INTO comment_reports(comment_id,reporter_id,reason,details) VALUES(?,?,?,?)",id,userID,req.Reason,req.Details)
 if err != nil {
  if strings.Contains(err.Error(),"Duplicate entry") { return fiber.NewError(409,"already reported") }
  return fiber.ErrInternalServerError
 }
 return c.Status(201).JSON(fiber.Map{"message":"report submitted"})
}

func (h *Handler) ListCommentReports(c *fiber.Ctx) error {
 if middleware.UserRoleFromCtx(c) != "admin" { return fiber.ErrForbidden }
 items := []CommentReport{}
 err := h.svc.repo.db.Select(&items,`SELECT r.id,r.comment_id,vc.video_id,r.reporter_id,r.reason,r.details,r.status,vc.body AS comment_body,u.display_name AS author_name,r.created_at
 FROM comment_reports r JOIN video_comments vc ON vc.id=r.comment_id JOIN users u ON u.id=vc.user_id WHERE r.status='pending' ORDER BY r.created_at ASC LIMIT 100`)
 if err != nil { return fiber.ErrInternalServerError }
 return c.JSON(items)
}

func (h *Handler) ReviewCommentReport(c *fiber.Ctx) error {
 if middleware.UserRoleFromCtx(c) != "admin" { return fiber.ErrForbidden }
 id, err := strconv.ParseUint(c.Params("reportID"),10,64)
 if err != nil || id==0 { return fiber.NewError(400,"invalid report id") }
 var req struct { Action string `json:"action"` }
 if err := c.BodyParser(&req); err != nil { return fiber.NewError(400,"invalid action") }
 if req.Action != "dismiss" && req.Action != "delete" { return fiber.NewError(400,"invalid action") }
 tx, err := h.svc.repo.db.Beginx()
 if err != nil { return fiber.ErrInternalServerError }
 defer tx.Rollback()
 var commentID uint64
 err = tx.Get(&commentID,"SELECT comment_id FROM comment_reports WHERE id=? AND status='pending' FOR UPDATE",id)
 if errors.Is(err,sql.ErrNoRows) { return fiber.ErrNotFound }
 if err != nil { return fiber.ErrInternalServerError }
 if req.Action=="delete" {
  if _,err=tx.Exec("DELETE FROM video_comments WHERE id=?",commentID); err!=nil { return fiber.ErrInternalServerError }
 } else {
  if _,err=tx.Exec("UPDATE comment_reports SET status='dismissed',reviewed_at=NOW(),reviewed_by=? WHERE id=?",middleware.UserIDFromCtx(c),id); err!=nil { return fiber.ErrInternalServerError }
 }
 if err=tx.Commit(); err!=nil { return fiber.ErrInternalServerError }
 return c.JSON(fiber.Map{"message":"report reviewed"})
}

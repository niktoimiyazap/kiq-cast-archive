package policy
import (
 "strconv"
 "strings"
 "github.com/gofiber/fiber/v2"
 "github.com/jmoiron/sqlx"
 "github.com/kiq_cast/backend/internal/middleware"
)
type Handler struct{db *sqlx.DB}
func NewHandler(db *sqlx.DB)*Handler{return &Handler{db}}
type Appeal struct {
 ID uint64 `db:"id" json:"id"`
 UserID uint64 `db:"user_id" json:"user_id"`
 AuthorName string `db:"author_name" json:"author_name"`
 AuthorEmail string `db:"author_email" json:"author_email"`
 Username *string `db:"username" json:"username"`
 VideoID *uint64 `db:"video_id" json:"video_id"`
 Subject string `db:"subject" json:"subject"`
 Message string `db:"message" json:"message"`
 Status string `db:"status" json:"status"`
 Response *string `db:"response" json:"response"`
 CreatedAt string `db:"created_at" json:"created_at"`
 ReviewedAt *string `db:"reviewed_at" json:"reviewed_at"`
}
type Sanction struct {
 ID uint64 `db:"id" json:"id"`
 UserID uint64 `db:"user_id" json:"user_id"`
 AuthorName string `db:"author_name" json:"author_name"`
 AuthorEmail string `db:"author_email" json:"author_email"`
 Username *string `db:"username" json:"username"`
 ActorID uint64 `db:"actor_id" json:"actor_id"`
 Reason string `db:"reason" json:"reason"`
 StartsAt string `db:"starts_at" json:"starts_at"`
 ExpiresAt *string `db:"expires_at" json:"expires_at"`
 RevokedAt *string `db:"revoked_at" json:"revoked_at"`
}
const appealColumns="SELECT a.id,a.user_id,a.video_id,a.subject,a.message,a.status,a.response,a.created_at,a.reviewed_at,u.display_name AS author_name,u.email AS author_email,u.username FROM moderation_appeals a JOIN users u ON u.id = a.user_id"
func(h *Handler) RegisterRoutes(r fiber.Router,jwtMW,adminMW fiber.Handler){
 a:=r.Group("/appeals",jwtMW);a.Get("/",h.MyAppeals);a.Post("/",h.CreateAppeal)
 admin:=r.Group("/admin",adminMW)
 admin.Get("/appeals",h.AdminAppeals)
 admin.Post("/appeals/:id/decision",h.DecideAppeal)
 admin.Get("/users/:id/sanctions",h.ListSanctions)
 admin.Post("/users/:id/sanctions",h.CreateSanction)
 admin.Post("/sanctions/:id/revoke",h.RevokeSanction)
}
func(h *Handler) MyAppeals(c *fiber.Ctx)error {
 items:=[]Appeal{};err:=h.db.Select(&items,appealColumns+" WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 100",middleware.UserIDFromCtx(c))
 if err!=nil{return err};return c.JSON(fiber.Map{"items":items})
}
func(h *Handler) CreateAppeal(c *fiber.Ctx)error{
 var req struct{VideoID *uint64 `json:"video_id"`;Subject string `json:"subject"`;Message string `json:"message"`}
 if err:=c.BodyParser(&req);err!=nil{return fiber.ErrBadRequest}
 req.Subject=strings.TrimSpace(req.Subject);req.Message=strings.TrimSpace(req.Message)
 if len([]rune(req.Subject))<5||len([]rune(req.Subject))>160||len([]rune(req.Message))<10||len([]rune(req.Message))>4000{return fiber.ErrBadRequest}
 uid:=middleware.UserIDFromCtx(c)
 if req.VideoID!=nil{
  var n int;if err:=h.db.Get(&n,"SELECT COUNT(*) FROM videos WHERE id = ? AND user_id = ?",*req.VideoID,uid);err!=nil{return err}
  if n!=1{return fiber.ErrForbidden}
 }
 var pending int
 if err:=h.db.Get(&pending,"SELECT COUNT(*) FROM moderation_appeals WHERE user_id = ? AND status = 'pending'",uid);err!=nil{return err}
 if pending>=5{return fiber.ErrTooManyRequests}
 _,err:=h.db.Exec("INSERT INTO moderation_appeals(user_id,video_id,subject,message) VALUES(?,?,?,?)",uid,req.VideoID,req.Subject,req.Message)
 if err!=nil{return err};return c.SendStatus(201)
}
func(h *Handler) AdminAppeals(c *fiber.Ctx)error{
 items:=[]Appeal{};err:=h.db.Select(&items,appealColumns+" ORDER BY (a.status = 'pending') DESC,a.id DESC LIMIT 200")
 if err!=nil{return err};return c.JSON(fiber.Map{"items":items})
}
func(h *Handler) DecideAppeal(c *fiber.Ctx)error{
 id,err:=strconv.ParseUint(c.Params("id"),10,64);if err!=nil||id==0{return fiber.ErrBadRequest}
 var req struct{Decision string `json:"decision"`;Response string `json:"response"`}
 if err:=c.BodyParser(&req);err!=nil{return fiber.ErrBadRequest}
 req.Response=strings.TrimSpace(req.Response)
 if (req.Decision!="resolved"&&req.Decision!="rejected")||len([]rune(req.Response))<5||len([]rune(req.Response))>4000{return fiber.ErrBadRequest}
 tx,err:=h.db.Beginx();if err!=nil{return err};defer tx.Rollback()
 res,err:=tx.Exec("UPDATE moderation_appeals SET status=?,response=?,reviewed_by=?,reviewed_at=NOW() WHERE id=? AND status='pending'",req.Decision,req.Response,middleware.UserIDFromCtx(c),id)
 if err!=nil{return err};n,err:=res.RowsAffected();if err!=nil{return err};if n==0{return fiber.ErrConflict}
 _,err=tx.Exec("INSERT INTO admin_audit(actor_id,action,target_id,details) VALUES(?,'appeal.decision',?,?)",middleware.UserIDFromCtx(c),id,req.Decision)
 if err!=nil{return err};if err:=tx.Commit();err!=nil{return err};return c.JSON(fiber.Map{"status":req.Decision})
}
func(h *Handler) ListSanctions(c *fiber.Ctx)error{
 uid,err:=strconv.ParseUint(c.Params("id"),10,64);if err!=nil||uid==0{return fiber.ErrBadRequest}
 items:=[]Sanction{}
 err=h.db.Select(&items,"SELECT id,user_id,actor_id,reason,starts_at,expires_at,revoked_at FROM author_publication_sanctions WHERE user_id=? ORDER BY id DESC LIMIT 100",uid)
 if err!=nil{return err};return c.JSON(fiber.Map{"items":items})
}
func(h *Handler) CreateSanction(c *fiber.Ctx)error{
 uid,err:=strconv.ParseUint(c.Params("id"),10,64);if err!=nil||uid==0{return fiber.ErrBadRequest}
 var req struct{Reason string `json:"reason"`;Days int `json:"days"`}
 if err:=c.BodyParser(&req);err!=nil{return fiber.ErrBadRequest}
 req.Reason=strings.TrimSpace(req.Reason)
 if len([]rune(req.Reason))<5||len([]rune(req.Reason))>1000||(req.Days!=7&&req.Days!=30&&req.Days!=90){return fiber.ErrBadRequest}
 tx,err:=h.db.Beginx();if err!=nil{return err};defer tx.Rollback()
 var n int;if err:=tx.Get(&n,"SELECT COUNT(*) FROM users WHERE id=?",uid);err!=nil{return err};if n==0{return fiber.ErrNotFound}
 _,err=tx.Exec("INSERT INTO author_publication_sanctions(user_id,actor_id,reason,expires_at) VALUES(?,?,?,DATE_ADD(NOW(),INTERVAL ? DAY))",uid,middleware.UserIDFromCtx(c),req.Reason,req.Days)
 if err!=nil{return err}
 _,err=tx.Exec("INSERT INTO admin_audit(actor_id,action,target_id,details) VALUES(?,'author.suspend',?,?)",middleware.UserIDFromCtx(c),uid,req.Reason)
 if err!=nil{return err};if err:=tx.Commit();err!=nil{return err};return c.SendStatus(201)
}
func(h *Handler) RevokeSanction(c *fiber.Ctx)error{
 id,err:=strconv.ParseUint(c.Params("id"),10,64);if err!=nil||id==0{return fiber.ErrBadRequest}
 tx,err:=h.db.Beginx();if err!=nil{return err};defer tx.Rollback()
 res,err:=tx.Exec("UPDATE author_publication_sanctions SET revoked_at=NOW() WHERE id=? AND revoked_at IS NULL",id)
 if err!=nil{return err};n,err:=res.RowsAffected();if err!=nil{return err};if n==0{return fiber.ErrNotFound}
 _,err=tx.Exec("INSERT INTO admin_audit(actor_id,action,target_id,details) VALUES(?,'author.suspension_revoke',?,'')",middleware.UserIDFromCtx(c),id)
 if err!=nil{return err};if err:=tx.Commit();err!=nil{return err};return c.SendStatus(204)
}
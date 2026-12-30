package admin

import (
	"errors"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/config"
	"github.com/kiq_cast/backend/internal/middleware"
)

type loginAttemptTracker struct {
	mu       sync.Mutex
	attempts map[string]int
	blocked  map[string]time.Time
}

var tracker = &loginAttemptTracker{
	attempts: make(map[string]int),
	blocked:  make(map[string]time.Time),
}

func (t *loginAttemptTracker) isBlocked(ip string) bool {
	t.mu.Lock()
	defer t.mu.Unlock()

	if unblockTime, ok := t.blocked[ip]; ok {
		if time.Now().Before(unblockTime) {
			return true
		}
		delete(t.blocked, ip)
		delete(t.attempts, ip)
	}
	return false
}

func (t *loginAttemptTracker) recordFailure(ip string) {
	t.mu.Lock()
	defer t.mu.Unlock()

	t.attempts[ip]++
	if t.attempts[ip] >= 5 {
		t.blocked[ip] = time.Now().Add(15 * time.Minute)
	}
}

func (t *loginAttemptTracker) recordSuccess(ip string) {
	t.mu.Lock()
	defer t.mu.Unlock()

	delete(t.attempts, ip)
	delete(t.blocked, ip)
}

type Handler struct {
	svc *Service
	cfg *config.Config
}

func NewHandler(svc *Service, cfg *config.Config) *Handler {
	return &Handler{svc: svc, cfg: cfg}
}

func (h *Handler) RegisterRoutes(router fiber.Router, adminMW fiber.Handler) {
	admin := router.Group("/admin")

	// Login is public but protected against brute force attacks
	admin.Post("/login", h.Login)

	admin.Get("/moderation/videos/:id/file", func(c *fiber.Ctx) error {
		if c.Get("Authorization") == "" {
			if token := c.Cookies("kiq_moderation_video"); token != "" {
				c.Request().Header.Set("Authorization", "Bearer "+token)
			}
		}
		return c.Next()
	}, adminMW, h.GetModerationVideoFile)

	// Protected admin routes
	adminProtected := admin.Group("", adminMW)
	adminProtected.Get("/stats", h.GetStats)
	adminProtected.Get("/users", h.ListUsers)
	adminProtected.Post("/users/:id/ban", h.BanUser)
	adminProtected.Post("/users/:id/unban", h.UnbanUser)
	adminProtected.Post("/users/:id/role", h.SetUserRole)
	adminProtected.Post("/admins", h.CreateAdmin)
	adminProtected.Get("/videos", h.ListVideos)
	adminProtected.Get("/videos/:id/file", h.GetAdminVideoFile)
	adminProtected.Get("/moderation/videos", h.ListModerationVideos)
	adminProtected.Post("/moderation/video-session", h.CreateModerationVideoSession)
	adminProtected.Patch("/moderation/videos/:id", h.ReviewVideo)
	adminProtected.Delete("/videos/:id", h.DeleteVideo)
}

func (h *Handler) CreateModerationVideoSession(c *fiber.Ctx) error {
	parts := strings.SplitN(c.Get("Authorization"), " ", 2)
	if len(parts) != 2 || parts[1] == "" {
		return fiber.ErrUnauthorized
	}
	c.Cookie(&fiber.Cookie{
		Name: "kiq_moderation_video", Value: parts[1], HTTPOnly: true,
		Secure: !h.cfg.IsDevelopment(), SameSite: "Strict",
		Path: "/api/v1/admin/moderation/videos/", MaxAge: int(h.cfg.JWTAccessTTL.Seconds()),
	})
	c.Set("Cache-Control", "no-store")
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *Handler) Login(c *fiber.Ctx) error {
	clientIP := c.IP()
	if tracker.isBlocked(clientIP) {
		return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
			"error": "too many failed login attempts; access temporarily blocked for 15 minutes",
		})
	}

	var req AdminLoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "invalid request body",
		})
	}

	if req.Email == "" || req.Password == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "email and password are required",
		})
	}

	resp, err := h.svc.Login(req.Email, req.Password)
	if err != nil {
		tracker.recordFailure(clientIP)
		if errors.Is(err, ErrInvalidCredentials) {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid email or password",
			})
		}
		if errors.Is(err, ErrAccessForbidden) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "access denied: administrator privileges required",
			})
		}
		if errors.Is(err, ErrUserBanned) {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "account is suspended",
			})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "authentication error",
		})
	}

	tracker.recordSuccess(clientIP)
	c.Cookie(&fiber.Cookie{Name: "refresh_token", Value: resp.RefreshToken, HTTPOnly: true,
		Secure: !h.cfg.IsDevelopment(), SameSite: "Strict", MaxAge: int(h.cfg.JWTRefreshTTL.Seconds()), Path: "/api/v1/auth"})
	resp.RefreshToken = ""
	return c.JSON(resp)
}

func (h *Handler) GetStats(c *fiber.Ctx) error {
	stats, err := h.svc.GetStats()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to load stats",
		})
	}
	return c.JSON(stats)
}

func (h *Handler) ListUsers(c *fiber.Ctx) error {
	search := c.Query("search", "")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	items, total, err := h.svc.ListUsers(search, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to list users",
		})
	}

	return c.JSON(fiber.Map{
		"items": items,
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *Handler) BanUser(c *fiber.Ctx) error {
	adminID := middleware.UserIDFromCtx(c)
	targetID, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid user id"})
	}

	if err := h.svc.SetUserBan(adminID, targetID, true); err != nil {
		if errors.Is(err, ErrCannotModifySelf) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		if errors.Is(err, ErrUserNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to ban user"})
	}

	return c.JSON(fiber.Map{"message": "user banned successfully"})
}

func (h *Handler) UnbanUser(c *fiber.Ctx) error {
	adminID := middleware.UserIDFromCtx(c)
	targetID, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid user id"})
	}

	if err := h.svc.SetUserBan(adminID, targetID, false); err != nil {
		if errors.Is(err, ErrUserNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to unban user"})
	}

	return c.JSON(fiber.Map{"message": "user unbanned successfully"})
}

func (h *Handler) SetUserRole(c *fiber.Ctx) error {
	adminID := middleware.UserIDFromCtx(c)
	targetID, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid user id"})
	}

	var req SetRoleRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if err := h.svc.SetUserRole(adminID, targetID, req.Role); err != nil {
		if errors.Is(err, ErrCannotModifySelf) || errors.Is(err, ErrInvalidRole) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		if errors.Is(err, ErrUserNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to change role"})
	}

	return c.JSON(fiber.Map{"message": "user role updated successfully"})
}

func (h *Handler) CreateAdmin(c *fiber.Ctx) error {
	var req CreateAdminRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	item, err := h.svc.CreateAdmin(req)
	if err != nil {
		if errors.Is(err, ErrEmailAlreadyExists) {
			return c.Status(409).JSON(fiber.Map{"error": err.Error()})
		}
		if errors.Is(err, ErrPasswordTooShort) || errors.Is(err, ErrInvalidAccount) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to create administrator"})
	}

	return c.Status(fiber.StatusCreated).JSON(item)
}

func (h *Handler) ListVideos(c *fiber.Ctx) error {
	search := c.Query("search", "")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	items, total, err := h.svc.ListVideos(search, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list videos"})
	}

	return c.JSON(fiber.Map{
		"items": items,
		"total": total,
		"page":  page,
		"limit": limit,
	})
}

func (h *Handler) ListModerationVideos(c *fiber.Ctx) error {
	search := c.Query("search", "")
	page, _ := strconv.Atoi(c.Query("page", "1"))
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	items, total, err := h.svc.ListModerationVideos(search, page, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list moderation queue"})
	}
	return c.JSON(fiber.Map{"items": items, "total": total, "page": page, "limit": limit})
}

func (h *Handler) GetAdminVideoFile(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	filePath, err := h.svc.AdminVideoFile(id)
	if err != nil {
		if errors.Is(err, ErrVideoNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video file not available"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to load video file"})
	}

	c.Set("Cache-Control", "no-store")
	return c.SendFile(filePath)
}

func (h *Handler) GetModerationVideoFile(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	filePath, err := h.svc.ModerationVideoFile(id)
	if err != nil {
		if errors.Is(err, ErrVideoNotFound) || errors.Is(err, ErrVideoNotPending) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not available for moderation"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to load moderation video"})
	}

	c.Set("Cache-Control", "no-store")
	return c.SendFile(filePath)
}

func (h *Handler) ReviewVideo(c *fiber.Ctx) error {
	adminID := middleware.UserIDFromCtx(c)
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	var req ReviewVideoRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	if err := h.svc.ReviewVideo(adminID, id, req.Decision, req.Reason); err != nil {
		switch {
		case errors.Is(err, ErrVideoNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, ErrVideoNotPending):
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, ErrInvalidDecision), errors.Is(err, ErrInvalidReviewReason):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to review video"})
		}
	}

	return c.JSON(fiber.Map{"message": "video review updated"})
}

func (h *Handler) DeleteVideo(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	if err := h.svc.DeleteVideo(id); err != nil {
		if errors.Is(err, ErrVideoNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to delete video"})
	}

	return c.JSON(fiber.Map{"message": "video deleted successfully"})
}

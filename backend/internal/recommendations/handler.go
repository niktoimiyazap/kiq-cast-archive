package recommendations

import (
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler handles HTTP requests for recommendations.
type Handler struct {
	svc *Service
}

// NewHandler creates a new recommendations Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts recommendation routes.
//
// Public (optional auth for personalization):
//
//	GET /recommendations         → personalized or popular feed
//	GET /videos/:id/related     → related videos for a specific video
func (h *Handler) RegisterRoutes(r fiber.Router, jwtOptMW fiber.Handler) {
	r.Get("/recommendations", jwtOptMW, h.Get)
	r.Get("/videos/:id/related", jwtOptMW, h.GetRelated)
}

// Get handles GET /api/v1/recommendations
func (h *Handler) Get(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	limit, _ := strconv.Atoi(c.Query("limit", "20"))

	items, err := h.svc.Get(userID, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to get recommendations"})
	}

	return c.JSON(items)
}

// GetRelated handles GET /api/v1/videos/:id/related
func (h *Handler) GetRelated(c *fiber.Ctx) error {
	videoID, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || videoID == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	limit, _ := strconv.Atoi(c.Query("limit", "10"))

	// We pass authorID=0 here; the service will fetch it from the video via repo.
	// For simplicity we call GetRelated with authorID=0 (order by same author will not apply).
	// To properly support same-author priority we need the author from the videos table.
	// We'll re-query the video to get authorID.
	authorID := uint64(0)
	if authorIDStr := c.Query("author_id"); authorIDStr != "" {
		authorID, _ = strconv.ParseUint(authorIDStr, 10, 64)
	}

	items, err := h.svc.GetRelated(videoID, authorID, limit)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to get related videos"})
	}

	return c.JSON(items)
}

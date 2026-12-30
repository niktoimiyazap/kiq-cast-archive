package videos

import (
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"

	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler handles HTTP requests for videos.
type Handler struct {
	svc *Service
}

// NewHandler creates a new videos Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes registers video endpoints on the router.
func (h *Handler) RegisterRoutes(router fiber.Router, authMiddleware fiber.Handler) {
	// Video CRUD routes
	videos := router.Group("/videos")
	videos.Post("/", authMiddleware, h.Create)
	videos.Get("/", h.List)
	videos.Get("/mine", authMiddleware, h.ListMine)
	videos.Get("/resolve/:uuid", h.ResolveUUID)
	videos.Get("/:id", h.GetByID)
	videos.Post("/:id/view", limiter.New(limiter.Config{Max: 30, Expiration: time.Minute}), h.RegisterView)
	videos.Patch("/:id/visibility", authMiddleware, h.UpdateVisibility)
	videos.Patch("/:id/details", authMiddleware, h.UpdateDetails)
	videos.Delete("/:id", authMiddleware, h.Delete)
	videos.Get("/:id/comments", h.ListComments)
	videos.Post("/:id/comments", authMiddleware, limiter.New(limiter.Config{Max: 10, Expiration: time.Minute}), h.CreateComment)
	router.Delete("/comments/:commentID", authMiddleware, h.DeleteComment)
	router.Post("/comments/:commentID/reports", authMiddleware, limiter.New(limiter.Config{Max: 8, Expiration: time.Minute}), h.ReportComment)
	router.Get("/comment-reports", authMiddleware, h.ListCommentReports)
	router.Post("/comment-reports/:reportID/review", authMiddleware, h.ReviewCommentReport)

	// User videos routes
	router.Get("/users/:id/videos", h.ListByUser)
	router.Get("/users/by-username/:username/videos", h.ListByUsername)
}

// Create handles POST /api/v1/videos
func (h *Handler) Create(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	if userID == 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}

	var req CreateVideoRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	video, err := h.svc.Create(userID, req)
	if err != nil {
		var httpErr *fiber.Error
		if errors.As(err, &httpErr) {
			return httpErr
		}
		if errors.Is(err, ErrInvalidTitle) || errors.Is(err, ErrInvalidURL) || errors.Is(err, ErrInvalidVisibility) || errors.Is(err, ErrInvalidAgeRating) || errors.Is(err, ErrInvalidSeriesInfo) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to create video"})
	}

	return c.Status(fiber.StatusCreated).JSON(video)
}

// ListMine handles GET /api/v1/videos/mine.
func (h *Handler) ListMine(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	if userID == 0 {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "unauthorized"})
	}
	list, err := h.svc.ListMine(userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list own videos"})
	}
	return c.JSON(list)
}

// List handles GET /api/v1/videos
func (h *Handler) List(c *fiber.Ctx) error {
	sortBy := c.Query("sort", "new")
	limit, _ := strconv.Atoi(c.Query("limit", "50"))

	list, err := h.svc.List(limit, sortBy, c.Query("search"))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list videos"})
	}

	return c.JSON(list)
}

// ResolveUUID returns the numeric ID for the existing video endpoint.
func (h *Handler) ResolveUUID(c *fiber.Ctx) error {
	uuid := c.Params("uuid")
	if len(uuid) != 36 || strings.Count(uuid, "-") != 4 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid uuid"})
	}
	id, err := h.svc.repo.ResolvePublicUUID(uuid)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "lookup failed"})
	}
	if id == 0 {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not found"})
	}
	// Only disclose the ID if the caller is permitted to view the video.
	if _, err := h.svc.GetByID(id, middleware.UserIDFromCtx(c)); err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not found"})
	}
	return c.JSON(fiber.Map{"id": id})
}

// GetByID handles GET /api/v1/videos/:id
func (h *Handler) GetByID(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	video, err := h.svc.GetByID(id, middleware.UserIDFromCtx(c))
	if err != nil {
		if errors.Is(err, ErrVideoNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to get video"})
	}

	// Offer HLS only after all variants are atomically published.
	if video.Visibility != "private" && strings.HasPrefix(video.VideoURL, "/uploads/videos/") {
		filename := strings.TrimPrefix(video.VideoURL, "/uploads/videos/")
		if filename == filepath.Base(filename) {
			stem := strings.TrimSuffix(filename, filepath.Ext(filename))
			root := os.Getenv("UPLOADS_DIR")
			if root == "" {
				root = "./uploads"
			}
			if _, err := os.Stat(filepath.Join(root, "videos", "hls", stem, "master.m3u8")); err == nil {
				video.StreamURL = "/uploads/videos/hls/" + stem + "/master.m3u8"
				for _, level := range []string{"360p", "720p", "1080p"} {
					if _, err := os.Stat(filepath.Join(root, "videos", "hls", stem, level, "index.m3u8")); err == nil {
						if video.QualityURLs == nil {
							video.QualityURLs = map[string]string{}
						}
						video.QualityURLs[level] = "/uploads/videos/hls/" + stem + "/" + level + "/index.m3u8"
					}
				}
			}
			for _, width := range []string{"320", "640", "1280"} {
				name := stem + "_" + width + ".webp"
				if _, err := os.Stat(filepath.Join(root, "images", name)); err == nil {
					if video.PreviewURLs == nil {
						video.PreviewURLs = map[string]string{}
					}
					video.PreviewURLs[width] = "/uploads/images/" + name
				}
			}
		}
	}
	return c.JSON(video)
}

// RegisterView handles POST /api/v1/videos/:id/view.
func (h *Handler) RegisterView(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	viewsCount, err := h.svc.RegisterView(id, middleware.UserIDFromCtx(c))
	if err != nil {
		if errors.Is(err, ErrVideoNotFound) {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not found"})
		}
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to register view"})
	}

	return c.JSON(fiber.Map{"views_count": viewsCount})
}

// UpdateVisibility handles PATCH /api/v1/videos/:id/visibility.
func (h *Handler) UpdateVisibility(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	var req UpdateVideoVisibilityRequest
	if err = c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid request body"})
	}

	video, err := h.svc.UpdateVisibility(id, userID, req.Visibility)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidVisibility):
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		case errors.Is(err, ErrVideoNotFound):
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "video not found"})
		default:
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to update video access"})
		}
	}

	return c.JSON(video)
}

func (h *Handler) UpdateDetails(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if userID == 0 || err != nil || id == 0 {
		return fiber.ErrBadRequest
	}
	var req UpdateVideoDetailsRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.ErrBadRequest
	}
	if strings.TrimSpace(req.Title) == "" || len([]rune(req.Title)) > 255 || len([]rune(req.Description)) > 1000 {
		return c.Status(400).JSON(fiber.Map{"error": "invalid video details"})
	}
	video, err := h.svc.UpdateDetails(id, userID, req.Title, req.Description, req.ThumbnailURL, req.AgeRating, req.SeriesTitle, req.SeasonNumber, req.EpisodeNumber)
	if errors.Is(err, ErrVideoNotFound) {
		return fiber.ErrNotFound
	}
	if errors.Is(err, ErrInvalidAgeRating) || errors.Is(err, ErrInvalidSeriesInfo) { return fiber.NewError(400, err.Error()) }
	if err != nil {
		return fiber.ErrInternalServerError
	}
	return c.JSON(video)
}

// Delete handles DELETE /api/v1/videos/:id
func (h *Handler) Delete(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid video id"})
	}

	if err := h.svc.Delete(id, userID); err != nil {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusNoContent).Send(nil)
}

// ListByUser handles GET /api/v1/users/:id/videos
func (h *Handler) ListByUser(c *fiber.Ctx) error {
	userID, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "invalid user id"})
	}

	list, err := h.svc.ListByUserID(userID)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list user videos"})
	}

	return c.JSON(list)
}

// ListByUsername handles GET /api/v1/users/by-username/:username/videos
func (h *Handler) ListByUsername(c *fiber.Ctx) error {
	username := c.Params("username")
	if username == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "username required"})
	}

	list, err := h.svc.ListByUsername(username)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "failed to list user videos"})
	}

	return c.JSON(list)
}

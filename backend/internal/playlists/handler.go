package playlists

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler handles HTTP requests for playlists.
type Handler struct {
	svc *Service
}

// NewHandler creates a new playlists Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts all playlist routes under the given router group.
//
// Public:
//
//	GET  /playlists/:id              → get playlist with videos
//	GET  /users/:id/playlists        → list user playlists
//
// Protected (auth required):
//
//	POST   /playlists                → create playlist
//	PATCH  /playlists/:id            → update playlist
//	DELETE /playlists/:id            → delete playlist
//	POST   /playlists/:id/videos     → add video to playlist
//	DELETE /playlists/:id/videos/:vid → remove video from playlist
func (h *Handler) RegisterRoutes(r fiber.Router, jwtMW fiber.Handler, jwtOptMW fiber.Handler) {
	// Public
	r.Get("/playlists/:id", jwtOptMW, h.GetByID)
	r.Get("/users/:id/playlists", jwtOptMW, h.ListByUser)

	// Protected
	pl := r.Group("/playlists", jwtMW)
	pl.Post("/", h.Create)
	pl.Patch("/:id", h.Update)
	pl.Delete("/:id", h.Delete)
	pl.Post("/:id/videos", h.AddVideo)
	pl.Delete("/:id/videos/:vid", h.RemoveVideo)
}

// Create handles POST /api/v1/playlists
func (h *Handler) Create(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	if userID == 0 {
		return errResponse(c, fiber.StatusUnauthorized, "unauthorized")
	}

	var req CreatePlaylistRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	pl, err := h.svc.Create(userID, req)
	if err != nil {
		if errors.Is(err, ErrInvalidTitle) {
			return errResponse(c, fiber.StatusBadRequest, err.Error())
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to create playlist")
	}

	return c.Status(fiber.StatusCreated).JSON(pl)
}

// GetByID handles GET /api/v1/playlists/:id
func (h *Handler) GetByID(c *fiber.Ctx) error {
	id, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid playlist id")
	}

	viewerID := middleware.UserIDFromCtx(c)
	pl, err := h.svc.GetByID(id, viewerID)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return errResponse(c, fiber.StatusNotFound, "playlist not found")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to get playlist")
	}

	return c.JSON(pl)
}

// ListByUser handles GET /api/v1/users/:id/playlists
func (h *Handler) ListByUser(c *fiber.Ctx) error {
	userID, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	viewerID := middleware.UserIDFromCtx(c)
	items, err := h.svc.ListByUser(userID, viewerID)
	if err != nil {
		return errResponse(c, fiber.StatusInternalServerError, "failed to list playlists")
	}

	return c.JSON(items)
}

// Update handles PATCH /api/v1/playlists/:id
func (h *Handler) Update(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	id, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid playlist id")
	}

	var req UpdatePlaylistRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	pl, err := h.svc.Update(id, userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return errResponse(c, fiber.StatusNotFound, "playlist not found")
		case errors.Is(err, ErrForbidden):
			return errResponse(c, fiber.StatusForbidden, "forbidden")
		case errors.Is(err, ErrInvalidTitle):
			return errResponse(c, fiber.StatusBadRequest, err.Error())
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to update playlist")
	}

	return c.JSON(pl)
}

// Delete handles DELETE /api/v1/playlists/:id
func (h *Handler) Delete(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	id, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid playlist id")
	}

	if err := h.svc.Delete(id, userID); err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return errResponse(c, fiber.StatusNotFound, "playlist not found")
		case errors.Is(err, ErrForbidden):
			return errResponse(c, fiber.StatusForbidden, "forbidden")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to delete playlist")
	}

	return c.Status(fiber.StatusNoContent).Send(nil)
}

// AddVideo handles POST /api/v1/playlists/:id/videos
func (h *Handler) AddVideo(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	playlistID, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid playlist id")
	}

	var req AddVideoRequest
	if err := c.BodyParser(&req); err != nil || req.VideoID == 0 {
		return errResponse(c, fiber.StatusBadRequest, "video_id is required")
	}

	if err := h.svc.AddVideo(playlistID, req.VideoID, userID); err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return errResponse(c, fiber.StatusNotFound, "playlist not found")
		case errors.Is(err, ErrForbidden):
			return errResponse(c, fiber.StatusForbidden, "forbidden")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to add video")
	}

	return c.JSON(fiber.Map{"message": "video added"})
}

// RemoveVideo handles DELETE /api/v1/playlists/:id/videos/:vid
func (h *Handler) RemoveVideo(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	playlistID, err := parseID(c, "id")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid playlist id")
	}

	videoID, err := parseID(c, "vid")
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid video id")
	}

	if err := h.svc.RemoveVideo(playlistID, videoID, userID); err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return errResponse(c, fiber.StatusNotFound, "playlist not found")
		case errors.Is(err, ErrForbidden):
			return errResponse(c, fiber.StatusForbidden, "forbidden")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to remove video")
	}

	return c.Status(fiber.StatusNoContent).Send(nil)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func parseID(c *fiber.Ctx, param string) (uint64, error) {
	id, err := strconv.ParseUint(c.Params(param), 10, 64)
	if err != nil || id == 0 {
		return 0, fiber.ErrBadRequest
	}
	return id, nil
}

func errResponse(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": message})
}

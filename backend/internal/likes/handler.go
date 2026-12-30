package likes

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler holds HTTP handler methods for the likes routes.
type Handler struct {
	svc *Service
}

// NewHandler creates a new Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts all likes routes under the given router group.
//
// Public (no auth required):
//
//	GET  /likes/:type/:id          → like count (is_liked = false for guests)
//
// Protected (Bearer token required):
//
//	POST   /likes/:type/:id        → like
//	DELETE /likes/:type/:id        → unlike
//	GET    /likes/:type            → list of entity IDs liked by the current user
func (h *Handler) RegisterRoutes(r fiber.Router, jwtMW fiber.Handler) {
	g := r.Group("/likes")

	// Public
	g.Get("/:type/:id", h.Status)

	// Protected
	g.Use(jwtMW)
	g.Post("/:type/:id", h.Like)
	g.Delete("/:type/:id", h.Unlike)
	g.Get("/:type", h.LikedIDs)

	dg := r.Group("/dislikes")
	dg.Get("/:type/:id", h.DislikeStatus)
	dg.Use(jwtMW)
	dg.Post("/:type/:id", h.Dislike)
	dg.Delete("/:type/:id", h.Undislike)
}

// ---------------------------------------------------------------------------
// POST /likes/:type/:id
// ---------------------------------------------------------------------------

// Like godoc
// @Summary      Like an entity
// @Description  Adds a like from the authenticated user to the given entity. Idempotent.
// @Tags         likes
// @Security     BearerAuth
// @Param        type  path  string  true  "Entity type: episode | podcast | comment"
// @Param        id    path  int     true  "Entity ID"
// @Success      200  {object}  map[string]string
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /likes/{type}/{id} [post]
func (h *Handler) Like(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	if err = h.svc.Like(userID, lt, id); err != nil {
		return reactionError(c, err, "like failed")
	}

	return c.JSON(fiber.Map{"message": "liked"})
}

// ---------------------------------------------------------------------------
// DELETE /likes/:type/:id
// ---------------------------------------------------------------------------

// Unlike godoc
// @Summary      Unlike an entity
// @Description  Removes the like from the authenticated user. Idempotent.
// @Tags         likes
// @Security     BearerAuth
// @Param        type  path  string  true  "Entity type: episode | podcast | comment"
// @Param        id    path  int     true  "Entity ID"
// @Success      200  {object}  map[string]string
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /likes/{type}/{id} [delete]
func (h *Handler) Unlike(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	if err = h.svc.Unlike(userID, lt, id); err != nil {
		return reactionError(c, err, "unlike failed")
	}

	return c.JSON(fiber.Map{"message": "unliked"})
}

// ---------------------------------------------------------------------------
// GET /likes/:type/:id
// ---------------------------------------------------------------------------

// Status godoc
// @Summary      Get like status for an entity
// @Description  Returns like count and whether the current user has liked it.
//
//	Works for both authenticated and anonymous users.
//
// @Tags         likes
// @Param        type  path  string  true  "Entity type: episode | podcast | comment"
// @Param        id    path  int     true  "Entity ID"
// @Success      200  {object}  StatusResponse
// @Failure      400  {object}  map[string]string
// @Router       /likes/{type}/{id} [get]
func (h *Handler) Status(c *fiber.Ctx) error {
	// userID = 0 for unauthenticated users (is_liked will be false)
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	status, err := h.svc.Status(userID, lt, id)
	if err != nil {
		return reactionError(c, err, "status failed")
	}

	return c.JSON(status)
}

// ---------------------------------------------------------------------------
// GET /likes/:type
// ---------------------------------------------------------------------------

// LikedIDs godoc
// @Summary      List entity IDs liked by the current user
// @Description  Returns an array of entity IDs of the given type that the
//
//	authenticated user has liked (ordered by most recent first).
//
// @Tags         likes
// @Security     BearerAuth
// @Param        type  path  string  true  "Entity type: episode | podcast | comment"
// @Success      200  {object}  map[string][]int
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /likes/{type} [get]
func (h *Handler) LikedIDs(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")

	ids, err := h.svc.LikedIDs(userID, lt)
	if err != nil {
		return reactionError(c, err, "fetch failed")
	}

	return c.JSON(fiber.Map{"ids": ids})
}

// ---------------------------------------------------------------------------
// Dislikes
// ---------------------------------------------------------------------------

func (h *Handler) Dislike(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	if err = h.svc.Dislike(userID, lt, id); err != nil {
		return reactionError(c, err, "dislike failed")
	}

	return c.JSON(fiber.Map{"message": "disliked"})
}

func (h *Handler) Undislike(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	if err = h.svc.Undislike(userID, lt, id); err != nil {
		return reactionError(c, err, "undislike failed")
	}

	return c.JSON(fiber.Map{"message": "undisliked"})
}

func (h *Handler) DislikeStatus(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	lt := c.Params("type")
	id, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid entity id")
	}

	status, err := h.svc.DislikeStatus(userID, lt, id)
	if err != nil {
		return reactionError(c, err, "status failed")
	}

	return c.JSON(status)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func reactionError(c *fiber.Ctx, err error, fallback string) error {
	if errors.Is(err, ErrInvalidType) {
		return errResponse(c, fiber.StatusBadRequest, "unknown entity type")
	}
	if errors.Is(err, ErrEntityNotAccessible) {
		return errResponse(c, fiber.StatusNotFound, "entity not found")
	}
	return errResponse(c, fiber.StatusInternalServerError, fallback)
}

func parseID(c *fiber.Ctx) (uint64, error) {
	raw := c.Params("id")
	id, err := strconv.ParseUint(raw, 10, 64)
	if err != nil || id == 0 {
		return 0, fiber.ErrBadRequest
	}
	return id, nil
}

func errResponse(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": message})
}

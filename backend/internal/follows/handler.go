package follows

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler holds HTTP handler methods for follow actions.
type Handler struct {
	svc *Service
}

// NewHandler creates a new follows Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts all follow routes under /users/:id.
func (h *Handler) RegisterRoutes(r fiber.Router, jwtMW fiber.Handler) {
	// Protected
	r.Post("/users/:id/follow", jwtMW, h.Follow)
	r.Delete("/users/:id/follow", jwtMW, h.Unfollow)

	// Public (optional auth is handled via UserIDFromCtx if jwt was passed or middleware used)
	r.Get("/users/:id/follow-status", h.GetStatus)
	r.Get("/users/:id/followers", h.GetFollowers)
	r.Get("/users/:id/following", h.GetFollowing)
}

// ---------------------------------------------------------------------------
// POST /users/:id/follow
// ---------------------------------------------------------------------------

// Follow godoc
// @Summary      Follow a user
// @Description  Subscribes the authenticated user to target user's updates.
// @Tags         follows
// @Security     BearerAuth
// @Param        id path int true "Target User ID"
// @Success      200  {object}  map[string]string
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /users/{id}/follow [post]
func (h *Handler) Follow(c *fiber.Ctx) error {
	followerID := middleware.UserIDFromCtx(c)
	targetID, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	if err = h.svc.Follow(followerID, targetID); err != nil {
		if errors.Is(err, ErrSelfFollow) {
			return errResponse(c, fiber.StatusBadRequest, "cannot follow yourself")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to follow user")
	}

	return c.JSON(fiber.Map{"message": "followed"})
}

// ---------------------------------------------------------------------------
// DELETE /users/:id/follow
// ---------------------------------------------------------------------------

// Unfollow godoc
// @Summary      Unfollow a user
// @Description  Unsubscribes the authenticated user from target user.
// @Tags         follows
// @Security     BearerAuth
// @Param        id path int true "Target User ID"
// @Success      200  {object}  map[string]string
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /users/{id}/follow [delete]
func (h *Handler) Unfollow(c *fiber.Ctx) error {
	followerID := middleware.UserIDFromCtx(c)
	targetID, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	if err = h.svc.Unfollow(followerID, targetID); err != nil {
		if errors.Is(err, ErrSelfFollow) {
			return errResponse(c, fiber.StatusBadRequest, "cannot unfollow yourself")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to unfollow user")
	}

	return c.JSON(fiber.Map{"message": "unfollowed"})
}

// ---------------------------------------------------------------------------
// GET /users/:id/follow-status
// ---------------------------------------------------------------------------

// GetStatus godoc
// @Summary      Get follow status and counts
// @Description  Returns follower/following counts and relationship flags with viewer.
// @Tags         follows
// @Param        id path int true "Target User ID"
// @Success      200  {object}  FollowStatusResponse
// @Failure      400  {object}  map[string]string
// @Router       /users/{id}/follow-status [get]
func (h *Handler) GetStatus(c *fiber.Ctx) error {
	viewerID := middleware.UserIDFromCtx(c)
	targetID, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	status, err := h.svc.GetStatus(targetID, viewerID)
	if err != nil {
		return errResponse(c, fiber.StatusInternalServerError, "failed to get follow status")
	}

	return c.JSON(status)
}

// ---------------------------------------------------------------------------
// GET /users/:id/followers
// ---------------------------------------------------------------------------

// GetFollowers godoc
// @Summary      List user's followers
// @Description  Returns paginated list of users following target user.
// @Tags         follows
// @Param        id path int true "Target User ID"
// @Param        page query int false "Page number (default: 1)"
// @Param        limit query int false "Page size (default: 20, max: 100)"
// @Success      200  {object}  FollowListResponse
// @Failure      400  {object}  map[string]string
// @Router       /users/{id}/followers [get]
func (h *Handler) GetFollowers(c *fiber.Ctx) error {
	viewerID := middleware.UserIDFromCtx(c)
	targetID, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	page := c.QueryInt("page", 1)
	limit := c.QueryInt("limit", 20)

	resp, err := h.svc.GetFollowers(targetID, viewerID, page, limit)
	if err != nil {
		return errResponse(c, fiber.StatusInternalServerError, "failed to get followers")
	}

	return c.JSON(resp)
}

// ---------------------------------------------------------------------------
// GET /users/:id/following
// ---------------------------------------------------------------------------

// GetFollowing godoc
// @Summary      List users followed by target user
// @Description  Returns paginated list of users that target user is following.
// @Tags         follows
// @Param        id path int true "Target User ID"
// @Param        page query int false "Page number (default: 1)"
// @Param        limit query int false "Page size (default: 20, max: 100)"
// @Success      200  {object}  FollowListResponse
// @Failure      400  {object}  map[string]string
// @Router       /users/{id}/following [get]
func (h *Handler) GetFollowing(c *fiber.Ctx) error {
	viewerID := middleware.UserIDFromCtx(c)
	targetID, err := parseID(c)
	if err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	page := c.QueryInt("page", 1)
	limit := c.QueryInt("limit", 20)

	resp, err := h.svc.GetFollowing(targetID, viewerID, page, limit)
	if err != nil {
		return errResponse(c, fiber.StatusInternalServerError, "failed to get following")
	}

	return c.JSON(resp)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

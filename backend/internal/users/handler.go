package users

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

// Handler holds HTTP handler methods for users and profiles.
type Handler struct {
	svc *Service
}

// NewHandler creates a new users Handler.
func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

// RegisterRoutes mounts all user and profile routes under the given router group.
func (h *Handler) RegisterRoutes(r fiber.Router, jwtMW fiber.Handler) {
	users := r.Group("/users")

	// Protected routes (require Bearer token)
	users.Get("/me", jwtMW, h.GetMe)
	users.Patch("/me", jwtMW, h.UpdateProfile)
	users.Put("/me/password", jwtMW, h.ChangePassword)

	// Public routes
	users.Get("/", h.ListAuthors)
	users.Get("/by-username/:username", h.GetProfileByUsername)
	users.Get("/:id", h.GetProfileByID)
}

// ---------------------------------------------------------------------------
// GET /users/me
// ---------------------------------------------------------------------------

// GetMe godoc
// @Summary      Get current user profile
// @Description  Returns detailed profile of the currently authenticated user.
// @Tags         users
// @Security     BearerAuth
// @Produce      json
// @Success      200  {object}  MeProfileResponse
// @Failure      401  {object}  map[string]string
// @Failure      404  {object}  map[string]string
// @Router       /users/me [get]
func (h *Handler) GetMe(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)
	me, err := h.svc.GetMe(userID)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			return errResponse(c, fiber.StatusNotFound, "user not found")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to get profile")
	}

	return c.JSON(me)
}

// ---------------------------------------------------------------------------
// PATCH /users/me
// ---------------------------------------------------------------------------

// UpdateProfile godoc
// @Summary      Update current user profile
// @Description  Updates editable fields of the current user profile.
// @Tags         users
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body body UpdateProfileRequest true "Profile payload"
// @Success      200  {object}  MeProfileResponse
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Failure      409  {object}  map[string]string
// @Router       /users/me [patch]
func (h *Handler) UpdateProfile(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)

	var req UpdateProfileRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	updated, err := h.svc.UpdateProfile(userID, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrUsernameTaken):
			return errResponse(c, fiber.StatusConflict, err.Error())
		case errors.Is(err, ErrInvalidUsername),
			errors.Is(err, ErrDisplayNameTooLong),
			errors.Is(err, ErrBioTooLong),
			errors.Is(err, ErrInvalidSocialURL),
			errors.Is(err, ErrInvalidChannelLinks):
			return errResponse(c, fiber.StatusBadRequest, err.Error())
		case errors.Is(err, ErrUserNotFound):
			return errResponse(c, fiber.StatusNotFound, "user not found")
		default:
			return errResponse(c, fiber.StatusInternalServerError, "failed to update profile")
		}
	}

	return c.JSON(updated)
}

// ---------------------------------------------------------------------------
// PUT /users/me/password
// ---------------------------------------------------------------------------

// ChangePassword godoc
// @Summary      Change current user password
// @Description  Verifies the old password and changes it to the new one.
// @Tags         users
// @Security     BearerAuth
// @Accept       json
// @Produce      json
// @Param        body body ChangePasswordRequest true "Password payload"
// @Success      200  {object}  map[string]string
// @Failure      400  {object}  map[string]string
// @Failure      401  {object}  map[string]string
// @Router       /users/me/password [put]
func (h *Handler) ChangePassword(c *fiber.Ctx) error {
	userID := middleware.UserIDFromCtx(c)

	var req ChangePasswordRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	if req.OldPassword == "" || req.NewPassword == "" {
		return errResponse(c, fiber.StatusBadRequest, "old_password and new_password are required")
	}

	if err := h.svc.ChangePassword(userID, req.OldPassword, req.NewPassword); err != nil {
		switch {
		case errors.Is(err, ErrWrongPassword):
			return errResponse(c, fiber.StatusUnauthorized, "incorrect current password")
		case errors.Is(err, ErrSamePassword), errors.Is(err, ErrInvalidPassword):
			return errResponse(c, fiber.StatusBadRequest, err.Error())
		case errors.Is(err, ErrUserNotFound):
			return errResponse(c, fiber.StatusNotFound, "user not found")
		default:
			return errResponse(c, fiber.StatusInternalServerError, "failed to change password")
		}
	}

	return c.JSON(fiber.Map{"message": "password changed successfully"})
}

// ---------------------------------------------------------------------------
// GET /users
// ---------------------------------------------------------------------------

func (h *Handler) ListAuthors(c *fiber.Ctx) error {
	limit := 100
	if raw := c.Query("limit"); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil {
			limit = parsed
		}
	}

	items, err := h.svc.ListAuthors(limit)
	if err != nil {
		return errResponse(c, fiber.StatusInternalServerError, "failed to list authors")
	}
	return c.JSON(items)
}

// ---------------------------------------------------------------------------
// GET /users/:id
// ---------------------------------------------------------------------------

// GetProfileByID godoc
// @Summary      Get public user profile by ID
// @Description  Returns the public profile information of any user.
// @Tags         users
// @Produce      json
// @Param        id path int true "User ID"
// @Success      200  {object}  PublicProfileResponse
// @Failure      400  {object}  map[string]string
// @Failure      404  {object}  map[string]string
// @Router       /users/{id} [get]
func (h *Handler) GetProfileByID(c *fiber.Ctx) error {
	idStr := c.Params("id")
	id, err := strconv.ParseUint(idStr, 10, 64)
	if err != nil || id == 0 {
		return errResponse(c, fiber.StatusBadRequest, "invalid user id")
	}

	profile, err := h.svc.GetPublicProfile(id)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			return errResponse(c, fiber.StatusNotFound, "user not found")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to get user profile")
	}

	return c.JSON(profile)
}

// ---------------------------------------------------------------------------
// GET /users/by-username/:username
// ---------------------------------------------------------------------------

// GetProfileByUsername godoc
// @Summary      Get public user profile by username
// @Description  Returns the public profile information of a user by their handle.
// @Tags         users
// @Produce      json
// @Param        username path string true "User handle"
// @Success      200  {object}  PublicProfileResponse
// @Failure      404  {object}  map[string]string
// @Router       /users/by-username/{username} [get]
func (h *Handler) GetProfileByUsername(c *fiber.Ctx) error {
	username := c.Params("username")
	profile, err := h.svc.GetPublicProfileByUsername(username)
	if err != nil {
		if errors.Is(err, ErrUserNotFound) {
			return errResponse(c, fiber.StatusNotFound, "user not found")
		}
		return errResponse(c, fiber.StatusInternalServerError, "failed to get user profile")
	}

	return c.JSON(profile)
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func errResponse(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": message})
}

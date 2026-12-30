package trust

import (
	"errors"
	"strconv"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) RegisterRoutes(r fiber.Router, jwtMW, adminMW fiber.Handler) {
	authors := r.Group("/authors")
	authors.Post("/setup/regular", jwtMW, h.CompleteRegularSetup)
	authors.Post("/trusted/redeem", jwtMW, h.RedeemTrustedCode)
	authors.Get("/trusted/application", jwtMW, h.GetTrustedApplication)
	authors.Post("/trusted/applications", jwtMW, h.CreateTrustedApplication)

	admin := r.Group("/admin", adminMW)
	admin.Get("/trusted-author-codes", h.ListTrustedCodes)
	admin.Post("/trusted-author-codes", h.CreateTrustedCode)
	admin.Patch("/trusted-author-codes/:id", h.UpdateTrustedCode)
	admin.Post("/trusted-author-codes/:id/revoke", h.RevokeTrustedCode)
	admin.Delete("/trusted-author-codes/:id", h.DeleteTrustedCode)
	admin.Get("/trusted-author-applications", h.ListTrustedApplications)
	admin.Post("/trusted-author-applications/:id/approve", h.ApproveTrustedApplication)
	admin.Post("/trusted-author-applications/:id/reject", h.RejectTrustedApplication)
	admin.Post("/users/:id/revoke-trusted", h.RevokeTrustedAuthor)
	admin.Post("/users/:id/renew-trusted", h.RenewTrustedAuthor)
}

func (h *Handler) CompleteRegularSetup(c *fiber.Ctx) error {
	if err := h.svc.CompleteRegularSetup(middleware.UserIDFromCtx(c)); err != nil {
		switch {
		case errors.Is(err, ErrUserNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrUserAlreadyTrusted):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		default:
			return err
		}
	}
	return c.JSON(fiber.Map{"author_status": "regular", "author_setup_complete": true})
}

func (h *Handler) RedeemTrustedCode(c *fiber.Ctx) error {
	var req RedeemTrustedCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	if err := h.svc.RedeemTrustedCode(middleware.UserIDFromCtx(c), req.Code); err != nil {
		switch {
		case errors.Is(err, ErrInvalidTrustedCode):
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		case errors.Is(err, ErrUserNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrUserAlreadyTrusted):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		default:
			return err
		}
	}
	return c.JSON(fiber.Map{"author_status": "trusted", "author_setup_complete": true, "is_trusted": true})
}

func (h *Handler) GetTrustedApplication(c *fiber.Ctx) error {
	item, err := h.svc.GetLatestTrustedApplication(middleware.UserIDFromCtx(c))
	if err != nil {
		if errors.Is(err, ErrTrustedApplicationNotFound) {
			return c.JSON(fiber.Map{"application": nil})
		}
		return err
	}
	return c.JSON(fiber.Map{"application": item})
}

func (h *Handler) CreateTrustedApplication(c *fiber.Ctx) error {
	var req CreateTrustedApplicationRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	item, err := h.svc.CreateTrustedApplication(middleware.UserIDFromCtx(c), req)
	if err != nil {
		switch {
		case errors.Is(err, ErrUserAlreadyTrusted), errors.Is(err, ErrTrustedApplicationPending):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		case errors.Is(err, ErrTrustedApplicationsClosed):
			return fiber.NewError(fiber.StatusForbidden, err.Error())
		case errors.Is(err, ErrUserNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrInvalidApplicationAbout), errors.Is(err, ErrTrustedApplicationCriteria), errors.Is(err, ErrInvalidTrustedApplicationVideos):
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		default:
			return err
		}
	}
	return c.Status(fiber.StatusCreated).JSON(item)
}

func (h *Handler) CreateTrustedCode(c *fiber.Ctx) error {
	var req CreateTrustedCodeRequest
	if err := c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}
	item, err := h.svc.CreateTrustedCode(middleware.UserIDFromCtx(c), req)
	if err != nil {
		if errors.Is(err, ErrInvalidLabel) || errors.Is(err, ErrInvalidExpiry) {
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		}
		return err
	}
	return c.Status(fiber.StatusCreated).JSON(item)
}

func (h *Handler) ListTrustedCodes(c *fiber.Ctx) error {
	items, err := h.svc.ListTrustedCodes()
	if err != nil {
		return err
	}
	return c.JSON(fiber.Map{"items": items})
}

func (h *Handler) UpdateTrustedCode(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "invalid trusted code id")
	}

	var req UpdateTrustedCodeRequest
	if err = c.BodyParser(&req); err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
	}

	item, err := h.svc.UpdateTrustedCode(middleware.UserIDFromCtx(c), id, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrTrustedCodeNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrTrustedCodeNotEditable):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		case errors.Is(err, ErrInvalidLabel), errors.Is(err, ErrInvalidExpiry):
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		default:
			return err
		}
	}
	return c.JSON(item)
}

func (h *Handler) DeleteTrustedCode(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "invalid trusted code id")
	}
	if err = h.svc.DeleteTrustedCode(middleware.UserIDFromCtx(c), id); err != nil {
		if errors.Is(err, ErrTrustedCodeNotFound) {
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		}
		return err
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *Handler) RevokeTrustedCode(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "invalid trusted code id")
	}
	err = h.svc.RevokeTrustedCode(middleware.UserIDFromCtx(c), id)
	if err != nil {
		switch {
		case errors.Is(err, ErrTrustedCodeNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrTrustedCodeNotRevocable):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		default:
			return err
		}
	}
	return c.SendStatus(fiber.StatusNoContent)
}

func (h *Handler) ListTrustedApplications(c *fiber.Ctx) error {
	items, err := h.svc.ListTrustedApplications(c.Query("status"))
	if err != nil {
		if errors.Is(err, ErrInvalidTrustedApplicationStatus) {
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		}
		return err
	}
	return c.JSON(fiber.Map{"items": items})
}

func (h *Handler) reviewTrustedApplication(c *fiber.Ctx, approve bool) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "invalid application id")
	}
	var req ReviewTrustedApplicationRequest
	if len(c.Body()) > 0 {
		if err = c.BodyParser(&req); err != nil {
			return fiber.NewError(fiber.StatusBadRequest, "invalid request body")
		}
	}
	item, err := h.svc.ReviewTrustedApplication(middleware.UserIDFromCtx(c), id, approve, req)
	if err != nil {
		switch {
		case errors.Is(err, ErrTrustedApplicationNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrTrustedApplicationNotReviewable):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		case errors.Is(err, ErrInvalidTrustedApplicationReview), errors.Is(err, ErrTrustedApplicationRejectionNote), errors.Is(err, ErrInvalidTrustedApplicationVideos):
			return fiber.NewError(fiber.StatusBadRequest, err.Error())
		default:
			return err
		}
	}
	return c.JSON(item)
}

func (h *Handler) ApproveTrustedApplication(c *fiber.Ctx) error {
	return h.reviewTrustedApplication(c, true)
}

func (h *Handler) RejectTrustedApplication(c *fiber.Ctx) error {
	return h.reviewTrustedApplication(c, false)
}

func (h *Handler) RenewTrustedAuthor(c *fiber.Ctx) error {
    id, err := strconv.ParseUint(c.Params("id"), 10, 64)
    if err != nil || id == 0 { return fiber.NewError(fiber.StatusBadRequest, "invalid user id") }
    if err := h.svc.RenewTrustedAuthor(middleware.UserIDFromCtx(c), id); err != nil {
        if errors.Is(err, ErrUserNotTrusted) { return fiber.NewError(fiber.StatusConflict, err.Error()) }
        if errors.Is(err, ErrUserNotFound) { return fiber.NewError(fiber.StatusNotFound, err.Error()) }
        return err
    }
    return c.JSON(fiber.Map{"message": "trusted author status renewed for six months"})
}

func (h *Handler) RevokeTrustedAuthor(c *fiber.Ctx) error {
	id, err := strconv.ParseUint(c.Params("id"), 10, 64)
	if err != nil || id == 0 {
		return fiber.NewError(fiber.StatusBadRequest, "invalid user id")
	}
	err = h.svc.RevokeTrustedAuthor(middleware.UserIDFromCtx(c), id)
	if err != nil {
		switch {
		case errors.Is(err, ErrUserNotFound):
			return fiber.NewError(fiber.StatusNotFound, err.Error())
		case errors.Is(err, ErrUserNotTrusted):
			return fiber.NewError(fiber.StatusConflict, err.Error())
		default:
			return err
		}
	}
	return c.JSON(fiber.Map{"message": "trusted author status revoked"})
}

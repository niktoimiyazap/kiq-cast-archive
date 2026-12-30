package auth

import (
	"errors"
	"strings"
	"time"
	"unicode"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/config"
)

// Handler holds HTTP handler methods for the auth routes.
type Handler struct {
	svc *Service
	cfg *config.Config
}

// NewHandler creates a new Handler.
func NewHandler(svc *Service, cfg *config.Config) *Handler {
	return &Handler{svc: svc, cfg: cfg}
}

// RegisterRoutes mounts all auth routes under the given router group.
func (h *Handler) RegisterRoutes(r fiber.Router) {
	auth := r.Group("/auth")
	auth.Post("/register", h.Register)
	auth.Post("/verify-email", h.VerifyEmail)
	auth.Post("/resend-verification", h.ResendVerification)
	auth.Post("/login", h.Login)
	auth.Post("/verify-otp", h.VerifyOTP)
	auth.Post("/password-reset/request", h.RequestPasswordReset)
	auth.Post("/password-reset/confirm", h.ConfirmPasswordReset)
	auth.Post("/refresh", h.Refresh)
	auth.Post("/logout", h.Logout)
}

// ---------------------------------------------------------------------------
// POST /auth/register
// ---------------------------------------------------------------------------

// Register godoc
// @Summary      Register a new user
// @Description  Creates an account and sends a 6-digit OTP to the provided email.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body body RegisterRequest true "Registration payload"
// @Success      201  {object} map[string]string
// @Failure      400  {object} map[string]string
// @Failure      409  {object} map[string]string
// @Router       /auth/register [post]
func (h *Handler) Register(c *fiber.Ctx) error {
	var req RegisterRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	if err := validateEmail(req.Email); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}
	if err := validatePassword(req.Password); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}

	code, err := h.svc.Register(req.Email, req.Password)
	if err != nil {
		if errors.Is(err, ErrUserAlreadyExists) {
			return errResponse(c, fiber.StatusConflict, "email already registered")
		}
		return errResponse(c, fiber.StatusInternalServerError, "registration failed")
	}

	response := fiber.Map{"message": "registration successful, check your email for the verification code"}
	if h.cfg.ExposeOTPCode {
		response["code"] = code
	}
	return c.Status(fiber.StatusCreated).JSON(response)
}

// ---------------------------------------------------------------------------
// POST /auth/verify-email
// ---------------------------------------------------------------------------

// VerifyEmail godoc
// @Summary      Verify email with OTP
// @Description  Validates the 6-digit OTP sent during registration.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body body VerifyEmailRequest true "Verification payload"
// @Success      200  {object} map[string]string
// @Failure      400  {object} map[string]string
// @Router       /auth/verify-email [post]
func (h *Handler) VerifyEmail(c *fiber.Ctx) error {
	var req VerifyEmailRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	pair, err := h.svc.VerifyEmail(req.Email, req.Code)
	if err != nil {
		switch {
		case errors.Is(err, ErrUserNotFound):
			return errResponse(c, fiber.StatusNotFound, "user not found")
		case errors.Is(err, ErrInvalidOTP):
			return errResponse(c, fiber.StatusBadRequest, "invalid or expired code")
		default:
			return errResponse(c, fiber.StatusInternalServerError, "verification failed")
		}
	}

	h.setRefreshCookie(c, pair.RefreshToken)
	return c.JSON(pair)
}

// ResendVerification sends another verification OTP without revealing whether
// the account exists or is already verified.
func (h *Handler) ResendVerification(c *fiber.Ctx) error {
	var req ResendVerificationRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}
	if err := validateEmail(req.Email); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}
	code, err := h.svc.ResendVerification(req.Email)
	if err != nil {
		if errors.Is(err, ErrOTPRateLimitReached) {
			return errResponse(c, fiber.StatusTooManyRequests, "too many codes requested, please wait")
		}
		return errResponse(c, fiber.StatusInternalServerError, "could not resend verification code")
	}
	response := fiber.Map{"message": "if verification is still required, a new code was sent"}
	if h.cfg.ExposeOTPCode && code != "" {
		response["code"] = code
	}
	return c.JSON(response)
}

// ---------------------------------------------------------------------------
// POST /auth/login
// ---------------------------------------------------------------------------

// Login godoc
// @Summary      Initiate login
// @Description  Validates credentials and sends a login OTP to the user's email.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body body LoginRequest true "Login payload"
// @Success      200  {object} map[string]string
// @Failure      400  {object} map[string]string
// @Failure      401  {object} map[string]string
// @Router       /auth/login [post]
func (h *Handler) Login(c *fiber.Ctx) error {
	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	code, err := h.svc.Login(req.Email, req.Password)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidCredentials):
			return errResponse(c, fiber.StatusUnauthorized, "invalid email or password")
		case errors.Is(err, ErrEmailNotVerified):
			return errResponse(c, fiber.StatusForbidden, "email not verified")
		case errors.Is(err, ErrOTPRateLimitReached):
			return errResponse(c, fiber.StatusTooManyRequests, "too many codes requested, please wait")
		default:
			return errResponse(c, fiber.StatusInternalServerError, "login failed")
		}
	}

	response := fiber.Map{"message": "check your email for the login code"}
	if h.cfg.ExposeOTPCode {
		response["code"] = code
	}
	return c.JSON(response)
}

// ---------------------------------------------------------------------------
// POST /auth/verify-otp
// ---------------------------------------------------------------------------

// VerifyOTP godoc
// @Summary      Complete login with OTP
// @Description  Validates the login OTP and returns an access + refresh token pair.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body body VerifyOTPRequest true "OTP payload"
// @Success      200  {object} TokenPair
// @Failure      400  {object} map[string]string
// @Failure      401  {object} map[string]string
// @Router       /auth/verify-otp [post]
func (h *Handler) VerifyOTP(c *fiber.Ctx) error {
	var req VerifyOTPRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}

	pair, err := h.svc.VerifyLoginOTP(req.Email, req.Code)
	if err != nil {
		switch {
		case errors.Is(err, ErrUserNotFound):
			return errResponse(c, fiber.StatusNotFound, "user not found")
		case errors.Is(err, ErrInvalidOTP):
			return errResponse(c, fiber.StatusUnauthorized, "invalid or expired code")
		default:
			return errResponse(c, fiber.StatusInternalServerError, "otp verification failed")
		}
	}

	// Set refresh token as HttpOnly cookie (for web clients)
	h.setRefreshCookie(c, pair.RefreshToken)

	return c.JSON(pair)
}

func (h *Handler) RequestPasswordReset(c *fiber.Ctx) error {
	var req PasswordResetRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}
	if err := validateEmail(req.Email); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}

	if err := h.svc.RequestPasswordReset(req.Email); err != nil {
		if errors.Is(err, ErrOTPRateLimitReached) {
			return errResponse(c, fiber.StatusTooManyRequests, "too many codes requested, please wait")
		}
		return errResponse(c, fiber.StatusInternalServerError, "could not send password reset code")
	}

	return c.JSON(fiber.Map{"message": "if the account exists, a password reset code was sent"})
}

func (h *Handler) ConfirmPasswordReset(c *fiber.Ctx) error {
	var req PasswordResetConfirmRequest
	if err := c.BodyParser(&req); err != nil {
		return errResponse(c, fiber.StatusBadRequest, "invalid request body")
	}
	if err := validateEmail(req.Email); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}
	if err := validatePassword(req.Password); err != nil {
		return errResponse(c, fiber.StatusBadRequest, err.Error())
	}

	if err := h.svc.ResetPassword(req.Email, req.Code, req.Password); err != nil {
		if errors.Is(err, ErrInvalidOTP) {
			return errResponse(c, fiber.StatusBadRequest, "invalid or expired code")
		}
		return errResponse(c, fiber.StatusInternalServerError, "password reset failed")
	}

	h.clearRefreshCookie(c)
	return c.JSON(fiber.Map{"message": "password updated"})
}

// ---------------------------------------------------------------------------
// POST /auth/refresh
// ---------------------------------------------------------------------------

// Refresh godoc
// @Summary      Refresh access token
// @Description  Accepts a valid refresh token (cookie or body) and returns a new token pair.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Param        body body RefreshRequest false "Refresh token in body (optional if cookie is set)"
// @Success      200  {object} TokenPair
// @Failure      401  {object} map[string]string
// @Router       /auth/refresh [post]
func (h *Handler) Refresh(c *fiber.Ctx) error {
	// Prefer HttpOnly cookie, fall back to JSON body
	rawToken := c.Cookies("refresh_token")
	if rawToken == "" {
		var req RefreshRequest
		if err := c.BodyParser(&req); err == nil {
			rawToken = req.RefreshToken
		}
	}
	if rawToken == "" {
		return errResponse(c, fiber.StatusUnauthorized, "refresh token required")
	}

	pair, err := h.svc.Refresh(rawToken)
	if err != nil {
		return errResponse(c, fiber.StatusUnauthorized, "invalid or expired refresh token")
	}

	h.setRefreshCookie(c, pair.RefreshToken)

	return c.JSON(pair)
}

// ---------------------------------------------------------------------------
// POST /auth/logout
// ---------------------------------------------------------------------------

// Logout godoc
// @Summary      Logout
// @Description  Revokes the refresh token.
// @Tags         auth
// @Accept       json
// @Produce      json
// @Success      200  {object} map[string]string
// @Router       /auth/logout [post]
func (h *Handler) Logout(c *fiber.Ctx) error {
	rawToken := c.Cookies("refresh_token")
	if rawToken == "" {
		var req RefreshRequest
		if err := c.BodyParser(&req); err == nil {
			rawToken = req.RefreshToken
		}
	}

	if rawToken != "" {
		// Best-effort revocation; ignore errors
		_ = h.svc.Logout(rawToken)
	}

	// Clear the cookie with the same attributes used when it was set.
	h.clearRefreshCookie(c)
	c.Cookie(&fiber.Cookie{
		Name: "kiq_moderation_video", Value: "", HTTPOnly: true,
		Secure: !h.cfg.IsDevelopment(), SameSite: "Strict",
		Path: "/api/v1/admin/moderation/videos/", Expires: time.Unix(0, 0), MaxAge: -1,
	})

	return c.JSON(fiber.Map{"message": "logged out"})
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func (h *Handler) setRefreshCookie(c *fiber.Ctx, token string) {
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    token,
		HTTPOnly: true,
		Secure:   !h.cfg.IsDevelopment(), // HTTPS only in production
		SameSite: "Strict",
		MaxAge:   int(h.cfg.JWTRefreshTTL.Seconds()),
		Path:     "/api/v1/auth",
	})
}

func (h *Handler) clearRefreshCookie(c *fiber.Ctx) {
	c.Cookie(&fiber.Cookie{
		Name:     "refresh_token",
		Value:    "",
		HTTPOnly: true,
		Secure:   !h.cfg.IsDevelopment(),
		SameSite: "Strict",
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
		Path:     "/api/v1/auth",
	})
}

func errResponse(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": message})
}

// validateEmail performs basic email format validation.
func validateEmail(email string) error {
	email = strings.TrimSpace(email)
	if email == "" {
		return errors.New("email is required")
	}
	if !strings.Contains(email, "@") || !strings.Contains(email, ".") {
		return errors.New("invalid email format")
	}
	return nil
}

// validatePassword enforces minimum password requirements.
func validatePassword(password string) error {
	if len(password) < 8 {
		return errors.New("Пароль должен быть не короче 8 символов")
	}
	var hasUpper, hasLower, hasDigit bool
	for _, r := range password {
		switch {
		case unicode.IsUpper(r):
			hasUpper = true
		case unicode.IsLower(r):
			hasLower = true
		case unicode.IsDigit(r):
			hasDigit = true
		}
	}
	if !hasUpper || !hasLower || !hasDigit {
		return errors.New("Пароль должен содержать заглавную и строчную буквы, а также цифру")
	}
	return nil
}

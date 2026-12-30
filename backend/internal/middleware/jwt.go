package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/auth"
)

const (
	userIDKey   = "userID"
	userRoleKey = "userRole"
)

// JWTProtected returns a Fiber middleware that validates the Bearer access token.
// On success it stores the user ID in fiber.Ctx.Locals under "userID".
func JWTProtected(svc *auth.Service) fiber.Handler {
	return func(c *fiber.Ctx) error {
		header := c.Get("Authorization")
		if header == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "authorization header required",
			})
		}

		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "authorization header format must be: Bearer <token>",
			})
		}

		claims, err := svc.ParseAccessToken(parts[1])
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid or expired access token",
			})
		}

		user, err := svc.GetUser(claims.UserID)
		if err != nil {
			return fiber.ErrUnauthorized
		}
		if user.IsBanned {
			return fiber.NewError(403, "account is suspended")
		}
		c.Locals(userIDKey, user.ID)
		c.Locals(userRoleKey, user.Role)
		return c.Next()
	}
}

// JWTOptional returns a Fiber middleware that parses Bearer token if present,
// but does not reject requests when no token or an invalid token is provided.
func JWTOptional(svc *auth.Service) fiber.Handler {
	return func(c *fiber.Ctx) error {
		header := c.Get("Authorization")
		if header == "" {
			return c.Next()
		}

		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return c.Next()
		}

		claims, err := svc.ParseAccessToken(parts[1])
		if err == nil && claims != nil {
			user, err := svc.GetUser(claims.UserID)
			if err == nil && !user.IsBanned {
				c.Locals(userIDKey, user.ID)
				c.Locals(userRoleKey, user.Role)
			}
		}

		return c.Next()
	}
}

// AdminRequired ensures that the request is authenticated by a valid admin.
// It verifies the JWT and queries the database to confirm that the account
// currently has role='admin' and is not banned.
func AdminRequired(svc *auth.Service, authRepo *auth.Repository) fiber.Handler {
	return func(c *fiber.Ctx) error {
		header := c.Get("Authorization")
		if header == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "authorization header required",
			})
		}

		parts := strings.SplitN(header, " ", 2)
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "authorization header format must be: Bearer <token>",
			})
		}

		claims, err := svc.ParseAccessToken(parts[1])
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "invalid or expired access token",
			})
		}

		user, err := authRepo.GetUserByID(claims.UserID)
		if err != nil || user == nil || user.Role != "admin" || user.IsBanned {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "access forbidden: administrator privileges required",
			})
		}

		c.Locals(userIDKey, claims.UserID)
		c.Locals(userRoleKey, user.Role)
		return c.Next()
	}
}

// UserIDFromCtx extracts the authenticated user ID from a Fiber context.
// Returns 0 if the middleware was not applied.
func UserIDFromCtx(c *fiber.Ctx) uint64 {
	if v, ok := c.Locals(userIDKey).(uint64); ok {
		return v
	}
	return 0
}

// UserRoleFromCtx extracts the user role from a Fiber context.
func UserRoleFromCtx(c *fiber.Ctx) string {
	if v, ok := c.Locals(userRoleKey).(string); ok {
		return v
	}
	return ""
}

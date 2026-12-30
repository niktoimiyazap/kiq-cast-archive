package admin

import (
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/config"
)

func TestModerationVideoSessionRequiresAdmin(t *testing.T) {
	app := fiber.New()
	h := NewHandler(nil, &config.Config{AppEnv: "development", JWTAccessTTL: time.Minute})
	h.RegisterRoutes(app.Group("/api/v1"), func(c *fiber.Ctx) error {
		if c.Get("Authorization") != "Bearer test-admin" {
			return fiber.ErrUnauthorized
		}
		return c.Next()
	})

	req := httptest.NewRequest("POST", "/api/v1/admin/moderation/video-session", nil)
	req.Header.Set("Authorization", "Bearer test-admin")
	resp, err := app.Test(req)
	if err != nil || resp.StatusCode != fiber.StatusNoContent {
		t.Fatalf("session request: status=%v error=%v", resp, err)
	}
	cookies := resp.Cookies()
	if len(cookies) != 1 || !cookies[0].HttpOnly || cookies[0].Path != "/api/v1/admin/moderation/videos/" {
		t.Fatalf("unexpected cookie: %+v", cookies)
	}

	for _, tc := range []struct {
		name   string
		cookie bool
		status int
	}{
		{"without cookie", false, fiber.StatusUnauthorized},
		{"with cookie", true, fiber.StatusBadRequest},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest("GET", "/api/v1/admin/moderation/videos/invalid/file", nil)
			if tc.cookie {
				req.AddCookie(cookies[0])
			}
			resp, err := app.Test(req)
			if err != nil || resp.StatusCode != tc.status {
				t.Fatalf("status=%v error=%v", resp, err)
			}
		})
	}
}

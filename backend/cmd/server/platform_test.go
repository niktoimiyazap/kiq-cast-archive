package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/go-sql-driver/mysql"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jmoiron/sqlx"
	"github.com/kiq_cast/backend/internal/auth"
	"github.com/kiq_cast/backend/internal/config"
	"github.com/kiq_cast/backend/internal/migrate"
	"golang.org/x/crypto/bcrypt"
)

// TEST_MYSQL_DSN must point to a disposable local server. Every run creates and
// drops its OWN uniquely named database; existing application data is untouched.
func TestPlatformLifecycle(t *testing.T) {
	dsn := os.Getenv("TEST_MYSQL_DSN")
	if dsn == "" {
		t.Skip("set TEST_MYSQL_DSN to run MySQL integration tests")
	}
	connection, err := mysql.ParseDSN(dsn)
	if err != nil {
		t.Fatal(err)
	}
	connection.DBName = ""
	connection.ParseTime = true
	root, err := sqlx.Connect("mysql", connection.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	name := fmt.Sprintf("kiq_test_%d", time.Now().UnixNano())
	if _, err = root.Exec("CREATE DATABASE `" + name + "` CHARACTER SET utf8mb4"); err != nil {
		t.Fatal(err)
	}
	defer root.Exec("DROP DATABASE `" + name + "`")
	connection.DBName = name
	db, err := sqlx.Connect("mysql", connection.FormatDSN())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = migrate.Run(db, "../../migrations"); err != nil {
		t.Fatal(err)
	}
	// Re-running migrations must preserve settings and existing tables.
	if err = migrate.Run(db, "../../migrations"); err != nil {
		t.Fatal(err)
	}
	cfg := &config.Config{AppEnv: "development", JWTAccessSecret: strings.Repeat("a", 32), JWTRefreshSecret: strings.Repeat("b", 32), JWTAccessTTL: 15 * time.Minute, JWTRefreshTTL: 24 * time.Hour, CORSAllowedOrigins: "http://localhost:5173"}
	hash, _ := bcrypt.GenerateFromPassword([]byte("Integration123!"), bcrypt.MinCost)
	for _, role := range []string{"admin", "user", "user"} {
		_, err = db.Exec(`INSERT INTO users (email, username, display_name, password_hash, role, is_verified) VALUES (?, ?, ?, ?, ?, 1)`, fmt.Sprintf("%s%d@test.invalid", role, time.Now().UnixNano()), fmt.Sprintf("u%d", time.Now().UnixNano()), role, string(hash), role)
		if err != nil {
			t.Fatal(err)
		}
	}
	token := func(id uint64) string {
		value, err := jwt.NewWithClaims(jwt.SigningMethodHS256, auth.Claims{UserID: id, RegisteredClaims: jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour))}}).SignedString([]byte(cfg.JWTAccessSecret))
		if err != nil {
			t.Fatal(err)
		}
		return value
	}
	adminToken, authorToken, otherToken := token(1), token(2), token(3)
	uploadDir := t.TempDir()
	app := newApp(cfg, db, uploadDir)
	defer app.Shutdown()
	request := func(method, path, bearer string, body any, want int) []byte {
		t.Helper()
		var reader io.Reader
		if body != nil {
			raw, _ := json.Marshal(body)
			reader = bytes.NewReader(raw)
		}
		req := httptest.NewRequest(method, path, reader)
		req.Header.Set("Content-Type", "application/json")
		if bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		response, err := app.Test(req, 10000)
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		raw, _ := io.ReadAll(response.Body)
		if response.StatusCode != want {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, response.StatusCode, want, raw)
		}
		return raw
	}
	t.Run("authorization", func(t *testing.T) {
		request("GET", "/api/v1/admin/stats", "", nil, 401)
		request("PATCH", "/api/v1/admin/settings", authorToken, fiber.Map{"uploads_enabled": false}, 403)
		request("GET", "/api/v1/admin/users", adminToken, nil, 200)
		request("GET", "/api/v1/admin/videos", adminToken, nil, 200)
		request("PATCH", "/api/v1/admin/settings", adminToken, fiber.Map{}, 400)
	})
	t.Run("feature switches", func(t *testing.T) {
		request("PATCH", "/api/v1/admin/settings", adminToken, fiber.Map{"uploads_enabled": false, "registration_enabled": false}, 200)
		request("POST", "/api/v1/uploads/video", authorToken, nil, 403)
		request("POST", "/api/v1/videos", authorToken, fiber.Map{"title": "bypass", "video_url": "https://example.com/file.mp4"}, 403)
		request("POST", "/api/v1/auth/register", "", fiber.Map{}, 403)
		restarted := newApp(cfg, db, uploadDir)
		response, err := restarted.Test(httptest.NewRequest("GET", "/api/v1/platform/settings", nil))
		if err != nil {
			t.Fatal(err)
		}
		var settings map[string]any
		json.NewDecoder(response.Body).Decode(&settings)
		response.Body.Close()
		restarted.Shutdown()
		if settings["uploads_enabled"] != false {
			t.Fatal("switch did not survive app restart")
		}
		request("PATCH", "/api/v1/admin/settings", adminToken, fiber.Map{"uploads_enabled": true, "registration_enabled": true}, 200)
	})
	var fileURL string
	t.Run("upload and ownership", func(t *testing.T) {
		body := &bytes.Buffer{}
		writer := multipart.NewWriter(body)
		part, _ := writer.CreateFormFile("file", "sample.mp4")
		// A minimal MP4 header sufficient for MIME validation.
		part.Write([]byte{0, 0, 0, 24, 'f', 't', 'y', 'p', 'm', 'p', '4', '2', 0, 0, 0, 0, 'm', 'p', '4', '2', 'i', 's', 'o', 'm'})
		writer.Close()
		req := httptest.NewRequest("POST", "/api/v1/uploads/video", body)
		req.Header.Set("Content-Type", writer.FormDataContentType())
		req.Header.Set("Authorization", "Bearer "+authorToken)
		response, err := app.Test(req, 10000)
		if err != nil {
			t.Fatal(err)
		}
		raw, _ := io.ReadAll(response.Body)
		response.Body.Close()
		if response.StatusCode != 201 {
			t.Fatalf("upload failed: %s", raw)
		}
		var upload struct {
			URL string `json:"url"`
		}
		json.Unmarshal(raw, &upload)
		fileURL = upload.URL
		request("GET", fileURL, "", nil, 404)
		request("POST", "/api/v1/videos", otherToken, fiber.Map{"title": "stolen", "video_url": fileURL}, 400)
		request("POST", "/api/v1/videos", authorToken, fiber.Map{"title": "Test video", "video_url": fileURL}, 201)
		request("POST", "/api/v1/videos", authorToken, fiber.Map{"title": "duplicate", "video_url": fileURL}, 400)
		request("GET", fileURL, "", nil, 200)
		request("GET", "/api/v1/videos?search=Test", "", nil, 200)
	})
	if fileURL == "" {
		t.Fatal("upload prerequisite failed")
	}
	t.Run("comments", func(t *testing.T) {
		request("POST", "/api/v1/videos/1/comments", "", fiber.Map{"body": "hello"}, 401)
		request("POST", "/api/v1/videos/1/comments", authorToken, fiber.Map{"body": " "}, 400)
		request("POST", "/api/v1/videos/1/comments", authorToken, fiber.Map{"body": "Persistent comment"}, 201)
		raw := request("GET", "/api/v1/videos/1/comments", "", nil, 200)
		if !bytes.Contains(raw, []byte("Persistent comment")) {
			t.Fatal("comment not persisted")
		}
		request("DELETE", "/api/v1/comments/1", otherToken, nil, 404)
		request("DELETE", "/api/v1/comments/1", adminToken, nil, 204)
	})
	t.Run("moderation and direct media", func(t *testing.T) {
		request("PATCH", "/api/v1/admin/videos/1/moderation", adminToken, fiber.Map{"is_blocked": true}, 400)
		request("PATCH", "/api/v1/admin/videos/99999/moderation", adminToken, fiber.Map{"is_blocked": true, "reason": "test"}, 404)
		request("POST", "/api/v1/playlists", authorToken, fiber.Map{"title": "Test playlist"}, 201)
		request("POST", "/api/v1/playlists/1/videos", authorToken, fiber.Map{"video_id": 1}, 200)
		request("PATCH", "/api/v1/admin/videos/1/moderation", adminToken, fiber.Map{"is_blocked": true, "reason": "Test moderation"}, 200)
		request("GET", "/api/v1/videos/1", "", nil, 404)
		request("GET", fileURL, "", nil, 404)
		for _, route := range []string{"/api/v1/videos", "/api/v1/recommendations", "/api/v1/users/2/videos", "/api/v1/videos/1/related"} {
			if string(request("GET", route, "", nil, 200)) != "[]" {
				t.Fatalf("blocked content leaked from %s", route)
			}
		}
		raw := request("GET", "/api/v1/playlists/1", "", nil, 200)
		if bytes.Contains(raw, []byte("Test video")) {
			t.Fatal("blocked video leaked from playlist")
		}
		request("PATCH", "/api/v1/admin/videos/1/moderation", adminToken, fiber.Map{"is_blocked": false}, 200)
		request("GET", "/api/v1/videos/1", "", nil, 200)
		req := httptest.NewRequest("GET", fileURL, nil)
		req.Header.Set("Range", "bytes=0-7")
		resp, err := app.Test(req)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusPartialContent {
			t.Fatalf("range streaming status %d", resp.StatusCode)
		}
	})
	t.Run("ban invalidates existing access", func(t *testing.T) {
		request("POST", "/api/v1/admin/users/2/ban", adminToken, nil, 200)
		request("GET", "/api/v1/users/me", authorToken, nil, 403)
		request("POST", "/api/v1/uploads/video", authorToken, nil, 403)
		request("GET", fileURL, "", nil, 404)
		request("POST", "/api/v1/admin/users/1/ban", adminToken, nil, 400)
		request("POST", "/api/v1/admin/users/2/unban", adminToken, nil, 200)
		request("GET", fileURL, "", nil, 200)
	})
	t.Run("audit", func(t *testing.T) {
		raw := request("GET", "/api/v1/admin/audit", adminToken, nil, 200)
		for _, action := range []string{"video.block", "video.unblock", "settings.update"} {
			if !bytes.Contains(raw, []byte(action)) {
				t.Fatalf("missing audit entry %s", action)
			}
		}
	})
	t.Run("admin session cookies and rotation", func(t *testing.T) {
		var email string
		if err := db.Get(&email, `SELECT email FROM users WHERE id=1`); err != nil {
			t.Fatal(err)
		}
		payload, _ := json.Marshal(fiber.Map{"email": email, "password": "Integration123!"})
		req := httptest.NewRequest("POST", "/api/v1/admin/login", bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		resp, err := app.Test(req, 10000)
		if err != nil {
			t.Fatal(err)
		}
		raw, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		if resp.StatusCode != 200 {
			t.Fatalf("login: %s", raw)
		}
		if bytes.Contains(raw, []byte(`"refresh_token"`)) {
			t.Fatal("refresh token leaked into JSON")
		}
		cookies := resp.Cookies()
		if len(cookies) != 1 || !cookies[0].HttpOnly || cookies[0].Path != "/api/v1/auth" {
			t.Fatal("missing protected refresh cookie")
		}
		for i, want := range []int{200, 401} {
			req = httptest.NewRequest("POST", "/api/v1/auth/refresh", strings.NewReader("{}"))
			req.Header.Set("Content-Type", "application/json")
			req.AddCookie(cookies[0])
			resp, err = app.Test(req, 10000)
			if err != nil {
				t.Fatal(err)
			}
			resp.Body.Close()
			if resp.StatusCode != want {
				t.Fatalf("refresh attempt %d: got %d want %d", i, resp.StatusCode, want)
			}
		}
	})
}

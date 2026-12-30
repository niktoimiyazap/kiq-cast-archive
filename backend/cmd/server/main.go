package main

import (
	"errors"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	helmet "github.com/gofiber/helmet/v2"
	"github.com/jmoiron/sqlx"
	"github.com/kiq_cast/backend/internal/admin"
	"github.com/kiq_cast/backend/internal/auth"
	"github.com/kiq_cast/backend/internal/config"
	"github.com/kiq_cast/backend/internal/db"
	"github.com/kiq_cast/backend/internal/follows"
	"github.com/kiq_cast/backend/internal/likes"
	"github.com/kiq_cast/backend/internal/mailer"
	"github.com/kiq_cast/backend/internal/middleware"
	"github.com/kiq_cast/backend/internal/migrate"
	"github.com/kiq_cast/backend/internal/platform"
	"github.com/kiq_cast/backend/internal/policy"
	"github.com/kiq_cast/backend/internal/playlists"
	"github.com/kiq_cast/backend/internal/recommendations"
	"github.com/kiq_cast/backend/internal/trust"
	"github.com/kiq_cast/backend/internal/uploads"
	"github.com/kiq_cast/backend/internal/users"
	"github.com/kiq_cast/backend/internal/videos"
)

func main() {
	// -------------------------------------------------------------------------
	// Config
	// -------------------------------------------------------------------------
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	log.Printf("starting KiqCast backend [env=%s port=%s]", cfg.AppEnv, cfg.ServerPort)

	// -------------------------------------------------------------------------
	// Database
	// -------------------------------------------------------------------------
	database, err := db.Connect(cfg.DBDSN)
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer database.Close()
	log.Printf("database: connected to %s/%s", cfg.DBHost, cfg.DBName)

	// -------------------------------------------------------------------------
	// Migrations
	// -------------------------------------------------------------------------
	migrationsDir := getEnvOrDefault("MIGRATIONS_DIR", "./migrations")
	if err = migrate.Run(database, migrationsDir); err != nil {
		log.Fatalf("migrations: %v", err)
	}

	expiryStop := make(chan struct{})
	go trust.RunExpiryMaintenance(database, expiryStop, func(err error) { log.Printf("trust maintenance: %v", err) })
	defer close(expiryStop)

	app := newApp(cfg, database, getEnvOrDefault("UPLOADS_DIR", "./uploads"))

	// -------------------------------------------------------------------------
	// Start server with graceful shutdown
	// -------------------------------------------------------------------------
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)

	go func() {
		addr := fmt.Sprintf(":%s", cfg.ServerPort)
		if err := app.Listen(addr); err != nil {
			log.Fatalf("server: listen: %v", err)
		}
	}()

	log.Printf("server listening on :%s", cfg.ServerPort)
	<-quit
	log.Println("shutting down gracefully...")

	if err := app.Shutdown(); err != nil {
		log.Printf("server: shutdown: %v", err)
	}
	log.Println("bye")
}

// globalErrorHandler converts unhandled errors to a consistent JSON response.
func globalErrorHandler(c *fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	message := "internal server error"
	var e *fiber.Error
	if ok := errors.As(err, &e); ok {
		code = e.Code
		message = e.Message
	}
	if code >= fiber.StatusInternalServerError {
		log.Printf("request error: %v", err)
		message = "internal server error"
	}
	return c.Status(code).JSON(fiber.Map{"error": message})
}

// getEnvOrDefault returns the value of the environment variable key,
// or fallback if the variable is not set or empty.
func getEnvOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func newApp(cfg *config.Config, database *sqlx.DB, uploadDir string) *fiber.App {
	// -------------------------------------------------------------------------
	// Dependencies
	// -------------------------------------------------------------------------
	m := mailer.New(cfg)

	repo := auth.NewRepository(database)
	svc := auth.NewService(repo, m, cfg)
	handler := auth.NewHandler(svc, cfg)

	likesRepo := likes.NewRepository(database)
	likesSvc := likes.NewService(likesRepo)
	likesHandler := likes.NewHandler(likesSvc)

	usersRepo := users.NewRepository(database)
	usersSvc := users.NewService(usersRepo)
	usersHandler := users.NewHandler(usersSvc)

	followsRepo := follows.NewRepository(database)
	followsSvc := follows.NewService(followsRepo)
	followsHandler := follows.NewHandler(followsSvc)

	uploadsHandler, err := uploads.NewHandler(uploadDir, database)
	if err != nil {
		log.Fatalf("uploads handler: %v", err)
	}

	videosRepo := videos.NewRepository(database)
	videosSvc := videos.NewService(videosRepo)
	videosHandler := videos.NewHandler(videosSvc)

	playlistsRepo := playlists.NewRepository(database)
	playlistsSvc := playlists.NewService(playlistsRepo)
	playlistsHandler := playlists.NewHandler(playlistsSvc)

	recoRepo := recommendations.NewRepository(database)
	recoSvc := recommendations.NewService(recoRepo)
	recoHandler := recommendations.NewHandler(recoSvc)

	adminRepo := admin.NewRepository(database)
	adminSvc := admin.NewService(adminRepo, svc, uploadDir)
	adminHandler := admin.NewHandler(adminSvc, cfg)

	trustRepo := trust.NewRepository(database)
	trustSvc := trust.NewService(trustRepo)
	trustHandler := trust.NewHandler(trustSvc)
	policyHandler := policy.NewHandler(database)

	platformHandler := platform.NewHandler(database)

	// -------------------------------------------------------------------------
	// Fiber app
	// -------------------------------------------------------------------------
	app := fiber.New(fiber.Config{
		AppName:      "KiqCast API",
		BodyLimit:    uploads.MaxVideoSize + 1024*1024,
		ReadTimeout:  10 * time.Minute,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
		ErrorHandler: globalErrorHandler,
	})

	// Global middleware
	app.Use(recover.New())
	app.Use(logger.New(logger.Config{
		Format: "[${time}] ${status} ${method} ${path} (${latency})\n",
	}))
	app.Use(helmet.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins:     cfg.CORSAllowedOrigins,
		AllowMethods:     "GET,POST,PUT,PATCH,DELETE,OPTIONS",
		AllowHeaders:     "Origin,Content-Type,Authorization",
		AllowCredentials: true,
	}))
	app.Get("/uploads/videos/hls/*", platformHandler.ServeHLS(uploadDir+"/videos"))
	app.Get("/uploads/videos/*", platformHandler.ServeVideo(uploadDir+"/videos"))
	app.Static("/uploads/images", uploadDir+"/images")
	app.Static("/uploads/avatars", uploadDir+"/avatars")

	// -------------------------------------------------------------------------
	// Routes
	// -------------------------------------------------------------------------
	api := app.Group("/api/v1")

	jwtMW := middleware.JWTProtected(svc)
	jwtOptMW := middleware.JWTOptional(svc)

	// Slow down credential and OTP brute-force attempts at the HTTP boundary.
	authLimiter := limiter.New(limiter.Config{Max: 8, Expiration: time.Minute})
	api.Use("/auth/register", authLimiter)
	api.Use("/auth/verify-email", authLimiter)
	api.Use("/auth/login", authLimiter)
	api.Use("/auth/verify-otp", authLimiter)
	api.Use("/auth/password-reset/request", authLimiter)
	api.Use("/auth/password-reset/confirm", authLimiter)
	api.Post("/auth/register", platformHandler.Require("registration"))
	api.Post("/uploads/video", jwtMW, platformHandler.Require("uploads"))
	api.Post("/videos", jwtMW, platformHandler.Require("uploads"))

	// Auth routes (public)
	handler.RegisterRoutes(api)

	// Likes routes (GET is public with optional jwt, POST/DELETE/GET-list require auth)
	api.Use("/likes", jwtOptMW)
	api.Use("/dislikes", jwtOptMW)
	likesHandler.RegisterRoutes(api, jwtMW)

	// Users routes (/users/me [GET, PATCH], /users/me/password [PUT], /users/:id [GET], /users/by-username/:username [GET])
	usersHandler.RegisterRoutes(api, jwtMW)

	// Follows routes (/users/:id/follow [POST, DELETE], /users/:id/follow-status [GET], /users/:id/followers [GET], /users/:id/following [GET])
	api.Use("/users", jwtOptMW)
	followsHandler.RegisterRoutes(api, jwtMW)

	// Uploads routes (/uploads/image, /uploads/video)
	uploadsHandler.RegisterRoutes(api, jwtMW)

	// Videos routes (/videos, /videos/:id, /users/:id/videos, /users/by-username/:username/videos)
	// Optional auth lets owners open their own private videos while public/unlisted remain link-accessible.
	api.Use("/videos", jwtOptMW)
	api.Get("/videos/:id/file", jwtMW, platformHandler.ServeOwnedVideo(uploadDir+"/videos"))
	videosHandler.RegisterRoutes(api, jwtMW)

	// Playlists routes (/playlists, /playlists/:id, /users/:id/playlists)
	playlistsHandler.RegisterRoutes(api, jwtMW, jwtOptMW)

	// Recommendations routes (/recommendations, /videos/:id/related)
	recoHandler.RegisterRoutes(api, jwtOptMW)

	// Admin routes (/admin/login, /admin/stats, /admin/users, /admin/videos, etc.)
	adminMW := middleware.AdminRequired(svc, repo)
	adminHandler.RegisterRoutes(api, adminMW)
	trustHandler.RegisterRoutes(api, jwtMW, adminMW)
	policyHandler.RegisterRoutes(api, jwtMW, adminMW)
	platformHandler.RegisterRoutes(api, adminMW)

	// Protected: GET /api/v1/auth/me (backward compatibility)
	api.Get("/auth/me", jwtMW, func(c *fiber.Ctx) error {
		userID := middleware.UserIDFromCtx(c)
		user, err := svc.GetUser(userID)
		if err != nil {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "user not found"})
		}
		return c.JSON(auth.MeResponse{
			ID:                  user.ID,
			Email:               user.Email,
			Username:            user.Username,
			DisplayName:         user.DisplayName,
			Bio:                 user.Bio,
			AvatarURL:           user.AvatarURL,
			IsVerified:          user.IsVerified,
			Role:                user.Role,
			IsBanned:            user.IsBanned,
			AuthorStatus:        user.AuthorStatus,
			AuthorSetupComplete: user.AuthorSetupComplete,
			IsTrusted:           user.AuthorStatus == "trusted",
		})
	})

	// Health check
	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok"})
	})

	return app
}

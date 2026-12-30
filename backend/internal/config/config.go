package config

import (
	"fmt"
	"os"
	"strconv"
	"time"

	"github.com/joho/godotenv"
)

// Config holds all application configuration loaded from environment variables.
type Config struct {
	ServerPort         string
	AppEnv             string
	CORSAllowedOrigins string

	// Database
	DBHost     string
	DBPort     string
	DBUser     string
	DBPassword string
	DBName     string
	DBDSN      string

	// JWT
	JWTAccessSecret  string
	JWTRefreshSecret string
	JWTAccessTTL     time.Duration
	JWTRefreshTTL    time.Duration

	// OTP
	OTPTTLMinutes  int
	OTPMaxAttempts int
	ExposeOTPCode bool

	// SMTP (used in production)
	SMTPHost     string
	SMTPPort     int
	SMTPFrom     string
	SMTPUser     string
	SMTPPassword string
}

// Load reads configuration from .env (if present) and environment variables.
func Load() (*Config, error) {
	// .env is optional — in production env vars are set directly
	_ = godotenv.Load()

	cfg := &Config{}

	cfg.ServerPort = getEnv("SERVER_PORT", "8080")
	cfg.AppEnv = getEnv("APP_ENV", "development")
	cfg.ExposeOTPCode = getEnv("TEMP_AUTH_CODE_ENABLED", "false") == "true"
	cfg.CORSAllowedOrigins = getEnv("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")

	// Database
	cfg.DBHost = getEnv("DB_HOST", "127.0.0.1")
	cfg.DBPort = getEnv("DB_PORT", "3306")
	cfg.DBUser = getEnv("DB_USER", "root")
	cfg.DBPassword = getEnv("DB_PASSWORD", "")
	cfg.DBName = getEnv("DB_NAME", "kiq_cast")
	cfg.DBDSN = fmt.Sprintf(
		"%s:%s@tcp(%s:%s)/%s?parseTime=true&charset=utf8mb4&collation=utf8mb4_unicode_ci&loc=UTC&time_zone=%%27%%2B00%%3A00%%27",
		cfg.DBUser, cfg.DBPassword, cfg.DBHost, cfg.DBPort, cfg.DBName,
	)

	// JWT
	accessSecret, err := requireEnv("JWT_ACCESS_SECRET")
	if err != nil {
		return nil, err
	}
	cfg.JWTAccessSecret = accessSecret
	refreshSecret, err := requireEnv("JWT_REFRESH_SECRET")
	if err != nil {
		return nil, err
	}
	cfg.JWTRefreshSecret = refreshSecret
	if cfg.AppEnv == "production" && (len(cfg.JWTAccessSecret) < 32 || len(cfg.JWTRefreshSecret) < 32) {
		return nil, fmt.Errorf("JWT secrets must be at least 32 characters in production")
	}

	accessTTL, err := strconv.Atoi(getEnv("JWT_ACCESS_TTL_MINUTES", "15"))
	if err != nil {
		return nil, fmt.Errorf("invalid JWT_ACCESS_TTL_MINUTES: %w", err)
	}
	cfg.JWTAccessTTL = time.Duration(accessTTL) * time.Minute

	refreshTTL, err := strconv.Atoi(getEnv("JWT_REFRESH_TTL_DAYS", "7"))
	if err != nil {
		return nil, fmt.Errorf("invalid JWT_REFRESH_TTL_DAYS: %w", err)
	}
	cfg.JWTRefreshTTL = time.Duration(refreshTTL) * 24 * time.Hour

	// OTP
	cfg.OTPTTLMinutes, err = strconv.Atoi(getEnv("OTP_TTL_MINUTES", "10"))
	if err != nil {
		return nil, fmt.Errorf("invalid OTP_TTL_MINUTES: %w", err)
	}
	cfg.OTPMaxAttempts, err = strconv.Atoi(getEnv("OTP_MAX_ATTEMPTS", "3"))
	if err != nil {
		return nil, fmt.Errorf("invalid OTP_MAX_ATTEMPTS: %w", err)
	}

	// SMTP
	cfg.SMTPHost = getEnv("SMTP_HOST", "localhost")
	cfg.SMTPPort, err = strconv.Atoi(getEnv("SMTP_PORT", "25"))
	if err != nil {
		return nil, fmt.Errorf("invalid SMTP_PORT: %w", err)
	}
	cfg.SMTPFrom = getEnv("SMTP_FROM", "noreply@kiqcast.com")
	cfg.SMTPUser = getEnv("SMTP_USER", "")
	cfg.SMTPPassword = getEnv("SMTP_PASSWORD", "")

	return cfg, nil
}

// IsDevelopment returns true when APP_ENV is "development".
func (c *Config) IsDevelopment() bool {
	return c.AppEnv == "development"
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func requireEnv(key string) (string, error) {
	v := os.Getenv(key)
	if v == "" {
		return "", fmt.Errorf("required environment variable %q is not set", key)
	}
	return v, nil
}

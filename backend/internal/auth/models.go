package auth

import "time"

// OTPPurpose defines what an OTP code is used for.
type OTPPurpose string

const (
	PurposeVerifyEmail   OTPPurpose = "verify_email"
	PurposeLogin         OTPPurpose = "login"
	PurposePasswordReset OTPPurpose = "password_reset"
)

// User represents a row in the users table.
type User struct {
	ID                  uint64     `db:"id"`
	Email               string     `db:"email"`
	PasswordHash        string     `db:"password_hash"`
	Username            *string    `db:"username"`
	DisplayName         string     `db:"display_name"`
	Bio                 *string    `db:"bio"`
	AvatarURL           string     `db:"avatar_url"`
	BannerURL           string     `db:"banner_url"`
	YouTubeURL          string     `db:"youtube_url"`
	TelegramURL         string     `db:"telegram_url"`
	SocialLinksJSON     *string    `db:"social_links"`
	IsVerified          bool       `db:"is_verified"`
	Role                string     `db:"role"`
	IsBanned            bool       `db:"is_banned"`
	AuthorStatus        string     `db:"author_status"`
	AuthorSetupComplete bool       `db:"author_setup_complete"`
	TrustedAt           *time.Time `db:"trusted_at"`
	CreatedAt           time.Time  `db:"created_at"`
	UpdatedAt           time.Time  `db:"updated_at"`
}

// OTPCode represents a row in the otp_codes table.
type OTPCode struct {
	ID        uint64     `db:"id"`
	UserID    uint64     `db:"user_id"`
	Code      string     `db:"code"`
	Purpose   OTPPurpose `db:"purpose"`
	ExpiresAt time.Time  `db:"expires_at"`
	Used      bool       `db:"used"`
	CreatedAt time.Time  `db:"created_at"`
}

// RefreshToken represents a row in the refresh_tokens table.
type RefreshToken struct {
	ID        uint64    `db:"id"`
	UserID    uint64    `db:"user_id"`
	TokenHash string    `db:"token_hash"`
	ExpiresAt time.Time `db:"expires_at"`
	Revoked   bool      `db:"revoked"`
	CreatedAt time.Time `db:"created_at"`
}

// ---------------------------------------------------------------------------
// Request / Response DTOs
// ---------------------------------------------------------------------------

// RegisterRequest is the body for POST /auth/register.
type RegisterRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// VerifyEmailRequest is the body for POST /auth/verify-email.
type VerifyEmailRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

// ResendVerificationRequest is the body for POST /auth/resend-verification.
type ResendVerificationRequest struct {
	Email string `json:"email"`
}

// LoginRequest is the body for POST /auth/login.
type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// VerifyOTPRequest is the body for POST /auth/verify-otp.
type VerifyOTPRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

type PasswordResetRequest struct {
	Email string `json:"email"`
}

type PasswordResetConfirmRequest struct {
	Email    string `json:"email"`
	Code     string `json:"code"`
	Password string `json:"password"`
}

// RefreshRequest is the body for POST /auth/refresh.
// The refresh token can alternatively be sent via HttpOnly cookie.
type RefreshRequest struct {
	RefreshToken string `json:"refresh_token"`
}

// TokenPair is returned after successful login / token refresh.
type TokenPair struct {
	AccessToken  string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
	ExpiresIn    int    `json:"expires_in"` // access token TTL in seconds
}

// MeResponse is returned by GET /auth/me.
type MeResponse struct {
	ID                  uint64  `json:"id"`
	Email               string  `json:"email"`
	Username            *string `json:"username"`
	DisplayName         string  `json:"display_name"`
	Bio                 *string `json:"bio"`
	AvatarURL           string  `json:"avatar_url"`
	IsVerified          bool    `json:"is_verified"`
	Role                string  `json:"role"`
	IsBanned            bool    `json:"is_banned"`
	AuthorStatus        string  `json:"author_status"`
	AuthorSetupComplete bool    `json:"author_setup_complete"`
	IsTrusted           bool    `json:"is_trusted"`
}

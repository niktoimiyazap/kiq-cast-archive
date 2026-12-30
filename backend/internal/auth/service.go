package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/kiq_cast/backend/internal/config"
	"github.com/kiq_cast/backend/internal/mailer"
	"golang.org/x/crypto/bcrypt"
)

// Sentinel errors returned by the service layer.
var (
	ErrUserNotFound        = errors.New("user not found")
	ErrUserAlreadyExists   = errors.New("email already registered")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrEmailNotVerified    = errors.New("email address is not verified")
	ErrInvalidOTP          = errors.New("invalid or expired code")
	ErrOTPRateLimitReached = errors.New("too many codes requested, please wait")
	ErrInvalidToken        = errors.New("invalid or expired token")
	ErrUserBanned          = errors.New("account is suspended")
)

// Service contains the business logic for authentication.
type Service struct {
	repo   *Repository
	mailer mailer.Mailer
	cfg    *config.Config
}

// NewService creates a new Service.
func NewService(repo *Repository, m mailer.Mailer, cfg *config.Config) *Service {
	return &Service{repo: repo, mailer: m, cfg: cfg}
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

// Register creates a new unverified user and sends an OTP to their email.
func (s *Service) Register(email, password string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	existing, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return "", fmt.Errorf("service: register: %w", err)
	}
	if existing != nil {
		return "", ErrUserAlreadyExists
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return "", fmt.Errorf("service: bcrypt: %w", err)
	}

	user, err := s.repo.CreateUser(email, string(hash))
	if err != nil {
		return "", fmt.Errorf("service: create user: %w", err)
	}

	return s.issueAndSendOTP(user, PurposeVerifyEmail)
}

// VerifyEmail validates the OTP code, marks the user as verified, and signs them in.
func (s *Service) VerifyEmail(email, code string) (*TokenPair, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return nil, fmt.Errorf("service: verify email: %w", err)
	}
	if user == nil {
		return nil, ErrUserNotFound
	}

	otp, err := s.repo.GetValidOTP(user.ID, code, PurposeVerifyEmail)
	if err != nil {
		return nil, fmt.Errorf("service: verify email get otp: %w", err)
	}
	if otp == nil {
		return nil, ErrInvalidOTP
	}

	if err = s.repo.MarkOTPUsed(otp.ID); err != nil {
		return nil, fmt.Errorf("service: mark otp used: %w", err)
	}
	if err = s.repo.MarkUserVerified(user.ID); err != nil {
		return nil, fmt.Errorf("service: mark verified: %w", err)
	}

	return s.generateTokenPair(user.ID, user.Role)
}

// ResendVerification sends another verification code when the account exists
// and is still unverified. Missing/already verified accounts intentionally act
// like success so callers cannot use this endpoint for account enumeration.
func (s *Service) ResendVerification(email string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return "", fmt.Errorf("service: resend verification: %w", err)
	}
	if user == nil || user.IsVerified {
		return "", nil
	}
	return s.issueAndSendOTP(user, PurposeVerifyEmail)
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

// Login validates credentials and sends a login OTP.
func (s *Service) Login(email, password string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return "", fmt.Errorf("service: login: %w", err)
	}
	if user == nil {
		return "", ErrInvalidCredentials
	}

	if err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return "", ErrInvalidCredentials
	}

	if !user.IsVerified {
		return "", ErrEmailNotVerified
	}

	if user.IsBanned {
		return "", ErrUserBanned
	}

	return s.issueAndSendOTP(user, PurposeLogin)
}

// RequestPasswordReset sends a reset OTP when the account exists.
// Missing accounts intentionally behave like success to prevent enumeration.
func (s *Service) RequestPasswordReset(email string) error {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return fmt.Errorf("service: password reset lookup: %w", err)
	}
	if user == nil {
		return nil
	}

	_, err = s.issueAndSendOTP(user, PurposePasswordReset)
	return err
}

// ResetPassword validates the reset OTP, replaces the password hash and
// revokes every existing refresh session for the account.
func (s *Service) ResetPassword(email, code, password string) error {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return fmt.Errorf("service: password reset lookup: %w", err)
	}
	if user == nil {
		return ErrInvalidOTP
	}

	otp, err := s.repo.GetValidOTP(user.ID, code, PurposePasswordReset)
	if err != nil {
		return fmt.Errorf("service: password reset get otp: %w", err)
	}
	if otp == nil {
		return ErrInvalidOTP
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), 12)
	if err != nil {
		return fmt.Errorf("service: password reset bcrypt: %w", err)
	}
	if err = s.repo.UpdatePasswordHash(user.ID, string(hash)); err != nil {
		return fmt.Errorf("service: password reset update password: %w", err)
	}
	if err = s.repo.MarkOTPUsed(otp.ID); err != nil {
		return fmt.Errorf("service: password reset mark otp used: %w", err)
	}
	if err = s.repo.RevokeAllUserRefreshTokens(user.ID); err != nil {
		return fmt.Errorf("service: password reset revoke sessions: %w", err)
	}

	return nil
}

// VerifyLoginOTP validates the login OTP and issues a JWT token pair.
func (s *Service) VerifyLoginOTP(email, code string) (*TokenPair, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return nil, fmt.Errorf("service: verify login otp: %w", err)
	}
	if user == nil {
		return nil, ErrUserNotFound
	}

	if user.IsBanned {
		return nil, ErrUserBanned
	}

	otp, err := s.repo.GetValidOTP(user.ID, code, PurposeLogin)
	if err != nil {
		return nil, fmt.Errorf("service: verify login otp get: %w", err)
	}
	if otp == nil {
		return nil, ErrInvalidOTP
	}

	if err = s.repo.MarkOTPUsed(otp.ID); err != nil {
		return nil, fmt.Errorf("service: mark otp used: %w", err)
	}

	return s.generateTokenPair(user.ID, user.Role)
}

// ---------------------------------------------------------------------------
// Token management
// ---------------------------------------------------------------------------

// Refresh validates a refresh token, revokes it, and issues a new pair.
func (s *Service) Refresh(rawRefreshToken string) (*TokenPair, error) {
	// Verify JWT signature and expiry
	claims, err := s.parseToken(rawRefreshToken, s.cfg.JWTRefreshSecret)
	if err != nil {
		return nil, ErrInvalidToken
	}

	userID := claims.UserID
	tokenHash := hashToken(rawRefreshToken)

	// Verify the token is in the DB and not revoked
	rt, err := s.repo.GetRefreshToken(tokenHash)
	if err != nil {
		return nil, fmt.Errorf("service: refresh get token: %w", err)
	}
	if rt == nil || rt.UserID != userID {
		return nil, ErrInvalidToken
	}

	user, err := s.repo.GetUserByID(userID)
	if err != nil || user == nil {
		return nil, ErrInvalidToken
	}
	if user.IsBanned {
		return nil, ErrUserBanned
	}

	// Rotate atomically so concurrent reuse of the same refresh token cannot
	// create multiple valid descendants.
	consumed, err := s.repo.ConsumeRefreshToken(tokenHash)
	if err != nil {
		return nil, fmt.Errorf("service: consume old refresh token: %w", err)
	}
	if !consumed {
		return nil, ErrInvalidToken
	}

	return s.generateTokenPair(userID, user.Role)
}

// Logout revokes a single refresh token.
func (s *Service) Logout(rawRefreshToken string) error {
	tokenHash := hashToken(rawRefreshToken)
	if err := s.repo.RevokeRefreshToken(tokenHash); err != nil {
		return fmt.Errorf("service: logout: %w", err)
	}
	return nil
}

// GetUser returns a user by ID.
func (s *Service) GetUser(id uint64) (*User, error) {
	u, err := s.repo.GetUserByID(id)
	if err != nil {
		return nil, fmt.Errorf("service: get user: %w", err)
	}
	if u == nil {
		return nil, ErrUserNotFound
	}
	return u, nil
}

// ---------------------------------------------------------------------------
// JWT helpers
// ---------------------------------------------------------------------------

// Claims is the payload stored inside our JWTs.
type Claims struct {
	UserID uint64 `json:"uid"`
	Role   string `json:"role,omitempty"`
	jwt.RegisteredClaims
}

// DirectLogin authenticates email and password directly without OTP.
func (s *Service) DirectLogin(email, password string) (*TokenPair, *User, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.repo.GetUserByEmail(email)
	if err != nil {
		return nil, nil, fmt.Errorf("service: direct login: %w", err)
	}
	if user == nil {
		return nil, nil, ErrInvalidCredentials
	}
	if user.Role != "admin" {
		return nil, nil, ErrInvalidCredentials
	}

	if err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password)); err != nil {
		return nil, nil, ErrInvalidCredentials
	}

	if user.IsBanned {
		return nil, nil, ErrUserBanned
	}

	pair, err := s.generateTokenPair(user.ID, user.Role)
	if err != nil {
		return nil, nil, fmt.Errorf("service: direct login generate tokens: %w", err)
	}

	return pair, user, nil
}

func (s *Service) generateTokenPair(userID uint64, role string) (*TokenPair, error) {
	// Access token
	accessExpiry := time.Now().Add(s.cfg.JWTAccessTTL)
	accessClaims := Claims{
		UserID: userID,
		Role:   role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(accessExpiry),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Subject:   fmt.Sprintf("%d", userID),
		},
	}
	accessToken, err := jwt.NewWithClaims(jwt.SigningMethodHS256, accessClaims).
		SignedString([]byte(s.cfg.JWTAccessSecret))
	if err != nil {
		return nil, fmt.Errorf("service: sign access token: %w", err)
	}

	// Refresh token — store raw random bytes as payload for uniqueness,
	// keep userID in claims for lookup after JWT parse.
	refreshExpiry := time.Now().Add(s.cfg.JWTRefreshTTL)
	refreshJTI, err := generateSecureRandom(32)
	if err != nil {
		return nil, fmt.Errorf("service: generate refresh jti: %w", err)
	}
	refreshClaims := Claims{
		UserID: userID,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(refreshExpiry),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			Subject:   fmt.Sprintf("%d", userID),
			ID:        refreshJTI,
		},
	}
	rawRefreshToken, err := jwt.NewWithClaims(jwt.SigningMethodHS256, refreshClaims).
		SignedString([]byte(s.cfg.JWTRefreshSecret))
	if err != nil {
		return nil, fmt.Errorf("service: sign refresh token: %w", err)
	}

	// Persist the hash in the DB
	if err = s.repo.StoreRefreshToken(userID, hashToken(rawRefreshToken), refreshExpiry); err != nil {
		return nil, fmt.Errorf("service: store refresh token: %w", err)
	}

	return &TokenPair{
		AccessToken:  accessToken,
		RefreshToken: rawRefreshToken,
		ExpiresIn:    int(s.cfg.JWTAccessTTL.Seconds()),
	}, nil
}

// ParseAccessToken parses and validates an access token, returning its claims.
func (s *Service) ParseAccessToken(raw string) (*Claims, error) {
	return s.parseToken(raw, s.cfg.JWTAccessSecret)
}

func (s *Service) parseToken(raw, secret string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(raw, &Claims{}, func(t *jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
	if err != nil || !token.Valid {
		return nil, ErrInvalidToken
	}
	claims, ok := token.Claims.(*Claims)
	if !ok {
		return nil, ErrInvalidToken
	}
	return claims, nil
}

// ---------------------------------------------------------------------------
// OTP helpers
// ---------------------------------------------------------------------------

func (s *Service) issueAndSendOTP(user *User, purpose OTPPurpose) (string, error) {
	// Rate-limit: max OTP_MAX_ATTEMPTS codes per OTP_TTL window
	since := time.Now().Add(-time.Duration(s.cfg.OTPTTLMinutes) * time.Minute)
	count, err := s.repo.CountRecentOTPs(user.ID, purpose, since)
	if err != nil {
		return "", fmt.Errorf("service: count otps: %w", err)
	}
	if count >= s.cfg.OTPMaxAttempts {
		return "", ErrOTPRateLimitReached
	}

	code, err := generateOTP()
	if err != nil {
		return "", fmt.Errorf("service: generate otp: %w", err)
	}

	expiresAt := time.Now().Add(time.Duration(s.cfg.OTPTTLMinutes) * time.Minute)
	if err = s.repo.CreateOTPCode(user.ID, code, purpose, expiresAt); err != nil {
		return "", fmt.Errorf("service: create otp code: %w", err)
	}

	if err = s.mailer.SendOTP(user.Email, code, string(purpose)); err != nil {
		return "", fmt.Errorf("service: send otp: %w", err)
	}

	return code, nil
}

// generateOTP returns a cryptographically secure 6-digit string (with leading zeros).
func generateOTP() (string, error) {
	max := big.NewInt(1_000_000)
	n, err := rand.Int(rand.Reader, max)
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// generateSecureRandom returns a random hex string of byteLen bytes.
func generateSecureRandom(byteLen int) (string, error) {
	b := make([]byte, byteLen)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

// hashToken returns the SHA-256 hex digest of a token string.
func hashToken(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}

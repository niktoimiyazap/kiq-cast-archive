package auth

import (
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/jmoiron/sqlx"
)

// Repository handles all database operations for the auth domain.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

// CreateUser inserts a new user and returns the created record.
func (r *Repository) CreateUser(email, passwordHash string) (*User, error) {
	res, err := r.db.Exec(
		`INSERT INTO users (email, password_hash) VALUES (?, ?)`,
		email, passwordHash,
	)
	if err != nil {
		return nil, fmt.Errorf("repo: create user: %w", err)
	}

	id, err := res.LastInsertId()
	if err != nil {
		return nil, fmt.Errorf("repo: last insert id: %w", err)
	}

	return r.GetUserByID(uint64(id))
}

// GetUserByEmail returns a user by email, or nil if not found.
func (r *Repository) GetUserByEmail(email string) (*User, error) {
	var u User
	err := r.db.Get(&u, `SELECT * FROM users WHERE email = ? LIMIT 1`, email)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get user by email: %w", err)
	}
	return &u, nil
}

// GetUserByID returns a user by primary key, or nil if not found.
func (r *Repository) GetUserByID(id uint64) (*User, error) {
	var u User
	err := r.db.Get(&u, `SELECT * FROM users WHERE id = ? LIMIT 1`, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get user by id: %w", err)
	}
	return &u, nil
}

// MarkUserVerified sets is_verified = 1 for the given user.
func (r *Repository) MarkUserVerified(userID uint64) error {
	_, err := r.db.Exec(`UPDATE users SET is_verified = 1 WHERE id = ?`, userID)
	if err != nil {
		return fmt.Errorf("repo: mark verified: %w", err)
	}
	return nil
}

func (r *Repository) UpdatePasswordHash(userID uint64, passwordHash string) error {
	_, err := r.db.Exec(`UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?`, passwordHash, userID)
	if err != nil {
		return fmt.Errorf("repo: update password hash: %w", err)
	}
	return nil
}

// ---------------------------------------------------------------------------
// OTP codes
// ---------------------------------------------------------------------------

// CreateOTPCode inserts a new OTP code for the user.
func (r *Repository) CreateOTPCode(userID uint64, code string, purpose OTPPurpose, expiresAt time.Time) error {
	_, err := r.db.Exec(
		`INSERT INTO otp_codes (user_id, code, purpose, expires_at) VALUES (?, ?, ?, ?)`,
		userID, code, purpose, expiresAt,
	)
	if err != nil {
		return fmt.Errorf("repo: create otp: %w", err)
	}
	return nil
}

// GetValidOTP returns the latest unused, non-expired OTP for the user+purpose pair.
func (r *Repository) GetValidOTP(userID uint64, code string, purpose OTPPurpose) (*OTPCode, error) {
	var otp OTPCode
	err := r.db.Get(&otp,
		`SELECT * FROM otp_codes
		 WHERE user_id = ? AND code = ? AND purpose = ? AND used = 0 AND expires_at > NOW()
		 ORDER BY created_at DESC
		 LIMIT 1`,
		userID, code, purpose,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get valid otp: %w", err)
	}
	return &otp, nil
}

// MarkOTPUsed marks the given OTP as used.
func (r *Repository) MarkOTPUsed(id uint64) error {
	_, err := r.db.Exec(`UPDATE otp_codes SET used = 1 WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("repo: mark otp used: %w", err)
	}
	return nil
}

// CountRecentOTPs returns how many OTP codes have been generated for a user
// within the given window. Used for rate-limiting.
func (r *Repository) CountRecentOTPs(userID uint64, purpose OTPPurpose, since time.Time) (int, error) {
	var count int
	err := r.db.Get(&count,
		`SELECT COUNT(*) FROM otp_codes
		 WHERE user_id = ? AND purpose = ? AND created_at >= ?`,
		userID, purpose, since,
	)
	if err != nil {
		return 0, fmt.Errorf("repo: count recent otps: %w", err)
	}
	return count, nil
}

// ---------------------------------------------------------------------------
// Refresh tokens
// ---------------------------------------------------------------------------

// StoreRefreshToken stores a SHA-256 hashed refresh token.
func (r *Repository) StoreRefreshToken(userID uint64, tokenHash string, expiresAt time.Time) error {
	_, err := r.db.Exec(
		`INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`,
		userID, tokenHash, expiresAt,
	)
	if err != nil {
		return fmt.Errorf("repo: store refresh token: %w", err)
	}
	return nil
}

// GetRefreshToken returns a non-revoked, non-expired refresh token by hash.
func (r *Repository) GetRefreshToken(tokenHash string) (*RefreshToken, error) {
	var rt RefreshToken
	err := r.db.Get(&rt,
		`SELECT * FROM refresh_tokens
		 WHERE token_hash = ? AND revoked = 0 AND expires_at > NOW()
		 LIMIT 1`,
		tokenHash,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("repo: get refresh token: %w", err)
	}
	return &rt, nil
}

// ConsumeRefreshToken atomically revokes a still-valid refresh token.
// It returns false when another request already consumed it.
func (r *Repository) ConsumeRefreshToken(tokenHash string) (bool, error) {
	res, err := r.db.Exec(
		`UPDATE refresh_tokens SET revoked = 1
		 WHERE token_hash = ? AND revoked = 0 AND expires_at > NOW()`,
		tokenHash,
	)
	if err != nil {
		return false, fmt.Errorf("repo: consume refresh token: %w", err)
	}
	rows, err := res.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("repo: consume refresh token rows affected: %w", err)
	}
	return rows == 1, nil
}

// RevokeRefreshToken marks a refresh token as revoked by its hash.
func (r *Repository) RevokeRefreshToken(tokenHash string) error {
	_, err := r.db.Exec(
		`UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?`,
		tokenHash,
	)
	if err != nil {
		return fmt.Errorf("repo: revoke refresh token: %w", err)
	}
	return nil
}

// RevokeAllUserRefreshTokens revokes all refresh tokens for a user (e.g. on logout-all).
func (r *Repository) RevokeAllUserRefreshTokens(userID uint64) error {
	_, err := r.db.Exec(
		`UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?`,
		userID,
	)
	if err != nil {
		return fmt.Errorf("repo: revoke all refresh tokens: %w", err)
	}
	return nil
}

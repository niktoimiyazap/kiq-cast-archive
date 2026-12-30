package admin

import (
	"errors"
	"fmt"
	"net/mail"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/kiq_cast/backend/internal/auth"
	"golang.org/x/crypto/bcrypt"
)

var (
	ErrAdminNotFound       = errors.New("admin user not found")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrAccessForbidden     = errors.New("access denied: requires administrator role")
	ErrUserBanned          = errors.New("account is suspended")
	ErrUserNotFound        = errors.New("user not found")
	ErrCannotModifySelf    = errors.New("cannot ban or demote your own administrator account")
	ErrVideoNotFound       = errors.New("video not found")
	ErrVideoNotPending     = errors.New("video is not waiting for moderation")
	ErrInvalidDecision     = errors.New("decision must be approve or reject")
	ErrInvalidReviewReason = errors.New("rejection requires a reason of 1 to 1000 characters")
	ErrInvalidRole         = errors.New("role must be either 'admin' or 'user'")
	ErrEmailAlreadyExists  = errors.New("email or username already registered")
	ErrPasswordTooShort    = errors.New("password must be at least 8 characters")
	ErrInvalidAccount      = errors.New("provide a valid email, username (3-50 letters, digits, underscores) and password of 8-72 bytes")
)

type Service struct {
	repo          *Repository
	authSvc       *auth.Service
	baseUploadDir string
}

func NewService(repo *Repository, authSvc *auth.Service, baseUploadDir string) *Service {
	if baseUploadDir == "" {
		baseUploadDir = "./uploads"
	}
	return &Service{
		repo:          repo,
		authSvc:       authSvc,
		baseUploadDir: baseUploadDir,
	}
}

// Login authenticates an administrator and returns JWT tokens and profile.
func (s *Service) Login(email, password string) (*AdminLoginResponse, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	tokenPair, user, err := s.authSvc.DirectLogin(email, password)
	if err != nil {
		if errors.Is(err, auth.ErrInvalidCredentials) {
			return nil, ErrInvalidCredentials
		}
		if errors.Is(err, auth.ErrUserBanned) {
			return nil, ErrUserBanned
		}
		return nil, fmt.Errorf("admin login: %w", err)
	}

	if user.Role != "admin" {
		return nil, ErrAccessForbidden
	}

	adminItem, err := s.repo.GetUserByID(user.ID)
	if err != nil || adminItem == nil {
		return nil, ErrAdminNotFound
	}

	return &AdminLoginResponse{
		AccessToken:  tokenPair.AccessToken,
		RefreshToken: tokenPair.RefreshToken,
		ExpiresIn:    tokenPair.ExpiresIn,
		User:         *adminItem,
	}, nil
}

// GetStats returns platform analytics.
func (s *Service) GetStats() (*AdminStats, error) {
	return s.repo.GetStats()
}

// ListUsers returns paginated users with video counts.
func (s *Service) ListUsers(search string, page, limit int) ([]AdminUserItem, int64, error) {
	return s.repo.ListUsers(search, page, limit)
}

// SetUserBan bans or unbans a user.
func (s *Service) SetUserBan(adminID, targetUserID uint64, banned bool) error {
	if adminID == targetUserID && banned {
		return ErrCannotModifySelf
	}

	target, err := s.repo.GetUserByID(targetUserID)
	if err != nil {
		return err
	}
	if target == nil {
		return ErrUserNotFound
	}

	return s.repo.SetUserBan(targetUserID, banned)
}

// SetUserRole modifies user role ('admin' or 'user').
func (s *Service) SetUserRole(adminID, targetUserID uint64, role string) error {
	role = strings.ToLower(strings.TrimSpace(role))
	if role != "admin" && role != "user" {
		return ErrInvalidRole
	}

	if adminID == targetUserID && role != "admin" {
		return ErrCannotModifySelf
	}

	target, err := s.repo.GetUserByID(targetUserID)
	if err != nil {
		return err
	}
	if target == nil {
		return ErrUserNotFound
	}

	return s.repo.SetUserRole(targetUserID, role)
}

// CreateAdmin creates a new administrator.
func (s *Service) CreateAdmin(req CreateAdminRequest) (*AdminUserItem, error) {
	email := strings.ToLower(strings.TrimSpace(req.Email))
	username := strings.TrimSpace(req.Username)
	displayName := strings.TrimSpace(req.DisplayName)
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || len(email) > 255 || !regexp.MustCompile(`^[A-Za-z0-9_]{3,50}$`).MatchString(username) || len([]rune(displayName)) > 100 || len(req.Password) > 72 {
		return nil, ErrInvalidAccount
	}

	if len(req.Password) < 8 {
		return nil, ErrPasswordTooShort
	}

	if displayName == "" {
		displayName = username
	}
	if displayName == "" {
		displayName = "Administrator"
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), 12)
	if err != nil {
		return nil, fmt.Errorf("admin service: bcrypt: %w", err)
	}

	return s.repo.CreateAdmin(email, username, displayName, string(hash))
}

// ListVideos returns all videos with author information.
func (s *Service) ListVideos(search string, page, limit int) ([]AdminVideoItem, int64, error) {
	return s.repo.ListVideos(search, page, limit)
}

// ListModerationVideos returns pending videos waiting for review.
func (s *Service) ListModerationVideos(search string, page, limit int) ([]AdminVideoItem, int64, error) {
	return s.repo.ListModerationVideos(search, page, limit)
}

// ReviewVideo approves or rejects a pending video.
func (s *Service) ReviewVideo(adminID, id uint64, decision, reason string) error {
	decision = strings.ToLower(strings.TrimSpace(decision))
	reason = strings.TrimSpace(reason)
	if decision != "approve" && decision != "reject" {
		return ErrInvalidDecision
	}
	if len([]rune(reason)) > 1000 || (decision == "reject" && reason == "") {
		return ErrInvalidReviewReason
	}
	if decision == "approve" {
		reason = ""
	}
	return s.repo.ReviewVideo(adminID, id, decision, reason)
}

func (s *Service) resolveAdminVideoFile(videoURL string) (string, error) {
	if !strings.HasPrefix(videoURL, "/uploads/videos/") {
		return "", ErrVideoNotFound
	}
	rel := strings.TrimPrefix(videoURL, "/uploads/videos/")
	cleanRel := filepath.Clean(rel)
	if cleanRel != filepath.Base(cleanRel) || strings.ContainsAny(cleanRel, "\\/:") || strings.Contains(cleanRel, "..") {
		return "", ErrVideoNotFound
	}
	fullPath := filepath.Join(s.baseUploadDir, "videos", cleanRel)
	info, err := os.Stat(fullPath)
	if err != nil || !info.Mode().IsRegular() {
		return "", ErrVideoNotFound
	}
	return fullPath, nil
}

// AdminVideoFile returns a validated local path for an authenticated admin preview.
func (s *Service) AdminVideoFile(id uint64) (string, error) {
	v, err := s.repo.GetVideoByID(id)
	if err != nil {
		return "", err
	}
	if v == nil {
		return "", ErrVideoNotFound
	}
	return s.resolveAdminVideoFile(v.VideoURL)
}

// ModerationVideoFile returns a validated local path for admin review of a pending video.
func (s *Service) ModerationVideoFile(id uint64) (string, error) {
	v, err := s.repo.GetVideoByID(id)
	if err != nil {
		return "", err
	}
	if v == nil {
		return "", ErrVideoNotFound
	}
	if v.Status != "pending" {
		return "", ErrVideoNotPending
	}
	return s.resolveAdminVideoFile(v.VideoURL)
}

// DeleteVideo deletes a video from the database and removes its media files from disk.
func (s *Service) DeleteVideo(id uint64) error {
	v, err := s.repo.GetVideoByID(id)
	if err != nil {
		return err
	}
	if v == nil {
		return ErrVideoNotFound
	}

	// Delete from database
	if err := s.repo.DeleteVideo(id); err != nil {
		return err
	}

	// Safely clean up video files from uploads directory
	if strings.HasPrefix(v.VideoURL, "/uploads/videos/") {
		rel := strings.TrimPrefix(v.VideoURL, "/uploads/videos/")
		cleanRel := filepath.Clean(rel)
		if cleanRel == filepath.Base(cleanRel) && !strings.ContainsAny(cleanRel, "\\/:") && !strings.Contains(cleanRel, "..") {
			fullPath := filepath.Join(s.baseUploadDir, "videos", cleanRel)
			_ = os.Remove(fullPath)
		}
	}

	// Images may also be used by profiles and playlists; do not delete shared art.

	return nil
}

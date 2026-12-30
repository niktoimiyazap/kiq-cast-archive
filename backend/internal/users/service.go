package users

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"golang.org/x/crypto/bcrypt"
)

// Sentinel errors.
var (
	ErrUserNotFound        = errors.New("user not found")
	ErrUsernameTaken       = errors.New("username is already taken")
	ErrInvalidUsername     = errors.New("username must be 3-30 characters long and contain only letters, numbers, and underscores")
	ErrInvalidPassword     = errors.New("password must be at least 8 characters long and contain uppercase, lowercase, and numeric characters")
	ErrWrongPassword       = errors.New("current password does not match")
	ErrSamePassword        = errors.New("new password must be different from current password")
	ErrDisplayNameTooLong  = errors.New("display name cannot exceed 100 characters")
	ErrBioTooLong          = errors.New("bio cannot exceed 500 characters")
	ErrInvalidSocialURL    = errors.New("invalid social network URL")
	ErrInvalidChannelLinks = errors.New("invalid channel links: add up to 10 valid HTTPS links with titles")
)

var usernameRegex = regexp.MustCompile(`^[a-zA-Z0-9_]{3,30}$`)

// Service contains business logic for user profiles.
type Service struct {
	repo *Repository
}

// NewService creates a new users Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// GetMe returns the profile of the authenticated user.
func (s *Service) GetMe(userID uint64) (*MeProfileResponse, error) {
	u, err := s.repo.GetByID(userID)
	if err != nil {
		return nil, fmt.Errorf("service: get me: %w", err)
	}
	if u == nil {
		return nil, ErrUserNotFound
	}

	return toMeResponse(u), nil
}

// UpdateProfile updates user profile information with validation.
func (s *Service) UpdateProfile(userID uint64, req UpdateProfileRequest) (*MeProfileResponse, error) {
	u, err := s.repo.GetByID(userID)
	if err != nil {
		return nil, fmt.Errorf("service: get current user: %w", err)
	}
	if u == nil {
		return nil, ErrUserNotFound
	}

	if req.Username != nil {
		cleanUsername := strings.TrimSpace(*req.Username)
		if cleanUsername != "" {
			if !usernameRegex.MatchString(cleanUsername) {
				return nil, ErrInvalidUsername
			}
			taken, err := s.repo.IsUsernameTaken(cleanUsername, userID)
			if err != nil {
				return nil, fmt.Errorf("service: check username: %w", err)
			}
			if taken {
				return nil, ErrUsernameTaken
			}
			req.Username = &cleanUsername
		} else {
			req.Username = nil
		}
	}

	if req.DisplayName != nil {
		cleanName := strings.TrimSpace(*req.DisplayName)
		if len(cleanName) > 100 {
			return nil, ErrDisplayNameTooLong
		}
		req.DisplayName = &cleanName
	}

	if req.Bio != nil {
		cleanBio := strings.TrimSpace(*req.Bio)
		if len(cleanBio) > 500 {
			return nil, ErrBioTooLong
		}
		req.Bio = &cleanBio
	}

	if err := normalizeSocialURL(req.YouTubeURL, "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"); err != nil {
		return nil, err
	}
	if err := normalizeSocialURL(req.TelegramURL, "t.me", "telegram.me"); err != nil {
		return nil, err
	}
	if req.SocialLinks != nil {
		if err := validateChannelLinks(*req.SocialLinks); err != nil {
			return nil, err
		}
		// Keep legacy response fields synchronized for older clients.
		youtube, telegram := "", ""
		for _, link := range *req.SocialLinks {
			if link.Kind == "youtube" && youtube == "" {
				youtube = link.URL
			}
			if link.Kind == "telegram" && telegram == "" {
				telegram = link.URL
			}
		}
		req.YouTubeURL, req.TelegramURL = &youtube, &telegram
	}

	updatedUser, err := s.repo.UpdateProfile(userID, req)
	if err != nil {
		return nil, fmt.Errorf("service: update profile: %w", err)
	}

	return toMeResponse(updatedUser), nil
}

// ChangePassword verifies old password and updates to a new password.
func (s *Service) ChangePassword(userID uint64, oldPassword, newPassword string) error {
	u, err := s.repo.GetByID(userID)
	if err != nil {
		return fmt.Errorf("service: get user for password change: %w", err)
	}
	if u == nil {
		return ErrUserNotFound
	}

	// Verify old password
	if err = bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(oldPassword)); err != nil {
		return ErrWrongPassword
	}

	if oldPassword == newPassword {
		return ErrSamePassword
	}

	if err = validatePassword(newPassword); err != nil {
		return err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(newPassword), 12)
	if err != nil {
		return fmt.Errorf("service: hash new password: %w", err)
	}

	if err = s.repo.UpdatePassword(userID, string(hash)); err != nil {
		return fmt.Errorf("service: save new password: %w", err)
	}
	if err = s.repo.RevokeAllRefreshTokens(userID); err != nil {
		return fmt.Errorf("service: revoke sessions after password change: %w", err)
	}

	return nil
}

// ListAuthors returns public accounts available in the authors directory.
func (s *Service) ListAuthors(limit int) ([]AuthorListItem, error) {
	items, err := s.repo.ListAuthors(limit)
	if err != nil {
		return nil, fmt.Errorf("service: list authors: %w", err)
	}
	return items, nil
}

// GetPublicProfile returns the public profile by user ID.
func (s *Service) GetPublicProfile(id uint64) (*PublicProfileResponse, error) {
	u, err := s.repo.GetByID(id)
	if err != nil {
		return nil, fmt.Errorf("service: get public profile: %w", err)
	}
	if u == nil {
		return nil, ErrUserNotFound
	}

	return toPublicResponse(u), nil
}

// GetPublicProfileByUsername returns the public profile by username.
func (s *Service) GetPublicProfileByUsername(username string) (*PublicProfileResponse, error) {
	username = strings.TrimSpace(username)
	if username == "" {
		return nil, ErrUserNotFound
	}

	u, err := s.repo.GetByUsername(username)
	if err != nil {
		return nil, fmt.Errorf("service: get public profile by username: %w", err)
	}
	if u == nil {
		return nil, ErrUserNotFound
	}

	return toPublicResponse(u), nil
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

func toMeResponse(u *User) *MeProfileResponse {
	var trustedUntil *time.Time
	if u.TrustedAt != nil && u.AuthorStatus == "trusted" {
		end := u.TrustedAt.AddDate(0, 6, 0)
		trustedUntil = &end
	}
	return &MeProfileResponse{
		ID:                  u.ID,
		Email:               u.Email,
		Username:            u.Username,
		DisplayName:         u.DisplayName,
		Bio:                 u.Bio,
		AvatarURL:           u.AvatarURL,
		BannerURL:           u.BannerURL,
		YouTubeURL:          u.YouTubeURL,
		TelegramURL:         u.TelegramURL,
		SocialLinks:         channelLinksFromUser(u),
		IsVerified:          u.IsVerified,
		Role:                u.Role,
		IsBanned:            u.IsBanned,
		AuthorStatus:        u.AuthorStatus,
		AuthorSetupComplete: u.AuthorSetupComplete,
		IsTrusted:           u.AuthorStatus == "trusted",
		TrustedUntil:        trustedUntil,
		CreatedAt:           u.CreatedAt,
		UpdatedAt:           u.UpdatedAt,
	}
}

func toPublicResponse(u *User) *PublicProfileResponse {
	return &PublicProfileResponse{
		ID:           u.ID,
		Username:     u.Username,
		DisplayName:  u.DisplayName,
		Bio:          u.Bio,
		AvatarURL:    u.AvatarURL,
		BannerURL:    u.BannerURL,
		YouTubeURL:   u.YouTubeURL,
		TelegramURL:  u.TelegramURL,
		SocialLinks:  channelLinksFromUser(u),
		AuthorStatus: u.AuthorStatus,
		IsTrusted:    u.AuthorStatus == "trusted",
		CreatedAt:    u.CreatedAt,
	}
}

func normalizeSocialURL(raw *string, hosts ...string) error {
	if raw == nil {
		return nil
	}
	value := strings.TrimSpace(*raw)
	if value == "" {
		*raw = ""
		return nil
	}
	if !strings.Contains(value, "://") {
		value = "https://" + value
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.User != nil || parsed.Port() != "" || parsed.RawQuery != "" || parsed.Fragment != "" || len(value) > 512 {
		return ErrInvalidSocialURL
	}
	valid := false
	for _, host := range hosts {
		if strings.EqualFold(parsed.Hostname(), host) {
			valid = true
			break
		}
	}
	if !valid || parsed.Path == "" || parsed.Path == "/" {
		return ErrInvalidSocialURL
	}
	*raw = parsed.String()
	return nil
}

var linkKinds = map[string]bool{
	"youtube": true, "telegram": true, "website": true, "other": true,
	"vk": true, "tiktok": true, "twitch": true, "rutube": true,
	"boosty": true, "discord": true,
}

func channelLinksFromUser(u *User) []ChannelLink {
	if u.SocialLinksJSON != nil {
		var links []ChannelLink
		if json.Unmarshal([]byte(*u.SocialLinksJSON), &links) == nil && links != nil {
			return links
		}
		return []ChannelLink{}
	}
	links := []ChannelLink{}
	if u.YouTubeURL != "" {
		links = append(links, ChannelLink{Kind: "youtube", Title: "YouTube", URL: u.YouTubeURL})
	}
	if u.TelegramURL != "" {
		links = append(links, ChannelLink{Kind: "telegram", Title: "Telegram", URL: u.TelegramURL})
	}
	return links
}

func validateChannelLinks(links []ChannelLink) error {
	if len(links) > 10 {
		return ErrInvalidChannelLinks
	}
	seen := make(map[string]bool, len(links))
	for i := range links {
		link := &links[i]
		link.Kind = strings.ToLower(strings.TrimSpace(link.Kind))
		link.Title = strings.TrimSpace(link.Title)
		link.URL = strings.TrimSpace(link.URL)
		if !linkKinds[link.Kind] || link.Title == "" || len([]rune(link.Title)) > 50 {
			return ErrInvalidChannelLinks
		}
		if !strings.Contains(link.URL, "://") {
			link.URL = "https://" + link.URL
		}
		parsed, err := url.Parse(link.URL)
		if err != nil || parsed.Scheme != "https" || parsed.User != nil ||
			parsed.Hostname() == "" || parsed.Port() != "" || len(link.URL) > 512 ||
			!strings.Contains(parsed.Hostname(), ".") {
			return ErrInvalidChannelLinks
		}
		if link.Kind == "youtube" && !validLinkHost(parsed.Hostname(), "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be") {
			return ErrInvalidChannelLinks
		}
		if link.Kind == "telegram" && !validLinkHost(parsed.Hostname(), "t.me", "telegram.me") {
			return ErrInvalidChannelLinks
		}
		link.URL = parsed.String()
		key := strings.ToLower(link.URL)
		if seen[key] {
			return ErrInvalidChannelLinks
		}
		seen[key] = true
	}
	return nil
}

func validLinkHost(host string, allowed ...string) bool {
	for _, item := range allowed {
		if strings.EqualFold(host, item) {
			return true
		}
	}
	return false
}

func validatePassword(password string) error {
	if len(password) < 8 {
		return ErrInvalidPassword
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
		return ErrInvalidPassword
	}
	return nil
}

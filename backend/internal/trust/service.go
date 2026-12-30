package trust

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"
)

var (
	ErrInvalidTrustedCode              = errors.New("trusted author code is invalid, expired or already used")
	ErrTrustedCodeNotFound             = errors.New("trusted author code not found")
	ErrTrustedCodeNotRevocable         = errors.New("trusted author code is already used or revoked")
	ErrTrustedCodeNotEditable          = errors.New("trusted author code is already used or revoked")
	ErrUserNotFound                    = errors.New("user not found")
	ErrUserAlreadyTrusted              = errors.New("user is already a trusted author")
	ErrUserNotTrusted                  = errors.New("user is not a trusted author")
	ErrInvalidLabel                    = errors.New("label cannot exceed 100 characters")
	ErrInvalidExpiry                   = errors.New("expires_in_days must be between 1 and 365")
	ErrTrustedApplicationPending       = errors.New("trusted author application is already pending")
	ErrTrustedApplicationsClosed       = errors.New("trusted author applications are temporarily closed")
	ErrTrustedApplicationNotFound      = errors.New("trusted author application not found")
	ErrTrustedApplicationNotReviewable = errors.New("trusted author application is already reviewed")
	ErrInvalidApplicationAbout         = errors.New("application text must be between 10 and 500 characters")
	ErrTrustedApplicationCriteria      = errors.New("application criteria must be accepted")
	ErrInvalidTrustedApplicationVideos = errors.New("select exactly two of your uploaded videos for review")
	ErrInvalidTrustedApplicationStatus = errors.New("invalid trusted application status")
	ErrInvalidTrustedApplicationReview = errors.New("review note cannot exceed 500 characters")
	ErrTrustedApplicationRejectionNote = errors.New("rejection comment is required")
)

type Service struct {
	repo *Repository
}

func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

func (s *Service) CompleteRegularSetup(userID uint64) error {
	return s.repo.CompleteRegularSetup(userID)
}

func (s *Service) RedeemTrustedCode(userID uint64, rawCode string) error {
	normalized := normalizeCode(rawCode)
	if len(normalized) < 10 {
		return ErrInvalidTrustedCode
	}
	return s.repo.RedeemTrustedCode(userID, hashCode(normalized))
}

func (s *Service) CreateTrustedCode(actorID uint64, req CreateTrustedCodeRequest) (*CreateTrustedCodeResponse, error) {
	label := strings.TrimSpace(req.Label)
	if len([]rune(label)) > 100 {
		return nil, ErrInvalidLabel
	}

	days := req.ExpiresInDays
	if days == 0 {
		days = 30
	}
	if days < 1 || days > 365 {
		return nil, ErrInvalidExpiry
	}

	plain, normalized, err := generateCode()
	if err != nil {
		return nil, fmt.Errorf("trust service: generate code: %w", err)
	}

	expiresAt := time.Now().Add(time.Duration(days) * 24 * time.Hour)
	prefix := plain
	if len(prefix) > 12 {
		prefix = prefix[:12] + "…"
	}

	item, err := s.repo.CreateTrustedCode(hashCode(normalized), prefix, label, actorID, expiresAt)
	if err != nil {
		return nil, err
	}

	return &CreateTrustedCodeResponse{TrustedCode: *item, Code: plain}, nil
}

func (s *Service) ListTrustedCodes() ([]TrustedCode, error) {
	return s.repo.ListTrustedCodes()
}

func (s *Service) UpdateTrustedCode(actorID, id uint64, req UpdateTrustedCodeRequest) (*TrustedCode, error) {
	label := strings.TrimSpace(req.Label)
	if len([]rune(label)) > 100 {
		return nil, ErrInvalidLabel
	}
	if req.ExpiresInDays < 1 || req.ExpiresInDays > 365 {
		return nil, ErrInvalidExpiry
	}

	expiresAt := time.Now().Add(time.Duration(req.ExpiresInDays) * 24 * time.Hour)
	return s.repo.UpdateTrustedCode(actorID, id, label, expiresAt)
}

func (s *Service) RevokeTrustedCode(actorID, id uint64) error {
	return s.repo.RevokeTrustedCode(actorID, id)
}

func (s *Service) DeleteTrustedCode(actorID, id uint64) error {
	return s.repo.DeleteTrustedCode(actorID, id)
}

func (s *Service) RenewTrustedAuthor(actorID, userID uint64) error {
	return s.repo.RenewTrustedAuthor(actorID, userID)
}

func (s *Service) RevokeTrustedAuthor(actorID, userID uint64) error {
	return s.repo.RevokeTrustedAuthor(actorID, userID)
}

func (s *Service) CreateTrustedApplication(userID uint64, req CreateTrustedApplicationRequest) (*TrustedApplication, error) {
	about := strings.TrimSpace(req.About)
	if len([]rune(about)) < 10 || len([]rune(about)) > 500 {
		return nil, ErrInvalidApplicationAbout
	}
	if !req.OriginalContent || !req.AgreesRules {
		return nil, ErrTrustedApplicationCriteria
	}
	if len(req.VideoIDs) != 2 || req.VideoIDs[0] == 0 || req.VideoIDs[1] == 0 || req.VideoIDs[0] == req.VideoIDs[1] {
		return nil, ErrInvalidTrustedApplicationVideos
	}
	return s.repo.CreateTrustedApplication(userID, about, req.OriginalContent, req.AgreesRules, req.VideoIDs[0], req.VideoIDs[1])
}

func (s *Service) GetLatestTrustedApplication(userID uint64) (*TrustedApplication, error) {
	return s.repo.GetLatestTrustedApplication(userID)
}

func (s *Service) ListTrustedApplications(status string) ([]TrustedApplication, error) {
	status = strings.TrimSpace(status)
	if status == "" {
		status = "pending"
	}
	switch status {
	case "pending", "approved", "rejected":
	default:
		return nil, ErrInvalidTrustedApplicationStatus
	}
	return s.repo.ListTrustedApplications(status)
}

func (s *Service) ReviewTrustedApplication(actorID, id uint64, approve bool, req ReviewTrustedApplicationRequest) (*TrustedApplication, error) {
	note := strings.TrimSpace(req.Note)
	if len([]rune(note)) > 500 {
		return nil, ErrInvalidTrustedApplicationReview
	}
	if !approve && note == "" {
		return nil, ErrTrustedApplicationRejectionNote
	}
	return s.repo.ReviewTrustedApplication(actorID, id, approve, note)
}

func generateCode() (plain string, normalized string, err error) {
	const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	raw := make([]byte, 16)
	if _, err = rand.Read(raw); err != nil {
		return "", "", err
	}

	chars := make([]byte, 16)
	for i, value := range raw {
		chars[i] = alphabet[int(value)%len(alphabet)]
	}

	plain = fmt.Sprintf("KIQ-%s-%s-%s-%s", chars[0:4], chars[4:8], chars[8:12], chars[12:16])
	return plain, normalizeCode(plain), nil
}

func normalizeCode(value string) string {
	value = strings.ToUpper(strings.TrimSpace(value))
	var b strings.Builder
	b.Grow(len(value))
	for _, r := range value {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func hashCode(normalized string) string {
	sum := sha256.Sum256([]byte(normalized))
	return hex.EncodeToString(sum[:])
}

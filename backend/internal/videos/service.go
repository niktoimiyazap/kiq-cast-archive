package videos

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

var (
	ErrVideoNotFound     = errors.New("video not found")
	ErrInvalidTitle      = errors.New("title is required and cannot exceed 255 characters")
	ErrInvalidURL        = errors.New("video_url is required")
	ErrInvalidVisibility = errors.New("visibility must be public, unlisted or private")
	ErrInvalidAgeRating  = errors.New("age_rating must be 0+, 12+, 16+ or 18+")
	ErrInvalidSeriesInfo = errors.New("series title, season and episode must be provided together")
)

// Service provides video operations.
type Service struct {
	repo *Repository
}

// NewService creates a new videos Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// Create validates and saves a new video.
func (s *Service) Create(userID uint64, req CreateVideoRequest) (*VideoResponse, error) {
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" || len([]rune(req.Title)) > 255 {
		return nil, ErrInvalidTitle
	}

	req.VideoURL = strings.TrimSpace(req.VideoURL)
	if req.VideoURL == "" {
		return nil, ErrInvalidURL
	}

	req.ThumbnailURL = strings.TrimSpace(req.ThumbnailURL)
	// Recover auto-generated thumbnails when publishing an upload from a saved draft
	// or from an older client that does not forward thumbnail_url.
	if req.ThumbnailURL == "" && strings.HasPrefix(req.VideoURL, "/uploads/videos/") {
		base := strings.TrimPrefix(req.VideoURL, "/uploads/videos/")
		if base != "" && filepath.Base(base) == base {
			root := os.Getenv("UPLOADS_DIR")
			if root == "" {
				root = "./uploads"
			}
			imageName := strings.TrimSuffix(base, filepath.Ext(base)) + ".jpg"
			if info, err := os.Stat(filepath.Join(root, "images", imageName)); err == nil && info.Mode().IsRegular() {
				req.ThumbnailURL = "/uploads/images/" + imageName
			}
		}
	}
	req.Visibility = strings.ToLower(strings.TrimSpace(req.Visibility))
	if req.Visibility == "" {
		req.Visibility = "public"
	}
	if req.Visibility != "public" && req.Visibility != "unlisted" && req.Visibility != "private" {
		return nil, ErrInvalidVisibility
	}

	if !validAgeRating(req.AgeRating) { return nil, ErrInvalidAgeRating }
	if !validSeries(req.SeriesTitle, req.SeasonNumber, req.EpisodeNumber) { return nil, ErrInvalidSeriesInfo }
	req.SeriesTitle = strings.TrimSpace(req.SeriesTitle)

	req.Duration = strings.TrimSpace(req.Duration)
	if req.Duration == "" {
		req.Duration = "00:00"
	}

	id, err := s.repo.Create(userID, req)
	if err != nil {
		return nil, fmt.Errorf("service: create video: %w", err)
	}

	created, err := s.repo.GetOwnedByID(id, userID)
	if err != nil {
		return nil, fmt.Errorf("service: get created video: %w", err)
	}
	if created == nil {
		return nil, ErrVideoNotFound
	}

	return toVideoResponse(created), nil
}

// GetByID returns a video visible to the current viewer without mutating statistics.
func (s *Service) GetByID(id, viewerID uint64) (*VideoResponse, error) {
	video, err := s.repo.GetByIDForViewer(id, viewerID)
	if err != nil {
		return nil, fmt.Errorf("service: get video by id: %w", err)
	}
	if video == nil {
		return nil, ErrVideoNotFound
	}

	return toVideoResponse(video), nil
}

// RegisterView records one view and returns the current counter.
func (s *Service) RegisterView(id, viewerID uint64) (uint64, error) {
	video, err := s.repo.GetByIDForViewer(id, viewerID)
	if err != nil {
		return 0, fmt.Errorf("service: get video for view: %w", err)
	}
	if video == nil {
		return 0, ErrVideoNotFound
	}

	if err := s.repo.IncrementViews(id); err != nil {
		return 0, fmt.Errorf("service: register video view: %w", err)
	}

	updated, err := s.repo.GetByIDForViewer(id, viewerID)
	if err != nil {
		return 0, fmt.Errorf("service: get updated video views: %w", err)
	}
	if updated == nil {
		return 0, ErrVideoNotFound
	}

	return updated.ViewsCount, nil
}

// ListMine returns all videos owned by the current user, including moderation states.
func (s *Service) ListMine(userID uint64) ([]VideoResponse, error) {
	items, err := s.repo.ListOwnedByUserID(userID)
	if err != nil {
		return nil, fmt.Errorf("service: list own videos: %w", err)
	}

	resp := make([]VideoResponse, 0, len(items))
	for i := range items {
		resp = append(resp, *toVideoResponse(&items[i]))
	}
	return resp, nil
}

// List returns videos with optional filter ("new", "popular", "old").
func (s *Service) List(limit int, sortBy string, search string) ([]VideoResponse, error) {
	items, err := s.repo.List(limit, sortBy, search)
	if err != nil {
		return nil, fmt.Errorf("service: list videos: %w", err)
	}

	resp := make([]VideoResponse, 0, len(items))
	for i := range items {
		resp = append(resp, *toVideoResponse(&items[i]))
	}
	return resp, nil
}

// ListByUsername returns public discoverable videos uploaded by username.
func (s *Service) ListByUsername(username string) ([]VideoResponse, error) {
	items, err := s.repo.ListByUsername(username)
	if err != nil {
		return nil, fmt.Errorf("service: list videos by username: %w", err)
	}

	resp := make([]VideoResponse, 0, len(items))
	for i := range items {
		resp = append(resp, *toVideoResponse(&items[i]))
	}
	return resp, nil
}

// ListByUserID returns public discoverable videos uploaded by user ID.
func (s *Service) ListByUserID(userID uint64) ([]VideoResponse, error) {
	items, err := s.repo.ListByUserID(userID)
	if err != nil {
		return nil, fmt.Errorf("service: list videos by user id: %w", err)
	}

	resp := make([]VideoResponse, 0, len(items))
	for i := range items {
		resp = append(resp, *toVideoResponse(&items[i]))
	}
	return resp, nil
}

// UpdateVisibility changes who can access an owned video.
func (s *Service) UpdateVisibility(id, userID uint64, visibility string) (*VideoResponse, error) {
	visibility = strings.ToLower(strings.TrimSpace(visibility))
	if visibility != "public" && visibility != "unlisted" && visibility != "private" {
		return nil, ErrInvalidVisibility
	}

	updated, err := s.repo.UpdateVisibility(id, userID, visibility)
	if err != nil {
		return nil, fmt.Errorf("service: update video visibility: %w", err)
	}
	if updated == nil {
		return nil, ErrVideoNotFound
	}
	return toVideoResponse(updated), nil
}

func validAgeRating(value string) bool { return value == "0+" || value == "12+" || value == "16+" || value == "18+" }
func validSeries(title string, season, episode int) bool {
	title = strings.TrimSpace(title)
	if title == "" && season == 0 && episode == 0 { return true }
	return len([]rune(title)) >= 2 && len([]rune(title)) <= 160 && season >= 1 && season <= 9999 && episode >= 1 && episode <= 9999
}

func (s *Service) UpdateDetails(id, userID uint64, title, description string, thumbnailURL *string, ageRating, seriesTitle string, season, episode int) (*VideoResponse, error) {
	title = strings.TrimSpace(title)
	if title == "" || len([]rune(title)) > 255 || len([]rune(description)) > 1000 {
		return nil, errors.New("invalid video details")
	}
	if thumbnailURL != nil && !strings.HasPrefix(*thumbnailURL, "/uploads/images/") {
		return nil, errors.New("invalid thumbnail URL")
	}
	if !validAgeRating(ageRating) { return nil, ErrInvalidAgeRating }
	if !validSeries(seriesTitle, season, episode) { return nil, ErrInvalidSeriesInfo }
	updated, err := s.repo.UpdateDetails(id, userID, title, description, thumbnailURL, ageRating, strings.TrimSpace(seriesTitle), season, episode)
	if err != nil {
		return nil, err
	}
	if updated == nil {
		return nil, ErrVideoNotFound
	}
	return toVideoResponse(updated), nil
}

// Delete removes a video.
func (s *Service) Delete(id uint64, userID uint64) error {
	return s.repo.Delete(id, userID)
}

func toVideoResponse(v *VideoWithAuthor) *VideoResponse {
	return &VideoResponse{
		ID:               v.ID,
		PublicUUID:       v.PublicUUID,
		Title:            v.Title,
		Description:      v.Description,
		VideoURL:         v.VideoURL,
		ThumbnailURL:     v.ThumbnailURL,
		Duration:         v.Duration,
		ViewsCount:       v.ViewsCount,
		Status:           v.Status,
		Visibility:       v.Visibility,
		AgeRating:        v.AgeRating,
		SeriesTitle:      v.SeriesTitle,
		SeasonNumber:     v.SeasonNumber,
		EpisodeNumber:    v.EpisodeNumber,
		ModerationReason: v.ModerationReason,
		ModeratedAt:      v.ModeratedAt,
		CreatedAt:        v.CreatedAt,
		Author: AuthorSummary{
			ID:          v.UserID,
			Username:    v.AuthorUsername,
			DisplayName: v.AuthorDisplayName,
			AvatarURL:   v.AuthorAvatarURL,
			IsTrusted:   v.AuthorIsTrusted,
		},
	}
}

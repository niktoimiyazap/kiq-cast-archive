package recommendations

import (
	"fmt"

	"github.com/kiq_cast/backend/internal/videos"
)

// Service provides business logic for recommendations.
type Service struct {
	repo *Repository
}

// NewService creates a new recommendations Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// Get returns recommendations. If userID > 0, returns personalized feed.
func (s *Service) Get(userID uint64, limit int) ([]videos.VideoResponse, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}

	var items []videos.VideoWithAuthor
	var err error

	if userID > 0 {
		items, err = s.repo.GetForUser(userID, limit)
	} else {
		items, err = s.repo.GetPopular(limit)
	}
	if err != nil {
		return nil, fmt.Errorf("service: get recommendations: %w", err)
	}

	return toVideoResponses(items), nil
}

// GetRelated returns related videos for a given video.
func (s *Service) GetRelated(videoID, authorID uint64, limit int) ([]videos.VideoResponse, error) {
	if limit <= 0 || limit > 50 {
		limit = 10
	}

	items, err := s.repo.GetRelated(videoID, authorID, limit)
	if err != nil {
		return nil, fmt.Errorf("service: get related: %w", err)
	}

	return toVideoResponses(items), nil
}

func toVideoResponses(items []videos.VideoWithAuthor) []videos.VideoResponse {
	resp := make([]videos.VideoResponse, 0, len(items))
	for i := range items {
		v := &items[i]
		resp = append(resp, videos.VideoResponse{
			ID:               v.ID,
			Title:            v.Title,
			Description:      v.Description,
			VideoURL:         v.VideoURL,
			ThumbnailURL:     v.ThumbnailURL,
			Duration:         v.Duration,
			ViewsCount:       v.ViewsCount,
			Status:           v.Status,
			Visibility:       v.Visibility,
			ModerationReason: v.ModerationReason,
			ModeratedAt:      v.ModeratedAt,
			CreatedAt:        v.CreatedAt,
			Author: videos.AuthorSummary{
				ID:          v.UserID,
				Username:    v.AuthorUsername,
				DisplayName: v.AuthorDisplayName,
				AvatarURL:   v.AuthorAvatarURL,
				IsTrusted:   v.AuthorIsTrusted,
			},
		})
	}
	return resp
}

package follows

import (
	"errors"
	"fmt"
)

// Sentinel errors for follows domain.
var (
	ErrSelfFollow   = errors.New("cannot follow yourself")
	ErrInvalidLimit = errors.New("limit must be between 1 and 100")
	ErrInvalidPage  = errors.New("page must be greater than 0")
)

// Service provides business logic for follows.
type Service struct {
	repo *Repository
}

// NewService creates a new follows Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// Follow adds a follow relationship from followerID to targetUserID.
func (s *Service) Follow(followerID, targetUserID uint64) error {
	if followerID == targetUserID {
		return ErrSelfFollow
	}
	if err := s.repo.Follow(followerID, targetUserID); err != nil {
		return fmt.Errorf("service: follow: %w", err)
	}
	return nil
}

// Unfollow removes a follow relationship.
func (s *Service) Unfollow(followerID, targetUserID uint64) error {
	if followerID == targetUserID {
		return ErrSelfFollow
	}
	if err := s.repo.Unfollow(followerID, targetUserID); err != nil {
		return fmt.Errorf("service: unfollow: %w", err)
	}
	return nil
}

// GetStatus returns the follower stats and follow flags between viewer and target.
func (s *Service) GetStatus(targetUserID, viewerID uint64) (*FollowStatusResponse, error) {
	followersCount, err := s.repo.CountFollowers(targetUserID)
	if err != nil {
		return nil, fmt.Errorf("service: count followers: %w", err)
	}

	followingCount, err := s.repo.CountFollowing(targetUserID)
	if err != nil {
		return nil, fmt.Errorf("service: count following: %w", err)
	}

	var isFollowing, isFollowedBy bool
	if viewerID > 0 && viewerID != targetUserID {
		isFollowing, err = s.repo.IsFollowing(viewerID, targetUserID)
		if err != nil {
			return nil, fmt.Errorf("service: is following: %w", err)
		}

		isFollowedBy, err = s.repo.IsFollowing(targetUserID, viewerID)
		if err != nil {
			return nil, fmt.Errorf("service: is followed by: %w", err)
		}
	}

	return &FollowStatusResponse{
		FollowersCount: followersCount,
		FollowingCount: followingCount,
		IsFollowing:    isFollowing,
		IsFollowedBy:   isFollowedBy,
	}, nil
}

// GetFollowers returns a paginated list of users following targetUserID.
func (s *Service) GetFollowers(targetUserID, viewerID uint64, page, limit int) (*FollowListResponse, error) {
	page, limit, offset := sanitizePagination(page, limit)

	items, total, err := s.repo.GetFollowers(targetUserID, viewerID, offset, limit)
	if err != nil {
		return nil, fmt.Errorf("service: get followers: %w", err)
	}

	return &FollowListResponse{
		Items:      items,
		TotalCount: total,
		Page:       page,
		Limit:      limit,
	}, nil
}

// GetFollowing returns a paginated list of users followed by targetUserID.
func (s *Service) GetFollowing(targetUserID, viewerID uint64, page, limit int) (*FollowListResponse, error) {
	page, limit, offset := sanitizePagination(page, limit)

	items, total, err := s.repo.GetFollowing(targetUserID, viewerID, offset, limit)
	if err != nil {
		return nil, fmt.Errorf("service: get following: %w", err)
	}

	return &FollowListResponse{
		Items:      items,
		TotalCount: total,
		Page:       page,
		Limit:      limit,
	}, nil
}

func sanitizePagination(page, limit int) (int, int, int) {
	if page <= 0 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit
	return page, limit, offset
}

package likes

import (
	"errors"
	"fmt"
)

// Sentinel errors returned by the service layer.
var (
	ErrInvalidType         = errors.New("invalid likeable type")
	ErrEntityNotAccessible = errors.New("entity not found")
)

// Service contains the business logic for likes.
type Service struct {
	repo *Repository
}

// NewService creates a new Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// validTypes is the set of accepted likeable_type values.
var validTypes = map[LikeableType]bool{
	TypeEpisode: true,
	TypePodcast: true,
	TypeComment: true,
	TypeVideo:   true,
}

// Like adds a like from userID to the entity. Idempotent.
func (s *Service) Like(userID uint64, rawType string, entityID uint64) error {
	lt, err := s.parseType(rawType)
	if err != nil {
		return err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return err
	}
	if err = s.repo.SetReaction(userID, lt, entityID, ReactionLike); err != nil {
		return fmt.Errorf("service: like: %w", err)
	}
	return nil
}

// Unlike removes the like. Idempotent.
func (s *Service) Unlike(userID uint64, rawType string, entityID uint64) error {
	lt, err := s.parseType(rawType)
	if err != nil {
		return err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return err
	}
	if err = s.repo.RemoveReaction(userID, lt, entityID, ReactionLike); err != nil {
		return fmt.Errorf("service: unlike: %w", err)
	}
	return nil
}

// Status returns the like count and whether the current user has liked the entity.
func (s *Service) Status(userID uint64, rawType string, entityID uint64) (*StatusResponse, error) {
	lt, err := s.parseType(rawType)
	if err != nil {
		return nil, err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return nil, err
	}

	count, err := s.repo.CountReaction(lt, entityID, ReactionLike)
	if err != nil {
		return nil, fmt.Errorf("service: status count: %w", err)
	}

	isLiked := false
	if userID > 0 {
		isLiked, err = s.repo.HasReaction(userID, lt, entityID, ReactionLike)
		if err != nil {
			return nil, fmt.Errorf("service: status is_liked: %w", err)
		}
	}

	return &StatusResponse{Count: count, IsLiked: isLiked}, nil
}

func (s *Service) Dislike(userID uint64, rawType string, entityID uint64) error {
	lt, err := s.parseType(rawType)
	if err != nil {
		return err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return err
	}
	if err = s.repo.SetReaction(userID, lt, entityID, ReactionDislike); err != nil {
		return fmt.Errorf("service: dislike: %w", err)
	}
	return nil
}

func (s *Service) Undislike(userID uint64, rawType string, entityID uint64) error {
	lt, err := s.parseType(rawType)
	if err != nil {
		return err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return err
	}
	if err = s.repo.RemoveReaction(userID, lt, entityID, ReactionDislike); err != nil {
		return fmt.Errorf("service: undislike: %w", err)
	}
	return nil
}

func (s *Service) DislikeStatus(userID uint64, rawType string, entityID uint64) (*DislikeStatusResponse, error) {
	lt, err := s.parseType(rawType)
	if err != nil {
		return nil, err
	}
	if err = s.ensureAccessible(userID, lt, entityID); err != nil {
		return nil, err
	}

	count, err := s.repo.CountReaction(lt, entityID, ReactionDislike)
	if err != nil {
		return nil, fmt.Errorf("service: dislike status count: %w", err)
	}

	isDisliked := false
	if userID > 0 {
		isDisliked, err = s.repo.HasReaction(userID, lt, entityID, ReactionDislike)
		if err != nil {
			return nil, fmt.Errorf("service: dislike status: %w", err)
		}
	}

	return &DislikeStatusResponse{Count: count, IsDisliked: isDisliked}, nil
}

// LikedIDs returns IDs of entities of rawType that the user has liked.
func (s *Service) LikedIDs(userID uint64, rawType string) ([]uint64, error) {
	lt, err := s.parseType(rawType)
	if err != nil {
		return nil, err
	}
	ids, err := s.repo.LikedIDsByUser(userID, lt)
	if err != nil {
		return nil, fmt.Errorf("service: liked ids: %w", err)
	}
	return ids, nil
}

func (s *Service) ensureAccessible(userID uint64, lt LikeableType, entityID uint64) error {
	if lt != TypeVideo {
		return nil
	}
	allowed, err := s.repo.CanAccessVideo(userID, entityID)
	if err != nil {
		return fmt.Errorf("service: check entity access: %w", err)
	}
	if !allowed {
		return ErrEntityNotAccessible
	}
	return nil
}

func (s *Service) parseType(raw string) (LikeableType, error) {
	lt := LikeableType(raw)
	if !validTypes[lt] {
		return "", ErrInvalidType
	}
	return lt, nil
}

package playlists

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

var (
	ErrNotFound      = errors.New("playlist not found")
	ErrForbidden     = errors.New("not authorized to modify this playlist")
	ErrInvalidTitle  = errors.New("title is required and cannot exceed 255 characters")
	ErrVideoNotFound = errors.New("video not found in playlist")
)

// Service provides business logic for playlists.
type Service struct {
	repo *Repository
}

// NewService creates a new playlists Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// Create validates and creates a new playlist.
func (s *Service) Create(userID uint64, req CreatePlaylistRequest) (*PlaylistResponse, error) {
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" || len(req.Title) > 255 {
		return nil, ErrInvalidTitle
	}

	id, err := s.repo.Create(userID, req)
	if err != nil {
		return nil, fmt.Errorf("service: create playlist: %w", err)
	}

	pl, err := s.repo.GetByID(id)
	if err != nil {
		return nil, fmt.Errorf("service: get created playlist: %w", err)
	}

	return toResponse(pl, nil), nil
}

// GetByID returns a playlist by ID along with its videos.
func (s *Service) GetByID(id uint64, viewerID uint64) (*PlaylistResponse, error) {
	pl, err := s.repo.GetByID(id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, ErrNotFound
		}
		return nil, fmt.Errorf("service: get playlist: %w", err)
	}

	// Private playlists are only visible to their owners.
	if !pl.IsPublic && pl.UserID != viewerID {
		return nil, ErrNotFound
	}

	videos, err := s.repo.GetVideos(id)
	if err != nil {
		return nil, fmt.Errorf("service: get playlist videos: %w", err)
	}

	return toResponse(pl, videos), nil
}

// ListByUser returns playlists of a user. includePrivate should be true only for the owner.
func (s *Service) ListByUser(userID, viewerID uint64) ([]PlaylistResponse, error) {
	includePrivate := userID == viewerID
	items, err := s.repo.ListByUser(userID, includePrivate)
	if err != nil {
		return nil, fmt.Errorf("service: list playlists: %w", err)
	}

	resp := make([]PlaylistResponse, 0, len(items))
	for i := range items {
		resp = append(resp, *toResponse(&items[i], nil))
	}
	return resp, nil
}

// Update modifies a playlist's metadata.
func (s *Service) Update(id, userID uint64, req UpdatePlaylistRequest) (*PlaylistResponse, error) {
	if err := s.authorise(id, userID); err != nil {
		return nil, err
	}

	if req.Title != nil {
		*req.Title = strings.TrimSpace(*req.Title)
		if *req.Title == "" || len(*req.Title) > 255 {
			return nil, ErrInvalidTitle
		}
	}

	if err := s.repo.Update(id, req); err != nil {
		return nil, fmt.Errorf("service: update playlist: %w", err)
	}

	pl, err := s.repo.GetByID(id)
	if err != nil {
		return nil, fmt.Errorf("service: get updated playlist: %w", err)
	}

	return toResponse(pl, nil), nil
}

// Delete removes a playlist.
func (s *Service) Delete(id, userID uint64) error {
	if err := s.authorise(id, userID); err != nil {
		return err
	}
	if err := s.repo.Delete(id); err != nil {
		return fmt.Errorf("service: delete playlist: %w", err)
	}
	return nil
}

// AddVideo appends a video to the playlist.
func (s *Service) AddVideo(playlistID, videoID, userID uint64) error {
	if err := s.authorise(playlistID, userID); err != nil {
		return err
	}
	if err := s.repo.AddVideo(playlistID, videoID); err != nil {
		return fmt.Errorf("service: add video: %w", err)
	}
	return nil
}

// RemoveVideo removes a video from the playlist.
func (s *Service) RemoveVideo(playlistID, videoID, userID uint64) error {
	if err := s.authorise(playlistID, userID); err != nil {
		return err
	}
	if err := s.repo.RemoveVideo(playlistID, videoID); err != nil {
		return fmt.Errorf("service: remove video: %w", err)
	}
	return nil
}

// authorise ensures userID is the owner of the playlist.
func (s *Service) authorise(playlistID, userID uint64) error {
	ownerID, err := s.repo.OwnerID(playlistID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("service: authorise playlist: %w", err)
	}
	if ownerID != userID {
		return ErrForbidden
	}
	return nil
}

// toResponse converts a Playlist to a PlaylistResponse.
func toResponse(pl *Playlist, videos []PlaylistVideo) *PlaylistResponse {
	resp := &PlaylistResponse{
		ID:           pl.ID,
		UserID:       pl.UserID,
		Title:        pl.Title,
		Description:  pl.Description,
		ThumbnailURL: pl.ThumbnailURL,
		IsPublic:     pl.IsPublic,
		VideoCount:   pl.VideoCount,
		CreatedAt:    pl.CreatedAt,
	}

	if videos != nil {
		resp.Videos = make([]PlaylistVideoItem, 0, len(videos))
		for _, v := range videos {
			resp.Videos = append(resp.Videos, PlaylistVideoItem{
				VideoID:         v.VideoID,
				PublicUUID:      v.PublicUUID,
				Position:        v.Position,
				Title:           v.Title,
				ThumbnailURL:    v.ThumbnailURL,
				Duration:        v.Duration,
				ViewsCount:      v.ViewsCount,
				AuthorName:      v.AuthorName,
				AuthorIsTrusted: v.AuthorIsTrusted,
			})
		}
	}

	return resp
}

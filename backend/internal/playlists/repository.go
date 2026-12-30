package playlists

import (
	"fmt"

	"github.com/jmoiron/sqlx"
)

// Repository handles database operations for playlists.
type Repository struct {
	db *sqlx.DB
}

// NewRepository creates a new playlists Repository.
func NewRepository(db *sqlx.DB) *Repository {
	return &Repository{db: db}
}

// Create inserts a new playlist and returns its ID.
func (r *Repository) Create(userID uint64, req CreatePlaylistRequest) (uint64, error) {
	isPublic := true
	if req.IsPublic != nil {
		isPublic = *req.IsPublic
	}

	res, err := r.db.Exec(
		`INSERT INTO playlists (user_id, title, description, thumbnail_url, is_public) VALUES (?, ?, ?, ?, ?)`,
		userID, req.Title, req.Description, req.ThumbnailURL, isPublic,
	)
	if err != nil {
		return 0, fmt.Errorf("repo: create playlist: %w", err)
	}

	id, err := res.LastInsertId()
	if err != nil {
		return 0, fmt.Errorf("repo: create playlist last insert id: %w", err)
	}
	return uint64(id), nil
}

// GetByID returns a playlist by ID with its video count.
func (r *Repository) GetByID(id uint64) (*Playlist, error) {
	var p Playlist
	err := r.db.Get(&p, `
		SELECT p.id,p.user_id,p.title,p.description,p.is_public,p.created_at,p.updated_at,
          COALESCE(NULLIF(p.thumbnail_url, ''), (
            SELECT NULLIF(v.thumbnail_url, '') FROM playlist_videos pv2
            JOIN videos v ON v.id=pv2.video_id
            JOIN users u ON u.id=v.user_id
            WHERE pv2.playlist_id=p.id AND v.is_blocked=0 AND v.status='ready' AND v.visibility='public' AND u.is_banned=0
            ORDER BY pv2.position ASC, pv2.added_at ASC LIMIT 1
          ), '') AS thumbnail_url,
          COUNT(pv.video_id) AS video_count
		FROM playlists p
		LEFT JOIN playlist_videos pv ON pv.playlist_id = p.id
		WHERE p.id = ?
		GROUP BY p.id
	`, id)
	if err != nil {
		return nil, fmt.Errorf("repo: get playlist by id: %w", err)
	}
	return &p, nil
}

// GetVideos returns the ordered list of videos in a playlist.
func (r *Repository) GetVideos(playlistID uint64) ([]PlaylistVideo, error) {
	var items []PlaylistVideo
	err := r.db.Select(&items, `
		SELECT
			pv.playlist_id,
			pv.video_id,
			v.public_uuid,
			pv.position,
			pv.added_at,
			v.title,
			v.thumbnail_url,
			v.duration,
			v.views_count,
			COALESCE(u.display_name, u.username, '') AS author_name,
			IF(u.author_status = 'trusted', 1, 0) AS author_is_trusted
		FROM playlist_videos pv
		JOIN videos v ON v.id = pv.video_id
		JOIN users u  ON u.id = v.user_id
		WHERE pv.playlist_id = ? AND v.is_blocked = 0 AND v.status = 'ready' AND v.visibility = 'public' AND u.is_banned = 0
		ORDER BY pv.position ASC, pv.added_at ASC
	`, playlistID)
	if err != nil {
		return nil, fmt.Errorf("repo: get playlist videos: %w", err)
	}
	return items, nil
}

// ListByUser returns all playlists belonging to a user.
func (r *Repository) ListByUser(userID uint64, includePrivate bool) ([]Playlist, error) {
	query := `
		SELECT p.id,p.user_id,p.title,p.description,p.is_public,p.created_at,p.updated_at,
          COALESCE(NULLIF(p.thumbnail_url, ''), (
            SELECT NULLIF(v.thumbnail_url, '') FROM playlist_videos pv2
            JOIN videos v ON v.id=pv2.video_id
            JOIN users u ON u.id=v.user_id
            WHERE pv2.playlist_id=p.id AND v.is_blocked=0 AND v.status='ready' AND v.visibility='public' AND u.is_banned=0
            ORDER BY pv2.position ASC, pv2.added_at ASC LIMIT 1
          ), '') AS thumbnail_url,
          COUNT(pv.video_id) AS video_count
		FROM playlists p
		LEFT JOIN playlist_videos pv ON pv.playlist_id = p.id
		WHERE p.user_id = ?`
	if !includePrivate {
		query += ` AND p.is_public = 1`
	}
	query += ` GROUP BY p.id ORDER BY p.created_at DESC`

	var items []Playlist
	if err := r.db.Select(&items, query, userID); err != nil {
		return nil, fmt.Errorf("repo: list playlists by user: %w", err)
	}
	return items, nil
}

// Update applies non-nil fields from req to the playlist.
func (r *Repository) Update(id uint64, req UpdatePlaylistRequest) error {
	if req.Title == nil && req.Description == nil && req.ThumbnailURL == nil && req.IsPublic == nil {
		return nil
	}

	query := `UPDATE playlists SET updated_at = NOW()`
	args := []interface{}{}

	if req.Title != nil {
		query += `, title = ?`
		args = append(args, *req.Title)
	}
	if req.Description != nil {
		query += `, description = ?`
		args = append(args, *req.Description)
	}
	if req.ThumbnailURL != nil {
		query += `, thumbnail_url = ?`
		args = append(args, *req.ThumbnailURL)
	}
	if req.IsPublic != nil {
		query += `, is_public = ?`
		args = append(args, *req.IsPublic)
	}

	query += ` WHERE id = ?`
	args = append(args, id)

	if _, err := r.db.Exec(query, args...); err != nil {
		return fmt.Errorf("repo: update playlist: %w", err)
	}
	return nil
}

// Delete removes a playlist.
func (r *Repository) Delete(id uint64) error {
	if _, err := r.db.Exec(`DELETE FROM playlists WHERE id = ?`, id); err != nil {
		return fmt.Errorf("repo: delete playlist: %w", err)
	}
	return nil
}

// AddVideo inserts a video at the end of the playlist.
func (r *Repository) AddVideo(playlistID, videoID uint64) error {
	_, err := r.db.Exec(`
		INSERT IGNORE INTO playlist_videos (playlist_id, video_id, position)
		SELECT ?, ?, COALESCE(MAX(position), -1) + 1
		FROM playlist_videos
		WHERE playlist_id = ?
	`, playlistID, videoID, playlistID)
	if err != nil {
		return fmt.Errorf("repo: add video to playlist: %w", err)
	}
	return nil
}

// RemoveVideo removes a video from a playlist.
func (r *Repository) RemoveVideo(playlistID, videoID uint64) error {
	if _, err := r.db.Exec(
		`DELETE FROM playlist_videos WHERE playlist_id = ? AND video_id = ?`,
		playlistID, videoID,
	); err != nil {
		return fmt.Errorf("repo: remove video from playlist: %w", err)
	}
	return nil
}

// OwnerID returns the user_id of the playlist owner.
func (r *Repository) OwnerID(playlistID uint64) (uint64, error) {
	var ownerID uint64
	err := r.db.Get(&ownerID, `SELECT user_id FROM playlists WHERE id = ?`, playlistID)
	if err != nil {
		return 0, fmt.Errorf("repo: get playlist owner: %w", err)
	}
	return ownerID, nil
}

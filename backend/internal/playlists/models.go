package playlists

import "time"

// Playlist represents a row in the playlists table.
type Playlist struct {
	ID           uint64    `db:"id"            json:"id"`
	UserID       uint64    `db:"user_id"       json:"user_id"`
	Title        string    `db:"title"         json:"title"`
	Description  *string   `db:"description"   json:"description"`
	ThumbnailURL string    `db:"thumbnail_url" json:"thumbnail_url"`
	IsPublic     bool      `db:"is_public"     json:"is_public"`
	VideoCount   int       `db:"video_count"   json:"video_count"`
	CreatedAt    time.Time `db:"created_at"    json:"created_at"`
	UpdatedAt    time.Time `db:"updated_at"    json:"updated_at"`
}

// PlaylistVideo represents a video entry inside a playlist.
type PlaylistVideo struct {
	PlaylistID uint64    `db:"playlist_id"`
	VideoID    uint64    `db:"video_id"`
	PublicUUID string    `db:"public_uuid"`
	Position   int       `db:"position"`
	AddedAt    time.Time `db:"added_at"`

	// Joined video fields
	Title           string `db:"title"         json:"title"`
	ThumbnailURL    string `db:"thumbnail_url" json:"thumbnail_url"`
	Duration        string `db:"duration"      json:"duration"`
	ViewsCount      uint64 `db:"views_count"   json:"views_count"`
	AuthorName      string `db:"author_name"       json:"author_name"`
	AuthorIsTrusted bool   `db:"author_is_trusted" json:"author_is_trusted"`
}

// PlaylistVideoItem is the JSON representation of a video inside a playlist.
type PlaylistVideoItem struct {
	VideoID         uint64 `json:"video_id"`
	PublicUUID      string `json:"public_uuid"`
	Position        int    `json:"position"`
	Title           string `json:"title"`
	ThumbnailURL    string `json:"thumbnail_url"`
	Duration        string `json:"duration"`
	ViewsCount      uint64 `json:"views_count"`
	AuthorName      string `json:"author_name"`
	AuthorIsTrusted bool   `json:"author_is_trusted"`
}

// PlaylistResponse is the JSON response for a playlist.
type PlaylistResponse struct {
	ID           uint64              `json:"id"`
	UserID       uint64              `json:"user_id"`
	Title        string              `json:"title"`
	Description  *string             `json:"description"`
	ThumbnailURL string              `json:"thumbnail_url"`
	IsPublic     bool                `json:"is_public"`
	VideoCount   int                 `json:"video_count"`
	CreatedAt    time.Time           `json:"created_at"`
	Videos       []PlaylistVideoItem `json:"videos,omitempty"`
}

// CreatePlaylistRequest is the payload for POST /playlists.
type CreatePlaylistRequest struct {
	Title        string  `json:"title"`
	Description  *string `json:"description"`
	ThumbnailURL string  `json:"thumbnail_url"`
	IsPublic     *bool   `json:"is_public"`
}

// UpdatePlaylistRequest is the payload for PATCH /playlists/:id.
type UpdatePlaylistRequest struct {
	Title        *string `json:"title"`
	Description  *string `json:"description"`
	ThumbnailURL *string `json:"thumbnail_url"`
	IsPublic     *bool   `json:"is_public"`
}

// AddVideoRequest is the payload for POST /playlists/:id/videos.
type AddVideoRequest struct {
	VideoID uint64 `json:"video_id"`
}

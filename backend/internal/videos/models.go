package videos

import "time"

// Video represents a row in the videos table.
type Video struct {
	ID               uint64     `db:"id" json:"id"`
	PublicUUID       string     `db:"public_uuid" json:"public_uuid"`
	UserID           uint64     `db:"user_id" json:"user_id"`
	Title            string     `db:"title" json:"title"`
	Description      *string    `db:"description" json:"description"`
	VideoURL         string     `db:"video_url" json:"video_url"`
	ThumbnailURL     string     `db:"thumbnail_url" json:"thumbnail_url"`
	Duration         string     `db:"duration" json:"duration"`
	ViewsCount       uint64     `db:"views_count" json:"views_count"`
	Status           string     `db:"status" json:"status"`
	Visibility       string     `db:"visibility" json:"visibility"`
	AgeRating        string     `db:"age_rating" json:"age_rating"`
	SeriesTitle      string     `db:"series_title" json:"series_title"`
	SeasonNumber     int        `db:"season_number" json:"season_number"`
	EpisodeNumber    int        `db:"episode_number" json:"episode_number"`
	ModerationReason string     `db:"moderation_reason" json:"moderation_reason"`
	ModeratedAt      *time.Time `db:"moderated_at" json:"moderated_at,omitempty"`
	CreatedAt        time.Time  `db:"created_at" json:"created_at"`
	UpdatedAt        time.Time  `db:"updated_at" json:"updated_at"`
}

// AuthorSummary represents the public info of a video author.
type AuthorSummary struct {
	ID          uint64  `json:"id"`
	Username    *string `json:"username"`
	DisplayName string  `json:"display_name"`
	AvatarURL   string  `json:"avatar_url"`
	IsTrusted   bool    `json:"is_trusted"`
}

// VideoWithAuthor represents a video joined with user details.
type VideoWithAuthor struct {
	Video
	AuthorUsername    *string `db:"author_username"`
	AuthorDisplayName string  `db:"author_display_name"`
	AuthorAvatarURL   string  `db:"author_avatar_url"`
	AuthorIsTrusted   bool    `db:"author_is_trusted"`
}

// CreateVideoRequest is the payload for POST /api/v1/videos.
type CreateVideoRequest struct {
	Title        string  `json:"title"`
	Description  *string `json:"description"`
	VideoURL     string  `json:"video_url"`
	ThumbnailURL string  `json:"thumbnail_url"`
	Duration     string  `json:"duration"`
	Visibility   string  `json:"visibility"`
	AgeRating    string  `json:"age_rating"`
	SeriesTitle  string  `json:"series_title"`
	SeasonNumber int     `json:"season_number"`
	EpisodeNumber int    `json:"episode_number"`
}

type UpdateVideoVisibilityRequest struct {
	Visibility string `json:"visibility"`
}

type UpdateVideoDetailsRequest struct {
	Title        string  `json:"title"`
	Description  string  `json:"description"`
	ThumbnailURL *string `json:"thumbnail_url,omitempty"`
	AgeRating    string  `json:"age_rating"`
	SeriesTitle  string  `json:"series_title"`
	SeasonNumber int     `json:"season_number"`
	EpisodeNumber int    `json:"episode_number"`
}

// VideoResponse is the JSON representation returned to clients.
type VideoResponse struct {
	ID               uint64            `json:"id"`
	PublicUUID       string            `json:"public_uuid"`
	Title            string            `json:"title"`
	Description      *string           `json:"description"`
	VideoURL         string            `json:"video_url"`
	StreamURL        string            `json:"stream_url,omitempty"`
	QualityURLs      map[string]string `json:"quality_urls,omitempty"`
	PreviewURLs      map[string]string `json:"preview_urls,omitempty"`
	ThumbnailURL     string            `json:"thumbnail_url"`
	Duration         string            `json:"duration"`
	ViewsCount       uint64            `json:"views_count"`
	Status           string            `json:"status"`
	Visibility       string            `json:"visibility"`
	AgeRating        string            `json:"age_rating"`
	SeriesTitle      string            `json:"series_title"`
	SeasonNumber     int               `json:"season_number"`
	EpisodeNumber    int               `json:"episode_number"`
	ModerationReason string            `json:"moderation_reason"`
	ModeratedAt      *time.Time        `json:"moderated_at,omitempty"`
	CreatedAt        time.Time         `json:"created_at"`
	Author           AuthorSummary     `json:"author"`
}

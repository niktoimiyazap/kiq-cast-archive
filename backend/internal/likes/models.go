package likes

import "time"

// LikeableType is the type of entity that can be liked.
type LikeableType string

const (
	TypeEpisode LikeableType = "episode"
	TypePodcast LikeableType = "podcast"
	TypeComment LikeableType = "comment"
	TypeVideo   LikeableType = "video"
)

type Reaction string

const (
	ReactionLike    Reaction = "like"
	ReactionDislike Reaction = "dislike"
)

// Like represents a reaction row in the likes table.
type Like struct {
	ID           uint64       `db:"id"`
	UserID       uint64       `db:"user_id"`
	LikeableType LikeableType `db:"likeable_type"`
	LikeableID   uint64       `db:"likeable_id"`
	Reaction     Reaction     `db:"reaction"`
	CreatedAt    time.Time    `db:"created_at"`
}

// ---------------------------------------------------------------------------
// Request / Response DTOs
// ---------------------------------------------------------------------------

// ToggleRequest is the body for POST and DELETE /likes/:type/:id.
// (type and id come from URL params, no body needed — kept for future use)

// StatusResponse is returned by GET /likes/:type/:id.
type StatusResponse struct {
	Count   int64 `json:"count"`
	IsLiked bool  `json:"is_liked"`
}

type DislikeStatusResponse struct {
	Count      int64 `json:"count"`
	IsDisliked bool  `json:"is_disliked"`
}

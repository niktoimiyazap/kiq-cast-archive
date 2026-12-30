package follows

import "time"

// Follow represents a user following relationship.
type Follow struct {
	FollowerID uint64    `db:"follower_id"`
	FollowedID uint64    `db:"followed_id"`
	CreatedAt  time.Time `db:"created_at"`
}

// UserFollowItem represents user summary in followers/following list.
type UserFollowItem struct {
	ID          uint64  `db:"id" json:"id"`
	Username    *string `db:"username" json:"username"`
	DisplayName string  `db:"display_name" json:"display_name"`
	AvatarURL   string  `db:"avatar_url" json:"avatar_url"`
	Bio         *string `db:"bio" json:"bio"`
	IsTrusted   bool    `db:"is_trusted" json:"is_trusted"`
	IsFollowing bool    `db:"is_following" json:"is_following"` // for the viewing user
}

// FollowStatusResponse contains follower counts and relationship flags.
type FollowStatusResponse struct {
	FollowersCount int64 `json:"followers_count"`
	FollowingCount int64 `json:"following_count"`
	IsFollowing    bool  `json:"is_following"`
	IsFollowedBy   bool  `json:"is_followed_by"`
}

// FollowListResponse is a paginated list of users.
type FollowListResponse struct {
	Items      []UserFollowItem `json:"items"`
	TotalCount int64            `json:"total_count"`
	Page       int              `json:"page"`
	Limit      int              `json:"limit"`
}

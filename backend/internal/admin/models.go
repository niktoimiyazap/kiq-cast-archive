package admin

import "time"

type AdminLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AdminLoginResponse struct {
	AccessToken  string        `json:"access_token"`
	RefreshToken string        `json:"refresh_token,omitempty"`
	ExpiresIn    int           `json:"expires_in"`
	User         AdminUserItem `json:"user"`
}

type AdminStats struct {
	TotalUsers    int64 `json:"total_users"`
	TotalAdmins   int64 `json:"total_admins"`
	BannedUsers   int64 `json:"banned_users"`
	TotalVideos   int64 `json:"total_videos"`
	TotalViews    int64 `json:"total_views"`
	PendingVideos int64 `json:"pending_videos"`
}

type AdminUserItem struct {
	ID           uint64    `db:"id" json:"id"`
	Email        string    `db:"email" json:"email"`
	Username     *string   `db:"username" json:"username"`
	DisplayName  string    `db:"display_name" json:"display_name"`
	AvatarURL    string    `db:"avatar_url" json:"avatar_url"`
	Role         string    `db:"role" json:"role"`
	IsBanned     bool      `db:"is_banned" json:"is_banned"`
	IsVerified   bool      `db:"is_verified" json:"is_verified"`
	AuthorStatus string    `db:"author_status" json:"author_status"`
	TrustedAt    *time.Time `db:"trusted_at" json:"trusted_at,omitempty"`
	IsTrusted    bool      `db:"is_trusted" json:"is_trusted"`
	VideoCount   int64     `db:"video_count" json:"video_count"`
	CreatedAt    time.Time `db:"created_at" json:"created_at"`
}

type AdminVideoItem struct {
	IsBlocked        bool       `db:"is_blocked" json:"is_blocked"`
	BlockReason      string     `db:"block_reason" json:"block_reason"`
	Status           string     `db:"status" json:"status"`
	Visibility       string     `db:"visibility" json:"visibility"`
	ModerationReason string     `db:"moderation_reason" json:"moderation_reason"`
	ModeratedAt      *time.Time `db:"moderated_at" json:"moderated_at,omitempty"`
	ID               uint64     `db:"id" json:"id"`
	UserID           uint64     `db:"user_id" json:"user_id"`
	Title            string     `db:"title" json:"title"`
	Description      *string    `db:"description" json:"description"`
	VideoURL         string     `db:"video_url" json:"video_url"`
	ThumbnailURL     string     `db:"thumbnail_url" json:"thumbnail_url"`
	Duration         string     `db:"duration" json:"duration"`
	ViewsCount       uint64     `db:"views_count" json:"views_count"`
	CreatedAt        time.Time  `db:"created_at" json:"created_at"`
	AuthorName       string     `db:"author_name" json:"author_name"`
	AuthorEmail      string     `db:"author_email" json:"author_email"`
	AuthorIsTrusted  bool       `db:"author_is_trusted" json:"author_is_trusted"`
}

type CreateAdminRequest struct {
	Email       string `json:"email"`
	Username    string `json:"username"`
	DisplayName string `json:"display_name"`
	Password    string `json:"password"`
}

type SetRoleRequest struct {
	Role string `json:"role"`
}

type ReviewVideoRequest struct {
	Decision string `json:"decision"`
	Reason   string `json:"reason"`
}

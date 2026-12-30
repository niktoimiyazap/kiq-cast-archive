package users

import "time"

// ChannelLink is a public external link shown on the channel.
type ChannelLink struct {
	Kind  string `json:"kind"`
	Title string `json:"title"`
	URL   string `json:"url"`
}

// User represents a user row in the database with profile information.
type User struct {
	ID                  uint64     `db:"id" json:"id"`
	Email               string     `db:"email" json:"email"`
	PasswordHash        string     `db:"password_hash" json:"-"`
	Username            *string    `db:"username" json:"username"`
	DisplayName         string     `db:"display_name" json:"display_name"`
	Bio                 *string    `db:"bio" json:"bio"`
	AvatarURL           string     `db:"avatar_url" json:"avatar_url"`
	BannerURL           string     `db:"banner_url" json:"banner_url"`
	YouTubeURL          string     `db:"youtube_url" json:"youtube_url"`
	TelegramURL         string     `db:"telegram_url" json:"telegram_url"`
	SocialLinksJSON     *string    `db:"social_links" json:"-"`
	IsVerified          bool       `db:"is_verified" json:"is_verified"`
	Role                string     `db:"role" json:"role"`
	IsBanned            bool       `db:"is_banned" json:"is_banned"`
	AuthorStatus        string     `db:"author_status" json:"author_status"`
	AuthorSetupComplete bool       `db:"author_setup_complete" json:"author_setup_complete"`
	TrustedAt           *time.Time `db:"trusted_at" json:"trusted_at,omitempty"`
	CreatedAt           time.Time  `db:"created_at" json:"created_at"`
	UpdatedAt           time.Time  `db:"updated_at" json:"updated_at"`
}

// ---------------------------------------------------------------------------
// Request / Response DTOs
// ---------------------------------------------------------------------------

// UpdateProfileRequest is the body for PATCH /users/me.
type UpdateProfileRequest struct {
	Username    *string        `json:"username"`
	DisplayName *string        `json:"display_name"`
	Bio         *string        `json:"bio"`
	AvatarURL   *string        `json:"avatar_url"`
	BannerURL   *string        `json:"banner_url"`
	YouTubeURL  *string        `json:"youtube_url"`
	TelegramURL *string        `json:"telegram_url"`
	SocialLinks *[]ChannelLink `json:"social_links"`
}

// ChangePasswordRequest is the body for PUT /users/me/password.
type ChangePasswordRequest struct {
	OldPassword string `json:"old_password"`
	NewPassword string `json:"new_password"`
}

// PublicProfileResponse is returned by GET /users/:id or GET /users/by-username/:username.
type PublicProfileResponse struct {
	ID           uint64        `json:"id"`
	Username     *string       `json:"username"`
	DisplayName  string        `json:"display_name"`
	Bio          *string       `json:"bio"`
	AvatarURL    string        `json:"avatar_url"`
	BannerURL    string        `json:"banner_url"`
	YouTubeURL   string        `json:"youtube_url"`
	TelegramURL  string        `json:"telegram_url"`
	SocialLinks  []ChannelLink `json:"social_links"`
	AuthorStatus string        `json:"author_status"`
	IsTrusted    bool          `json:"is_trusted"`
	CreatedAt    time.Time     `json:"created_at"`
}

// AuthorListItem is a compact public author entry for discovery surfaces.
type AuthorListItem struct {
	ID          uint64  `db:"id" json:"id"`
	Username    *string `db:"username" json:"username"`
	DisplayName string  `db:"display_name" json:"display_name"`
	AvatarURL   string  `db:"avatar_url" json:"avatar_url"`
	Bio         *string `db:"bio" json:"bio"`
	IsTrusted   bool    `db:"is_trusted" json:"is_trusted"`
}

// MeProfileResponse is returned by GET /users/me.
type MeProfileResponse struct {
	ID                  uint64        `json:"id"`
	Email               string        `json:"email"`
	Username            *string       `json:"username"`
	DisplayName         string        `json:"display_name"`
	Bio                 *string       `json:"bio"`
	AvatarURL           string        `json:"avatar_url"`
	BannerURL           string        `json:"banner_url"`
	YouTubeURL          string        `json:"youtube_url"`
	TelegramURL         string        `json:"telegram_url"`
	SocialLinks         []ChannelLink `json:"social_links"`
	IsVerified          bool          `json:"is_verified"`
	Role                string        `json:"role"`
	IsBanned            bool          `json:"is_banned"`
	AuthorStatus        string        `json:"author_status"`
	AuthorSetupComplete bool          `json:"author_setup_complete"`
	IsTrusted           bool          `json:"is_trusted"`
	TrustedUntil        *time.Time    `json:"trusted_until,omitempty"`
	CreatedAt           time.Time     `json:"created_at"`
	UpdatedAt           time.Time     `json:"updated_at"`
}

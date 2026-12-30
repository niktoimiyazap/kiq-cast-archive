package trust

import "time"

type RedeemTrustedCodeRequest struct {
	Code string `json:"code"`
}

type CreateTrustedCodeRequest struct {
	Label         string `json:"label"`
	ExpiresInDays int    `json:"expires_in_days"`
}

type UpdateTrustedCodeRequest struct {
	Label         string `json:"label"`
	ExpiresInDays int    `json:"expires_in_days"`
}

type TrustedCode struct {
	ID         uint64     `db:"id" json:"id"`
	CodePrefix string     `db:"code_prefix" json:"code_prefix"`
	Label      string     `db:"label" json:"label"`
	CreatedBy  uint64     `db:"created_by" json:"created_by"`
	CreatedAt  time.Time  `db:"created_at" json:"created_at"`
	ExpiresAt  *time.Time `db:"expires_at" json:"expires_at,omitempty"`
	UsedBy     *uint64    `db:"used_by" json:"used_by,omitempty"`
	UsedAt     *time.Time `db:"used_at" json:"used_at,omitempty"`
	RevokedAt  *time.Time `db:"revoked_at" json:"revoked_at,omitempty"`
}

type CreateTrustedCodeResponse struct {
	TrustedCode
	Code string `json:"code"`
}

type CreateTrustedApplicationRequest struct {
	About           string   `json:"about"`
	OriginalContent bool     `json:"original_content"`
	AgreesRules     bool     `json:"agrees_rules"`
	VideoIDs        []uint64 `json:"video_ids"`
}

type ReviewTrustedApplicationRequest struct {
	Note string `json:"note"`
}

type TrustedApplicationVideo struct {
	ID           uint64 `db:"id" json:"id"`
	Title        string `db:"title" json:"title"`
	ThumbnailURL string `db:"thumbnail_url" json:"thumbnail_url"`
	VideoURL     string `db:"video_url" json:"video_url"`
	Duration     string `db:"duration" json:"duration"`
	Status       string `db:"status" json:"status"`
	Visibility   string `db:"visibility" json:"visibility"`
}

type TrustedApplication struct {
	ID              uint64                    `db:"id" json:"id"`
	UserID          uint64                    `db:"user_id" json:"user_id"`
	About           string                    `db:"about" json:"about"`
	OriginalContent bool                      `db:"original_content" json:"original_content"`
	AgreesRules     bool                      `db:"agrees_rules" json:"agrees_rules"`
	ReviewVideo1ID  *uint64                   `db:"review_video_1_id" json:"-"`
	ReviewVideo2ID  *uint64                   `db:"review_video_2_id" json:"-"`
	ReviewVideos    []TrustedApplicationVideo `json:"review_videos"`
	Status          string                    `db:"status" json:"status"`
	CreatedAt       time.Time                 `db:"created_at" json:"created_at"`
	ReviewedBy      *uint64                   `db:"reviewed_by" json:"reviewed_by,omitempty"`
	ReviewedAt      *time.Time                `db:"reviewed_at" json:"reviewed_at,omitempty"`
	ReviewNote      string                    `db:"review_note" json:"review_note"`
	DisplayName     string                    `db:"display_name" json:"display_name"`
	Username        *string                   `db:"username" json:"username,omitempty"`
	Email           string                    `db:"email" json:"email"`
	AvatarURL       string                    `db:"avatar_url" json:"avatar_url"`
}

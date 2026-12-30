package uploads

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"image"
	_ "image/gif"
	"image/jpeg"
	"image/png"
	"net/http"
	"os"
	"os/exec"
	"context"
	"path/filepath"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/jmoiron/sqlx"
	"github.com/kiq_cast/backend/internal/middleware"
	xdraw "golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	MaxImageSize = 10 * 1024 * 1024  // 10 MB
	MaxVideoSize = 500 * 1024 * 1024 // 500 MB
)

var allowedImageExts = map[string]bool{
	".jpg":  true,
	".jpeg": true,
	".png":  true,
	".webp": true,
	".gif":  true,
}

var allowedVideoExts = map[string]bool{
	".mp4":  true,
	".webm": true,
}

// Handler handles file uploads for avatars, banners, and videos.
type Handler struct {
	baseUploadDir string
	db            *sqlx.DB
}

// NewHandler creates a new Uploads Handler and ensures subdirectories exist.
func NewHandler(baseUploadDir string, db *sqlx.DB) (*Handler, error) {
	if baseUploadDir == "" {
		baseUploadDir = "./uploads"
	}

	imagesDir := filepath.Join(baseUploadDir, "images")
	avatarsDir := filepath.Join(baseUploadDir, "avatars")
	videosDir := filepath.Join(baseUploadDir, "videos")
	compressedDir := filepath.Join(baseUploadDir, "videos", "compressed")

	for _, dir := range []string{imagesDir, avatarsDir, videosDir, compressedDir} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, fmt.Errorf("uploads: mkdir %s: %w", dir, err)
		}
	}

	return &Handler{baseUploadDir: baseUploadDir, db: db}, nil
}

// RegisterRoutes registers upload endpoints on the Fiber router.
func (h *Handler) RegisterRoutes(router fiber.Router, authMiddleware fiber.Handler) {
	group := router.Group("/uploads")
	group.Post("/image", authMiddleware, h.UploadImage)
	group.Post("/avatar", authMiddleware, h.UploadAvatar)
	group.Post("/video", authMiddleware, h.UploadVideo)
	group.Get("/video-draft", authMiddleware, h.GetDraftVideo)
}

// GetDraftVideo returns an uploaded-but-unpublished video only to its owner.
func (h *Handler) GetDraftVideo(c *fiber.Ctx) error {
	publicURL := strings.TrimSpace(c.Query("url"))
	if !strings.HasPrefix(publicURL, "/uploads/videos/") || strings.ContainsAny(publicURL, "\\%") {
		return fiber.ErrNotFound
	}

	fileName := filepath.Base(publicURL)
	if fileName == "." || fileName == string(filepath.Separator) || !allowedVideoExts[strings.ToLower(filepath.Ext(fileName))] {
		return fiber.ErrNotFound
	}

	var owned bool
	if err := h.db.Get(&owned, `SELECT EXISTS(SELECT 1 FROM media_uploads WHERE url = ? AND user_id = ?)`, publicURL, middleware.UserIDFromCtx(c)); err != nil {
		return err
	}
	if !owned {
		return fiber.ErrNotFound
	}

	targetPath := filepath.Join(h.baseUploadDir, "videos", fileName)
	if _, err := os.Stat(targetPath); err != nil {
		if os.IsNotExist(err) {
			return fiber.ErrNotFound
		}
		return err
	}

	c.Set("Cache-Control", "no-store")
	return c.SendFile(targetPath)
}

// UploadImage handles image uploads (avatar, banner, video poster).
func (h *Handler) UploadImage(c *fiber.Ctx) error {
	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("image")
	}
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "missing image file in multipart form",
		})
	}

	if file.Size > MaxImageSize {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "image file exceeds maximum size of 10MB",
		})
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedImageExts[ext] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "unsupported image type; allowed: jpg, jpeg, png, webp, gif",
		})
	}
	src, err := file.Open()
	if err != nil {
		return err
	}
	header := make([]byte, 512)
	n, _ := src.Read(header)
	src.Close()
	if !strings.HasPrefix(http.DetectContentType(header[:n]), "image/") {
		return fiber.NewError(400, "file is not a supported image")
	}

	fileName := fmt.Sprintf("img_%d_%s%s", time.Now().UnixNano(), randomHex(6), ext)
	targetPath := filepath.Join(h.baseUploadDir, "images", fileName)

	if err := c.SaveFile(file, targetPath); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to save image file",
		})
	}

	publicURL := fmt.Sprintf("/uploads/images/%s", fileName)
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"url": publicURL,
	})
}

// UploadAvatar crops an uploaded image to a square and stores responsive variants.
func (h *Handler) UploadAvatar(c *fiber.Ctx) error {
	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("image")
	}
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "missing avatar file in multipart form"})
	}
	if file.Size > MaxImageSize {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "avatar file exceeds maximum size of 10MB"})
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedImageExts[ext] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "unsupported avatar type; allowed: jpg, jpeg, png, webp, gif"})
	}

	src, err := file.Open()
	if err != nil {
		return err
	}
	config, _, err := image.DecodeConfig(src)
	_ = src.Close()
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "file is not a supported image")
	}
	if config.Width <= 0 || config.Height <= 0 || config.Width > 12000 || config.Height > 12000 || int64(config.Width)*int64(config.Height) > 64_000_000 {
		return fiber.NewError(fiber.StatusBadRequest, "avatar dimensions are too large")
	}

	src, err = file.Open()
	if err != nil {
		return err
	}
	decoded, _, err := image.Decode(src)
	_ = src.Close()
	if err != nil {
		return fiber.NewError(fiber.StatusBadRequest, "failed to decode avatar image")
	}

	bounds := decoded.Bounds()
	side := bounds.Dx()
	if bounds.Dy() < side {
		side = bounds.Dy()
	}
	x0 := bounds.Min.X + (bounds.Dx()-side)/2
	y0 := bounds.Min.Y + (bounds.Dy()-side)/2
	crop := image.NewNRGBA(image.Rect(0, 0, side, side))
	xdraw.Draw(crop, crop.Bounds(), decoded, image.Pt(x0, y0), xdraw.Src)

	baseName := fmt.Sprintf("avatar_%d_%s", time.Now().UnixNano(), randomHex(6))
	avatarDir := filepath.Join(h.baseUploadDir, "avatars")
	variants := map[string]string{}
	written := make([]string, 0, 4)
	transparent := !crop.Opaque()
	sizes := []int{512, 256, 128, 64}

	for _, size := range sizes {
		dst := image.NewNRGBA(image.Rect(0, 0, size, size))
		xdraw.CatmullRom.Scale(dst, dst.Bounds(), crop, crop.Bounds(), xdraw.Over, nil)

		extOut := ".jpg"
		if transparent {
			extOut = ".png"
		}
		fileName := fmt.Sprintf("%s_%d%s", baseName, size, extOut)
		targetPath := filepath.Join(avatarDir, fileName)
		out, err := os.Create(targetPath)
		if err != nil {
			removeFiles(written)
			return err
		}

		if transparent {
			err = png.Encode(out, dst)
		} else {
			quality := 82
			if size <= 128 {
				quality = 78
			}
			err = jpeg.Encode(out, dst, &jpeg.Options{Quality: quality})
		}
		closeErr := out.Close()
		if err == nil {
			err = closeErr
		}
		if err != nil {
			_ = os.Remove(targetPath)
			removeFiles(written)
			return err
		}

		written = append(written, targetPath)
		variants[fmt.Sprintf("%d", size)] = fmt.Sprintf("/uploads/avatars/%s", fileName)
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"url":      variants["256"],
		"variants": variants,
	})
}

// UploadVideo handles video uploads.
// Browser-compatible originals are served directly; encoding is not scheduled.
func (h *Handler) UploadVideo(c *fiber.Ctx) error {
	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("video")
	}
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "missing video file in multipart form",
		})
	}

	if file.Size > MaxVideoSize {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "video file exceeds maximum size of 500MB",
		})
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedVideoExts[ext] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "unsupported video type; allowed: mp4, webm",
		})
	}
	src, err := file.Open()
	if err != nil {
		return err
	}
	header := make([]byte, 512)
	n, _ := src.Read(header)
	src.Close()
	mime := http.DetectContentType(header[:n])
	if mime != "video/mp4" && mime != "video/webm" {
		return fiber.NewError(400, "file must contain MP4 or WebM video")
	}

	baseName := fmt.Sprintf("vid_%d_%s", time.Now().UnixNano(), randomHex(6))
	fileName := baseName + ext
	targetPath := filepath.Join(h.baseUploadDir, "videos", fileName)

	if err := c.SaveFile(file, targetPath); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "failed to save video file",
		})
	}

	// Put the MP4 moov atom before media samples for Safari progressive playback.
	// Stream-copy only: the original codec/quality is unchanged.
	if ext == ".mp4" {
		fastPath := filepath.Join(h.baseUploadDir, "videos", baseName+".fast.mp4")
		fastCtx, fastCancel := context.WithTimeout(context.Background(), 25*time.Second)
		fastCmd := exec.CommandContext(fastCtx, "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", targetPath, "-map", "0", "-c", "copy", "-movflags", "+faststart", fastPath)
		if fastCmd.Run() == nil {
			if err := os.Rename(fastPath, targetPath); err != nil { _ = os.Remove(fastPath) }
		} else { _ = os.Remove(fastPath) }
		fastCancel()
	}

	// Generate an actual video frame; never reuse a generic placeholder.
	thumbURL := ""
	thumbName := baseName + ".jpg"
	thumbPath := filepath.Join(h.baseUploadDir, "images", thumbName)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-ss", "1", "-i", targetPath, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", thumbPath)
	if cmd.Run() == nil {
		thumbURL = "/uploads/images/" + thumbName
	} else {
		_ = os.Remove(thumbPath)
	}

	publicURL := fmt.Sprintf("/uploads/videos/%s", fileName)
	if _, err := h.db.Exec(`INSERT INTO media_uploads (url, user_id) VALUES (?, ?)`, publicURL, middleware.UserIDFromCtx(c)); err != nil {
		_ = os.Remove(targetPath)
		return err
	}

	// Encoding never blocks the upload response. The original remains the fallback.
	go createPreviewVariants(h.baseUploadDir,fileName)
	processMediaAsync(h.baseUploadDir,fileName)

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"url":        publicURL,
		"processing": false,
		"thumbnail_url": thumbURL,
	})
}

func removeFiles(paths []string) {
	for _, path := range paths {
		_ = os.Remove(path)
	}
}

func randomHex(bytesLen int) string {
	b := make([]byte, bytesLen)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

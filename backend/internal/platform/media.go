package platform

import (
	"fmt"
	"io"
	"mime"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/kiq_cast/backend/internal/middleware"
)

type fileSection struct {
	io.Reader
	io.Closer
}

// ServeVideo streams without a persistent file cache, so moderation and deletion
// work on Windows too. Fiber closes the stream after each response.
func (h *Handler) ServeVideo(directory string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if err := h.checkMedia(c); err != nil {
			return err
		}
		relative := strings.TrimPrefix(c.Path(), "/uploads/videos/")
		if relative == c.Path() || strings.ContainsAny(relative, "/\\") {
			return fiber.ErrNotFound
		}
		return serveVideoFile(c, directory, relative)
	}
}

// ServeOwnedVideo streams a private video only to its owner.
func (h *Handler) ServeOwnedVideo(directory string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		id, err := strconv.ParseUint(c.Params("id"), 10, 64)
		if err != nil || id == 0 {
			return fiber.ErrNotFound
		}
		userID := middleware.UserIDFromCtx(c)
		if userID == 0 {
			return fiber.ErrUnauthorized
		}

		var videoURL string
		err = h.db.Get(&videoURL, `
			SELECT video_url
			FROM videos
			WHERE id = ?
			  AND user_id = ?
			  AND is_blocked = 0
			  AND status = 'ready'
			  AND visibility = 'private'
			LIMIT 1
		`, id, userID)
		if err != nil {
			return fiber.ErrNotFound
		}

		const prefix = "/uploads/videos/"
		if !strings.HasPrefix(videoURL, prefix) {
			return fiber.ErrNotFound
		}
		relative := strings.TrimPrefix(videoURL, prefix)
		if relative == "" || strings.ContainsAny(relative, "/\\") || relative != filepath.Base(relative) {
			return fiber.ErrNotFound
		}
		return serveVideoFile(c, directory, relative)
	}
}

func serveVideoFile(c *fiber.Ctx, directory, relative string) error {
	file, err := os.Open(filepath.Join(directory, relative))
	if err != nil {
		return fiber.ErrNotFound
	}
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		file.Close()
		return fiber.ErrNotFound
	}
	size := info.Size()
	start, end, partial, err := byteRange(c.Get("Range"), size)
	if err != nil {
		file.Close()
		c.Set("Content-Range", fmt.Sprintf("bytes */%d", size))
		return fiber.NewError(416, "invalid byte range")
	}
	c.Set("Accept-Ranges", "bytes")
	c.Set("Content-Type", mime.TypeByExtension(filepath.Ext(relative)))
	c.Set("Cache-Control", "no-store")
	if partial {
		c.Status(206)
		c.Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", start, end, size))
	}
	length := end - start + 1
	if c.Method() == fiber.MethodHead {
		file.Close()
		c.Set("Content-Length", strconv.FormatInt(length, 10))
		return nil
	}
	c.Context().SetBodyStream(fileSection{Reader: io.NewSectionReader(file, start, length), Closer: file}, int(length))
	return nil
}

func byteRange(value string, size int64) (start, end int64, partial bool, err error) {
	end = size - 1
	if value == "" {
		return
	}
	partial = true
	invalid := func() (int64, int64, bool, error) { return 0, 0, false, fmt.Errorf("invalid range") }
	if !strings.HasPrefix(value, "bytes=") || strings.Contains(value, ",") {
		return invalid()
	}
	parts := strings.SplitN(strings.TrimPrefix(value, "bytes="), "-", 2)
	if len(parts) != 2 || size == 0 {
		return invalid()
	}
	if parts[0] == "" {
		suffix, parseErr := strconv.ParseInt(parts[1], 10, 64)
		if parseErr != nil || suffix <= 0 {
			return invalid()
		}
		if suffix < size {
			start = size - suffix
		}
	} else {
		start, err = strconv.ParseInt(parts[0], 10, 64)
		if err != nil || start < 0 || start >= size {
			return invalid()
		}
		if parts[1] != "" {
			end, err = strconv.ParseInt(parts[1], 10, 64)
			if err != nil || end < start {
				return invalid()
			}
			if end >= size {
				end = size - 1
			}
		}
	}
	return
}

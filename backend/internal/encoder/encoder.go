// Package encoder provides a thin wrapper around ffmpeg for video compression.
// It requires ffmpeg to be installed and available in PATH.
package encoder

import (
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// Preset defines the output quality.
type Preset struct {
	Name   string // e.g. "720p"
	Scale  string // e.g. "-1:720"
	CRF    string // e.g. "23" (lower = better quality, larger file)
	Preset string // ffmpeg preset: ultrafast, fast, medium, slow
}

// DefaultPresets provides standard quality presets.
var DefaultPresets = []Preset{
	{Name: "1080p", Scale: "-1:1080", CRF: "22", Preset: "fast"},
	{Name: "720p", Scale: "-1:720", CRF: "23", Preset: "fast"},
	{Name: "480p", Scale: "-1:480", CRF: "26", Preset: "medium"},
	{Name: "360p", Scale: "-1:360", CRF: "28", Preset: "medium"},
}

// Encoder wraps ffmpeg invocations.
type Encoder struct {
	ffmpegPath string
}

// New creates a new Encoder. ffmpegPath can be "ffmpeg" to use system PATH.
func New(ffmpegPath string) *Encoder {
	if ffmpegPath == "" {
		ffmpegPath = "ffmpeg"
	}
	return &Encoder{ffmpegPath: ffmpegPath}
}

// Available returns true if ffmpeg is accessible.
func (e *Encoder) Available() bool {
	_, err := exec.LookPath(e.ffmpegPath)
	return err == nil
}

// EncodeResult holds the output paths for each quality level.
type EncodeResult struct {
	Outputs map[string]string // preset name → output file path
}

// CompressAsync runs video compression in a background goroutine.
// onDone is called with the result (or error) when encoding finishes.
// inputPath: path to the original uploaded video.
// outputDir: directory where compressed files will be written.
func (e *Encoder) CompressAsync(inputPath, outputDir string, presets []Preset, onDone func(result *EncodeResult, err error)) {
	go func() {
		result, err := e.compress(inputPath, outputDir, presets)
		if err != nil {
			log.Printf("encoder: compression failed for %s: %v", inputPath, err)
		}
		if onDone != nil {
			onDone(result, err)
		}
	}()
}

// compress performs the actual ffmpeg encoding.
func (e *Encoder) compress(inputPath, outputDir string, presets []Preset) (*EncodeResult, error) {
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return nil, fmt.Errorf("encoder: create output dir: %w", err)
	}

	result := &EncodeResult{Outputs: make(map[string]string)}
	baseName := strings.TrimSuffix(filepath.Base(inputPath), filepath.Ext(inputPath))

	for _, p := range presets {
		outFile := filepath.Join(outputDir, fmt.Sprintf("%s_%s.mp4", baseName, p.Name))

		args := []string{
			"-y",                // overwrite output
			"-i", inputPath,     // input
			"-vf", fmt.Sprintf("scale=%s", p.Scale), // scale filter
			"-c:v", "libx264",   // video codec
			"-crf", p.CRF,       // quality
			"-preset", p.Preset, // encoding speed
			"-c:a", "aac",       // audio codec
			"-b:a", "128k",      // audio bitrate
			"-movflags", "+faststart", // web-friendly
			outFile,
		}

		cmd := exec.Command(e.ffmpegPath, args...)
		if out, err := cmd.CombinedOutput(); err != nil {
			return nil, fmt.Errorf("encoder: ffmpeg [%s]: %w\nffmpeg output:\n%s", p.Name, err, string(out))
		}

		result.Outputs[p.Name] = outFile
		log.Printf("encoder: compressed %s → %s", filepath.Base(inputPath), filepath.Base(outFile))
	}

	return result, nil
}

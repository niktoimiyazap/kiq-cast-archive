package platform

import (
 "fmt"
 "os"
 "path/filepath"
 "strings"

 "github.com/gofiber/fiber/v2"
)

// ServeHLS enforces exactly the same public/unlisted moderation gate as originals.
// Private videos are deliberately excluded until an authenticated segment endpoint exists.
func (h *Handler) ServeHLS(videoRoot string) fiber.Handler {
 return func(c *fiber.Ctx) error {
  relative:=strings.TrimPrefix(c.Path(),"/uploads/videos/hls/")
  segments:=strings.Split(relative,"/")
  if len(segments)<2 || len(segments)>3 {return fiber.ErrNotFound}
  for _,s:=range segments {
   if s=="" || s=="." || s==".." || strings.ContainsAny(s,"\\%") {return fiber.ErrNotFound}
  }
  stem:=segments[0]
  if !strings.HasPrefix(stem,"vid_") {return fiber.ErrNotFound}
  // The original may be MP4 or WebM. Check that it belongs to a currently
  // viewable video before serving *any* variant playlist or segment.
  var allowed bool
  err:=h.db.Get(&allowed,`SELECT EXISTS(
   SELECT 1 FROM videos v JOIN users u ON u.id=v.user_id
   WHERE v.video_url IN (?,?) AND v.is_blocked=0 AND v.status='ready'
   AND v.visibility IN ('public','unlisted') AND u.is_banned=0
  )`,"/uploads/videos/"+stem+".mp4","/uploads/videos/"+stem+".webm")
  if err!=nil{return fiber.ErrInternalServerError}
  if !allowed{return fiber.ErrNotFound}
  target:=filepath.Join(append([]string{videoRoot,"hls"},segments...)...)
  info,err:=os.Stat(target)
  if err!=nil || !info.Mode().IsRegular(){return fiber.ErrNotFound}
  if strings.HasSuffix(target,".m3u8"){c.Set("Content-Type","application/vnd.apple.mpegurl")}else if strings.HasSuffix(target,".ts"){c.Set("Content-Type","video/mp2t")}else{return fiber.ErrNotFound}
  c.Set("Cache-Control","private, max-age=10")
  c.Set("X-Content-Type-Options","nosniff")
  if err:=c.SendFile(target);err!=nil{return fmt.Errorf("serve hls: %w",err)}
  return nil
 }
}
